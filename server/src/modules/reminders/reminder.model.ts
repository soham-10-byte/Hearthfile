import { Schema, model, Document, Types } from "mongoose";

export interface IReminder extends Document {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  applianceId: Types.ObjectId;
  warrantyEndDate: Date;
  offsetDays: number;
  title: string;
  message: string;
  tip?: string;
  read: boolean;
  readAt?: Date;
  emailSent: boolean;
  emailSentAt?: Date;
  createdAt: Date;
  updatedAt: Date;
}

const ReminderSchema = new Schema<IReminder>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    applianceId: { type: Schema.Types.ObjectId, ref: "Appliance", required: true, index: true },
    warrantyEndDate: { type: Date, required: true },
    offsetDays: { type: Number, required: true },
    title: { type: String, required: true },
    message: { type: String, required: true },
    tip: { type: String },
    read: { type: Boolean, default: false, index: true },
    readAt: { type: Date },
    emailSent: { type: Boolean, default: false },
    emailSentAt: { type: Date },
  },
  {
    timestamps: true,
  }
);

// Rule FR-11 & AI_SYSTEM_DESIGN Section 9: Exactly one reminder per (warranty, offset) pair
ReminderSchema.index(
  { userId: 1, applianceId: 1, warrantyEndDate: 1, offsetDays: 1 },
  { unique: true }
);

ReminderSchema.index({ userId: 1, read: 1, createdAt: -1 });

export const ReminderModel = model<IReminder>("Reminder", ReminderSchema);
