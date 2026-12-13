import { Types } from "mongoose";
import { format, addDays } from "date-fns";
import { ReminderModel, IReminder } from "./reminder.model.js";
import { ApplianceModel } from "../appliances/appliance.model.js";
import { mailerService } from "../../services/mailer.js";
import { logger } from "../../lib/logger.js";

export interface ScanOptions {
  now?: Date;
  sendEmail?: boolean;
  userId?: string;
}

export interface ScanResult {
  scannedCount: number;
  createdReminders: number;
  emailsSent: number;
  skippedDuplicates: number;
}

const CATEGORY_TIPS: Record<string, string> = {
  ac: "Check cooling performance, refrigerant pressure, and clean dust filters before warranty coverage expires.",
  washing_machine: "Inspect water inlet/drain pipes for leaks and check if the drum makes unusual vibration or noise during spin cycle.",
  refrigerator: "Verify freezer frost levels and ensure door gasket seals tightly to prevent compressor strain.",
  microwave: "Test turntable rotation, door latch, and heating efficiency before coverage lapses.",
  water_purifier: "Check TDS levels and verify if filter membrane replacement is covered under warranty terms.",
  geyser: "Inspect thermostat and heating element for mineral scale buildup.",
  dishwasher: "Check spray arms and door seals for leaks before warranty ends.",
  tv: "Check display panel for dead pixels, line artifacts, or backlight uniformity issues.",
};

export const TARGET_OFFSETS = [30, 7, 1]; // PRD US-13: 30, 7, and 1 day before warranty ends

/**
 * Deterministic warranty expiration reminder scanner per AI_SYSTEM_DESIGN.md Section 9 and Rule FR-11.
 * Pure, idempotent, with injectable clock for reliable testing.
 */
export async function warrantyReminderScan(options: ScanOptions = {}): Promise<ScanResult> {
  const baseDate = options.now ? new Date(options.now) : new Date();
  const shouldSendEmail = options.sendEmail !== false;

  let scannedCount = 0;
  let createdReminders = 0;
  let emailsSent = 0;
  let skippedDuplicates = 0;

  for (const offset of TARGET_OFFSETS) {
    const targetDate = addDays(baseDate, offset);
    const dayStart = new Date(
      Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 0, 0, 0, 0)
    );
    const dayEnd = new Date(
      Date.UTC(targetDate.getUTCFullYear(), targetDate.getUTCMonth(), targetDate.getUTCDate(), 23, 59, 59, 999)
    );

    // Query appliances with warranty endDate on the target calendar day and reminders not muted
    const queryFilter: Record<string, unknown> = {
      "warranty.endDate": { $gte: dayStart, $lte: dayEnd },
      remindersMuted: { $ne: true },
    };
    if (options.userId) {
      queryFilter.userId = new Types.ObjectId(options.userId);
    }

    const appliances = await ApplianceModel.find(queryFilter).populate("userId");

    scannedCount += appliances.length;

    for (const appliance of appliances) {
      const user = appliance.userId as any;
      if (!user || !user.email) continue;
      if (user.settings && user.settings.remindersEnabled === false) continue;

      const endDateFormatted = format(appliance.warranty.endDate!, "yyyy-MM-dd");
      const category = appliance.category || "other";
      const tip = CATEGORY_TIPS[category];

      const title =
        offset === 1
          ? `Warranty expires tomorrow for ${appliance.brand ? `${appliance.brand} ` : ""}${appliance.name}`
          : `Warranty expiring in ${offset} days: ${appliance.brand ? `${appliance.brand} ` : ""}${appliance.name}`;

      const message = `The manufacturer warranty for ${appliance.brand ? `${appliance.brand} ` : ""}${appliance.name}${
        appliance.model ? ` (${appliance.model})` : ""
      } ends on ${endDateFormatted}.`;

      let reminderDoc: IReminder;
      try {
        reminderDoc = await ReminderModel.create({
          userId: user._id,
          applianceId: appliance._id,
          warrantyEndDate: appliance.warranty.endDate,
          offsetDays: offset,
          title,
          message,
          tip,
          read: false,
          emailSent: false,
        });
        createdReminders++;
      } catch (err: any) {
        // E11000 duplicate key error means this reminder was already generated -> skip idempotently!
        if (err?.code === 11000) {
          skippedDuplicates++;
          continue;
        }
        logger.error({ err: err?.message, applianceId: appliance._id }, "Failed creating reminder record");
        continue;
      }

      // Send email if requested
      if (shouldSendEmail && user.email) {
        try {
          await mailerService.sendWarrantyReminder({
            to: user.email,
            userName: user.name || "Customer",
            applianceName: appliance.name,
            brand: appliance.brand || undefined,
            model: appliance.model || undefined,
            warrantyEndDate: endDateFormatted,
            daysRemaining: offset,
            tip,
          });

          await ReminderModel.findByIdAndUpdate(reminderDoc._id, {
            emailSent: true,
            emailSentAt: new Date(),
          });
          emailsSent++;
        } catch (mailErr: any) {
          logger.warn(
            { err: mailErr?.message, reminderId: reminderDoc._id },
            "Failed sending reminder email; in-app notification remains intact"
          );
        }
      }
    }
  }

  logger.info(
    { scannedCount, createdReminders, emailsSent, skippedDuplicates },
    "Warranty reminder scan completed"
  );

  return { scannedCount, createdReminders, emailsSent, skippedDuplicates };
}

/**
 * List user notifications / reminders with unread count
 */
export async function listUserNotifications(userId: string, limit = 50) {
  const [items, unreadCount] = await Promise.all([
    ReminderModel.find({ userId: new Types.ObjectId(userId) })
      .populate("applianceId", "name brand model category")
      .sort({ createdAt: -1 })
      .limit(limit)
      .lean(),
    ReminderModel.countDocuments({ userId: new Types.ObjectId(userId), read: false }),
  ]);

  return {
    items: items.map((r) => ({
      id: r._id.toString(),
      applianceId: (r.applianceId as any)?._id?.toString() || (r.applianceId as any)?.toString(),
      applianceName: (r.applianceId as any)?.name,
      brand: (r.applianceId as any)?.brand,
      model: (r.applianceId as any)?.model,
      category: (r.applianceId as any)?.category,
      offsetDays: r.offsetDays,
      title: r.title,
      message: r.message,
      tip: r.tip,
      read: r.read,
      readAt: r.readAt?.toISOString() || null,
      emailSent: r.emailSent,
      createdAt: r.createdAt.toISOString(),
    })),
    unreadCount,
  };
}

/**
 * Mark a single notification as read
 */
export async function markNotificationAsRead(userId: string, reminderId: string) {
  const updated = await ReminderModel.findOneAndUpdate(
    { _id: new Types.ObjectId(reminderId), userId: new Types.ObjectId(userId) },
    { read: true, readAt: new Date() },
    { new: true }
  );
  return !!updated;
}

/**
 * Mark all notifications as read for user
 */
export async function markAllNotificationsAsRead(userId: string) {
  await ReminderModel.updateMany(
    { userId: new Types.ObjectId(userId), read: false },
    { read: true, readAt: new Date() }
  );
  return true;
}
