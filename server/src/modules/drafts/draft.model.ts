import { Schema, model, Types } from "mongoose";

export interface IDraft {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  applianceId: Types.ObjectId;
  subject: string;
  body: string;
  issueDescription: string;
  status: "draft" | "sent";
  sentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const DraftSchema = new Schema<IDraft>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    applianceId: { type: Schema.Types.ObjectId, ref: "Appliance", required: true, index: true },
    subject: { type: String, required: true },
    body: { type: String, required: true },
    issueDescription: { type: String, required: true },
    status: { type: String, enum: ["draft", "sent"], default: "draft", required: true },
    sentAt: { type: Date, default: null },
  },
  {
    timestamps: true,
    collection: "drafts",
  }
);

DraftSchema.index({ userId: 1, applianceId: 1, updatedAt: -1 });

export const DraftModel = model<IDraft>("Draft", DraftSchema);
