import mongoose from "mongoose";
import { env } from "../config/env.js";
import { logger } from "../lib/logger.js";
import fs from "node:fs";
import path from "node:path";

/**
 * Creates MongoDB Atlas Vector Search Index on the 'chunks' collection.
 * Run via: npm run create:index --workspace=server
 */
async function main() {
  logger.info({ uri: env.MONGODB_URI }, "Connecting to MongoDB...");
  await mongoose.connect(env.MONGODB_URI);

  const db = mongoose.connection.db;
  if (!db) {
    throw new Error("Could not connect to database");
  }

  const indexDefinitionPath = path.resolve(process.cwd(), "src/modules/chunks/atlas_index.json");
  const definition = JSON.parse(fs.readFileSync(indexDefinitionPath, "utf-8"));

  logger.info({ definition }, "Creating Atlas Vector Search index 'chunks_vector' on collection 'chunks'...");

  try {
    const collection = db.collection("chunks");
    // @ts-ignore - createSearchIndex is an Atlas-specific driver method
    if (typeof collection.createSearchIndex === "function") {
      // @ts-ignore
      const result = await collection.createSearchIndex({
        name: "chunks_vector",
        type: "vectorSearch",
        definition,
      });
      logger.info({ result }, "Successfully created search index!");
    } else {
      logger.warn("createSearchIndex method not available on this MongoDB driver/instance. (Atlas required for native hardware index)");
    }
  } catch (err: any) {
    logger.warn({ err: err?.message }, "Failed to create search index (may already exist or not running on Atlas)");
  } finally {
    await mongoose.disconnect();
  }
}

main().catch((err) => {
  logger.error(err);
  process.exit(1);
});
