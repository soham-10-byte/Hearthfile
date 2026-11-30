import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { setLlmGateway } from "./gateway/index.js";
import { MockGateway } from "./gateway/providers/mock.js";
import { ChunkModel } from "../modules/chunks/chunk.model.js";
import { ConversationModel } from "../modules/chat/conversation.model.js";
import { MessageModel } from "../modules/chat/message.model.js";
import { validateAndCleanCitations } from "./pipelines/rag.js";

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
    const res = await request(app)
      .post("/api/chat/stream")
      .set("Cookie", userCookie)
      .send({
        applianceId,
        message: "How do I clean the filter?",
      });

    expect(res.status).toBe(200);
    expect(res.text).toContain("event: abstain");
    expect(res.text).toContain("could not find an indexed manual");
    expect(res.text).toContain('"abstained":true');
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

    const res = await request(app)
      .post("/api/chat/stream")
      .set("Cookie", userCookie)
      .send({
        applianceId,
        message: "How to bake a chocolate strawberry cake with frosting?",
      });

    expect(res.status).toBe(200);
    expect(res.text).toContain("event: abstain");
    expect(res.text).toContain("could not find instructions for this in the manual");
    expect(res.text).toContain('"abstained":true');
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

    // 2. Query error E18
    const chatRes = await request(app)
      .post("/api/chat/stream")
      .set("Cookie", userCookie)
      .send({
        applianceId,
        message: "What does error E18 mean and how do I fix it?",
      });

    expect(chatRes.status).toBe(200);
    expect(chatRes.headers["content-type"]).toContain("text/event-stream");
    expect(chatRes.text).toContain("event: conversation");
    expect(chatRes.text).toContain("event: token");
    expect(chatRes.text).toContain("event: citation");
    expect(chatRes.text).toContain("event: done");

    // 3. Verify conversation and message persistence in DB
    const convos = await ConversationModel.find({ userId, applianceId });
    expect(convos.length).toBe(1);

    const messages = await MessageModel.find({ conversationId: convos[0]._id }).sort({ createdAt: 1 });
    expect(messages.length).toBe(2);
    expect(messages[0].role).toBe("user");
    expect(messages[0].content).toContain("error E18");

    expect(messages[1].role).toBe("assistant");
    expect(messages[1].citations.length).toBeGreaterThan(0);
    expect(messages[1].citations[0].page).toBe(15);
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
