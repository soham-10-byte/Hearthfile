import { defineConfig, devices } from "@playwright/test";

const reuseServer = !process.env.CI && process.env.E2E_REUSE_SERVER === "1";
const e2eClientPort = Number(process.env.E2E_CLIENT_PORT) || (reuseServer ? 5173 : 5174);
const e2eServerPort = Number(process.env.E2E_SERVER_PORT) || (reuseServer ? 4000 : 4001);
const baseUrl = `http://localhost:${e2eClientPort}`;

export default defineConfig({
  testDir: "./e2e",
  timeout: 60000,
  expect: {
    timeout: 15000,
  },
  fullyParallel: false,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  workers: 1,
  reporter: "list",
  use: {
    baseURL: baseUrl,
    trace: "on-first-retry",
  },
  projects: [
    {
      name: "chromium",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
  webServer: {
    command: "npm run dev",
    url: `${baseUrl}/api/health`,
    reuseExistingServer: reuseServer,
    env: {
      ...Object.fromEntries(
        Object.entries(process.env).filter(
          (entry): entry is [string, string] => typeof entry[1] === "string"
        )
      ),
      NODE_ENV: "development",
      E2E_DISABLE_CLERK: "1",
      CLERK_PUBLISHABLE_KEY: "",
      CLERK_SECRET_KEY: "",
      VITE_CLERK_PUBLISHABLE_KEY: "",
      LLM_PROVIDER: "gemini",
      LLM_API_KEY: "",
      EMBEDDING_PROVIDER: "gemini",
      EMBEDDING_API_KEY: "",
      PORT: String(e2eServerPort),
      CLIENT_ORIGIN: baseUrl,
      VITE_PORT: String(e2eClientPort),
      VITE_API_TARGET: `http://localhost:${e2eServerPort}`,
    },
    stdout: "pipe",
    stderr: "pipe",
    timeout: 60000,
  },
});
