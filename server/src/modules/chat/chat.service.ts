import { Types } from "mongoose";
import { ConversationModel, IConversation } from "./conversation.model.js";
import { MessageModel, IMessage } from "./message.model.js";
import { scoped } from "../../lib/scoped.js";
import { AppError } from "../../lib/errors.js";
import { CitationItem, ConversationDTO, MessageDTO } from "@homevault/shared";
import { Usage } from "../../ai/gateway/types.js";

function conversationToDTO(doc: IConversation): ConversationDTO {
  return {
    id: doc._id.toString(),
    applianceId: doc.applianceId ? doc.applianceId.toString() : null,
    title: doc.title,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

function messageToDTO(doc: IMessage): MessageDTO {
  return {
    id: doc._id.toString(),
    conversationId: doc.conversationId.toString(),
    role: doc.role,
    content: doc.content,
    citations: doc.citations as CitationItem[],
    abstained: doc.abstained,
    createdAt: doc.createdAt.toISOString(),
  };
}

export async function getOrCreateConversation(
  userId: string,
  applianceId?: string,
  conversationId?: string,
  initialTitle?: string
): Promise<IConversation> {
  if (conversationId) {
    const existing = await scoped(ConversationModel, userId).findById(conversationId);
    const existingAppId = existing.applianceId ? existing.applianceId.toString() : undefined;
    if (existingAppId !== applianceId) {
      throw AppError.notFound("Conversation not found for this appliance");
    }
    return existing;
  }

  // Create new conversation
  const title = initialTitle ? initialTitle.slice(0, 40) : "New Conversation";
  const conversation = await ConversationModel.create({
    userId: new Types.ObjectId(userId),
    applianceId: applianceId ? new Types.ObjectId(applianceId) : null,
    title,
  });

  return conversation;
}

export async function listConversations(userId: string, applianceId?: string): Promise<ConversationDTO[]> {
  const filter = applianceId
    ? { applianceId: new Types.ObjectId(applianceId) }
    : { applianceId: null };

  const docs = await scoped(ConversationModel, userId)
    .find(filter)
    .sort({ updatedAt: -1 })
    .lean();

  return docs.map((d) => conversationToDTO(d as unknown as IConversation));
}

export async function getConversationMessages(userId: string, conversationId: string): Promise<MessageDTO[]> {
  // Ensure conversation belongs to user
  await scoped(ConversationModel, userId).findById(conversationId);

  const messages = await MessageModel.find({
    userId: new Types.ObjectId(userId),
    conversationId: new Types.ObjectId(conversationId),
  })
    .sort({ createdAt: 1 })
    .lean();

  return messages.map((m) => messageToDTO(m as unknown as IMessage));
}

export async function deleteConversation(userId: string, conversationId: string): Promise<void> {
  await scoped(ConversationModel, userId).findByIdAndDelete(conversationId);
  await MessageModel.deleteMany({
    userId: new Types.ObjectId(userId),
    conversationId: new Types.ObjectId(conversationId),
  });
}

export async function saveUserMessage(
  userId: string,
  conversationId: string,
  content: string
): Promise<IMessage> {
  return await MessageModel.create({
    userId: new Types.ObjectId(userId),
    conversationId: new Types.ObjectId(conversationId),
    role: "user",
    content,
    citations: [],
    abstained: false,
  });
}

export async function saveAssistantMessage(
  userId: string,
  conversationId: string,
  content: string,
  citations: CitationItem[] = [],
  abstained: boolean = false,
  usage?: Usage
): Promise<IMessage> {
  const msg = await MessageModel.create({
    userId: new Types.ObjectId(userId),
    conversationId: new Types.ObjectId(conversationId),
    role: "assistant",
    content,
    citations,
    abstained,
    usage: usage || null,
  });

  // Touch conversation updatedAt
  await ConversationModel.findByIdAndUpdate(conversationId, { updatedAt: new Date() });

  return msg;
}

export async function deleteChatByAppliance(userId: string, applianceId: string): Promise<void> {
  const conversations = await ConversationModel.find({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
  });

  const conversationIds = conversations.map((c) => c._id);
  await MessageModel.deleteMany({ conversationId: { $in: conversationIds } });
  await ConversationModel.deleteMany({ _id: { $in: conversationIds } });
}
