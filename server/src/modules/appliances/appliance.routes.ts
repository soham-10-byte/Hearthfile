import { Router } from "express";
import {
  handleCreateAppliance,
  handleGetAppliance,
  handleUpdateAppliance,
  handleDeleteAppliance,
  handleListAppliances,
  handleSearchManual,
} from "./appliance.controller.js";
import { requireAuth } from "../../middleware/auth.js";
import { chatRateLimiter } from "../../middleware/rateLimit.js";

const router = Router();

router.use(requireAuth);

router.get("/", handleListAppliances);
router.post("/", handleCreateAppliance);
router.get("/:id", handleGetAppliance);
router.patch("/:id", handleUpdateAppliance);
router.delete("/:id", handleDeleteAppliance);
router.get("/:id/manual/search", chatRateLimiter, handleSearchManual);

export { router as applianceRouter };
