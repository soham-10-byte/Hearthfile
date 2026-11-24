import { randomUUID } from "node:crypto";
import { DocumentModel } from "./document.model.js";
import { getStorage } from "../../lib/storage/index.js";
import { parsePdf } from "../../ai/pipelines/parsePdf.js";
import { classifyDocument } from "../../ai/pipelines/classify.js";
import { extractDocument } from "../../ai/pipelines/extract.js";
import { logger } from "../../lib/logger.js";

/**
 * Async document processor wired into document.queue.ts per Phase 3 tasks.
 * State machine: queued -> processing -> needs_review | failed
 */
export async function processDocument(documentId: string): Promise<void> {
  const doc = await DocumentModel.findById(documentId);
  if (!doc) {
    logger.error({ documentId }, "Processor could not find document");
    return;
  }

  const requestId = randomUUID();
  const userId = doc.userId.toString();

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

    if (doc.mimeType === "application/pdf") {
      const pdfResult = await parsePdf(fileBuffer);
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

    // Run extraction if bill or warranty card
    if (doc.kind === "invoice" || doc.kind === "warranty_card") {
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
      // Manual or other document: set ready for next phase
      doc.status = "confirmed";
      await doc.save();
    }
  } catch (err: any) {
    logger.error({ err, documentId }, "Document processing failed");
    doc.status = "failed";
    doc.failure = {
      step: "extraction",
      message: err?.message || "Failed to extract information from document",
      at: new Date(),
    };
    await doc.save();
  }
}
