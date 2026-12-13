import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { useAuth } from "../auth/AuthContext";
import {
  Mail,
  Send,
  Trash2,
  CheckCircle2,
  Clock,
  Paperclip,
  FileText,
  AlertCircle,
  Save,
  ShieldAlert,
} from "lucide-react";
import { apiFetch } from "../../lib/api";

interface DraftItem {
  id: string;
  applianceId: string;
  applianceName?: string;
  brand?: string;
  model?: string;
  serialNumber?: string;
  recipientEmail: string;
  subject: string;
  body: string;
  issueDescription: string;
  status: "draft" | "sent";
  sentAt?: string | null;
  createdAt: string;
  updatedAt: string;
}

export function DraftsPage() {
  const { user } = useAuth();
  const queryClient = useQueryClient();
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);

  // Form edit states
  const [recipientEmail, setRecipientEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);

  // Clear local draft editor state when authenticated user changes
  useEffect(() => {
    setSelectedDraftId(null);
    setRecipientEmail("");
    setSubject("");
    setBody("");
    setStatusMessage(null);
    setConfirmSendOpen(false);
  }, [user?.id]);

  // Fetch all drafts
  const { data, isLoading } = useQuery<{ drafts: DraftItem[] }>({
    queryKey: ["drafts", user?.id],
    queryFn: () => apiFetch("/api/drafts"),
    enabled: Boolean(user?.id),
  });

  const drafts = data?.drafts || [];

  // When selecting draft, initialize form fields
  const handleSelectDraft = (draft: DraftItem) => {
    setSelectedDraftId(draft.id);
    setRecipientEmail(draft.recipientEmail || "");
    setSubject(draft.subject);
    setBody(draft.body);
    setStatusMessage(null);
    setConfirmSendOpen(false);
  };

  const selectedDraft = drafts.find((d) => d.id === selectedDraftId) || drafts[0] || null;

  // Auto-select first draft when none is selected cleanly after render
  useEffect(() => {
    if (selectedDraft && selectedDraftId === null) {
      handleSelectDraft(selectedDraft);
    }
  }, [selectedDraft, selectedDraftId]);

  // Update draft mutation
  const updateMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/drafts/${selectedDraft?.id}`, {
        method: "PATCH",
        body: JSON.stringify({ recipientEmail, subject, body }),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
      setStatusMessage({ type: "success", text: "Draft changes saved successfully." });
    },
    onError: (err: any) => {
      setStatusMessage({ type: "error", text: err?.message || "Failed to save draft." });
    },
  });

  // Delete draft mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/drafts/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
      setSelectedDraftId(null);
    },
  });

  // Approve & Send mutation (Human approval per Rule E8)
  const sendMutation = useMutation({
    mutationFn: () =>
      apiFetch(`/api/drafts/${selectedDraft?.id}/send`, {
        method: "POST",
      }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
      setConfirmSendOpen(false);
      setStatusMessage({
        type: "success",
        text: `Service request successfully dispatched to ${res.recipient || "service center"}.`,
      });
    },
    onError: (err: any) => {
      setStatusMessage({ type: "error", text: err?.message || "Failed to send email." });
      setConfirmSendOpen(false);
    },
  });

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-8">
      {/* Header */}
      <div className="mb-6">
        <h1 className="text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
          <Mail className="w-6 h-6 text-primary" />
          <span>Service Request Drafts</span>
        </h1>
        <p className="text-xs text-muted mt-1">
          Review, customize, and dispatch manufacturer warranty claims. HomeVault never sends emails without your explicit approval (Rule E8).
        </p>
      </div>

      {isLoading ? (
        <div className="h-64 flex items-center justify-center text-xs text-muted">
          Loading drafts...
        </div>
      ) : drafts.length === 0 ? (
        <div className="bg-surface rounded-xl border border-border p-12 text-center max-w-md mx-auto">
          <Mail className="w-12 h-12 text-muted/40 mx-auto mb-3" />
          <h3 className="text-sm font-bold text-text">No Service Drafts Yet</h3>
          <p className="text-xs text-muted mt-1 leading-relaxed">
            When you ask the assistant to help with a broken appliance, or accept a warranty reminder tip, an email draft will be created here for your review.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Draft List Sidebar */}
          <div className="md:col-span-4 bg-surface rounded-xl border border-border overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-bg/50">
              <span className="text-xs font-bold text-text uppercase tracking-wider">
                All Drafts ({drafts.length})
              </span>
            </div>

            <div className="divide-y divide-border/60 max-h-[600px] overflow-y-auto">
              {drafts.map((draft) => {
                const isSelected = selectedDraft?.id === draft.id;
                return (
                  <button
                    key={draft.id}
                    onClick={() => handleSelectDraft(draft)}
                    className={`w-full text-left p-3.5 transition-colors flex flex-col gap-1.5 ${
                      isSelected ? "bg-primary/10 border-l-4 border-primary" : "hover:bg-bg"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-xs font-bold text-text truncate">
                        {draft.applianceName || "Appliance"}
                      </span>
                      {draft.status === "sent" ? (
                        <span className="px-2 py-0.5 rounded-full bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 text-[10px] font-semibold flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-3 h-3" />
                          <span>Sent</span>
                        </span>
                      ) : (
                        <span className="px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-600 dark:text-amber-400 text-[10px] font-semibold flex items-center gap-1 shrink-0">
                          <Clock className="w-3 h-3" />
                          <span>Draft</span>
                        </span>
                      )}
                    </div>

                    <p className="text-[11px] text-muted line-clamp-2 leading-relaxed">
                      {draft.subject}
                    </p>

                    <span className="text-[10px] text-muted/70">
                      {new Date(draft.updatedAt).toLocaleDateString(undefined, {
                        month: "short",
                        day: "numeric",
                        year: "numeric",
                      })}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Draft Detail / Editor */}
          {selectedDraft && (
            <div className="md:col-span-8 bg-surface rounded-xl border border-border overflow-hidden shadow-sm">
              <div className="px-6 py-4 border-b border-border bg-bg/40 flex items-center justify-between">
                <div>
                  <h3 className="text-sm font-bold text-text">
                    {selectedDraft.applianceName}
                  </h3>
                  <p className="text-[11px] text-muted mt-0.5">
                    {selectedDraft.brand || ""} {selectedDraft.model ? `• Model: ${selectedDraft.model}` : ""}{" "}
                    {selectedDraft.serialNumber ? `• S/N: ${selectedDraft.serialNumber}` : ""}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  {selectedDraft.status === "draft" && (
                    <button
                      onClick={() => {
                        if (confirm("Are you sure you want to delete this draft?")) {
                          deleteMutation.mutate(selectedDraft.id);
                        }
                      }}
                      className="p-2 rounded-lg border border-border text-muted hover:text-danger hover:border-danger/30 transition-colors"
                      title="Delete draft"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              {/* Status Alert Banner */}
              {statusMessage && (
                <div
                  className={`p-3 mx-6 mt-4 rounded-lg text-xs font-medium flex items-center gap-2 ${
                    statusMessage.type === "success"
                      ? "bg-emerald-500/10 border border-emerald-500/30 text-emerald-600"
                      : "bg-danger/10 border border-danger/30 text-danger"
                  }`}
                >
                  {statusMessage.type === "success" ? (
                    <CheckCircle2 className="w-4 h-4 shrink-0" />
                  ) : (
                    <AlertCircle className="w-4 h-4 shrink-0" />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}

              {/* Form Fields */}
              <div className="p-6 space-y-4">
                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Manufacturer Support Email
                  </label>
                  <input
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    disabled={selectedDraft.status === "sent"}
                    placeholder="e.g. serviceindia@lge.com or support@brand.com"
                    className="w-full px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-text placeholder:text-muted/60 focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-75"
                  />
                  <p className="text-[11px] text-muted mt-1">
                    Pre-filled from brand service directory or custom email.
                  </p>
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Subject Line
                  </label>
                  <input
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    disabled={selectedDraft.status === "sent"}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-text focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-75"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-text mb-1">
                    Email Body
                  </label>
                  <textarea
                    rows={12}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    disabled={selectedDraft.status === "sent"}
                    className="w-full px-3.5 py-2.5 rounded-lg bg-bg border border-border text-xs text-text font-mono leading-relaxed focus:outline-none focus:ring-1 focus:ring-primary disabled:opacity-75 resize-y"
                  />
                </div>

                {/* Attached Invoice Callout */}
                <div className="p-3.5 rounded-lg border border-border bg-bg/60 flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <Paperclip className="w-4 h-4 text-primary" />
                    <div>
                      <span className="text-xs font-semibold text-text block">
                        Purchase Invoice Attachment
                      </span>
                      <span className="text-[11px] text-muted">
                        Automatically attached from your uploaded appliance documents.
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-medium text-primary flex items-center gap-1">
                    <FileText className="w-3.5 h-3.5" />
                    <span>Included</span>
                  </span>
                </div>

                {/* Action Buttons */}
                {selectedDraft.status === "draft" ? (
                  <div className="pt-4 border-t border-border flex flex-col sm:flex-row items-center justify-between gap-3">
                    <button
                      type="button"
                      onClick={() => updateMutation.mutate()}
                      disabled={updateMutation.isPending}
                      className="w-full sm:w-auto px-4 py-2.5 rounded-lg border border-border hover:bg-bg text-xs font-semibold text-text transition-colors flex items-center justify-center gap-1.5"
                    >
                      <Save className="w-3.5 h-3.5" />
                      <span>{updateMutation.isPending ? "Saving..." : "Save Draft Changes"}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setConfirmSendOpen(true)}
                      className="w-full sm:w-auto px-5 py-2.5 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-colors shadow-sm flex items-center justify-center gap-2"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Approve & Send Email</span>
                    </button>
                  </div>
                ) : (
                  <div className="pt-4 border-t border-border flex items-center gap-2 text-xs text-emerald-600 font-medium">
                    <CheckCircle2 className="w-4 h-4" />
                    <span>
                      This service request email was approved and sent on{" "}
                      {selectedDraft.sentAt ? new Date(selectedDraft.sentAt).toLocaleString() : "recently"}.
                    </span>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal (Rule E8 & FR-10: Human approval gate) */}
      {confirmSendOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="bg-surface border border-border rounded-xl max-w-md w-full p-6 shadow-2xl animate-in fade-in zoom-in-95">
            <div className="flex items-center gap-3 text-amber-600 mb-3">
              <div className="w-10 h-10 rounded-full bg-amber-500/10 flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" />
              </div>
              <h3 className="text-base font-bold text-text">Confirm Email Dispatch</h3>
            </div>

            <p className="text-xs text-muted leading-relaxed mb-4">
              You are about to dispatch this service request to:
              <br />
              <strong className="text-text font-mono text-[11px]">{recipientEmail || "Unknown"}</strong>
              <br />
              <br />
              Your purchase invoice will be attached automatically. Once sent, the draft cannot be edited.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSendOpen(false)}
                className="px-4 py-2 rounded-lg border border-border text-xs font-semibold text-muted hover:text-text hover:bg-bg transition-colors"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => sendMutation.mutate()}
                disabled={sendMutation.isPending || !recipientEmail.trim()}
                className="px-4 py-2 rounded-lg bg-primary hover:bg-primary/90 text-white text-xs font-bold transition-colors flex items-center gap-1.5 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{sendMutation.isPending ? "Sending..." : "Yes, Send Email"}</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
