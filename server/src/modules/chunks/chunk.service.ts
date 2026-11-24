import { Types } from "mongoose";
import { ChunkModel } from "./chunk.model.js";
import { ChunkOutput } from "../../ai/pipelines/chunk.js";
import { getLlmGateway } from "../../ai/gateway/index.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";

export interface IngestChunksParams {
  userId: string;
  applianceId: string;
  documentId: string;
  chunks: ChunkOutput[];
  requestId: string;
}

/**
 * Embeds and stores chunks idempotently in batches.
 * AI_SYSTEM_DESIGN.md Section 6.3
 */
export async function ingestChunks(params: {
  userId: string;
  applianceId: string;
  documentId: string;
  chunks: ChunkOutput[];
  requestId: string;
}): Promise<number> {
  const { userId, applianceId, documentId, chunks, requestId } = params;

  if (chunks.length === 0) {
    return 0;
  }

  logger.info(
    { userId, applianceId, documentId, totalChunks: chunks.length, requestId },
    "Starting chunk ingestion"
  );

  const gateway = getLlmGateway();
  const BATCH_SIZE = 64;
  const chunkDocsToInsert: any[] = [];

  for (let i = 0; i < chunks.length; i += BATCH_SIZE) {
    const batch = chunks.slice(i, i + BATCH_SIZE);
    const textsToEmbed = batch.map((c) => c.textToEmbed);

    const { vectors } = await gateway.embed({
      texts: textsToEmbed,
      kind: "document",
      userId,
      requestId,
    });

    if (vectors.length !== batch.length) {
      throw AppError.aiUnavailable(
        `Embedding count mismatch: expected ${batch.length} vectors, received ${vectors.length}`
      );
    }

    for (let j = 0; j < batch.length; j++) {
      const chunk = batch[j];
      const embedding = vectors[j];

      if (embedding.length !== env.EMBEDDING_DIM) {
        logger.warn(
          { expectedDim: env.EMBEDDING_DIM, actualDim: embedding.length },
          "Vector dimension does not match configured EMBEDDING_DIM; check model"
        );
      }

      chunkDocsToInsert.push({
        userId: new Types.ObjectId(userId),
        applianceId: new Types.ObjectId(applianceId),
        documentId: new Types.ObjectId(documentId),
        text: chunk.text,
        page: chunk.page,
        section: chunk.section,
        embedding,
        embeddingModel: env.EMBEDDING_MODEL,
        embeddingDim: embedding.length,
        tokenCount: chunk.tokenCount,
      });
    }
  }

  // Idempotency: Delete existing chunks for this document before inserting
  await ChunkModel.deleteMany({ documentId: new Types.ObjectId(documentId) });

  // Bulk insert new chunks
  await ChunkModel.insertMany(chunkDocsToInsert);

  logger.info(
    { userId, documentId, insertedCount: chunkDocsToInsert.length },
    "Successfully ingested chunks"
  );

  return chunkDocsToInsert.length;
}

export async function deleteChunksByDocument(documentId: string): Promise<void> {
  await ChunkModel.deleteMany({ documentId: new Types.ObjectId(documentId) });
}

export async function deleteChunksByAppliance(userId: string, applianceId: string): Promise<void> {
  await ChunkModel.deleteMany({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
  });
}
