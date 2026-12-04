/**
 * Pricing table in USD per 1M tokens.
 * Keep updated when provider prices change per AI_SYSTEM_DESIGN.md section 14.
 */
interface ModelPricing {
  inputPerMillion: number;
  outputPerMillion: number;
}

const PRICING_TABLE: Record<string, ModelPricing> = {
  // Gemini 3.5 Flash / Flash Lite
  "gemini-3.5-flash": { inputPerMillion: 0.1, outputPerMillion: 0.4 },
  "gemini-3.5-flash-lite": { inputPerMillion: 0.05, outputPerMillion: 0.2 },
  // Gemini Embedding 001
  "gemini-embedding-001": { inputPerMillion: 0.025, outputPerMillion: 0 },
  // Gemini 1.5 Flash (legacy telemetry)
  "gemini-1.5-flash": { inputPerMillion: 0.075, outputPerMillion: 0.3 },
  // Gemini 1.5 Flash 8B (legacy telemetry)
  "gemini-1.5-flash-8b": { inputPerMillion: 0.0375, outputPerMillion: 0.15 },
  // Text Embedding 004 (legacy telemetry)
  "text-embedding-004": { inputPerMillion: 0.025, outputPerMillion: 0 },
  // Default fallback
  default: { inputPerMillion: 0.1, outputPerMillion: 0.4 },
};

export function calculateCost(model: string, inputTokens: number, outputTokens: number): number {
  const pricing = PRICING_TABLE[model] || PRICING_TABLE.default;
  const inputCost = (inputTokens / 1_000_000) * pricing.inputPerMillion;
  const outputCost = (outputTokens / 1_000_000) * pricing.outputPerMillion;
  return Number((inputCost + outputCost).toFixed(6));
}
