import { z } from "zod";
import { Tool, ToolContext } from "./types.js";
import { getApplianceById } from "../../modules/appliances/appliance.service.js";
import { createDraft } from "../../modules/drafts/draft.service.js";

const CreateServiceDraftArgsSchema = z.object({
  applianceId: z.string().describe("ID of the appliance needing service"),
  issueDescription: z
    .string()
    .min(5, "issueDescription must be at least 5 characters")
    .max(2000, "issueDescription cannot exceed 2000 characters")
    .describe("Fact-based description of the malfunction, error code, or issue"),
});

type CreateServiceDraftArgs = z.infer<typeof CreateServiceDraftArgsSchema>;

export const createServiceDraftTool: Tool<CreateServiceDraftArgs> = {
  name: "create_service_draft",
  description: "Creates an email draft for a manufacturer service request with appliance serial, purchase, and issue details. Strictly creates a draft for user review; never sends email directly.",
  argsSchema: CreateServiceDraftArgsSchema,
  async execute(args: CreateServiceDraftArgs, ctx: ToolContext) {
    if (ctx.currentApplianceId && args.applianceId !== ctx.currentApplianceId) {
      return { error: "Action is restricted to the active appliance in this chat session." };
    }
    try {
      const appliance = await getApplianceById(ctx.userId, args.applianceId);

      const subject = `Service Request: ${appliance.brand || "Appliance"} ${appliance.model || ""} - ${args.issueDescription.slice(0, 40)}`;
      const body = `Dear Customer Support,

I am requesting service/support for my appliance:
- Product: ${appliance.name}
- Brand / Model: ${appliance.brand || "N/A"} ${appliance.model || "N/A"}
- Serial Number: ${appliance.serialNumber || "N/A"}
- Purchase Date: ${appliance.purchase.date || "N/A"}
- Invoice Number: ${appliance.purchase.invoiceNumber || "N/A"}
- Warranty Status: ${appliance.warrantyStatus} (${appliance.daysRemaining !== null ? `${appliance.daysRemaining} days remaining` : "Unknown"})

Issue Description:
${args.issueDescription}

Please advise on next steps or schedule a technician visit.

Thank you,
[Your Name]
[Your Phone Number]`;

      const draft = await createDraft({
        userId: ctx.userId,
        applianceId: appliance.id,
        subject,
        body,
        issueDescription: args.issueDescription,
      });

      return {
        success: true,
        draftId: draft._id.toString(),
        subject: draft.subject,
        status: "draft_created",
        message: "A service request draft has been created for your review. You can inspect, edit, and send it from the service drafts screen.",
      };
    } catch {
      return { error: "Appliance not found" };
    }
  },
};
