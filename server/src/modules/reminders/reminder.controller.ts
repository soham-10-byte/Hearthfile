import { Request, Response, NextFunction } from "express";
import {
  listUserNotifications,
  markNotificationAsRead,
  markAllNotificationsAsRead,
  warrantyReminderScan,
} from "./reminder.service.js";
import { AppError } from "../../lib/errors.js";

export async function handleListNotifications(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const result = await listUserNotifications(userId);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleMarkRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const reminderId = req.params.id;
    const ok = await markNotificationAsRead(userId, reminderId);
    if (!ok) {
      throw AppError.notFound("Notification not found");
    }
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

export async function handleMarkAllRead(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    await markAllNotificationsAsRead(userId);
    res.status(200).json({ success: true });
  } catch (error) {
    next(error);
  }
}

export async function handleTriggerScan(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    // Can be invoked by authenticated user or admin/internal cron
    const result = await warrantyReminderScan({
      now: req.body?.date ? new Date(req.body.date) : undefined,
      sendEmail: req.body?.sendEmail ?? true,
    });
    res.status(200).json({ success: true, result });
  } catch (error) {
    next(error);
  }
}
