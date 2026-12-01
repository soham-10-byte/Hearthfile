import { Types } from "mongoose";
import { LlmLogModel } from "../../ai/gateway/llmLog.model.js";
import { MessageModel } from "../chat/message.model.js";
import { UserModel } from "../auth/user.model.js";
import { env } from "../../config/env.js";

function percentile(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const index = Math.ceil((p / 100) * sorted.length) - 1;
  return sorted[Math.max(0, Math.min(index, sorted.length - 1))];
}

export interface TaskBreakdownItem {
  task: string;
  calls: number;
  okCalls: number;
  validationFailedCalls: number;
  errorCalls: number;
  inputTokens: number;
  outputTokens: number;
  costUsd: number;
  p50LatencyMs: number;
  p95LatencyMs: number;
}

export interface LlmUsageStatsResponse {
  scope: "user" | "global";
  summary: {
    totalCalls: number;
    totalInputTokens: number;
    totalOutputTokens: number;
    totalCostUsd: number;
    p50LatencyMs: number;
    p95LatencyMs: number;
    validationFailureRate: number;
    abstainRate: number;
    assistantMessagesCount: number;
    alerts: string[];
  };
  budget: {
    dailyLimit: number;
    tokensUsedToday: number;
    percentUsed: number;
  };
  byTask: TaskBreakdownItem[];
  recentLogs: Array<{
    id: string;
    task: string;
    provider: string;
    model: string;
    promptVersion: string;
    inputTokens: number;
    outputTokens: number;
    costUsd: number;
    latencyMs: number;
    status: string;
    createdAt: string;
  }>;
}

export async function getLlmUsageStats(
  userId: string,
  requestedScope?: string
): Promise<LlmUsageStatsResponse> {
  // Only allow global dev view outside production; always tenant-scoped in production
  const scope: "user" | "global" =
    requestedScope === "global" && env.NODE_ENV !== "production" ? "global" : "user";

  const uid = new Types.ObjectId(userId);
  const logFilter = scope === "global" ? {} : { userId: uid };
  const msgFilter = scope === "global" ? { role: "assistant" } : { userId: uid, role: "assistant" };

  const [logs, assistantMessages, userDoc] = await Promise.all([
    LlmLogModel.find(logFilter).sort({ createdAt: -1 }).limit(1000).lean(),
    MessageModel.find(msgFilter).select("abstained").lean(),
    UserModel.findById(uid).select("llmBudget").lean(),
  ]);

  const latencies: number[] = [];
  let totalInputTokens = 0;
  let totalOutputTokens = 0;
  let totalCostUsd = 0;
  let validationFailedTotal = 0;

  const taskMap = new Map<
    string,
    {
      calls: number;
      okCalls: number;
      validationFailedCalls: number;
      errorCalls: number;
      inputTokens: number;
      outputTokens: number;
      costUsd: number;
      latencies: number[];
    }
  >();

  for (const log of logs) {
    latencies.push(log.latencyMs || 0);
    totalInputTokens += log.inputTokens || 0;
    totalOutputTokens += log.outputTokens || 0;
    totalCostUsd += log.costUsd || 0;

    if (log.status === "validation_failed") {
      validationFailedTotal++;
    }

    const entry = taskMap.get(log.task) || {
      calls: 0,
      okCalls: 0,
      validationFailedCalls: 0,
      errorCalls: 0,
      inputTokens: 0,
      outputTokens: 0,
      costUsd: 0,
      latencies: [],
    };

    entry.calls++;
    if (log.status === "ok") entry.okCalls++;
    else if (log.status === "validation_failed") entry.validationFailedCalls++;
    else entry.errorCalls++;

    entry.inputTokens += log.inputTokens || 0;
    entry.outputTokens += log.outputTokens || 0;
    entry.costUsd += log.costUsd || 0;
    entry.latencies.push(log.latencyMs || 0);
    taskMap.set(log.task, entry);
  }

  latencies.sort((a, b) => a - b);
  const p50LatencyMs = percentile(latencies, 50);
  const p95LatencyMs = percentile(latencies, 95);
  const totalCalls = logs.length;
  const validationFailureRate = totalCalls > 0 ? Number((validationFailedTotal / totalCalls).toFixed(4)) : 0;

  const assistantMessagesCount = assistantMessages.length;
  const abstainedCount = assistantMessages.filter((m) => m.abstained).length;
  const abstainRate =
    assistantMessagesCount > 0 ? Number((abstainedCount / assistantMessagesCount).toFixed(4)) : 0;

  const alerts: string[] = [];
  if (totalCalls >= 5 && validationFailureRate > 0.1) {
    alerts.push(`Validation failure rate is ${(validationFailureRate * 100).toFixed(1)}% (> 10% threshold).`);
  }
  if (assistantMessagesCount >= 5 && abstainRate > 0.5) {
    alerts.push(`RAG abstain rate is ${(abstainRate * 100).toFixed(1)}% (> 50%).`);
  }
  if (totalCalls >= 5 && p95LatencyMs > 5000) {
    alerts.push(`P95 LLM latency is ${p95LatencyMs}ms (> 5000ms target).`);
  }

  const todayKey = new Date().toISOString().slice(0, 10);
  const tokensUsedToday = userDoc?.llmBudget?.dayKey === todayKey ? userDoc.llmBudget.tokensUsed || 0 : 0;
  const dailyLimit = env.USER_DAILY_TOKEN_BUDGET;
  const percentUsed = dailyLimit > 0 ? Number(Math.min(100, (tokensUsedToday / dailyLimit) * 100).toFixed(2)) : 0;

  const byTask: TaskBreakdownItem[] = Array.from(taskMap.entries()).map(([task, data]) => {
    const sortedLat = [...data.latencies].sort((a, b) => a - b);
    return {
      task,
      calls: data.calls,
      okCalls: data.okCalls,
      validationFailedCalls: data.validationFailedCalls,
      errorCalls: data.errorCalls,
      inputTokens: data.inputTokens,
      outputTokens: data.outputTokens,
      costUsd: Number(data.costUsd.toFixed(6)),
      p50LatencyMs: percentile(sortedLat, 50),
      p95LatencyMs: percentile(sortedLat, 95),
    };
  });

  const recentLogs = logs.slice(0, 50).map((log) => ({
    id: log._id.toString(),
    task: log.task,
    provider: log.provider,
    model: log.model,
    promptVersion: log.promptVersion,
    inputTokens: log.inputTokens || 0,
    outputTokens: log.outputTokens || 0,
    costUsd: Number((log.costUsd || 0).toFixed(6)),
    latencyMs: log.latencyMs || 0,
    status: log.status,
    createdAt: new Date(log.createdAt).toISOString(),
  }));

  return {
    scope,
    summary: {
      totalCalls,
      totalInputTokens,
      totalOutputTokens,
      totalCostUsd: Number(totalCostUsd.toFixed(6)),
      p50LatencyMs,
      p95LatencyMs,
      validationFailureRate,
      abstainRate,
      assistantMessagesCount,
      alerts,
    },
    budget: {
      dailyLimit,
      tokensUsedToday,
      percentUsed,
    },
    byTask,
    recentLogs,
  };
}
