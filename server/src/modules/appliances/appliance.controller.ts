import { Request, Response, NextFunction } from "express";
import { CreateApplianceSchema, UpdateApplianceSchema, ApplianceQuerySchema } from "@homevault/shared";
import {
  createAppliance,
  getApplianceById,
  updateAppliance,
  deleteAppliance,
  listAppliances,
} from "./appliance.service.js";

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
