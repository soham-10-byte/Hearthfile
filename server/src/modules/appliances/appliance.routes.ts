import { Router } from "express";
import {
  handleCreateAppliance,
  handleGetAppliance,
  handleUpdateAppliance,
  handleDeleteAppliance,
  handleListAppliances,
} from "./appliance.controller.js";
import { requireAuth } from "../../middleware/auth.js";

const router = Router();

router.use(requireAuth);

router.get("/", handleListAppliances);
router.post("/", handleCreateAppliance);
router.get("/:id", handleGetAppliance);
router.patch("/:id", handleUpdateAppliance);
router.delete("/:id", handleDeleteAppliance);

export { router as applianceRouter };
