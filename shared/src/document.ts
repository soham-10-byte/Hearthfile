import { z } from "zod";

export const DOCUMENT_KINDS = ["invoice", "warranty_card", "manual", "other"] as const;
export type DocumentKind = (typeof DOCUMENT_KINDS)[number];
export const DocumentKindSchema = z.enum(DOCUMENT_KINDS);

export const DOCUMENT_STATUSES = [
  "queued",
  "processing",
  "needs_review",
  "confirmed",
  "parsing",
  "chunking",
  "embedding",
  "indexed",
  "failed"
] as const;
export type DocumentStatus = (typeof DOCUMENT_STATUSES)[number];
export const DocumentStatusSchema = z.enum(DOCUMENT_STATUSES);
