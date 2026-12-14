import { createApp } from "./app.js";
import { env } from "./config/env.js";
import { logger } from "./lib/logger.js";
import { connectDB, disconnectDB } from "./lib/db.js";
import { startReminderScheduler, stopReminderScheduler } from "./modules/reminders/scheduler.js";

const app = createApp();

async function startServer() {
  try {
    if (env.NODE_ENV !== "test") {
      await connectDB();
    }

    const server = app.listen(env.PORT, () => {
      logger.info({ port: env.PORT, env: env.NODE_ENV }, "Hearthfile API server listening");
      startReminderScheduler();
    });

    const shutdown = async (signal: string) => {
      logger.info({ signal }, "Received shutdown signal, closing server...");
      stopReminderScheduler();
      server.close(async () => {
        await disconnectDB();
        logger.info("Graceful shutdown completed");
        process.exit(0);
      });
    };

    process.on("SIGTERM", () => shutdown("SIGTERM"));
    process.on("SIGINT", () => shutdown("SIGINT"));
  } catch (error) {
    logger.fatal({ error }, "Fatal error during server startup");
    process.exit(1);
  }
}

if (process.env.NODE_ENV !== "test") {
  startServer();
}

export { app };
