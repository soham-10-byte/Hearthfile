import React, { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { SignIn } from "@clerk/react";
import { ShieldAlert } from "lucide-react";
import { useAuth, isClerkEnabled } from "./AuthContext";
import { ApiError } from "../../lib/api";
import { BrandLockup } from "../../components/BrandLockup";

export function LoginPage() {
  const { login } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  if (isClerkEnabled) {
    return (
      <div className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-bg">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="mb-4">
            <BrandLockup size={32} />
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text">
            Sign in to Hearthfile
          </h1>
          <p className="text-sm text-muted mt-1">Every appliance, on file.</p>
        </div>
        <SignIn
          routing="path"
          path="/login"
          signUpUrl="/register"
          fallbackRedirectUrl="/"
        />
      </div>
    );
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await login({ email, password });
      navigate("/");
    } catch (err) {
      if (err instanceof ApiError) {
        setError(err.message);
      } else {
        setError("Sign in failed. Check your email and password and try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col justify-center items-center px-4 py-12 bg-bg">
      <div className="max-w-md w-full bg-surface border border-border rounded-card p-4 sm:p-6">
        <div className="flex flex-col items-center text-center mb-6">
          <div className="mb-4">
            <BrandLockup size={32} />
          </div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text">
            Sign in to Hearthfile
          </h1>
          <p className="text-sm text-muted mt-1">Every appliance, on file.</p>
        </div>

        {error && (
          <div
            role="alert"
            className="mb-5 p-3 rounded-control bg-expired-bg border border-expired text-expired text-sm font-semibold flex items-center gap-2"
          >
            <ShieldAlert className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="login-email" className="block text-sm font-semibold text-text mb-1.5">
              Email address
            </label>
            <input
              id="login-email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="e.g. priya@example.com"
              className="w-full min-h-[44px] px-3 py-2 rounded-control border border-border-strong bg-surface text-text text-base placeholder:text-muted"
            />
          </div>

          <div>
            <label htmlFor="login-password" className="block text-sm font-semibold text-text mb-1.5">
              Password
            </label>
            <input
              id="login-password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Enter your password"
              className="w-full min-h-[44px] px-3 py-2 rounded-control border border-border-strong bg-surface text-text text-base placeholder:text-muted"
            />
          </div>

          <button
            type="submit"
            disabled={isSubmitting}
            className="w-full min-h-[44px] mt-2 py-2.5 px-4 rounded-control bg-primary hover:bg-primary-hover text-on-primary font-semibold text-base transition-colors duration-150 disabled:opacity-50"
          >
            {isSubmitting ? "Signing in..." : "Sign in"}
          </button>
        </form>

        <div className="mt-6 text-center text-sm text-muted border-t border-border pt-4">
          Don&apos;t have an account?{" "}
          <Link
            to="/register"
            className="inline-flex items-center min-h-[44px] px-1 text-primary font-semibold hover:underline"
          >
            Create an account
          </Link>
        </div>
      </div>
    </div>
  );
}
