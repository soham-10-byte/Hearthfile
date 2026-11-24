import { Types } from "mongoose";
import { randomUUID } from "node:crypto";
import { ChunkModel } from "./chunk.model.js";
import { getLlmGateway } from "../../ai/gateway/index.js";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { ChunkDTO } from "@homevault/shared";

export interface RetrievedChunk extends ChunkDTO {
  score: number;
}

/**
 * Calculates in-memory cosine similarity between two numeric vectors.
 */
export function cosineSimilarity(a: number[], b: number[]): number {
  if (!a || !b || a.length !== b.length || a.length === 0) return 0;
  let dot = 0;
  let normA = 0;
  let normB = 0;
  for (let i = 0; i < a.length; i++) {
    dot += a[i] * b[i];
    normA += a[i] * a[i];
    normB += b[i] * b[i];
  }
  if (normA === 0 || normB === 0) return 0;
  return dot / (Math.sqrt(normA) * Math.sqrt(normB));
}

/**
 * Tenant and appliance scoped vector retrieval per Rule C1, C2, and AI_SYSTEM_DESIGN Section 7.2.
 * Attempts native Atlas $vectorSearch first, then gracefully falls back to exact cosine ranking for standalone/local DBs.
 */
export async function retrieve(params: {
  userId: string;
  applianceId: string;
  query: string;
  topK?: number;
}): Promise<RetrievedChunk[]> {
  const { userId, applianceId, query, topK = env.RAG_TOP_K } = params;
  const requestId = randomUUID();

  // 1. Generate query embedding with kind: "query"
  const gateway = getLlmGateway();
  const { vectors } = await gateway.embed({
    texts: [query],
    kind: "query",
    userId,
    requestId,
  });

  const queryVector = vectors[0];
  if (!queryVector || queryVector.length === 0) {
    return [];
  }

  // 2. Attempt Atlas $vectorSearch aggregation
  try {
    const atlasResults = await ChunkModel.aggregate([
      {
        $vectorSearch: {
          index: "chunks_vector",
          path: "embedding",
          queryVector,
          numCandidates: 100,
          limit: topK,
          filter: {
            userId: new Types.ObjectId(userId),
            applianceId: new Types.ObjectId(applianceId),
          },
        },
      },
      {
        $project: {
          _id: 1,
          text: 1,
          page: 1,
          section: 1,
          documentId: 1,
          applianceId: 1,
          score: { $meta: "vectorSearchScore" },
        },
      },
    ]);

    if (atlasResults && atlasResults.length > 0) {
      return atlasResults.map((r) => ({
        id: r._id.toString(),
        documentId: r.documentId.toString(),
        applianceId: r.applianceId.toString(),
        text: r.text,
        page: r.page,
        section: r.section,
        score: typeof r.score === "number" ? r.score : 1,
      }));
    }
  } catch (err: any) {
    // Atlas $vectorSearch only available in Atlas M10+ with search index
    logger.debug({ err: err?.message }, "Atlas $vectorSearch unavailable; falling back to exact scoped cosine search");
  }

  // 3. Exact scoped fallback: load chunks strictly matching userId AND applianceId
  const scopedChunks = await ChunkModel.find({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
  }).lean();

  if (scopedChunks.length === 0) {
    return [];
  }

  // Calculate cosine similarity for each chunk
  const scored = scopedChunks.map((chunk) => {
    const score = cosineSimilarity(queryVector, chunk.embedding);
    return {
      id: chunk._id.toString(),
      documentId: chunk.documentId.toString(),
      applianceId: chunk.applianceId.toString(),
      text: chunk.text,
      page: chunk.page,
      section: chunk.section,
      score,
    };
  });

  // Sort descending by score and slice to topK
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, topK);
}
