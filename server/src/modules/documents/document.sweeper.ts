import { DocumentModel } from "./document.model.js";
import { logger } from "../../lib/logger.js";

/**
 * Sweeper for stuck document processing jobs per AI_SYSTEM_DESIGN Section 6.3.
 * Finds documents that have been in intermediate states for longer than maxDurationMs (default 15 mins)
 * and marks them failed so the user can retry.
 */
export async function sweepStuckDocuments(maxDurationMs: number = 15 * 60 * 1000): Promise<number> {
  const cutoff = new Date(Date.now() - maxDurationMs);
  const stuckStatuses = ["queued", "processing", "parsing", "chunking", "embedding"];

  const stuckDocs = await DocumentModel.find({
    status: { $in: stuckStatuses },
    updatedAt: { $lt: cutoff },
  });

  if (stuckDocs.length === 0) {
    return 0;
  }

  logger.warn({ count: stuckDocs.length }, "Sweeping stuck document processing jobs");

  for (const doc of stuckDocs) {
    const previousStep = doc.status;
    doc.status = "failed";
    doc.failure = {
      step: previousStep,
      message: `Job timed out after exceeding ${Math.round(maxDurationMs / 60000)} minutes in status: ${previousStep}`,
      at: new Date(),
    };
    await doc.save();
  }

  return stuckDocs.length;
}
