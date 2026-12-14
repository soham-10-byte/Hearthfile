import { z } from "zod";
import { Tool, ToolContext } from "./types.js";
import { retrieve } from "../../modules/chunks/vector.service.js";
import { getApplianceById } from "../../modules/appliances/appliance.service.js";

const SearchManualArgsSchema = z.object({
  query: z.string().min(1, "query is required").describe("The search query to look up in the appliance manual (e.g., error codes, maintenance steps)"),
  applianceId: z.string().optional().describe("Appliance ID to search manual for. Defaults to current appliance in context."),
});

type SearchManualArgs = z.infer<typeof SearchManualArgsSchema>;

export const searchManualTool: Tool<SearchManualArgs> = {
  name: "search_manual",
  description: "Searches the user manual for an appliance to troubleshoot errors, find maintenance steps, or understand feature settings. Returns relevant manual excerpts with page numbers.",
  argsSchema: SearchManualArgsSchema,
  async execute(args: SearchManualArgs, ctx: ToolContext) {
    const targetApplianceId = args.applianceId || ctx.currentApplianceId;
    if (!targetApplianceId) {
      return { error: "No applianceId provided and no active appliance context found." };
    }

    // Verify ownership per Rule E7, C1, C2
    try {
      await getApplianceById(ctx.userId, targetApplianceId);
    } catch {
      return { error: "Appliance not found" };
    }

    const chunks = await retrieve({
      userId: ctx.userId,
      applianceId: targetApplianceId,
      query: args.query,
      topK: 4,
    });

    if (chunks.length === 0) {
      return {
        message: "No relevant manual excerpts found above similarity threshold.",
        results: [],
      };
    }

    return {
      message: `Found ${chunks.length} manual excerpt(s).`,
      results: chunks.map((c, idx) => ({
        sourceIndex: idx + 1,
        chunkId: c.id,
        documentId: c.documentId,
        page: c.page,
        section: c.section,
        text: c.text,
        score: c.score,
      })),
    };
  },
};
