import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  handleListNotifications,
  handleMarkRead,
  handleMarkAllRead,
  handleTriggerScan,
} from "./reminder.controller.js";

export const notificationRouter = Router();
notificationRouter.use(requireAuth);
notificationRouter.get("/", handleListNotifications);
notificationRouter.patch("/read-all", handleMarkAllRead);
notificationRouter.patch("/:id/read", handleMarkRead);

export const reminderRouter = Router();
reminderRouter.use(requireAuth);
reminderRouter.post("/scan", handleTriggerScan);
