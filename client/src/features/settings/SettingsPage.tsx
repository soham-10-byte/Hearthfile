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
  AlertCircle,
  Save,
  Globe,
  User,
  Activity,
  Sun,
  Moon,
} from "lucide-react";
import { apiFetch, authFetch } from "../../lib/api";
import { useToast } from "../../components/Toast";
import { ListRowSkeleton } from "../../components/Skeleton";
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

function readIsDarkTheme(): boolean {
  try {
    const saved = localStorage.getItem("hv_theme");
    if (saved === "dark") return true;
    if (saved === "light") return false;
  } catch {
    // ignore storage errors
  }
  if (typeof document !== "undefined") {
    if (
      document.documentElement.getAttribute("data-theme") === "dark" ||
      document.documentElement.classList.contains("dark")
    ) {
      return true;
    }
  }
  if (typeof window !== "undefined" && window.matchMedia) {
    return window.matchMedia("(prefers-color-scheme: dark)").matches;
  }
  return false;
}

function applyTheme(isDark: boolean) {
  const value = isDark ? "dark" : "light";
  document.documentElement.setAttribute("data-theme", value);
  document.documentElement.classList.toggle("dark", isDark);
  try {
    localStorage.setItem("hv_theme", value);
  } catch {
    // ignore storage errors
  }
}

export function SettingsPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const { logout } = useAuth();
  const { showToast } = useToast();

  const [name, setName] = useState("");
  const [timezone, setTimezone] = useState("Asia/Kolkata");
  const [remindersEnabled, setRemindersEnabled] = useState(true);
  const [darkMode, setDarkMode] = useState<boolean>(readIsDarkTheme);
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);

  // Danger zone modal
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [deleteConfirmText, setDeleteConfirmText] = useState("");

  // Keep theme toggle in sync with Navbar or external theme changes
  useEffect(() => {
    const observer = new MutationObserver(() => {
      const isDark =
        document.documentElement.getAttribute("data-theme") === "dark" ||
        document.documentElement.classList.contains("dark");
      setDarkMode(isDark);
    });
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "class"],
    });
    return () => observer.disconnect();
  }, []);

  const handleSetTheme = (isDark: boolean) => {
    setDarkMode(isDark);
    applyTheme(isDark);
    showToast(isDark ? "Dark theme applied" : "Light theme applied", "info");
  };

  // Fetch settings
  const { data, isLoading, isError, refetch } = useQuery<UserSettingsResponse>({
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
      setStatusMessage({ type: "success", text: "Settings saved." });
      showToast("Settings saved", "success");
    },
    onError: (err: unknown) => {
      const msg = (err as { message?: string })?.message || "Couldn't save settings. Try again.";
      setStatusMessage({ type: "error", text: msg });
      showToast(msg, "error");
    },
  });

  // Export data handler
  const handleExport = async () => {
    try {
      const res = await authFetch("/api/user/export");
      if (!res.ok) throw new Error("Export failed");
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `hearthfile_export_${Date.now()}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast("Archive exported", "success");
    } catch {
      const msg = "Couldn't export your data. Try again.";
      setStatusMessage({ type: "error", text: msg });
      showToast(msg, "error");
    }
  };

  // Delete account mutation
  const deleteAccountMutation = useMutation({
    mutationFn: () => apiFetch("/api/user/account", { method: "DELETE" }),
    onSuccess: () => {
      logout();
      navigate("/register");
    },
    onError: (err: unknown) => {
      const msg = (err as { message?: string })?.message || "Couldn't delete account. Try again.";
      setStatusMessage({ type: "error", text: msg });
      showToast(msg, "error");
    },
  });

  if (isLoading) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
        <div className="h-8 w-48 rounded-control bg-surface-sunken animate-pulse" />
        <ListRowSkeleton rows={4} />
      </div>
    );
  }

  if (isError) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8">
        <div className="bg-surface border border-border rounded-card p-6 sm:p-8 text-center space-y-3">
          <AlertCircle className="w-5 h-5 text-expired mx-auto" strokeWidth={1.75} aria-hidden="true" />
          <h1 className="text-base font-bold text-text">Couldn&apos;t load settings</h1>
          <p className="text-sm text-muted">
            Check your connection and try loading your settings again.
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

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8">
      <div className="max-w-2xl space-y-6">
        {/* Header */}
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
            <SettingsIcon className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Settings</span>
          </h1>
          <p className="text-sm text-muted mt-1 max-w-[70ch]">
            Manage your profile, theme, warranty reminders, and exported records.
          </p>
        </div>

        {statusMessage && (
          <div
            role="status"
            className={`p-3.5 rounded-control text-xs font-semibold flex items-center gap-2 border ${
              statusMessage.type === "success"
                ? "bg-covered-bg border-border text-covered"
                : "bg-expired-bg border-border text-expired"
            }`}
          >
            {statusMessage.type === "success" ? (
              <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{statusMessage.text}</span>
          </div>
        )}

        {/* Appearance Card */}
        <section className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-text flex items-center gap-2">
            {darkMode ? (
              <Moon className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Sun className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>Appearance</span>
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <span className="text-sm font-semibold text-text block">Color theme</span>
              <span className="text-xs text-muted">
                Choose light or dark mode across Hearthfile.
              </span>
            </div>

            <div className="inline-flex rounded-control border border-border-strong bg-bg p-1 gap-1">
              <button
                type="button"
                onClick={() => handleSetTheme(false)}
                aria-pressed={!darkMode}
                className={`min-h-[44px] px-3 py-2 rounded-control text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 ${
                  !darkMode
                    ? "bg-primary text-on-primary"
                    : "text-muted hover:text-text"
                }`}
              >
                <Sun className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <span>Light</span>
              </button>
              <button
                type="button"
                onClick={() => handleSetTheme(true)}
                aria-pressed={darkMode}
                className={`min-h-[44px] px-3 py-2 rounded-control text-xs font-semibold inline-flex items-center gap-1.5 transition-colors duration-150 ${
                  darkMode
                    ? "bg-primary text-on-primary"
                    : "text-muted hover:text-text"
                }`}
              >
                <Moon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <span>Dark</span>
              </button>
            </div>
          </div>
        </section>

        {/* Profile & Timezone Card */}
        <section className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-text flex items-center gap-2">
            <User className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Profile</span>
          </h2>

          <div>
            <label
              htmlFor="settings-email"
              className="block text-sm font-semibold text-text mb-1.5"
            >
              Email address
            </label>
            <input
              id="settings-email"
              type="email"
              value={data?.email || ""}
              disabled
              className="w-full min-h-[44px] px-3.5 py-2 rounded-control bg-surface-sunken border border-border text-base text-muted cursor-not-allowed"
            />
          </div>

          <div>
            <label
              htmlFor="settings-name"
              className="block text-sm font-semibold text-text mb-1.5"
            >
              Display name
            </label>
            <input
              id="settings-name"
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-control bg-surface border border-border-strong text-base text-text"
            />
          </div>

          <div>
            <label
              htmlFor="settings-timezone"
              className="block text-sm font-semibold text-text mb-1.5 flex items-center gap-1.5"
            >
              <Globe className="w-5 h-5 text-muted shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Timezone</span>
            </label>
            <select
              id="settings-timezone"
              value={timezone}
              onChange={(e) => setTimezone(e.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-control bg-surface border border-border-strong text-base text-text"
            >
              {TIMEZONES.map((tz) => (
                <option key={tz} value={tz}>
                  {tz}
                </option>
              ))}
            </select>
            <p className="text-xs text-muted mt-1.5">
              Used for warranty day boundaries and reminder scheduling.
            </p>
          </div>
        </section>

        {/* Reminder Preferences Card */}
        <section className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-4">
          <h2 className="text-base font-bold text-text flex items-center gap-2">
            <Bell className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Warranty alerts</span>
          </h2>

          <div className="flex flex-wrap items-center justify-between gap-3 p-3.5 rounded-control bg-bg border border-border">
            <div className="min-w-0 flex-1">
              <span className="text-sm font-semibold text-text block">
                Email reminders
              </span>
              <span className="text-xs text-muted">
                Get alerts 30, 7, and 1 day before a warranty ends.
              </span>
            </div>

            <button
              type="button"
              role="switch"
              aria-checked={remindersEnabled}
              aria-label="Toggle email reminders"
              onClick={() => setRemindersEnabled((prev) => !prev)}
              className={`min-h-[44px] px-4 py-2 rounded-control text-xs font-semibold border transition-colors duration-150 shrink-0 ${
                remindersEnabled
                  ? "bg-primary text-on-primary border-primary"
                  : "bg-surface text-muted border-border-strong hover:text-text"
              }`}
            >
              {remindersEnabled ? "On" : "Off"}
            </button>
          </div>

          <div>
            <button
              type="button"
              onClick={() => saveMutation.mutate()}
              disabled={saveMutation.isPending}
              className="min-h-[44px] px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150 inline-flex items-center gap-2 disabled:opacity-50"
            >
              <Save className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              <span>{saveMutation.isPending ? "Saving..." : "Save settings"}</span>
            </button>
          </div>
        </section>

        {/* Data Export Card */}
        <section className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-text flex items-center gap-2">
            <Download className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Export your records</span>
          </h2>
          <p className="text-sm text-muted leading-relaxed max-w-[70ch]">
            Download a JSON archive of your appliances, warranty dates, document references, alerts, and chat history.
          </p>

          <button
            type="button"
            onClick={handleExport}
            className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-sm font-semibold text-text transition-colors duration-150 inline-flex items-center gap-2"
          >
            <Download className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            <span>Export JSON archive</span>
          </button>
        </section>

        {/* Observability Dashboard Shortcut */}
        <section className="bg-surface rounded-card border border-border p-4 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-1">
            <h2 className="text-base font-bold text-text flex items-center gap-2">
              <Activity className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>AI telemetry &amp; token usage</span>
            </h2>
            <p className="text-sm text-muted max-w-[70ch]">
              Review gateway call logs, daily token budget usage, latencies, and abstention rates.
            </p>
          </div>
          <Link
            to="/admin/llm-usage"
            className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-sm font-semibold text-text transition-colors duration-150 inline-flex items-center justify-center shrink-0"
          >
            Open telemetry
          </Link>
        </section>

        {/* Danger Zone: Account Deletion */}
        <section className="bg-expired-bg rounded-card border border-border p-4 sm:p-6 space-y-3">
          <h2 className="text-base font-bold text-expired flex items-center gap-2">
            <Trash2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Delete account</span>
          </h2>
          <p className="text-sm text-text leading-relaxed max-w-[70ch]">
            Permanently remove your account, appliances, uploaded receipts and manuals, indexed chunks, alerts, and service drafts. This cannot be undone.
          </p>

          <button
            type="button"
            onClick={() => setDeleteModalOpen(true)}
            className="min-h-[44px] px-4 py-2 rounded-control bg-expired text-on-primary text-sm font-semibold transition-colors duration-150 inline-flex items-center gap-2"
          >
            <Trash2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            <span>Delete account</span>
          </button>
        </section>
      </div>

      {/* Delete Confirmation Modal */}
      {deleteModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-account-title"
          className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-border rounded-card max-w-md w-full p-4 sm:p-6 shadow-overlay space-y-4">
            <div className="flex items-center gap-2.5 text-expired">
              <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <h3 id="delete-account-title" className="text-lg font-bold text-text">
                Permanently delete account?
              </h3>
            </div>

            <p className="text-sm text-muted leading-relaxed">
              All your appliances, documents, manual vectors, and reminders will be completely wiped from Hearthfile storage and databases immediately.
            </p>

            <div>
              <label
                htmlFor="delete-confirm-input"
                className="block text-sm font-semibold text-text mb-1.5"
              >
                Type <strong>DELETE</strong> to confirm
              </label>
              <input
                id="delete-confirm-input"
                type="text"
                value={deleteConfirmText}
                onChange={(e) => setDeleteConfirmText(e.target.value)}
                placeholder="DELETE"
                className="w-full min-h-[44px] px-3.5 py-2 rounded-control bg-surface border border-border-strong text-base text-text font-mono"
              />
            </div>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => {
                  setDeleteModalOpen(false);
                  setDeleteConfirmText("");
                }}
                className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => deleteAccountMutation.mutate()}
                disabled={deleteConfirmText !== "DELETE" || deleteAccountMutation.isPending}
                className="min-h-[44px] px-4 py-2 rounded-control bg-expired text-on-primary text-sm font-semibold transition-colors duration-150 disabled:opacity-40"
              >
                {deleteAccountMutation.isPending ? "Deleting..." : "Permanently delete"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
