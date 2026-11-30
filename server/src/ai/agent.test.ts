import { describe, it, expect, beforeEach, afterAll } from "vitest";
import request from "supertest";
import mongoose from "mongoose";
import { createApp } from "../app.js";
import { setLlmGateway } from "./gateway/index.js";
import { MockGateway } from "./gateway/providers/mock.js";
import { defaultToolRegistry } from "./tools/registry.js";
import { DraftModel } from "../modules/drafts/draft.model.js";
import { ApplianceModel } from "../modules/appliances/appliance.model.js";
import { ChunkModel } from "../modules/chunks/chunk.model.js";
import { runAgentLoop } from "./agent/loop.js";

const TEST_DB_URI = "mongodb://localhost:27017/homevault_test_agent";
const app = createApp();

describe("Phase 6: Agent Tools and Orchestration Loop (US-10, US-11, Rules C1, C2, E7, E8, E9, E11)", () => {
  let userCookie: string;
  let userId: string;
  let applianceId: string;
  let otherUserId: string;
  let mockGateway: MockGateway;

  beforeEach(async () => {
    if (mongoose.connection.readyState === 0) {
      await mongoose.connect(TEST_DB_URI);
    }
    await mongoose.connection.dropDatabase();

    mockGateway = new MockGateway();
    setLlmGateway(mockGateway);

    // 1. Register User 1
    const regRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "alice_agent@example.com",
        password: "Password123!",
        name: "Alice Agent",
      });
    userCookie = regRes.headers["set-cookie"][0];
    userId = regRes.body.user.id;

    // 2. Register User 2 (for tenant isolation tests)
    const otherRes = await request(app)
      .post("/api/auth/register")
      .send({
        email: "bob_tenant@example.com",
        password: "Password123!",
        name: "Bob Tenant",
      });
    otherUserId = otherRes.body.user.id;

    // 3. Create appliance for User 1
    const appRes = await request(app)
      .post("/api/appliances")
      .set("Cookie", userCookie)
      .send({
        name: "LG Smart Inverter Refrigerator",
        brand: "LG",
        model: "GL-T432APZY",
        serialNumber: "LG-REF-998811",
        category: "refrigerator",
        purchase: {
          date: "2024-01-15",
          seller: "Amazon India",
          invoiceNumber: "INV-2024-0012",
          amount: 45000,
          currency: "INR",
        },
        warranty: {
          durationMonths: 24,
          endDate: "2026-01-15",
        },
        remindersMuted: false,
      });
    applianceId = appRes.body.appliance.id;
  });

  afterAll(async () => {
    await mongoose.connection.dropDatabase();
    await mongoose.disconnect();
  });

  it("RULE E8 Verification: Tool registry includes all 7 core tools and strictly excludes any email sending tool", () => {
    const definitions = defaultToolRegistry.getAllDefinitions();
    const toolNames = definitions.map((d) => d.name);

    expect(toolNames).toContain("search_manual");
    expect(toolNames).toContain("list_appliances");
    expect(toolNames).toContain("get_appliance_details");
    expect(toolNames).toContain("get_warranty_status");
    expect(toolNames).toContain("get_invoice_reference");
    expect(toolNames).toContain("set_reminder_preference");
    expect(toolNames).toContain("create_service_draft");

    // Strictly ensure no email sending tools exist per Rule E8
    expect(toolNames).not.toContain("send_email");
    expect(toolNames).not.toContain("sendEmail");
    expect(toolNames).not.toContain("dispatch_email");
    expect(toolNames).not.toContain("execute_email");
  });

  it("RULE E7, C1, C2: Tool execution isolates tenant data when foreign applianceId is supplied", async () => {
    const ctx = {
      userId: otherUserId, // User 2 trying to access User 1's appliance
      requestId: "req-isolate-test",
      currentApplianceId: undefined,
    };

    // Test get_appliance_details
    const detailsTool = defaultToolRegistry.get("get_appliance_details")!;
    const detailsRes = await detailsTool.execute({ applianceId }, ctx);
    expect(detailsRes).toEqual({ error: "Appliance not found" });

    // Test get_warranty_status
    const warrantyTool = defaultToolRegistry.get("get_warranty_status")!;
    const warrantyRes = await warrantyTool.execute({ applianceId }, ctx);
    expect(warrantyRes).toEqual({ error: "Appliance not found" });

    // Test get_invoice_reference
    const invoiceTool = defaultToolRegistry.get("get_invoice_reference")!;
    const invoiceRes = await invoiceTool.execute({ applianceId }, ctx);
    expect(invoiceRes).toEqual({ error: "Appliance not found" });

    // Test set_reminder_preference
    const reminderTool = defaultToolRegistry.get("set_reminder_preference")!;
    const reminderRes = await reminderTool.execute({ applianceId, muted: true }, ctx);
    expect(reminderRes).toEqual({ error: "Appliance not found" });

    // Test create_service_draft
    const draftTool = defaultToolRegistry.get("create_service_draft")!;
    const draftRes = await draftTool.execute(
      { applianceId, issueDescription: "Cooling stopped working completely" },
      ctx
    );
    expect(draftRes).toEqual({ error: "Appliance not found" });

    // Test search_manual
    const searchTool = defaultToolRegistry.get("search_manual")!;
    const searchRes = await searchTool.execute({ applianceId, query: "cooling error" }, ctx);
    expect(searchRes).toEqual({ error: "Appliance not found" });
  });

  it("validates tool arguments and returns schema errors safely to agent", async () => {
    const draftTool = defaultToolRegistry.get("create_service_draft")!;
    const parsed = draftTool.argsSchema.safeParse({
      applianceId: "some-id",
      issueDescription: "bad", // Less than 5 characters min
    });

    expect(parsed.success).toBe(false);
  });

  it("executes get_warranty_status and set_reminder_preference for legitimate tenant", async () => {
    const ctx = {
      userId,
      requestId: "req-user1",
      currentApplianceId: applianceId,
    };

    // 1. Check warranty
    const warrantyTool = defaultToolRegistry.get("get_warranty_status")!;
    const wRes = await warrantyTool.execute({ applianceId }, ctx);
    expect(wRes.applianceId).toBe(applianceId);
    expect(wRes.warrantyStatus).toBeDefined();

    // 2. Mute reminders
    const reminderTool = defaultToolRegistry.get("set_reminder_preference")!;
    const rRes = await reminderTool.execute({ applianceId, muted: true }, ctx);
    expect(rRes.success).toBe(true);
    expect(rRes.remindersMuted).toBe(true);

    // Verify DB update
    const inDb = await ApplianceModel.findById(applianceId);
    expect(inDb?.remindersMuted).toBe(true);
  });

  it("executes create_service_draft creating a Draft document in DB (Rule E8)", async () => {
    const ctx = {
      userId,
      requestId: "req-user1-draft",
      currentApplianceId: applianceId,
    };

    const draftTool = defaultToolRegistry.get("create_service_draft")!;
    const res = await draftTool.execute(
      {
        applianceId,
        issueDescription: "The freezer compartment is not freezing and showing error code FF.",
      },
      ctx
    );

    expect(res.success).toBe(true);
    expect(res.status).toBe("draft_created");
    expect(res.draftId).toBeDefined();

    // Verify draft was saved in MongoDB with correct fields
    const savedDraft = await DraftModel.findById(res.draftId);
    expect(savedDraft).not.toBeNull();
    expect(savedDraft?.userId.toString()).toBe(userId);
    expect(savedDraft?.applianceId.toString()).toBe(applianceId);
    expect(savedDraft?.status).toBe("draft");
    expect(savedDraft?.subject).toContain("Service Request: LG GL-T432APZY");
    expect(savedDraft?.body).toContain("LG-REF-998811");
    expect(savedDraft?.body).toContain("INV-2024-0012");
  });

  it("RULE E11: Agent loop enforces AGENT_MAX_STEPS cap and returns fallback without crashing", async () => {
    // Configure mock gateway to continuously request tool calls exceeding the 5-step cap
    const infiniteToolCalls: Array<Array<{ name: string; args: Record<string, unknown> }>> = [
      [{ name: "list_appliances", args: {} }],
      [{ name: "list_appliances", args: {} }],
      [{ name: "list_appliances", args: {} }],
      [{ name: "list_appliances", args: {} }],
      [{ name: "list_appliances", args: {} }],
      [{ name: "list_appliances", args: {} }],
    ];

    mockGateway.setFixtures({
      toolCallsSequence: infiniteToolCalls,
    });

    const stream = runAgentLoop({
      userId,
      requestId: "step-cap-test",
      currentApplianceId: applianceId,
      userMessage: "What appliances do I have?",
    });

    let completedDoneEvent: any = null;
    let fullText = "";

    for await (const event of stream) {
      if (event.type === "token") {
        fullText += event.token;
      } else if (event.type === "done") {
        completedDoneEvent = event;
      }
    }

    expect(fullText).toContain("maximum number of steps");
    expect(completedDoneEvent).not.toBeNull();
    expect(completedDoneEvent.fullText).toContain("maximum number of steps");
  });

  it("handles unknown tool calls gracefully without crashing the loop", async () => {
    // Model attempts to call a non-existent tool, then follows up with answer
    mockGateway.setFixtures({
      toolCallsSequence: [
        [{ name: "unsupported_magic_tool", args: { foo: "bar" } }],
      ],
      generateTextResponse: "I noticed that tool does not exist, but I can help you directly.",
    });

    const stream = runAgentLoop({
      userId,
      requestId: "unknown-tool-test",
      currentApplianceId: applianceId,
      userMessage: "Do something magical",
    });

    const events: any[] = [];
    for await (const event of stream) {
      events.push(event);
    }

    // Should have emitted tool_status for unknown tool
    const statusEvents = events.filter((e) => e.type === "tool_status");
    expect(statusEvents.length).toBeGreaterThan(0);
    expect(statusEvents[0].toolStatus.state).toBe("executing");
    expect(statusEvents[1].toolStatus.state).toBe("error");

    const doneEvent = events.find((e) => e.type === "done");
    expect(doneEvent).toBeDefined();
    expect(doneEvent.fullText).toContain("I noticed that tool does not exist");
  });

  it("streams full agent chat via POST /api/chat/stream with tool_status and citation events", async () => {
    // 1. Seed manual chunks for search_manual
    const { vectors } = await mockGateway.embed({
      texts: ["Error FF indicates freezer fan motor defect. Check fan blades and harness."],
      kind: "document",
    });

    await ChunkModel.create({
      userId: new mongoose.Types.ObjectId(userId),
      applianceId: new mongoose.Types.ObjectId(applianceId),
      documentId: new mongoose.Types.ObjectId(),
      text: "Error FF indicates freezer fan motor defect. Check fan blades and harness.",
      page: 22,
      section: "Error Display",
      embedding: vectors[0],
      embeddingModel: "text-embedding-004",
      embeddingDim: 768,
      tokenCount: 15,
    });

    // 2. Model sequence: Step 1 calls search_manual, Step 2 responds with citations [1]
    mockGateway.setFixtures({
      toolCallsSequence: [
        [{ name: "search_manual", args: { query: "Error FF" } }],
      ],
      generateTextResponse: "Error code FF indicates a freezer fan motor malfunction [1]. Please inspect the fan blades.",
    });

    const res = await request(app)
      .post("/api/chat/stream")
      .set("Cookie", userCookie)
      .send({
        applianceId,
        message: "What is Error FF on my refrigerator?",
      });

    expect(res.status).toBe(200);
    expect(res.headers["content-type"]).toContain("text/event-stream");
    expect(res.text).toContain("event: tool_status");
    expect(res.text).toContain('"tool":"search_manual"');
    expect(res.text).toContain('"state":"executing"');
    expect(res.text).toContain('"state":"done"');
    expect(res.text).toContain("event: citation");
    expect(res.text).toContain('"page":22');
    expect(res.text).toContain("event: token");
    expect(res.text).toContain("event: done");
  });
});
