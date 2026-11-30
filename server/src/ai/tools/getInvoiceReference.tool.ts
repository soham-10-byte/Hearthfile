import { z } from "zod";
import { Tool, ToolContext } from "./types.js";
import { getApplianceById } from "../../modules/appliances/appliance.service.js";
import { listDocuments } from "../../modules/documents/document.service.js";

const GetInvoiceReferenceArgsSchema = z.object({
  applianceId: z.string().describe("ID of the appliance to get the purchase invoice reference for"),
});

type GetInvoiceReferenceArgs = z.infer<typeof GetInvoiceReferenceArgsSchema>;

export const getInvoiceReferenceTool: Tool<GetInvoiceReferenceArgs> = {
  name: "get_invoice_reference",
  description: "Gets the invoice number, date, purchase amount, and document ID for an appliance. Use when drafting service requests or checking purchase proofs.",
  argsSchema: GetInvoiceReferenceArgsSchema,
  async execute(args: GetInvoiceReferenceArgs, ctx: ToolContext) {
    try {
      const appliance = await getApplianceById(ctx.userId, args.applianceId);
      const docs = await listDocuments(ctx.userId, args.applianceId);
      const invoiceDoc = docs.find((d) => d.kind === "invoice");

      return {
        applianceId: appliance.id,
        invoiceNumber: appliance.purchase.invoiceNumber || "Not recorded",
        purchaseDate: appliance.purchase.date,
        seller: appliance.purchase.seller,
        amount: appliance.purchase.amount,
        currency: appliance.purchase.currency,
        documentId: invoiceDoc ? invoiceDoc.id : null,
        documentName: invoiceDoc ? invoiceDoc.originalName : null,
      };
    } catch {
      return { error: "Appliance not found" };
    }
  },
};
