import { Types } from "mongoose";
import { DraftModel, IDraft } from "./draft.model.js";
import { scoped } from "../../lib/scoped.js";

export async function createDraft(params: {
  userId: string;
  applianceId: string;
  subject: string;
  body: string;
  issueDescription: string;
}): Promise<IDraft> {
  const { userId, applianceId, subject, body, issueDescription } = params;

  return await DraftModel.create({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
    subject,
    body,
    issueDescription,
    status: "draft",
  });
}

export async function listDrafts(userId: string, applianceId?: string): Promise<IDraft[]> {
  const filter: Record<string, unknown> = {};
  if (applianceId) {
    filter.applianceId = new Types.ObjectId(applianceId);
  }
  return await scoped(DraftModel, userId).find(filter).sort({ updatedAt: -1 }).lean() as unknown as IDraft[];
}

export async function deleteDraftsByAppliance(userId: string, applianceId: string): Promise<void> {
  await DraftModel.deleteMany({
    userId: new Types.ObjectId(userId),
    applianceId: new Types.ObjectId(applianceId),
  });
}
