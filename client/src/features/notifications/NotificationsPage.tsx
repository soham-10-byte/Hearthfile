import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import {
  Bell,
  CheckCheck,
  Lightbulb,
  ExternalLink,
  Calendar,
  Mail,
  AlertCircle,
  Check,
} from "lucide-react";
import { apiFetch } from "../../lib/api";
import { formatHearthDate } from "../../lib/format";
import { useToast } from "../../components/Toast";
import { ListRowSkeleton } from "../../components/Skeleton";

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
  const { showToast } = useToast();

  const { data, isLoading, isError, refetch } = useQuery<NotificationResponse>({
    queryKey: ["notifications"],
    queryFn: () => apiFetch("/api/notifications"),
  });

  const markReadMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      showToast("Alert marked read", "success");
    },
    onError: () => {
      showToast("Couldn't mark alert as read. Try again.", "error");
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiFetch("/api/notifications/read-all", { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      showToast("All alerts marked read", "success");
    },
    onError: () => {
      showToast("Couldn't mark alerts as read. Try again.", "error");
    },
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
    <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
            <Bell className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Warranty alerts</span>
          </h1>
          <p className="text-sm text-muted mt-1 max-w-[70ch]">
            Hearthfile reminds you 30, 7, and 1 day before a warranty ends.
          </p>
        </div>

        {unreadCount > 0 && (
          <button
            type="button"
            onClick={() => markAllReadMutation.mutate()}
            disabled={markAllReadMutation.isPending}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-sm font-semibold text-text transition-colors duration-150 self-start sm:self-auto tabular-nums"
          >
            <CheckCheck className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Mark all read ({unreadCount})</span>
          </button>
        )}
      </div>

      {/* Content */}
      {isLoading ? (
        <ListRowSkeleton rows={4} />
      ) : isError ? (
        <div className="bg-surface border border-border rounded-card p-6 sm:p-8 text-center space-y-3">
          <AlertCircle className="w-5 h-5 text-expired mx-auto" strokeWidth={1.75} aria-hidden="true" />
          <p className="text-base font-bold text-text">Couldn&apos;t load warranty alerts</p>
          <p className="text-sm text-muted">
            Check your connection and try loading your alerts again.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-[44px] px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
          >
            Try again
          </button>
        </div>
      ) : notifications.length === 0 ? (
        <div className="bg-surface rounded-card border border-border p-6 sm:p-10 text-center max-w-md mx-auto space-y-3">
          <Bell className="w-5 h-5 text-muted mx-auto" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-base font-bold text-text">You&apos;re all caught up</h2>
          <p className="text-sm text-muted leading-relaxed">
            Warranty expiration reminders and care notes appear here before cover ends.
          </p>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
          >
            View appliances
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
                <div className="space-y-3">
                  {list.map((n) => (
                    <article
                      key={n.id}
                      className={`p-4 sm:p-6 rounded-card border transition-colors duration-150 ${
                        n.read
                          ? "bg-surface border-border"
                          : "bg-surface-sunken border-border-strong"
                      }`}
                    >
                      <div className="flex flex-wrap items-start justify-between gap-3">
                        <div className="flex items-center gap-2 min-w-0">
                          {!n.read && (
                            <span
                              className="px-2 py-0.5 rounded-pill bg-expiring-bg text-expiring text-xs font-semibold shrink-0"
                            >
                              Unread
                            </span>
                          )}
                          <h3 className="text-base font-bold text-text">{n.title}</h3>
                        </div>
                        <span className="text-xs text-muted shrink-0 inline-flex items-center gap-1.5 tabular-nums">
                          <Calendar className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                          <span>{formatHearthDate(n.createdAt)}</span>
                        </span>
                      </div>

                      <p className="text-sm text-muted mt-2 leading-relaxed max-w-[70ch]">
                        {n.message}
                      </p>

                      {n.tip && (
                        <div className="mt-3 p-3 rounded-control bg-surface border border-border flex items-start gap-2.5 text-xs text-text">
                          <Lightbulb className="w-5 h-5 text-expiring shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
                          <span className="leading-relaxed">{n.tip}</span>
                        </div>
                      )}

                      <div className="mt-4 pt-3 border-t border-border flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {n.applianceId && (
                            <Link
                              to={`/appliances/${n.applianceId}`}
                              className="min-h-[44px] px-3 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken inline-flex items-center gap-1.5 text-xs font-semibold text-text transition-colors duration-150"
                            >
                              <span>View appliance</span>
                              <ExternalLink className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                            </Link>
                          )}

                          {n.applianceId && (
                            <Link
                              to="/drafts"
                              className="min-h-[44px] px-3 py-2 rounded-control text-xs font-semibold text-primary hover:underline inline-flex items-center gap-1.5"
                            >
                              <Mail className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                              <span>Draft service request</span>
                            </Link>
                          )}
                        </div>

                        {!n.read && (
                          <button
                            type="button"
                            onClick={() => markReadMutation.mutate(n.id)}
                            disabled={markReadMutation.isPending}
                            className="min-h-[44px] px-3 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-xs font-semibold text-text inline-flex items-center gap-1.5 transition-colors duration-150"
                          >
                            <Check className="w-5 h-5 text-primary" strokeWidth={1.75} aria-hidden="true" />
                            <span>Mark read</span>
                          </button>
                        )}
                      </div>
                    </article>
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
