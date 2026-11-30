import { Router } from "express";
import {
  handleStreamChat,
  handleListConversations,
  handleGetMessages,
  handleDeleteConversation,
} from "./chat.controller.js";
import { requireAuth } from "../../middleware/auth.js";

const router = Router();

router.use(requireAuth);

router.post("/stream", handleStreamChat);
router.get("/conversations", handleListConversations);
router.get("/conversations/:id/messages", handleGetMessages);
router.delete("/conversations/:id", handleDeleteConversation);

export { router as chatRouter };
