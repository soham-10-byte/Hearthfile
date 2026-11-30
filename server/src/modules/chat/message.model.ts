import { Schema, model, Types } from "mongoose";
import { Usage } from "../../ai/gateway/types.js";

export interface IMessage {
  _id: Types.ObjectId;
  conversationId: Types.ObjectId;
  userId: Types.ObjectId;
  role: "user" | "assistant" | "system";
  content: string;
  citations: Array<{
    index: number;
    chunkId: string;
    documentId: string;
    page: number;
    section: string;
    text: string;
  }>;
  abstained: boolean;
  usage?: Usage;
  createdAt: Date;
}

const MessageSchema = new Schema<IMessage>(
  {
    conversationId: { type: Schema.Types.ObjectId, ref: "Conversation", required: true, index: true },
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    role: { type: String, enum: ["user", "assistant", "system"], required: true },
    content: { type: String, required: true },
    citations: {
      type: [
        {
          index: { type: Number, required: true },
          chunkId: { type: String, required: true },
          documentId: { type: String, required: true },
          page: { type: Number, required: true },
          section: { type: String, required: true },
          text: { type: String, required: true },
        },
      ],
      default: [],
    },
    abstained: { type: Boolean, default: false },
    usage: { type: Schema.Types.Mixed, default: null },
  },
  {
    timestamps: { createdAt: true, updatedAt: false },
    collection: "messages",
  }
);

MessageSchema.index({ conversationId: 1, createdAt: 1 });

export const MessageModel = model<IMessage>("Message", MessageSchema);
