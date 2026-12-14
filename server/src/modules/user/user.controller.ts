import { Request, Response, NextFunction } from "express";
import { z } from "zod";
import { Types } from "mongoose";
import { UserModel } from "../auth/user.model.js";
import { ApplianceModel } from "../appliances/appliance.model.js";
import { DocumentModel } from "../documents/document.model.js";
import { ReminderModel } from "../reminders/reminder.model.js";
import { DraftModel } from "../drafts/draft.model.js";
import { ConversationModel } from "../chat/conversation.model.js";
import { MessageModel } from "../chat/message.model.js";
import { ChunkModel } from "../chunks/chunk.model.js";
import { getStorage } from "../../lib/storage/index.js";
import { createClerkClient } from "@clerk/express";
import { isClerkConfigured } from "../../middleware/auth.js";
import { env } from "../../config/env.js";
import { clearAuthCookie } from "../auth/jwt.js";
import { AppError } from "../../lib/errors.js";
import { logger } from "../../lib/logger.js";

const UpdateSettingsSchema = z.object({
  name: z.string().min(1, "Name cannot be empty").max(100).optional(),
  timezone: z.string().min(1, "Timezone is required").max(100).optional(),
  remindersEnabled: z.boolean().optional(),
  reminderOffsets: z.array(z.number().positive()).optional(),
});

export async function handleGetSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const user = await UserModel.findById(req.user!.userId);
    if (!user) {
      throw AppError.notFound("User not found");
    }

    res.status(200).json({
      name: user.name,
      email: user.email,
      timezone: user.timezone || "Asia/Kolkata",
      settings: user.settings || { remindersEnabled: true, reminderOffsets: [30, 7, 1] },
      createdAt: user.createdAt.toISOString(),
    });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateSettings(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const input = UpdateSettingsSchema.parse(req.body);

    const user = await UserModel.findById(userId);
    if (!user) {
      throw AppError.notFound("User not found");
    }

    if (input.name) user.name = input.name;
    if (input.timezone) user.timezone = input.timezone;
    if (input.remindersEnabled !== undefined) {
      user.settings.remindersEnabled = input.remindersEnabled;
    }
    if (input.reminderOffsets) {
      user.settings.reminderOffsets = input.reminderOffsets;
    }

    await user.save();

    res.status(200).json({
      name: user.name,
      email: user.email,
      timezone: user.timezone,
      settings: user.settings,
    });
  } catch (error) {
    next(error);
  }
}

export async function handleExportData(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const uid = new Types.ObjectId(userId);

    const [user, appliances, documents, reminders, drafts, conversations, messages] = await Promise.all([
      UserModel.findById(uid).select("-passwordHash").lean(),
      ApplianceModel.find({ userId: uid }).lean(),
      DocumentModel.find({ userId: uid }).select("-storageKey").lean(),
      ReminderModel.find({ userId: uid }).lean(),
      DraftModel.find({ userId: uid }).lean(),
      ConversationModel.find({ userId: uid }).lean(),
      MessageModel.find({ conversationId: { $in: await ConversationModel.find({ userId: uid }).distinct("_id") } }).lean(),
    ]);

    const exportPayload = {
      exportedAt: new Date().toISOString(),
      user,
      appliances,
      documents,
      reminders,
      drafts,
      chatHistory: {
        conversations,
        messages,
      },
    };

    res.setHeader("Content-Disposition", `attachment; filename="hearthfile_export_${Date.now()}.json"`);
    res.setHeader("Content-Type", "application/json");
    res.status(200).send(JSON.stringify(exportPayload, null, 2));
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteAccount(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const userId = req.user!.userId;
    const uid = new Types.ObjectId(userId);

    logger.info({ userId }, "Executing full account deletion and data cascade");

    // 1. Delete all storage files for user's documents
    const storage = getStorage();
    const docs = await DocumentModel.find({ userId: uid });
    for (const doc of docs) {
      try {
        await storage.delete(doc.storageKey);
      } catch (err: any) {
        logger.warn({ err: err?.message, storageKey: doc.storageKey }, "Failed deleting storage file during account wipe");
      }
    }

    // 2. Cascade delete all documents, chunks, appliances, reminders, drafts, chat
    await DocumentModel.deleteMany({ userId: uid });
    await ChunkModel.deleteMany({ userId: uid });
    await ApplianceModel.deleteMany({ userId: uid });
    await ReminderModel.deleteMany({ userId: uid });
    await DraftModel.deleteMany({ userId: uid });

    const convoIds = await ConversationModel.find({ userId: uid }).distinct("_id");
    await MessageModel.deleteMany({ conversationId: { $in: convoIds } });
    await ConversationModel.deleteMany({ userId: uid });

    // 3. Delete user document (and linked Clerk user if applicable)
    const deletedUser = await UserModel.findByIdAndDelete(uid);
    if (deletedUser?.clerkId && isClerkConfigured() && env.NODE_ENV !== "test") {
      try {
        const clerk = createClerkClient({
          secretKey: env.CLERK_SECRET_KEY,
          publishableKey: env.CLERK_PUBLISHABLE_KEY,
        });
        await clerk.users.deleteUser(deletedUser.clerkId);
      } catch (clerkErr: any) {
        logger.warn({ err: clerkErr?.message, clerkId: deletedUser.clerkId }, "Failed deleting Clerk user record");
      }
    }

    // 4. Clear auth cookie with matching flags
    clearAuthCookie(res);

    res.status(200).json({ success: true, message: "Account and all associated data have been permanently deleted." });
  } catch (error) {
    next(error);
  }
}
