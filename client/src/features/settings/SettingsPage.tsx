import { useState, useEffect } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useNavigate, Link } from "react-router-dom";
import {
  Settings as SettingsIcon,
  Bell,
  Download,
  Trash2,
  CheckCircle2,
  AlertTriangle,
  Save,
  Globe,
  User,
  Activity,
} from "lucide-react";
import { apiFetch, authFetch } from "../../lib/api";
import { useAuth } from "../auth/AuthContext";

const TIMEZONES = [
  "Asia/Kolkata",
  "UTC",
  "America/New_York",
  "America/Los_Angeles",
  "America/Chicago",
  "Europe/London",
  "Europe/Paris",
  "Asia/Dubai",
  "Asia/Singapore",
  "Asia/Tokyo",
  "Australia/Sydney",
];

interface UserSettingsResponse {
  name: string;
  email: string;
  timezone: string;
  settings: {
    remindersEnabled: boolean;
    reminderOffsets: number[];
  };
  createdAt: string;
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { logout } = useAuth();

  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Danger zone modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  // Fetch settings
  const { data, isLoading } = useQuery<UserSettingsResponse>({
    queryKey: ["userSettings"],
    queryFn: () => apiFetch("/api/user/settings"),
  });

  useEffect(() => {
    if (data) {
      setName(data.name || "");
      setTimezone(data.timezone || "Asia/Kolkata");
      setRemindersEnabled(data.settings?.remindersEnabled ?? true);
    }
  }, [data]);

  // Save settings mutation
  const saveMutation = useMutation({
    mutationFn: () =>
      apiFetch("/api/user/settings", {
        method: "PATCH",
        body: JSON.stringify({
          name,
          timezone,
          remindersEnabled,
        }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["userSettings"] });
      setStatusMessage({ type: "success", text: "Settings saved successfully." });
    },
    onError: (err: any) => {
      setStatusMessage({ type: "error", text: err?.message || "Failed to update settings." });
    },
  });

  // Export data handler (works with both Clerk Bearer auth and cookie auth)
  const handleExport = async () => {
    try {
      const res = await authFetch("/api/user/export");
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `homevault_export_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch {
      setStatusMessage({ type: "error", text: "Failed to export data." });
    }
  };

  // Delete account mutation
  const deleteAccountMutation = useMutation({
    mutationFn: () => apiFetch("/api/user/account", { method: "DELETE" }),
    onSuccess: () => {
      logout();
      navigate("/register");
    },
  });

  if (isLoading) {
    return <div className="p-12 text-center text-xs text-muted">Loading settings...</div>;
  }

  return (
    <div className="max-w-2xl mx-auto px-4 sm:px-6 py-8 space-y-6">
      {/* Header */}
      <div>
        <h1 className="text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
          <SettingsIcon className="w-6 h-6 text-primary" />
          <span>Account Settings</span>
        </h1>
        <p className="text-xs text-muted mt-1">
          Manage your personal profile, warranty alert preferences, and data privacy.
        </p>
      </div>

      {statusMessage && (
        <div
          className={`p-3.5 rounded-lg text-xs font-medium flex items-center gap-2 ${
            statusMessage.type === "success"
              ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-600"
              : "bg-danger/10 border border-danger/30 text-danger"
          }`}
        >
          {statusMessage.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0" />
          )}
          <span>{statusMessage.text}</span>
        </div>
      )}

      {/* Profile & Timezone Card */}
      <div className="bg-surface rounded-xl border border-border p-6 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-text flex items-center gap-2">
          <User className="w-4 h-4 text-primary" />
          <span>Profile Information</span>
        </h3>

        <div>
          <label className="block text-xs font-semibold text-text mb-1">Email Address</label>
          <input
            type="email"
            value={data?.email || ""}
            disabled
            className="w-full px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-muted opacity-75 cursor-not-allowed"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-text mb-1">Display Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-text focus:outline-none focus:ring-1 focus:ring-primary"
          />
        </div>

        <div>
          <label className="block text-xs font-semibold text-text mb-1 flex items-center gap-1.5">
            <Globe className="w-3.5 h-3.5 text-muted" />
            <span>Timezone</span>
          </label>
          <select
            value={timezone}
            onChange={(e) => setTimezone(e.target.value)}
            className="w-full px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-text focus:outline-none focus:ring-1 focus:ring-primary"
          >
            {TIMEZONES.map((tz) => (
              <option key={tz} value={tz}>
                {tz}
              </option>
            ))}
          </select>
          <p className="text-[11px] text-muted mt-1">
            Used for calculating day-boundary warranty alerts and reminder schedules.
          </p>
        </div>
      </div>

      {/* Reminder Preferences Card */}
      <div className="bg-surface rounded-xl border border-border p-6 shadow-sm space-y-4">
        <h3 className="text-sm font-bold text-text flex items-center gap-2">
          <Bell className="w-4 h-4 text-primary" />
          <span>Warranty Expiration Alerts</span>
        </h3>

        <div className="flex items-center justify-between p-3.5 rounded-lg bg-bg border border-border">
          <div>
            <span className="text-xs font-semibold text-text block">
              Email Notifications
            </span>
            <span className="text-[11px] text-muted">
              Receive reminder emails 30, 7, and 1 day before warranties expire.
            </span>
          </div>

          <label className="relative inline-flex items-center cursor-pointer">
            <input
              type="checkbox"
              checked={remindersEnabled}
              onChange={(e) => setRemindersEnabled(e.target.checked)}
              className="sr-only peer"
            />
            <div className="w-9 h-5 bg-border peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-primary"></div>
          </label>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => saveMutation.mutate()}
            disabled={saveMutation.isPending}
            className="px-4 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-colors flex items-center gap-1.5 shadow-sm"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saveMutation.isPending ? "Saving..." : "Save Preferences"}</span>
          </button>
        </div>
      </div>

      {/* Data Export Card (US-16) */}
      <div className="bg-surface rounded-xl border border-border p-6 shadow-sm space-y-3">
        <h3 className="text-sm font-bold text-text flex items-center gap-2">
          <Download className="w-4 h-4 text-primary" />
          <span>Export Your Data</span>
        </h3>
        <p className="text-xs text-muted leading-relaxed">
          Download a complete machine-readable JSON archive of all your appliances, warranty dates, invoice references, reminders, and chat history.
        </p>

        <button
          type="button"
          onClick={handleExport}
          className="px-4 py-2.5 rounded-lg border border-border hover:bg-bg text-xs font-semibold text-text transition-colors inline-flex items-center gap-2"
        >
          <Download className="w-3.5 h-3.5" />
          <span>Export All Data (JSON)</span>
        </button>
      </div>

      {/* Observability Dashboard Shortcut */}
      <div className="bg-surface rounded-xl border border-border p-6 shadow-sm flex items-center justify-between gap-4">
        <div>
          <h3 className="text-sm font-bold text-text flex items-center gap-2">
            <Activity className="w-4 h-4 text-primary" />
            <span>AI Observability &amp; Token Telemetry</span>
          </h3>
          <p className="text-xs text-muted mt-1">
            Inspect LLM gateway call logs, daily token budget usage, latency percentiles, and abstain metrics.
          </p>
        </div>
        <Link
          to="/admin/llm-usage"
          className="px-4 py-2.5 rounded-lg border border-border hover:bg-bg text-xs font-semibold text-text transition-colors shrink-0"
        >
          Open Telemetry
        </Link>
      </div>

      {/* Danger Zone: Account Deletion (US-16) */}
      <div className="bg-danger/5 rounded-xl border border-danger/20 p-6 space-y-3">
        <h3 className="text-sm font-bold text-danger flex items-center gap-2">
          <Trash2 className="w-4 h-4" />
          <span>Danger Zone: Delete Account</span>
        </h3>
        <p className="text-xs text-muted leading-relaxed">
          Permanently delete your account along with all registered appliances, uploaded documents, manual index vectors, warranty reminders, and service drafts. This action is irreversible.
        </p>

        <button
          type="button"
          onClick={() => setDeleteModalOpen(true)}
          className="px-4 py-2.5 rounded-lg bg-danger hover:bg-danger/90 text-white text-xs font-bold transition-colors inline-flex items-center gap-1.5 shadow-sm"
        >
          <Trash2 className="w-3.5 h-3.5" />
          <span>Delete Account & Wipe Data</span>
        </button>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-2.5 text-danger mb-3">
              <AlertTriangle className="w-6 h-6 shrink-0" />
              <h3 className="text-base font-bold text-text">Permanently Delete Account?</h3>
            </div>

            <p className="text-xs text-muted leading-relaxed mb-4">
              All your appliances, documents, manual vectors, and reminders will be completely wiped from HomeVault storage and databases immediately.
              <br />
              <br />
              Type <strong className="text-text font-mono">DELETE</strong> below to confirm:
            </p>

            <input
              type="text"
              value={deleteConfirmText}
              onChange={(e) => setDeleteConfirmText(e.target.value)}
              placeholder="DELETE"
              className="w-full px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-text font-mono mb-4 focus:outline-none focus:ring-1 focus:ring-danger"
            />

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(false);
                  setDeleteConfirmText("");
                }}
                className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-muted hover:text-text hover:bg-bg transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => deleteAccountMutation.mutate()}
                disabled={deleteConfirmText !== "DELETE" || deleteAccountMutation.isPending}
                className="px-4 py-2 rounded-lg bg-danger hover:bg-danger/90 text-white text-xs font-bold transition-colors disabled:opacity-40"
              >
                {deleteAccountMutation.isPending ? "Deleting..." : "Permanently Delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
