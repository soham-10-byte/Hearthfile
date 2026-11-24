import { Schema, model, Types } from "mongoose";

export interface IChunk {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  applianceId: Types.ObjectId;
  documentId: Types.ObjectId;
  text: string;
  page: number;
  section: string;
  embedding: number[];
  embeddingModel: string;
  embeddingDim: number;
  tokenCount: number;
  createdAt: Date;
}

const ChunkSchema = new Schema<IChunk>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    applianceId: { type: Schema.Types.ObjectId, ref: "Appliance", required: true, index: true },
    documentId: { type: Schema.Types.ObjectId, ref: "Document", required: true, index: true },
    text: { type: String, required: true },
    page: { type: Number, required: true },
    section: { type: String, default: "General" },
    embedding: { type: [Number], required: true },
    embeddingModel: { type: String, required: true },
    embeddingDim: { type: Number, required: true },
    tokenCount: { type: Number, default: 0 },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "chunks",
  }
);

ChunkSchema.index({ userId: 1, applianceId: 1 });

export const ChunkModel = model<IChunk>("Chunk", ChunkSchema);
