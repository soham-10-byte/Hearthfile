import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { setLlmGateway } from "./gateway/index.js";
import { MockGateway } from "./gateway/providers/mock.js";
import { DocumentModel } from "../modules/documents/document.model.js";
import { ChunkModel } from "../modules/chunks/chunk.model.js";
import { retrieve } from "../modules/chunks/vector.service.js";
import { sweepStuckDocuments } from "../modules/documents/document.sweeper.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_manual";
const app = createApp();

describe("Manual Ingestion, Chunking & Vector Search (Phase 4)", () => {
  let userCookie: string;
  let userId: string;
  let applianceId: string;
  let mockGateway: MockGateway;

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();

    // Set up mock gateway
    mockGateway = new MockGateway();
    setLlmGateway(mockGateway);

    // Register user
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "manual_tester@example.com",
        password: "Password123!",
        name: "Manual Tester",
      });
    userCookie = regRes.headers["set-cookie"][0];
    userId = regRes.body.user.id;

    // Create an appliance to attach the manual to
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

  it("stores chunks and enables vector retrieval scoped to user and appliance (Rules C1 & C2)", async () => {
    // Generate embeddings using the mock gateway
    const { vectors } = await mockGateway.embed({
      texts: [
        "Error code E18 means the drain pump is blocked. Open service flap and clean pump lint filter.",
        "Child lock feature can be activated by pressing RPM and Finished-in buttons for 3 seconds.",
      ],
      kind: "document",
    });

    await ChunkModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      documentId: new mongoose.Types.ObjectId(),
      text: "Error code E18 means the drain pump is blocked. Open service flap and clean pump lint filter.",
      page: 14,
      section: "Error Codes and Troubleshooting",
      embedding: vectors[0],
      embeddingModel: "text-embedding-004",
      embeddingDim: 768,
      tokenCount: 22,
    });

    await ChunkModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      documentId: new mongoose.Types.ObjectId(),
      text: "Child lock feature can be activated by pressing RPM and Finished-in buttons for 3 seconds.",
      page: 8,
      section: "Program Options",
      embedding: vectors[1],
      embeddingModel: "text-embedding-004",
      embeddingDim: 768,
      tokenCount: 20,
    });

    // 1. Query matching chunks
    const results = await retrieve({
      userId,
      applianceId,
      query: "drain blocked E18 filter",
      topK: 5,
    });

    expect(results).toBeDefined();
    expect(results.length).toBeGreaterThan(0);
    expect(results[0].text).toContain("Error code E18");

    // 2. Query via REST endpoint GET /api/appliances/:id/manual/search
    const searchRes = await request(app)
      .get(`/api/appliances/${applianceId}/manual/search?q=drain+blocked`)
      .set("Cookie", userCookie);

    expect(searchRes.status).toBe(200);
    expect(searchRes.body.count).toBeGreaterThan(0);
    expect(searchRes.body.results[0].section).toBe("Error Codes and Troubleshooting");

    // 3. SECURITY Rule C1 & C2: Cross-tenant search returns empty / 404
    const otherUserRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "other_tenant@example.com",
        password: "Password123!",
        name: "Other Tenant",
      });
    const otherCookie = otherUserRes.headers["set-cookie"][0];

    // Other user attempts to query the first user's appliance
    const crossRes = await request(app)
      .get(`/api/appliances/${applianceId}/manual/search?q=drain`)
      .set("Cookie", otherCookie);

    // Tenant isolation returns 404 because appliance does not belong to other user
    expect(crossRes.status).toBe(404);
  });

  it("cascade delete removes chunks when appliance is deleted", async () => {
    await ChunkModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      documentId: new mongoose.Types.ObjectId(),
      text: "Maintenance and drum clean cycle instructions.",
      page: 20,
      section: "Maintenance",
      embedding: new Array(768).fill(0.02),
      embeddingModel: "text-embedding-004",
      embeddingDim: 768,
      tokenCount: 15,
    });

    const preCount = await ChunkModel.countDocuments({ applianceId: new mongoose.Types.ObjectId(applianceId) });
    expect(preCount).toBe(1);

    // Delete appliance
    const delRes = await request(app)
      .delete(`/api/appliances/${applianceId}`)
      .set("Cookie", userCookie);
    expect(delRes.status).toBe(204);

    // Verify chunks are cascaded
    const postCount = await ChunkModel.countDocuments({ applianceId: new mongoose.Types.ObjectId(applianceId) });
    expect(postCount).toBe(0);
  });

  it("sweeper detects stuck document jobs and marks them failed", async () => {
    // Create a document stuck in chunking from 30 minutes ago
    const stuckDoc = await DocumentModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      kind: "manual",
      status: "chunking",
      originalName: "large_manual.pdf",
      storageKey: "test-stuck-key",
      mimeType: "application/pdf",
      sizeBytes: 2048,
    });

    // Artificially age updatedAt to 25 mins ago
    await DocumentModel.updateOne(
      { _id: stuckDoc._id },
      { $set: { updatedAt: new Date(Date.now() - 25 * 60 * 1000) } },
      { timestamps: false }
    );

    const sweptCount = await sweepStuckDocuments(15 * 60 * 1000);
    expect(sweptCount).toBeGreaterThanOrEqual(1);

    const updated = await DocumentModel.findById(stuckDoc._id);
    expect(updated!.status).toBe("failed");
    expect(updated!.failure?.step).toBe("chunking");
    expect(updated!.failure?.message).toContain("timed out");
  });
});
