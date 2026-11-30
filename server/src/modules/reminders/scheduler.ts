import cron, { ScheduledTask } from "node-cron";
import { env } from "../../config/env.js";
import { warrantyReminderScan } from "./reminder.service.js";
import { logger } from "../../lib/logger.js";

let reminderTask: ScheduledTask | null = null;

export function startReminderScheduler(): void {
  if (env.NODE_ENV === "test") {
    logger.info("Reminder scheduler disabled in test environment");
    return;
  }

  const cronPattern = env.REMINDER_CRON || "0 9 * * *";

  reminderTask = cron.schedule(
    cronPattern,
    async () => {
      logger.info({ cronPattern }, "Starting scheduled warranty reminder scan");
      try {
        const result = await warrantyReminderScan();
        logger.info({ result }, "Scheduled warranty reminder scan finished");
      } catch (err: any) {
        logger.error({ err: err?.message }, "Error during scheduled warranty reminder scan");
      }
    },
    {
      timezone: env.APP_TIMEZONE,
    }
  );

  logger.info({ cronPattern, timezone: env.APP_TIMEZONE }, "Warranty reminder cron scheduler started");
}

export function stopReminderScheduler(): void {
  if (reminderTask) {
    reminderTask.stop();
    reminderTask = null;
    logger.info("Warranty reminder cron scheduler stopped");
  }
}
