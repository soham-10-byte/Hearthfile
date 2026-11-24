import { Request, Response, NextFunction } from "express";
import { RegisterSchema, LoginSchema } from "@homevault/shared";
import { registerUser, loginUser, getCurrentUser } from "./auth.service.js";
import { setAuthCookie, clearAuthCookie } from "./jwt.js";

export async function handleRegister(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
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
    const input = LoginSchema.parse(req.body);
    const { user, token } = await loginUser(input);
    setAuthCookie(res, token);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}

export async function handleLogout(_req: Request, res: Response): Promise<void> {
  clearAuthCookie(res);
  res.status(200).json({ success: true, message: "Logged out successfully" });
}

export async function handleMe(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await getCurrentUser(req.user!.userId);
    res.status(200).json({ user });
  } catch (error) {
    next(error);
  }
}
