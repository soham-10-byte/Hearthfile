import { Schema, model, Types } from "mongoose";
import { APPLIANCE_CATEGORIES, ApplianceCategory } from "@homevault/shared";

export interface IAppliance {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  name: string;
  brand?: string | null;
  model?: string | null;
  serialNumber?: string | null;
  category?: ApplianceCategory | null;
  purchase: {
    date?: Date | null;
    seller?: string | null;
    amount?: number | null;
    currency: string;
    invoiceNumber?: string | null;
  };
  warranty: {
    durationMonths?: number | null;
    startDate?: Date | null;
    endDate?: Date | null;
    endDateSource?: "printed" | "derived" | "manual" | null;
    terms?: string | null;
  };
  remindersMuted: boolean;
  createdAt: Date;
  updatedAt: Date;
}

const ApplianceSchema = new Schema<IAppliance>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    name: {
      type: String,
      required: true,
      trim: true,
      maxlength: 100,
    },
    brand: {
      type: String,
      trim: true,
      default: null,
      maxlength: 100,
    },
    model: {
      type: String,
      trim: true,
      default: null,
      maxlength: 100,
    },
    serialNumber: {
      type: String,
      trim: true,
      default: null,
      maxlength: 100,
    },
    category: {
      type: String,
      enum: [...APPLIANCE_CATEGORIES, null],
      default: null,
    },
    purchase: {
      date: { type: Date, default: null },
      seller: { type: String, default: null, trim: true },
      amount: { type: Number, default: null },
      currency: { type: String, default: "INR" },
      invoiceNumber: { type: String, default: null, trim: true },
    },
    warranty: {
      durationMonths: { type: Number, default: null },
      startDate: { type: Date, default: null },
      endDate: { type: Date, default: null },
      endDateSource: {
        type: String,
        enum: ["printed", "derived", "manual", null],
        default: null,
      },
      terms: { type: String, default: null, trim: true, maxlength: 500 },
    },
    remindersMuted: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Indexes defined per ARCHITECTURE.md:
// {userId:1, "warranty.endDate":1}, {userId:1, brand:1, model:1}, text index on name/brand/model
ApplianceSchema.index({ userId: 1, "warranty.endDate": 1 });
ApplianceSchema.index({ userId: 1, brand: 1, model: 1 });
ApplianceSchema.index({ name: "text", brand: "text", model: "text" });

export const ApplianceModel = model<IAppliance>("Appliance", ApplianceSchema);
