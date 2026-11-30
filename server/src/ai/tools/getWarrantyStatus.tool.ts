import { z } from "zod";
import { Tool, ToolContext } from "./types.js";
import { getApplianceById } from "../../modules/appliances/appliance.service.js";

const GetWarrantyStatusArgsSchema = z.object({
  applianceId: z.string().describe("ID of the appliance to check warranty status for"),
});

type GetWarrantyStatusArgs = z.infer<typeof GetWarrantyStatusArgsSchema>;

export const getWarrantyStatusTool: Tool<GetWarrantyStatusArgs> = {
  name: "get_warranty_status",
  description: "Computes the real-time warranty status for an appliance: active, expiring_soon, expired, or unknown, along with exact days remaining.",
  argsSchema: GetWarrantyStatusArgsSchema,
  async execute(args: GetWarrantyStatusArgs, ctx: ToolContext) {
    try {
      const appliance = await getApplianceById(ctx.userId, args.applianceId);
      return {
        applianceId: appliance.id,
        name: appliance.name,
        warrantyStatus: appliance.warrantyStatus,
        daysRemaining: appliance.daysRemaining,
        percentElapsed: appliance.percentElapsed,
        warrantyEndDate: appliance.warranty.endDate,
      };
    } catch {
      return { error: "Appliance not found" };
    }
  },
};
