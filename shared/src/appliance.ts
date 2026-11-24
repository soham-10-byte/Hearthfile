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

export const WARRANTY_STATUSES = ["unknown", "active", "expiring_soon", "expired"] as const;
export type WarrantyStatus = (typeof WARRANTY_STATUSES)[number];
export const WarrantyStatusSchema = z.enum(WARRANTY_STATUSES);

export const CreateApplianceSchema = z.object({
  name: z.string().min(1, "Name is required").max(100).trim(),
  brand: z.string().max(100).trim().nullable().optional(),
  model: z.string().max(100).trim().nullable().optional(),
  serialNumber: z.string().max(100).trim().nullable().optional(),
  category: ApplianceCategorySchema.nullable().optional(),
  purchase: z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)").nullable().optional(),
      seller: z.string().max(100).trim().nullable().optional(),
      amount: z.number().nonnegative("Amount must be positive").nullable().optional(),
      currency: z.string().length(3).default("INR"),
      invoiceNumber: z.string().max(100).trim().nullable().optional(),
    })
    .optional()
    .default({ currency: "INR" }),
  warranty: z
    .object({
      durationMonths: z.number().int().min(1).max(240).nullable().optional(),
      startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)").nullable().optional(),
      endDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Invalid date format (YYYY-MM-DD)").nullable().optional(),
      endDateSource: z.enum(["printed", "derived", "manual"]).nullable().optional(),
      terms: z.string().max(500).trim().nullable().optional(),
    })
    .optional()
    .default({}),
  remindersMuted: z.boolean().optional().default(false),
});

export type CreateApplianceInput = z.infer<typeof CreateApplianceSchema>;

export const UpdateApplianceSchema = CreateApplianceSchema.partial();
export type UpdateApplianceInput = z.infer<typeof UpdateApplianceSchema>;

export const ApplianceQuerySchema = z.object({
  status: WarrantyStatusSchema.optional(),
  category: ApplianceCategorySchema.optional(),
  q: z.string().max(100).optional(),
  sort: z.enum(["soonest_expiry", "latest_expiry", "newest", "name"]).optional().default("soonest_expiry"),
  limit: z.coerce.number().int().min(1).max(50).optional().default(20),
  cursor: z.string().optional(),
});

export type ApplianceQuery = z.infer<typeof ApplianceQuerySchema>;

export interface ApplianceDTO {
  id: string;
  userId: string;
  name: string;
  brand: string | null;
  model: string | null;
  serialNumber: string | null;
  category: ApplianceCategory | null;
  purchase: {
    date: string | null;
    seller: string | null;
    amount: number | null;
    currency: string;
    invoiceNumber: string | null;
  };
  warranty: {
    durationMonths: number | null;
    startDate: string | null;
    endDate: string | null;
    endDateSource: "printed" | "derived" | "manual" | null;
    terms: string | null;
  };
  warrantyStatus: WarrantyStatus;
  daysRemaining: number | null;
  percentElapsed: number | null;
  remindersMuted: boolean;
  documentCount?: number;
  createdAt: string;
  updatedAt: string;
}
