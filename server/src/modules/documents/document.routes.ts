import { Router } from "express";
import multer from "multer";
import {
  handleUploadDocument,
  handleGetDocument,
  handleListDocuments,
  handleStreamDocumentFile,
  handleDeleteDocument,
  handleConfirmDocument,
  handleRetryDocument,
} from "./document.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { uploadRateLimiter } from "../../middleware/rateLimit.js";
import { env } from "../../config/env.js";

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: env.MAX_UPLOAD_MB * 1024 * 1024,
  },
});

const router = Router();

router.use(requireAuth);

router.post("/", uploadRateLimiter, upload.single("file"), handleUploadDocument);
router.get("/", handleListDocuments);
router.get("/:id", handleGetDocument);
router.post("/:id/confirm", handleConfirmDocument);
router.post("/:id/retry", uploadRateLimiter, handleRetryDocument);
router.get("/:id/file", handleStreamDocumentFile);
router.delete("/:id", handleDeleteDocument);

export { router as documentRouter };
