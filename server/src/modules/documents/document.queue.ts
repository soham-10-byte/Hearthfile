import { logger } from "../../lib/logger.js";
import { processDocument } from "./document.processor.js";

export type IngestionRunner = (documentId: string) => Promise<void>;

let activeRunner: IngestionRunner | null = processDocument;

export function registerIngestionRunner(runner: IngestionRunner): void {
  activeRunner = runner;
  logger.info("Custom ingestion runner registered");
}

/**
 * In-process async enqueue interface for document processing (Phase 2 placeholder).
 * When real AI pipelines are wired in Phase 3 & 4, this triggers classify/extract/chunking.
 */
export async function enqueueDocument(documentId: string): Promise<void> {
  logger.info({ documentId }, "Document enqueued for async processing");

  if (activeRunner) {
    // Run in background without awaiting to return 202 immediately to client
    setImmediate(async () => {
      try {
        await activeRunner!(documentId);
      } catch (err) {
        logger.error({ err, documentId }, "Ingestion runner failed for document");
      }
    });
  }
}
