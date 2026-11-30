import { Schema, model, Types, Document } from "mongoose";

export interface IDraft extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  applianceId: Types.ObjectId;
  recipientEmail?: string;
  subject: string;
  body: string;
  issueDescription: string;
  status: "draft" | "sent";
  sentAt?: Date;
  auditLog: Array<{
    action: string;
    timestamp: Date;
    details?: string;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const DraftSchema = new Schema<IDraft>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    applianceId: { type: Schema.Types.ObjectId, ref: "Appliance", required: true, index: true },
    recipientEmail: { type: String, default: "" },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    issueDescription: { type: String, required: true },
    status: { type: String, enum: ["draft", "sent"], default: "draft", required: true },
    sentAt: { type: Date, default: null },
    auditLog: [
      {
        action: { type: String, required: true },
        timestamp: { type: Date, default: Date.now },
        details: { type: String },
      },
    ],
  },
  {
    timestamps: true,
    collection: "drafts",
  }
);

DraftSchema.index({ userId: 1, applianceId: 1, updatedAt: -1 });

export const DraftModel = model<IDraft>("Draft", DraftSchema);
