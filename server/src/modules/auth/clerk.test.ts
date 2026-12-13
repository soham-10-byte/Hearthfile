import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { UserModel } from "./user.model.js";
import { setClerkTestHooks } from "../../middleware/auth.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_clerk";
const app = createApp();

describe("Clerk Authentication & Tenant Provisioning", () => {
  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();
    setClerkTestHooks({ getUserId: null, fetchUser: null });
  });

  afterAll(async () => {
    setClerkTestHooks({ getUserId: null, fetchUser: null });
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("auto-provisions an internal MongoDB user on first authenticated Clerk request", async () => {
    setClerkTestHooks({
      getUserId: (req) => (req.headers["x-test-clerk-user"] as string) || null,
      fetchUser: async (clerkId) => ({
        email: `${clerkId}@clerk.test`,
        name: "Clerk Priya",
      }),
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("x-test-clerk-user", "user_clerk_123");

    expect(res.status).toBe(200);
    expect(res.body.user.email).toBe("user_clerk_123@clerk.test");
    expect(res.body.user.name).toBe("Clerk Priya");

    const dbUser = await UserModel.findOne({ clerkId: "user_clerk_123" });
    expect(dbUser).not.toBeNull();
    expect(dbUser!.email).toBe("user_clerk_123@clerk.test");
  });

  it("links an existing local account by email when authenticating via Clerk", async () => {
    await UserModel.create({
      email: "existing_user@example.com",
      name: "Existing User",
      passwordHash: "hashed-pw",
    });

    setClerkTestHooks({
      getUserId: () => "user_clerk_linked",
      fetchUser: async () => ({
        email: "existing_user@example.com",
        name: "Existing User",
      }),
    });

    const res = await request(app).get("/api/auth/me");
    expect(res.status).toBe(200);

    const linked = await UserModel.findOne({ email: "existing_user@example.com" });
    expect(linked?.clerkId).toBe("user_clerk_linked");

    // Ensure duplicate user wasn't created
    const count = await UserModel.countDocuments({ email: "existing_user@example.com" });
    expect(count).toBe(1);
  });

  it("maintains strict 404 cross-tenant isolation across distinct Clerk users (Rules C1 & C2)", async () => {
    setClerkTestHooks({
      getUserId: (req) => (req.headers["x-test-clerk-user"] as string) || null,
      fetchUser: async (clerkId) => ({
        email: `${clerkId}@clerk.test`,
        name: clerkId,
      }),
    });

    // User A creates an appliance
    const createRes = await request(app)
      .post("/api/appliances")
      .set("x-test-clerk-user", "user_clerk_A")
      .send({
        name: "Clerk A Appliance",
        brand: "LG",
        category: "tv",
        purchase: { currency: "INR" },
        warranty: {},
        remindersMuted: false,
      });

    expect(createRes.status).toBe(201);
    const appId = createRes.body.appliance.id;

    // User B tries to fetch User A's appliance -> must return 404
    const crossRes = await request(app)
      .get(`/api/appliances/${appId}`)
      .set("x-test-clerk-user", "user_clerk_B");

    expect(crossRes.status).toBe(404);
  });

  it("refuses to overwrite an account already bound to a different clerkId", async () => {
    await UserModel.create({
      email: "victim@example.com",
      name: "Original Owner",
      clerkId: "user_clerk_original",
    });

    setClerkTestHooks({
      getUserId: (req) => (req.headers["x-test-clerk-user"] as string) || null,
      fetchUser: async () => ({
        email: "victim@example.com",
        name: "Attacker",
      }),
    });

    const res = await request(app)
      .get("/api/auth/me")
      .set("x-test-clerk-user", "user_clerk_attacker");

    expect(res.status).toBe(409);

    const dbUser = await UserModel.findOne({ email: "victim@example.com" });
    expect(dbUser!.clerkId).toBe("user_clerk_original");
  });
});
