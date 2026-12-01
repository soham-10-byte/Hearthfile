import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Cpu,
  DollarSign,
  Clock,
  ShieldCheck,
  RefreshCw,
  FileWarning,
  Layers,
} from "lucide-react";
import { apiFetch } from "../../lib/api";

interface TaskBreakdownItem {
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

interface RecentLogItem {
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
}

interface LlmUsageStatsResponse {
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
  recentLogs: RecentLogItem[];
}

export function LlmUsagePage() {
  const [scope, setScope] = useState<"user" | "global">("user");

  const { data, isLoading, isError, refetch, isFetching } = useQuery<LlmUsageStatsResponse>({
    queryKey: ["llmUsage", scope],
    queryFn: () => apiFetch(`/api/admin/llm-usage?scope=${scope}`),
  });

  if (isLoading) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-8 space-y-4">
        <div className="h-8 w-64 bg-surface rounded animate-pulse" />
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-24 bg-surface rounded-xl border border-border animate-pulse" />
          ))}
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-12 text-center">
        <AlertTriangle className="w-10 h-10 text-danger mx-auto mb-2" />
        <h2 className="text-sm font-bold text-text">Failed to load LLM usage telemetry</h2>
        <button
          onClick={() => refetch()}
          className="mt-4 px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold"
        >
          Retry
        </button>
      </div>
    );
  }

  const { summary, budget, byTask, recentLogs } = data;
  const totalTokens = summary.totalInputTokens + summary.totalOutputTokens;

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
            <Activity className="w-6 h-6 text-primary" />
            <span>LLM Observability &amp; Cost Dashboard</span>
          </h1>
          <p className="text-xs text-muted mt-1">
            Monitor gateway calls, p50/p95 latency, token budgets, validation failures, and RAG abstention rates.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <div className="flex rounded-lg border border-border bg-surface p-0.5 text-xs">
            <button
              type="button"
              onClick={() => setScope("user")}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                scope === "user" ? "bg-primary text-white" : "text-muted hover:text-text"
              }`}
            >
              My Usage
            </button>
            <button
              type="button"
              onClick={() => setScope("global")}
              className={`px-3 py-1.5 rounded-md font-semibold transition-colors ${
                scope === "global" ? "bg-primary text-white" : "text-muted hover:text-text"
              }`}
            >
              Dev Global
            </button>
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-border bg-surface hover:bg-bg text-xs font-semibold text-text transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isFetching ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Alert Signals */}
      {summary.alerts.length > 0 && (
        <div className="bg-amber-500/10 border border-amber-500/30 rounded-xl p-4 space-y-1.5">
          <div className="flex items-center gap-2 text-amber-600 text-xs font-bold">
            <AlertTriangle className="w-4 h-4" />
            <span>Observability Alerts</span>
          </div>
          <ul className="list-disc list-inside text-xs text-text space-y-0.5">
            {summary.alerts.map((alert, idx) => (
              <li key={idx}>{alert}</li>
            ))}
          </ul>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface rounded-xl border border-border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Total Gateway Calls</span>
            <Layers className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-text">{summary.totalCalls}</div>
          <div className="text-[11px] text-muted mt-1">
            {totalTokens.toLocaleString()} tokens ({summary.totalInputTokens.toLocaleString()} in /{" "}
            {summary.totalOutputTokens.toLocaleString()} out)
          </div>
        </div>

        <div className="bg-surface rounded-xl border border-border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Estimated Spend</span>
            <DollarSign className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="text-2xl font-bold text-text">${summary.totalCostUsd.toFixed(4)}</div>
          <div className="text-[11px] text-muted mt-1">
            Daily Budget: {budget.tokensUsedToday.toLocaleString()} / {budget.dailyLimit.toLocaleString()} ({budget.percentUsed}%)
          </div>
        </div>

        <div className="bg-surface rounded-xl border border-border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Latency (p50 / p95)</span>
            <Clock className="w-4 h-4 text-primary" />
          </div>
          <div className="text-2xl font-bold text-text">
            {summary.p50LatencyMs}ms <span className="text-sm font-normal text-muted">/ {summary.p95LatencyMs}ms</span>
          </div>
          <div className="text-[11px] text-muted mt-1">Target: &lt; 3,000ms first token</div>
        </div>

        <div className="bg-surface rounded-xl border border-border p-4 shadow-sm">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Quality &amp; Guardrails</span>
            <ShieldCheck className="w-4 h-4 text-amber-500" />
          </div>
          <div className="text-2xl font-bold text-text">
            {(summary.validationFailureRate * 100).toFixed(1)}%
            <span className="text-xs font-normal text-muted ml-1">schema fail</span>
          </div>
          <div className="text-[11px] text-muted mt-1">
            Abstain Rate: {(summary.abstainRate * 100).toFixed(1)}% ({summary.assistantMessagesCount} answers)
          </div>
        </div>
      </div>

      {/* Breakdown by Task */}
      <div className="bg-surface rounded-xl border border-border overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-border bg-bg/50 flex items-center gap-2">
          <Cpu className="w-4 h-4 text-primary" />
          <h2 className="text-xs font-bold text-text uppercase tracking-wider">Calls by Pipeline Task</h2>
        </div>

        {byTask.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">
            No LLM gateway calls recorded yet.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-bg/30 text-muted font-semibold">
                  <th className="py-2.5 px-4">Task</th>
                  <th className="py-2.5 px-4 text-right">Calls</th>
                  <th className="py-2.5 px-4 text-right">OK</th>
                  <th className="py-2.5 px-4 text-right">Val. Fail</th>
                  <th className="py-2.5 px-4 text-right">Errors</th>
                  <th className="py-2.5 px-4 text-right">Tokens</th>
                  <th className="py-2.5 px-4 text-right">p50 / p95</th>
                  <th className="py-2.5 px-4 text-right">Cost</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {byTask.map((row) => (
                  <tr key={row.task} className="hover:bg-bg/40">
                    <td className="py-2.5 px-4 font-mono font-semibold text-text">{row.task}</td>
                    <td className="py-2.5 px-4 text-right">{row.calls}</td>
                    <td className="py-2.5 px-4 text-right text-emerald-600">{row.okCalls}</td>
                    <td className="py-2.5 px-4 text-right text-amber-600">{row.validationFailedCalls}</td>
                    <td className="py-2.5 px-4 text-right text-danger">{row.errorCalls}</td>
                    <td className="py-2.5 px-4 text-right">{(row.inputTokens + row.outputTokens).toLocaleString()}</td>
                    <td className="py-2.5 px-4 text-right font-mono">
                      {row.p50LatencyMs} / {row.p95LatencyMs}ms
                    </td>
                    <td className="py-2.5 px-4 text-right font-mono">${row.costUsd.toFixed(5)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Recent Logs */}
      <div className="bg-surface rounded-xl border border-border overflow-hidden shadow-sm">
        <div className="px-5 py-3.5 border-b border-border bg-bg/50 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <FileWarning className="w-4 h-4 text-primary" />
            <h2 className="text-xs font-bold text-text uppercase tracking-wider">Recent Gateway Logs (Metadata Only)</h2>
          </div>
          <span className="text-[11px] text-muted">Last {recentLogs.length} calls</span>
        </div>

        {recentLogs.length === 0 ? (
          <div className="p-8 text-center text-xs text-muted">No recent log entries.</div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="border-b border-border bg-bg/30 text-muted font-semibold">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Task</th>
                  <th className="py-2.5 px-4">Provider / Model</th>
                  <th className="py-2.5 px-4">Prompt</th>
                  <th className="py-2.5 px-4 text-right">Tokens</th>
                  <th className="py-2.5 px-4 text-right">Latency</th>
                  <th className="py-2.5 px-4">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-border/60">
                {recentLogs.map((log) => (
                  <tr key={log.id} className="hover:bg-bg/40">
                    <td className="py-2 px-4 text-[11px] text-muted whitespace-nowrap">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="py-2 px-4 font-mono text-text">{log.task}</td>
                    <td className="py-2 px-4 text-muted">
                      {log.provider} / <span className="font-mono text-text">{log.model}</span>
                    </td>
                    <td className="py-2 px-4 font-mono text-muted">{log.promptVersion}</td>
                    <td className="py-2 px-4 text-right font-mono">
                      {log.inputTokens}+{log.outputTokens}
                    </td>
                    <td className="py-2 px-4 text-right font-mono">{log.latencyMs}ms</td>
                    <td className="py-2 px-4">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                          log.status === "ok"
                            ? "bg-emerald-500/10 text-emerald-600"
                            : log.status === "validation_failed"
                            ? "bg-amber-500/10 text-amber-600"
                            : "bg-danger/10 text-danger"
                        }`}
                      >
                        {log.status}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
