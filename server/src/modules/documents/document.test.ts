import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { UserModel } from "../auth/user.model.js";
import { DocumentModel } from "./document.model.js";
import { ApplianceModel } from "../appliances/appliance.model.js";
import { getStorage } from "../../lib/storage/index.js";

const TEST_DB_URI = process.env.MONGODB_URI_DOCS || "mongodb://localhost:27017/homevault_test_documents";

// Valid file buffers with real magic bytes
const VALID_PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
);

const VALID_PNG_BUFFER = Buffer.from([
  0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0x00, 0x00, 0x00, 0x0d, 0x49,
  0x48, 0x44, 0x52, 0x00, 0x00, 0x00, 0x01, 0x00, 0x00, 0x00, 0x01, 0x08, 0x06,
  0x00, 0x00, 0x00, 0x1f, 0x15, 0xc4, 0x89, 0x00, 0x00, 0x00, 0x0a, 0x49, 0x44,
  0x41, 0x54, 0x78, 0x9c, 0x63, 0x00, 0x01, 0x00, 0x00, 0x05, 0x00, 0x01, 0x0d,
  0x0a, 0x2d, 0xb4, 0x00, 0x00, 0x00, 0x00, 0x49, 0x45, 0x4e, 0x44, 0xae, 0x42,
  0x60, 0x82,
]);

// Fake file (plain ASCII text disguised as .pdf)
const SPOOFED_EXE_OR_TEXT = Buffer.from("MZ fake executable header or plain text without pdf signature");

describe("Document Upload & Storage (/api/documents) - US-2, Rule C5", () => {
  const app = createApp();
  let userACookie: any;
  let userBCookie: any;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
  });

  afterAll(async () => {
    await DocumentModel.deleteMany({});
    await ApplianceModel.deleteMany({});
    await UserModel.deleteMany({});
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await DocumentModel.deleteMany({});
    await ApplianceModel.deleteMany({});
    await UserModel.deleteMany({});

    // Register User A
    const resA = await request(app).post("/api/auth/register").send({
      email: "doc_usera@example.com",
      password: "password123",
      name: "Doc User A",
    });
    userACookie = resA.headers["set-cookie"];

    // Register User B
    const resB = await request(app).post("/api/auth/register").send({
      email: "doc_userb@example.com",
      password: "password123",
      name: "Doc User B",
    });
    userBCookie = resB.headers["set-cookie"];
  });

  it("rejects unauthenticated upload with 401", async () => {
    const res = await request(app)
      .post("/api/documents")
      .attach("file", VALID_PDF_BUFFER, "bill.pdf");

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("POST /api/documents accepts valid PDF and returns 202 with queued status", async () => {
    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", userACookie)
      .field("kindHint", "invoice")
      .attach("file", VALID_PDF_BUFFER, "croma_bill.pdf");

    expect(res.status).toBe(202);
    expect(res.body.document).toBeDefined();
    expect(res.body.document.originalName).toBe("croma_bill.pdf");
    expect(res.body.document.mimeType).toBe("application/pdf");
    expect(res.body.document.status).toBe("queued");
    expect(res.body.document.kind).toBe("invoice");
  });

  it("POST /api/documents accepts valid PNG image and stores it privately", async () => {
    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", userACookie)
      .attach("file", VALID_PNG_BUFFER, "warranty_card.png");

    expect(res.status).toBe(202);
    expect(res.body.document.mimeType).toBe("image/png");

    const docId = res.body.document.id;
    const dbDoc = await DocumentModel.findById(docId);
    expect(dbDoc).toBeDefined();
    expect(dbDoc!.storageKey).toMatch(/^users\//);

    // Verify storage file exists
    const exists = await getStorage().exists(dbDoc!.storageKey);
    expect(exists).toBe(true);
  });

  it("SECURITY: Rejects magic-byte spoofed file (e.g. text/exe renamed to .pdf)", async () => {
    const res = await request(app)
      .post("/api/documents")
      .set("Cookie", userACookie)
      .attach("file", SPOOFED_EXE_OR_TEXT, "fake_invoice.pdf");

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("UPLOAD_REJECTED");
    expect(res.body.error.message).toMatch(/File content does not match allowed types/);
  });

  it("GET /api/documents/:id/file streams authorized file content to owner", async () => {
    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", userACookie)
      .attach("file", VALID_PDF_BUFFER, "invoice_stream.pdf");

    const docId = uploadRes.body.document.id;

    const streamRes = await request(app)
      .get(`/api/documents/${docId}/file`)
      .set("Cookie", userACookie);

    expect(streamRes.status).toBe(200);
    expect(streamRes.headers["content-type"]).toBe("application/pdf");
    expect(streamRes.headers["content-disposition"]).toMatch(/invoice_stream\.pdf/);
    expect(streamRes.body).toEqual(VALID_PDF_BUFFER);
  });

  it("SECURITY: Cross-user access to documents returns 404 (Rules C1, C2, C5)", async () => {
    // User A uploads document
    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", userACookie)
      .attach("file", VALID_PDF_BUFFER, "private_user_a.pdf");

    const docId = uploadRes.body.document.id;

    // User B tries to view metadata
    const getRes = await request(app)
      .get(`/api/documents/${docId}`)
      .set("Cookie", userBCookie);
    expect(getRes.status).toBe(404);
    expect(getRes.body.error.code).toBe("NOT_FOUND");

    // User B tries to stream/download private file
    const streamRes = await request(app)
      .get(`/api/documents/${docId}/file`)
      .set("Cookie", userBCookie);
    expect(streamRes.status).toBe(404);
    expect(streamRes.body.error.code).toBe("NOT_FOUND");

    // User B tries to delete User A's document
    const delRes = await request(app)
      .delete(`/api/documents/${docId}`)
      .set("Cookie", userBCookie);
    expect(delRes.status).toBe(404);
  });

  it("DELETE /api/documents/:id removes document from DB and storage", async () => {
    const uploadRes = await request(app)
      .post("/api/documents")
      .set("Cookie", userACookie)
      .attach("file", VALID_PDF_BUFFER, "delete_me.pdf");

    const docId = uploadRes.body.document.id;
    const dbDocBefore = await DocumentModel.findById(docId);
    expect(dbDocBefore).toBeDefined();

    const delRes = await request(app)
      .delete(`/api/documents/${docId}`)
      .set("Cookie", userACookie);
    expect(delRes.status).toBe(204);

    const dbDocAfter = await DocumentModel.findById(docId);
    expect(dbDocAfter).toBeNull();

    const fileStillExists = await getStorage().exists(dbDocBefore!.storageKey);
    expect(fileStillExists).toBe(false);
  });
});
