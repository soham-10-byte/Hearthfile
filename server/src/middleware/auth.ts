import { Request, Response, NextFunction } from "express";
import { getAuth, createClerkClient } from "@clerk/express";
import { verifyToken } from "../modules/auth/jwt.js";
import { UserModel } from "../modules/auth/user.model.js";
import { findOrCreateUserByClerkId } from "../modules/auth/auth.service.js";
import { env } from "../config/env.js";
import { AppError } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        email: string;
        clerkId?: string;
      };
    }
  }
}

export type ClerkUserFetcher = (clerkUserId: string) => Promise<{ email: string; name: string }>;

let customClerkFetcherForTest: ClerkUserFetcher | null = null;
let customClerkAuthExtractorForTest: ((req: Request) => string | null) | null = null;

export function setClerkTestHooks(hooks: {
  getUserId?: ((req: Request) => string | null) | null;
  fetchUser?: ClerkUserFetcher | null;
}): void {
  customClerkAuthExtractorForTest = hooks.getUserId ?? null;
  customClerkFetcherForTest = hooks.fetchUser ?? null;
}

export function isClerkConfigured(): boolean {
  return Boolean(env.CLERK_SECRET_KEY && env.CLERK_PUBLISHABLE_KEY);
}

async function fetchClerkProfile(clerkUserId: string): Promise<{ email: string; name: string }> {
  if (customClerkFetcherForTest) {
    return customClerkFetcherForTest(clerkUserId);
  }

  const client = createClerkClient({
    secretKey: env.CLERK_SECRET_KEY,
    publishableKey: env.CLERK_PUBLISHABLE_KEY,
  });

  const clerkUser = await client.users.getUser(clerkUserId);
  const primaryEmailObj =
    clerkUser.emailAddresses.find((e) => e.id === clerkUser.primaryEmailAddressId) ||
    clerkUser.emailAddresses[0];

  const email = primaryEmailObj?.emailAddress;
  if (!email) {
    throw AppError.unauthenticated("Clerk user account is missing an email address.");
  }
  if (primaryEmailObj?.verification?.status !== "verified") {
    throw AppError.unauthenticated("Verified primary email address is required.");
  }

  const name =
    [clerkUser.firstName, clerkUser.lastName].filter(Boolean).join(" ").trim() ||
    clerkUser.username ||
    email.split("@")[0];

  return { email, name };
}

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
  try {
    // 1. Check Clerk authentication if configured or test hook active
    let clerkUserId: string | null = null;
    if (customClerkAuthExtractorForTest) {
      clerkUserId = customClerkAuthExtractorForTest(req);
    } else if (isClerkConfigured()) {
      const auth = getAuth(req);
      clerkUserId = auth?.userId || null;
    }

    if (clerkUserId) {
      let existingUser = await UserModel.findOne({ clerkId: clerkUserId }).lean();
      let resolvedId: string;
      let resolvedEmail: string;

      if (existingUser) {
        resolvedId = existingUser._id.toString();
        resolvedEmail = existingUser.email;
      } else {
        const profile = await fetchClerkProfile(clerkUserId);
        const createdOrLinked = await findOrCreateUserByClerkId({
          clerkId: clerkUserId,
          email: profile.email,
          name: profile.name,
        });
        resolvedId = createdOrLinked._id.toString();
        resolvedEmail = createdOrLinked.email;
      }

      req.user = {
        userId: resolvedId,
        email: resolvedEmail,
        clerkId: clerkUserId,
      };
      next();
      return;
    }

    // 2. Fallback to built-in httpOnly JWT cookie auth when Clerk is not used (e.g. local/CI tests)
    const allowFallback = !isClerkConfigured() || env.NODE_ENV === "test";
    if (!allowFallback) {
      next(AppError.unauthenticated("Please sign in with Clerk to continue"));
      return;
    }

    const token = req.cookies?.hv_session;
    if (!token) {
      next(AppError.unauthenticated("Please log in to continue"));
      return;
    }

    const payload = verifyToken(token);
    if (!payload) {
      next(AppError.unauthenticated("Session expired or invalid. Please log in again."));
      return;
    }

    const dbUser = await UserModel.findById(payload.userId).select("tokenVersion").lean();
    if (!dbUser) {
      next(AppError.unauthenticated("User account not found. Please log in again."));
      return;
    }
    if ((dbUser.tokenVersion ?? 0) !== (payload.tokenVersion ?? 0)) {
      next(AppError.unauthenticated("Session has been revoked. Please log in again."));
      return;
    }

    req.user = payload;
    next();
  } catch (err) {
    logger.warn({ err }, "Authentication verification failed");
    next(err instanceof AppError ? err : AppError.unauthenticated("Authentication failed"));
  }
}
