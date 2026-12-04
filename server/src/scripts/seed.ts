import mongoose from "mongoose";
import bcrypt from "bcryptjs";
import { randomUUID } from "node:crypto";
import { env } from "../config/env.js";
import { UserModel } from "../modules/auth/user.model.js";
import { ApplianceModel } from "../modules/appliances/appliance.model.js";
import { DocumentModel } from "../modules/documents/document.model.js";
import { ChunkModel } from "../modules/chunks/chunk.model.js";
import { ReminderModel } from "../modules/reminders/reminder.model.js";
import { DraftModel } from "../modules/drafts/draft.model.js";
import { ConversationModel } from "../modules/chat/conversation.model.js";
import { MessageModel } from "../modules/chat/message.model.js";
import { getStorage } from "../lib/storage/index.js";
import { getLlmGateway } from "../ai/gateway/index.js";
import { logger } from "../lib/logger.js";

// Valid minimal 1x1 synthetic PNG buffer for demo bill preview
const DEMO_INVOICE_PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==",
  "base64"
);

// Valid minimal synthetic PDF buffer for demo manual preview/download
const DEMO_MANUAL_PDF = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\ntrailer\n<< /Root 1 0 R >>\n%%EOF"
);

async function seed() {
  await mongoose.connect(env.MONGODB_URI);
  logger.info("Connected to database for seeding");

  const email = "demo@homevault.app";
  let user = await UserModel.findOne({ email });

  if (!user) {
    const passwordHash = await bcrypt.hash("Password123!", 12);
    user = await UserModel.create({
      email,
      name: "Priya Sharma",
      passwordHash,
      timezone: "Asia/Kolkata",
    });
    logger.info({ userId: user._id.toString() }, "Created demo user demo@homevault.app / Password123!");
  } else {
    logger.info({ userId: user._id.toString() }, "Demo user already exists; refreshing demo data");
  }

  const userId = user._id;
  const userIdStr = userId.toString();

  // Clear existing demo collections for clean idempotent re-seeding
  await Promise.all([
    ApplianceModel.deleteMany({ userId }),
    DocumentModel.deleteMany({ userId }),
    ChunkModel.deleteMany({ userId }),
    ReminderModel.deleteMany({ userId }),
    DraftModel.deleteMany({ userId }),
    ConversationModel.deleteMany({ userId }),
    MessageModel.deleteMany({ userId }),
  ]);

  const now = new Date();
  const addDays = (days: number) => {
    const d = new Date(now);
    d.setDate(d.getDate() + days);
    return d;
  };
  const addMonths = (months: number) => {
    const d = new Date(now);
    d.setMonth(d.getMonth() + months);
    return d;
  };

  const appliances = [
    {
      userId,
      name: "LG 7kg 5 Star Front Load Washing Machine",
      brand: "LG",
      model: "FHM1207ZDL",
      serialNumber: "LG-WM-8839201",
      category: "washing_machine",
      purchase: {
        date: addMonths(-10),
        seller: "Croma Retail",
        amount: 32990,
        currency: "INR",
        invoiceNumber: "CROMA-INV-2024-9182",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-10),
        endDate: addMonths(14),
        endDateSource: "printed",
        terms: "2 years comprehensive, 10 years on inverter direct drive motor",
      },
      remindersMuted: false,
    },
    {
      userId,
      name: "Daikin 1.5 Ton 5 Star Inverter Split AC",
      brand: "Daikin",
      model: "FTKM50U",
      serialNumber: "DKN-AC-559102",
      category: "ac",
      purchase: {
        date: addMonths(-12),
        seller: "Reliance Digital",
        amount: 45990,
        currency: "INR",
        invoiceNumber: "RD-2023-77192",
      },
      warranty: {
        durationMonths: 12,
        startDate: addMonths(-12),
        endDate: addDays(7),
        endDateSource: "printed",
        terms: "1 year complete machine warranty, 5 years on PCB, 10 years on compressor",
      },
      remindersMuted: false,
    },
    {
      userId,
      name: "Samsung 253L 3 Star Frost Free Double Door Refrigerator",
      brand: "Samsung",
      model: "RT28C3053S8/HL",
      serialNumber: "SAM-REF-992144",
      category: "refrigerator",
      purchase: {
        date: addMonths(-6),
        seller: "Amazon India",
        amount: 24490,
        currency: "INR",
        invoiceNumber: "AMZN-IN-88219401",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-6),
        endDate: addMonths(18),
        endDateSource: "derived",
        terms: "1 year comprehensive warranty, 20 years on digital inverter compressor",
      },
      remindersMuted: false,
    },
    {
      userId,
      name: "Sony Bravia 55-inch 4K Ultra HD Smart LED Google TV",
      brand: "Sony",
      model: "KD-55X74L",
      serialNumber: "SNY-TV-449102",
      category: "tv",
      purchase: {
        date: addMonths(-26),
        seller: "Vijay Sales",
        amount: 57990,
        currency: "INR",
        invoiceNumber: "VS-INV-44129",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-26),
        endDate: addMonths(-2),
        endDateSource: "printed",
        terms: "1 year standard + 1 year extended panel warranty",
      },
      remindersMuted: false,
    },
    {
      userId,
      name: "IFB 20L Convection Microwave Oven",
      brand: "IFB",
      model: "20SC2",
      serialNumber: "IFB-MW-109283",
      category: "microwave",
      purchase: {
        date: addMonths(-4),
        seller: "Flipkart",
        amount: 10490,
        currency: "INR",
        invoiceNumber: "FLIP-INV-552199",
      },
      warranty: {
        durationMonths: 12,
        startDate: addMonths(-4),
        endDate: addMonths(8),
        endDateSource: "printed",
        terms: "1 year on machine + 3 years on magnetron & cavity",
      },
      remindersMuted: false,
    },
    {
      userId,
      name: "Kent Grand Plus RO+UV+UF Water Purifier",
      brand: "Kent",
      model: "Grand Plus 11001",
      serialNumber: "KNT-WP-772910",
      category: "water_purifier",
      purchase: {
        date: addMonths(-12),
        seller: "Kent Authorized Dealer",
        amount: 16500,
        currency: "INR",
        invoiceNumber: "KNT-RET-9102",
      },
      warranty: {
        durationMonths: 12,
        startDate: addMonths(-12),
        endDate: addDays(18),
        endDateSource: "printed",
        terms: "1 year warranty + 3 years no service charge",
      },
      remindersMuted: false,
    },
    {
      userId,
      name: "Havells 25L Storage Water Heater (Geyser)",
      brand: "Havells",
      model: "Monza EC 25",
      serialNumber: "HVL-GY-338291",
      category: "geyser",
      purchase: {
        date: addMonths(-2),
        seller: "Local Electricals",
        amount: 8990,
        currency: "INR",
        invoiceNumber: "LE-2024-0012",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-2),
        endDate: addMonths(22),
        endDateSource: "printed",
        terms: "2 years comprehensive, 4 years on heating element, 7 years on inner tank",
      },
      remindersMuted: false,
    },
    {
      userId,
      name: "Philips HL7756/00 750W Mixer Grinder with 3 Jars",
      brand: "Philips",
      model: "HL7756/00",
      serialNumber: "PHL-MG-665512",
      category: "mixer_grinder",
      purchase: {
        date: addMonths(-36),
        seller: "Amazon India",
        amount: 3499,
        currency: "INR",
        invoiceNumber: "AMZN-IN-1192837",
      },
      warranty: {
        durationMonths: 24,
        startDate: addMonths(-36),
        endDate: addMonths(-12),
        endDateSource: "printed",
        terms: "2 years comprehensive warranty on product",
      },
      remindersMuted: true,
    },
  ];

  const insertedAppliances = await ApplianceModel.insertMany(appliances);
  const lgWasher = insertedAppliances[0];
  const daikinAc = insertedAppliances[1];
  const kentPurifier = insertedAppliances[5];

  const storage = getStorage();
  const gateway = getLlmGateway();

  // Store synthetic demo invoices & manuals in private storage
  const lgInvoiceKey = `users/${userIdStr}/demo/${randomUUID()}.png`;
  const lgManualKey = `users/${userIdStr}/demo/${randomUUID()}.pdf`;
  const daikinInvoiceKey = `users/${userIdStr}/demo/${randomUUID()}.png`;
  const daikinManualKey = `users/${userIdStr}/demo/${randomUUID()}.pdf`;

  await Promise.all([
    storage.put(lgInvoiceKey, DEMO_INVOICE_PNG, { mimeType: "image/png" }),
    storage.put(lgManualKey, DEMO_MANUAL_PDF, { mimeType: "application/pdf" }),
    storage.put(daikinInvoiceKey, DEMO_INVOICE_PNG, { mimeType: "image/png" }),
    storage.put(daikinManualKey, DEMO_MANUAL_PDF, { mimeType: "application/pdf" }),
  ]);

  const lgManualDocId = new mongoose.Types.ObjectId();
  const daikinManualDocId = new mongoose.Types.ObjectId();

  await DocumentModel.insertMany([
    {
      userId,
      applianceId: lgWasher._id,
      kind: "invoice",
      originalName: "Croma_LG_Washing_Machine_Invoice.png",
      mimeType: "image/png",
      sizeBytes: DEMO_INVOICE_PNG.length,
      storageKey: lgInvoiceKey,
      status: "confirmed",
    },
    {
      _id: lgManualDocId,
      userId,
      applianceId: lgWasher._id,
      kind: "manual",
      originalName: "LG_FHM1207ZDL_User_Manual.pdf",
      mimeType: "application/pdf",
      sizeBytes: DEMO_MANUAL_PDF.length,
      storageKey: lgManualKey,
      status: "indexed",
      manualStats: { pages: 18, chunks: 4 },
    },
    {
      userId,
      applianceId: daikinAc._id,
      kind: "invoice",
      originalName: "Reliance_Daikin_Split_AC_Invoice.png",
      mimeType: "image/png",
      sizeBytes: DEMO_INVOICE_PNG.length,
      storageKey: daikinInvoiceKey,
      status: "confirmed",
    },
    {
      _id: daikinManualDocId,
      userId,
      applianceId: daikinAc._id,
      kind: "manual",
      originalName: "Daikin_FTKM50U_Owners_Manual.pdf",
      mimeType: "application/pdf",
      sizeBytes: DEMO_MANUAL_PDF.length,
      storageKey: daikinManualKey,
      status: "indexed",
      manualStats: { pages: 14, chunks: 3 },
    },
  ]);

  // Index realistic synthetic manual chunks so demo Chat & Manual Search work immediately
  const rawChunks = [
    {
      applianceId: lgWasher._id,
      documentId: lgManualDocId,
      page: 15,
      section: "Error Codes & Troubleshooting",
      text: "[LG FHM1207ZDL - Error Codes & Troubleshooting]\nError OE / E18 indicates drain pump blockage or kinked drain hose. Turn off the washing machine, unplug from mains, open the bottom-right service flap, drain water using the small black emergency hose, and clean lint and coins from the drain pump filter cap.",
    },
    {
      applianceId: lgWasher._id,
      documentId: lgManualDocId,
      page: 8,
      section: "Control Panel & Child Lock",
      text: "[LG FHM1207ZDL - Control Panel & Child Lock]\nChild Lock Mode prevents children from pressing buttons mid-wash. Press and hold the Temp and Rinse+Spin buttons simultaneously for 3 seconds until CL illuminates on the LED display.",
    },
    {
      applianceId: lgWasher._id,
      documentId: lgManualDocId,
      page: 12,
      section: "Drum Clean & Tub Maintenance",
      text: "[LG FHM1207ZDL - Drum Clean & Tub Maintenance]\nRun the Tub Clean cycle empty once every 30 washes using a standard washing machine descaler powder to clear detergent residue and prevent musty odors.",
    },
    {
      applianceId: daikinAc._id,
      documentId: daikinManualDocId,
      page: 6,
      section: "Cleaning Air Filters",
      text: "[Daikin FTKM50U - Cleaning Air Filters]\nClean the dust mesh filters every 2 weeks for optimal cooling efficiency. Lift the front panel gently, pull filters down to detach, rinse with lukewarm water, and dry in shade before reinstalling.",
    },
    {
      applianceId: daikinAc._id,
      documentId: daikinManualDocId,
      page: 11,
      section: "Error Codes U4 & U0",
      text: "[Daikin FTKM50U - Error Codes U4 & U0]\nCode U4 indicates a communication fault between indoor and outdoor units. Code U0 indicates low R32 refrigerant gas pressure; contact authorized Daikin service to check flare joints for leaks.",
    },
  ];

  const { vectors } = await gateway.embed({
    texts: rawChunks.map((c) => c.text),
    kind: "document",
    userId: userIdStr,
    requestId: "seed-embeddings",
  });

  await ChunkModel.insertMany(
    rawChunks.map((c, idx) => ({
      userId,
      applianceId: c.applianceId,
      documentId: c.documentId,
      text: c.text,
      page: c.page,
      section: c.section,
      embedding: vectors[idx],
      embeddingModel: env.EMBEDDING_MODEL,
      embeddingDim: vectors[idx]?.length || env.EMBEDDING_DIM,
      tokenCount: Math.round(c.text.length / 4),
    }))
  );

  // Seed proactive warranty reminders (unread notifications)
  await ReminderModel.insertMany([
    {
      userId,
      applianceId: daikinAc._id,
      warrantyEndDate: daikinAc.warranty.endDate!,
      offsetDays: 7,
      title: "Warranty expiring in 7 days: Daikin 1.5 Ton 5 Star Inverter Split AC",
      message: `The manufacturer warranty for Daikin 1.5 Ton 5 Star Inverter Split AC (FTKM50U) ends on ${daikinAc.warranty.endDate!.toISOString().slice(0, 10)}.`,
      tip: "Check cooling performance, refrigerant pressure, and clean dust filters before warranty coverage expires.",
      read: false,
      emailSent: true,
      emailSentAt: now,
    },
    {
      userId,
      applianceId: kentPurifier._id,
      warrantyEndDate: kentPurifier.warranty.endDate!,
      offsetDays: 30,
      title: "Warranty expiring in 18 days: Kent Grand Plus RO+UV+UF Water Purifier",
      message: `The manufacturer warranty for Kent Grand Plus RO+UV+UF Water Purifier (Grand Plus 11001) ends on ${kentPurifier.warranty.endDate!.toISOString().slice(0, 10)}.`,
      tip: "Check TDS levels and verify if filter membrane replacement is covered under warranty terms.",
      read: false,
      emailSent: false,
    },
  ]);

  // Seed 1 ready-to-review service request draft for Daikin AC
  await DraftModel.create({
    userId,
    applianceId: daikinAc._id,
    recipientEmail: "communications@daikinindia.com",
    subject: "Service Request: Daikin FTKM50U - Pre-Warranty Cooling Checkup",
    issueDescription: "Weak airflow and occasional U0 refrigerant low warning before warranty ends.",
    body: `Dear Customer Support,

I am requesting a service inspection for my appliance while it is still under manufacturer warranty:
- Product: Daikin 1.5 Ton 5 Star Inverter Split AC
- Brand / Model: Daikin FTKM50U
- Serial Number: DKN-AC-559102
- Purchase Date: ${daikinAc.purchase.date!.toISOString().slice(0, 10)}
- Invoice Number: RD-2023-77192
- Warranty Status: Expiring Soon (7 days remaining)

Issue Description:
Noticeable drop in cooling efficiency and occasional U0 warning code. Requesting technician inspection and refrigerant check prior to warranty expiry.

Thank you,
Priya Sharma
[Your Phone Number]`,
    status: "draft",
    auditLog: [
      {
        action: "created",
        timestamp: now,
        details: "Pre-seeded demo service request draft",
      },
    ],
  });

  logger.info(
    { appliances: insertedAppliances.length, documents: 4, chunks: rawChunks.length, reminders: 2, drafts: 1 },
    "Completed full synthetic showcase seed for demo@homevault.app"
  );

  await mongoose.disconnect();
  logger.info("Database connection closed");
}

seed().catch((err) => {
  logger.fatal({ err }, "Seed script failed");
  process.exit(1);
});
