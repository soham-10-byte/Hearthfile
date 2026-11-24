import { z } from "zod";
import { DOCUMENT_KINDS } from "@homevault/shared";
import { getLlmGateway } from "../gateway/index.js";
import { loadPrompt } from "../prompts/loader.js";

export const ClassificationSchema = z.object({
  kind: z.enum(DOCUMENT_KINDS),
  confidence: z.number().min(0).max(1),
  reason: z.string().max(200),
});

export type ClassificationResult = z.infer<typeof ClassificationSchema>;

export async function classifyDocument(params: {
  text?: string;
  image?: { mimeType: string; data: Buffer };
  userId: string;
  requestId: string;
}): Promise<ClassificationResult> {
  const gateway = getLlmGateway();
  const sampleText = (params.text || "").slice(0, 2000);

  const prompt = await loadPrompt("classify.v1", {
    documentText: sampleText || "[Image Document Attached]",
  });

  const { data } = await gateway.generateObject({
    task: "classify",
    model: "fast", // Cheapest adequate model per Rule J1
    system: prompt.text,
    messages: [{ role: "user", content: "Classify this document based on the text or image provided." }],
    schema: ClassificationSchema,
    images: params.image ? [params.image] : undefined,
    userId: params.userId,
    requestId: params.requestId,
    promptVersion: prompt.version,
  });

  return data;
}
