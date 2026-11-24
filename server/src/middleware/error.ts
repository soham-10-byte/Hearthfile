import { Request, Response, NextFunction } from "express";
import { ZodError } from "zod";
import { AppError, ErrorEnvelope } from "../lib/errors.js";
import { logger } from "../lib/logger.js";

export function errorMiddleware(
  err: unknown,
  req: Request,
  res: Response,
  _next: NextFunction
): void {
  const requestId = req.requestId || "unknown";

  if (err instanceof AppError) {
    if (err.status >= 500) {
      logger.error({ err, requestId, path: req.path }, "Application error: 5xx");
    }
    const envelope: ErrorEnvelope = {
      error: {
        code: err.code,
        message: err.message,
        details: err.details,
        requestId,
      },
    };
    res.status(err.status).json(envelope);
    return;
  }

  if (err instanceof ZodError || (typeof err === "object" && err !== null && (err as { name?: string }).name === "ZodError")) {
    const zodErr = err as ZodError;
    const envelope: ErrorEnvelope = {
      error: {
        code: "VALIDATION_ERROR",
        message: "Invalid request data",
        details: zodErr.errors,
        requestId,
      },
    };
    res.status(400).json(envelope);
    return;
  }

  // Unhandled / system errors
  logger.error({ err, requestId, path: req.path }, "Unhandled internal error");

  const envelope: ErrorEnvelope = {
    error: {
      code: "INTERNAL",
      message: "An unexpected error occurred. Please try again later.",
      requestId,
    },
  };
  res.status(500).json(envelope);
}
