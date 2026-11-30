import { Request, Response, NextFunction } from "express";
import { verifyToken } from "../modules/auth/jwt.js";
import { UserModel } from "../modules/auth/user.model.js";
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

export async function requireAuth(req: Request, _res: Response, next: NextFunction): Promise<void> {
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

  const userExists = await UserModel.exists({ _id: payload.userId });
  if (!userExists) {
    next(AppError.unauthenticated("User account not found. Please log in again."));
    return;
  }

  req.user = payload;
  next();
}
