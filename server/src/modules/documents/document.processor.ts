import { randomUUID } from "node:crypto";
import { DocumentModel } from "./document.model.js";
import { ApplianceModel } from "../appliances/appliance.model.js";
import { getStorage } from "../../lib/storage/index.js";
import { parsePdf } from "../../ai/pipelines/parsePdf.js";
import { chunkManualText } from "../../ai/pipelines/chunk.js";
import { ingestChunks } from "../chunks/chunk.service.js";
import { classifyDocument } from "../../ai/pipelines/classify.js";
import { extractDocument } from "../../ai/pipelines/extract.js";
import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";

/**
 * Async document processor wired into document.queue.ts.
 * Handles both bills/warranty cards (extraction pipeline) and manuals (chunk & embed pipeline).
 * State machine:
 * - Invoices/Cards: queued -> processing -> needs_review | failed
 * - Manuals: queued -> parsing -> chunking -> embedding -> indexed | failed
 */
export async function processDocument(documentId: string): Promise<void> {
  const doc = await DocumentModel.findById(documentId);
  if (!doc) {
    logger.error({ documentId }, "Processor could not find document");
    return;
  }

  const requestId = randomUUID();
  const userId = doc.userId.toString();
  let currentStep = "processing";

  try {
    doc.status = "processing";
    await doc.save();

    // Read file from private storage
    const storage = getStorage();
    const stream = await storage.get(doc.storageKey);

    const chunks: Buffer[] = [];
    for await (const chunk of stream) {
      chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk));
    }
    const fileBuffer = Buffer.concat(chunks);

    let extractedText = "";
    let isScanned = false;
    let pdfResult: any = null;

    if (doc.mimeType === "application/pdf") {
      pdfResult = await parsePdf(fileBuffer);
      extractedText = pdfResult.text;
      isScanned = pdfResult.isScanned;
    }

    // Prepare image payload if image or scanned document
    const imagePayload =
      doc.mimeType.startsWith("image/") || isScanned
        ? {
            mimeType: doc.mimeType.startsWith("image/") ? doc.mimeType : "image/png",
            data: fileBuffer,
          }
        : undefined;

    // Run classification if kind is generic "other"
    if (doc.kind === "other") {
      const classification = await classifyDocument({
        text: extractedText,
        image: imagePayload,
        userId,
        requestId,
      });
      doc.kind = classification.kind;
    }

    // Pipeline A: Manual Ingestion & Vector Indexing per AI_SYSTEM_DESIGN Section 6
    if (doc.kind === "manual") {
      if (!doc.applianceId) {
        logger.warn({ documentId }, "Manual uploaded without appliance binding; marking confirmed without index");
        doc.status = "confirmed";
        await doc.save();
        return;
      }

      const appliance = await ApplianceModel.findById(doc.applianceId);
      const brand = appliance?.brand || "Appliance";
      const model = appliance?.model || "";

      // Step 1: parsing
      currentStep = "parsing";
      doc.status = "parsing";
      await doc.save();

      if (isScanned && extractedText.length < 50) {
        throw AppError.validation("This looks like a scanned PDF; text could not be read cleanly for manual indexing.");
      }

      // Step 2: chunking
      currentStep = "chunking";
      doc.status = "chunking";
      await doc.save();

      const manualChunks = chunkManualText(pdfResult?.pages || [{ pageNumber: 1, text: extractedText }], {
        brand,
        model,
      });

      if (manualChunks.length === 0) {
        throw AppError.validation("No text could be extracted into chunks from manual.");
      }

      // Step 3: embedding
      currentStep = "embedding";
      doc.status = "embedding";
      await doc.save();

      await ingestChunks({
        userId,
        applianceId: doc.applianceId.toString(),
        documentId: doc._id.toString(),
        chunks: manualChunks,
        requestId,
      });

      // Step 4: mark indexed
      currentStep = "indexed";
      doc.status = "indexed";
      await doc.save();
      logger.info({ documentId, chunksCount: manualChunks.length }, "Manual indexed successfully");
      return;
    }

    // Pipeline B: Structured Extraction for Bills and Warranty Cards
    if (doc.kind === "invoice" || doc.kind === "warranty_card") {
      currentStep = "extraction";
      const extractionResult = await extractDocument({
        text: extractedText,
        image: imagePayload,
        userId,
        requestId,
      });

      const latest = await DocumentModel.findById(documentId);
      if (latest && latest.status === "confirmed") {
        logger.info({ documentId }, "Document already confirmed by user; skipping status override");
        return;
      }

      doc.status = "needs_review";
      doc.extraction = {
        data: extractionResult.data,
        confidence: extractionResult.data.fieldConfidence || {},
        promptVersion: extractionResult.promptVersion,
        model: extractionResult.model,
      };
      await doc.save();
      logger.info({ documentId, status: doc.status }, "Document extracted successfully and ready for user review");
    } else {
      // Other document: mark confirmed
      doc.status = "confirmed";
      await doc.save();
    }
  } catch (err: any) {
    logger.error({ err, documentId, step: currentStep }, "Document processing failed");
    doc.status = "failed";
    doc.failure = {
      step: currentStep,
      message: err?.message || "Failed to process document",
      at: new Date(),
    };
    await doc.save();
  }
}
