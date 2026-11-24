import { describe, it, expect } from "vitest";
import request from "supertest";
import { createApp } from "./app.js";
import { AppError } from "./lib/errors.js";

describe("Express App Skeleton & Error Envelope", () => {
  const app = createApp();

  it("GET /api/health returns 200 with ok status and requestId", async () => {
    const res = await request(app).get("/api/health");
    expect(res.status).toBe(200);
    expect(res.body.status).toBe("ok");
    expect(res.headers["x-request-id"]).toBeDefined();
  });

  it("GET /api/non-existent returns 404 with standard error envelope", async () => {
    const res = await request(app).get("/api/non-existent-route");
    expect(res.status).toBe(404);
    expect(res.body).toHaveProperty("error");
    expect(res.body.error.code).toBe("NOT_FOUND");
    expect(res.body.error.requestId).toBeDefined();
    expect(res.body.error.message).toBe("API route not found");
  });

  it("handles custom AppError with proper status and error code", async () => {
    const testApp = createApp((router) => {
      router.get("/api/test-error", () => {
        throw AppError.validation("Invalid bill format", ["File corrupted"]);
      });
    });

    const res = await request(testApp).get("/api/test-error");
    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
    expect(res.body.error.message).toBe("Invalid bill format");
    expect(res.body.error.details).toEqual(["File corrupted"]);
    expect(res.body.error.requestId).toBeDefined();
  });
});
