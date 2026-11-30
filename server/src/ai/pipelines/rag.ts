import { getLlmGateway } from "../gateway/index.js";
import { loadPrompt } from "../prompts/loader.js";
import { retrieve } from "../../modules/chunks/vector.service.js";
import { rewriteQuery } from "./rewriteQuery.js";
import { ChatMessage, Usage } from "../gateway/types.js";
import { CitationItem } from "@homevault/shared";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";

export interface RagStreamEvent {
  type: "token" | "citation" | "done" | "abstain";
  token?: string;
  citation?: CitationItem;
  abstained?: boolean;
  usage?: Usage;
  fullText?: string;
  citations?: CitationItem[];
}

export interface RagPipelineParams {
  userId: string;
  applianceId: string;
  brand: string;
  model: string;
  query: string;
  history?: ChatMessage[];
  requestId: string;
  signal?: AbortSignal;
}

/**
 * Validates and strips hallucinated citations outside the range [1..k].
 * AI_SYSTEM_DESIGN.md Section 7.5
 */
export function validateAndCleanCitations(
  text: string,
  maxValidIndex: number
): { cleanedText: string; citedIndices: Set<number> } {
  const citedIndices = new Set<number>();

  // Replace any [n] where n > maxValidIndex with empty string
  const cleanedText = text.replace(/\[(\d+)\]/g, (match, digits) => {
    const num = parseInt(digits, 10);
    if (num >= 1 && num <= maxValidIndex) {
      citedIndices.add(num);
      return match;
    }
    logger.warn({ invalidCitation: match, maxValidIndex }, "Stripping out-of-bounds citation");
    return "";
  });

  return { cleanedText, citedIndices };
}

const ABSTAIN_PHRASES = [
  "could not find",
  "couldn't find",
  "not found in the manual",
  "not mentioned in the manual",
  "manual does not specify",
  "manual does not mention",
  "no information",
];

export function isAbstentionText(text: string): boolean {
  const lower = text.toLowerCase();
  return ABSTAIN_PHRASES.some((phrase) => lower.includes(phrase));
}

/**
 * Full RAG stream generator:
 * 1. Rewrite query if history exists
 * 2. Retrieve top chunks with score check
 * 3. Handle similarity threshold abstention
 * 4. Stream grounded answer with citations
 * AI_SYSTEM_DESIGN.md Section 7
 */
export async function* executeRagStream(params: RagPipelineParams): AsyncIterable<RagStreamEvent> {
  const { userId, applianceId, brand, model, query, history = [], requestId, signal } = params;

  // 1. Rewrite query if multi-turn history exists
  const effectiveQuery = await rewriteQuery({
    query,
    history,
    userId,
    requestId,
  });

  // 2. Retrieve chunks scoped strictly to user and appliance (Rule E6)
  const chunks = await retrieve({
    userId,
    applianceId,
    query: effectiveQuery,
    topK: env.RAG_TOP_K,
  });

  // 3. Abstention Check A & B per AI_SYSTEM_DESIGN Section 7.6 & Rule E10
  const bestScore = chunks.length > 0 ? Math.max(...chunks.map((c) => c.score)) : 0;

  if (chunks.length === 0 || bestScore < env.RAG_MIN_SCORE) {
    logger.info(
      { userId, applianceId, bestScore, minScore: env.RAG_MIN_SCORE },
      "RAG abstention triggered: best retrieval score below threshold or no chunks found"
    );

    const abstainMsg =
      chunks.length === 0
        ? "I could not find an indexed manual for this appliance. Please upload the user manual under Documents to ask troubleshooting questions."
        : "I could not find instructions for this in the manual. Please check the physical appliance or contact the manufacturer service centre.";

    yield { type: "abstain", token: abstainMsg, abstained: true, fullText: abstainMsg, citations: [] };
    yield {
      type: "done",
      abstained: true,
      fullText: abstainMsg,
      citations: [],
      usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs: 0 },
    };
    return;
  }

  // 4. Construct grounded prompt with numbered sources
  const sourcesBlock = chunks
    .map((chunk, idx) => `[${idx + 1}] (page ${chunk.page}, ${chunk.section}) ${chunk.text}`)
    .join("\n\n");

  const promptTemplate = await loadPrompt("rag_answer.v1", {
    brand: brand || "Appliance",
    model: model || "",
    sources: sourcesBlock,
  });

  const systemPrompt = promptTemplate.text;

  // Map 1..k indices to chunk citations
  const citationMap = new Map<number, CitationItem>();
  chunks.forEach((chunk, idx) => {
    citationMap.set(idx + 1, {
      index: idx + 1,
      chunkId: chunk.id,
      documentId: chunk.documentId,
      page: chunk.page,
      section: chunk.section,
      text: chunk.text,
    });
  });

  // 5. Stream answer via Gateway
  const gateway = getLlmGateway();
  const stream = gateway.streamText({
    task: "rag_answer",
    model: "chat",
    system: systemPrompt,
    messages: [
      ...history,
      { role: "user", content: query },
    ],
    temperature: 0.2,
    userId,
    requestId,
    promptVersion: promptTemplate.version,
    signal,
  });

  let rawGeneratedText = "";
  const emittedCitations = new Set<number>();
  let finalUsage: Usage = { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs: 0 };

  for await (const chunk of stream) {
    if (signal?.aborted) {
      logger.info({ requestId }, "RAG generation aborted by client");
      return;
    }

    if (chunk.token) {
      rawGeneratedText += chunk.token;
      yield { type: "token", token: chunk.token };

      // Check for citations emitted in the stream so far
      const matches = chunk.token.matchAll(/\[(\d+)\]/g);
      for (const match of matches) {
        const num = parseInt(match[1], 10);
        if (num >= 1 && num <= chunks.length && !emittedCitations.has(num)) {
          emittedCitations.add(num);
          const cit = citationMap.get(num);
          if (cit) {
            yield { type: "citation", citation: cit };
          }
        }
      }
    }

    if (chunk.isComplete && chunk.usage) {
      finalUsage = chunk.usage;
    }
  }

  // 6. Post-processing: Validate and clean citations
  const { cleanedText, citedIndices } = validateAndCleanCitations(rawGeneratedText, chunks.length);
  const activeCitations: CitationItem[] = Array.from(citedIndices)
    .sort((a, b) => a - b)
    .map((num) => citationMap.get(num)!)
    .filter(Boolean);

  const isAbstain = isAbstentionText(cleanedText);

  // Check potential ungrounded answer per Section 7.5
  if (activeCitations.length === 0 && !isAbstain) {
    logger.warn({ requestId, query }, "Potential ungrounded answer: 0 citations emitted and not an abstention");
  }

  yield {
    type: "done",
    abstained: isAbstain,
    fullText: cleanedText,
    citations: activeCitations,
    usage: finalUsage,
  };
}
