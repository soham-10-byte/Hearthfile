import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import {
  listDrafts,
  getDraftById,
  updateDraft,
  deleteDraft,
  sendDraft,
} from "./draft.service.js";

const UpdateDraftSchema = z.object({
  recipientEmail: z.string().email("Invalid email format").optional().or(z.literal("")),
  subject: z.string().min(1, "Subject cannot be empty").max(200, "Subject too long").optional(),
  body: z.string().min(1, "Body cannot be empty").max(5000, "Body too long").optional(),
});

export async function handleListDrafts(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const applianceId = req.query.applianceId as string | undefined;
    const drafts = await listDrafts(userId, applianceId);
    res.status(200).json({ drafts });
  } catch (error) {
    next(error);
  }
}

export async function handleGetDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const draft = await getDraftById(userId, req.params.id);
    res.status(200).json({ draft });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const input = UpdateDraftSchema.parse(req.body);
    const updated = await updateDraft(userId, req.params.id, input);
    res.status(200).json({ draft: updated });
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    await deleteDraft(userId, req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function handleSendDraft(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const result = await sendDraft(userId, req.params.id);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}
