import { useState, useEffect } from "react";
import { Link, useLocation } from "react-router-dom";
import { UserButton } from "@clerk/clerk-react";
import {
  Shield,
  LogOut,
  User as UserIcon,
  Mail,
  Settings,
  LayoutGrid,
  Bell,
  Sun,
  Moon,
} from "lucide-react";
import { useAuth, isClerkEnabled } from "../features/auth/AuthContext";
import { NotificationBell } from "./NotificationBell";

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [darkMode, setDarkMode] = useState(() => {
    try {
      return localStorage.getItem("hv_theme") === "dark";
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add("dark");
    } else {
      root.classList.remove("dark");
    }
    try {
      localStorage.setItem("hv_theme", darkMode ? "dark" : "light");
    } catch {
      // ignore storage errors
    }
  }, [darkMode]);

  const isCurrent = (path: string) => {
    if (path === "/" && location.pathname === "/") return true;
    if (path !== "/" && location.pathname.startsWith(path)) return true;
    return false;
  };

  return (
    <>
      <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-border">
        <div className="max-w-page mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-6 sm:gap-8">
            <Link to="/" className="flex items-center gap-2.5 group">
              <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-primary-fg font-bold shadow-sm group-hover:scale-105 transition-transform">
                <Shield className="w-5 h-5" aria-hidden="true" />
              </div>
              <span className="text-lg font-bold tracking-tight text-text">HomeVault</span>
            </Link>

            {user && (
              <nav aria-label="Primary Navigation" className="hidden sm:flex items-center gap-1.5">
                <Link
                  to="/"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isCurrent("/")
                      ? "bg-primary/10 text-primary"
                      : "text-muted hover:text-text hover:bg-bg"
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Appliances</span>
                </Link>

                <Link
                  to="/drafts"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isCurrent("/drafts")
                      ? "bg-primary/10 text-primary"
                      : "text-muted hover:text-text hover:bg-bg"
                  }`}
                >
                  <Mail className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Service Drafts</span>
                </Link>

                <Link
                  to="/notifications"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isCurrent("/notifications")
                      ? "bg-primary/10 text-primary"
                      : "text-muted hover:text-text hover:bg-bg"
                  }`}
                >
                  <Bell className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Alerts</span>
                </Link>

                <Link
                  to="/settings"
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                    isCurrent("/settings")
                      ? "bg-primary/10 text-primary"
                      : "text-muted hover:text-text hover:bg-bg"
                  }`}
                >
                  <Settings className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Settings</span>
                </Link>
              </nav>
            )}
          </div>

          <div className="flex items-center gap-2.5 sm:gap-3">
            <button
              type="button"
              onClick={() => setDarkMode((prev) => !prev)}
              aria-label={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              title={darkMode ? "Switch to light mode" : "Switch to dark mode"}
              className="p-2 rounded-lg border border-border text-muted hover:text-text hover:bg-bg transition-colors"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>

            {user && (
              <>
                <NotificationBell />

                <div className="h-4 w-[1px] bg-border hidden md:block" />

                {isClerkEnabled ? (
                  <UserButton afterSignOutUrl="/login" />
                ) : (
                  <>
                    <div className="hidden md:flex items-center gap-2 text-xs text-muted">
                      <UserIcon className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="font-medium text-text">{user.name}</span>
                    </div>

                    <button
                      onClick={() => logout()}
                      title="Log out"
                      aria-label="Log out"
                      className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted hover:text-danger hover:border-danger/30 transition-colors"
                    >
                      <LogOut className="w-3.5 h-3.5" aria-hidden="true" />
                      <span className="hidden sm:inline">Log out</span>
                    </button>
                  </>
                )}
              </>
            )}
          </div>
        </div>
      </header>

      {/* Mobile Bottom Navigation (<640px) per DESIGN.md Section 2 & 9 */}
      {user && (
        <nav
          aria-label="Mobile Navigation"
          className="sm:hidden fixed bottom-0 inset-x-0 z-30 bg-surface/95 backdrop-blur-md border-t border-border px-2 py-1.5 flex items-center justify-around"
        >
          <Link
            to="/"
            className={`flex flex-col items-center justify-center min-h-[44px] min-w-[60px] rounded-lg px-2 py-1 text-[11px] font-medium ${
              isCurrent("/") ? "text-primary font-semibold" : "text-muted"
            }`}
          >
            <LayoutGrid className="w-5 h-5 mb-0.5" aria-hidden="true" />
            <span>Home</span>
          </Link>

          <Link
            to="/drafts"
            className={`flex flex-col items-center justify-center min-h-[44px] min-w-[60px] rounded-lg px-2 py-1 text-[11px] font-medium ${
              isCurrent("/drafts") ? "text-primary font-semibold" : "text-muted"
            }`}
          >
            <Mail className="w-5 h-5 mb-0.5" aria-hidden="true" />
            <span>Drafts</span>
          </Link>

          <Link
            to="/notifications"
            className={`flex flex-col items-center justify-center min-h-[44px] min-w-[60px] rounded-lg px-2 py-1 text-[11px] font-medium ${
              isCurrent("/notifications") ? "text-primary font-semibold" : "text-muted"
            }`}
          >
            <Bell className="w-5 h-5 mb-0.5" aria-hidden="true" />
            <span>Alerts</span>
          </Link>

          <Link
            to="/settings"
            className={`flex flex-col items-center justify-center min-h-[44px] min-w-[60px] rounded-lg px-2 py-1 text-[11px] font-medium ${
              isCurrent("/settings") ? "text-primary font-semibold" : "text-muted"
            }`}
          >
            <Settings className="w-5 h-5 mb-0.5" aria-hidden="true" />
            <span>Settings</span>
          </Link>
        </nav>
      )}
    </>
  );
}
