import { Response, Router } from "express";
import bcrypt from "bcryptjs";
import { prisma } from "../prisma";
import { AuthRequest, requireAuth } from "../middleware/auth";

export const profileRouter = Router();

const ALLOWED_GENDERS = ["Male", "Female", "Other"];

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

function toMyProfile(user: {
  id: string;
  name: string;
  gender: string;
  dateOfBirth: Date;
  phoneNumber: string;
}) {
  return {
    id: user.id,
    name: user.name,
    gender: user.gender,
    age: calculateAge(user.dateOfBirth),
    phoneNumber: user.phoneNumber,
  };
}

// View my own profile (never return passwordHash)
profileRouter.get("/", requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const userId = req.userId;
    if (!userId) {
      res.status(401).json({ error: "Please log in first." });
      return;
    }

    const user = await prisma.user.findUnique({ where: { id: userId } });
    if (!user) {
      res.status(404).json({ error: "User not found." });
      return;
    }

    res.json({ profile: toMyProfile(user) });
  } catch (error) {
    console.error("get profile error:", error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// Edit my own name and gender only (dateOfBirth and phoneNumber cannot change)
profileRouter.patch(
  "/",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const name =
        typeof req.body?.name === "string" ? req.body.name.trim() : "";
      const gender =
        typeof req.body?.gender === "string" ? req.body.gender.trim() : "";

      if (!name) {
        res.status(400).json({ error: "Name cannot be empty." });
        return;
      }
      if (!ALLOWED_GENDERS.includes(gender)) {
        res.status(400).json({ error: "Select a valid gender." });
        return;
      }

      const updated = await prisma.user.update({
        where: { id: userId },
        data: { name, gender },
      });

      res.json({ profile: toMyProfile(updated) });
    } catch (error) {
      console.error("update profile error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Change password (verify current password, new password >= 8 chars)
profileRouter.post(
  "/change-password",
  requireAuth,
  async (req: AuthRequest, res: Response) => {
    try {
      const userId = req.userId;
      if (!userId) {
        res.status(401).json({ error: "Please log in first." });
        return;
      }

      const currentPassword =
        typeof req.body?.currentPassword === "string"
          ? req.body.currentPassword
          : "";
      const newPassword =
        typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

      if (!currentPassword) {
        res.status(400).json({ error: "Enter your current password." });
        return;
      }
      if (newPassword.length < 8) {
        res.status(400).json({
          error: "New password must be at least 8 characters.",
        });
        return;
      }

      const user = await prisma.user.findUnique({ where: { id: userId } });
      if (!user) {
        res.status(404).json({ error: "User not found." });
        return;
      }

      const isMatch = await bcrypt.compare(currentPassword, user.passwordHash);
      if (!isMatch) {
        res.status(401).json({ error: "Current password is incorrect." });
        return;
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);
      await prisma.user.update({
        where: { id: userId },
        data: { passwordHash },
      });

      res.json({ ok: true });
    } catch (error) {
      console.error("change password error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);
