import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bell, CheckCheck, Lightbulb, ExternalLink, Calendar } from "lucide-react";
import { apiFetch } from "../lib/api";
import { formatHearthDate } from "../lib/format";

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

export function NotificationBell() {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  const queryClient = useQueryClient();

  const { data } = useQuery<NotificationResponse>({
    queryKey: ["notifications"],
    queryFn: () => apiFetch("/api/notifications"),
    refetchInterval: 30000,
  });

  const notifications = data?.items || [];
  const unreadCount = data?.unreadCount || 0;

  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const markAllReadMutation = useMutation({
    mutationFn: () => apiFetch("/api/notifications/read-all", { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    }
    if (isOpen) {
      document.addEventListener("mousedown", handleClickOutside);
    }
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
    };
  }, [isOpen]);

  return (
    <div className="relative" ref={containerRef}>
      <button
        type="button"
        onClick={() => setIsOpen((prev) => !prev)}
        className="relative min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken transition-colors duration-150"
        title="Notifications"
        aria-label="Notifications"
        aria-expanded={isOpen}
      >
        <Bell className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-5 min-w-[20px] px-1 items-center justify-center rounded-pill bg-expired text-xs font-bold text-on-primary tabular-nums">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 max-w-[calc(100vw-2rem)] rounded-card bg-surface border border-border shadow-overlay z-50 overflow-hidden">
          <div className="px-4 py-3 border-b border-border bg-surface-sunken flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <span className="text-sm font-bold text-text">Alerts</span>
              {unreadCount > 0 && (
                <span className="px-2 py-0.5 rounded-pill bg-expiring-bg text-expiring text-xs font-semibold tabular-nums">
                  {unreadCount} new
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                type="button"
                onClick={() => markAllReadMutation.mutate()}
                className="min-h-[44px] px-2 inline-flex items-center gap-1.5 rounded-control text-xs font-semibold text-primary hover:bg-surface transition-colors duration-150"
              >
                <CheckCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-border">
            {notifications.length === 0 ? (
              <div className="p-6 text-center text-sm text-muted">
                <Bell className="w-5 h-5 text-muted mx-auto mb-2" strokeWidth={1.75} aria-hidden="true" />
                <p className="font-semibold text-text">No alerts yet</p>
                <p className="text-xs text-muted mt-1">
                  Warranty reminders will appear here.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-4 transition-colors duration-150 text-left ${
                    n.read ? "bg-surface" : "bg-surface-sunken"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-sm font-semibold text-text leading-snug">{n.title}</h4>
                    <span className="text-xs text-muted shrink-0 flex items-center gap-1 tabular-nums">
                      <Calendar className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      {formatHearthDate(n.createdAt)}
                    </span>
                  </div>

                  <p className="text-sm text-muted mt-1 leading-relaxed">{n.message}</p>

                  {n.tip && (
                    <div className="mt-2 p-2.5 rounded-control bg-expiring-bg border border-border flex items-start gap-2 text-xs text-expiring">
                      <Lightbulb className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span className="leading-snug">{n.tip}</span>
                    </div>
                  )}

                  {(n.applianceId || !n.read) && (
                    <div className="mt-2 flex flex-wrap items-center gap-3">
                      {!n.read && (
                        <button
                          type="button"
                          onClick={() => markReadMutation.mutate(n.id)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                        >
                          <CheckCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Mark read</span>
                        </button>
                      )}

                      {n.applianceId && (
                        <>
                          <Link
                            to={`/appliances/${n.applianceId}`}
                            onClick={() => setIsOpen(false)}
                            className="min-h-[44px] inline-flex items-center gap-1.5 text-xs font-semibold text-primary hover:underline"
                          >
                            <span>View appliance</span>
                            <ExternalLink className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                          </Link>

                          <Link
                            to="/drafts"
                            onClick={() => setIsOpen(false)}
                            className="min-h-[44px] inline-flex items-center text-xs font-semibold text-muted hover:text-text"
                          >
                            Draft service request
                          </Link>
                        </>
                      )}
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2 border-t border-border bg-surface-sunken text-center">
            <Link
              to="/notifications"
              onClick={() => setIsOpen(false)}
              className="min-h-[44px] inline-flex items-center justify-center text-sm font-semibold text-primary hover:underline"
            >
              View all alerts
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
