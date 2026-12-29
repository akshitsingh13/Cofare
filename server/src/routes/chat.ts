import { Response, Router } from "express";
import { prisma } from "../prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";

export const chatRouter = Router();

const MAX_MESSAGE_LENGTH = 500;

function canSendMessage(
  requestStatus: string,
  rideStatus: string
): boolean {
  return (
    rideStatus === "open" &&
    (requestStatus === "chatting" || requestStatus === "pending")
  );
}

// Get chat messages + header info (only creator or requester allowed)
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

      const otherUser = isCreator
        ? joinRequest.user
        : joinRequest.ride.creator;

      const displayStatus =
        joinRequest.ride.status === "cancelled"
          ? "ride cancelled"
          : joinRequest.status;

      res.json({
        joinRequestId: joinRequest.id,
        status: displayStatus,
        isCreator,
        canSend: canSendMessage(joinRequest.status, joinRequest.ride.status),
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

// Send a chat message (locked once accepted, rejected, withdrawn, or ride cancelled)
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

      const text =
        typeof req.body?.text === "string" ? req.body.text.trim() : "";
      if (!text) {
        res.status(400).json({ error: "Message cannot be empty." });
        return;
      }
      if (text.length > MAX_MESSAGE_LENGTH) {
        res.status(400).json({
          error: `Message must be ${MAX_MESSAGE_LENGTH} characters or less.`,
        });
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

      if (!canSendMessage(joinRequest.status, joinRequest.ride.status)) {
        res.status(400).json({ error: "Chat is locked." });
        return;
      }

      const message = await prisma.message.create({
        data: {
          joinRequestId,
          senderId: userId,
          text,
        },
        select: {
          id: true,
          senderId: true,
          text: true,
          createdAt: true,
        },
      });

      res.status(201).json({ message });
    } catch (error) {
      console.error("send chat error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);
