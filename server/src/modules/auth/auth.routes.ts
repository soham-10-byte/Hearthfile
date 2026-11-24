import { Router } from "express";
import { handleRegister, handleLogin, handleLogout, handleMe } from "./auth.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { authRateLimiter } from "../../middleware/rateLimit.js";

const router = Router();

router.post("/register", authRateLimiter, handleRegister);
router.post("/login", authRateLimiter, handleLogin);
router.post("/logout", handleLogout);
router.get("/me", requireAuth, handleMe);

export { router as authRouter };
