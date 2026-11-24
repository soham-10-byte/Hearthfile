import fs from "node:fs/promises";
import { createReadStream, existsSync } from "node:fs";
import path from "node:path";
import { Readable } from "node:stream";
import { pipeline } from "node:stream/promises";
import { createWriteStream } from "node:fs";
import { env } from "../../config/env.js";
import { logger } from "../logger.js";
import { AppError } from "../errors.js";

export interface StorageMeta {
  mimeType: string;
}

export interface StorageAdapter {
  put(key: string, data: Buffer | Readable, meta: StorageMeta): Promise<void>;
  get(key: string): Promise<Readable>;
  delete(key: string): Promise<void>;
  exists(key: string): Promise<boolean>;
}

export class LocalDiskStorage implements StorageAdapter {
  private baseDir: string;

  constructor(baseDir?: string) {
    this.baseDir = path.resolve(baseDir || env.STORAGE_LOCAL_DIR);
  }

  private resolvePath(key: string): string {
    // Sanitize path against directory traversal
    const safeKey = key.replace(/\.\./g, "");
    return path.join(this.baseDir, safeKey);
  }

  async put(key: string, data: Buffer | Readable, _meta: StorageMeta): Promise<void> {
    const fullPath = this.resolvePath(key);
    await fs.mkdir(path.dirname(fullPath), { recursive: true });

    if (Buffer.isBuffer(data)) {
      await fs.writeFile(fullPath, data);
    } else {
      const writeStream = createWriteStream(fullPath);
      await pipeline(data, writeStream);
    }
    logger.debug({ key, path: fullPath }, "Stored file to local disk");
  }

  async get(key: string): Promise<Readable> {
    const fullPath = this.resolvePath(key);
    if (!existsSync(fullPath)) {
      throw AppError.notFound("File not found in storage");
    }
    return createReadStream(fullPath);
  }

  async delete(key: string): Promise<void> {
    const fullPath = this.resolvePath(key);
    try {
      await fs.unlink(fullPath);
      logger.debug({ key }, "Deleted file from local disk");
    } catch (err: any) {
      if (err.code !== "ENOENT") {
        logger.error({ err, key }, "Error deleting file from storage");
        throw err;
      }
    }
  }

  async exists(key: string): Promise<boolean> {
    const fullPath = this.resolvePath(key);
    return existsSync(fullPath);
  }
}

export class S3Storage implements StorageAdapter {
  constructor() {
    logger.info("S3Storage initialized (stub for production)");
  }

  async put(_key: string, _data: Buffer | Readable, _meta: StorageMeta): Promise<void> {
    throw AppError.internal("S3Storage driver not configured in current environment");
  }

  async get(_key: string): Promise<Readable> {
    throw AppError.internal("S3Storage driver not configured in current environment");
  }

  async delete(_key: string): Promise<void> {
    throw AppError.internal("S3Storage driver not configured in current environment");
  }

  async exists(_key: string): Promise<boolean> {
    return false;
  }
}

let storageInstance: StorageAdapter | null = null;

export function getStorage(): StorageAdapter {
  if (!storageInstance) {
    if (env.STORAGE_DRIVER === "s3") {
      storageInstance = new S3Storage();
    } else {
      storageInstance = new LocalDiskStorage();
    }
  }
  return storageInstance;
}
