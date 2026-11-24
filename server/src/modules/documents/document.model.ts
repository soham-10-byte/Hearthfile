import { Schema, model, Types } from "mongoose";
import {
  DOCUMENT_KINDS,
  DOCUMENT_STATUSES,
  DocumentKind,
  DocumentStatus,
  ExtractionData,
} from "@homevault/shared";

export interface IDocument {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  applianceId?: Types.ObjectId | null;
  kind: DocumentKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  storageKey: string;
  status: DocumentStatus;
  failure?: {
    step: string;
    message: string;
    at: Date;
  } | null;
  extraction?: {
    data: ExtractionData;
    confidence: Record<string, number>;
    promptVersion: string;
    model: string;
  } | null;
  manualStats?: {
    pages: number;
    chunks: number;
  } | null;
  createdAt: Date;
  updatedAt: Date;
}

const DocumentSchema = new Schema<IDocument>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
      index: true,
    },
    applianceId: {
      type: Schema.Types.ObjectId,
      ref: "Appliance",
      default: null,
      index: true,
    },
    kind: {
      type: String,
      enum: DOCUMENT_KINDS,
      required: true,
      default: "invoice",
    },
    originalName: {
      type: String,
      required: true,
      trim: true,
    },
    mimeType: {
      type: String,
      required: true,
    },
    sizeBytes: {
      type: Number,
      required: true,
    },
    storageKey: {
      type: String,
      required: true,
    },
    status: {
      type: String,
      enum: DOCUMENT_STATUSES,
      default: "queued",
      index: true,
    },
    failure: {
      type: Schema.Types.Mixed,
      default: null,
    },
    extraction: {
      data: { type: Schema.Types.Mixed },
      confidence: { type: Schema.Types.Mixed },
      promptVersion: { type: String },
      model: { type: String },
    },
    manualStats: {
      pages: { type: Number },
      chunks: { type: Number },
    },
  },
  {
    timestamps: true,
  }
);

DocumentSchema.index({ userId: 1, applianceId: 1 });
DocumentSchema.index({ userId: 1, status: 1 });

export const DocumentModel = model<IDocument>("Document", DocumentSchema);
