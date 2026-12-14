import { useState, useEffect } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import { useQuery } from "@tanstack/react-query";
import { UserButton } from "@clerk/react";
import {
  Home,
  Mail,
  Bell,
  MessageSquareText,
  Settings,
  Sun,
  Moon,
  LogOut,
  User as UserIcon,
  Search,
  Plus,
} from "lucide-react";
import { useAuth, isClerkEnabled } from "../features/auth/AuthContext";
import { useAppShell } from "../lib/appShell";
import { apiFetch } from "../lib/api";
import { BrandLockup } from "./BrandLockup";
import { NotificationBell } from "./NotificationBell";

interface NotificationSummaryResponse {
  unreadCount: number;
}

function getInitialDarkMode(): boolean {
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

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const {
    isAssistantOpen,
    openAssistant,
    requestUploadDocument,
    searchQuery,
    setSearchQuery,
  } = useAppShell();

  const [darkMode, setDarkMode] = useState<boolean>(getInitialDarkMode);

  useEffect(() => {
    const root = document.documentElement;
    root.setAttribute("data-theme", darkMode ? "dark" : "light");
    root.classList.toggle("dark", darkMode);
    try {
      localStorage.setItem("hv_theme", darkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const { data: notifData } = useQuery<NotificationSummaryResponse>({
    queryKey: ["notifications"],
    queryFn: () => apiFetch("/api/notifications"),
    enabled: !!user,
    refetchInterval: 30000,
  });

  const unreadCount = notifData?.unreadCount || 0;

  const isCurrent = (path: string) => {
    if (path === "/") {
      return location.pathname === "/" || location.pathname.startsWith("/appliances");
    }
    return location.pathname.startsWith(path);
  };

  const handleMobileAdd = () => {
    requestUploadDocument();
    if (location.pathname !== "/") {
      navigate("/");
    }
  };

  const handleMobileSearchChange = (value: string) => {
    setSearchQuery(value);
    if (location.pathname !== "/") {
      navigate("/");
    }
  };

  const handleMobileSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (location.pathname !== "/") {
      navigate("/");
    }
  };

  if (!user) {
    return null;
  }

  return (
    <>
      {/* Desktop Fixed Left Sidebar (>=640px) */}
      <aside
        aria-label="Sidebar"
        className="hidden sm:flex sm:flex-col sm:w-[240px] sm:fixed sm:inset-y-0 sm:left-0 bg-surface border-r border-border z-30"
      >
        <div className="px-4 py-5 border-b border-border flex items-center">
          <Link to="/" className="min-h-[44px] flex items-center rounded-control">
            <BrandLockup size={28} />
          </Link>
        </div>

        <nav aria-label="Primary Navigation" className="flex-1 p-3 space-y-1 overflow-y-auto">
          <Link
            to="/"
            className={`min-h-[44px] px-3 py-2 rounded-control flex items-center gap-3 text-base font-semibold transition-colors duration-150 ${
              isCurrent("/")
                ? "bg-primary text-on-primary"
                : "text-text hover:bg-surface-sunken"
            }`}
          >
            <Home className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            to="/drafts"
            className={`min-h-[44px] px-3 py-2 rounded-control flex items-center gap-3 text-base font-semibold transition-colors duration-150 ${
              isCurrent("/drafts")
                ? "bg-primary text-on-primary"
                : "text-text hover:bg-surface-sunken"
            }`}
          >
            <Mail className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Service requests</span>
          </Link>

          <Link
            to="/notifications"
            className={`min-h-[44px] px-3 py-2 rounded-control flex items-center justify-between gap-2 text-base font-semibold transition-colors duration-150 ${
              isCurrent("/notifications")
                ? "bg-primary text-on-primary"
                : "text-text hover:bg-surface-sunken"
            }`}
          >
            <span className="flex items-center gap-3 min-w-0">
              <Bell className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Alerts</span>
            </span>
            {unreadCount > 0 && (
              <span
                className={`px-2 py-0.5 rounded-pill text-xs font-semibold tabular-nums ${
                  isCurrent("/notifications")
                    ? "bg-surface text-text"
                    : "bg-expired-bg text-expired"
                }`}
              >
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </Link>

          <button
            type="button"
            onClick={() => openAssistant()}
            className={`w-full min-h-[44px] px-3 py-2 rounded-control flex items-center gap-3 text-base font-semibold text-left transition-colors duration-150 ${
              isAssistantOpen
                ? "bg-surface-sunken text-primary border border-border-strong"
                : "text-text hover:bg-surface-sunken"
            }`}
          >
            <MessageSquareText className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Ask Hearthfile</span>
          </button>

          <Link
            to="/settings"
            className={`min-h-[44px] px-3 py-2 rounded-control flex items-center gap-3 text-base font-semibold transition-colors duration-150 ${
              isCurrent("/settings")
                ? "bg-primary text-on-primary"
                : "text-text hover:bg-surface-sunken"
            }`}
          >
            <Settings className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </nav>

        <div className="p-3 border-t border-border space-y-2">
          <button
            type="button"
            onClick={() => setDarkMode((prev) => !prev)}
            aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
            className="w-full min-h-[44px] px-3 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken flex items-center gap-3 text-sm font-semibold transition-colors duration-150"
          >
            {darkMode ? (
              <Sun className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            ) : (
              <Moon className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            )}
            <span>{darkMode ? "Light mode" : "Dark mode"}</span>
          </button>

          {isClerkEnabled ? (
            <div className="min-h-[44px] px-2 py-1 flex items-center gap-2.5">
              <UserButton />
              <span className="text-sm font-semibold text-text truncate">{user.name}</span>
            </div>
          ) : (
            <div className="space-y-1.5">
              <div className="px-2 py-1 flex items-center gap-2 text-sm text-muted">
                <UserIcon className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span className="font-semibold text-text truncate">{user.name}</span>
              </div>
              <button
                type="button"
                onClick={() => logout()}
                className="w-full min-h-[44px] px-3 py-2 rounded-control text-muted hover:text-expired hover:bg-expired-bg flex items-center gap-3 text-sm font-semibold transition-colors duration-150"
              >
                <LogOut className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <span>Sign out</span>
              </button>
            </div>
          )}
        </div>
      </aside>

      {/* Mobile Top Bar (<640px) */}
      <header className="sm:hidden sticky top-0 z-30 bg-surface border-b border-border px-4 py-2 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <Link to="/" className="inline-flex items-center min-h-[44px] rounded-control">
            <BrandLockup size={24} />
          </Link>

          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken transition-colors duration-150"
            >
              {darkMode ? (
                <Sun className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              ) : (
                <Moon className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              )}
            </button>

            <NotificationBell />
          </div>
        </div>

        <form onSubmit={handleMobileSearchSubmit} className="relative">
          <Search
            className="w-5 h-5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search appliances"
            value={searchQuery}
            onChange={(e) => handleMobileSearchChange(e.target.value)}
            placeholder="Search appliances..."
            className="w-full min-h-[44px] pl-10 pr-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted"
          />
        </form>
      </header>

      {/* Mobile Bottom Navigation (<640px) */}
      <nav
        aria-label="Mobile Navigation"
        className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-surface border-t border-border px-1 py-1 grid grid-cols-5"
      >
        <Link
          to="/"
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-xs font-semibold ${
            isCurrent("/") ? "text-primary" : "text-muted hover:text-text"
          }`}
        >
          <Home className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span>Home</span>
        </Link>

        <button
          type="button"
          onClick={handleMobileAdd}
          className="min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-xs font-semibold text-muted hover:text-text"
        >
          <Plus className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span>Add</span>
        </button>

        <Link
          to="/drafts"
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-xs font-semibold ${
            isCurrent("/drafts") ? "text-primary" : "text-muted hover:text-text"
          }`}
        >
          <Mail className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span>Drafts</span>
        </Link>

        <Link
          to="/notifications"
          className={`relative min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-xs font-semibold ${
            isCurrent("/notifications") ? "text-primary" : "text-muted hover:text-text"
          }`}
        >
          <Bell className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span>Alerts</span>
          {unreadCount > 0 && (
            <span className="absolute top-1 right-3 h-2 w-2 rounded-pill bg-expired" aria-hidden="true" />
          )}
        </Link>

        <button
          type="button"
          onClick={() => openAssistant()}
          className={`min-h-[44px] flex flex-col items-center justify-center gap-0.5 rounded-control px-1 py-1 text-xs font-semibold ${
            isAssistantOpen ? "text-primary" : "text-muted hover:text-text"
          }`}
        >
          <MessageSquareText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <span>Ask</span>
        </button>
      </nav>
    </>
  );
}
