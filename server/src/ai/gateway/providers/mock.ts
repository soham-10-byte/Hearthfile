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
import { checkDailyTokenBudget, recordTokenUsage } from "../budget.js";
import { env } from "../../../config/env.js";

export interface MockFixture {
  generateTextResponse?: string;
  generateObjectResponse?: unknown;
  embedResponse?: number[][];
  shouldFailWith?: Error;
  validationFailureAttempts?: number; // How many times to return invalid before returning valid
  toolCallsSequence?: Array<Array<{ name: string; args: Record<string, unknown> }>>;
}

export class MockGateway implements LLMGateway {
  private fixtures: MockFixture = {};
  private objectCallCount = 0;
  private agentStepIndex = 0;

  constructor(fixtures?: MockFixture) {
    if (fixtures) this.fixtures = fixtures;
  }

  setFixtures(fixtures: MockFixture) {
    this.fixtures = fixtures;
    this.objectCallCount = 0;
    this.agentStepIndex = 0;
  }

  resetAgentSteps() {
    this.agentStepIndex = 0;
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
    await checkDailyTokenBudget(req.userId);
    if (this.fixtures.shouldFailWith) {
      throw this.fixtures.shouldFailWith;
    }

    const text = this.fixtures.generateTextResponse ?? "Mocked response from HomeVault Assistant.";
    const usage: Usage = { inputTokens: 50, outputTokens: 25, costUsd: 0.00001, latencyMs: 15 };

    await recordLlmLog({
      userId: req.userId,
      requestId: req.requestId,
      task: req.task,
      provider: "mock",
      model: req.model,
      promptVersion: req.promptVersion,
      usage,
      status: "ok",
    });
    await recordTokenUsage(req.userId, usage.inputTokens + usage.outputTokens);

    return { text, usage };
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
    await checkDailyTokenBudget(req.userId);
    this.objectCallCount++;

    if (this.fixtures.shouldFailWith) {
      throw this.fixtures.shouldFailWith;
    }

    // Simulate validation failure then repair if requested
    if (
      this.fixtures.validationFailureAttempts &&
      this.objectCallCount <= this.fixtures.validationFailureAttempts
    ) {
      await recordLlmLog({
        userId: req.userId,
        requestId: req.requestId,
        task: req.task,
        provider: "mock",
        model: req.model,
        promptVersion: req.promptVersion,
        usage: { inputTokens: 100, outputTokens: 50, costUsd: 0.00002, latencyMs: 20 },
        status: "validation_failed",
        error: "Simulated invalid schema output",
      });
      // Force ZodError
      return { data: req.schema.parse({ invalid: "data" }), usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs: 0 } };
    }

    let raw = this.fixtures.generateObjectResponse;
    if (raw === undefined) {
      if (req.task === "classify") {
        raw = {
          kind: "invoice",
          confidence: 0.94,
          reason: "Mock classification: purchase invoice detected.",
        };
      } else if (req.task === "extract") {
        raw = {
          product: {
            name: "Samsung Ecobubble Front Load",
            brand: "Samsung",
            model: "WW80T504DAN",
            serialNumber: "SAM-80T-44912",
            category: "washing_machine",
          },
          purchase: {
            date: "2025-02-01",
            seller: "Croma Electronics",
            amount: 34990,
            currency: "INR",
            invoiceNumber: "CRM-2025-10042",
          },
          warranty: {
            durationMonths: 24,
            endDate: null,
            terms: "2 Years Comprehensive Manufacturer Warranty",
          },
          fieldConfidence: {
            "product.name": 0.95,
            "product.brand": 0.96,
            "product.model": 0.91,
            "product.serialNumber": 0.88,
            "purchase.date": 0.94,
            "warranty.durationMonths": 0.9,
          },
          notes: "Mock extracted sample invoice",
        };
      } else {
        raw = {};
      }
    }

    const parsed = req.schema.parse(raw);
    const usage: Usage = { inputTokens: 120, outputTokens: 80, costUsd: 0.00003, latencyMs: 25 };

    await recordLlmLog({
      userId: req.userId,
      requestId: req.requestId,
      task: req.task,
      provider: "mock",
      model: req.model,
      promptVersion: req.promptVersion,
      usage,
      status: "ok",
    });
    await recordTokenUsage(req.userId, usage.inputTokens + usage.outputTokens);

    return { data: parsed, usage };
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
    const model = req.model || "chat";

    await checkDailyTokenBudget(req.userId);

    if (this.fixtures.shouldFailWith) {
      throw this.fixtures.shouldFailWith;
    }

    const tokens: string[] = this.fixtures.generateTextResponse
      ? this.fixtures.generateTextResponse.split(" ").map((w, i) => (i > 0 ? " " + w : w))
      : [
          "Based ",
          "on ",
          "the ",
          "manual [1], ",
          "clean ",
          "the ",
          "drain ",
          "pump ",
          "filter ",
          "located ",
          "at ",
          "the ",
          "bottom."
        ];

    let fullText = "";
    for (const token of tokens) {
      if (req.signal?.aborted) {
        return;
      }
      fullText += token;
      yield { token, isComplete: false };
    }

    const latencyMs = Date.now() - startTime;
    const usage: Usage = {
      inputTokens: req.messages.reduce((acc, m) => acc + Math.round(m.content.length / 4), 0) + 50,
      outputTokens: Math.round(fullText.length / 4) + 10,
      costUsd: 0.00002,
      latencyMs,
    };

    await recordLlmLog({
      userId: req.userId,
      requestId: req.requestId,
      task: req.task,
      provider: "mock",
      model,
      promptVersion: req.promptVersion,
      usage,
      status: "ok",
    });
    await recordTokenUsage(req.userId, usage.inputTokens + usage.outputTokens);

    yield { token: "", isComplete: true, usage };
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
    await checkDailyTokenBudget(req.userId);
    if (this.fixtures.shouldFailWith) {
      throw this.fixtures.shouldFailWith;
    }

    // Check if there is a simulated tool call for the current step
    const sequence = this.fixtures.toolCallsSequence;
    if (sequence && this.agentStepIndex < sequence.length) {
      const callsForStep = sequence[this.agentStepIndex++];
      if (callsForStep && callsForStep.length > 0) {
        for (const call of callsForStep) {
          yield {
            type: "tool_call",
            toolCall: call,
          };
        }
        return;
      }
    }

    // Otherwise, simulate streaming the final answer text
    const text =
      this.fixtures.generateTextResponse ||
      "I have checked your appliances and manual details. Based on the records, everything is up to date [1].";

    const words = text.split(" ");
    for (let i = 0; i < words.length; i++) {
      if (req.signal?.aborted) return;
      yield {
        type: "token",
        text: (i > 0 ? " " : "") + words[i],
      };
    }

    const usage: Usage = { inputTokens: 50, outputTokens: 25, costUsd: 0.00002, latencyMs: 15 };
    await recordLlmLog({
      userId: req.userId,
      requestId: req.requestId,
      task: req.task,
      provider: "mock",
      model: req.model || "chat",
      promptVersion: req.promptVersion,
      usage,
      status: "ok",
    });
    await recordTokenUsage(req.userId, usage.inputTokens + usage.outputTokens);

    yield {
      type: "done",
      usage,
    };
  }

  async embed(req: { texts: string[]; kind: "document" | "query" }): Promise<{ vectors: number[][]; usage: Usage }> {
    if (this.fixtures.embedResponse) {
      return {
        vectors: this.fixtures.embedResponse,
        usage: { inputTokens: (req.texts?.length || 1) * 10, outputTokens: 0, costUsd: 0, latencyMs: 5 },
      };
    }

    const dim = env.EMBEDDING_DIM || 768;
    const texts = req.texts || [""];
    const STOP = new Set(["what", "does", "how", "do", "i", "it", "and", "the", "to", "for", "with", "a", "an", "is", "in", "on", "of"]);

    const vectors = texts.map((t) => {
      const vWords = new Array(dim).fill(0);
      const words = t
        .toLowerCase()
        .replace(/[^\w\s]/g, " ")
        .split(/\s+/)
        .filter((w) => w.length > 2 && !STOP.has(w));

      for (const word of words) {
        let hash = 0;
        for (let i = 0; i < word.length; i++) {
          hash = (hash * 31 + word.charCodeAt(i)) >>> 0;
        }
        vWords[(hash % (dim - 1)) + 1] += 1.0;
      }

      const normWords = Math.sqrt(vWords.reduce((sum, val) => sum + val * val, 0));
      const unitWords = vWords.map((val) => (normWords > 0 ? val / normWords : 0));

      // Blend word features with ambient domain baseline: (1 - alpha^2)*s + alpha^2
      // alpha = sqrt(0.40) ~= 0.63245, beta = sqrt(0.60) ~= 0.77459
      const alpha = 0.63245;
      const beta = 0.77459;
      const ambientVal = alpha / Math.sqrt(dim);

      const finalV = unitWords.map((val) => beta * val + ambientVal);
      const normFinal = Math.sqrt(finalV.reduce((sum, val) => sum + val * val, 0));
      return finalV.map((val) => (normFinal > 0 ? val / normFinal : 0));
    });

    return {
      vectors,
      usage: { inputTokens: texts.length * 10, outputTokens: 0, costUsd: 0, latencyMs: 5 },
    };
  }
}
