import { z } from "zod";

export type LlmTask = "classify" | "extract" | "embed" | "rag_answer" | "agent_step" | "draft_email" | "rewrite";

export type ModelTier = "chat" | "fast" | "extract";

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface Usage {
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
}

export interface StreamChunk {
  token: string;
  isComplete: boolean;
  usage?: Usage;
}

export interface AgentStreamChunk {
  type: "token" | "tool_call" | "done";
  text?: string;
  toolCall?: {
    name: string;
    args: Record<string, unknown>;
  };
  usage?: Usage;
}

export interface ToolDefinition {
  name: string;
  description: string;
  argsSchema: z.ZodType<unknown>;
}

export interface LLMGateway {
  generateText(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    temperature?: number;
    maxOutputTokens?: number;
    userId: string;
    requestId: string;
    promptVersion: string;
  }): Promise<{ text: string; usage: Usage }>;

  generateObject<T>(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    schema: z.ZodType<T, any, any>;
    images?: { mimeType: string; data: Buffer }[];
    userId: string;
    requestId: string;
    promptVersion: string;
  }): Promise<{ data: T; usage: Usage }>;

  streamText(req: {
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
  }): AsyncIterable<StreamChunk>;

  streamWithTools(req: {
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
  }): AsyncIterable<AgentStreamChunk>;

  embed(req: {
    texts: string[];
    kind: "document" | "query";
    userId: string;
    requestId: string;
  }): Promise<{ vectors: number[][]; usage: Usage }>;
}
