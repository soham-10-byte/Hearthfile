import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../modules/auth/jwt.js";
import { AppError } from "../lib/errors.js";

declare global {
  namespace Express {
    interface Request {
      user?: {
        userId: string;
        email: string;
      };
    }
  }
}

export function requireAuth(req: Request, _res: Response, next: NextFunction): void {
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

  req.user = payload;
  next();
}
