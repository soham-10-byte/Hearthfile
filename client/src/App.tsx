import { ShieldCheck, FileText, Bot, Bell } from "lucide-react";

export function App() {
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6 text-center">
      <header className="max-w-page w-full flex items-center justify-between py-4 border-b border-border mb-12">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-lg bg-primary flex items-center justify-center text-primary-fg font-bold">
            HV
          </div>
          <span className="text-xl font-bold tracking-tight">HomeVault</span>
        </div>
        <div className="text-sm text-muted">Phase 0 Initialized</div>
      </header>

      <main className="max-w-2xl bg-surface p-8 rounded-xl border border-border shadow-sm flex flex-col items-center gap-6">
        <div className="w-14 h-14 rounded-full bg-primary/10 flex items-center justify-center text-primary">
          <ShieldCheck className="w-7 h-7" />
        </div>
        <div>
          <h1 className="text-2xl font-bold tracking-tight mb-2">Household Bills & Warranty Vault</h1>
          <p className="text-muted leading-relaxed">
            Privacy-first appliance storage, AI extraction with human review, strict grounded manual Q&A, and proactive warranty tracking.
          </p>
        </div>

        <div className="grid grid-cols-3 gap-4 w-full pt-4 border-t border-border text-sm">
          <div className="flex flex-col items-center gap-1.5 p-3 rounded-lg bg-bg">
            <FileText className="w-5 h-5 text-primary" />
            <span className="font-medium">10s Retrieval</span>
            <span className="text-xs text-muted">Bills & warranties</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 p-3 rounded-lg bg-bg">
            <Bot className="w-5 h-5 text-info" />
            <span className="font-medium">Grounded RAG</span>
            <span className="text-xs text-muted">Manual citations</span>
          </div>
          <div className="flex flex-col items-center gap-1.5 p-3 rounded-lg bg-bg">
            <Bell className="w-5 h-5 text-warning" />
            <span className="font-medium">Proactive Alerts</span>
            <span className="text-xs text-muted">30, 7, 1 days</span>
          </div>
        </div>
      </main>

      <footer className="mt-12 text-xs text-muted">
        HomeVault · Strict Tenant Isolation · Modular Monolith
      </footer>
    </div>
  );
}
