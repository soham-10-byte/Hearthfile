import { z } from "zod";
import { Tool, ToolContext } from "./types.js";
import { getApplianceById } from "../../modules/appliances/appliance.service.js";

const GetApplianceDetailsArgsSchema = z.object({
  applianceId: z.string().describe("ID of the appliance to get full details for"),
});

type GetApplianceDetailsArgs = z.infer<typeof GetApplianceDetailsArgsSchema>;

export const getApplianceDetailsTool: Tool<GetApplianceDetailsArgs> = {
  name: "get_appliance_details",
  description: "Gets detailed information about a specific appliance including brand, model, serial number, purchase date, seller, and warranty terms.",
  argsSchema: GetApplianceDetailsArgsSchema,
  async execute(args: GetApplianceDetailsArgs, ctx: ToolContext) {
    try {
      const appliance = await getApplianceById(ctx.userId, args.applianceId);
      return {
        id: appliance.id,
        name: appliance.name,
        brand: appliance.brand,
        model: appliance.model,
        serialNumber: appliance.serialNumber,
        category: appliance.category,
        purchase: {
          date: appliance.purchase.date,
          seller: appliance.purchase.seller,
          amount: appliance.purchase.amount,
          currency: appliance.purchase.currency,
          invoiceNumber: appliance.purchase.invoiceNumber,
        },
        warranty: {
          durationMonths: appliance.warranty.durationMonths,
          endDate: appliance.warranty.endDate,
          terms: appliance.warranty.terms,
        },
        warrantyStatus: appliance.warrantyStatus,
        daysRemaining: appliance.daysRemaining,
        remindersMuted: appliance.remindersMuted,
      };
    } catch {
      return { error: "Appliance not found" };
    }
  },
};
