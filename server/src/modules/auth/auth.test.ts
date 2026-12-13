import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { UserModel } from "./user.model.js";

const TEST_DB_URI = process.env.MONGODB_URI_AUTH || "mongodb://localhost:27017/homevault_test_auth";

describe("Auth Routes (/api/auth) - US-1, Rule C3, C4", () => {
  const app = createApp();

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
  });

  afterAll(async () => {
    await UserModel.deleteMany({});
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await UserModel.deleteMany({});
  });

  it("POST /api/auth/register creates user, sets httpOnly cookie, and returns sanitized user", async () => {
    const res = await request(app)
      .post("/api/auth/register")
      .send({
        email: "priya@example.com",
        password: "securePassword123",
        name: "Priya Sharma",
      });

    expect(res.status).toBe(201);
    expect(res.body.user).toBeDefined();
    expect(res.body.user.email).toBe("priya@example.com");
    expect(res.body.user.name).toBe("Priya Sharma");
    expect(res.body.user.passwordHash).toBeUndefined();

    // Verify cookie set
    const cookies = res.headers["set-cookie"];
    expect(cookies).toBeDefined();
    expect(cookies[0]).toMatch(/hv_session=/);
    expect(cookies[0]).toMatch(/HttpOnly/);
  });

  it("POST /api/auth/register rejects duplicate email with 409", async () => {
    await request(app).post("/api/auth/register").send({
      email: "duplicate@example.com",
      password: "password123",
      name: "Original User",
    });

    const res = await request(app).post("/api/auth/register").send({
      email: "DUPLICATE@example.com",
      password: "password123",
      name: "Duplicate User",
    });

    expect(res.status).toBe(409);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("POST /api/auth/register validates minimum 8 character password", async () => {
    const res = await request(app).post("/api/auth/register").send({
      email: "short@example.com",
      password: "short",
      name: "Short Pwd",
    });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });

  it("POST /api/auth/login logs in valid user and returns session cookie", async () => {
    await request(app).post("/api/auth/register").send({
      email: "rahul@example.com",
      password: "rahulPassword123",
      name: "Rahul Verma",
    });

    const loginRes = await request(app).post("/api/auth/login").send({
      email: "rahul@example.com",
      password: "rahulPassword123",
    });

    expect(loginRes.status).toBe(200);
    expect(loginRes.body.user.email).toBe("rahul@example.com");
    expect(loginRes.headers["set-cookie"]).toBeDefined();
  });

  it("POST /api/auth/login rejects invalid credentials with 401", async () => {
    const res = await request(app).post("/api/auth/login").send({
      email: "nonexistent@example.com",
      password: "wrongpassword",
    });

    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("GET /api/auth/me returns 401 when unauthenticated", async () => {
    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("GET /api/auth/me returns current user when session cookie is provided", async () => {
    const regRes = await request(app).post("/api/auth/register").send({
      email: "me@example.com",
      password: "mepassword123",
      name: "Me User",
    });

    const cookie = regRes.headers["set-cookie"];

    const meRes = await request(app).get("/api/auth/me").set("Cookie", cookie);
    expect(meRes.status).toBe(200);
    expect(meRes.body.user.email).toBe("me@example.com");
  });

  it("POST /api/auth/logout clears the session cookie and revokes captured JWT via tokenVersion", async () => {
    const regRes = await request(app).post("/api/auth/register").send({
      email: "revoke@example.com",
      password: "Password123!",
      name: "Revoke User",
    });
    const capturedCookie = regRes.headers["set-cookie"][0];

    const res = await request(app).post("/api/auth/logout").set("Cookie", capturedCookie);
    expect(res.status).toBe(200);
    const cookies = res.headers["set-cookie"];
    expect(cookies[0]).toMatch(/hv_session=;/);

    // Replaying the captured session cookie after logout must fail with 401
    const replayRes = await request(app).get("/api/auth/me").set("Cookie", capturedCookie);
    expect(replayRes.status).toBe(401);
  });

  it("POST /api/auth/login rejects non-JSON Content-Type (Login CSRF defense)", async () => {
    const res = await request(app)
      .post("/api/auth/login")
      .type("form")
      .send({ email: "someone@example.com", password: "password123" });

    expect(res.status).toBe(400);
    expect(res.body.error.code).toBe("VALIDATION_ERROR");
  });
});
