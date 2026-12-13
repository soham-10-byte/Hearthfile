import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileTypeFromBuffer } from "file-type";
import { Types } from "mongoose";
import { DocumentKind, ExtractionData } from "@homevault/shared";
import { DocumentModel, IDocument } from "./document.model.js";
import { ApplianceModel } from "../appliances/appliance.model.js";
import { scoped } from "../../lib/scoped.js";
import { getStorage } from "../../lib/storage/index.js";
import { AppError } from "../../lib/errors.js";
import { enqueueDocument } from "./document.queue.js";
import { env } from "../../config/env.js";

const ALLOWED_MIME_TYPES = new Set(["image/jpeg", "image/png", "application/pdf"]);
const ALLOWED_EXTENSIONS = new Set(["jpg", "jpeg", "png", "pdf"]);

export interface DocumentDTO {
  id: string;
  userId: string;
  applianceId: string | null;
  kind: DocumentKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  failure?: {
    step: string;
    message: string;
    at: string;
  } | null;
  extraction?: {
    data: ExtractionData;
    confidence: Record<string, number>;
    promptVersion: string;
    model: string;
  } | null;
  manualStats?: {
    pages: number;
    chunks: number;
  } | null;
  createdAt: string;
  updatedAt: string;
}

function toDTO(doc: IDocument): DocumentDTO {
  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    applianceId: doc.applianceId ? doc.applianceId.toString() : null,
    kind: doc.kind,
    originalName: doc.originalName,
    mimeType: doc.mimeType,
    sizeBytes: doc.sizeBytes,
    status: doc.status,
    failure:
      doc.failure && doc.failure.at
        ? {
            step: doc.failure.step,
            message: doc.failure.message,
            at: new Date(doc.failure.at).toISOString(),
          }
        : null,
    extraction: doc.extraction ?? null,
    manualStats: doc.manualStats ?? null,
    createdAt: (doc.createdAt ? new Date(doc.createdAt) : new Date()).toISOString(),
    updatedAt: (doc.updatedAt ? new Date(doc.updatedAt) : new Date()).toISOString(),
  };
}

export async function uploadDocument(
  userId: string,
  file: Express.Multer.File,
  options: {
    applianceId?: string;
    kindHint?: DocumentKind;
  } = {}
): Promise<DocumentDTO> {
  if (!file || !file.buffer) {
    throw AppError.uploadRejected("No file provided for upload");
  }

  // Size limit check
  const maxBytes = env.MAX_UPLOAD_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    throw AppError.uploadRejected(`File size exceeds maximum limit of ${env.MAX_UPLOAD_MB} MB`);
  }

  // Verify magic bytes using file-type (Rule C5: prevent rename spoofing like malicious.exe -> invoice.pdf)
  const detectedType = await fileTypeFromBuffer(file.buffer);
  if (!detectedType || !ALLOWED_MIME_TYPES.has(detectedType.mime) || !ALLOWED_EXTENSIONS.has(detectedType.ext)) {
    throw AppError.uploadRejected("File content does not match allowed types. Supported formats: JPG, PNG, PDF.");
  }

  // If applianceId is provided, verify tenant ownership per Rule C1/C2
  if (options.applianceId) {
    await scoped(ApplianceModel, userId).findById(options.applianceId);
  }

  const documentId = new Types.ObjectId();
  const fileExt = detectedType.ext === "jpeg" ? "jpg" : detectedType.ext;
  const storageKey = `users/${userId}/${documentId.toString()}/${randomUUID()}.${fileExt}`;

  // Store privately via adapter (never public URL per Rule C5)
  const storage = getStorage();
  await storage.put(storageKey, file.buffer, { mimeType: detectedType.mime });
  try {
    const doc = await DocumentModel.create({
      _id: documentId,
      userId: new Types.ObjectId(userId),
      applianceId: options.applianceId ? new Types.ObjectId(options.applianceId) : null,
      kind: options.kindHint || "invoice",
      originalName: path.basename(file.originalname || `upload.${fileExt}`),
      mimeType: detectedType.mime,
      sizeBytes: file.size,
      storageKey,
      status: "queued",
    });

    // Enqueue async processing
    await enqueueDocument(documentId.toString());

    return toDTO(doc);
  } catch (error) {
    try {
      await storage.delete(storageKey);
    } catch {
      // Preserve the original failure; cleanup is best effort.
    }
    throw error;
  }
}

export async function getDocumentById(userId: string, documentId: string): Promise<DocumentDTO> {
  const doc = await scoped(DocumentModel, userId).findById(documentId);
  return toDTO(doc as IDocument);
}

export async function listDocuments(userId: string, applianceId?: string): Promise<DocumentDTO[]> {
  const filter: Record<string, unknown> = {};
  if (applianceId) {
    filter.applianceId = new Types.ObjectId(applianceId);
  }
  const docs = await scoped(DocumentModel, userId).find(filter).sort({ createdAt: -1 }).lean();
  return docs.map((d) => toDTO(d as unknown as IDocument));
}

export async function streamDocumentFile(
  userId: string,
  documentId: string
): Promise<{
  stream: NodeJS.ReadableStream;
  mimeType: string;
  originalName: string;
  sizeBytes: number;
}> {
  const doc = await scoped(DocumentModel, userId).findById(documentId);
  const stream = await getStorage().get(doc.storageKey);

  return {
    stream,
    mimeType: doc.mimeType,
    originalName: doc.originalName,
    sizeBytes: doc.sizeBytes,
  };
}

import { deleteChunksByDocument } from "../chunks/chunk.service.js";

export async function deleteDocument(userId: string, documentId: string): Promise<void> {
  const doc = await scoped(DocumentModel, userId).findById(documentId);
  await getStorage().delete(doc.storageKey);
  await deleteChunksByDocument(documentId);
  await scoped(DocumentModel, userId).findByIdAndDelete(documentId);
}
