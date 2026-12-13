import { isAfter, isBefore, isValid, parseISO } from "date-fns";
import { ExtractionSchema, ExtractionData } from "@homevault/shared";
import { getLlmGateway } from "../gateway/index.js";
import { loadPrompt } from "../prompts/loader.js";
import { env } from "../../config/env.js";
import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";

export interface ExtractionPipelineResult {
  data: ExtractionData;
  reviewReasons: string[];
  promptVersion: string;
  model: string;
  isDerivedEndDate: boolean;
}

const MAX_EXTRACT_TEXT_CHARS = 200_000;

export async function extractDocument(params: {
  text?: string;
  image?: { mimeType: string; data: Buffer };
  userId: string;
  requestId: string;
}): Promise<ExtractionPipelineResult> {
  const gateway = getLlmGateway();
  const boundedText = params.text ? params.text.slice(0, MAX_EXTRACT_TEXT_CHARS) : undefined;
  const prompt = await loadPrompt("extract.v1", {
    documentText: boundedText || "[Visual image uploaded for extraction]",
  });

  let rawExtraction: ExtractionData | null = null;
  let lastError: unknown = null;
  const maxRepairs = 2; // Rule E4: at most 2 repair attempts

  // Attempt 1: Initial extraction
  try {
    const { data } = await gateway.generateObject({
      task: "extract",
      model: "extract",
      system: prompt.text,
      messages: [{ role: "user", content: "Extract all key appliance, purchase, and warranty details from this document." }],
      schema: ExtractionSchema,
      images: params.image ? [params.image] : undefined,
      userId: params.userId,
      requestId: params.requestId,
      promptVersion: prompt.version,
    });
    rawExtraction = data;
  } catch (err) {
    lastError = err;
    logger.warn({ err, requestId: params.requestId }, "First extraction attempt failed validation; starting repair loop");
  }

  // Repair Loop if needed (max 2 attempts)
  if (!rawExtraction) {
    for (let attempt = 1; attempt <= maxRepairs; attempt++) {
      try {
        const repairPrompt = await loadPrompt("repair.v1", {
          validationErrors: JSON.stringify(lastError, null, 2),
          previousOutput: "[Invalid Schema Output]",
          documentText: boundedText || "[Visual image uploaded]",
        });

        const { data } = await gateway.generateObject({
          task: "extract",
          model: "extract",
          system: repairPrompt.text,
          messages: [{ role: "user", content: "Please correct the output to match the schema exactly." }],
          schema: ExtractionSchema,
          images: params.image ? [params.image] : undefined,
          userId: params.userId,
          requestId: params.requestId,
          promptVersion: repairPrompt.version,
        });

        rawExtraction = data;
        logger.info({ attempt, requestId: params.requestId }, "Repair attempt succeeded");
        break;
      } catch (repairErr) {
        lastError = repairErr;
        logger.warn({ attempt, requestId: params.requestId }, "Repair attempt failed");
      }
    }
  }

  // If still failed after repairs, fall back gracefully to partial empty form per Rule E4
  if (!rawExtraction) {
    logger.error({ requestId: params.requestId }, "Extraction failed after repair loop; failing gracefully to manual entry");
    throw AppError.validation("Could not extract structured data clearly from document. Please review and enter details manually.", [lastError]);
  }

  // Post-processing & Sanity Checks per AI_SYSTEM_DESIGN.md 5.4
  const reviewReasons: string[] = [];
  const now = new Date();
  const minDate = new Date("1990-01-01");

  // Sanity check purchase date
  if (rawExtraction.purchase.date) {
    const pDate = parseISO(rawExtraction.purchase.date);
    if (!isValid(pDate) || isAfter(pDate, now) || isBefore(pDate, minDate)) {
      reviewReasons.push(`Purchase date ${rawExtraction.purchase.date} appears outside normal bounds (1990 - today).`);
    }
  } else {
    reviewReasons.push("Purchase date is missing.");
  }

  // Sanity check warranty duration & end date derivation
  let isDerivedEndDate = false;
  if (!rawExtraction.warranty.endDate && rawExtraction.purchase.date && rawExtraction.warranty.durationMonths) {
    const parts = rawExtraction.purchase.date.split("-").map(Number);
    if (parts.length === 3 && parts.every((n) => !isNaN(n))) {
      const [y, m, d] = parts;
      const dateUtc = new Date(Date.UTC(y, m - 1, d));
      dateUtc.setUTCMonth(dateUtc.getUTCMonth() + rawExtraction.warranty.durationMonths);
      dateUtc.setUTCDate(dateUtc.getUTCDate() - 1);
      rawExtraction.warranty.endDate = dateUtc.toISOString().slice(0, 10);
      isDerivedEndDate = true;
    }
  }

  // Check confidence thresholds (Rule: flag any field < 0.7)
  const confidences = rawExtraction.fieldConfidence || {};
  for (const [field, score] of Object.entries(confidences)) {
    if (score < 0.7) {
      reviewReasons.push(`Low confidence on ${field} (${Math.round(score * 100)}%).`);
    }
  }

  if (!rawExtraction.product.name && !rawExtraction.product.model) {
    reviewReasons.push("Product name and model could not be identified with certainty.");
  }

  return {
    data: rawExtraction,
    reviewReasons,
    promptVersion: prompt.version,
    model: env.LLM_MODEL_EXTRACT,
    isDerivedEndDate,
  };
}
