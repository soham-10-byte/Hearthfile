import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  handleGetSettings,
  handleUpdateSettings,
  handleExportData,
  handleDeleteAccount,
} from "./user.controller.js";

export const userRouter = Router();

userRouter.use(requireAuth);

userRouter.get("/settings", handleGetSettings);
userRouter.patch("/settings", handleUpdateSettings);
userRouter.get("/export", handleExportData);
userRouter.delete("/account", handleDeleteAccount);
