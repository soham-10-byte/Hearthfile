import fs from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

export interface LoadedPrompt {
  text: string;
  version: string;
}

export async function loadPrompt(
  name: string,
  variables: Record<string, string | number> = {}
): Promise<LoadedPrompt> {
  // e.g. name = "extract.v1"
  const fileName = name.endsWith(".md") ? name : `${name}.md`;
  const filePath = path.join(__dirname, fileName);

  let raw = await fs.readFile(filePath, "utf-8");

  // Extract version from name (e.g. "extract.v1" -> "v1")
  const match = name.match(/v\d+/);
  const version = match ? match[0] : "v1";

  // Replace {{variable}} template placeholders (function replacer prevents $& / $1 expansion)
  for (const [key, value] of Object.entries(variables)) {
    const regex = new RegExp(`{{${key}}}`, "g");
    raw = raw.replace(regex, () => String(value));
  }

  return {
    text: raw.trim(),
    version,
  };
}
