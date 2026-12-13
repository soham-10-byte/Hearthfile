import { LLMGateway } from "./types.js";
import { GeminiGateway } from "./providers/gemini.js";
import { OllamaGateway } from "./providers/ollama.js";
import { MockGateway } from "./providers/mock.js";
import { env } from "../../config/env.js";

let gatewayInstance: LLMGateway | null = null;

export function setLlmGateway(custom: LLMGateway | null): void {
  gatewayInstance = custom;
}

function createProvider(provider: string, apiKey?: string): LLMGateway {
  if (provider === "ollama") {
    return new OllamaGateway();
  }
  if (apiKey) {
    return new GeminiGateway(apiKey);
  }
  return new MockGateway();
}

export function getLlmGateway(): LLMGateway {
  if (gatewayInstance) {
    return gatewayInstance;
  }

  if (env.NODE_ENV === "test") {
    gatewayInstance = new MockGateway();
    return gatewayInstance;
  }

  const chatGateway = createProvider(env.LLM_PROVIDER, env.LLM_API_KEY);
  const embedApiKey = env.EMBEDDING_API_KEY || env.LLM_API_KEY;
  const embedGateway =
    env.EMBEDDING_PROVIDER === env.LLM_PROVIDER
      ? chatGateway
      : createProvider(env.EMBEDDING_PROVIDER, embedApiKey);

  if (embedGateway === chatGateway) {
    gatewayInstance = chatGateway;
    return gatewayInstance;
  }

  // Allow independent chat & embedding providers (e.g. Ollama chat + Gemini embeddings)
  gatewayInstance = {
    generateText: (req) => chatGateway.generateText(req),
    generateObject: (req) => chatGateway.generateObject(req),
    streamText: (req) => chatGateway.streamText(req),
    streamWithTools: (req) => chatGateway.streamWithTools(req),
    embed: (req) => embedGateway.embed(req),
  };
  return gatewayInstance;
}

export * from "./types.js";
export * from "./providers/mock.js";
export * from "./pricing.js";
