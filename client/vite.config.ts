import { defineConfig, loadEnv } from "vite";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig(({ mode }) => {
  const rootEnv = loadEnv(mode, path.resolve(__dirname, ".."), "");
  const clerkPublishableKey = process.env.E2E_DISABLE_CLERK === "1" ? "" : (rootEnv.VITE_CLERK_PUBLISHABLE_KEY || rootEnv.CLERK_PUBLISHABLE_KEY || "");
  const devPort = Number(process.env.VITE_PORT) || 5173;
  const apiTarget = process.env.VITE_API_TARGET || "http://localhost:4000";

  return {
    envDir: "..",
    define: {
      "import.meta.env.VITE_CLERK_PUBLISHABLE_KEY": JSON.stringify(clerkPublishableKey),
    },
    plugins: [react()],
    resolve: {
      alias: {
        "@": path.resolve(__dirname, "./src"),
      },
    },
    server: {
      port: devPort,
      proxy: {
        "/api": {
          target: apiTarget,
          changeOrigin: true,
        },
      },
    },
  };
});
