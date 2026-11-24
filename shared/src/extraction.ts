import { z } from "zod";

export const APPLIANCE_CATEGORIES = [
  "ac",
  "washing_machine",
  "refrigerator",
  "tv",
  "microwave",
  "water_purifier",
  "geyser",
  "laptop",
  "phone",
  "mixer_grinder",
  "fan",
  "chimney",
  "other"
] as const;

export type ApplianceCategory = (typeof APPLIANCE_CATEGORIES)[number];

export const ApplianceCategorySchema = z.enum(APPLIANCE_CATEGORIES);

export type WarrantyStatus = "unknown" | "active" | "expiring_soon" | "expired";

export const ExtractionSchema = z.object({
  product: z.object({
    name: z.string().nullable(),
    brand: z.string().nullable(),
    model: z.string().nullable(),
    serialNumber: z.string().nullable(),
    category: ApplianceCategorySchema.nullable(),
  }),
  purchase: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(), // YYYY-MM-DD
    seller: z.string().nullable(),
    amount: z.number().nonnegative().nullable(),
    currency: z.string().length(3).default("INR"),
    invoiceNumber: z.string().nullable(),
  }),
  warranty: z.object({
    durationMonths: z.number().int().min(1).max(240).nullable(),
    endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
    terms: z.string().max(500).nullable(),
  }),
  fieldConfidence: z.record(z.string(), z.number().min(0).max(1)),
  notes: z.string().max(300).nullable(),
});

export type ExtractionData = z.infer<typeof ExtractionSchema>;
