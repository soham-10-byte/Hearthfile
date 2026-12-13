import { Types } from "mongoose";
import { ChunkModel } from "./chunk.model.js";
import { DocumentModel } from "../documents/document.model.js";
import { ApplianceModel } from "../appliances/appliance.model.js";
import { UserModel } from "../auth/user.model.js";
import { ChunkOutput } from "../../ai/pipelines/chunk.js";
import { getLlmGateway } from "../../ai/gateway/index.js";
import { env } from "../../config/env.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";

const MAX_MANUAL_CHUNKS = 500;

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

  if (chunks.length > MAX_MANUAL_CHUNKS) {
    throw AppError.validation(
      `Manual produces ${chunks.length} chunks, exceeding maximum limit of ${MAX_MANUAL_CHUNKS}.`
    );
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

  // Guard against async resurrection if user/appliance/document was deleted during embedding
  const [userExists, applianceExists, docExists] = await Promise.all([
    UserModel.exists({ _id: userId }),
    ApplianceModel.exists({ _id: applianceId, userId: new Types.ObjectId(userId) }),
    DocumentModel.exists({ _id: documentId, userId: new Types.ObjectId(userId) }),
  ]);

  if (!userExists || !applianceExists || !docExists) {
    logger.warn(
      { userId, applianceId, documentId },
      "Aborted chunk ingestion because parent user, appliance, or document no longer exists"
    );
    return 0;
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
