import { z } from "zod";

export interface ToolContext {
  userId: string;
  requestId: string;
  currentApplianceId?: string;
}

export interface Tool<A = any, R = any> {
  name: string;
  description: string;
  argsSchema: z.ZodType<A>;
  execute(args: A, ctx: ToolContext): Promise<R>;
}

export function truncateToolResult(data: unknown, maxChars: number = 2000): string {
  const json = typeof data === "string" ? data : JSON.stringify(data);
  if (json.length <= maxChars) {
    return json;
  }
  return json.slice(0, maxChars) + "... [truncated]";
}
