import { getLlmGateway } from "../gateway/index.js";
import { loadPrompt } from "../prompts/loader.js";
import { ChatMessage } from "../gateway/types.js";
import { logger } from "../../lib/logger.js";

/**
 * Rewrites user message into a standalone search query when conversation history exists.
 * AI_SYSTEM_DESIGN.md Section 7.3
 */
export async function rewriteQuery(params: {
  query: string;
  history?: ChatMessage[];
  userId: string;
  requestId: string;
}): Promise<string> {
  const { query, history = [], userId, requestId } = params;

  // Skip rewriting for first turn or empty history per Section 7.3
  if (!history || history.length === 0) {
    return query.trim();
  }

  try {
    const prompt = await loadPrompt("query_rewrite.v1");
    const gateway = getLlmGateway();

    // Use last 4 turns (2 user, 2 assistant) per Section 7.1
    const recentHistory = history.slice(-4);
    const messages: ChatMessage[] = [
      ...recentHistory,
      { role: "user", content: query },
    ];

    const result = await gateway.generateText({
      task: "rewrite",
      model: "fast",
      system: prompt.text,
      messages,
      temperature: 0.1,
      userId,
      requestId,
      promptVersion: prompt.version,
    });

    const rewritten = result.text.trim();
    logger.info({ original: query, rewritten, requestId }, "Query rewritten successfully");
    return rewritten || query.trim();
  } catch (err: any) {
    logger.warn({ err: err?.message, original: query }, "Query rewriting failed; falling back to original query");
    return query.trim();
  }
}
