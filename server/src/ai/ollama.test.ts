import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import { z } from "zod";
import { OllamaGateway } from "./gateway/providers/ollama.js";

vi.mock("./gateway/budget.js", () => ({
  checkDailyTokenBudget: vi.fn().mockResolvedValue(undefined),
  recordTokenUsage: vi.fn().mockResolvedValue(undefined),
}));

vi.mock("./gateway/logger.js", () => ({
  recordLlmLog: vi.fn().mockResolvedValue(undefined),
}));

describe("OllamaGateway", () => {
  const originalFetch = global.fetch;

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    global.fetch = originalFetch;
  });

  it("rejects non-http(s) base URLs", () => {
    expect(() => new OllamaGateway("file:///tmp/ollama")).toThrow(/Unsupported OLLAMA_BASE_URL/);
  });

  it("generates text via /api/chat", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: { role: "assistant", content: "Clean the lint trap." },
          prompt_eval_count: 15,
          eval_count: 6,
        }),
        { status: 200, headers: { "Content-Type": "application/json" } }
      )
    ) as unknown as typeof fetch;

    const gateway = new OllamaGateway("http://localhost:11434");
    const res = await gateway.generateText({
      task: "rag_answer",
      model: "chat",
      messages: [{ role: "user", content: "How to clean?" }],
      userId: "user-1",
      requestId: "req-1",
      promptVersion: "v1",
    });

    expect(res.text).toBe("Clean the lint trap.");
    expect(res.usage.inputTokens).toBe(15);
    expect(res.usage.outputTokens).toBe(6);
    expect(res.usage.costUsd).toBe(0);
  });

  it("validates structured JSON output in generateObject", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(
        JSON.stringify({
          message: { role: "assistant", content: JSON.stringify({ kind: "manual", confidence: 0.9 }) },
          prompt_eval_count: 20,
          eval_count: 10,
        }),
        { status: 200 }
      )
    ) as unknown as typeof fetch;

    const gateway = new OllamaGateway("http://localhost:11434");
    const schema = z.object({ kind: z.string(), confidence: z.number() });

    const res = await gateway.generateObject({
      task: "classify",
      model: "fast",
      messages: [{ role: "user", content: "Classify" }],
      schema,
      userId: "user-1",
      requestId: "req-2",
      promptVersion: "v1",
    });

    expect(res.data).toEqual({ kind: "manual", confidence: 0.9 });
  });

  it("streams tokens and tool calls via streamWithTools", async () => {
    const ndjson = [
      JSON.stringify({
        message: {
          role: "assistant",
          tool_calls: [{ function: { name: "search_manual", arguments: { query: "filter" } } }],
        },
      }),
      JSON.stringify({ message: { role: "assistant", content: "Check the " } }),
      JSON.stringify({
        message: { role: "assistant", content: "filter." },
        done: true,
        prompt_eval_count: 30,
        eval_count: 5,
      }),
    ].join("\n");

    global.fetch = vi.fn().mockResolvedValue(
      new Response(ndjson, { status: 200 })
    ) as unknown as typeof fetch;

    const gateway = new OllamaGateway("http://localhost:11434");
    const events: any[] = [];
    for await (const chunk of gateway.streamWithTools({
      task: "agent_step",
      model: "chat",
      messages: [{ role: "user", content: "Filter help" }],
      tools: [
        {
          name: "search_manual",
          description: "Search manual",
          argsSchema: z.object({ query: z.string() }),
        },
      ],
      userId: "user-1",
      requestId: "req-3",
      promptVersion: "v1",
    })) {
      events.push(chunk);
    }

    expect(events[0]).toEqual({
      type: "tool_call",
      toolCall: { name: "search_manual", args: { query: "filter" } },
    });
    expect(events[1]).toEqual({ type: "token", text: "Check the " });
    expect(events[2]).toEqual({ type: "token", text: "filter." });
    expect(events[3].type).toBe("done");
    expect(events[3].usage.inputTokens).toBe(30);
  });

  it("embeds texts via /api/embed", async () => {
    global.fetch = vi.fn().mockResolvedValue(
      new Response(JSON.stringify({ embeddings: [[0.1, 0.2, 0.3]] }), { status: 200 })
    ) as unknown as typeof fetch;

    const gateway = new OllamaGateway("http://localhost:11434");
    const res = await gateway.embed({
      texts: ["hello world"],
      kind: "query",
      userId: "user-1",
      requestId: "req-4",
    });

    expect(res.vectors).toEqual([[0.1, 0.2, 0.3]]);
  });
});
