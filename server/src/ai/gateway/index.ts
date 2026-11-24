import { LLMGateway } from "./types.js";
import { GeminiGateway } from "./providers/gemini.js";
import { MockGateway } from "./providers/mock.js";
import { env } from "../../config/env.js";

let gatewayInstance: LLMGateway | null = null;

export function setLlmGateway(custom: LLMGateway | null): void {
  gatewayInstance = custom;
}

export function getLlmGateway(): LLMGateway {
  if (gatewayInstance) {
    return gatewayInstance;
  }

  // In test environment without explicit API keys, default to MockGateway
  if (env.NODE_ENV === "test" || !env.LLM_API_KEY) {
    gatewayInstance = new MockGateway();
    return gatewayInstance;
  }

  gatewayInstance = new GeminiGateway(env.LLM_API_KEY);
  return gatewayInstance;
}

export * from "./types.js";
export * from "./providers/mock.js";
export * from "./pricing.js";
