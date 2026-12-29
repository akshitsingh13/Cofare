import { Response, Router } from "express";
import { prisma } from "../prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";
import { isBlockedBetween } from "../safety";

export const chatRouter = Router();

const MAX_MESSAGE_LENGTH = 500;

type QuickMessage = {
  id: string;
  role: "requester" | "creator";
  text: string;
};

const QUICK_MESSAGES: QuickMessage[] = [
  { id: "q1", role: "requester", text: "Hi! Is a seat still available?" },
  { id: "q2", role: "requester", text: "Can we meet at the main gate?" },
  { id: "q3", role: "requester", text: "How much luggage is okay?" },
  { id: "q4", role: "requester", text: "Are you leaving on time?" },
  { id: "a1", role: "creator", text: "Yes, a seat is available!" },
  { id: "a2", role: "creator", text: "Sure, main gate works." },
  { id: "a3", role: "creator", text: "Small bag is fine." },
  { id: "a4", role: "creator", text: "Yes, leaving on time." },
  { id: "a5", role: "creator", text: "Sorry, that won't work for me." },
];

const QUICK_MESSAGE_MAP = new Map<string, QuickMessage>(
  QUICK_MESSAGES.map((item) => [item.id, item])
);

const ABUSIVE_WORDS = [
  "fuck",
  "shit",
  "bitch",
  "asshole",
  "bastard",
  "idiot",
  "stupid",
  "bc",
  "mc",
];

function detectSafetyWarning(text: string): string | null {
  const digitsOnly = text.replace(/[\s\-()+]/g, "");
  const hasPhoneNumber = /\d{10,}/.test(digitsOnly);

  const lower = text.toLowerCase();
  const hasAbusiveWord = ABUSIVE_WORDS.some((word) =>
    new RegExp(`\\b${word}\\b`, "i").test(lower)
  );

  if (hasPhoneNumber && hasAbusiveWord) {
    return "Warning: Please avoid abusive words and do not share phone numbers.";
  }
  if (hasPhoneNumber) {
    return "Warning: For your safety, avoid sharing phone numbers in chat.";
  }
  if (hasAbusiveWord) {
    return "Warning: Please keep the chat respectful and avoid abusive language.";
  }
  return null;
}

function canSendMessage(requestStatus: string, rideStatus: string): boolean {
  return (
    rideStatus !== "cancelled" &&
    (requestStatus === "chatting" ||
      requestStatus === "pending" ||
      requestStatus === "accepted")
  );
}

function isFreeChatAllowed(joinRequest: {
  status: string;
  creatorConsentFreeChat: boolean;
  requesterConsentFreeChat: boolean;
}): boolean {
  return (
    joinRequest.status === "accepted" ||
    (joinRequest.creatorConsentFreeChat &&
      joinRequest.requesterConsentFreeChat)
  );
}

// Get chat messages + safety/consent state (only creator or requester allowed)
chatRouter.get(
  "/:joinRequestId",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const joinRequestId = String(req.params.joinRequestId);
      const joinRequest = await prisma.joinRequest.findUnique({
        where: { id: joinRequestId },
        include: {
          user: { select: { id: true, name: true } },
          ride: {
            include: {
              creator: { select: { id: true, name: true } },
            },
          },
          messages: {
            orderBy: { createdAt: "asc" },
            select: {
              id: true,
              senderId: true,
              text: true,
              createdAt: true,
            },
          },
        },
      });

      if (!joinRequest) {
        res.status(404).json({ error: "Chat not found." });
        return;
      }

      const isCreator = joinRequest.ride.creatorId === userId;
      const isRequester = joinRequest.userId === userId;
      if (!isCreator && !isRequester) {
        res.status(403).json({ error: "You cannot view this chat." });
        return;
      }
      if (
        await isBlockedBetween(joinRequest.userId, joinRequest.ride.creatorId)
      ) {
        res
          .status(403)
          .json({ error: "Chat is unavailable because a user is blocked." });
        return;
      }

      const otherUser = isCreator
        ? joinRequest.user
        : joinRequest.ride.creator;

      const displayStatus =
        joinRequest.ride.status === "cancelled"
          ? "ride cancelled"
          : joinRequest.status;

      const myConsent = isCreator
        ? joinRequest.creatorConsentFreeChat
        : joinRequest.requesterConsentFreeChat;
      const otherConsent = isCreator
        ? joinRequest.requesterConsentFreeChat
        : joinRequest.creatorConsentFreeChat;

      res.json({
        joinRequestId: joinRequest.id,
        status: displayStatus,
        isCreator,
        canSend: canSendMessage(joinRequest.status, joinRequest.ride.status),
        isFreeChatUnlocked: isFreeChatAllowed(joinRequest),
        myConsent,
        otherConsent,
        quickMessages: QUICK_MESSAGES,
        otherUser,
        messages: joinRequest.messages,
      });
    } catch (error) {
      console.error("get chat error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Give consent to unlock free chat before acceptance
chatRouter.post(
  "/:joinRequestId/consent",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const joinRequestId = String(req.params.joinRequestId);
      const joinRequest = await prisma.joinRequest.findUnique({
        where: { id: joinRequestId },
        include: { ride: true },
      });

      if (!joinRequest) {
        res.status(404).json({ error: "Chat not found." });
        return;
      }

      const isCreator = joinRequest.ride.creatorId === userId;
      const isRequester = joinRequest.userId === userId;
      if (!isCreator && !isRequester) {
        res.status(403).json({ error: "You cannot access this chat." });
        return;
      }
      if (
        await isBlockedBetween(joinRequest.userId, joinRequest.ride.creatorId)
      ) {
        res
          .status(403)
          .json({ error: "Chat is unavailable because a user is blocked." });
        return;
      }
      if (!canSendMessage(joinRequest.status, joinRequest.ride.status)) {
        res.status(400).json({ error: "Chat is locked." });
        return;
      }

      const updated = await prisma.joinRequest.update({
        where: { id: joinRequestId },
        data: isCreator
          ? { creatorConsentFreeChat: true }
          : { requesterConsentFreeChat: true },
      });

      res.json({
        isFreeChatUnlocked: isFreeChatAllowed(updated),
        myConsent: true,
      });
    } catch (error) {
      console.error("chat consent error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Send a chat message (quickMessageId before acceptance/consent; free text after)
chatRouter.post(
  "/:joinRequestId",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const joinRequestId = String(req.params.joinRequestId);
      const joinRequest = await prisma.joinRequest.findUnique({
        where: { id: joinRequestId },
        include: { ride: true },
      });

      if (!joinRequest) {
        res.status(404).json({ error: "Chat not found." });
        return;
      }

      const isCreator = joinRequest.ride.creatorId === userId;
      const isRequester = joinRequest.userId === userId;
      if (!isCreator && !isRequester) {
        res.status(403).json({ error: "You cannot send messages here." });
        return;
      }
      if (
        await isBlockedBetween(joinRequest.userId, joinRequest.ride.creatorId)
      ) {
        res
          .status(403)
          .json({ error: "Chat is unavailable because a user is blocked." });
        return;
      }

      if (!canSendMessage(joinRequest.status, joinRequest.ride.status)) {
        res.status(400).json({ error: "Chat is locked." });
        return;
      }

      const freeUnlocked = isFreeChatAllowed(joinRequest);
      const quickMessageId =
        typeof req.body?.quickMessageId === "string"
          ? req.body.quickMessageId.trim()
          : "";
      const rawText =
        typeof req.body?.text === "string" ? req.body.text.trim() : "";

      let finalText = "";
      if (quickMessageId) {
        const quickMsg = QUICK_MESSAGE_MAP.get(quickMessageId);
        if (!quickMsg) {
          res.status(400).json({ error: "Invalid quick message ID." });
          return;
        }
        finalText = quickMsg.text;
      } else {
        if (!freeUnlocked) {
          res.status(403).json({
            error:
              "Free chat is locked until accepted or both users consent. Use quick messages.",
          });
          return;
        }
        if (!rawText) {
          res.status(400).json({ error: "Message cannot be empty." });
          return;
        }
        if (rawText.length > MAX_MESSAGE_LENGTH) {
          res.status(400).json({
            error: `Message must be ${MAX_MESSAGE_LENGTH} characters or less.`,
          });
          return;
        }
        finalText = rawText;
      }

      const warning = detectSafetyWarning(finalText);

      const message = await prisma.message.create({
        data: {
          joinRequestId,
          senderId: userId,
          text: finalText,
        },
        select: {
          id: true,
          senderId: true,
          text: true,
          createdAt: true,
        },
      });

      res.status(201).json({ message, warning });
    } catch (error) {
      console.error("send chat error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);
