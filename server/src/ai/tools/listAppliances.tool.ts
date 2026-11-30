import { z } from "zod";
import { Tool, ToolContext } from "./types.js";
import { listAppliances } from "../../modules/appliances/appliance.service.js";

const ListAppliancesArgsSchema = z.object({
  status: z.enum(["active", "expiring_soon", "expired"]).optional().describe("Filter appliances by warranty status: 'active', 'expiring_soon', or 'expired'"),
});

type ListAppliancesArgs = z.infer<typeof ListAppliancesArgsSchema>;

export const listAppliancesTool: Tool<ListAppliancesArgs> = {
  name: "list_appliances",
  description: "Lists the user's appliances and their current warranty status. Use when the user asks what appliances they own, or which warranties are expiring soon or expired.",
  argsSchema: ListAppliancesArgsSchema,
  async execute(args: ListAppliancesArgs, ctx: ToolContext) {
    const result = await listAppliances(ctx.userId, {
      status: args.status,
      sort: "soonest_expiry",
      limit: 20,
    });

    return {
      total: result.total,
      appliances: result.items.map((app) => ({
        id: app.id,
        name: app.name,
        brand: app.brand,
        model: app.model,
        category: app.category,
        warrantyStatus: app.warrantyStatus,
        daysRemaining: app.daysRemaining,
        warrantyEndDate: app.warranty.endDate,
      })),
    };
  },
};
