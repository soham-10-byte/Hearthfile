import { Request, Response, NextFunction } from "express";
import { randomUUID } from "node:crypto";
import { SendChatMessageSchema } from "@homevault/shared";
import { getApplianceById } from "../appliances/appliance.service.js";
import {
  getOrCreateConversation,
  listConversations,
  getConversationMessages,
  deleteConversation,
  saveUserMessage,
  saveAssistantMessage,
} from "./chat.service.js";
import { runAgentLoop } from "../../ai/agent/loop.js";
import { checkDailyTokenBudget } from "../../ai/gateway/budget.js";
import { logger } from "../../lib/logger.js";
import { ChatMessage } from "../../ai/gateway/types.js";

/**
 * SSE Streaming chat endpoint per Rule F4 and AI_SYSTEM_DESIGN Section 7.
 * Supports token streaming, inline citation events, similarity-based abstention, and disconnect cleanup.
 */
export async function handleStreamChat(req: Request, res: Response, next: NextFunction): Promise<void> {
  const userId = req.user!.userId;
  const requestId = randomUUID();

  try {
    const input = SendChatMessageSchema.parse(req.body);

    // 1. Validate tenant access to appliance if scoped (Rule C1 & C2) & daily AI budget (Rule E11)
    if (input.applianceId) {
      await getApplianceById(userId, input.applianceId);
    }
    await checkDailyTokenBudget(userId);

    // 2. Get or create conversation
    const conversation = await getOrCreateConversation(
      userId,
      input.applianceId,
      input.conversationId,
      input.message
    );
    const conversationId = conversation._id.toString();

    // 3. Load previous message history for multi-turn query rewriting
    const previousMessages = await getConversationMessages(userId, conversationId);
    const history: ChatMessage[] = previousMessages.map((m) => ({
      role: m.role,
      content: m.content,
    }));

    // 4. Save user message to database
    await saveUserMessage(userId, conversationId, input.message);

    // 5. Setup SSE response headers (Rule F4)
    res.setHeader("Content-Type", "text/event-stream");
    res.setHeader("Cache-Control", "no-cache");
    res.setHeader("Connection", "keep-alive");
    res.setHeader("X-Accel-Buffering", "no"); // Disable nginx proxy buffering
    res.flushHeaders();

    // Send conversation metadata event
    res.write(`event: conversation\ndata: ${JSON.stringify({ conversationId })}\n\n`);

    // 6. Setup AbortController for client disconnect cleanup (Rule F4)
    const abortController = new AbortController();
    req.on("close", () => {
      if (!res.writableEnded) {
        logger.info({ requestId, conversationId }, "Client disconnected from SSE chat stream; aborting");
        abortController.abort();
      }
    });

    // 7. Execute Agent stream (with multi-step tool calls, status events, and safe citations)
    const agentStream = runAgentLoop({
      userId,
      requestId,
      currentApplianceId: input.applianceId,
      userMessage: input.message,
      history,
      signal: abortController.signal,
    });

    let fullTextAccumulator = "";
    let finalCitations: any[] = [];
    let isAbstained = false;

    for await (const event of agentStream) {
      if (abortController.signal.aborted) {
        break;
      }

      if (event.type === "token" && event.token) {
        fullTextAccumulator += event.token;
        res.write(`event: token\ndata: ${JSON.stringify({ token: event.token })}\n\n`);
      } else if (event.type === "tool_status" && event.toolStatus) {
        res.write(`event: tool_status\ndata: ${JSON.stringify(event.toolStatus)}\n\n`);
      } else if (event.type === "citation" && event.citation) {
        res.write(`event: citation\ndata: ${JSON.stringify({ citation: event.citation })}\n\n`);
      } else if (event.type === "done") {
        finalCitations = event.citations || [];
        isAbstained = event.abstained || isAbstained;
        const textToSave = event.fullText || fullTextAccumulator;

        // Persist assistant message with citations and usage in DB
        const savedMsg = await saveAssistantMessage(
          userId,
          conversationId,
          textToSave,
          finalCitations,
          isAbstained,
          event.usage
        );

        res.write(
          `event: done\ndata: ${JSON.stringify({
            messageId: savedMsg._id.toString(),
            abstained: isAbstained,
            citations: finalCitations,
            usage: event.usage,
          })}\n\n`
        );
        res.end();
        return;
      }
    }

    if (!res.writableEnded) {
      res.end();
    }
  } catch (err: any) {
    logger.error({ err: err?.message, requestId }, "Chat stream handler error");
    if (res.headersSent) {
      res.write(`event: error\ndata: ${JSON.stringify({ error: err?.message || "Internal error" })}\n\n`);
      res.end();
    } else {
      next(err);
    }
  }
}

export async function handleListConversations(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const rawApplianceId = req.query.applianceId as string | undefined;
    const applianceId = rawApplianceId && rawApplianceId !== "general" ? rawApplianceId : undefined;

    if (applianceId) {
      // Verify tenant access
      await getApplianceById(req.user!.userId, applianceId);
    }

    const conversations = await listConversations(req.user!.userId, applianceId);
    res.status(200).json({ conversations });
  } catch (error) {
    next(error);
  }
}

export async function handleGetMessages(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const conversationId = req.params.id;
    const messages = await getConversationMessages(req.user!.userId, conversationId);
    res.status(200).json({ messages });
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteConversation(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const conversationId = req.params.id;
    await deleteConversation(req.user!.userId, conversationId);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
