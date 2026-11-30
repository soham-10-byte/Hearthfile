import { Link, useLocation } from "react-router-dom";
import { Shield, LogOut, User as UserIcon, Mail, Settings, LayoutGrid } from "lucide-react";
import { useAuth } from "../features/auth/AuthContext";
import { NotificationBell } from "./NotificationBell";

export function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();

  const isCurrent = (path: string) => {
    if (path === "/" && location.pathname === "/") return true;
    if (path !== "/" && location.pathname.startsWith(path)) return true;
    return false;
  };

  return (
    <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-border">
      <div className="max-w-page mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <div className="flex items-center gap-6 sm:gap-8">
          <Link to="/" className="flex items-center gap-2.5 group">
            <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-primary-fg font-bold shadow-sm group-hover:scale-105 transition-transform">
              <Shield className="w-5 h-5" />
            </div>
            <span className="text-lg font-bold tracking-tight text-text">HomeVault</span>
          </Link>

          {user && (
            <nav className="flex items-center gap-1 sm:gap-2">
              <Link
                to="/"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  isCurrent("/")
                    ? "bg-primary/10 text-primary"
                    : "text-muted hover:text-text hover:bg-bg"
                }`}
              >
                <LayoutGrid className="w-3.5 h-3.5" />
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
                <Mail className="w-3.5 h-3.5" />
                <span>Service Drafts</span>
              </Link>

              <Link
                to="/settings"
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  isCurrent("/settings")
                    ? "bg-primary/10 text-primary"
                    : "text-muted hover:text-text hover:bg-bg"
                }`}
              >
                <Settings className="w-3.5 h-3.5" />
                <span>Settings</span>
              </Link>
            </nav>
          )}
        </div>

        {user && (
          <div className="flex items-center gap-3">
            <NotificationBell />

            <div className="h-4 w-[1px] bg-border hidden sm:block" />

            <div className="flex items-center gap-2 text-xs text-muted hidden sm:flex">
              <UserIcon className="w-3.5 h-3.5" />
              <span className="font-medium text-text">{user.name}</span>
            </div>

            <button
              onClick={() => logout()}
              title="Log out"
              className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted hover:text-danger hover:border-danger/30 transition-colors"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Log out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
