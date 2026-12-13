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
    let scanDate: Date | undefined = undefined;
    if (req.body?.date !== undefined) {
      scanDate = new Date(req.body.date);
      if (Number.isNaN(scanDate.getTime())) {
        throw AppError.validation("Invalid scan date provided");
      }
    }

    // Strictly scoped to the authenticated user's own appliances
    const result = await warrantyReminderScan({
      now: scanDate,
      sendEmail: req.body?.sendEmail ?? true,
      userId: req.user!.userId,
    });
    res.status(200).json({ success: true, result });
  } catch (error) {
    next(error);
  }
}
