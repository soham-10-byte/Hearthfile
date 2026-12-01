import fs from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { extractDocument } from "../../server/src/ai/pipelines/extract.js";
import {
  LLMGateway,
  LlmTask,
  ModelTier,
  ChatMessage,
  Usage,
  StreamChunk,
  AgentStreamChunk,
  setLlmGateway,
} from "../../server/src/ai/gateway/index.js";

interface LabelItem {
  id: string;
  documentText: string;
  expected: {
    brand: string;
    model: string;
    serialNumber: string | null;
    category: string;
    purchaseDate: string;
    warrantyMonths: number;
    amount: number | null;
  };
}

/**
 * Offline deterministic extraction gateway adapter for CI/offline evals.
 * Parses ONLY the document text passed in the prompt — never reads labels.json.
 */
class HeuristicEvalGateway implements LLMGateway {
  async generateText(): Promise<{ text: string; usage: Usage }> {
    return { text: "", usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs: 1 } };
  }

  async generateObject<T>(req: {
    task: LlmTask;
    model: ModelTier;
    system?: string;
    messages: ChatMessage[];
    schema: z.ZodType<T>;
  }): Promise<{ data: T; usage: Usage }> {
    const start = Date.now();
    const text = req.system || req.messages.map((m) => m.content).join("\n");

    const matchLine = (regex: RegExp): string | null => {
      const m = text.match(regex);
      return m?.[1]?.trim() || null;
    };

    const brand = matchLine(/Brand:\s*([^\n]+)/i);
    const model = matchLine(/Model(?:\s*No)?:\s*([^\n]+)/i);
    let serialNumber = matchLine(/Serial(?:\s*(?:No|Number))?:\s*([^\n]+)/i);
    if (serialNumber && /not\s*(?:mentioned|listed)|none\s*printed/i.test(serialNumber)) {
      serialNumber = null;
    }

    // Parse dates (YYYY-MM-DD or DD/MM/YYYY)
    let purchaseDate: string | null = null;
    const isoDate = matchLine(/(?:Purchase\s*Date|Date\s*of\s*Purchase|Order\s*Date|Date):\s*(\d{4}-\d{2}-\d{2})/i);
    if (isoDate) {
      purchaseDate = isoDate;
    } else {
      const dmyDate = text.match(/(?:Purchase\s*Date|Date\s*of\s*Purchase|Order\s*Date|Date):\s*(\d{2})\/(\d{2})\/(\d{4})/i);
      if (dmyDate) {
        purchaseDate = `${dmyDate[3]}-${dmyDate[2]}-${dmyDate[1]}`;
      }
    }

    const seller = matchLine(/(?:Seller|Store|Retailer|Dealer|Vendor):\s*([^\n]+)/i);
    const invoiceNumber = matchLine(/(?:Invoice(?:\s*(?:No|ID|#))?|Bill(?:\s*(?:No|Number|#))?|Order\s*#):\s*([^\n]+)/i);
    const productName = matchLine(/(?:Product|Item|Appliance|Description):\s*([^\n]+)/i) || `${brand || ""} Appliance`.trim();

    // Parse amount
    let amount: number | null = null;
    const amountStr = matchLine(/(?:Total\s*Amount|Amount\s*Paid|Grand\s*Total|Total\s*Paid|Price|Amount|Total):\s*(?:INR|Rs\.?)?\s*([\d,]+)\s*(?:INR)?/i);
    if (amountStr) {
      const num = parseFloat(amountStr.replace(/,/g, ""));
      if (!Number.isNaN(num)) amount = num;
    }

    // Parse warranty months ("1+1 year" -> 24, "1 Year" -> 12, "24 months" -> 24)
    let durationMonths: number | null = null;
    const plusYearMatch = text.match(/(\d+)\s*\+\s*(\d+)\s*year/i);
    const yearMatch = text.match(/(?:Warranty|Coverage)[^:\n]*:\s*(\d+)\s*year/i);
    const monthMatch = text.match(/(\d+)\s*months?/i);
    if (plusYearMatch) {
      durationMonths = (parseInt(plusYearMatch[1], 10) + parseInt(plusYearMatch[2], 10)) * 12;
    } else if (monthMatch) {
      durationMonths = parseInt(monthMatch[1], 10);
    } else if (yearMatch) {
      durationMonths = parseInt(yearMatch[1], 10) * 12;
    }

    // Category heuristic
    const lower = text.toLowerCase();
    let category: any = "other";
    if (lower.includes("washing machine") || lower.includes("washer")) category = "washing_machine";
    else if (lower.includes("air conditioner") || lower.includes("split ac") || lower.includes("window ac")) category = "ac";
    else if (lower.includes("dishwasher")) category = "dishwasher";
    else if (lower.includes("refrigerator")) category = "refrigerator";
    else if (lower.includes("tv") || lower.includes("oled")) category = "tv";
    else if (lower.includes("microwave")) category = "microwave";
    else if (lower.includes("water purifier") || lower.includes("ro+uv") || lower.includes("ro water")) category = "water_purifier";
    else if (lower.includes("geyser") || lower.includes("water heater")) category = "geyser";
    else if (lower.includes("vacuum")) category = "vacuum";
    else if (lower.includes("chimney")) category = "chimney";
    else if (lower.includes("mixer")) category = "mixer";
    else if (lower.includes("laptop") || lower.includes("macbook")) category = "laptop";

    const candidate = {
      product: {
        name: productName,
        brand,
        model,
        serialNumber,
        category,
      },
      purchase: {
        date: purchaseDate,
        seller,
        amount,
        currency: "INR",
        invoiceNumber,
      },
      warranty: {
        durationMonths,
        endDate: null,
        terms: null,
      },
      fieldConfidence: {
        "product.name": productName ? 0.95 : 0.3,
        "product.brand": brand ? 0.95 : 0.3,
        "product.model": model ? 0.92 : 0.3,
        "product.serialNumber": serialNumber ? 0.9 : 0.4,
        "purchase.date": purchaseDate ? 0.95 : 0.3,
        "warranty.durationMonths": durationMonths ? 0.9 : 0.4,
      },
      notes: null,
    };

    const parsed = req.schema.parse(candidate);
    const latencyMs = Math.max(1, Date.now() - start);
    return {
      data: parsed,
      usage: { inputTokens: 180, outputTokens: 90, costUsd: 0.00004, latencyMs },
    };
  }

  async *streamText(): AsyncIterable<StreamChunk> {
    yield { token: "", isComplete: true };
  }
  async *streamWithTools(): AsyncIterable<AgentStreamChunk> {
    yield { type: "done" };
  }
  async embed(): Promise<{ vectors: number[][]; usage: Usage }> {
    return { vectors: [], usage: { inputTokens: 0, outputTokens: 0, costUsd: 0, latencyMs: 1 } };
  }
}

function norm(val: string | null | undefined): string {
  return (val || "").trim().toLowerCase();
}

export interface ExtractionEvalReport {
  provider: string;
  totalDocuments: number;
  fieldAccuracy: {
    brand: number;
    model: number;
    serialNumber: number;
    category: number;
    purchaseDate: number;
    warrantyMonths: number;
    amount: number;
    overallKeyFields: number;
  };
  avgLatencyMs: number;
  failures: number;
}

export async function runExtractionEval(liveMode: boolean): Promise<ExtractionEvalReport> {
  const datasetPath = path.resolve(process.cwd(), "evals/extraction/labels.json");
  const raw = await fs.readFile(datasetPath, "utf-8");
  const items: LabelItem[] = JSON.parse(raw);

  if (!liveMode) {
    setLlmGateway(new HeuristicEvalGateway());
  }

  const hits = {
    brand: 0,
    model: 0,
    serialNumber: 0,
    category: 0,
    purchaseDate: 0,
    warrantyMonths: 0,
    amount: 0,
  };
  let totalLatency = 0;
  let failures = 0;

  for (const item of items) {
    const start = Date.now();
    try {
      const result = await extractDocument({
        text: item.documentText,
        userId: "eval-runner",
        requestId: `eval-${item.id}`,
      });
      const d = result.data;
      if (norm(d.product.brand) === norm(item.expected.brand)) hits.brand++;
      if (norm(d.product.model) === norm(item.expected.model)) hits.model++;
      if (norm(d.product.serialNumber) === norm(item.expected.serialNumber)) hits.serialNumber++;
      if (norm(d.product.category) === norm(item.expected.category)) hits.category++;
      if (norm(d.purchase.date) === norm(item.expected.purchaseDate)) hits.purchaseDate++;
      if (d.warranty.durationMonths === item.expected.warrantyMonths) hits.warrantyMonths++;
      if (d.purchase.amount === item.expected.amount) hits.amount++;
    } catch {
      failures++;
    }
    totalLatency += Date.now() - start;
  }

  const n = items.length;
  const pct = (count: number) => Number(((count / n) * 100).toFixed(1));
  const overallKeyFields = Number(
    (
      ((hits.brand + hits.model + hits.purchaseDate + hits.warrantyMonths) / (n * 4)) *
      100
    ).toFixed(1)
  );

  return {
    provider: liveMode ? "gemini" : "mock-heuristic",
    totalDocuments: n,
    fieldAccuracy: {
      brand: pct(hits.brand),
      model: pct(hits.model),
      serialNumber: pct(hits.serialNumber),
      category: pct(hits.category),
      purchaseDate: pct(hits.purchaseDate),
      warrantyMonths: pct(hits.warrantyMonths),
      amount: pct(hits.amount),
      overallKeyFields,
    },
    avgLatencyMs: Number((totalLatency / n).toFixed(1)),
    failures,
  };
}
