import { describe, it, expect } from "vitest";
import { parseEnv } from "./env.js";

describe("Environment Configuration (env.ts)", () => {
  it("should successfully parse valid environment variables", () => {
    const raw = {
      NODE_ENV: "test",
      PORT: "4000",
      CLIENT_ORIGIN: "http://localhost:5173",
      MONGODB_URI: "mongodb://localhost:27017/homevault_test",
      JWT_SECRET: "minimum-16-characters-secret-key-1234",
    };
    const parsed = parseEnv(raw);
    expect(parsed.PORT).toBe(4000);
    expect(parsed.NODE_ENV).toBe("test");
    expect(parsed.JWT_SECRET).toBe("minimum-16-characters-secret-key-1234");
    expect(parsed.COOKIE_SECURE).toBe(false);
  });

  it("should throw an error when JWT_SECRET is too short (< 16 chars)", () => {
    const raw = {
      NODE_ENV: "production",
      PORT: "4000",
      CLIENT_ORIGIN: "http://localhost:5173",
      MONGODB_URI: "mongodb://localhost:27017/homevault_test",
      JWT_SECRET: "short",
    };
    expect(() => parseEnv(raw)).toThrowError(/Invalid environment configuration/);
  });

  it("should coerce boolean COOKIE_SECURE accurately", () => {
    const raw = {
      NODE_ENV: "production",
      PORT: "4000",
      CLIENT_ORIGIN: "https://example.com",
      MONGODB_URI: "mongodb://localhost:27017/homevault_prod",
      JWT_SECRET: "minimum-16-characters-secret-key-1234",
      COOKIE_SECURE: "true",
    };
    const parsed = parseEnv(raw);
    expect(parsed.COOKIE_SECURE).toBe(true);
  });

  it("should default COOKIE_SECURE to true in production unless explicitly false", () => {
    const prodDefault = parseEnv({
      NODE_ENV: "production",
      PORT: "4000",
      CLIENT_ORIGIN: "https://example.com",
      MONGODB_URI: "mongodb://localhost:27017/homevault_prod",
      JWT_SECRET: "minimum-16-characters-secret-key-1234",
    });
    expect(prodDefault.COOKIE_SECURE).toBe(true);

    const prodOverride = parseEnv({
      NODE_ENV: "production",
      PORT: "4000",
      CLIENT_ORIGIN: "http://localhost:4000",
      MONGODB_URI: "mongodb://localhost:27017/homevault_prod",
      JWT_SECRET: "minimum-16-characters-secret-key-1234",
      COOKIE_SECURE: "false",
    });
    expect(prodOverride.COOKIE_SECURE).toBe(false);
  });
});
