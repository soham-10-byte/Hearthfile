import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";

export async function withRetry<T>(
  fn: (signal: AbortSignal) => Promise<T>,
  options: {
    maxRetries?: number;
    initialDelayMs?: number;
    timeoutMs?: number;
    task: string;
  }
): Promise<T> {
  const maxRetries = options.maxRetries ?? 2;
  const initialDelay = options.initialDelayMs ?? 500;
  const timeoutMs = options.timeoutMs ?? 30000;

  let attempt = 0;

  while (true) {
    attempt++;
    const abortController = new AbortController();
    const timeoutHandle = setTimeout(() => abortController.abort(), timeoutMs);

    try {
      const result = await fn(abortController.signal);
      clearTimeout(timeoutHandle);
      return result;
    } catch (err: any) {
      clearTimeout(timeoutHandle);

      const isRateLimit = err?.status === 429 || err?.message?.includes("429");
      const isServerUnavailable = err?.status >= 500 || err?.name === "AbortError";

      if (attempt <= maxRetries && (isRateLimit || isServerUnavailable)) {
        const delay = initialDelay * Math.pow(2, attempt - 1);
        logger.warn({ task: options.task, attempt, delay, err: err?.message }, "LLM call failed, retrying...");
        await new Promise((resolve) => setTimeout(resolve, delay));
        continue;
      }

      if (err?.name === "AbortError") {
        throw AppError.aiUnavailable(`LLM provider timed out after ${timeoutMs}ms`);
      }

      logger.error({ task: options.task, attempt, err: err?.message }, "LLM call failed permanently");
      throw err;
    }
  }
}
