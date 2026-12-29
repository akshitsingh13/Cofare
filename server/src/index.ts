import "dotenv/config";
import express, { Request, Response } from "express";
import cors from "cors";
import { prisma } from "./prisma";
import { authRouter } from "./routes/auth";
import { ridesRouter } from "./routes/rides";
import { requestsRouter } from "./routes/requests";
import { chatRouter } from "./routes/chat";
import { profileRouter } from "./routes/profile";
import { safetyRouter } from "./routes/safety";

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(cors());
app.use(express.json());

app.use((req: Request, _res: Response, next) => {
  console.log(`${req.method} ${req.url}`);
  next();
});

app.get("/health", async (_req: Request, res: Response) => {
  try {
    await prisma.$queryRaw`SELECT 1`;
    res.json({ status: "ok" });
  } catch (error) {
    console.error("Database health check failed:", error);
    res.status(500).json({ status: "error" });
  }
});

app.use("/auth", authRouter);
app.use("/rides", ridesRouter);
app.use("/requests", requestsRouter);
app.use("/chat", chatRouter);
app.use("/profile", profileRouter);
app.use("/safety", safetyRouter);

app.listen(PORT, "0.0.0.0", () => {
  console.log(`Server running on http://0.0.0.0:${PORT}`);
});
