import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { UserModel } from "../auth/user.model.js";
import { ApplianceModel } from "../appliances/appliance.model.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_user";
const app = createApp();

describe("Phase 7: User Settings, Data Export & Account Deletion (US-16, NFR-4)", () => {
  let userCookie: string;
  let userId: string;

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();

    // Register User
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "privacy_user@example.com",
        password: "Password123!",
        name: "Privacy User",
      });
    userCookie = regRes.headers["set-cookie"][0];
    userId = regRes.body.user.id;

    // Create an appliance for user
    await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "Microwave Oven",
        brand: "LG",
        category: "microwave",
        purchase: { currency: "INR" },
        warranty: {},
        remindersMuted: false,
      });
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("updates and retrieves user reminder settings and timezone", async () => {
    // 1. Get settings
    const getRes = await request(app)
      .get("/api/user/settings")
      .set("Cookie", userCookie);

    expect(getRes.status).toBe(200);
    expect(getRes.body.email).toBe("privacy_user@example.com");
    expect(getRes.body.settings.remindersEnabled).toBe(true);

    // 2. Patch settings
    const patchRes = await request(app)
      .patch("/api/user/settings")
      .set("Cookie", userCookie)
      .send({
        name: "Updated Name",
        timezone: "America/New_York",
        remindersEnabled: false,
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.name).toBe("Updated Name");
    expect(patchRes.body.timezone).toBe("America/New_York");
    expect(patchRes.body.settings.remindersEnabled).toBe(false);
  });

  it("PRD US-16: Exports full machine-readable JSON archive of user data", async () => {
    const exportRes = await request(app)
      .get("/api/user/export")
      .set("Cookie", userCookie);

    expect(exportRes.status).toBe(200);
    expect(exportRes.headers["content-type"]).toContain("application/json");
    expect(exportRes.headers["content-disposition"]).toContain("hearthfile_export_");

    expect(exportRes.body.exportedAt).toBeDefined();
    expect(exportRes.body.user.email).toBe("privacy_user@example.com");
    expect(exportRes.body.appliances.length).toBe(1);
    expect(exportRes.body.appliances[0].name).toBe("Microwave Oven");
  });

  it("PRD US-16: Full account deletion wipes user and all associated records", async () => {
    const deleteRes = await request(app)
      .delete("/api/user/account")
      .set("Cookie", userCookie);

    expect(deleteRes.status).toBe(200);
    expect(deleteRes.body.success).toBe(true);

    // Verify user document deleted
    const user = await UserModel.findById(userId);
    expect(user).toBeNull();

    // Verify appliances deleted
    const appliances = await ApplianceModel.find({ userId });
    expect(appliances.length).toBe(0);

    // Verify subsequent requests are unauthenticated (401)
    const subsequentRes = await request(app)
      .get("/api/appliances")
      .set("Cookie", userCookie);
    expect(subsequentRes.status).toBe(401);
  });
});
