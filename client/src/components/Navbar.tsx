import { Link } from "react-router-dom";
import { Shield, LogOut, User as UserIcon } from "lucide-react";
import { useAuth } from "../features/auth/AuthContext";

export function Navbar() {
  const { user, logout } = useAuth();

  return (
    <header className="sticky top-0 z-30 bg-surface/90 backdrop-blur-md border-b border-border">
      <div className="max-w-page mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        <Link to="/" className="flex items-center gap-2.5 group">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-primary-fg font-bold shadow-sm group-hover:scale-105 transition-transform">
            <Shield className="w-5 h-5" />
          </div>
          <span className="text-lg font-bold tracking-tight text-text">HomeVault</span>
        </Link>

        {user && (
          <div className="flex items-center gap-4">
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
              <span>Log out</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
