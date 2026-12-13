import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { addDays } from "date-fns";
import { createApp } from "../../app.js";
import { ReminderModel } from "./reminder.model.js";
import { warrantyReminderScan } from "./reminder.service.js";
import { mailerService } from "../../services/mailer.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_reminders";
const app = createApp();

describe("Phase 7: Reminders & Notifications (US-13, Rule FR-11)", () => {
  let userCookie: string;
  let appliance30Id: string;
  let appliance7Id: string;

  const mockToday = new Date("2026-06-01T00:00:00.000Z");

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();
    await ReminderModel.syncIndexes();
    mailerService.clearSentMails();

    // 1. Register User
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "reminder_user@example.com",
        password: "Password123!",
        name: "Reminder User",
      });
    userCookie = regRes.headers["set-cookie"][0];

    // 2. Create Appliance expiring in 30 days (AC)
    const expiry30 = addDays(mockToday, 30);
    const app30Res = await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "Daikin Inverter Split AC",
        brand: "Daikin",
        model: "FTKF50TV",
        category: "ac",
        purchase: { date: "2025-07-01", currency: "INR" },
        warranty: {
          durationMonths: 12,
          endDate: expiry30.toISOString().slice(0, 10),
        },
        remindersMuted: false,
      });
    appliance30Id = app30Res.body.appliance.id;

    // 3. Create Appliance expiring in 7 days (Washing Machine)
    const expiry7 = addDays(mockToday, 7);
    const app7Res = await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "Bosch Washing Machine",
        brand: "Bosch",
        model: "WAJ2426AIN",
        category: "washing_machine",
        purchase: { date: "2024-06-08", currency: "INR" },
        warranty: {
          durationMonths: 24,
          endDate: expiry7.toISOString().slice(0, 10),
        },
        remindersMuted: false,
      });
    appliance7Id = app7Res.body.appliance.id;

    // 4. Create Appliance expiring in 30 days but reminders MUTED
    await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "Sony Bravia OLED TV",
        brand: "Sony",
        model: "XR-55A80K",
        category: "tv",
        purchase: { date: "2025-07-01", currency: "INR" },
        warranty: {
          durationMonths: 12,
          endDate: expiry30.toISOString().slice(0, 10),
        },
        remindersMuted: true, // Muted!
      });
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("RULE FR-11: Idempotency: Scanning twice produces 0 duplicate reminders", async () => {
    // Run 1: Scans and creates reminders
    const run1 = await warrantyReminderScan({ now: mockToday, sendEmail: true });
    expect(run1.createdReminders).toBe(2); // 30-day AC and 7-day Washer (Muted TV skipped)
    expect(run1.emailsSent).toBe(2);
    expect(run1.skippedDuplicates).toBe(0);

    const initialRemindersCount = await ReminderModel.countDocuments();
    expect(initialRemindersCount).toBe(2);

    // Run 2: Re-scan immediately on the exact same date
    const run2 = await warrantyReminderScan({ now: mockToday, sendEmail: true });
    expect(run2.createdReminders).toBe(0);
    expect(run2.skippedDuplicates).toBe(2); // Exactly 2 duplicate reminders skipped!

    const postRemindersCount = await ReminderModel.countDocuments();
    expect(postRemindersCount).toBe(2); // Count unchanged!
  });

  it("generates category-specific proactive maintenance tips in reminder notifications", async () => {
    await warrantyReminderScan({ now: mockToday, sendEmail: true });

    const acReminder = await ReminderModel.findOne({ applianceId: appliance30Id });
    expect(acReminder).not.toBeNull();
    expect(acReminder?.offsetDays).toBe(30);
    expect(acReminder?.tip).toContain("Check cooling performance, refrigerant pressure");

    const washerReminder = await ReminderModel.findOne({ applianceId: appliance7Id });
    expect(washerReminder).not.toBeNull();
    expect(washerReminder?.offsetDays).toBe(7);
    expect(washerReminder?.tip).toContain("Inspect water inlet/drain pipes for leaks");
  });

  it("delivers reminder emails via mailer service with details and tips", async () => {
    await warrantyReminderScan({ now: mockToday, sendEmail: true });

    const sentMails = mailerService.getSentMails();
    expect(sentMails.length).toBe(2);
    expect(sentMails[0].to).toBe("reminder_user@example.com");
    expect(sentMails[0].subject).toContain("Daikin Inverter Split AC");
    expect(sentMails[0].text).toContain("Check cooling performance");
  });

  it("serves in-app notifications API with unread count and mark-as-read endpoints", async () => {
    await warrantyReminderScan({ now: mockToday, sendEmail: false });

    // 1. List notifications
    const listRes = await request(app)
      .get("/api/notifications")
      .set("Cookie", userCookie);

    expect(listRes.status).toBe(200);
    expect(listRes.body.unreadCount).toBe(2);
    expect(listRes.body.items.length).toBe(2);

    const firstNotificationId = listRes.body.items[0].id;

    // 2. Mark single notification as read
    const readRes = await request(app)
      .patch(`/api/notifications/${firstNotificationId}/read`)
      .set("Cookie", userCookie);

    expect(readRes.status).toBe(200);
    expect(readRes.body.success).toBe(true);

    const checkRes1 = await request(app)
      .get("/api/notifications")
      .set("Cookie", userCookie);
    expect(checkRes1.body.unreadCount).toBe(1);

    // 3. Mark all as read
    const readAllRes = await request(app)
      .patch("/api/notifications/read-all")
      .set("Cookie", userCookie);

    expect(readAllRes.status).toBe(200);

    const checkRes2 = await request(app)
      .get("/api/notifications")
      .set("Cookie", userCookie);
    expect(checkRes2.body.unreadCount).toBe(0);
  });

  it("exposes /api/internal/run-reminders and enforces INTERNAL_CRON_SECRET when configured", async () => {
    const { env } = await import("../../config/env.js");
    const origSecret = env.INTERNAL_CRON_SECRET;

    (env as any).INTERNAL_CRON_SECRET = "my-super-cron-secret";
    try {
      const unauthRes = await request(app).post("/api/internal/run-reminders");
      expect(unauthRes.status).toBe(401);

      const badRes = await request(app)
        .post("/api/internal/run-reminders")
        .set("x-cron-secret", "wrong-secret");
      expect(badRes.status).toBe(401);

      const okRes = await request(app)
        .post("/api/internal/run-reminders")
        .set("x-cron-secret", "my-super-cron-secret");
      expect(okRes.status).toBe(200);
      expect(okRes.body.success).toBe(true);
    } finally {
      (env as any).INTERNAL_CRON_SECRET = origSecret;
    }
  });

  it("fails closed with 403 on /api/internal/run-reminders when INTERNAL_CRON_SECRET is unset", async () => {
    const { env } = await import("../../config/env.js");
    const origSecret = env.INTERNAL_CRON_SECRET;
    (env as any).INTERNAL_CRON_SECRET = "";
    try {
      const res = await request(app).post("/api/internal/run-reminders");
      expect(res.status).toBe(403);
      expect(res.body.error.code).toBe("FORBIDDEN");
    } finally {
      (env as any).INTERNAL_CRON_SECRET = origSecret;
    }
  });

  it("scopes POST /api/reminders/scan strictly to the authenticated user and validates date", async () => {
    // Register second user with an appliance expiring in 30 days
    const bobReg = await request(app).post("/api/auth/register").send({
      email: "bob_reminder@example.com",
      password: "Password123!",
      name: "Bob",
    });
    const bobCookie = bobReg.headers["set-cookie"][0];
    const expiry30 = addDays(mockToday, 30);

    await request(app)
      .post("/api/appliances")
      .set("Cookie", bobCookie)
      .send({
        name: "Bob Dishwasher",
        brand: "Bosch",
        category: "dishwasher",
        purchase: { currency: "INR" },
        warranty: { endDate: expiry30.toISOString() },
        remindersMuted: false,
      });

    // Reject invalid date
    const badDateRes = await request(app)
      .post("/api/reminders/scan")
      .set("Cookie", userCookie)
      .send({ date: "not-a-date" });
    expect(badDateRes.status).toBe(400);

    // User A triggers scan -> only User A's appliances are processed (Bob gets 0 emails/notifications)
    const scanRes = await request(app)
      .post("/api/reminders/scan")
      .set("Cookie", userCookie)
      .send({ date: mockToday.toISOString() });

    expect(scanRes.status).toBe(200);
    const bobMails = mailerService
      .getSentMails()
      .filter((m) => m.to === "bob_reminder@example.com");
    expect(bobMails).toHaveLength(0);

    const bobNotifs = await request(app).get("/api/notifications").set("Cookie", bobCookie);
    expect(bobNotifs.body.unreadCount).toBe(0);
  });
});
