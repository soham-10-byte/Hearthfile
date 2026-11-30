import { Tool } from "./types.js";
import { ToolDefinition } from "../gateway/types.js";
import { searchManualTool } from "./searchManual.tool.js";
import { listAppliancesTool } from "./listAppliances.tool.js";
import { getApplianceDetailsTool } from "./getApplianceDetails.tool.js";
import { getWarrantyStatusTool } from "./getWarrantyStatus.tool.js";
import { getInvoiceReferenceTool } from "./getInvoiceReference.tool.js";
import { setReminderPreferenceTool } from "./setReminderPreference.tool.js";
import { createServiceDraftTool } from "./createServiceDraft.tool.js";

export class ToolRegistry {
  private tools = new Map<string, Tool>();

  constructor() {
    this.register(searchManualTool);
    this.register(listAppliancesTool);
    this.register(getApplianceDetailsTool);
    this.register(getWarrantyStatusTool);
    this.register(getInvoiceReferenceTool);
    this.register(setReminderPreferenceTool);
    this.register(createServiceDraftTool);
  }

  register(tool: Tool): void {
    this.tools.set(tool.name, tool);
  }

  get(name: string): Tool | undefined {
    return this.tools.get(name);
  }

  getAllDefinitions(): ToolDefinition[] {
    return Array.from(this.tools.values()).map((t) => ({
      name: t.name,
      description: t.description,
      argsSchema: t.argsSchema,
    }));
  }
}

export const defaultToolRegistry = new ToolRegistry();
