import { z } from "zod";
import { Tool, ToolContext } from "./types.js";
import { updateAppliance } from "../../modules/appliances/appliance.service.js";

const SetReminderPreferenceArgsSchema = z.object({
  applianceId: z.string().describe("ID of the appliance to update reminder preferences for"),
  muted: z.boolean().describe("Whether to mute (true) or unmute (false) warranty expiration reminders"),
});

type SetReminderPreferenceArgs = z.infer<typeof SetReminderPreferenceArgsSchema>;

export const setReminderPreferenceTool: Tool<SetReminderPreferenceArgs> = {
  name: "set_reminder_preference",
  description: "Mutes or unmutes warranty expiration reminder emails for a specific appliance.",
  argsSchema: SetReminderPreferenceArgsSchema,
  async execute(args: SetReminderPreferenceArgs, ctx: ToolContext) {
    if (ctx.currentApplianceId && args.applianceId !== ctx.currentApplianceId) {
      return { error: "Action is restricted to the active appliance in this chat session." };
    }
    try {
      const updated = await updateAppliance(ctx.userId, args.applianceId, {
        remindersMuted: args.muted,
      });

      return {
        success: true,
        applianceId: updated.id,
        name: updated.name,
        remindersMuted: updated.remindersMuted,
        message: `Reminders for ${updated.name} are now ${updated.remindersMuted ? "muted" : "active"}.`,
      };
    } catch {
      return { error: "Appliance not found" };
    }
  },
};
