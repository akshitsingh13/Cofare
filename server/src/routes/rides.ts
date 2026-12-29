import { Response, Router } from "express";
import { prisma } from "../prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";
import { getBlockedUserIds } from "../safety";

export const ridesRouter = Router();

const SEVEN_DAYS_MS = 7 * 24 * 60 * 60 * 1000;
const TWO_HOURS_MS = 2 * 60 * 60 * 1000;
const EXACT_LOCATION_FOR_ACCEPTED_ONLY = true;

function roundApprox(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatRideCoords(
  ride: {
    pickupLat: number;
    pickupLng: number;
    dropLat: number;
    dropLng: number;
  },
  isExact: boolean
) {
  const showExact = !EXACT_LOCATION_FOR_ACCEPTED_ONLY || isExact;
  return {
    pickupLat: showExact ? ride.pickupLat : roundApprox(ride.pickupLat),
    pickupLng: showExact ? ride.pickupLng : roundApprox(ride.pickupLng),
    dropLat: showExact ? ride.dropLat : roundApprox(ride.dropLat),
    dropLng: showExact ? ride.dropLng : roundApprox(ride.dropLng),
    hasExactLocation: showExact,
  };
}

function calculateFareSplit(totalFare: number | null, acceptedCount: number) {
  if (totalFare === null) return null;
  const totalPeople = 1 + acceptedCount;
  const riderSharePaise = Math.floor(totalFare / totalPeople);
  const leftover = totalFare % totalPeople;
  const creatorSharePaise = riderSharePaise + leftover;
  return {
    totalFare,
    totalPeople,
    creatorSharePaise,
    riderSharePaise,
  };
}

function parseOptionalTotalFare(
  raw: unknown
): { ok: true; value: number | null } | { ok: false; error: string } {
  if (raw === undefined || raw === null) {
    return { ok: true, value: null };
  }
  if (
    typeof raw !== "number" ||
    !Number.isInteger(raw) ||
    raw <= 0 ||
    raw > 10000000
  ) {
    return {
      ok: false,
      error: "Fare must be a positive whole number in paise.",
    };
  }
  return { ok: true, value: raw };
}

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

function getDistanceKm(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const earthRadiusKm = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLng / 2) *
      Math.sin(dLng / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return earthRadiusKm * c;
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

    const hasAnySearchParam =
      req.query.pickupLat !== undefined ||
      req.query.pickupLng !== undefined ||
      req.query.dropLat !== undefined ||
      req.query.dropLng !== undefined ||
      req.query.radiusKm !== undefined;

    let searchFilter: {
      pickupLat: number;
      pickupLng: number;
      dropLat?: number;
      dropLng?: number;
      radiusKm: number;
    } | null = null;

    if (hasAnySearchParam) {
      const pickupLat = Number(req.query.pickupLat);
      const pickupLng = Number(req.query.pickupLng);
      const radiusKm = Number(req.query.radiusKm);
      const hasDrop =
        req.query.dropLat !== undefined || req.query.dropLng !== undefined;
      const dropLat = hasDrop ? Number(req.query.dropLat) : undefined;
      const dropLng = hasDrop ? Number(req.query.dropLng) : undefined;

      if (
        !isValidCoordinate(pickupLat, pickupLng) ||
        !Number.isFinite(radiusKm) ||
        radiusKm < 0.5 ||
        radiusKm > 50 ||
        (hasDrop && !isValidCoordinate(dropLat, dropLng))
      ) {
        res.status(400).json({
          error:
            "Provide valid coordinates and radius (0.5 to 50 km) to search.",
        });
        return;
      }

      searchFilter = { pickupLat, pickupLng, dropLat, dropLng, radiusKm };
    }

    const blockedIds = await getBlockedUserIds(userId);

    const rides = await prisma.ride.findMany({
      where: {
        creatorId: { notIn: [userId, ...blockedIds] },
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
          where: {
            OR: [{ userId }, { status: "accepted" }],
          },
          select: { id: true, userId: true, status: true },
        },
      },
    });

    const filteredRides = searchFilter
      ? rides.filter((ride) => {
          const pickupDist = getDistanceKm(
            searchFilter.pickupLat,
            searchFilter.pickupLng,
            ride.pickupLat,
            ride.pickupLng
          );
          if (pickupDist > searchFilter.radiusKm) return false;

          if (
            searchFilter.dropLat !== undefined &&
            searchFilter.dropLng !== undefined
          ) {
            const dropDist = getDistanceKm(
              searchFilter.dropLat,
              searchFilter.dropLng,
              ride.dropLat,
              ride.dropLng
            );
            return dropDist <= searchFilter.radiusKm;
          }

          return true;
        })
      : rides;

    const formatted = filteredRides.map((ride) => {
      const myReq = ride.joinRequests.find((jr) => jr.userId === userId);
      const myStatus = myReq?.status ?? null;
      const acceptedCount = ride.joinRequests.filter(
        (jr) => jr.status === "accepted"
      ).length;
      return {
        id: ride.id,
        creatorId: ride.creatorId,
        pickupName: ride.pickupName,
        dropName: ride.dropName,
        ...formatRideCoords(ride, myStatus === "accepted"),
        departFrom: ride.departFrom,
        departTo: ride.departTo,
        vehicle: ride.vehicle,
        seats: ride.seats,
        totalFare: ride.totalFare,
        fareSplit: calculateFareSplit(ride.totalFare, acceptedCount),
        status: ride.status,
        creator: toPublicCreator(ride.creator),
        myRequestId: myReq?.id ?? null,
        myRequestStatus: myStatus,
      };
    });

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

      const hasAnySearchParam =
      req.query.pickupLat !== undefined ||
      req.query.pickupLng !== undefined ||
      req.query.dropLat !== undefined ||
      req.query.dropLng !== undefined ||
      req.query.radiusKm !== undefined;

    let searchFilter: {
      pickupLat: number;
      pickupLng: number;
      dropLat?: number;
      dropLng?: number;
      radiusKm: number;
    } | null = null;

    if (hasAnySearchParam) {
      const pickupLat = Number(req.query.pickupLat);
      const pickupLng = Number(req.query.pickupLng);
      const radiusKm = Number(req.query.radiusKm);
      const hasDrop =
        req.query.dropLat !== undefined || req.query.dropLng !== undefined;
      const dropLat = hasDrop ? Number(req.query.dropLat) : undefined;
      const dropLng = hasDrop ? Number(req.query.dropLng) : undefined;

      if (
        !isValidCoordinate(pickupLat, pickupLng) ||
        !Number.isFinite(radiusKm) ||
        radiusKm < 0.5 ||
        radiusKm > 50 ||
        (hasDrop && !isValidCoordinate(dropLat, dropLng))
      ) {
        res.status(400).json({
          error:
            "Provide valid coordinates and radius (0.5 to 50 km) to search.",
        });
        return;
      }

      searchFilter = { pickupLat, pickupLng, dropLat, dropLng, radiusKm };
    }

    const blockedIds = await getBlockedUserIds(userId);
      const blockedSet = new Set(blockedIds);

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
          where: {
            userId,
            ride: {
              creatorId: { notIn: blockedIds },
            },
          },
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
                joinRequests: {
                  where: { status: "accepted" },
                  select: { id: true },
                },
              },
            },
          },
        }),
      ]);

      const createdRides = rawCreatedRides.map((ride) => {
        const acceptedCount = ride.joinRequests.filter(
          (jr) => jr.status === "accepted"
        ).length;
        const formattedRequests = ride.joinRequests
          .filter((jr) => !blockedSet.has(jr.userId))
          .map((jr) => ({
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
          dropName: ride.dropName,
          ...formatRideCoords(ride, true),
          departFrom: ride.departFrom,
          departTo: ride.departTo,
          vehicle: ride.vehicle,
          seats: ride.seats,
          totalFare: ride.totalFare,
          fareSplit: calculateFareSplit(ride.totalFare, acceptedCount),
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
          dropName: reqItem.ride.dropName,
          ...formatRideCoords(reqItem.ride, reqItem.status === "accepted"),
          departFrom: reqItem.ride.departFrom,
          departTo: reqItem.ride.departTo,
          vehicle: reqItem.ride.vehicle,
          seats: reqItem.ride.seats,
          totalFare: reqItem.ride.totalFare,
          fareSplit: calculateFareSplit(
            reqItem.ride.totalFare,
            reqItem.ride.joinRequests.length
          ),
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

    const fareCheck = parseOptionalTotalFare(req.body?.totalFare);
    if (!fareCheck.ok) {
      res.status(400).json({ error: fareCheck.error, field: "fare" });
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
        totalFare: fareCheck.value,
        status: "open",
      },
    });

    res.status(201).json({ ride });
  } catch (error) {
    console.error("create ride error:", error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// Creator only: set or edit totalFare (in paise)
ridesRouter.patch(
  "/:id/fare",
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
        res.status(403).json({
          error: "Only the ride creator can set or edit the fare.",
        });
        return;
      }

      const fareCheck = parseOptionalTotalFare(req.body?.totalFare);
      if (!fareCheck.ok) {
        res.status(400).json({ error: fareCheck.error });
        return;
      }

      const updated = await prisma.ride.update({
        where: { id: rideId },
        data: { totalFare: fareCheck.value },
      });

      res.json({ ride: updated });
    } catch (error) {
      console.error("update fare error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);
