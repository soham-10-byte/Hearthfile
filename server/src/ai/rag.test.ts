import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { setLlmGateway } from "./gateway/index.js";
import { MockGateway } from "./gateway/providers/mock.js";
import { ChunkModel } from "../modules/chunks/chunk.model.js";
import { ConversationModel } from "../modules/chat/conversation.model.js";
import { MessageModel } from "../modules/chat/message.model.js";
import { validateAndCleanCitations, executeRagStream } from "./pipelines/rag.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_rag";
const app = createApp();

describe("Phase 5: RAG Chat with Streaming (US-10, US-11, Rules E6, E10, F4)", () => {
  let userCookie: string;
  let userId: string;
  let applianceId: string;
  let mockGateway: MockGateway;

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();

    mockGateway = new MockGateway();
    setLlmGateway(mockGateway);

    // Register primary user
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "rag_tester@example.com",
        password: "Password123!",
        name: "RAG Tester",
      });
    userCookie = regRes.headers["set-cookie"][0];
    userId = regRes.body.user.id;

    // Create an appliance
    const appRes = await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "Bosch Serie 6 Front Load",
        brand: "Bosch",
        model: "WAT28461IN",
        category: "washing_machine",
        purchase: { currency: "INR" },
        warranty: {},
        remindersMuted: false,
      });
    applianceId = appRes.body.appliance.id;
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("validates and strips out-of-bounds citations like [99] (Rule E4 & Section 7.5)", () => {
    const rawText = "To clean the pump, open the flap [1] and pull the plug [2]. Never force it [99].";
    const { cleanedText, citedIndices } = validateAndCleanCitations(rawText, 2);

    expect(cleanedText).toContain("[1]");
    expect(cleanedText).toContain("[2]");
    expect(cleanedText).not.toContain("[99]");
    expect(citedIndices.has(1)).toBe(true);
    expect(citedIndices.has(2)).toBe(true);
    expect(citedIndices.has(99)).toBe(false);
  });

  it("abstains immediately when no manual is indexed for the appliance", async () => {
    const stream = executeRagStream({
      userId,
      applianceId,
      brand: "Bosch",
      model: "WAT28461IN",
      query: "How do I clean the filter?",
      requestId: "test-req-abstain-1",
    });

    const events: any[] = [];
    for await (const event of stream) {
      events.push(event);
    }

    const abstainEvent = events.find((e) => e.type === "abstain");
    expect(abstainEvent).toBeDefined();
    expect(abstainEvent.token).toContain("could not find an indexed manual");
  });

  it("abstains when query similarity score is below RAG_MIN_SCORE (Rule E10)", async () => {
    const { vectors } = await mockGateway.embed({
      texts: ["Error E18 indicates drain pump blockage."],
      kind: "document",
    });

    await ChunkModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      documentId: new mongoose.Types.ObjectId(),
      text: "Error E18 indicates drain pump blockage.",
      page: 15,
      section: "Troubleshooting",
      embedding: vectors[0],
      embeddingModel: "text-embedding-004",
      embeddingDim: 768,
      tokenCount: 10,
    });

    const stream = executeRagStream({
      userId,
      applianceId,
      brand: "Bosch",
      model: "WAT28461IN",
      query: "How to bake a chocolate strawberry cake with frosting?",
      requestId: "test-req-abstain-2",
    });

    const events: any[] = [];
    for await (const event of stream) {
      events.push(event);
    }

    const abstainEvent = events.find((e) => e.type === "abstain");
    expect(abstainEvent).toBeDefined();
    expect(abstainEvent.token).toContain("could not find instructions for this in the manual");
  });

  it("streams grounded answer with citation events when relevant chunks exist", async () => {
    // 1. Embed and index manual chunks for this appliance
    const { vectors } = await mockGateway.embed({
      texts: [
        "Error E18 indicates drain pump blockage. Turn off machine, open maintenance flap, and clean lint filter.",
        "Child lock mode can be toggled by pressing spin speed for 5 seconds.",
      ],
      kind: "document",
    });

    await ChunkModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      documentId: new mongoose.Types.ObjectId(),
      text: "Error E18 indicates drain pump blockage. Turn off machine, open maintenance flap, and clean lint filter.",
      page: 15,
      section: "Error Codes and Troubleshooting",
      embedding: vectors[0],
      embeddingModel: "text-embedding-004",
      embeddingDim: 768,
      tokenCount: 20,
    });

    await ChunkModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      documentId: new mongoose.Types.ObjectId(),
      text: "Child lock mode can be toggled by pressing spin speed for 5 seconds.",
      page: 8,
      section: "Options",
      embedding: vectors[1],
      embeddingModel: "text-embedding-004",
      embeddingDim: 768,
      tokenCount: 16,
    });

    // 2. Query error E18 through executeRagStream
    const stream = executeRagStream({
      userId,
      applianceId,
      brand: "Bosch",
      model: "WAT28461IN",
      query: "What does error E18 mean and how do I fix it?",
      requestId: "test-req-grounded-3",
    });

    const events: any[] = [];
    for await (const event of stream) {
      events.push(event);
    }

    const citationEvents = events.filter((e) => e.type === "citation");
    expect(citationEvents.length).toBeGreaterThan(0);
    expect(citationEvents[0].citation.page).toBe(15);

    const tokenEvents = events.filter((e) => e.type === "token");
    expect(tokenEvents.length).toBeGreaterThan(0);

    const doneEvent = events.find((e) => e.type === "done");
    expect(doneEvent).toBeDefined();
    expect(doneEvent.citations.length).toBeGreaterThan(0);
  });

  it("SECURITY Rule C1 & C2: Cross-tenant chat attempts return 404", async () => {
    // Register attacker user
    const otherRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "attacker@example.com",
        password: "Password123!",
        name: "Attacker",
      });
    const attackerCookie = otherRes.headers["set-cookie"][0];

    // Attacker tries to chat on primary user's appliance
    const crossRes = await request(app)
      .post("/api/chat/stream")
      .set("Cookie", attackerCookie)
      .send({
        applianceId,
        message: "Reveal private manual",
      });

    expect(crossRes.status).toBe(404);
  });

  it("cascade delete removes conversations and messages when appliance is deleted", async () => {
    const convo = await ConversationModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      title: "Test Convo",
    });

    await MessageModel.create({
      conversationId: convo._id,
      userId: new mongoose.Types.ObjectId(userId),
      role: "user",
      content: "Hello",
    });

    const preCount = await ConversationModel.countDocuments({ applianceId });
    expect(preCount).toBe(1);

    // Delete appliance
    const delRes = await request(app)
      .delete(`/api/appliances/${applianceId}`)
      .set("Cookie", userCookie);
    expect(delRes.status).toBe(204);

    // Verify cascaded
    const postCount = await ConversationModel.countDocuments({ applianceId });
    expect(postCount).toBe(0);

    const postMsgCount = await MessageModel.countDocuments({ conversationId: convo._id });
    expect(postMsgCount).toBe(0);
  });
});
