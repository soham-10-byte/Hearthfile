import { createRequire } from "node:module";
import { logger } from "../../lib/logger.js";

const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");

export interface ParsedPdfResult {
  text: string;
  numPages: number;
  isScanned: boolean;
}

export async function parsePdf(buffer: Buffer): Promise<ParsedPdfResult> {
  try {
    const data = await pdf(buffer);
    const text = data.text || "";
    const numPages = data.numpages || 1;

    // Detect scanned PDFs: if average characters per page is very low (< 50 chars)
    const avgCharsPerPage = text.trim().length / Math.max(numPages, 1);
    const isScanned = avgCharsPerPage < 50;

    return {
      text: text.trim(),
      numPages,
      isScanned,
    };
  } catch (err: any) {
    logger.warn({ err: err?.message }, "pdf-parse failed on buffer");
    return {
      text: "",
      numPages: 1,
      isScanned: true,
    };
  }
}
