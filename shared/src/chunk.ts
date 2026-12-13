import { z } from "zod";

export interface ChunkDTO {
  id: string;
  documentId: string;
  applianceId: string;
  text: string;
  page: number;
  section: string;
  score?: number;
}

export const ManualSearchQuerySchema = z.object({
  q: z.string().min(1, "Query cannot be empty").max(500, "Query cannot exceed 500 characters"),
  topK: z.coerce.number().min(1).max(20).optional().default(6),
});

export type ManualSearchQuery = z.infer<typeof ManualSearchQuerySchema>;
