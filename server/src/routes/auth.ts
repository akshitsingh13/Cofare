import crypto from "node:crypto";
import { Router, Request, Response } from "express";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { prisma } from "../prisma";

export const authRouter = Router();

const OTP_EXPIRY_MINUTES = 5;
const MAX_OTP_ATTEMPTS = 5;
const ALLOWED_GENDERS = ["Male", "Female", "Other"];

type SafeUser = {
  id: string;
  name: string;
  gender: string;
  dateOfBirth: Date;
};

function getJwtSecret(): string {
  const secret = process.env.JWT_SECRET;
  if (!secret) {
    throw new Error("JWT_SECRET is missing in server/.env");
  }
  return secret;
}

function createToken(userId: string): string {
  return jwt.sign({ userId }, getJwtSecret(), { expiresIn: "30d" });
}

function normalizePhone(raw: unknown): string | null {
  if (typeof raw !== "string") return null;
  const digits = raw.replace(/\D/g, "");
  if (digits.length !== 10) return null;
  return digits;
}

function parseAdultDateOfBirth(raw: unknown): Date | null {
  if (typeof raw !== "string") return null;
  const trimmed = raw.trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return null;

  const dob = new Date(`${trimmed}T00:00:00.000Z`);
  if (Number.isNaN(dob.getTime()) || !dob.toISOString().startsWith(trimmed)) {
    return null;
  }

  const today = new Date();
  let age = today.getUTCFullYear() - dob.getUTCFullYear();
  const monthDiff = today.getUTCMonth() - dob.getUTCMonth();
  if (
    monthDiff < 0 ||
    (monthDiff === 0 && today.getUTCDate() < dob.getUTCDate())
  ) {
    age--;
  }

  if (age < 18) return null;
  return dob;
}

function toSafeUser(user: {
  id: string;
  name: string;
  gender: string;
  dateOfBirth: Date;
}): SafeUser {
  return {
    id: user.id,
    name: user.name,
    gender: user.gender,
    dateOfBirth: user.dateOfBirth,
  };
}

async function createAndPrintOtp(phoneNumber: string, label: string): Promise<void> {
  const code = String(crypto.randomInt(100000, 1000000));
  const codeHash = await bcrypt.hash(code, 10);
  const expiresAt = new Date(Date.now() + OTP_EXPIRY_MINUTES * 60 * 1000);

  await prisma.otp.upsert({
    where: { phoneNumber },
    update: { codeHash, expiresAt, attempts: 0 },
    create: { phoneNumber, codeHash, expiresAt, attempts: 0 },
  });

  console.log(`[OTP - ${label}] Phone: ${phoneNumber} | Code: ${code}`);
}

async function verifyOtpForPhone(
  phoneNumber: string,
  otpCode: string
): Promise<{ ok: true } | { ok: false; error: string }> {
  const otpRecord = await prisma.otp.findUnique({ where: { phoneNumber } });
  if (!otpRecord) {
    return { ok: false, error: "No OTP found. Please request a new one." };
  }
  if (otpRecord.expiresAt <= new Date()) {
    return { ok: false, error: "OTP expired. Please request a new one." };
  }
  if (otpRecord.attempts >= MAX_OTP_ATTEMPTS) {
    return {
      ok: false,
      error: "Too many wrong attempts. Please request a new OTP.",
    };
  }

  const isMatch = await bcrypt.compare(otpCode, otpRecord.codeHash);
  if (!isMatch) {
    const updated = await prisma.otp.update({
      where: { phoneNumber },
      data: { attempts: { increment: 1 } },
    });
    const remaining = MAX_OTP_ATTEMPTS - updated.attempts;
    return {
      ok: false,
      error:
        remaining > 0
          ? `Wrong OTP. ${remaining} attempt(s) left.`
          : "Too many wrong attempts. Please request a new OTP.",
    };
  }

  return { ok: true };
}

// Step 1 of Sign Up: check phone is unused, create 5-min OTP, print to terminal
authRouter.post("/signup/request-otp", async (req: Request, res: Response) => {
  try {
    const phoneNumber = normalizePhone(req.body?.phoneNumber);
    if (!phoneNumber) {
      res.status(400).json({ error: "Enter a valid 10-digit phone number." });
      return;
    }

    const existingUser = await prisma.user.findUnique({
      where: { phoneNumber },
    });
    if (existingUser) {
      res.status(409).json({
        error: "This phone number is already registered. Please log in.",
      });
      return;
    }

    await createAndPrintOtp(phoneNumber, "Sign Up");
    res.json({ ok: true });
  } catch (error) {
    console.error("request-otp error:", error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// Step 2 of Sign Up: verify OTP, re-validate all inputs, create user, return JWT
authRouter.post("/signup/verify", async (req: Request, res: Response) => {
  try {
    const name = typeof req.body?.name === "string" ? req.body.name.trim() : "";
    const gender =
      typeof req.body?.gender === "string" ? req.body.gender.trim() : "";
    const dateOfBirth = parseAdultDateOfBirth(req.body?.dateOfBirth);
    const phoneNumber = normalizePhone(req.body?.phoneNumber);
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";
    const otpCode =
      typeof req.body?.otp === "string" ? req.body.otp.trim() : "";

    if (!name) {
      res.status(400).json({ error: "Name is required." });
      return;
    }
    if (!ALLOWED_GENDERS.includes(gender)) {
      res.status(400).json({ error: "Select a valid gender." });
      return;
    }
    if (!dateOfBirth) {
      res.status(400).json({
        error: "Enter a valid date of birth (YYYY-MM-DD). You must be 18+.",
      });
      return;
    }
    if (!phoneNumber) {
      res.status(400).json({ error: "Enter a valid 10-digit phone number." });
      return;
    }
    if (password.length < 6) {
      res
        .status(400)
        .json({ error: "Password must be at least 6 characters." });
      return;
    }
    if (!/^\d{6}$/.test(otpCode)) {
      res.status(400).json({ error: "Enter the 6-digit OTP." });
      return;
    }

    const existingUser = await prisma.user.findUnique({
      where: { phoneNumber },
    });
    if (existingUser) {
      res.status(409).json({
        error: "This phone number is already registered. Please log in.",
      });
      return;
    }

    const otpCheck = await verifyOtpForPhone(phoneNumber, otpCode);
    if (!otpCheck.ok) {
      res.status(400).json({ error: otpCheck.error });
      return;
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await prisma.user.create({
      data: {
        name,
        gender,
        dateOfBirth,
        phoneNumber,
        passwordHash,
      },
    });

    await prisma.otp.delete({ where: { phoneNumber } });

    const token = createToken(user.id);
    res.status(201).json({ token, user: toSafeUser(user) });
  } catch (error) {
    console.error("signup verify error:", error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// Log In: phone number + password (no OTP)
authRouter.post("/login", async (req: Request, res: Response) => {
  try {
    const phoneNumber = normalizePhone(req.body?.phoneNumber);
    const password =
      typeof req.body?.password === "string" ? req.body.password : "";

    if (!phoneNumber) {
      res.status(400).json({ error: "Enter a valid 10-digit phone number." });
      return;
    }
    if (!password) {
      res.status(400).json({ error: "Password is required." });
      return;
    }

    const user = await prisma.user.findUnique({ where: { phoneNumber } });
    if (!user) {
      res.status(404).json({
        error: "No account found with this phone number. Please sign up.",
      });
      return;
    }

    const isPasswordCorrect = await bcrypt.compare(password, user.passwordHash);
    if (!isPasswordCorrect) {
      res.status(401).json({ error: "Wrong password. Please try again." });
      return;
    }

    const token = createToken(user.id);
    res.json({ token, user: toSafeUser(user) });
  } catch (error) {
    console.error("login error:", error);
    res.status(500).json({ error: "Something went wrong. Please try again." });
  }
});

// Forgot Password Step 1: check user exists, create 5-min OTP, print to terminal
authRouter.post(
  "/forgot-password/request-otp",
  async (req: Request, res: Response) => {
    try {
      const phoneNumber = normalizePhone(req.body?.phoneNumber);
      if (!phoneNumber) {
        res.status(400).json({ error: "Enter a valid 10-digit phone number." });
        return;
      }

      const user = await prisma.user.findUnique({ where: { phoneNumber } });
      if (!user) {
        res.status(404).json({
          error: "No account found with this phone number. Please sign up.",
        });
        return;
      }

      await createAndPrintOtp(phoneNumber, "Forgot Password");
      res.json({ ok: true });
    } catch (error) {
      console.error("forgot-password request-otp error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Forgot Password Step 2: verify OTP before showing password reset fields
authRouter.post(
  "/forgot-password/verify-otp",
  async (req: Request, res: Response) => {
    try {
      const phoneNumber = normalizePhone(req.body?.phoneNumber);
      const otpCode =
        typeof req.body?.otp === "string" ? req.body.otp.trim() : "";

      if (!phoneNumber) {
        res.status(400).json({ error: "Enter a valid 10-digit phone number." });
        return;
      }
      if (!/^\d{6}$/.test(otpCode)) {
        res.status(400).json({ error: "Enter the 6-digit OTP." });
        return;
      }

      const otpCheck = await verifyOtpForPhone(phoneNumber, otpCode);
      if (!otpCheck.ok) {
        res.status(400).json({ error: otpCheck.error });
        return;
      }

      res.json({ ok: true });
    } catch (error) {
      console.error("forgot-password verify-otp error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);

// Forgot Password Step 3: re-verify OTP, save user's new password, log user in
authRouter.post(
  "/forgot-password/reset",
  async (req: Request, res: Response) => {
    try {
      const phoneNumber = normalizePhone(req.body?.phoneNumber);
      const otpCode =
        typeof req.body?.otp === "string" ? req.body.otp.trim() : "";
      const newPassword =
        typeof req.body?.newPassword === "string" ? req.body.newPassword : "";

      if (!phoneNumber) {
        res.status(400).json({ error: "Enter a valid 10-digit phone number." });
        return;
      }
      if (!/^\d{6}$/.test(otpCode)) {
        res.status(400).json({ error: "Enter the 6-digit OTP." });
        return;
      }
      if (newPassword.length < 6) {
        res
          .status(400)
          .json({ error: "Password must be at least 6 characters." });
        return;
      }

      const user = await prisma.user.findUnique({ where: { phoneNumber } });
      if (!user) {
        res.status(404).json({
          error: "No account found with this phone number. Please sign up.",
        });
        return;
      }

      const otpCheck = await verifyOtpForPhone(phoneNumber, otpCode);
      if (!otpCheck.ok) {
        res.status(400).json({ error: otpCheck.error });
        return;
      }

      const passwordHash = await bcrypt.hash(newPassword, 10);

      const updatedUser = await prisma.user.update({
        where: { id: user.id },
        data: { passwordHash },
      });

      await prisma.otp.delete({ where: { phoneNumber } });

      const token = createToken(updatedUser.id);
      res.json({
        token,
        user: toSafeUser(updatedUser),
      });
    } catch (error) {
      console.error("forgot-password reset error:", error);
      res
        .status(500)
        .json({ error: "Something went wrong. Please try again." });
    }
  }
);
