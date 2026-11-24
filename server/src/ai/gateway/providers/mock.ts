import { z } from "zod";
import { LLMGateway, LlmTask, ModelTier, ChatMessage, Usage } from "../types.js";
import { recordLlmLog } from "../logger.js";
import { env } from "../../../config/env.js";

export interface MockFixture {
  generateTextResponse?: string;
  generateObjectResponse?: unknown;
  embedResponse?: number[][];
  shouldFailWith?: Error;
  validationFailureAttempts?: number; // How many times to return invalid before returning valid
}

export class MockGateway implements LLMGateway {
  private fixtures: MockFixture = {};
  private objectCallCount = 0;

  constructor(fixtures?: MockFixture) {
    if (fixtures) this.fixtures = fixtures;
  }

  setFixtures(fixtures: MockFixture) {
    this.fixtures = fixtures;
    this.objectCallCount = 0;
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

    const raw = this.fixtures.generateObjectResponse ?? {};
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

    return { data: parsed, usage };
  }

  async *streamText(_req: any): AsyncIterable<any> {
    yield { token: "Mocked ", isComplete: false };
    yield { token: "stream.", isComplete: true };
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
    const vectors = texts.map((t) => {
      // Deterministic normalized vector reflecting text characters
      const v = new Array(dim).fill(0.01);
      const lower = t.toLowerCase();
      for (let i = 0; i < lower.length; i++) {
        const idx = (lower.charCodeAt(i) * 37 + i) % dim;
        v[idx] += 0.15;
      }
      const norm = Math.sqrt(v.reduce((sum, val) => sum + val * val, 0));
      return v.map((val) => (norm > 0 ? val / norm : 0));
    });

    return {
      vectors,
      usage: { inputTokens: texts.length * 10, outputTokens: 0, costUsd: 0, latencyMs: 5 },
    };
  }
}
