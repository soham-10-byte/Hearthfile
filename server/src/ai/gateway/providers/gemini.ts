import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import {
  LLMGateway,
  LlmTask,
  ModelTier,
  ChatMessage,
  Usage,
  StreamChunk,
  AgentStreamChunk,
  ToolDefinition,
} from "../types.js";
import { calculateCost } from "../pricing.js";
import { recordLlmLog } from "../logger.js";
import { withRetry } from "../retry.js";
import { checkDailyTokenBudget, recordTokenUsage } from "../budget.js";
import { env } from "../../../config/env.js";
import { AppError } from "../../../lib/errors.js";
import { logger } from "../../../lib/logger.js";

export class GeminiGateway implements LLMGateway {
  private ai: GoogleGenAI;

  constructor(apiKey?: string) {
    const key = apiKey || env.LLM_API_KEY || "dummy_key_for_dev";
    this.ai = new GoogleGenAI({ apiKey: key });
  }

  private resolveModel(tier: ModelTier): string {
    switch (tier) {
      case "fast":
        return env.LLM_MODEL_FAST;
      case "extract":
        return env.LLM_MODEL_EXTRACT;
      case "chat":
      default:
        return env.LLM_MODEL_CHAT;
    }
  }

  async generateText(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    temperature?: number;
    maxOutputTokens?: number;
    userId: string;
    requestId: string;
    promptVersion: string;
  }): Promise<{ text: string; usage: Usage }> {
    const startTime = Date.now();
    const modelId = this.resolveModel(req.model);

    await checkDailyTokenBudget(req.userId);

    try {
      const response = await withRetry(
        async () => {
          const contents = req.messages.map((m) => ({
            role: m.role === "assistant" ? "model" : "user",
            parts: [{ text: m.content }],
          }));

          return await this.ai.models.generateContent({
            model: modelId,
            contents,
            config: {
              systemInstruction: req.system ? { parts: [{ text: req.system }] } : undefined,
              temperature: req.temperature ?? 0.2,
              maxOutputTokens: req.maxOutputTokens,
            },
          });
        },
        { task: req.task }
      );

      const latencyMs = Date.now() - startTime;
      const text = response.text || "";
      const inputTokens = response.usageMetadata?.promptTokenCount || 0;
      const outputTokens = response.usageMetadata?.candidatesTokenCount || 0;
      const costUsd = calculateCost(modelId, inputTokens, outputTokens);

      const usage: Usage = { inputTokens, outputTokens, costUsd, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage,
        status: "ok",
      });
      await recordTokenUsage(req.userId, inputTokens + outputTokens);

      return { text, usage };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs },
        status: "error",
        error: err?.message || String(err),
      });
      throw AppError.aiUnavailable(`Gemini API error: ${err?.message || "Generation failed"}`);
    }
  }

  async generateObject<T>(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    schema: z.ZodType<T>;
    images?: { mimeType: string; data: Buffer }[];
    userId: string;
    requestId: string;
    promptVersion: string;
  }): Promise<{ data: T; usage: Usage }> {
    const startTime = Date.now();
    const modelId = this.resolveModel(req.model);

    await checkDailyTokenBudget(req.userId);

    try {
      const response = await withRetry(
        async () => {
          const parts: any[] = req.messages.map((m) => ({ text: m.content }));

          if (req.images) {
            for (const img of req.images) {
              parts.push({
                inlineData: {
                  mimeType: img.mimeType,
                  data: img.data.toString("base64"),
                },
              });
            }
          }

          return await this.ai.models.generateContent({
            model: modelId,
            contents: [{ role: "user", parts }],
            config: {
              systemInstruction: req.system ? { parts: [{ text: req.system }] } : undefined,
              responseMimeType: "application/json",
            },
          });
        },
        { task: req.task }
      );

      const latencyMs = Date.now() - startTime;
      const rawText = response.text || "{}";
      const parsedJson = JSON.parse(rawText);
      const validated = req.schema.parse(parsedJson);

      const inputTokens = response.usageMetadata?.promptTokenCount || 0;
      const outputTokens = response.usageMetadata?.candidatesTokenCount || 0;
      const costUsd = calculateCost(modelId, inputTokens, outputTokens);
      const usage: Usage = { inputTokens, outputTokens, costUsd, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage,
        status: "ok",
      });
      await recordTokenUsage(req.userId, inputTokens + outputTokens);

      return { data: validated, usage };
    } catch (err: any) {
      const latencyMs = Date.now() - startTime;
      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs },
        status: err?.name === "ZodError" ? "validation_failed" : "error",
        error: err?.message || String(err),
      });
      throw err;
    }
  }

  async *streamText(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    temperature?: number;
    maxOutputTokens?: number;
    userId: string;
    requestId: string;
    promptVersion: string;
    signal?: AbortSignal;
  }): AsyncIterable<StreamChunk> {
    const startTime = Date.now();
    const modelId = this.resolveModel(req.model);

    await checkDailyTokenBudget(req.userId);

    try {
      const responseStream = await this.ai.models.generateContentStream({
        model: modelId,
        contents: req.messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        config: {
          systemInstruction: req.system ? { parts: [{ text: req.system }] } : undefined,
          temperature: req.temperature ?? 0.2,
          maxOutputTokens: req.maxOutputTokens,
        },
      });

      let fullText = "";
      for await (const chunk of responseStream) {
        if (req.signal?.aborted) {
          logger.info({ requestId: req.requestId }, "Stream aborted by client signal");
          return;
        }

        const token = chunk.text || "";
        if (token) {
          fullText += token;
          yield { token, isComplete: false };
        }
      }

      const latencyMs = Date.now() - startTime;
      const inputTokens = req.messages.reduce((acc, m) => acc + Math.round(m.content.length / 4), 0);
      const outputTokens = Math.round(fullText.length / 4);
      const costUsd = calculateCost(modelId, inputTokens, outputTokens);
      const usage: Usage = { inputTokens, outputTokens, costUsd, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage,
        status: "ok",
      });
      await recordTokenUsage(req.userId, inputTokens + outputTokens);

      yield { token: "", isComplete: true, usage };
    } catch (err: any) {
      if (req.signal?.aborted) {
        return;
      }
      const latencyMs = Date.now() - startTime;
      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs },
        status: "error",
        error: err?.message || String(err),
      });
      throw AppError.aiUnavailable(`Streaming generation failed: ${err?.message}`);
    }
  }

  async *streamWithTools(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    tools: ToolDefinition[];
    temperature?: number;
    maxOutputTokens?: number;
    userId: string;
    requestId: string;
    promptVersion: string;
    signal?: AbortSignal;
  }): AsyncIterable<AgentStreamChunk> {
    const startTime = Date.now();
    const modelId = this.resolveModel(req.model);

    await checkDailyTokenBudget(req.userId);

    try {
      const responseStream = await this.ai.models.generateContentStream({
        model: modelId,
        contents: req.messages.map((m) => ({
          role: m.role === "assistant" ? "model" : "user",
          parts: [{ text: m.content }],
        })),
        config: {
          systemInstruction: req.system ? { parts: [{ text: req.system }] } : undefined,
          temperature: req.temperature ?? 0.1,
          maxOutputTokens: req.maxOutputTokens,
        },
      });

      let fullText = "";
      for await (const chunk of responseStream) {
        if (req.signal?.aborted) {
          return;
        }

        const candidate = chunk.candidates?.[0];
        if (candidate?.content?.parts) {
          for (const part of candidate.content.parts) {
            if ((part as any).functionCall) {
              const fc = (part as any).functionCall;
              yield {
                type: "tool_call",
                toolCall: {
                  name: fc.name,
                  args: fc.args || {},
                },
              };
            } else if (part.text) {
              fullText += part.text;
              yield { type: "token", text: part.text };
            }
          }
        }
      }

      const latencyMs = Date.now() - startTime;
      const inputTokens = req.messages.reduce((acc, m) => acc + Math.round(m.content.length / 4), 0);
      const outputTokens = Math.round(fullText.length / 4);
      const costUsd = calculateCost(modelId, inputTokens, outputTokens);
      const usage: Usage = { inputTokens, outputTokens, costUsd, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage,
        status: "ok",
      });
      await recordTokenUsage(req.userId, inputTokens + outputTokens);

      yield { type: "done", usage };
    } catch (err: any) {
      if (req.signal?.aborted) {
        return;
      }
      throw AppError.aiUnavailable(`Agent tool streaming failed: ${err?.message}`);
    }
  }

  async embed(req: {
    texts: string[];
    kind: "document" | "query";
    userId: string;
    requestId: string;
  }): Promise<{ vectors: number[][]; usage: Usage }> {
    const startTime = Date.now();
    const modelId = env.EMBEDDING_MODEL;

    try {
      const response = await this.ai.models.embedContent({
        model: modelId,
        contents: req.texts.map((t) => ({ parts: [{ text: t }] })),
        config: {
          outputDimensionality: env.EMBEDDING_DIM,
        },
      });

      const resp = response as any;
      const vectors: number[][] =
        resp.embeddings?.map((e: any) => e.values) ||
        (resp.embedding?.values ? [resp.embedding.values] : []);
      const latencyMs = Date.now() - startTime;
      const usage: Usage = {
        inputTokens: req.texts.reduce((acc, t) => acc + Math.round(t.length / 4), 0),
        outputTokens: 0,
        costUsd: 0,
        latencyMs,
      };

      return { vectors, usage };
    } catch (err: any) {
      throw AppError.aiUnavailable(`Embedding failed: ${err?.message}`);
    }
  }
}
