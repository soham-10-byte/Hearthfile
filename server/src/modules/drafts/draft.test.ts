import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { mailerService } from "../../services/mailer.js";
import { DraftModel } from "./draft.model.js";
import { DocumentModel } from "../documents/document.model.js";
import { getStorage } from "../../lib/storage/index.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_drafts";
const app = createApp();

describe("Phase 7: Service Request Drafts & Approval-Based Dispatch (US-14, FR-10, Rule E8)", () => {
  let userCookie: string;
  let userId: string;
  let otherUserCookie: string;
  let applianceId: string;

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();
    mailerService.clearSentMails();

    // 1. Register User 1
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "alice_drafts@example.com",
        password: "Password123!",
        name: "Alice Drafts",
      });
    userCookie = regRes.headers["set-cookie"][0];
    userId = regRes.body.user.id;

    // 2. Register User 2
    const otherRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "bob_drafts@example.com",
        password: "Password123!",
        name: "Bob Drafts",
      });
    otherUserCookie = otherRes.headers["set-cookie"][0];

    // 3. Create Appliance for User 1 (Samsung Refrigerator)
    const appRes = await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "Samsung Double Door Refrigerator",
        brand: "Samsung",
        model: "RT28T3722S9",
        serialNumber: "SAM-REF-4545",
        category: "refrigerator",
        purchase: {
          date: "2024-03-10",
          seller: "Samsung Plaza",
          invoiceNumber: "INV-SAM-9090",
          currency: "INR",
        },
        warranty: {
          durationMonths: 24,
          endDate: "2026-03-10",
        },
        remindersMuted: false,
      });
    applianceId = appRes.body.appliance.id;
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("RULE E8 & FR-10: Draft creation and edits NEVER dispatch email directly", async () => {
    // 1. Create a draft directly in DB (as the agent tool does)
    const draft = await DraftModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      recipientEmail: "support.india@samsung.com",
      subject: "Service Request: Samsung RT28T3722S9 Cooling Problem",
      body: "My refrigerator is not cooling properly and making buzzing noises.",
      issueDescription: "Cooling problem and buzzing noise",
      status: "draft",
    });

    // Verify 0 emails were sent
    expect(mailerService.getSentMails().length).toBe(0);

    // 2. User edits draft through API
    const patchRes = await request(app)
      .patch(`/api/drafts/${draft._id}`)
      .set("Cookie", userCookie)
      .send({
        subject: "Urgent: Samsung RT28T3722S9 Cooling Defect",
        body: "Updated body: Please send a technician urgently.",
      });

    expect(patchRes.status).toBe(200);
    expect(patchRes.body.draft.subject).toContain("Urgent");

    // Strictly ensure STILL 0 emails were sent
    expect(mailerService.getSentMails().length).toBe(0);
  });

  it("RULE E8 & PRD US-14: Sending requires human approval click (POST /api/drafts/:id/send) and attaches purchase invoice", async () => {
    // 1. Upload mock invoice document for appliance
    const storage = getStorage();
    const storageKey = `invoices/${userId}/test_invoice.pdf`;
    const invoiceBuffer = Buffer.from("%PDF-1.4 Mock purchase receipt content");
    await storage.put(storageKey, invoiceBuffer, { mimeType: "application/pdf" });

    await DocumentModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      kind: "invoice",
      originalName: "Samsung_Official_Bill.pdf",
      storageKey,
      mimeType: "application/pdf",
      sizeBytes: invoiceBuffer.length,
      status: "confirmed",
    });

    // 2. Create draft
    const draft = await DraftModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      recipientEmail: "support.india@samsung.com",
      subject: "Service Request: Samsung RT28T3722S9 Defect",
      body: "Please service my refrigerator.",
      issueDescription: "Compressor clicking noise",
      status: "draft",
    });

    // 3. User clicks "Approve & Send"
    const sendRes = await request(app)
      .post(`/api/drafts/${draft._id}/send`)
      .set("Cookie", userCookie);

    expect(sendRes.status).toBe(200);
    expect(sendRes.body.success).toBe(true);
    expect(sendRes.body.recipient).toBe("support.india@samsung.com");
    expect(sendRes.body.attachmentsCount).toBe(1);

    // Verify mailer received email with attached invoice
    const sentMails = mailerService.getSentMails();
    expect(sentMails.length).toBe(1);
    expect(sentMails[0].to).toBe("support.india@samsung.com");
    expect(sentMails[0].subject).toBe("Service Request: Samsung RT28T3722S9 Defect");
    expect(sentMails[0].attachments?.length).toBe(1);
    expect(sentMails[0].attachments?.[0].filename).toBe("Samsung_Official_Bill.pdf");

    // Verify draft status in database transitioned to "sent" with audit log
    const updatedDraft = await DraftModel.findById(draft._id);
    expect(updatedDraft?.status).toBe("sent");
    expect(updatedDraft?.sentAt).toBeDefined();
    expect(updatedDraft?.auditLog.some((a) => a.action === "sent")).toBe(true);

    // 4. Attempting to resend an already-sent draft returns 400 Bad Request
    const resendRes = await request(app)
      .post(`/api/drafts/${draft._id}/send`)
      .set("Cookie", userCookie);

    expect(resendRes.status).toBe(400);
    expect(resendRes.body.error.message).toContain("already been sent");
  });

  it("SECURITY Rule C1 & C2: Cross-user draft access and actions return 404", async () => {
    // Draft belongs to User 1
    const draft = await DraftModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      recipientEmail: "support.india@samsung.com",
      subject: "Private Service Request",
      body: "Private details",
      issueDescription: "Private issue",
      status: "draft",
    });

    // User 2 tries to GET draft
    const getRes = await request(app)
      .get(`/api/drafts/${draft._id}`)
      .set("Cookie", otherUserCookie);
    expect(getRes.status).toBe(404);

    // User 2 tries to PATCH draft
    const patchRes = await request(app)
      .patch(`/api/drafts/${draft._id}`)
      .set("Cookie", otherUserCookie)
      .send({ subject: "Hacked Subject" });
    expect(patchRes.status).toBe(404);

    // User 2 tries to SEND draft
    const sendRes = await request(app)
      .post(`/api/drafts/${draft._id}/send`)
      .set("Cookie", otherUserCookie);
    expect(sendRes.status).toBe(404);

    // User 2 tries to DELETE draft
    const delRes = await request(app)
      .delete(`/api/drafts/${draft._id}`)
      .set("Cookie", otherUserCookie);
    expect(delRes.status).toBe(404);
  });
});
