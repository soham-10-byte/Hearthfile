import { GoogleGenAI, Type } from "@google/genai";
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

type GeminiJsonSchema = {
  type: Type;
  description?: string;
  properties?: Record<string, GeminiJsonSchema>;
  required?: string[];
  enum?: string[];
  items?: GeminiJsonSchema;
};

function zodToGeminiSchema(schema: z.ZodTypeAny): GeminiJsonSchema {
  const current = schema as any;
  const def = current._def;
  const description = current.description;

  switch (def.typeName) {
    case "ZodObject": {
      const shape = def.shape();
      const properties: Record<string, GeminiJsonSchema> = {};
      const required: string[] = [];

      for (const [key, value] of Object.entries(shape) as Array<[string, z.ZodTypeAny]>) {
        const property = zodToGeminiSchema(value);
        properties[key] = property;
        if ((value as any)._def.typeName !== "ZodOptional") {
          required.push(key);
        }
      }

      return {
        type: Type.OBJECT,
        ...(description ? { description } : {}),
        properties,
        ...(required.length ? { required } : {}),
      };
    }
    case "ZodOptional":
      return zodToGeminiSchema(def.innerType);
    case "ZodNullable":
      return zodToGeminiSchema(def.innerType);
    case "ZodString":
      return { type: Type.STRING, ...(description ? { description } : {}) };
    case "ZodBoolean":
      return { type: Type.BOOLEAN, ...(description ? { description } : {}) };
    case "ZodNumber":
      return { type: Type.NUMBER, ...(description ? { description } : {}) };
    case "ZodEnum":
      return { type: Type.STRING, enum: def.values, ...(description ? { description } : {}) };
    case "ZodArray":
      return { type: Type.ARRAY, items: zodToGeminiSchema(def.type), ...(description ? { description } : {}) };
    default:
      return { type: Type.STRING, ...(description ? { description } : {}) };
  }
}

export class GeminiGateway implements LLMGateway {
  private ai: GoogleGenAI;

  constructor(apiKey?: string) {
    const key = apiKey || env.LLM_API_KEY || "dummy_key_for_dev";
    this.ai = new GoogleGenAI({ apiKey: key });
  }

  private estimateTokens(messages: ChatMessage[], system?: string): number {
    const msgChars = messages.reduce((acc, m) => acc + m.content.length, 0);
    return Math.round(((system?.length || 0) + msgChars) / 4);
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
        async (signal) => {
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
              abortSignal: signal,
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

    let estimatedInputTokens = this.estimateTokens(req.messages, req.system);

    try {
      const response = await withRetry(
        async (signal) => {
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
              abortSignal: signal,
            },
          });
        },
        { task: req.task }
      );

      estimatedInputTokens = response.usageMetadata?.promptTokenCount || estimatedInputTokens;
      const rawOutputTokens = response.usageMetadata?.candidatesTokenCount || 0;
      const latencyMs = Date.now() - startTime;
      const rawText = response.text || "{}";
      const parsedJson = JSON.parse(rawText);
      const validated = req.schema.parse(parsedJson);

      const inputTokens = response.usageMetadata?.promptTokenCount || 0;
      const outputTokens = rawOutputTokens;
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
      const isValidationOrParseError = err?.name === "ZodError" || err instanceof SyntaxError;
      if (isValidationOrParseError && estimatedInputTokens > 0) {
        await recordTokenUsage(req.userId, estimatedInputTokens);
      }
      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "gemini",
        model: modelId,
        promptVersion: req.promptVersion,
        usage: {
          inputTokens: isValidationOrParseError ? estimatedInputTokens : 0,
          outputTokens: 0,
          costUsd: isValidationOrParseError ? calculateCost(modelId, estimatedInputTokens, 0) : 0,
          latencyMs,
        },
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

    let fullText = "";
    const inputTokens = this.estimateTokens(req.messages, req.system);
    let usageRecorded = false;

    const flushAbortedUsage = async () => {
      if (usageRecorded) return;
      usageRecorded = true;
      const outputTokens = Math.round(fullText.length / 4);
      await recordTokenUsage(req.userId, inputTokens + outputTokens);
    };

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
          abortSignal: req.signal,
        },
      });

      for await (const chunk of responseStream) {
        if (req.signal?.aborted) {
          logger.info({ requestId: req.requestId }, "Stream aborted by client signal");
          await flushAbortedUsage();
          return;
        }

        const token = chunk.text || "";
        if (token) {
          fullText += token;
          yield { token, isComplete: false };
        }
      }

      const latencyMs = Date.now() - startTime;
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
      usageRecorded = true;
      await recordTokenUsage(req.userId, inputTokens + outputTokens);

      yield { token: "", isComplete: true, usage };
    } catch (err: any) {
      if (req.signal?.aborted) {
        await flushAbortedUsage();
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

    let fullText = "";
    const inputTokens = this.estimateTokens(req.messages, req.system);
    let usageRecorded = false;

    const flushAbortedUsage = async () => {
      if (usageRecorded) return;
      usageRecorded = true;
      const outputTokens = Math.round(fullText.length / 4);
      await recordTokenUsage(req.userId, inputTokens + outputTokens);
    };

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
          abortSignal: req.signal,
          tools: [
            {
              functionDeclarations: req.tools.map((tool) => ({
                name: tool.name,
                description: tool.description,
                parameters: zodToGeminiSchema(tool.argsSchema),
              })),
            },
          ],
        },
      });

      for await (const chunk of responseStream) {
        if (req.signal?.aborted) {
          await flushAbortedUsage();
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
      usageRecorded = true;
      await recordTokenUsage(req.userId, inputTokens + outputTokens);

      yield { type: "done", usage };
    } catch (err: any) {
      if (req.signal?.aborted) {
        await flushAbortedUsage();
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

    await checkDailyTokenBudget(req.userId);

    try {
      const response = await withRetry(
        async (signal) =>
          this.ai.models.embedContent({
            model: modelId,
            contents: req.texts.map((t) => ({ parts: [{ text: t }] })),
            config: {
              outputDimensionality: env.EMBEDDING_DIM,
              abortSignal: signal,
            },
          }),
        { task: "embed" }
      );

      const resp = response as any;
      const vectors: number[][] =
        resp.embeddings?.map((e: any) => e.values) ||
        (resp.embedding?.values ? [resp.embedding.values] : []);
      const latencyMs = Date.now() - startTime;
      const inputTokens = req.texts.reduce((acc, t) => acc + Math.round(t.length / 4), 0);
      const costUsd = calculateCost(modelId, inputTokens, 0);
      const usage: Usage = {
        inputTokens,
        outputTokens: 0,
        costUsd,
        latencyMs,
      };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: "embed",
        provider: "gemini",
        model: modelId,
        promptVersion: "v1",
        usage,
        status: "ok",
      });
      await recordTokenUsage(req.userId, inputTokens);

      return { vectors, usage };
    } catch (err: any) {
      throw AppError.aiUnavailable(`Embedding failed: ${err?.message}`);
    }
  }
}
