import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import { handleGetLlmUsage } from "./admin.controller.js";

export const adminRouter = Router();

adminRouter.use(requireAuth);

adminRouter.get("/llm-usage", handleGetLlmUsage);
