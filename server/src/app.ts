import express, { Express, Request, Response } from "express";
import path from "node:path";
import { existsSync } from "node:fs";
import helmet from "helmet";
import cors from "cors";
import cookieParser from "cookie-parser";
import { clerkMiddleware } from "@clerk/express";
import { env } from "./config/env.js";
import { isClerkConfigured } from "./middleware/auth.js";
import { requestIdMiddleware } from "./middleware/requestId.js";
import { errorMiddleware } from "./middleware/error.js";
import { AppError } from "./lib/errors.js";
import { authRouter } from "./modules/auth/auth.routes.js";
import { applianceRouter } from "./modules/appliances/appliance.routes.js";
import { documentRouter } from "./modules/documents/document.routes.js";
import { chatRouter } from "./modules/chat/chat.routes.js";
import { notificationRouter, reminderRouter } from "./modules/reminders/reminder.routes.js";
import { warrantyReminderScan } from "./modules/reminders/reminder.service.js";
import { draftRouter } from "./modules/drafts/draft.routes.js";
import { userRouter } from "./modules/user/user.routes.js";
import { adminRouter } from "./modules/admin/admin.routes.js";

export function createApp(customRoutes?: (app: Express) => void): Express {
  const app = express();

  // Security headers (allow Clerk external scripts/frames when Clerk is enabled)
  app.use(
    helmet({
      contentSecurityPolicy: isClerkConfigured() ? false : undefined,
    })
  );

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

  // Attach Clerk middleware when Clerk API keys are configured
  if (isClerkConfigured()) {
    app.use(
      clerkMiddleware({
        publishableKey: env.CLERK_PUBLISHABLE_KEY,
        secretKey: env.CLERK_SECRET_KEY,
      })
    );
  }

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

  // External cron scheduler endpoint per IMPLEMENTATION_PLAN.md Risk Register
  app.post("/api/internal/run-reminders", async (req: Request, res: Response, next) => {
    try {
      const providedSecret = req.headers["x-cron-secret"];
      if (env.INTERNAL_CRON_SECRET) {
        if (providedSecret !== env.INTERNAL_CRON_SECRET) {
          throw AppError.unauthenticated("Invalid cron secret");
        }
      } else if (env.NODE_ENV === "production") {
        throw AppError.forbidden("INTERNAL_CRON_SECRET is not configured");
      }

      const result = await warrantyReminderScan();
      res.status(200).json({ success: true, result });
    } catch (err) {
      next(err);
    }
  });

  // Optional custom / test routes injected before the 404 handler
  if (customRoutes) {
    customRoutes(app);
  }

  // Catch unhandled API routes -> 404
  app.all("/api/*", (_req: Request, _res: Response, next) => {
    next(AppError.notFound("API route not found"));
  });

  // Serve built React SPA in unified container / production deployments
  if (env.NODE_ENV === "production" || env.SERVE_STATIC) {
    const candidateDirs = [
      path.resolve(process.cwd(), "client/dist"),
      path.resolve(process.cwd(), "../client/dist"),
    ];
    const clientDistDir = candidateDirs.find((dir) => existsSync(path.join(dir, "index.html")));
    if (clientDistDir) {
      app.use(express.static(clientDistDir));
      app.get("*", (_req: Request, res: Response) => {
        res.sendFile(path.join(clientDistDir, "index.html"));
      });
    }
  }

  // Central error handling
  app.use(errorMiddleware);

  return app;
}
