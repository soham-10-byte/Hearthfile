import { useState, useRef, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { Bell, CheckCheck, Lightbulb, ExternalLink, Calendar } from "lucide-react";
import { apiFetch } from "../lib/api";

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

  // 1. Fetch user notifications
  const { data } = useQuery<NotificationResponse>({
    queryKey: ["notifications"],
    queryFn: () => apiFetch("/api/notifications"),
    refetchInterval: 30000, // Poll every 30s
  });

  const notifications = data?.items || [];
  const unreadCount = data?.unreadCount || 0;

  // Mark single notification as read
  const markReadMutation = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/api/notifications/${id}/read`, { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  // Mark all as read
  const markAllReadMutation = useMutation({
    mutationFn: () => apiFetch("/api/notifications/read-all", { method: "PATCH" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  // Close dropdown on outside click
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
        onClick={() => setIsOpen(!isOpen)}
        className="relative p-2 rounded-lg border border-border text-muted hover:text-text hover:bg-bg transition-colors"
        title="Notifications"
        aria-label="Notifications"
      >
        <Bell className="w-4 h-4" />
        {unreadCount > 0 && (
          <span className="absolute -top-1 -right-1 flex h-4 min-w-[16px] px-1 items-center justify-center rounded-full bg-danger text-[10px] font-bold text-white shadow-sm animate-pulse">
            {unreadCount > 9 ? "9+" : unreadCount}
          </span>
        )}
      </button>

      {isOpen && (
        <div className="absolute right-0 mt-2 w-80 sm:w-96 rounded-xl bg-surface border border-border shadow-xl z-50 overflow-hidden animate-in fade-in slide-in-from-top-2 duration-150">
          <div className="px-4 py-3 border-b border-border bg-bg/50 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="text-xs font-bold text-text uppercase tracking-wider">Notifications</span>
              {unreadCount > 0 && (
                <span className="px-1.5 py-0.5 rounded-full bg-primary/10 text-primary text-[10px] font-semibold">
                  {unreadCount} new
                </span>
              )}
            </div>

            {unreadCount > 0 && (
              <button
                onClick={() => markAllReadMutation.mutate()}
                className="inline-flex items-center gap-1 text-[11px] font-medium text-muted hover:text-primary transition-colors"
              >
                <CheckCheck className="w-3.5 h-3.5" />
                <span>Mark all read</span>
              </button>
            )}
          </div>

          <div className="max-h-[380px] overflow-y-auto divide-y divide-border/60">
            {notifications.length === 0 ? (
              <div className="p-8 text-center text-xs text-muted">
                <Bell className="w-8 h-8 text-muted/40 mx-auto mb-2" />
                <p>No notifications yet</p>
                <p className="text-[11px] text-muted/80 mt-0.5">
                  Warranty expiration reminders will appear here.
                </p>
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  onClick={() => {
                    if (!n.read) markReadMutation.mutate(n.id);
                  }}
                  className={`p-3.5 transition-colors cursor-pointer text-left ${
                    n.read ? "bg-surface opacity-75 hover:opacity-100" : "bg-primary/5 hover:bg-primary/10"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="text-xs font-semibold text-text leading-tight">{n.title}</h4>
                    <span className="text-[10px] text-muted shrink-0 flex items-center gap-1">
                      <Calendar className="w-2.5 h-2.5" />
                      {new Date(n.createdAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                      })}
                    </span>
                  </div>

                  <p className="text-[11px] text-muted mt-1 leading-relaxed">{n.message}</p>

                  {n.tip && (
                    <div className="mt-2 p-2 rounded-lg bg-bg border border-border/80 flex items-start gap-1.5 text-[11px] text-slate-700 dark:text-slate-300">
                      <Lightbulb className="w-3.5 h-3.5 text-amber-500 shrink-0 mt-0.5" />
                      <span className="leading-snug">{n.tip}</span>
                    </div>
                  )}

                  {n.applianceId && (
                    <div className="mt-2.5 flex items-center gap-2">
                      <Link
                        to={`/appliances/${n.applianceId}`}
                        onClick={() => setIsOpen(false)}
                        className="inline-flex items-center gap-1 text-[11px] font-semibold text-primary hover:underline"
                      >
                        <span>View Appliance</span>
                        <ExternalLink className="w-3 h-3" />
                      </Link>

                      <span className="text-border">•</span>

                      <Link
                        to="/drafts"
                        onClick={() => setIsOpen(false)}
                        className="text-[11px] font-medium text-muted hover:text-text"
                      >
                        Draft Service Request
                      </Link>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>

          <div className="px-4 py-2.5 border-t border-border bg-bg/50 text-center">
            <Link
              to="/notifications"
              onClick={() => setIsOpen(false)}
              className="text-xs font-semibold text-primary hover:underline"
            >
              View all notifications
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
