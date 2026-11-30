import { z } from "zod";

export interface CitationItem {
  index: number;
  chunkId: string;
  documentId: string;
  page: number;
  section: string;
  text: string;
}

export interface ToolStatusEvent {
  tool: string;
  state: "executing" | "done" | "error";
  label: string;
}

export const SendChatMessageSchema = z.object({
  applianceId: z.string().min(1, "applianceId is required"),
  message: z.string().min(1, "Message cannot be empty").max(2000, "Message too long"),
  conversationId: z.string().optional(),
});

export type SendChatMessageInput = z.infer<typeof SendChatMessageSchema>;

export interface MessageDTO {
  id: string;
  conversationId: string;
  role: "user" | "assistant" | "system";
  content: string;
  citations?: CitationItem[];
  abstained?: boolean;
  createdAt: string;
}

export interface ConversationDTO {
  id: string;
  applianceId: string;
  title: string;
  createdAt: string;
  updatedAt: string;
}
