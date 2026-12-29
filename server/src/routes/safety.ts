import { Response, Router } from "express";
import { prisma } from "../prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";

export const safetyRouter = Router();

const MAX_REASON_LENGTH = 500;

safetyRouter.post(
  "/block",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const targetUserId =
        typeof req.body?.targetUserId === "string"
          ? req.body.targetUserId.trim()
          : "";

      if (!targetUserId) {
        res.status(400).json({ error: "Target user is required." });
        return;
      }
      if (targetUserId === userId) {
        res.status(400).json({ error: "You cannot block yourself." });
        return;
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      });
      if (!targetUser) {
        res.status(404).json({ error: "User not found." });
        return;
      }

      await prisma.block.upsert({
        where: {
          blockerId_blockedId: {
            blockerId: userId,
            blockedId: targetUserId,
          },
        },
        update: {},
        create: {
          blockerId: userId,
          blockedId: targetUserId,
        },
      });

      res.status(201).json({ ok: true });
    } catch (error) {
      console.error("block user error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

safetyRouter.post(
  "/report",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const targetUserId =
        typeof req.body?.targetUserId === "string"
          ? req.body.targetUserId.trim()
          : "";
      const reason =
        typeof req.body?.reason === "string" ? req.body.reason.trim() : "";

      if (!targetUserId) {
        res.status(400).json({ error: "Target user is required." });
        return;
      }
      if (targetUserId === userId) {
        res.status(400).json({ error: "You cannot report yourself." });
        return;
      }
      if (!reason) {
        res.status(400).json({ error: "Please provide a reason." });
        return;
      }
      if (reason.length > MAX_REASON_LENGTH) {
        res.status(400).json({
          error: `Reason must be ${MAX_REASON_LENGTH} characters or less.`,
        });
        return;
      }

      const targetUser = await prisma.user.findUnique({
        where: { id: targetUserId },
        select: { id: true },
      });
      if (!targetUser) {
        res.status(404).json({ error: "User not found." });
        return;
      }

      await prisma.report.create({
        data: {
          reporterId: userId,
          reportedId: targetUserId,
          reason,
        },
      });

      res.status(201).json({ ok: true });
    } catch (error) {
      console.error("report user error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);
