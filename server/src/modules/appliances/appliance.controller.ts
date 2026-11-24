import { Request, Response, NextFunction } from "express";
import { CreateApplianceSchema, UpdateApplianceSchema, ApplianceQuerySchema, ManualSearchQuerySchema } from "@homevault/shared";
import {
  createAppliance,
  getApplianceById,
  updateAppliance,
  deleteAppliance,
  listAppliances,
} from "./appliance.service.js";
import { retrieve } from "../chunks/vector.service.js";

export async function handleCreateAppliance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = CreateApplianceSchema.parse(req.body);
    const appliance = await createAppliance(req.user!.userId, input);
    res.status(201).json({ appliance });
  } catch (error) {
    next(error);
  }
}

export async function handleGetAppliance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const appliance = await getApplianceById(req.user!.userId, req.params.id);
    res.status(200).json({ appliance });
  } catch (error) {
    next(error);
  }
}

export async function handleUpdateAppliance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const input = UpdateApplianceSchema.parse(req.body);
    const appliance = await updateAppliance(req.user!.userId, req.params.id, input);
    res.status(200).json({ appliance });
  } catch (error) {
    next(error);
  }
}

export async function handleDeleteAppliance(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    await deleteAppliance(req.user!.userId, req.params.id);
    res.status(204).send();
  } catch (error) {
    next(error);
  }
}

export async function handleListAppliances(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = ApplianceQuerySchema.parse(req.query);
    const result = await listAppliances(req.user!.userId, query);
    res.status(200).json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleSearchManual(req: Request, res: Response, next: NextFunction): Promise<void> {
  try {
    const query = ManualSearchQuerySchema.parse(req.query);
    const userId = req.user!.userId;
    const applianceId = req.params.id;

    // Verify tenant access to appliance first per Rule C1 & C2
    await getApplianceById(userId, applianceId);

    const results = await retrieve({
      userId,
      applianceId,
      query: query.q,
      topK: query.topK,
    });

    res.status(200).json({
      query: query.q,
      count: results.length,
      results,
    });
  } catch (error) {
    next(error);
  }
}
