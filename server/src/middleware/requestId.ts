import { randomUUID } from "node:crypto";
import { Request, Response, NextFunction } from "express";

declare global {
  namespace Express {
    interface Request {
      requestId: string;
    }
  }
}

const SAFE_REQUEST_ID = /^[A-Za-z0-9._-]{1,64}$/;

export function requestIdMiddleware(req: Request, res: Response, next: NextFunction): void {
  const raw = req.headers["x-request-id"];
  const reqId = typeof raw === "string" && SAFE_REQUEST_ID.test(raw) ? raw : randomUUID();
  req.requestId = reqId;
  res.setHeader("x-request-id", reqId);
  next();
}
