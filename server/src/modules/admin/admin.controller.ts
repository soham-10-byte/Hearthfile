import { Request, Response, NextFunction } from "express";
import { getLlmUsageStats } from "./admin.service.js";

export async function handleGetLlmUsage(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const requestedScope = typeof req.query.scope === "string" ? req.query.scope : undefined;
    const stats = await getLlmUsageStats(userId, requestedScope);
    res.status(200).json(stats);
  } catch (error) {
    next(error);
  }
}
