import { GoogleGenAI } from "@google/genai";
import { z } from "zod";
import { LLMGateway, LlmTask, ModelTier, ChatMessage, Usage } from "../types.js";
import { calculateCost } from "../pricing.js";
import { recordLlmLog } from "../logger.js";
import { withRetry } from "../retry.js";
import { env } from "../../../config/env.js";
import { AppError } from "../../../lib/errors.js";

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

  async *streamText(_req: any): AsyncIterable<any> {
    throw AppError.internal("streamText will be fully configured in Phase 5 for RAG streaming");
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
