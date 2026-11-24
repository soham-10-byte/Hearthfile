import { describe, it, expect, vi } from "vitest";
import { scoped } from "./scoped.js";
import { AppError } from "./errors.js";

describe("Scoped Model Helper (scoped.ts) - Rule C1 & C2", () => {
  const userIdA = "user_111111111111111111111111";
  const userIdB = "user_222222222222222222222222";

  it("throws AppError.unauthenticated if initialized without a userId", () => {
    const dummyModel = {} as any;
    expect(() => scoped(dummyModel, "")).toThrowError(/Authentication required/);
  });

  it("automatically attaches userId to find queries", () => {
    const mockFind = vi.fn().mockReturnValue("query_result");
    const dummyModel = { find: mockFind } as any;

    const scopedModel = scoped(dummyModel, userIdA);
    scopedModel.find({ category: "ac" });

    expect(mockFind).toHaveBeenCalledWith({
      category: "ac",
      userId: userIdA,
    });
  });

  it("proves cross-user isolation: querying another user's document returns 404 AppError", async () => {
    // Model returns document only if userId matches
    const mockFindOne = vi.fn().mockImplementation((filter) => {
      if (filter.userId === userIdA && filter._id === "doc_123") {
        return Promise.resolve({ _id: "doc_123", userId: userIdA, name: "User A Washing Machine" });
      }
      return Promise.resolve(null);
    });

    const dummyModel = { findOne: mockFindOne } as any;

    // User A accesses doc_123 -> succeeds
    const userAScoped = scoped(dummyModel, userIdA);
    const docA: any = await userAScoped.findById("doc_123");
    expect(docA).toBeDefined();
    expect(docA.name).toBe("User A Washing Machine");

    // User B attempts to access doc_123 -> returns 404 AppError per Rule C2
    const userBScoped = scoped(dummyModel, userIdB);
    await expect(userBScoped.findById("doc_123")).rejects.toThrow(AppError);
    await expect(userBScoped.findById("doc_123")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });

  it("findByIdAndDelete enforces userId scoping and returns 404 for foreign doc", async () => {
    const mockFindOneAndDelete = vi.fn().mockImplementation((filter) => {
      if (filter.userId === userIdA && filter._id === "doc_456") {
        return Promise.resolve({ _id: "doc_456" });
      }
      return Promise.resolve(null);
    });

    const dummyModel = { findOneAndDelete: mockFindOneAndDelete } as any;

    const userBScoped = scoped(dummyModel, userIdB);
    await expect(userBScoped.findByIdAndDelete("doc_456")).rejects.toMatchObject({
      code: "NOT_FOUND",
      status: 404,
    });
  });
});
