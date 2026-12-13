import { createRequire } from "node:module";
import { logger } from "../../lib/logger.js";
import { AppError } from "../../lib/errors.js";
import { env } from "../../config/env.js";

const require = createRequire(import.meta.url);
const pdf = require("pdf-parse");

export interface PageText {
  pageNumber: number;
  text: string;
}

export interface ParsedPdfResult {
  text: string;
  numPages: number;
  isScanned: boolean;
  pages: PageText[];
}

/**
 * Per-page PDF extraction with header/footer cleanup, scanned detection, and whitespace normalization.
 * AI_SYSTEM_DESIGN.md Section 6.1
 */
export async function parsePdf(buffer: Buffer): Promise<ParsedPdfResult> {
  try {
    const { PDFParse } = pdf;
    let pages: PageText[] = [];
    let fullText = "";
    let numPages = 1;

    if (PDFParse) {
      const parser = new PDFParse({ data: buffer });
      const result = await parser.getText();
      numPages = result.total || 1;
      fullText = result.text || "";

      if (Array.isArray(result.pages)) {
        pages = result.pages.map((p: any) => ({
          pageNumber: p.num || 1,
          text: (p.text || "").trim(),
        }));
      }
    } else {
      // Fallback
      const data = await pdf(buffer);
      fullText = data.text || "";
      numPages = data.numpages || 1;
      pages = [{ pageNumber: 1, text: fullText.trim() }];
    }

    // Enforce MAX_MANUAL_PAGES
    if (numPages > env.MAX_MANUAL_PAGES) {
      throw AppError.validation(
        `PDF exceeds maximum allowed pages of ${env.MAX_MANUAL_PAGES} (received ${numPages} pages).`
      );
    }

    // Clean up headers and footers across pages (lines appearing on > 50% of pages when numPages >= 3)
    if (pages.length >= 3) {
      const lineFrequency: Record<string, number> = {};
      for (const page of pages) {
        const lines = page.text.split("\n").map((l) => l.trim()).filter((l) => l.length > 2 && l.length < 120);
        const uniqueLinesOnPage = new Set(lines);
        for (const line of uniqueLinesOnPage) {
          lineFrequency[line] = (lineFrequency[line] || 0) + 1;
        }
      }

      const threshold = pages.length * 0.5;
      const runningHeaders = new Set(
        Object.entries(lineFrequency)
          .filter(([_, count]) => count > threshold)
          .map(([line]) => line)
      );

      if (runningHeaders.size > 0) {
        pages = pages.map((page) => ({
          ...page,
          text: page.text
            .split("\n")
            .filter((line) => !runningHeaders.has(line.trim()))
            .join("\n"),
        }));
      }
    }

    // Normalize hyphenated words across lines & whitespace on each page
    pages = pages.map((page) => {
      let t = page.text;
      // Collapse hyphenated words: "trouble-\nshooting" -> "troubleshooting"
      t = t.replace(/(\b[a-zA-Z]+)-\r?\n([a-zA-Z]+\b)/g, "$1$2");
      // Collapse excess horizontal spaces/tabs
      t = t.replace(/[ \t]+/g, " ");
      // Collapse more than two consecutive newlines
      t = t.replace(/\n{3,}/g, "\n\n");
      return {
        ...page,
        text: t.trim(),
      };
    });

    const combinedText = pages.map((p) => p.text).join("\n\n");
    const totalChars = combinedText.length;
    const MAX_MANUAL_CHARS = 2_000_000;
    if (totalChars > MAX_MANUAL_CHARS) {
      throw AppError.validation(
        `Extracted PDF text exceeds maximum allowed length of ${MAX_MANUAL_CHARS} characters.`
      );
    }
    const avgCharsPerPage = totalChars / Math.max(numPages, 1);
    const isScanned = avgCharsPerPage < 50;

    return {
      text: combinedText,
      numPages,
      isScanned,
      pages,
    };
  } catch (err: any) {
    if (err instanceof AppError) {
      throw err;
    }
    logger.warn({ err: err?.message }, "pdf-parse failed on buffer");
    return {
      text: "",
      numPages: 1,
      isScanned: true,
      pages: [],
    };
  }
}
