import { describe, it, expect, beforeAll, afterAll, beforeEach } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../../app.js";
import { UserModel } from "../auth/user.model.js";
import { ApplianceModel } from "./appliance.model.js";

const TEST_DB_URI = process.env.MONGODB_URI_APPLIANCES || "mongodb://localhost:27017/homevault_test_appliances";

describe("Appliance Routes (/api/appliances) - US-6 to US-9, Rules C1, C2, D2", () => {
  const app = createApp();

  let userACookie: any;
  let userBCookie: any;

  beforeAll(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
  });

  afterAll(async () => {
    await ApplianceModel.deleteMany({});
    await UserModel.deleteMany({});
    await mongoose.disconnect();
  });

  beforeEach(async () => {
    await ApplianceModel.deleteMany({});
    await UserModel.deleteMany({});

    // Register User A
    const resA = await request(app).post("/api/auth/register").send({
      email: "usera@example.com",
      password: "password123",
      name: "User A",
    });
    userACookie = resA.headers["set-cookie"];

    // Register User B
    const resB = await request(app).post("/api/auth/register").send({
      email: "userb@example.com",
      password: "password123",
      name: "User B",
    });
    userBCookie = resB.headers["set-cookie"];
  });

  it("POST /api/appliances fails with 401 when unauthenticated", async () => {
    const res = await request(app).post("/api/appliances").send({
      name: "LG Washing Machine",
    });
    expect(res.status).toBe(401);
    expect(res.body.error.code).toBe("UNAUTHENTICATED");
  });

  it("POST /api/appliances creates an appliance with computed warranty status", async () => {
    const res = await request(app)
      .post("/api/appliances")
      .set("Cookie", userACookie)
      .send({
        name: "LG 7kg Front Load",
        brand: "LG",
        model: "FHM1207ZDL",
        serialNumber: "SN123456",
        category: "washing_machine",
        purchase: {
          date: "2026-01-15",
          seller: "Croma Online",
          amount: 32990,
          currency: "INR",
          invoiceNumber: "INV-9988",
        },
        warranty: {
          durationMonths: 24,
          startDate: "2026-01-15",
          endDate: "2028-01-14",
          terms: "2 years comprehensive, 10 years on motor",
        },
      });

    expect(res.status).toBe(201);
    expect(res.body.appliance).toBeDefined();
    expect(res.body.appliance.name).toBe("LG 7kg Front Load");
    expect(res.body.appliance.warrantyStatus).toBe("active");
    expect(res.body.appliance.daysRemaining).toBeGreaterThan(30);
    expect(res.body.appliance.percentElapsed).toBeDefined();
  });

  it("GET /api/appliances lists user's appliances with stats and filters", async () => {
    // Create an active appliance
    await request(app).post("/api/appliances").set("Cookie", userACookie).send({
      name: "Daikin 1.5T AC",
      brand: "Daikin",
      category: "ac",
      warranty: { endDate: "2027-12-31" },
    });

    // Create an expired appliance
    await request(app).post("/api/appliances").set("Cookie", userACookie).send({
      name: "Old Sony Bravia TV",
      brand: "Sony",
      category: "tv",
      warranty: { endDate: "2024-01-01" },
    });

    const res = await request(app).get("/api/appliances").set("Cookie", userACookie);
    expect(res.status).toBe(200);
    expect(res.body.items.length).toBe(2);
    expect(res.body.stats.active).toBe(1);
    expect(res.body.stats.expired).toBe(1);

    // Filter by status=expired
    const expiredOnly = await request(app)
      .get("/api/appliances?status=expired")
      .set("Cookie", userACookie);
    expect(expiredOnly.status).toBe(200);
    expect(expiredOnly.body.items.length).toBe(1);
    expect(expiredOnly.body.items[0].name).toBe("Old Sony Bravia TV");
  });

  it("SECURITY: Cross-user access returns 404 (Rules C1 & C2)", async () => {
    // User A creates an appliance
    const createRes = await request(app)
      .post("/api/appliances")
      .set("Cookie", userACookie)
      .send({
        name: "Private Appliance User A",
        brand: "Secret",
      });
    const applianceId = createRes.body.appliance.id;

    // User B attempts GET /api/appliances/:id -> MUST return 404 (not 403)
    const getRes = await request(app)
      .get(`/api/appliances/${applianceId}`)
      .set("Cookie", userBCookie);
    expect(getRes.status).toBe(404);
    expect(getRes.body.error.code).toBe("NOT_FOUND");

    // User B attempts PATCH /api/appliances/:id -> MUST return 404
    const patchRes = await request(app)
      .patch(`/api/appliances/${applianceId}`)
      .set("Cookie", userBCookie)
      .send({ name: "Hacked" });
    expect(patchRes.status).toBe(404);

    // User B attempts DELETE /api/appliances/:id -> MUST return 404
    const deleteRes = await request(app)
      .delete(`/api/appliances/${applianceId}`)
      .set("Cookie", userBCookie);
    expect(deleteRes.status).toBe(404);
  });

  it("DELETE /api/appliances/:id successfully deletes appliance for owner", async () => {
    const createRes = await request(app)
      .post("/api/appliances")
      .set("Cookie", userACookie)
      .send({ name: "To Be Deleted" });
    const id = createRes.body.appliance.id;

    const delRes = await request(app)
      .delete(`/api/appliances/${id}`)
      .set("Cookie", userACookie);
    expect(delRes.status).toBe(204);

    const checkRes = await request(app)
      .get(`/api/appliances/${id}`)
      .set("Cookie", userACookie);
    expect(checkRes.status).toBe(404);
  });
});
