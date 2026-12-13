import { Request, Response, NextFunction } from "express";
import { RegisterSchema, LoginSchema } from "@homevault/shared";
import { registerUser, loginUser, getCurrentUser } from "./auth.service.js";
import { setAuthCookie, clearAuthCookie, verifyToken } from "./jwt.js";
import { UserModel } from "./user.model.js";
import { isClerkConfigured } from "../../middleware/auth.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";

function assertLocalAuthAllowed(req: Request): void {
  if (isClerkConfigured() && env.NODE_ENV !== "test") {
    throw AppError.forbidden("Local password authentication is disabled when Clerk is configured.");
  }
  if (!req.is("application/json")) {
    throw AppError.validation("Content-Type must be application/json");
  }
}

export async function handleRegister(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    assertLocalAuthAllowed(req);
    const input = RegisterSchema.parse(req.body);
    const { user, token } = await registerUser(input);
    setAuthCookie(res, token);
    res.status(201).json({ user });
  } catch (error) {
    next(error);
  }
}

export async function handleLogin(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    assertLocalAuthAllowed(req);
    const input = LoginSchema.parse(req.body);
    const { user, token } = await loginUser(input);
    setAuthCookie(res, token);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}

export async function handleLogout(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const token = req.cookies?.hv_session;
    if (token) {
      const payload = verifyToken(token);
      if (payload?.userId) {
        await UserModel.updateOne({ _id: payload.userId }, { $inc: { tokenVersion: 1 } });
      }
    }
    clearAuthCookie(res);
    res.status(200).json({ success: true, message: "Logged out successfully" });
  } catch (error) {
    next(error);
  }
}

export async function handleMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await getCurrentUser(req.user!.userId);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}
