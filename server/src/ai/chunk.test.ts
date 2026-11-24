import { describe, it, expect } from "vitest";
import { chunkManualText, formatContextHeader } from "./pipelines/chunk.js";
import { PageText } from "./pipelines/parsePdf.js";

describe("Manual Chunking Pipeline (AI_SYSTEM_DESIGN Section 6.2)", () => {
  it("generates context header correctly", () => {
    const header = formatContextHeader("LG", "ThinQ 8kg", "Troubleshooting");
    expect(header).toBe("LG ThinQ 8kg manual — Troubleshooting\n");

    const fallbackHeader = formatContextHeader("", "", "General");
    expect(fallbackHeader).toBe("Appliance manual — General\n");
  });

  it("splits text by headings and assigns section metadata", () => {
    const pages: PageText[] = [
      {
        pageNumber: 1,
        text: `SAFETY INSTRUCTIONS
Please read this manual carefully before operating your washing machine.
Always ensure the ground wire is connected.

INSTALLATION GUIDE
Place the appliance on a flat solid floor. Level the feet using a spirit level.`,
      },
      {
        pageNumber: 2,
        text: `TROUBLESHOOTING
Error Code E1: Water supply error. Check water inlet tap is turned on.
Error Code E2: Drain error. Clean the drain pump filter.
Error Code dE: Door error. Ensure door is completely latched.`,
      },
    ];

    const chunks = chunkManualText(pages, {
      brand: "LG",
      model: "FHM1408",
      targetTokens: 100,
    });

    expect(chunks.length).toBeGreaterThanOrEqual(2);

    // Verify sections
    const sections = chunks.map((c) => c.section);
    expect(sections.some((s) => s.includes("SAFETY") || s.includes("INSTALLATION") || s.includes("TROUBLESHOOTING"))).toBe(true);

    // Verify page numbers are preserved
    expect(chunks.some((c) => c.page === 1)).toBe(true);
    expect(chunks.some((c) => c.page === 2)).toBe(true);

    // Verify context header is prepended to textToEmbed
    const chunkWithHeader = chunks[0];
    expect(chunkWithHeader.textToEmbed).toContain("LG FHM1408 manual —");
  });

  it("preserves error code blocks without severing code and remedy", () => {
    const longIntro = "General operational notes. ".repeat(20);
    const pages: PageText[] = [
      {
        pageNumber: 3,
        text: `${longIntro}
ERROR CODES AND REMEDIES
E4: Water leakage detected. Unplug appliance and contact service centre immediately.
E5: Motor drive malfunction. Check power supply voltage.`,
      },
    ];

    const chunks = chunkManualText(pages, {
      brand: "Samsung",
      model: "EcoBubble",
      targetTokens: 30, // Force small chunk budget to test error preservation
    });

    // Verify that E4 line and its full explanation exist in a single chunk
    const e4Chunk = chunks.find((c) => c.text.includes("E4: Water leakage"));
    expect(e4Chunk).toBeDefined();
    expect(e4Chunk!.text).toContain("Unplug appliance and contact service centre immediately.");
  });
});
