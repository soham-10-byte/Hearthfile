import { Types } from "mongoose";
import { DocumentModel } from "../documents/document.model.js";
import { deleteChunksByAppliance } from "../chunks/chunk.service.js";
import { deleteChatByAppliance } from "../chat/chat.service.js";
import { deleteDraftsByAppliance } from "../drafts/draft.service.js";
import { ReminderModel } from "../reminders/reminder.model.js";
import { getStorage } from "../../lib/storage/index.js";
import { logger } from "../../lib/logger.js";

/**
 * Cascade deletion service per Rule C10:
 * Deleting an appliance must cascade: documents, files in storage, chunks, reminders, drafts.
 */
export async function cascadeDeleteAppliance(userId: string, applianceId: string): Promise<void> {
  logger.info({ userId, applianceId }, "Starting cascade deletion for appliance");

  const storage = getStorage();

  // 1. Delete associated chunks, chat history, drafts, and reminders
  await deleteChunksByAppliance(userId, applianceId);
  await deleteChatByAppliance(userId, applianceId);
  await deleteDraftsByAppliance(userId, applianceId);
  await ReminderModel.deleteMany({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
  });

  // 2. Find and delete all documents attached to this appliance
  const docs = await DocumentModel.find({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
  });

  for (const doc of docs) {
    try {
      await storage.delete(doc.storageKey);
    } catch (err) {
      logger.error({ err, storageKey: doc.storageKey }, "Failed to delete storage file during cascade");
    }
  }

  await DocumentModel.deleteMany({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
  });

  logger.info({ userId, applianceId, deletedDocs: docs.length }, "Completed cascade deletion for appliance");
}
