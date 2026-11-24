import { PageText } from "./parsePdf.js";

export interface ChunkOutput {
  text: string;
  textToEmbed: string;
  page: number;
  section: string;
  tokenCount: number;
}

export interface ChunkManualOptions {
  brand?: string;
  model?: string;
  targetTokens?: number; // Default 500-700
  overlapTokens?: number; // Default ~80
}

/**
 * Roughly estimate tokens from text (~4 chars per token).
 */
export function estimateTokens(text: string): number {
  return Math.ceil(text.length / 4);
}

/**
 * Format context header prepended to the embedded text per AI_SYSTEM_DESIGN Section 6.2:
 * "{brand} {model} manual — {section}\n"
 */
export function formatContextHeader(brand: string, model: string, section: string): string {
  const applianceLabel = `${brand} ${model}`.trim() || "Appliance";
  return `${applianceLabel} manual — ${section}\n`;
}

const HEADING_REGEX = /^(?:(?:[0-9]+(?:\.[0-9]+)*\s+[A-Z][\w\s-]{2,60})|(?:[A-Z\s]{4,60}:?)|(?:#{1,3}\s+.+))$/;
const ERROR_CODE_PREFIX = /^(?:(?:Error\s+Code\s*:?|Code\s*:?|[E|F|d|t|C|u|H][0-9]{1,3}\b)|(?:4C|5C|UB|OE|IE|dE|LE|TE|HE|CE)\b)/i;

/**
 * Heading-aware chunker targeting 500-700 tokens with ~80 token overlap.
 * Keeps error code tables and troubleshooting lines intact.
 * AI_SYSTEM_DESIGN.md Section 6.2
 */
export function chunkManualText(pages: PageText[], options: ChunkManualOptions = {}): ChunkOutput[] {
  const brand = options.brand || "Appliance";
  const modelName = options.model || "";
  const targetTokens = options.targetTokens || 600;
  const overlapTokens = options.overlapTokens || 80;

  // Approximate character budgets
  const targetChars = targetTokens * 4;
  const overlapChars = overlapTokens * 4;

  const chunks: ChunkOutput[] = [];
  let currentSection = "General";

  for (const page of pages) {
    const rawLines = page.text.split("\n");
    let currentChunkLines: string[] = [];
    let currentChunkCharCount = 0;

    for (let i = 0; i < rawLines.length; i++) {
      const line = rawLines[i].trim();
      if (!line) continue;

      // Detect section headings
      if (HEADING_REGEX.test(line) && line.length < 80) {
        // If current chunk has substantive content, flush it
        if (currentChunkLines.length > 0 && currentChunkCharCount > 150) {
          const text = currentChunkLines.join("\n").trim();
          const contextHeader = formatContextHeader(brand, modelName, currentSection);
          chunks.push({
            text,
            textToEmbed: `${contextHeader}${text}`,
            page: page.pageNumber,
            section: currentSection,
            tokenCount: estimateTokens(text),
          });

          // Reset with overlap if appropriate
          currentChunkLines = [];
          currentChunkCharCount = 0;
        }

        // Update active section
        currentSection = line.replace(/^#{1,3}\s+/, "").replace(/:$/, "").trim();
        currentChunkLines.push(line);
        currentChunkCharCount += line.length + 1;
        continue;
      }

      // Check if error code block
      const isErrorCodeLine = ERROR_CODE_PREFIX.test(line);

      // If adding this line exceeds target chars
      if (currentChunkCharCount + line.length > targetChars) {
        // Avoid splitting an error code and its immediate description
        if (isErrorCodeLine && currentChunkCharCount > 200) {
          // Flush before the error code so the error code starts cleanly in the next chunk
          const text = currentChunkLines.join("\n").trim();
          const contextHeader = formatContextHeader(brand, modelName, currentSection);
          chunks.push({
            text,
            textToEmbed: `${contextHeader}${text}`,
            page: page.pageNumber,
            section: currentSection,
            tokenCount: estimateTokens(text),
          });

          currentChunkLines = [line];
          currentChunkCharCount = line.length + 1;
          continue;
        }

        // Normal flush with overlap
        const text = currentChunkLines.join("\n").trim();
        const contextHeader = formatContextHeader(brand, modelName, currentSection);
        chunks.push({
          text,
          textToEmbed: `${contextHeader}${text}`,
          page: page.pageNumber,
          section: currentSection,
          tokenCount: estimateTokens(text),
        });

        // Compute overlap lines from the end of currentChunkLines
        const overlapLines: string[] = [];
        let accumulatedOverlap = 0;
        for (let j = currentChunkLines.length - 1; j >= 0; j--) {
          const prevLine = currentChunkLines[j];
          if (accumulatedOverlap + prevLine.length > overlapChars) break;
          overlapLines.unshift(prevLine);
          accumulatedOverlap += prevLine.length + 1;
        }

        currentChunkLines = [...overlapLines, line];
        currentChunkCharCount = accumulatedOverlap + line.length + 1;
      } else {
        currentChunkLines.push(line);
        currentChunkCharCount += line.length + 1;
      }
    }

    // Flush any leftover lines for this page
    if (currentChunkLines.length > 0) {
      const text = currentChunkLines.join("\n").trim();
      if (text.length > 20) {
        const contextHeader = formatContextHeader(brand, modelName, currentSection);
        chunks.push({
          text,
          textToEmbed: `${contextHeader}${text}`,
          page: page.pageNumber,
          section: currentSection,
          tokenCount: estimateTokens(text),
        });
      }
    }
  }

  return chunks;
}
