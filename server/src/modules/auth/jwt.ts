import jwt from "jsonwebtoken";
import { Response } from "express";
import { env } from "../../config/env.js";

export interface TokenPayload {
  userId: string;
  email: string;
  tokenVersion?: number;
}

const COOKIE_NAME = "hv_session";

export function signToken(payload: TokenPayload): string {
  return jwt.sign(payload, env.JWT_SECRET, {
    algorithm: "HS256",
    expiresIn: "7d",
  });
}

export function verifyToken(token: string): TokenPayload | null {
  try {
    const decoded = jwt.verify(token, env.JWT_SECRET, { algorithms: ["HS256"] });
    if (
      !decoded ||
      typeof decoded !== "object" ||
      typeof decoded.userId !== "string" ||
      typeof decoded.email !== "string"
    ) {
      return null;
    }
    return {
      userId: decoded.userId,
      email: decoded.email,
      tokenVersion: typeof decoded.tokenVersion === "number" ? decoded.tokenVersion : 0,
    };
  } catch {
    return null;
  }
}

export function setAuthCookie(res: Response, token: string): void {
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "lax",
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    path: "/",
  });
}

export function clearAuthCookie(res: Response): void {
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    secure: env.COOKIE_SECURE,
    sameSite: "lax",
    path: "/",
  });
}
