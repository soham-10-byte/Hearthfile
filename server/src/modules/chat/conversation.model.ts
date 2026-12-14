import { Schema, model, Types } from "mongoose";

export interface IConversation {
  _id: Types.ObjectId;
  userId: Types.ObjectId;
  applianceId?: Types.ObjectId | null;
  title: string;
  createdAt: Date;
  updatedAt: Date;
}

const ConversationSchema = new Schema<IConversation>(
  {
    userId: { type: Schema.Types.ObjectId, ref: "User", required: true, index: true },
    applianceId: { type: Schema.Types.ObjectId, ref: "Appliance", required: false, default: null, index: true },
    title: { type: String, required: true, default: "New Conversation" },
  },
  {
    timestamps: true,
    collection: "conversations",
  }
);

ConversationSchema.index({ userId: 1, applianceId: 1, updatedAt: -1 });

export const ConversationModel = model<IConversation>("Conversation", ConversationSchema);
