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
import { recordLlmLog } from "../logger.js";
import { withRetry } from "../retry.js";
import { checkDailyTokenBudget, recordTokenUsage } from "../budget.js";
import { env } from "../../../config/env.js";
import { AppError } from "../../../lib/errors.js";
import { logger } from "../../../lib/logger.js";

type JsonSchema = {
  type: string;
  description?: string;
  properties?: Record<string, JsonSchema>;
  required?: string[];
  enum?: string[];
  items?: JsonSchema;
};

function zodToJsonSchema(schema: z.ZodTypeAny): JsonSchema {
  const current = schema as any;
  const def = current._def;
  const description = current.description;

  switch (def.typeName) {
    case "ZodObject": {
      const shape = def.shape();
      const properties: Record<string, JsonSchema> = {};
      const required: string[] = [];

      for (const [key, value] of Object.entries(shape) as Array<[string, z.ZodTypeAny]>) {
        properties[key] = zodToJsonSchema(value);
        if ((value as any)._def.typeName !== "ZodOptional") {
          required.push(key);
        }
      }

      return {
        type: "object",
        ...(description ? { description } : {}),
        properties,
        ...(required.length ? { required } : {}),
      };
    }
    case "ZodOptional":
    case "ZodNullable":
      return zodToJsonSchema(def.innerType);
    case "ZodString":
      return { type: "string", ...(description ? { description } : {}) };
    case "ZodBoolean":
      return { type: "boolean", ...(description ? { description } : {}) };
    case "ZodNumber":
      return { type: "number", ...(description ? { description } : {}) };
    case "ZodEnum":
      return { type: "string", enum: def.values, ...(description ? { description } : {}) };
    case "ZodArray":
      return { type: "array", items: zodToJsonSchema(def.type), ...(description ? { description } : {}) };
    default:
      return { type: "string", ...(description ? { description } : {}) };
  }
}

interface OllamaMessage {
  role: "system" | "user" | "assistant";
  content: string;
  images?: string[];
}

interface OllamaChatChunk {
  message?: {
    role?: string;
    content?: string;
    tool_calls?: Array<{
      function?: {
        name?: string;
        arguments?: Record<string, unknown> | string;
      };
    }>;
  };
  done?: boolean;
  prompt_eval_count?: number;
  eval_count?: number;
}

export class OllamaGateway implements LLMGateway {
  private baseUrl: string;

  constructor(baseUrl?: string) {
    const raw = (baseUrl || env.OLLAMA_BASE_URL || "http://localhost:11434").replace(/\/+$/, "");
    const parsed = new URL(raw);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
      throw new Error(`Unsupported OLLAMA_BASE_URL protocol: ${parsed.protocol}`);
    }
    this.baseUrl = raw;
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

  private estimateTokens(messages: ChatMessage[], system?: string): number {
    const msgChars = messages.reduce((acc, m) => acc + m.content.length, 0);
    return Math.round(((system?.length || 0) + msgChars) / 4);
  }

  private buildMessages(
    messages: ChatMessage[],
    system?: string,
    images?: { mimeType: string; data: Buffer }[]
  ): OllamaMessage[] {
    const result: OllamaMessage[] = [];
    if (system) {
      result.push({ role: "system", content: system });
    }
    const base64Images = images?.map((img) => img.data.toString("base64"));
    messages.forEach((m, idx) => {
      const attachImages = base64Images?.length && idx === messages.length - 1 && m.role === "user";
      result.push({
        role: m.role,
        content: m.content,
        ...(attachImages ? { images: base64Images } : {}),
      });
    });
    return result;
  }

  private async postJson<T>(endpoint: string, body: unknown, signal?: AbortSignal): Promise<T> {
    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Ollama API error (${res.status}): ${errText}`);
    }
    return (await res.json()) as T;
  }

  private async *streamNdjson(
    endpoint: string,
    body: unknown,
    signal?: AbortSignal
  ): AsyncIterable<OllamaChatChunk> {
    const res = await fetch(`${this.baseUrl}${endpoint}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal,
    });
    if (!res.ok || !res.body) {
      const errText = await res.text().catch(() => res.statusText);
      throw new Error(`Ollama stream error (${res.status}): ${errText}`);
    }

    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";

    try {
      while (true) {
        if (signal?.aborted) return;
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split("\n");
        buffer = lines.pop() ?? "";

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed) continue;
          yield JSON.parse(trimmed) as OllamaChatChunk;
        }
      }

      const tail = buffer.trim();
      if (tail) {
        yield JSON.parse(tail) as OllamaChatChunk;
      }
    } finally {
      reader.releaseLock();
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
        async (signal) =>
          this.postJson<OllamaChatChunk>(
            "/api/chat",
            {
              model: modelId,
              messages: this.buildMessages(req.messages, req.system),
              stream: false,
              options: {
                temperature: req.temperature ?? 0.2,
                ...(req.maxOutputTokens ? { num_predict: req.maxOutputTokens } : {}),
              },
            },
            signal
          ),
        { task: req.task }
      );

      const latencyMs = Date.now() - startTime;
      const text = response.message?.content || "";
      const inputTokens = response.prompt_eval_count ?? this.estimateTokens(req.messages, req.system);
      const outputTokens = response.eval_count ?? Math.round(text.length / 4);
      const usage: Usage = { inputTokens, outputTokens, costUsd: 0, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "ollama",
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
        provider: "ollama",
        model: modelId,
        promptVersion: req.promptVersion,
        usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs },
        status: "error",
        error: err?.message || String(err),
      });
      throw AppError.aiUnavailable(`Ollama generation failed: ${err?.message}`);
    }
  }

  async generateObject<T>(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    schema: z.ZodType<T, any, any>;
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
        async (signal) =>
          this.postJson<OllamaChatChunk>(
            "/api/chat",
            {
              model: modelId,
              messages: this.buildMessages(req.messages, req.system, req.images),
              format: zodToJsonSchema(req.schema),
              stream: false,
              options: { temperature: 0.1 },
            },
            signal
          ),
        { task: req.task }
      );

      estimatedInputTokens = response.prompt_eval_count ?? estimatedInputTokens;
      const rawOutputTokens = response.eval_count ?? 0;
      const latencyMs = Date.now() - startTime;
      const rawText = response.message?.content || "{}";
      const parsedJson = JSON.parse(rawText);
      const validated = req.schema.parse(parsedJson);

      const usage: Usage = {
        inputTokens: estimatedInputTokens,
        outputTokens: rawOutputTokens,
        costUsd: 0,
        latencyMs,
      };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "ollama",
        model: modelId,
        promptVersion: req.promptVersion,
        usage,
        status: "ok",
      });
      await recordTokenUsage(req.userId, estimatedInputTokens + rawOutputTokens);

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
        provider: "ollama",
        model: modelId,
        promptVersion: req.promptVersion,
        usage: {
          inputTokens: isValidationOrParseError ? estimatedInputTokens : 0,
          outputTokens: 0,
          costUsd: 0,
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
    let inputTokens = this.estimateTokens(req.messages, req.system);
    let outputTokens = 0;
    let usageRecorded = false;

    const flushAbortedUsage = async () => {
      if (usageRecorded) return;
      usageRecorded = true;
      await recordTokenUsage(req.userId, inputTokens + Math.round(fullText.length / 4));
    };

    try {
      const stream = this.streamNdjson(
        "/api/chat",
        {
          model: modelId,
          messages: this.buildMessages(req.messages, req.system),
          stream: true,
          options: {
            temperature: req.temperature ?? 0.2,
            ...(req.maxOutputTokens ? { num_predict: req.maxOutputTokens } : {}),
          },
        },
        req.signal
      );

      for await (const chunk of stream) {
        if (req.signal?.aborted) {
          logger.info({ requestId: req.requestId }, "Ollama stream aborted by client signal");
          await flushAbortedUsage();
          return;
        }

        const token = chunk.message?.content || "";
        if (token) {
          fullText += token;
          yield { token, isComplete: false };
        }
        if (chunk.done) {
          if (chunk.prompt_eval_count !== undefined) inputTokens = chunk.prompt_eval_count;
          outputTokens = chunk.eval_count ?? Math.round(fullText.length / 4);
        }
      }

      const latencyMs = Date.now() - startTime;
      if (!outputTokens) outputTokens = Math.round(fullText.length / 4);
      const usage: Usage = { inputTokens, outputTokens, costUsd: 0, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "ollama",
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
        provider: "ollama",
        model: modelId,
        promptVersion: req.promptVersion,
        usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs },
        status: "error",
        error: err?.message || String(err),
      });
      throw AppError.aiUnavailable(`Ollama streaming failed: ${err?.message}`);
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
    let inputTokens = this.estimateTokens(req.messages, req.system);
    let outputTokens = 0;
    let usageRecorded = false;

    const flushAbortedUsage = async () => {
      if (usageRecorded) return;
      usageRecorded = true;
      await recordTokenUsage(req.userId, inputTokens + Math.round(fullText.length / 4));
    };

    try {
      const stream = this.streamNdjson(
        "/api/chat",
        {
          model: modelId,
          messages: this.buildMessages(req.messages, req.system),
          stream: true,
          options: {
            temperature: req.temperature ?? 0.1,
            ...(req.maxOutputTokens ? { num_predict: req.maxOutputTokens } : {}),
          },
          tools: req.tools.map((tool) => ({
            type: "function",
            function: {
              name: tool.name,
              description: tool.description,
              parameters: zodToJsonSchema(tool.argsSchema),
            },
          })),
        },
        req.signal
      );

      for await (const chunk of stream) {
        if (req.signal?.aborted) {
          await flushAbortedUsage();
          return;
        }

        const toolCalls = chunk.message?.tool_calls;
        if (Array.isArray(toolCalls)) {
          for (const tc of toolCalls) {
            const name = tc.function?.name;
            if (!name) continue;
            let args: Record<string, unknown> = {};
            if (typeof tc.function?.arguments === "string") {
              try {
                args = JSON.parse(tc.function.arguments);
              } catch {
                args = {};
              }
            } else if (tc.function?.arguments && typeof tc.function.arguments === "object") {
              args = tc.function.arguments;
            }
            yield { type: "tool_call", toolCall: { name, args } };
          }
        }

        const token = chunk.message?.content || "";
        if (token) {
          fullText += token;
          yield { type: "token", text: token };
        }

        if (chunk.done) {
          if (chunk.prompt_eval_count !== undefined) inputTokens = chunk.prompt_eval_count;
          outputTokens = chunk.eval_count ?? Math.round(fullText.length / 4);
        }
      }

      const latencyMs = Date.now() - startTime;
      if (!outputTokens) outputTokens = Math.round(fullText.length / 4);
      const usage: Usage = { inputTokens, outputTokens, costUsd: 0, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "ollama",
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
      throw AppError.aiUnavailable(`Ollama agent streaming failed: ${err?.message}`);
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
          this.postJson<{ embeddings?: number[][] }>(
            "/api/embed",
            {
              model: modelId,
              input: req.texts,
            },
            signal
          ),
        { task: "embed" }
      );

      const vectors = response.embeddings || [];
      const latencyMs = Date.now() - startTime;
      const inputTokens = req.texts.reduce((acc, t) => acc + Math.round(t.length / 4), 0);
      const usage: Usage = { inputTokens, outputTokens: 0, costUsd: 0, latencyMs };

      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: "embed",
        provider: "ollama",
        model: modelId,
        promptVersion: "v1",
        usage,
        status: "ok",
      });
      await recordTokenUsage(req.userId, inputTokens);

      return { vectors, usage };
    } catch (err: any) {
      throw AppError.aiUnavailable(`Ollama embedding failed: ${err?.message}`);
    }
  }
}
