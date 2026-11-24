import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { UserModel } from "../modules/auth/user.model.js";
import { DocumentModel } from "../modules/documents/document.model.js";
import { ApplianceModel } from "../modules/appliances/appliance.model.js";
import { LlmLogModel } from "./gateway/llmLog.model.js";
import { setLlmGateway, MockGateway } from "./gateway/index.js";
import { classifyDocument } from "./pipelines/classify.js";
import { extractDocument } from "./pipelines/extract.js";

const TEST_DB_URI = process.env.MONGODB_URI_EXTRACTION || "mongodb://localhost:27017/homevault_test_extraction";

const VALID_PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
);

describe("AI Pipelines & Document Extraction (Phase 3) - US-3, Rules E1-E5, E12", () => {
  const app = createApp();
  let userCookie: any;
  let userId: string;
  let mockGateway: MockGateway;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    mockGateway = new MockGateway();
    setLlmGateway(mockGateway);
  });

  afterAll(async () => {
    await LlmLogModel.deleteMany({});
    await DocumentModel.deleteMany({});
    await ApplianceModel.deleteMany({});
    await UserModel.deleteMany({});
    await mongoose.disconnect();
    setLlmGateway(null);
  });

  beforeEach(async () => {
    await LlmLogModel.deleteMany({});
    await DocumentModel.deleteMany({});
    await ApplianceModel.deleteMany({});
    await UserModel.deleteMany({});

    // Register test user
    const res = await request(app).post("/api/auth/register").send({
      email: "ai_tester@example.com",
      password: "password123",
      name: "AI Tester",
    });
    userCookie = res.headers["set-cookie"];
    userId = res.body.user.id;
  });

  it("classifyDocument pipeline identifies invoice and logs call", async () => {
    mockGateway.setFixtures({
      generateObjectResponse: {
        kind: "invoice",
        confidence: 0.95,
        reason: "Contains tax invoice header and itemized line items.",
      },
    });

    const res = await classifyDocument({
      text: "TAX INVOICE Reliance Retail Croma AC Model FTKM50U",
      userId,
      requestId: "req-classify-1",
    });

    expect(res.kind).toBe("invoice");
    expect(res.confidence).toBe(0.95);

    // Verify llm_logs populated per Rule E12
    const log = await LlmLogModel.findOne({ requestId: "req-classify-1" });
    expect(log).toBeDefined();
    expect(log!.task).toBe("classify");
    expect(log!.status).toBe("ok");
  });

  it("extractDocument derives warranty end date if not printed and checks confidence", async () => {
    mockGateway.setFixtures({
      generateObjectResponse: {
        product: {
          name: "Daikin Inverter AC",
          brand: "Daikin",
          model: "FTKM50U",
          serialNumber: "DKN-123",
          category: "ac",
        },
        purchase: {
          date: "2024-01-15",
          seller: "Croma Retail",
          amount: 45000,
          currency: "INR",
          invoiceNumber: "INV-99",
        },
        warranty: {
          durationMonths: 12,
          endDate: null, // End date not printed on bill!
          terms: "1 year complete, 10 years on compressor",
        },
        fieldConfidence: {
          "product.brand": 0.95,
          "product.model": 0.9,
          "purchase.date": 0.95,
          "product.serialNumber": 0.6, // Low confidence on serial
        },
        notes: null,
      },
    });

    const result = await extractDocument({
      text: "TAX INVOICE Daikin AC 2024-01-15 12 months warranty",
      userId,
      requestId: "req-extract-1",
    });

    expect(result.data.product.brand).toBe("Daikin");
    // End date derived: 2024-01-15 + 12 months - 1 day = 2025-01-14
    expect(result.data.warranty.endDate).toBe("2025-01-14");
    expect(result.isDerivedEndDate).toBe(true);

    // Review reason flagged for low confidence serial (< 0.7)
    expect(result.reviewReasons.some((r) => r.includes("product.serialNumber"))).toBe(true);
  });

  it("Rule E4: Schema failure on attempt 1 triggers repair loop and succeeds on attempt 2", async () => {
    // 1st call fails schema validation, 2nd call returns valid data
    mockGateway.setFixtures({
      validationFailureAttempts: 1,
      generateObjectResponse: {
        product: {
          name: "LG Washing Machine",
          brand: "LG",
          model: "FHM1207ZDL",
          serialNumber: "SN-991",
          category: "washing_machine",
        },
        purchase: {
          date: "2025-02-10",
          seller: "Amazon",
          amount: 32000,
          currency: "INR",
          invoiceNumber: "AMZN-11",
        },
        warranty: {
          durationMonths: 24,
          endDate: "2027-02-09",
          terms: "2 years comprehensive",
        },
        fieldConfidence: { "product.brand": 0.99 },
        notes: null,
      },
    });

    const result = await extractDocument({
      text: "LG Bill 2025-02-10",
      userId,
      requestId: "req-repair-test",
    });

    expect(result.data.product.brand).toBe("LG");

    // Verify both validation_failed and ok logs exist per Rule E12
    const logs = await LlmLogModel.find({ requestId: "req-repair-test" });
    expect(logs.length).toBe(2);
    expect(logs.some((l) => l.status === "validation_failed")).toBe(true);
    expect(logs.some((l) => l.status === "ok")).toBe(true);
  });

  it("Rule E5 / US-3: Confirm endpoint creates appliance only after user approves", async () => {
    // 1. User uploads a bill
    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", userCookie)
      .attach("file", VALID_PDF_BUFFER, "bill_for_confirm.pdf");

    expect(uploadRes.status).toBe(202);
    const documentId = uploadRes.body.document.id;

    // Verify Rule E5: Appliance is NOT persisted yet
    const preCount = await ApplianceModel.countDocuments({ userId });
    expect(preCount).toBe(0);

    // Wait briefly for background processor to complete extraction
    for (let i = 0; i < 20; i++) {
      const currentDoc = await DocumentModel.findById(documentId);
      if (currentDoc && currentDoc.status === "needs_review") {
        break;
      }
      await new Promise((r) => setTimeout(r, 50));
    }

    // 2. User confirms reviewed fields via POST /api/documents/:id/confirm
    const confirmRes = await request(app)
      .post(`/api/documents/${documentId}/confirm`)
      .set("Cookie", userCookie)
      .send({
        fields: {
          name: "Samsung Refrigerator 253L",
          brand: "Samsung",
          model: "RT28C",
          serialNumber: "SAM-88910",
          category: "refrigerator",
          purchase: {
            date: "2025-05-01",
            seller: "Samsung Plaza",
            amount: 25990,
            currency: "INR",
            invoiceNumber: "SP-881",
          },
          warranty: {
            durationMonths: 24,
            endDate: "2027-04-30",
            terms: "2 years comprehensive warranty",
          },
          remindersMuted: false,
        },
      });

    expect(confirmRes.status).toBe(200);
    expect(confirmRes.body.success).toBe(true);
    expect(confirmRes.body.appliance).toBeDefined();
    expect(confirmRes.body.appliance.name).toBe("Samsung Refrigerator 253L");
    expect(confirmRes.body.document.status).toBe("confirmed");

    // 3. Verify appliance is now created in DB
    const postCount = await ApplianceModel.countDocuments({ userId });
    expect(postCount).toBe(1);

    const docAfter = await DocumentModel.findById(documentId);
    expect(docAfter!.status).toBe("confirmed");
    expect(docAfter!.applianceId).toBeDefined();
  });

  it("POST /api/documents/:id/retry resets failed document to queued", async () => {
    // Create a failed document
    const doc = await DocumentModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      kind: "invoice",
      originalName: "failed_doc.pdf",
      mimeType: "application/pdf",
      sizeBytes: 1024,
      storageKey: `users/${userId}/doc_retry/sample.pdf`,
      status: "failed",
      failure: {
        step: "extraction",
        message: "Text was unreadable",
        at: new Date(),
      },
    });

    const retryRes = await request(app)
      .post(`/api/documents/${doc._id.toString()}/retry`)
      .set("Cookie", userCookie);

    expect(retryRes.status).toBe(200);
    expect(retryRes.body.document.status).toBe("queued");

    const updated = await DocumentModel.findById(doc._id);
    expect(updated!.status).toBe("queued");
    expect(updated!.failure).toBeNull();
  });
});
