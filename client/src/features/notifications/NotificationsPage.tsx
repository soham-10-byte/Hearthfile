import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  Lightbulb,
  ExternalLink,
  Calendar,
  Mail,
} from "lucide-react";
import { apiFetch } from "../../lib/api";

interface NotificationItem {
  id: string;
  applianceId?: string;
  applianceName?: string;
  brand?: string;
  model?: string;
  category?: string;
  offsetDays: number;
  title: string;
  message: string;
  tip?: string;
  read: boolean;
  createdAt: string;
}

interface NotificationResponse {
  items: NotificationItem[];
  unreadCount: number;
}

function getTimeGroup(isoDate: string): "Today" | "This week" | "Earlier" {
  const date = new Date(isoDate);
  const now = new Date();
  const diffDays = (now.getTime() - date.getTime()) / (1000 * 60 * 60 * 24);
  if (diffDays < 1 && date.getUTCDate() === now.getUTCDate()) {
    return "Today";
  }
  if (diffDays <= 7) {
    return "This week";
  }
  return "Earlier";
}

export function NotificationsPage() {
  const queryClient = useQueryClient();

  const { data, isLoading, isError, refetch } = useQuery<NotificationResponse>({
    queryKey: ["notifications"],
    queryFn: () => apiFetch("/api/notifications"),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiFetch("/api/notifications/read-all", { method: "PATCH" }),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const notifications = data?.items || [];
  const unreadCount = data?.unreadCount || 0;

  const groups: Record<"Today" | "This week" | "Earlier", NotificationItem[]> = {
    Today: [],
    "This week": [],
    Earlier: [],
  };

  for (const n of notifications) {
    groups[getTimeGroup(n.createdAt)].push(n);
  }

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
            <Bell className="w-6 h-6 text-primary" />
            <span>Warranty Alerts &amp; Notifications</span>
          </h1>
          <p className="text-xs text-muted mt-1">
            Automated alerts sent 30, 7, and 1 day prior to warranty expiration.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isPending}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-border bg-surface hover:bg-bg text-xs font-semibold text-text transition-colors self-start sm:self-auto"
          >
            <CheckCheck className="w-4 h-4 text-primary" />
            <span>Mark all as read ({unreadCount})</span>
          </button>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-24 rounded-xl bg-surface border border-border animate-pulse" />
          ))}
        </div>
      ) : isError ? (
        <div className="bg-surface border border-border rounded-xl p-8 text-center">
          <p className="text-sm font-semibold text-danger">Unable to load notifications</p>
          <button
            type="button"
            onClick={() => refetch()}
            className="mt-3 px-4 py-2 rounded-lg bg-primary text-primary-fg text-xs font-semibold"
          >
            Retry
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-surface rounded-xl border border-border p-12 text-center">
          <Bell className="w-12 h-12 text-muted/40 mx-auto mb-3" />
          <h2 className="text-sm font-bold text-text">You&apos;re all caught up</h2>
          <p className="text-xs text-muted mt-1 max-w-sm mx-auto">
            Warranty expiration reminders and proactive maintenance tips will appear here automatically.
          </p>
          <Link
            to="/"
            className="inline-block mt-4 px-4 py-2 rounded-lg bg-primary text-primary-fg text-xs font-semibold"
          >
            View Appliances
          </Link>
        </div>
      ) : (
        <div className="space-y-6">
          {(["Today", "This week", "Earlier"] as const).map((groupName) => {
            const list = groups[groupName];
            if (list.length === 0) return null;

            return (
              <section key={groupName} className="space-y-3">
                <h2 className="text-xs font-bold text-muted uppercase tracking-wider px-1">
                  {groupName}
                </h2>
                <div className="space-y-2.5">
                  {list.map((n) => (
                    <div
                      key={n.id}
                      onClick={() => {
                        if (!n.read) markReadMutation.mutate(n.id);
                      }}
                      className={`p-4 rounded-xl border transition-colors cursor-pointer ${
                        n.read
                          ? "bg-surface border-border opacity-85"
                          : "bg-primary/5 border-primary/25 shadow-sm"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="flex items-center gap-2">
                          {!n.read && (
                            <span
                              className="w-2 h-2 rounded-full bg-primary shrink-0"
                              aria-label="Unread notification"
                            />
                          )}
                          <h3 className="text-sm font-semibold text-text">{n.title}</h3>
                        </div>
                        <span className="text-[11px] text-muted shrink-0 flex items-center gap-1 tabular-nums">
                          <Calendar className="w-3 h-3" />
                          {new Date(n.createdAt).toLocaleDateString(undefined, {
                            day: "numeric",
                            month: "short",
                            year: "numeric",
                          })}
                        </span>
                      </div>

                      <p className="text-xs text-muted mt-1.5 leading-relaxed">{n.message}</p>

                      {n.tip && (
                        <div className="mt-3 p-2.5 rounded-lg bg-bg border border-border/80 flex items-start gap-2 text-xs text-text">
                          <Lightbulb className="w-4 h-4 text-amber-500 shrink-0 mt-0.5" />
                          <span>{n.tip}</span>
                        </div>
                      )}

                      {n.applianceId && (
                        <div className="mt-3 pt-3 border-t border-border/60 flex flex-wrap items-center gap-3">
                          <Link
                            to={`/appliances/${n.applianceId}`}
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                          >
                            <span>View Appliance</span>
                            <ExternalLink className="w-3.5 h-3.5" />
                          </Link>

                          <Link
                            to="/drafts"
                            onClick={(e) => e.stopPropagation()}
                            className="inline-flex items-center gap-1.5 text-xs font-semibold text-muted hover:text-text"
                          >
                            <Mail className="w-3.5 h-3.5" />
                            <span>Draft Service Request</span>
                          </Link>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}
