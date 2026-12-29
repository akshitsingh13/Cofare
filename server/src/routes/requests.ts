import { Response, Router } from "express";
import { prisma } from "../prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";
import { isBlockedBetween } from "../safety";

export const requestsRouter = Router();

class HttpError extends Error {
  status: number;

  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

// Requester: request to join a ride
requestsRouter.post(
  "/rides/:rideId",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const rideId = String(req.params.rideId);
      const ride = await prisma.ride.findUnique({ where: { id: rideId } });

      if (!ride) {
        res.status(404).json({ error: "Ride not found." });
        return;
      }
      if (ride.creatorId === userId) {
        res.status(400).json({ error: "You cannot request your own ride." });
        return;
      }
      if (await isBlockedBetween(userId, ride.creatorId)) {
        res.status(403).json({ error: "Cannot interact with this user." });
        return;
      }
      if (ride.status !== "open") {
        res.status(400).json({ error: "This ride is not open." });
        return;
      }
      if (ride.departTo <= new Date()) {
        res.status(400).json({ error: "This ride is already over." });
        return;
      }

      const existing = await prisma.joinRequest.findUnique({
        where: { rideId_userId: { rideId, userId } },
      });

      if (existing) {
        if (existing.status === "rejected") {
          res.status(403).json({
            error: "Your request for this ride was rejected.",
          });
          return;
        }
        if (existing.status === "pending" || existing.status === "accepted") {
          res.status(409).json({
            error: "You already have an active request for this ride.",
          });
          return;
        }

        // If previously withdrawn or chatting, move to pending
        const reopened = await prisma.joinRequest.update({
          where: { id: existing.id },
          data: { status: "pending" },
        });
        res.status(201).json({ joinRequest: reopened });
        return;
      }

      const joinRequest = await prisma.joinRequest.create({
        data: {
          rideId,
          userId,
          status: "pending",
        },
      });

      res.status(201).json({ joinRequest });
    } catch (error) {
      console.error("create join request error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Requester: ask a question (creates or opens a chatting JoinRequest)
requestsRouter.post(
  "/rides/:rideId/ask",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const rideId = String(req.params.rideId);
      const ride = await prisma.ride.findUnique({ where: { id: rideId } });

      if (!ride) {
        res.status(404).json({ error: "Ride not found." });
        return;
      }
      if (ride.creatorId === userId) {
        res
          .status(400)
          .json({ error: "You cannot ask a question on your own ride." });
        return;
      }
      if (await isBlockedBetween(userId, ride.creatorId)) {
        res.status(403).json({ error: "Cannot interact with this user." });
        return;
      }
      if (ride.status !== "open") {
        res.status(400).json({ error: "This ride is not open." });
        return;
      }
      if (ride.departTo <= new Date()) {
        res.status(400).json({ error: "This ride is already over." });
        return;
      }

      const existing = await prisma.joinRequest.findUnique({
        where: { rideId_userId: { rideId, userId } },
      });

      if (existing) {
        if (existing.status === "rejected") {
          res.status(403).json({
            error: "Your request for this ride was rejected.",
          });
          return;
        }
        if (existing.status === "withdrawn") {
          const reopened = await prisma.joinRequest.update({
            where: { id: existing.id },
            data: { status: "chatting" },
          });
          res.json({ joinRequest: reopened });
          return;
        }
        // chatting, pending, or accepted -> return existing thread
        res.json({ joinRequest: existing });
        return;
      }

      const joinRequest = await prisma.joinRequest.create({
        data: {
          rideId,
          userId,
          status: "chatting",
        },
      });

      res.status(201).json({ joinRequest });
    } catch (error) {
      console.error("ask question error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Creator: accept a pending request (checks free seat inside a transaction)
requestsRouter.post(
  "/:id/accept",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const requestId = String(req.params.id);

      const updated = await prisma.$transaction(async (tx) => {
        const joinRequest = await tx.joinRequest.findUnique({
          where: { id: requestId },
          include: { ride: true },
        });

        if (!joinRequest) {
          throw new HttpError(404, "Request not found.");
        }
        if (joinRequest.ride.creatorId !== userId) {
          throw new HttpError(
            403,
            "Only the ride creator can accept requests."
          );
        }
        if (await isBlockedBetween(userId, joinRequest.userId)) {
          throw new HttpError(403, "Cannot interact with this user.");
        }
        if (
          joinRequest.status !== "pending" &&
          joinRequest.status !== "chatting"
        ) {
          throw new HttpError(
            400,
            "Only pending or chatting requests can be accepted."
          );
        }
        if (joinRequest.ride.status !== "open" || joinRequest.ride.seats <= 0) {
          throw new HttpError(400, "No seats left on this ride.");
        }
        if (joinRequest.ride.departTo <= new Date()) {
          throw new HttpError(400, "This ride is already over.");
        }

        const nextSeats = joinRequest.ride.seats - 1;
        const nextRideStatus = nextSeats === 0 ? "full" : "open";

        await tx.ride.update({
          where: { id: joinRequest.rideId },
          data: {
            seats: nextSeats,
            status: nextRideStatus,
          },
        });

        return tx.joinRequest.update({
          where: { id: requestId },
          data: { status: "accepted" },
        });
      });

      res.json({ joinRequest: updated });
    } catch (error) {
      if (error instanceof HttpError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      console.error("accept request error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Creator: reject a pending request
requestsRouter.post(
  "/:id/reject",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const requestId = String(req.params.id);
      const joinRequest = await prisma.joinRequest.findUnique({
        where: { id: requestId },
        include: { ride: true },
      });

      if (!joinRequest) {
        res.status(404).json({ error: "Request not found." });
        return;
      }
      if (joinRequest.ride.creatorId !== userId) {
        res
          .status(403)
          .json({ error: "Only the ride creator can reject requests." });
        return;
      }
      if (
        joinRequest.status !== "pending" &&
        joinRequest.status !== "chatting"
      ) {
        res.status(400).json({
          error: "Only pending or chatting requests can be rejected.",
        });
        return;
      }

      const updated = await prisma.joinRequest.update({
        where: { id: requestId },
        data: { status: "rejected" },
      });

      res.json({ joinRequest: updated });
    } catch (error) {
      console.error("reject request error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Requester: withdraw a pending request or leave after being accepted
requestsRouter.post(
  "/:id/withdraw",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const requestId = String(req.params.id);

      const updated = await prisma.$transaction(async (tx) => {
        const joinRequest = await tx.joinRequest.findUnique({
          where: { id: requestId },
          include: { ride: true },
        });

        if (!joinRequest) {
          throw new HttpError(404, "Request not found.");
        }
        if (joinRequest.userId !== userId) {
          throw new HttpError(
            403,
            "Only the requester can withdraw this request."
          );
        }
        if (
          joinRequest.status !== "pending" &&
          joinRequest.status !== "accepted"
        ) {
          throw new HttpError(
            400,
            "Only pending or accepted requests can be withdrawn."
          );
        }

        if (joinRequest.status === "accepted") {
          const nextStatus =
            joinRequest.ride.status === "full"
              ? "open"
              : joinRequest.ride.status;
          await tx.ride.update({
            where: { id: joinRequest.rideId },
            data: {
              seats: { increment: 1 },
              status: nextStatus,
            },
          });
        }

        return tx.joinRequest.update({
          where: { id: requestId },
          data: { status: "withdrawn" },
        });
      });

      res.json({ joinRequest: updated });
    } catch (error) {
      if (error instanceof HttpError) {
        res.status(error.status).json({ error: error.message });
        return;
      }
      console.error("withdraw request error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);
