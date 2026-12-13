import React, { createContext, useContext, useEffect, useRef, useState } from "react";
import { useAuth as useClerkAuth, useUser as useClerkUser } from "@clerk/react";
import { apiFetch, setAuthTokenGetter } from "../../lib/api";
import { queryClient } from "../../lib/queryClient";
import { LoginInput, RegisterInput } from "@homevault/shared";

export const CLERK_PUBLISHABLE_KEY = (
  import.meta.env.VITE_CLERK_PUBLISHABLE_KEY || ""
).trim();
export const isClerkEnabled = Boolean(CLERK_PUBLISHABLE_KEY);

export interface User {
  id: string;
  email: string;
  name: string;
  timezone: string;
}

interface AuthContextType {
  user: User | null;
  isLoading: boolean;
  isClerk: boolean;
  login: (input: LoginInput) => Promise<void>;
  register: (input: RegisterInput) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextType | undefined>(undefined);

function ClerkAuthProvider({ children }: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, getToken, signOut } = useClerkAuth();
  const { user: clerkUser } = useClerkUser();
  const [user, setUser] = useState<User | null>(null);
  const [isSyncing, setIsSyncing] = useState(true);
  const lastClerkIdRef = useRef<string | null>(null);

  useEffect(() => {
    setAuthTokenGetter(() => getToken());
    return () => setAuthTokenGetter(null);
  }, [getToken]);

  useEffect(() => {
    if (!isLoaded) return;

    if (!isSignedIn) {
      if (lastClerkIdRef.current !== null) {
        queryClient.clear();
        lastClerkIdRef.current = null;
      }
      setUser(null);
      setIsSyncing(false);
      return;
    }

    const currentClerkId = clerkUser?.id ?? null;
    if (lastClerkIdRef.current && currentClerkId && lastClerkIdRef.current !== currentClerkId) {
      queryClient.clear();
    }
    if (currentClerkId) {
      lastClerkIdRef.current = currentClerkId;
    }

    let cancelled = false;
    setIsSyncing(true);
    apiFetch<{ user: User }>("/api/auth/me")
      .then((data) => {
        if (!cancelled) setUser(data.user);
      })
      .catch(() => {
        if (!cancelled && clerkUser) {
          // Fallback shape if API unreachable momentarily
          setUser({
            id: clerkUser.id,
            email: clerkUser.primaryEmailAddress?.emailAddress || "",
            name: clerkUser.fullName || clerkUser.firstName || "User",
            timezone: "Asia/Kolkata",
          });
        }
      })
      .finally(() => {
        if (!cancelled) setIsSyncing(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isLoaded, isSignedIn, clerkUser?.id]);

  const login = async () => {
    throw new Error("Managed by Clerk SignIn component");
  };

  const register = async () => {
    throw new Error("Managed by Clerk SignUp component");
  };

  const logout = async () => {
    await signOut();
    queryClient.clear();
    lastClerkIdRef.current = null;
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{
        user,
        isLoading: !isLoaded || isSyncing,
        isClerk: true,
        login,
        register,
        logout,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

function LegacyAuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    apiFetch<{ user: User }>("/api/auth/me")
      .then((data) => setUser(data.user))
      .catch(() => {
        queryClient.clear();
        setUser(null);
      })
      .finally(() => setIsLoading(false));
  }, []);

  const login = async (input: LoginInput) => {
    queryClient.clear();
    const data = await apiFetch<{ user: User }>("/api/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setUser(data.user);
  };

  const register = async (input: RegisterInput) => {
    queryClient.clear();
    const data = await apiFetch<{ user: User }>("/api/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    });
    setUser(data.user);
  };

  const logout = async () => {
    await apiFetch("/api/auth/logout", { method: "POST" });
    queryClient.clear();
    setUser(null);
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, isClerk: false, login, register, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  if (isClerkEnabled) {
    return <ClerkAuthProvider>{children}</ClerkAuthProvider>;
  }
  return <LegacyAuthProvider>{children}</LegacyAuthProvider>;
}

export function useAuth() {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error("useAuth must be used within an AuthProvider");
  }
  return context;
}
