import express, { Express, Request, Response } from "express";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { env } from "./config/env.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { errorMiddleware } from "./middleware/error.js";
import { AppError } from "./lib/errors.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { applianceRouter } from "./modules/appliances/appliance.routes.js";
import { documentRouter } from "./modules/documents/document.routes.js";
import { chatRouter } from "./modules/chat/chat.routes.js";
import { notificationRouter, reminderRouter } from "./modules/reminders/reminder.routes.js";
import { draftRouter } from "./modules/drafts/draft.routes.js";
import { userRouter } from "./modules/user/user.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";

export function createApp(customRoutes?: (app: Express) => void): Express {
  const app = express();

  // Security headers
  app.use(helmet());

  // Strict CORS
  app.use(
    cors({
      origin: env.CLIENT_ORIGIN,
      credentials: true,
      methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
      allowedHeaders: ["Content-Type", "Authorization", "x-request-id", "x-csrf-token"],
    })
  );

  // Body parsing and cookies
  app.use(express.json({ limit: "2mb" }));
  app.use(express.urlencoded({ extended: true, limit: "2mb" }));
  app.use(cookieParser());

  // Request ID
  app.use(requestIdMiddleware);

  // Health check endpoint
  app.get("/api/health", (_req: Request, res: Response) => {
    res.status(200).json({
      status: "ok",
      timestamp: new Date().toISOString(),
      uptime: process.uptime(),
      env: env.NODE_ENV,
    });
  });

  // Feature routers
  app.use("/api/auth", authRouter);
  app.use("/api/appliances", applianceRouter);
  app.use("/api/documents", documentRouter);
  app.use("/api/chat", chatRouter);
  app.use("/api/notifications", notificationRouter);
  app.use("/api/reminders", reminderRouter);
  app.use("/api/drafts", draftRouter);
  app.use("/api/user", userRouter);
  app.use("/api/admin", adminRouter);

  // Optional custom / test routes injected before the 404 handler
  if (customRoutes) {
    customRoutes(app);
  }

  // Catch unhandled API routes -> 404
  app.all("/api/*", (_req: Request, _res: Response, next) => {
    next(AppError.notFound("API route not found"));
  });

  // Central error handling
  app.use(errorMiddleware);

  return app;
}
