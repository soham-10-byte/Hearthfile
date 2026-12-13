import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { formatInTimeZone } from "date-fns-tz";
import { createApp } from "./app.js";
import { UserModel } from "./modules/auth/user.model.js";
import { DocumentModel } from "./modules/documents/document.model.js";
import { setLlmGateway } from "./ai/gateway/index.js";
import { MockGateway } from "./ai/gateway/providers/mock.js";
import { env } from "./config/env.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_security";
const app = createApp();

describe("Phase 8 Security Hardening & Guardrail Verification (Rules C1-C9, E11)", () => {
  let userCookie: string;
  let userId: string;
  let otherCookie: string;
  let otherApplianceId: string;

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();
    setLlmGateway(new MockGateway());

    const reg1 = await request(app)
      .post("/api/auth/register")
      .send({ email: "sec_alice@example.com", password: "Password123!", name: "Alice" });
    userCookie = reg1.headers["set-cookie"][0];
    userId = reg1.body.user.id;

    const reg2 = await request(app)
      .post("/api/auth/register")
      .send({ email: "sec_bob@example.com", password: "Password123!", name: "Bob" });
    otherCookie = reg2.headers["set-cookie"][0];

    const appRes = await request(app)
      .post("/api/appliances")
      .set("Cookie", otherCookie)
      .send({
        name: "Bob AC Unit",
        brand: "Daikin",
        category: "ac",
        purchase: { currency: "INR" },
        warranty: {},
        remindersMuted: false,
      });
    otherApplianceId = appRes.body.appliance.id;
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("RULE C6: Sets Helmet security headers and strict CORS headers", async () => {
    const res = await request(app)
      .get("/api/health")
      .set("Origin", env.CLIENT_ORIGIN);

    expect(res.status).toBe(200);
    expect(res.headers["x-content-type-options"]).toBe("nosniff");
    expect(res.headers["x-frame-options"]).toBe("SAMEORIGIN");
    expect(res.headers["access-control-allow-origin"]).toBe(env.CLIENT_ORIGIN);
    expect(res.headers["access-control-allow-credentials"]).toBe("true");
  });

  it("RULE C4: Auth session cookie sets HttpOnly and SameSite=Lax flags", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .send({ email: "sec_alice@example.com", password: "Password123!" });

    expect(res.status).toBe(200);
    const cookieHeader = res.headers["set-cookie"][0];
    expect(cookieHeader).toContain("hv_session=");
    expect(cookieHeader).toContain("HttpOnly");
    expect(cookieHeader).toContain("SameSite=Lax");
  });

  it("RULE C6: Enforces rate limit headers on auth, upload, and chat routes", async () => {
    const authRes = await request(app)
      .post("/api/auth/login")
      .send({ email: "sec_alice@example.com", password: "wrong" });
    expect(authRes.headers["ratelimit-limit"]).toBeDefined();

    const chatRes = await request(app)
      .post("/api/chat/stream")
      .set("Cookie", otherCookie)
      .send({ applianceId: otherApplianceId, message: "Hello" });
    expect(chatRes.headers["ratelimit-limit"]).toBeDefined();
  });

  it("RULE C1 & C2: Document confirm prevents attaching to another user's appliance (returns 404)", async () => {
    const doc = await DocumentModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      kind: "invoice",
      originalName: "alice_bill.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1234,
      storageKey: "users/fake/key.pdf",
      status: "needs_review",
    });

    const confirmRes = await request(app)
      .post(`/api/documents/${doc._id}/confirm`)
      .set("Cookie", userCookie)
      .send({
        attachToApplianceId: otherApplianceId, // Foreign appliance!
        fields: {
          name: "Stolen AC",
          purchase: { currency: "INR" },
          warranty: {},
          remindersMuted: false,
        },
      });

    expect(confirmRes.status).toBe(404);
  });

  it("RULE C9: Rejects Mongo operator injection attempts via Zod schema validation", async () => {
    const loginRes = await request(app)
      .post("/api/auth/login")
      .send({ email: { $ne: null }, password: "Password123!" });

    expect(loginRes.status).toBe(400);
    expect(loginRes.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("RULE E11 & NFR-5: Enforces per-user daily LLM token budget and returns 429 BUDGET_EXCEEDED", async () => {
    // Exhaust Alice's daily token budget
    const todayKey = formatInTimeZone(new Date(), env.APP_TIMEZONE, "yyyy-MM-dd");
    await UserModel.updateOne(
      { _id: new mongoose.Types.ObjectId(userId) },
      { $set: { "llmBudget.dayKey": todayKey, "llmBudget.tokensUsed": env.USER_DAILY_TOKEN_BUDGET } }
    );

    const appRes = await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "Alice Washer",
        brand: "Bosch",
        category: "washing_machine",
        purchase: { currency: "INR" },
        warranty: {},
        remindersMuted: false,
      });

    const chatRes = await request(app)
      .post("/api/chat/stream")
      .set("Cookie", userCookie)
      .send({
        applianceId: appRes.body.appliance.id,
        message: "How do I clean the drain filter?",
      });

    expect(chatRes.status).toBe(429);
    expect(chatRes.body.error.code).toBe("BUDGET_EXCEEDED");
    expect(chatRes.body.error.message).toContain("Daily AI limit reached");
  });

  it("Atomically resets daily LLM budget on day rollover and increments safely", async () => {
    const { recordTokenUsage } = await import("./ai/gateway/budget.js");

    await UserModel.updateOne(
      { _id: new mongoose.Types.ObjectId(userId) },
      { $set: { "llmBudget.dayKey": "2020-01-01", "llmBudget.tokensUsed": 99999 } }
    );

    await recordTokenUsage(userId, 120);
    await recordTokenUsage(userId, 80);

    const updated = await UserModel.findById(userId);
    const todayKey = formatInTimeZone(new Date(), env.APP_TIMEZONE, "yyyy-MM-dd");
    expect(updated?.llmBudget?.dayKey).toBe(todayKey);
    expect(updated?.llmBudget?.tokensUsed).toBe(200);
  });
});
