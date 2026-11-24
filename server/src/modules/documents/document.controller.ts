import { Request, Response, NextFunction } from "express";
import { DocumentKindSchema } from "@homevault/shared";
import {
  uploadDocument,
  getDocumentById,
  listDocuments,
  streamDocumentFile,
  deleteDocument,
} from "./document.service.js";
import { AppError } from "../../lib/errors.js";

export async function handleUploadDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    if (!req.file) {
      throw AppError.uploadRejected("No file provided for upload");
    }

    let kindHint: any = undefined;
    if (req.body.kindHint) {
      const parsedKind = DocumentKindSchema.safeParse(req.body.kindHint);
      if (parsedKind.success) {
        kindHint = parsedKind.data;
      }
    }

    const document = await uploadDocument(req.user!.userId, req.file, {
      applianceId: req.body.applianceId,
      kindHint,
    });

    res.status(202).json({ document });
  } catch (error) {
    next(error);
  }
}

export async function handleGetDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const document = await getDocumentById(req.user!.userId, req.params.id);
    res.status(200).json({ document });
  } catch (error) {
    next(error);
  }
}

export async function handleListDocuments(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const applianceId = req.query.applianceId as string | undefined;
    const documents = await listDocuments(req.user!.userId, applianceId);
    res.status(200).json({ documents });
  } catch (error) {
    next(error);
  }
}

export async function handleStreamDocumentFile(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const { stream, mimeType, originalName, sizeBytes } = await streamDocumentFile(
      req.user!.userId,
      req.params.id
    );

    res.setHeader("Content-Type", mimeType);
    res.setHeader("Content-Length", sizeBytes);
    // RFC 5987 / URL encoded filename support
    res.setHeader("Content-Disposition", `inline; filename="${encodeURIComponent(originalName)}"`);

    stream.pipe(res);
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteDocument(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await deleteDocument(req.user!.userId, req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}
