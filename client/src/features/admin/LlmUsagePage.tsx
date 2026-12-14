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
import { formatHearthDate } from "../../lib/format";
import { TableSkeleton } from "../../components/Skeleton";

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

function StatusPill({ status }: { status: string }) {
  const pillClass =
    status === "ok"
      ? "bg-covered-bg text-covered"
      : status === "validation_failed"
      ? "bg-expiring-bg text-expiring"
      : "bg-expired-bg text-expired";

  return (
    <span className={`px-2.5 py-0.5 rounded-pill text-xs font-semibold ${pillClass}`}>
      {status}
    </span>
  );
}

export function LlmUsagePage() {
  const [scope, setScope] = useState<"user" | "global">("user");

  const { data, isLoading, isError, refetch, isFetching } = useQuery<LlmUsageStatsResponse>({
    queryKey: ["llmUsage", scope],
    queryFn: () => apiFetch(`/api/admin/llm-usage?scope=${scope}`),
  });

  if (isLoading) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="h-8 w-64 bg-surface-sunken rounded-control animate-pulse" />
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="h-28 bg-surface rounded-card border border-border animate-pulse" />
          ))}
        </div>
        <TableSkeleton rows={5} columns={4} />
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="bg-surface border border-border rounded-card p-6 sm:p-8 text-center space-y-3">
          <AlertTriangle className="w-5 h-5 text-expired mx-auto" strokeWidth={1.75} aria-hidden="true" />
          <h1 className="text-base font-bold text-text">Couldn&apos;t load AI telemetry</h1>
          <p className="text-sm text-muted">
            Check your connection and try loading usage metrics again.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-[44px] px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
          >
            Try again
          </button>
        </div>
      </div>
    );
  }

  const { summary, budget, byTask, recentLogs } = data;
  const totalTokens = summary.totalInputTokens + summary.totalOutputTokens;

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
            <Activity className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>AI telemetry &amp; token usage</span>
          </h1>
          <p className="text-sm text-muted mt-1 max-w-[70ch]">
            Review gateway calls, p50 and p95 latency, daily token budget, validation failures, and abstention rates.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex rounded-control border border-border-strong bg-surface p-1 gap-1">
            <button
              type="button"
              onClick={() => setScope("user")}
              className={`min-h-[44px] px-3 py-2 rounded-control text-xs font-semibold transition-colors duration-150 ${
                scope === "user"
                  ? "bg-primary text-on-primary"
                  : "text-muted hover:text-text"
              }`}
            >
              My usage
            </button>
            <button
              type="button"
              onClick={() => setScope("global")}
              className={`min-h-[44px] px-3 py-2 rounded-control text-xs font-semibold transition-colors duration-150 ${
                scope === "global"
                  ? "bg-primary text-on-primary"
                  : "text-muted hover:text-text"
              }`}
            >
              Global
            </button>
          </div>

          <button
            type="button"
            onClick={() => refetch()}
            disabled={isFetching}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-xs font-semibold text-text transition-colors duration-150"
          >
            <RefreshCw
              className={`w-5 h-5 ${isFetching ? "animate-spin" : ""}`}
              strokeWidth={1.75}
              aria-hidden="true"
            />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* Alert Signals */}
      {summary.alerts.length > 0 && (
        <div
          role="note"
          className="bg-expiring-bg border border-border-strong rounded-card p-4 sm:p-6 space-y-2"
        >
          <div className="flex items-center gap-2 text-expiring text-sm font-bold">
            <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Telemetry alerts</span>
          </div>
          <ul className="list-disc list-inside text-sm text-text space-y-1">
            {summary.alerts.map((alert, idx) => (
              <li key={idx}>{alert}</li>
            ))}
          </ul>
        </div>
      )}

      {/* KPI Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-surface rounded-card border border-border p-4 sm:p-6">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Total gateway calls</span>
            <Layers className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">{summary.totalCalls}</div>
          <div className="text-xs text-muted mt-1 tabular-nums">
            {totalTokens.toLocaleString()} tokens ({summary.totalInputTokens.toLocaleString()} in /{" "}
            {summary.totalOutputTokens.toLocaleString()} out)
          </div>
        </div>

        <div className="bg-surface rounded-card border border-border p-4 sm:p-6">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Estimated spend</span>
            <DollarSign className="w-5 h-5 text-covered shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            ${summary.totalCostUsd.toFixed(4)}
          </div>
          <div className="text-xs text-muted mt-1 tabular-nums">
            Daily budget: {budget.tokensUsedToday.toLocaleString()} / {budget.dailyLimit.toLocaleString()} ({budget.percentUsed}%)
          </div>
        </div>

        <div className="bg-surface rounded-card border border-border p-4 sm:p-6">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Latency (p50 / p95)</span>
            <Clock className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {summary.p50LatencyMs} ms{" "}
            <span className="text-sm font-normal text-muted">/ {summary.p95LatencyMs} ms</span>
          </div>
          <div className="text-xs text-muted mt-1 tabular-nums">Target: under 3,000 ms first token</div>
        </div>

        <div className="bg-surface rounded-card border border-border p-4 sm:p-6">
          <div className="flex items-center justify-between text-xs text-muted mb-1">
            <span>Quality &amp; guardrails</span>
            <ShieldCheck className="w-5 h-5 text-expiring shrink-0" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {(summary.validationFailureRate * 100).toFixed(1)}%
            <span className="text-xs font-normal text-muted ml-1">schema fail</span>
          </div>
          <div className="text-xs text-muted mt-1 tabular-nums">
            Abstain rate: {(summary.abstainRate * 100).toFixed(1)}% ({summary.assistantMessagesCount} answers)
          </div>
        </div>
      </div>

      {/* Breakdown by Task */}
      <section className="bg-surface rounded-card border border-border overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 border-b border-border bg-surface-sunken flex items-center gap-2">
          <Cpu className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-xs font-bold text-text uppercase tracking-wider">Calls by task</h2>
        </div>

        {byTask.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted">
            No LLM gateway calls recorded yet.
          </div>
        ) : (
          <>
            {/* Mobile Stacked Cards (<640px) */}
            <div className="sm:hidden divide-y divide-border">
              {byTask.map((row) => (
                <div key={row.task} className="p-4 space-y-2.5 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-sm text-text">{row.task}</span>
                    <span className="font-mono font-semibold text-text tabular-nums">
                      ${row.costUsd.toFixed(5)}
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-muted tabular-nums">
                    <div>
                      Calls: <strong className="text-text">{row.calls}</strong>
                    </div>
                    <div>
                      Tokens:{" "}
                      <strong className="text-text">
                        {(row.inputTokens + row.outputTokens).toLocaleString()}
                      </strong>
                    </div>
                    <div>
                      OK: <strong className="text-covered">{row.okCalls}</strong> · Fail:{" "}
                      <strong className="text-expiring">{row.validationFailedCalls}</strong> · Err:{" "}
                      <strong className="text-expired">{row.errorCalls}</strong>
                    </div>
                    <div>
                      p50/p95:{" "}
                      <strong className="text-text">
                        {row.p50LatencyMs}/{row.p95LatencyMs} ms
                      </strong>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>=640px) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-bg text-muted font-semibold">
                    <th className="py-3 px-4">Task</th>
                    <th className="py-3 px-4 text-right">Calls</th>
                    <th className="py-3 px-4 text-right">OK</th>
                    <th className="py-3 px-4 text-right">Val. fail</th>
                    <th className="py-3 px-4 text-right">Errors</th>
                    <th className="py-3 px-4 text-right">Tokens</th>
                    <th className="py-3 px-4 text-right">p50 / p95</th>
                    <th className="py-3 px-4 text-right">Cost</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {byTask.map((row) => (
                    <tr key={row.task} className="hover:bg-bg">
                      <td className="py-3 px-4 font-mono font-semibold text-text">{row.task}</td>
                      <td className="py-3 px-4 text-right tabular-nums">{row.calls}</td>
                      <td className="py-3 px-4 text-right text-covered font-semibold tabular-nums">
                        {row.okCalls}
                      </td>
                      <td className="py-3 px-4 text-right text-expiring font-semibold tabular-nums">
                        {row.validationFailedCalls}
                      </td>
                      <td className="py-3 px-4 text-right text-expired font-semibold tabular-nums">
                        {row.errorCalls}
                      </td>
                      <td className="py-3 px-4 text-right tabular-nums">
                        {(row.inputTokens + row.outputTokens).toLocaleString()}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        {row.p50LatencyMs} / {row.p95LatencyMs} ms
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">
                        ${row.costUsd.toFixed(5)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {/* Recent Logs */}
      <section className="bg-surface rounded-card border border-border overflow-hidden">
        <div className="px-4 sm:px-6 py-3.5 border-b border-border bg-surface-sunken flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <FileWarning className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <h2 className="text-xs font-bold text-text uppercase tracking-wider">
              Recent gateway logs (metadata only)
            </h2>
          </div>
          <span className="text-xs text-muted tabular-nums">Last {recentLogs.length} calls</span>
        </div>

        {recentLogs.length === 0 ? (
          <div className="p-6 text-center text-sm text-muted">No recent log entries.</div>
        ) : (
          <>
            {/* Mobile Stacked Cards (<640px) */}
            <div className="sm:hidden divide-y divide-border">
              {recentLogs.map((log) => (
                <div key={log.id} className="p-4 space-y-2 text-xs">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-text">{log.task}</span>
                    <StatusPill status={log.status} />
                  </div>
                  <div className="text-muted break-words">
                    {log.provider} / <span className="font-mono text-text">{log.model}</span> ·{" "}
                    <span className="font-mono">{log.promptVersion}</span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 text-muted tabular-nums">
                    <span>{formatHearthDate(log.createdAt)}</span>
                    <span>
                      {log.inputTokens}+{log.outputTokens} tok · {log.latencyMs} ms
                    </span>
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table (>=640px) */}
            <div className="hidden sm:block overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border bg-bg text-muted font-semibold">
                    <th className="py-3 px-4">Date</th>
                    <th className="py-3 px-4">Task</th>
                    <th className="py-3 px-4">Provider / model</th>
                    <th className="py-3 px-4">Prompt</th>
                    <th className="py-3 px-4 text-right">Tokens</th>
                    <th className="py-3 px-4 text-right">Latency</th>
                    <th className="py-3 px-4">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {recentLogs.map((log) => (
                    <tr key={log.id} className="hover:bg-bg">
                      <td className="py-2.5 px-4 text-xs text-muted whitespace-nowrap tabular-nums">
                        {formatHearthDate(log.createdAt)}
                      </td>
                      <td className="py-2.5 px-4 font-mono text-text">{log.task}</td>
                      <td className="py-2.5 px-4 text-muted">
                        {log.provider} / <span className="font-mono text-text">{log.model}</span>
                      </td>
                      <td className="py-2.5 px-4 font-mono text-muted">{log.promptVersion}</td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {log.inputTokens}+{log.outputTokens}
                      </td>
                      <td className="py-2.5 px-4 text-right font-mono tabular-nums">
                        {log.latencyMs} ms
                      </td>
                      <td className="py-2.5 px-4">
                        <StatusPill status={log.status} />
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>
    </div>
  );
}
