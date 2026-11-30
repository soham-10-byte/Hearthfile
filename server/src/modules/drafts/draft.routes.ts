import { Router } from "express";
import { requireAuth } from "../../middleware/auth.js";
import {
  handleListDrafts,
  handleGetDraft,
  handleUpdateDraft,
  handleDeleteDraft,
  handleSendDraft,
} from "./draft.controller.js";

export const draftRouter = Router();

draftRouter.use(requireAuth);

draftRouter.get("/", handleListDrafts);
draftRouter.get("/:id", handleGetDraft);
draftRouter.patch("/:id", handleUpdateDraft);
draftRouter.delete("/:id", handleDeleteDraft);
draftRouter.post("/:id/send", handleSendDraft);
