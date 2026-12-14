import dotenv from "dotenv";
import path from "node:path";
import { z } from "zod";

// Load from both current directory and parent directory (for workspace test runs)
dotenv.config();
dotenv.config({ path: path.resolve(process.cwd(), "../.env") });

const EnvSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  PORT: z.coerce.number().default(4000),
  CLIENT_ORIGIN: z.string().url().default("http://localhost:5173"),
  MONGODB_URI: z.string().min(1, "MONGODB_URI is required").default("mongodb://localhost:27017/homevault"),
  JWT_SECRET: z.string().min(16, "JWT_SECRET must be at least 16 chars long").default(
    process.env.NODE_ENV === "test" ? "test-jwt-secret-key-at-least-16-chars" : (undefined as unknown as string)
  ),
  COOKIE_SECURE: z
    .string()
    .optional()
    .transform((val) => (val === undefined ? undefined : val === "true")),

  STORAGE_DRIVER: z.enum(["local", "s3"]).default("local"),
  STORAGE_LOCAL_DIR: z.string().default("./.data/uploads"),
  S3_BUCKET: z.string().optional().default(""),
  S3_REGION: z.string().optional().default(""),
  S3_ENDPOINT: z.string().optional().default(""),
  S3_ACCESS_KEY_ID: z.string().optional().default(""),
  S3_SECRET_ACCESS_KEY: z.string().optional().default(""),

  LLM_PROVIDER: z.enum(["gemini", "anthropic", "openai", "ollama"]).default("gemini"),
  LLM_API_KEY: z.string().optional().default(""),
  LLM_MODEL_CHAT: z.string().default("gemini-3.5-flash"),
  LLM_MODEL_FAST: z.string().default("gemini-3.5-flash-lite"),
  LLM_MODEL_EXTRACT: z.string().default("gemini-3.5-flash"),
  EMBEDDING_PROVIDER: z.enum(["gemini", "openai", "ollama"]).default("gemini"),
  EMBEDDING_API_KEY: z.string().optional().default(""),
  EMBEDDING_MODEL: z.string().default("gemini-embedding-001"),
  EMBEDDING_DIM: z.coerce.number().default(768),
  OLLAMA_BASE_URL: z.string().url().default("http://localhost:11434"),

  RAG_TOP_K: z.coerce.number().default(6),
  RAG_MIN_SCORE: z.coerce.number().default(0.62),
  AGENT_MAX_STEPS: z.coerce.number().default(5),
  USER_DAILY_TOKEN_BUDGET: z.coerce.number().default(200000),
  MAX_UPLOAD_MB: z.coerce.number().default(15),
  MAX_MANUAL_PAGES: z.coerce.number().default(300),

  SMTP_HOST: z.string().optional().default(""),
  SMTP_PORT: z.coerce.number().default(587),
  SMTP_USER: z.string().optional().default(""),
  SMTP_PASS: z.string().optional().default(""),
  MAIL_FROM: z.string().default("Hearthfile <no-reply@example.com>"),
  REMINDER_CRON: z.string().default("0 9 * * *"),
  APP_TIMEZONE: z.string().default("Asia/Kolkata"),
  INTERNAL_CRON_SECRET: z.string().optional().default(""),
  SERVE_STATIC: z
    .string()
    .transform((val) => val === "true")
    .default("false"),
  CLERK_PUBLISHABLE_KEY: z.string().optional().default(""),
  VITE_CLERK_PUBLISHABLE_KEY: z.string().optional().default(""),
  CLERK_SECRET_KEY: z.string().optional().default(""),
});

export type Env = Omit<z.infer<typeof EnvSchema>, "COOKIE_SECURE"> & {
  COOKIE_SECURE: boolean;
};

export function parseEnv(rawEnv: NodeJS.ProcessEnv = process.env): Env {
  const result = EnvSchema.safeParse(rawEnv);
  if (!result.success) {
    const formatted = result.error.format();
    const errorDetails = Object.entries(formatted)
      .map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(", ") : JSON.stringify(v)}`)
      .join("\n");
    console.error("❌ Invalid environment variables:\n", errorDetails);
    throw new Error(`Invalid environment configuration: ${result.error.message}`);
  }
  const data = result.data;
  if (!data.CLERK_PUBLISHABLE_KEY && data.VITE_CLERK_PUBLISHABLE_KEY) {
    data.CLERK_PUBLISHABLE_KEY = data.VITE_CLERK_PUBLISHABLE_KEY;
  }
  return {
    ...data,
    COOKIE_SECURE: data.COOKIE_SECURE ?? data.NODE_ENV === "production",
  };
}

export const env = parseEnv(process.env);
