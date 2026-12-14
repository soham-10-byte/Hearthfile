import React, { createContext, useCallback, useContext, useState } from "react";

export type PendingAction = "add_appliance" | "upload_document" | null;

interface AppShellContextValue {
  isAssistantOpen: boolean;
  openAssistant: (prompt?: string) => void;
  closeAssistant: () => void;
  externalPrompt: string | null;
  clearExternalPrompt: () => void;
  pendingAction: PendingAction;
  requestAddAppliance: () => void;
  requestUploadDocument: () => void;
  clearPendingAction: () => void;
  searchQuery: string;
  setSearchQuery: (query: string) => void;
}

const AppShellContext = createContext<AppShellContextValue | undefined>(undefined);

export function AppShellProvider({ children }: { children: React.ReactNode }) {
  const [isAssistantOpen, setIsAssistantOpen] = useState(false);
  const [externalPrompt, setExternalPrompt] = useState<string | null>(null);
  const [pendingAction, setPendingAction] = useState<PendingAction>(null);
  const [searchQuery, setSearchQuery] = useState("");

  const openAssistant = useCallback((prompt?: string) => {
    if (prompt && prompt.trim()) {
      setExternalPrompt(prompt.trim());
    }
    setIsAssistantOpen(true);
  }, []);

  const closeAssistant = useCallback(() => {
    setIsAssistantOpen(false);
  }, []);

  const clearExternalPrompt = useCallback(() => {
    setExternalPrompt(null);
  }, []);

  const requestAddAppliance = useCallback(() => {
    setPendingAction("add_appliance");
  }, []);

  const requestUploadDocument = useCallback(() => {
    setPendingAction("upload_document");
  }, []);

  const clearPendingAction = useCallback(() => {
    setPendingAction(null);
  }, []);

  return (
    <AppShellContext.Provider
      value={{
        isAssistantOpen,
        openAssistant,
        closeAssistant,
        externalPrompt,
        clearExternalPrompt,
        pendingAction,
        requestAddAppliance,
        requestUploadDocument,
        clearPendingAction,
        searchQuery,
        setSearchQuery,
      }}
    >
      {children}
    </AppShellContext.Provider>
  );
}

export function useAppShell(): AppShellContextValue {
  const ctx = useContext(AppShellContext);
  if (!ctx) {
    throw new Error("useAppShell must be used within an AppShellProvider");
  }
  return ctx;
}
