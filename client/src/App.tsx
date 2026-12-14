import React from "react";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { QueryClientProvider, useQuery } from "@tanstack/react-query";
import { ApplianceDTO } from "@homevault/shared";
import { queryClient } from "./lib/queryClient";
import { apiFetch } from "./lib/api";
import { AppShellProvider, useAppShell } from "./lib/appShell";
import { ToastProvider } from "./components/Toast";
import { AuthProvider, useAuth } from "./features/auth/AuthContext";
import { Navbar } from "./components/Navbar";
import { HomeAssistantChat } from "./features/chat/HomeAssistantChat";
import { LoginPage } from "./features/auth/LoginPage";
import { RegisterPage } from "./features/auth/RegisterPage";
import { DashboardPage } from "./features/appliances/DashboardPage";
import { ApplianceDetailPage } from "./features/appliances/ApplianceDetailPage";
import { ExtractionReviewPage } from "./features/documents/ExtractionReviewPage";
import { DraftsPage } from "./features/drafts/DraftsPage";
import { SettingsPage } from "./features/settings/SettingsPage";
import { LlmUsagePage } from "./features/admin/LlmUsagePage";
import { NotificationsPage } from "./features/notifications/NotificationsPage";

// Shared queryClient imported from ./lib/queryClient so auth transitions clear user cache.

interface ApplianceListResponse {
  items: ApplianceDTO[];
}

function GlobalAssistantDrawer() {
  const {
    isAssistantOpen,
    openAssistant,
    closeAssistant,
    externalPrompt,
    clearExternalPrompt,
  } = useAppShell();

  const { data } = useQuery<ApplianceListResponse>({
    queryKey: ["appliances", "", "", "", "soonest_expiry"],
    queryFn: () => apiFetch("/api/appliances?sort=soonest_expiry"),
  });

  return (
    <HomeAssistantChat
      appliances={data?.items || []}
      isOpen={isAssistantOpen}
      onOpenChange={(open) => (open ? openAssistant() : closeAssistant())}
      externalPrompt={externalPrompt}
      onExternalPromptConsumed={clearExternalPrompt}
    />
  );
}

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <div
          role="status"
          aria-label="Loading"
          className="w-8 h-8 rounded-pill border-2 border-primary border-t-transparent animate-spin"
        />
      </div>
    );
  }

  if (!user) {
    return <Navigate to="/login" replace />;
  }

  return (
    <div className="min-h-screen bg-bg text-text overflow-x-clip">
      <Navbar />
      <main className="sm:pl-[240px] pb-20 sm:pb-0 min-h-screen">{children}</main>
      <GlobalAssistantDrawer />
    </div>
  );
}

function PublicRoute({ children }: { children: React.ReactNode }) {
  const { user, isLoading } = useAuth();

  if (isLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-bg">
        <div
          role="status"
          aria-label="Loading"
          className="w-8 h-8 rounded-pill border-2 border-primary border-t-transparent animate-spin"
        />
      </div>
    );
  }

  if (user) {
    return <Navigate to="/" replace />;
  }

  return <>{children}</>;
}

export function App() {
  return (
    <QueryClientProvider client={queryClient}>
      <ToastProvider>
        <AppShellProvider>
          <AuthProvider>
            <BrowserRouter>
              <Routes>
                <Route
                  path="/login/*"
                  element={
                    <PublicRoute>
                      <LoginPage />
                    </PublicRoute>
                  }
                />
                <Route
                  path="/register/*"
                  element={
                    <PublicRoute>
                      <RegisterPage />
                    </PublicRoute>
                  }
                />
                <Route
                  path="/"
                  element={
                    <ProtectedRoute>
                      <DashboardPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/appliances/:id"
                  element={
                    <ProtectedRoute>
                      <ApplianceDetailPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/appliances/:id/chat"
                  element={
                    <ProtectedRoute>
                      <ApplianceDetailPage initialTab="chat" />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/notifications"
                  element={
                    <ProtectedRoute>
                      <NotificationsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/documents/:id/review"
                  element={
                    <ProtectedRoute>
                      <ExtractionReviewPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/drafts"
                  element={
                    <ProtectedRoute>
                      <DraftsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/settings"
                  element={
                    <ProtectedRoute>
                      <SettingsPage />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/llm-usage"
                  element={
                    <ProtectedRoute>
                      <LlmUsagePage />
                    </ProtectedRoute>
                  }
                />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </AuthProvider>
        </AppShellProvider>
      </ToastProvider>
    </QueryClientProvider>
  );
}
