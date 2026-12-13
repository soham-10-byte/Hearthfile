import { FilterQuery, Types } from "mongoose";
import {
  CreateApplianceInput,
  UpdateApplianceInput,
  ApplianceQuery,
  ApplianceDTO,
} from "@homevault/shared";
import { ApplianceModel, IAppliance } from "./appliance.model.js";
import { scoped } from "../../lib/scoped.js";
import { calculateWarrantyStatus } from "./warranty.helper.js";
import { cascadeDeleteAppliance } from "./cascade.service.js";
import { AppError } from "../../lib/errors.js";

function toDTO(doc: IAppliance, userTimezone?: string): ApplianceDTO {
  const warrantyCalc = calculateWarrantyStatus(
    {
      endDate: doc.warranty?.endDate,
      startDate: doc.warranty?.startDate,
      purchaseDate: doc.purchase?.date,
    },
    { timeZone: userTimezone }
  );

  return {
    id: doc._id.toString(),
    userId: doc.userId.toString(),
    name: doc.name,
    brand: doc.brand ?? null,
    model: doc.model ?? null,
    serialNumber: doc.serialNumber ?? null,
    category: doc.category ?? null,
    purchase: {
      date: doc.purchase?.date ? doc.purchase.date.toISOString().slice(0, 10) : null,
      seller: doc.purchase?.seller ?? null,
      amount: doc.purchase?.amount ?? null,
      currency: doc.purchase?.currency ?? "INR",
      invoiceNumber: doc.purchase?.invoiceNumber ?? null,
    },
    warranty: {
      durationMonths: doc.warranty?.durationMonths ?? null,
      startDate: doc.warranty?.startDate ? doc.warranty.startDate.toISOString().slice(0, 10) : null,
      endDate: doc.warranty?.endDate ? doc.warranty.endDate.toISOString().slice(0, 10) : null,
      endDateSource: doc.warranty?.endDateSource ?? null,
      terms: doc.warranty?.terms ?? null,
    },
    warrantyStatus: warrantyCalc.status,
    daysRemaining: warrantyCalc.daysRemaining,
    percentElapsed: warrantyCalc.percentElapsed,
    remindersMuted: doc.remindersMuted ?? false,
    createdAt: doc.createdAt.toISOString(),
    updatedAt: doc.updatedAt.toISOString(),
  };
}

export async function createAppliance(
  userId: string,
  input: CreateApplianceInput,
  userTimezone?: string
): Promise<ApplianceDTO> {
  const purchaseDate = input.purchase?.date ? new Date(input.purchase.date) : null;
  const warrantyStartDate = input.warranty?.startDate ? new Date(input.warranty.startDate) : purchaseDate;
  const warrantyEndDate = input.warranty?.endDate ? new Date(input.warranty.endDate) : null;

  const doc = await ApplianceModel.create({
    userId: new Types.ObjectId(userId),
    name: input.name,
    brand: input.brand || null,
    model: input.model || null,
    serialNumber: input.serialNumber || null,
    category: input.category || null,
    purchase: {
      date: purchaseDate,
      seller: input.purchase?.seller || null,
      amount: input.purchase?.amount || null,
      currency: input.purchase?.currency || "INR",
      invoiceNumber: input.purchase?.invoiceNumber || null,
    },
    warranty: {
      durationMonths: input.warranty?.durationMonths || null,
      startDate: warrantyStartDate,
      endDate: warrantyEndDate,
      endDateSource: input.warranty?.endDateSource || (warrantyEndDate ? "manual" : null),
      terms: input.warranty?.terms || null,
    },
    remindersMuted: input.remindersMuted || false,
  });

  return toDTO(doc, userTimezone);
}

export async function getApplianceById(
  userId: string,
  id: string,
  userTimezone?: string
): Promise<ApplianceDTO> {
  const doc = await scoped(ApplianceModel, userId).findById(id);
  return toDTO(doc as IAppliance, userTimezone);
}

export async function updateAppliance(
  userId: string,
  id: string,
  input: UpdateApplianceInput,
  userTimezone?: string
): Promise<ApplianceDTO> {
  const updateData: Record<string, unknown> = {};

  if (input.name !== undefined) updateData.name = input.name;
  if (input.brand !== undefined) updateData.brand = input.brand;
  if (input.model !== undefined) updateData.model = input.model;
  if (input.serialNumber !== undefined) updateData.serialNumber = input.serialNumber;
  if (input.category !== undefined) updateData.category = input.category;
  if (input.remindersMuted !== undefined) updateData.remindersMuted = input.remindersMuted;

  if (input.purchase) {
    if (input.purchase.date !== undefined) {
      updateData["purchase.date"] = input.purchase.date ? new Date(input.purchase.date) : null;
    }
    if (input.purchase.seller !== undefined) updateData["purchase.seller"] = input.purchase.seller;
    if (input.purchase.amount !== undefined) updateData["purchase.amount"] = input.purchase.amount;
    if (input.purchase.currency !== undefined) updateData["purchase.currency"] = input.purchase.currency;
    if (input.purchase.invoiceNumber !== undefined) updateData["purchase.invoiceNumber"] = input.purchase.invoiceNumber;
  }

  if (input.warranty) {
    if (input.warranty.durationMonths !== undefined) {
      updateData["warranty.durationMonths"] = input.warranty.durationMonths;
    }
    if (input.warranty.startDate !== undefined) {
      updateData["warranty.startDate"] = input.warranty.startDate ? new Date(input.warranty.startDate) : null;
    }
    if (input.warranty.endDate !== undefined) {
      updateData["warranty.endDate"] = input.warranty.endDate ? new Date(input.warranty.endDate) : null;
    }
    if (input.warranty.endDateSource !== undefined) {
      updateData["warranty.endDateSource"] = input.warranty.endDateSource;
    }
    if (input.warranty.terms !== undefined) updateData["warranty.terms"] = input.warranty.terms;
  }

  const doc = await scoped(ApplianceModel, userId).findByIdAndUpdate(id, { $set: updateData });
  return toDTO(doc as IAppliance, userTimezone);
}

export async function deleteAppliance(userId: string, id: string): Promise<void> {
  await scoped(ApplianceModel, userId).findByIdAndDelete(id);
  await cascadeDeleteAppliance(userId, id);
}

export async function listAppliances(
  userId: string,
  query: ApplianceQuery,
  userTimezone?: string
): Promise<{
  items: ApplianceDTO[];
  nextCursor?: string;
  total: number;
  stats: {
    active: number;
    expiring_soon: number;
    expired: number;
    unknown: number;
  };
}> {
  const filter: FilterQuery<IAppliance> = {};

  if (query.category) {
    filter.category = query.category;
  }

  if (query.q) {
    const escaped = query.q.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    filter.$or = [
      { name: { $regex: escaped, $options: "i" } },
      { brand: { $regex: escaped, $options: "i" } },
      { model: { $regex: escaped, $options: "i" } },
      { serialNumber: { $regex: escaped, $options: "i" } },
    ];
  }

  if (query.cursor) {
    if (!Types.ObjectId.isValid(query.cursor)) {
      throw AppError.validation("Invalid appliance cursor");
    }
    filter._id = { $lt: new Types.ObjectId(query.cursor) };
  }

  const sortOptions: Record<string, 1 | -1> = {};
  switch (query.sort) {
    case "soonest_expiry":
      sortOptions["warranty.endDate"] = 1;
      break;
    case "latest_expiry":
      sortOptions["warranty.endDate"] = -1;
      break;
    case "name":
      sortOptions.name = 1;
      break;
    case "newest":
    default:
      sortOptions.createdAt = -1;
      break;
  }

  const limit = Math.min(query.limit || 20, 50);

  // Fetch all appliances for user to compute stats accurately
  const allDocs = await scoped(ApplianceModel, userId).find({}).lean();
  const stats = { active: 0, expiring_soon: 0, expired: 0, unknown: 0 };

  allDocs.forEach((doc) => {
    const calc = calculateWarrantyStatus(
      {
        endDate: doc.warranty?.endDate,
        startDate: doc.warranty?.startDate,
        purchaseDate: doc.purchase?.date,
      },
      { timeZone: userTimezone }
    );
    stats[calc.status]++;
  });

  // Query filtered items with pagination
  const rawDocs = await scoped(ApplianceModel, userId)
    .find(filter)
    .sort(sortOptions)
    .lean();

  const statusFilteredDocs = query.status
    ? rawDocs.filter((doc) => {
        const calc = calculateWarrantyStatus(
          {
            endDate: doc.warranty?.endDate,
            startDate: doc.warranty?.startDate,
            purchaseDate: doc.purchase?.date,
          },
          { timeZone: userTimezone }
        );
        return calc.status === query.status;
      })
    : rawDocs;

  const hasNext = statusFilteredDocs.length > limit;
  const itemsDocs = statusFilteredDocs.slice(0, limit);

  let items = itemsDocs.map((d) => toDTO(d as unknown as IAppliance, userTimezone));

  const nextCursor = hasNext && itemsDocs.length > 0 ? itemsDocs[itemsDocs.length - 1]._id.toString() : undefined;

  return {
    items,
    nextCursor,
    total: allDocs.length,
    stats,
  };
}
