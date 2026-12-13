import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { LlmLogModel } from "../../ai/gateway/llmLog.model.js";
import { MessageModel } from "../chat/message.model.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_admin";
const app = createApp();

describe("Phase 8: Admin LLM Usage & Telemetry Endpoint (/api/admin/llm-usage)", () => {
  let userCookie: string;
  let userId: string;

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();

    const regRes = await request(app)
      .post("/api/auth/register")
      .send({ email: "obs_user@example.com", password: "Password123!", name: "Obs User" });
    userCookie = regRes.headers["set-cookie"][0];
    userId = regRes.body.user.id;
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("computes p50/p95 latency, cost, validation failure rate, and abstain rate accurately", async () => {
    const uid = new mongoose.Types.ObjectId(userId);
    const reqId = "req-obs-1";

    // Seed 6 LLM logs across tasks
    await LlmLogModel.insertMany([
      { userId: uid, requestId: reqId, task: "extract", provider: "gemini", model: "gemini-1.5-flash", promptVersion: "extract.v1", inputTokens: 1000, outputTokens: 200, costUsd: 0.0005, latencyMs: 500, status: "ok" },
      { userId: uid, requestId: reqId, task: "extract", provider: "gemini", model: "gemini-1.5-flash", promptVersion: "extract.v1", inputTokens: 1000, outputTokens: 200, costUsd: 0.0005, latencyMs: 1200, status: "validation_failed" },
      { userId: uid, requestId: reqId, task: "classify", provider: "gemini", model: "gemini-1.5-flash-8b", promptVersion: "classify.v1", inputTokens: 200, outputTokens: 50, costUsd: 0.0001, latencyMs: 250, status: "ok" },
      { userId: uid, requestId: reqId, task: "rag_answer", provider: "gemini", model: "gemini-1.5-flash", promptVersion: "rag_answer.v1", inputTokens: 1500, outputTokens: 300, costUsd: 0.0008, latencyMs: 900, status: "ok" },
      { userId: uid, requestId: reqId, task: "rag_answer", provider: "gemini", model: "gemini-1.5-flash", promptVersion: "rag_answer.v1", inputTokens: 1500, outputTokens: 300, costUsd: 0.0008, latencyMs: 6000, status: "ok" },
    ]);

    // Seed assistant messages with abstentions
    const convId = new mongoose.Types.ObjectId();
    await MessageModel.insertMany([
      { conversationId: convId, userId: uid, role: "assistant", content: "Clean the drain pump [1].", abstained: false },
      { conversationId: convId, userId: uid, role: "assistant", content: "Not found in manual.", abstained: true },
    ]);

    const res = await request(app)
      .get("/api/admin/llm-usage")
      .set("Cookie", userCookie);

    expect(res.status).toBe(200);
    expect(res.body.summary.totalCalls).toBe(5);
    expect(res.body.summary.totalInputTokens).toBe(5200);
    expect(res.body.summary.totalOutputTokens).toBe(1050);
    expect(res.body.summary.p50LatencyMs).toBe(900);
    expect(res.body.summary.p95LatencyMs).toBe(6000);
    expect(res.body.summary.validationFailureRate).toBe(0.2); // 1/5
    expect(res.body.summary.abstainRate).toBe(0.5); // 1/2
    expect(res.body.summary.alerts.length).toBeGreaterThanOrEqual(2); // >10% validation fail + >5000ms p95
    expect(res.body.byTask.length).toBe(3);
    expect(res.body.recentLogs.length).toBe(5);
  });

  it("requires authentication", async () => {
    const res = await request(app).get("/api/admin/llm-usage");
    expect(res.status).toBe(401);
  });

  it("ignores scope=global and never returns another user's telemetry logs", async () => {
    const otherUid = new mongoose.Types.ObjectId();
    await LlmLogModel.create({
      userId: otherUid,
      requestId: "other-req",
      task: "classify",
      provider: "gemini",
      model: "gemini-3.5-flash-lite",
      promptVersion: "v1",
      inputTokens: 9999,
      outputTokens: 111,
      costUsd: 0.99,
      latencyMs: 500,
      status: "ok",
    });

    const res = await request(app)
      .get("/api/admin/llm-usage?scope=global")
      .set("Cookie", userCookie);

    expect(res.status).toBe(200);
    expect(res.body.summary.totalCalls).toBe(0);
    expect(res.body.recentLogs).toHaveLength(0);
  });
});
