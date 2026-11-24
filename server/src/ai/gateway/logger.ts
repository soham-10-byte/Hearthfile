import { Types } from "mongoose";
import { LlmLogModel } from "./llmLog.model.js";
import { LlmTask, Usage } from "./types.js";
import { logger } from "../../lib/logger.js";

export async function recordLlmLog(params: {
  userId?: string;
  requestId: string;
  task: LlmTask;
  provider: string;
  model: string;
  promptVersion: string;
  usage?: Partial<Usage>;
  status: "ok" | "error" | "validation_failed" | "retried";
  error?: string | null;
}): Promise<void> {
  try {
    await LlmLogModel.create({
      userId: params.userId && Types.ObjectId.isValid(params.userId) ? new Types.ObjectId(params.userId) : null,
      requestId: params.requestId,
      task: params.task,
      provider: params.provider,
      model: params.model,
      promptVersion: params.promptVersion,
      inputTokens: params.usage?.inputTokens || 0,
      outputTokens: params.usage?.outputTokens || 0,
      costUsd: params.usage?.costUsd || 0,
      latencyMs: params.usage?.latencyMs || 0,
      status: params.status,
      error: params.error || null,
    });
  } catch (err) {
    logger.error({ err, requestId: params.requestId }, "Failed to record llm_log");
  }
}
