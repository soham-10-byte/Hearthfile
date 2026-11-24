import { Schema, model, Types } from "mongoose";
import { LlmTask } from "./types.js";

export interface ILlmLog {
  _id: Types.ObjectId;
  userId?: Types.ObjectId | null;
  requestId: string;
  task: LlmTask;
  provider: string;
  model: string;
  promptVersion: string;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  latencyMs: number;
  status: "ok" | "error" | "validation_failed" | "retried";
  error?: string | null;
  createdAt: Date;
}

const LlmLogSchema = new Schema<ILlmLog>(
  {
    userId: {
      type: Schema.Types.ObjectId,
      ref: "User",
      default: null,
      index: true,
    },
    requestId: {
      type: String,
      required: true,
      index: true,
    },
    task: {
      type: String,
      required: true,
      index: true,
    },
    provider: {
      type: String,
      required: true,
    },
    model: {
      type: String,
      required: true,
    },
    promptVersion: {
      type: String,
      required: true,
    },
    inputTokens: {
      type: Number,
      default: 0,
    },
    outputTokens: {
      type: Number,
      default: 0,
    },
    costUsd: {
      type: Number,
      default: 0,
    },
    latencyMs: {
      type: Number,
      default: 0,
    },
    status: {
      type: String,
      enum: ["ok", "error", "validation_failed", "retried"],
      required: true,
    },
    error: {
      type: String,
      default: null,
    },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
  }
);

export const LlmLogModel = model<ILlmLog>("LlmLog", LlmLogSchema);
