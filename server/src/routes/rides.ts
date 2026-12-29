import { Response, Router } from "express";
import { prisma } from "../prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";

export const ridesRouter = Router();

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;

function isValidCoordinate(lat: unknown, lng: unknown): boolean {
  return (
    typeof lat === "number" &&
    typeof lng === "number" &&
    Number.isFinite(lat) &&
    Number.isFinite(lng) &&
    lat >= -90 &&
    lat <= 90 &&
    lng >= -180 &&
    lng <= 180
  );
}

function isSamePlace(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): boolean {
  return Math.abs(lat1 - lat2) < 0.001 && Math.abs(lng1 - lng2) < 0.001;
}

function calculateAge(dob: Date): number {
  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getUTCDate() < dob.getUTCDate())
  ) {
    age--;
  }
  return age;
}

function toPublicCreator(user: {
  id: string;
  name: string;
  gender: string;
  dateOfBirth: Date;
}) {
  return {
    id: user.id,
    name: user.name,
    firstName: user.name.trim().split(/\s+/)[0] || user.name,
    age: calculateAge(user.dateOfBirth),
    gender: user.gender,
  };
}

// Find rides: open, not yet over, created by other users, soonest first
ridesRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Please log in first." });
      return;
    }

    const rides = await prisma.ride.findMany({
      where: {
        creatorId: { not: userId },
        status: "open",
        departTo: { gt: new Date() },
      },
      orderBy: { departFrom: "asc" },
      include: {
        creator: {
          select: {
            id: true,
            name: true,
            gender: true,
            dateOfBirth: true,
          },
        },
        joinRequests: {
          where: { userId },
          select: { id: true, status: true },
        },
      },
    });

    const formatted = rides.map((ride) => ({
      id: ride.id,
      creatorId: ride.creatorId,
      pickupName: ride.pickupName,
      pickupLat: ride.pickupLat,
      pickupLng: ride.pickupLng,
      dropName: ride.dropName,
      dropLat: ride.dropLat,
      dropLng: ride.dropLng,
      departFrom: ride.departFrom,
      departTo: ride.departTo,
      vehicle: ride.vehicle,
      seats: ride.seats,
      status: ride.status,
      creator: toPublicCreator(ride.creator),
      myRequestId: ride.joinRequests[0]?.id ?? null,
      myRequestStatus: ride.joinRequests[0]?.status ?? null,
    }));

    res.json({ rides: formatted });
  } catch (error) {
    console.error("find rides error:", error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// My rides: rides I created + rides I requested/asked about
ridesRouter.get(
  "/mine",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const [rawCreatedRides, requests] = await Promise.all([
        prisma.ride.findMany({
          where: { creatorId: userId },
          orderBy: { departFrom: "asc" },
          include: {
            joinRequests: {
              orderBy: { createdAt: "asc" },
              include: {
                user: {
                  select: {
                    id: true,
                    name: true,
                    gender: true,
                    dateOfBirth: true,
                  },
                },
              },
            },
          },
        }),
        prisma.joinRequest.findMany({
          where: { userId },
          orderBy: { createdAt: "desc" },
          include: {
            ride: {
              include: {
                creator: {
                  select: {
                    id: true,
                    name: true,
                    gender: true,
                    dateOfBirth: true,
                  },
                },
              },
            },
          },
        }),
      ]);

      const createdRides = rawCreatedRides.map((ride) => {
        const formattedRequests = ride.joinRequests.map((jr) => ({
          id: jr.id,
          status: jr.status,
          user: toPublicCreator(jr.user),
        }));
        const pendingCount = formattedRequests.filter(
          (jr) => jr.status === "pending"
        ).length;

        return {
          id: ride.id,
          creatorId: ride.creatorId,
          pickupName: ride.pickupName,
          pickupLat: ride.pickupLat,
          pickupLng: ride.pickupLng,
          dropName: ride.dropName,
          dropLat: ride.dropLat,
          dropLng: ride.dropLng,
          departFrom: ride.departFrom,
          departTo: ride.departTo,
          vehicle: ride.vehicle,
          seats: ride.seats,
          status: ride.status,
          pendingCount,
          requests: formattedRequests,
        };
      });

      const requestedRides = requests.map((reqItem) => ({
        id: reqItem.id,
        status:
          reqItem.ride.status === "cancelled"
            ? "ride cancelled"
            : reqItem.status,
        ride: {
          id: reqItem.ride.id,
          creatorId: reqItem.ride.creatorId,
          pickupName: reqItem.ride.pickupName,
          pickupLat: reqItem.ride.pickupLat,
          pickupLng: reqItem.ride.pickupLng,
          dropName: reqItem.ride.dropName,
          dropLat: reqItem.ride.dropLat,
          dropLng: reqItem.ride.dropLng,
          departFrom: reqItem.ride.departFrom,
          departTo: reqItem.ride.departTo,
          vehicle: reqItem.ride.vehicle,
          seats: reqItem.ride.seats,
          status: reqItem.ride.status,
          creator: toPublicCreator(reqItem.ride.creator),
        },
      }));

      res.json({ createdRides, requestedRides });
    } catch (error) {
      console.error("my rides error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Cancel a ride (creator only)
ridesRouter.post(
  "/:id/cancel",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const rideId = String(req.params.id);
      const ride = await prisma.ride.findUnique({ where: { id: rideId } });
      if (!ride) {
        res.status(404).json({ error: "Ride not found." });
        return;
      }
      if (ride.creatorId !== userId) {
        res
          .status(403)
          .json({ error: "Only the creator can cancel this ride." });
        return;
      }
      if (ride.status === "cancelled") {
        res.status(400).json({ error: "Ride is already cancelled." });
        return;
      }

      const updated = await prisma.ride.update({
        where: { id: rideId },
        data: { status: "cancelled" },
      });

      res.json({ ride: updated });
    } catch (error) {
      console.error("cancel ride error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

ridesRouter.post("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const creatorId = req.userId;
    if (!creatorId) {
      res.status(401).json({ error: "Please log in first." });
      return;
    }

    const pickupName =
      typeof req.body?.pickupName === "string"
        ? req.body.pickupName.trim()
        : "";
    const dropName =
      typeof req.body?.dropName === "string" ? req.body.dropName.trim() : "";
    const pickupLat = req.body?.pickupLat;
    const pickupLng = req.body?.pickupLng;
    const dropLat = req.body?.dropLat;
    const dropLng = req.body?.dropLng;
    const vehicle =
      typeof req.body?.vehicle === "string" ? req.body.vehicle.trim() : "";
    const seats = req.body?.seats;

    if (!isValidCoordinate(pickupLat, pickupLng)) {
      res.status(400).json({
        error: "Pick a valid pickup location on the map.",
        field: "pickup",
      });
      return;
    }
    if (!pickupName) {
      res.status(400).json({
        error: "Enter a short pickup name.",
        field: "pickup",
      });
      return;
    }

    if (!isValidCoordinate(dropLat, dropLng)) {
      res.status(400).json({
        error: "Pick a valid drop location on the map.",
        field: "drop",
      });
      return;
    }
    if (!dropName) {
      res.status(400).json({
        error: "Enter a short drop name.",
        field: "drop",
      });
      return;
    }

    if (isSamePlace(pickupLat, pickupLng, dropLat, dropLng)) {
      res.status(400).json({
        error: "Pickup and drop cannot be the same place.",
        field: "drop",
      });
      return;
    }

    const departFrom = new Date(req.body?.departFrom);
    const departTo = new Date(req.body?.departTo);
    const now = Date.now();

    if (Number.isNaN(departFrom.getTime())) {
      res.status(400).json({
        error: "Choose a valid departure date and 'from' time.",
        field: "departFrom",
      });
      return;
    }
    if (departFrom.getTime() <= now) {
      res.status(400).json({
        error: "Departure time must be in the future.",
        field: "departFrom",
      });
      return;
    }
    if (departFrom.getTime() > now + SEVEN_DAYS_MS) {
      res.status(400).json({
        error: "Departure time can be at most 7 days ahead.",
        field: "departFrom",
      });
      return;
    }

    if (Number.isNaN(departTo.getTime())) {
      res.status(400).json({
        error: "Choose a valid 'to' time.",
        field: "departTo",
      });
      return;
    }
    if (departTo.getTime() < departFrom.getTime()) {
      res.status(400).json({
        error: "'To' time cannot be before 'From' time.",
        field: "departTo",
      });
      return;
    }
    if (departTo.getTime() > departFrom.getTime() + TWO_HOURS_MS) {
      res.status(400).json({
        error: "'To' time can be at most 2 hours after 'From' time.",
        field: "departTo",
      });
      return;
    }

    if (vehicle !== "Auto" && vehicle !== "Cab") {
      res.status(400).json({
        error: "Choose Auto or Cab.",
        field: "vehicle",
      });
      return;
    }

    const maxSeats = vehicle === "Auto" ? 2 : 3;
    if (
      typeof seats !== "number" ||
      !Number.isInteger(seats) ||
      seats < 1 ||
      seats > maxSeats
    ) {
      res.status(400).json({
        error: `Seats for ${vehicle} must be between 1 and ${maxSeats}.`,
        field: "seats",
      });
      return;
    }

    const overlappingRide = await prisma.ride.findFirst({
      where: {
        creatorId,
        status: "open",
        departFrom: { lte: departTo },
        departTo: { gte: departFrom },
      },
    });
    if (overlappingRide) {
      res.status(409).json({
        error: "You already have an open ride at an overlapping time.",
        field: "departFrom",
      });
      return;
    }

    const ride = await prisma.ride.create({
      data: {
        creatorId,
        pickupName,
        pickupLat,
        pickupLng,
        dropName,
        dropLat,
        dropLng,
        departFrom,
        departTo,
        vehicle,
        seats,
        status: "open",
      },
    });

    res.status(201).json({ ride });
  } catch (error) {
    console.error("create ride error:", error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});
