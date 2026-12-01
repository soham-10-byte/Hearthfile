import { Router } from "express";
import {
  handleStreamChat,
  handleListConversations,
  handleGetMessages,
  handleDeleteConversation,
} from "./chat.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { chatRateLimiter } from "../../middleware/rateLimit.js";

const router = Router();

router.use(requireAuth);

router.post("/stream", chatRateLimiter, handleStreamChat);
router.get("/conversations", handleListConversations);
router.get("/conversations/:id/messages", handleGetMessages);
router.delete("/conversations/:id", handleDeleteConversation);

export { router as chatRouter };
