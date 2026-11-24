import rateLimit from "express-rate-limit";
import { AppError } from "../lib/errors.js";

export const authRateLimiter = rateLimit({
  windowMs: 15 * 60 * 1000, // 15 minutes
  max: 20, // max 20 attempts per window per IP
  standardHeaders: true,
  legacyHeaders: false,
  handler: (_req, _res, next) => {
    next(AppError.rateLimited("Too many authentication attempts. Please try again after 15 minutes."));
  },
});
