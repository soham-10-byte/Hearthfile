import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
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
  Copy,
  ExternalLink,
  AlertTriangle,
} from "lucide-react";
import { ApplianceDTO } from "@homevault/shared";
import { apiFetch } from "../../lib/api";
import { formatHearthDate } from "../../lib/format";
import { useToast } from "../../components/Toast";
import { ListRowSkeleton } from "../../components/Skeleton";
import { WarrantyBadge } from "../../components/WarrantyBadge";
import { useAuth } from "../auth/AuthContext";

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
  const { showToast } = useToast();
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(null);

  // Form edit states
  const [recipientEmail, setRecipientEmail] = useState("");
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [statusMessage, setStatusMessage] = useState<{ type: "success" | "error"; text: string } | null>(null);
  const [confirmSendOpen, setConfirmSendOpen] = useState(false);
  const [confirmDeleteOpen, setConfirmDeleteOpen] = useState(false);

  // Clear local draft editor state when authenticated user changes
  useEffect(() => {
    setSelectedDraftId(null);
    setRecipientEmail("");
    setSubject("");
    setBody("");
    setStatusMessage(null);
    setConfirmSendOpen(false);
    setConfirmDeleteOpen(false);
  }, [user?.id]);

  // Fetch all drafts
  const { data, isLoading, isError, refetch } = useQuery<{ drafts: DraftItem[] }>({
    queryKey: ["drafts", user?.id],
    queryFn: () => apiFetch("/api/drafts"),
    enabled: Boolean(user?.id),
  });

  const drafts = data?.drafts || [];

  const handleSelectDraft = (draft: DraftItem) => {
    setSelectedDraftId(draft.id);
    setRecipientEmail(draft.recipientEmail || "");
    setSubject(draft.subject);
    setBody(draft.body);
    setStatusMessage(null);
    setConfirmSendOpen(false);
    setConfirmDeleteOpen(false);
  };

  const selectedDraft = drafts.find((d) => d.id === selectedDraftId) || drafts[0] || null;

  // Fetch appliance record for selected draft to get purchase date & warranty status
  const { data: applianceData } = useQuery<{ appliance: ApplianceDTO }>({
    queryKey: ["appliance", selectedDraft?.applianceId],
    queryFn: () => apiFetch(`/api/appliances/${selectedDraft?.applianceId}`),
    enabled: Boolean(selectedDraft?.applianceId),
  });

  const appliance = applianceData?.appliance;

  // Auto-select first draft when none is selected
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
      setStatusMessage({ type: "success", text: "Draft saved." });
      showToast("Draft saved", "success");
    },
    onError: (err: unknown) => {
      const msg = (err as { message?: string })?.message || "Couldn't save the draft. Try again.";
      setStatusMessage({ type: "error", text: msg });
      showToast(msg, "error");
    },
  });

  // Delete draft mutation
  const deleteMutation = useMutation({
    mutationFn: (id: string) => apiFetch(`/api/drafts/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
      setSelectedDraftId(null);
      setConfirmDeleteOpen(false);
      showToast("Draft deleted", "info");
    },
    onError: (err: unknown) => {
      const msg = (err as { message?: string })?.message || "Couldn't delete the draft. Try again.";
      setStatusMessage({ type: "error", text: msg });
      setConfirmDeleteOpen(false);
      showToast(msg, "error");
    },
  });

  // Approve & Send mutation (Human-in-the-loop approval gate)
  const sendMutation = useMutation({
    mutationFn: () =>
      apiFetch<{ recipient?: string }>(`/api/drafts/${selectedDraft?.id}/send`, {
        method: "POST",
      }),
    onSuccess: (res: { recipient?: string }) => {
      queryClient.invalidateQueries({ queryKey: ["drafts"] });
      setConfirmSendOpen(false);
      const text = `Service request sent to ${res.recipient || "manufacturer support"}.`;
      setStatusMessage({ type: "success", text });
      showToast("Service request sent", "success");
    },
    onError: (err: unknown) => {
      const msg = (err as { message?: string })?.message || "Couldn't send the email. Check the recipient and try again.";
      setStatusMessage({ type: "error", text: msg });
      setConfirmSendOpen(false);
      showToast(msg, "error");
    },
  });

  const handleCopyDraft = async () => {
    const content = `Subject: ${subject}\n\n${body}`;
    try {
      await navigator.clipboard.writeText(content);
      showToast("Draft copied", "success");
    } catch {
      showToast("Couldn't copy draft. Copy it manually from the fields below.", "error");
    }
  };

  const mailtoHref = `mailto:${encodeURIComponent(recipientEmail.trim())}?subject=${encodeURIComponent(
    subject
  )}&body=${encodeURIComponent(body)}`;

  const resolvedModel = appliance?.model || selectedDraft?.model || "";
  const resolvedSerial = appliance?.serialNumber || selectedDraft?.serialNumber || "";
  const resolvedPurchaseDate = appliance?.purchase?.date || "";

  const missingFields: string[] = [];
  if (!recipientEmail.trim()) missingFields.push("Recipient email");
  if (!resolvedModel.trim()) missingFields.push("Model number");
  if (!resolvedSerial.trim()) missingFields.push("Serial number");
  if (!resolvedPurchaseDate.trim()) missingFields.push("Purchase date");

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8 space-y-6">
      {/* Header */}
      <div>
        <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text flex items-center gap-2.5">
          <Mail className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Service requests</span>
        </h1>
        <p className="text-sm text-muted mt-1 max-w-[70ch]">
          Review, edit, or copy manufacturer warranty claims. Hearthfile never sends emails without your explicit approval.
        </p>
      </div>

      {isLoading ? (
        <ListRowSkeleton rows={4} />
      ) : isError ? (
        <div className="bg-surface rounded-card border border-border p-4 sm:p-6 text-center space-y-3">
          <AlertCircle className="w-5 h-5 text-expired mx-auto" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-base font-bold text-text">Couldn&apos;t load service requests</h2>
          <p className="text-sm text-muted">
            Check your connection and try loading your drafts again.
          </p>
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-[44px] px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
          >
            Try again
          </button>
        </div>
      ) : drafts.length === 0 ? (
        <div className="bg-surface rounded-card border border-border p-6 sm:p-10 text-center max-w-md mx-auto space-y-3">
          <Mail className="w-5 h-5 text-muted mx-auto" strokeWidth={1.75} aria-hidden="true" />
          <h2 className="text-base font-bold text-text">No service requests yet</h2>
          <p className="text-sm text-muted leading-relaxed">
            Ask Hearthfile to help with a faulty appliance, or start a draft from an appliance&apos;s page.
          </p>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
          >
            View appliances
          </Link>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-start">
          {/* Draft List Sidebar */}
          <div className="md:col-span-4 bg-surface rounded-card border border-border overflow-hidden">
            <div className="px-4 py-3 border-b border-border bg-surface-sunken">
              <span className="text-xs font-bold text-text uppercase tracking-wider tabular-nums">
                All drafts ({drafts.length})
              </span>
            </div>

            <div className="divide-y divide-border max-h-[600px] overflow-y-auto">
              {drafts.map((draft) => {
                const isSelected = selectedDraft?.id === draft.id;
                return (
                  <button
                    key={draft.id}
                    type="button"
                    onClick={() => handleSelectDraft(draft)}
                    className={`w-full min-h-[44px] text-left p-4 transition-colors duration-150 flex flex-col gap-1.5 ${
                      isSelected
                        ? "bg-surface-sunken border-l-4 border-primary"
                        : "hover:bg-bg"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-bold text-text truncate">
                        {draft.applianceName || "Appliance"}
                      </span>
                      {draft.status === "sent" ? (
                        <span className="px-2.5 py-0.5 rounded-pill bg-covered-bg text-covered text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                          <CheckCircle2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Sent</span>
                        </span>
                      ) : (
                        <span className="px-2.5 py-0.5 rounded-pill bg-expiring-bg text-expiring text-xs font-semibold inline-flex items-center gap-1 shrink-0">
                          <Clock className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                          <span>Draft</span>
                        </span>
                      )}
                    </div>

                    <p className="text-xs text-muted line-clamp-2 leading-relaxed">
                      {draft.subject}
                    </p>

                    <span className="text-xs text-muted tabular-nums">
                      {formatHearthDate(draft.updatedAt)}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Draft Detail / Editor */}
          {selectedDraft && (
            <div className="md:col-span-8 bg-surface rounded-card border border-border overflow-hidden">
              <div className="p-4 sm:p-6 border-b border-border bg-surface-sunken flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-bold text-text">
                      {selectedDraft.applianceName || "Appliance"}
                    </h2>
                    {appliance && (
                      <WarrantyBadge
                        status={appliance.warrantyStatus}
                        daysRemaining={appliance.daysRemaining}
                      />
                    )}
                  </div>
                  <p className="text-xs text-muted tabular-nums">
                    {selectedDraft.brand ? `${selectedDraft.brand} · ` : ""}
                    Model: {resolvedModel || "Missing"} · Serial: {resolvedSerial || "Missing"} · Purchased:{" "}
                    {resolvedPurchaseDate ? formatHearthDate(resolvedPurchaseDate) : "Missing"}
                  </p>
                </div>

                {selectedDraft.status === "draft" && (
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteOpen(true)}
                    className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control border border-border-strong bg-surface text-muted hover:text-expired hover:bg-expired-bg transition-colors duration-150"
                    title="Delete draft"
                    aria-label="Delete draft"
                  >
                    <Trash2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                  </button>
                )}
              </div>

              {/* Missing Fields Flag */}
              {missingFields.length > 0 && (
                <div
                  role="note"
                  className="mx-4 sm:mx-6 mt-4 p-3.5 rounded-control bg-expiring-bg border border-border-strong text-expiring text-xs space-y-1"
                >
                  <div className="flex items-center gap-2 font-bold">
                    <AlertTriangle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Missing details before sending: {missingFields.join(", ")}</span>
                  </div>
                  <p className="text-text">
                    Add missing appliance details on the{" "}
                    <Link
                      to={`/appliances/${selectedDraft.applianceId}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      appliance page
                    </Link>{" "}
                    or enter the recipient email below.
                  </p>
                </div>
              )}

              {/* Status Alert Banner */}
              {statusMessage && (
                <div
                  role="status"
                  className={`p-3.5 mx-4 sm:mx-6 mt-4 rounded-control text-xs font-semibold flex items-center gap-2 border ${
                    statusMessage.type === "success"
                      ? "bg-covered-bg border-border text-covered"
                      : "bg-expired-bg border-border text-expired"
                  }`}
                >
                  {statusMessage.type === "success" ? (
                    <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>{statusMessage.text}</span>
                </div>
              )}

              {/* Form Fields */}
              <div className="p-4 sm:p-6 space-y-4">
                <div>
                  <label
                    htmlFor="draft-recipient"
                    className="block text-sm font-semibold text-text mb-1.5"
                  >
                    Manufacturer support email
                  </label>
                  <input
                    id="draft-recipient"
                    type="email"
                    value={recipientEmail}
                    onChange={(e) => setRecipientEmail(e.target.value)}
                    disabled={selectedDraft.status === "sent"}
                    placeholder="e.g. support@brand.com"
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-control bg-surface border border-border-strong text-base text-text placeholder:text-muted disabled:opacity-75"
                  />
                  {!recipientEmail.trim() && (
                    <p className="text-xs text-expiring font-semibold mt-1 flex items-center gap-1.5">
                      <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>Add a support email address before sending.</span>
                    </p>
                  )}
                </div>

                <div>
                  <label
                    htmlFor="draft-subject"
                    className="block text-sm font-semibold text-text mb-1.5"
                  >
                    Subject
                  </label>
                  <input
                    id="draft-subject"
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    disabled={selectedDraft.status === "sent"}
                    className="w-full min-h-[44px] px-3.5 py-2 rounded-control bg-surface border border-border-strong text-base text-text disabled:opacity-75"
                  />
                </div>

                <div>
                  <label
                    htmlFor="draft-body"
                    className="block text-sm font-semibold text-text mb-1.5"
                  >
                    Message body
                  </label>
                  <textarea
                    id="draft-body"
                    rows={11}
                    value={body}
                    onChange={(e) => setBody(e.target.value)}
                    disabled={selectedDraft.status === "sent"}
                    className="w-full px-3.5 py-2.5 rounded-control bg-surface border border-border-strong text-base text-text leading-relaxed disabled:opacity-75 resize-y"
                  />
                </div>

                {/* Attached Invoice Callout */}
                <div className="p-3.5 rounded-control border border-border bg-bg flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Paperclip className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <div className="min-w-0">
                      <span className="text-sm font-semibold text-text block">
                        Purchase receipt attachment
                      </span>
                      <span className="text-xs text-muted">
                        Attached automatically when sent through Hearthfile.
                      </span>
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-primary inline-flex items-center gap-1 shrink-0">
                    <FileText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                    <span>Included</span>
                  </span>
                </div>

                {/* Action Buttons */}
                <div className="pt-4 border-t border-border flex flex-wrap items-center justify-between gap-3">
                  <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                    <button
                      type="button"
                      onClick={handleCopyDraft}
                      className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-sm font-semibold text-text transition-colors duration-150 inline-flex items-center justify-center gap-2"
                    >
                      <Copy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Copy draft</span>
                    </button>

                    <a
                      href={mailtoHref}
                      className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-sm font-semibold text-text transition-colors duration-150 inline-flex items-center justify-center gap-2"
                    >
                      <ExternalLink className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      <span>Open in email</span>
                    </a>
                  </div>

                  {selectedDraft.status === "draft" ? (
                    <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto justify-end">
                      <button
                        type="button"
                        onClick={() => updateMutation.mutate()}
                        disabled={updateMutation.isPending}
                        className="min-h-[44px] flex-1 sm:flex-none px-4 py-2 rounded-control border border-border-strong bg-surface hover:bg-surface-sunken text-sm font-semibold text-text transition-colors duration-150 inline-flex items-center justify-center gap-2"
                      >
                        <Save className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                        <span>{updateMutation.isPending ? "Saving..." : "Save draft"}</span>
                      </button>

                      <button
                        type="button"
                        onClick={() => setConfirmSendOpen(true)}
                        className="min-h-[44px] flex-1 sm:flex-none px-5 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150 inline-flex items-center justify-center gap-2"
                      >
                        <Send className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                        <span>Approve &amp; send</span>
                      </button>
                    </div>
                  ) : (
                    <div className="flex items-center gap-2 text-xs text-covered font-semibold tabular-nums">
                      <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      <span>
                        Approved and sent{" "}
                        {selectedDraft.sentAt ? formatHearthDate(selectedDraft.sentAt) : "recently"}.
                      </span>
                    </div>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* Confirmation Modal for Sending */}
      {confirmSendOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-send-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-border rounded-card max-w-md w-full p-4 sm:p-6 shadow-overlay space-y-4">
            <div className="flex items-center gap-3 text-expiring">
              <div className="w-10 h-10 rounded-pill bg-expiring-bg flex items-center justify-center shrink-0">
                <ShieldAlert className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h3 id="confirm-send-title" className="text-lg font-bold text-text">
                Approve &amp; send email
              </h3>
            </div>

            <p className="text-sm text-muted leading-relaxed">
              Send this service request to{" "}
              <strong className="text-text font-semibold break-all">
                {recipientEmail || "No recipient set"}
              </strong>
              ? Your uploaded receipt will be attached automatically, and the draft will be locked after sending.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmSendOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => sendMutation.mutate()}
                disabled={sendMutation.isPending || !recipientEmail.trim()}
                className="min-h-[44px] px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150 inline-flex items-center gap-2 disabled:opacity-50"
              >
                <Send className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <span>{sendMutation.isPending ? "Sending..." : "Approve & send"}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Confirmation Modal for Deleting Draft */}
      {confirmDeleteOpen && selectedDraft && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="confirm-delete-draft-title"
          className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
        >
          <div className="bg-surface border border-border rounded-card max-w-md w-full p-4 sm:p-6 shadow-overlay space-y-4">
            <div className="flex items-center gap-3 text-expired">
              <div className="w-10 h-10 rounded-pill bg-expired-bg flex items-center justify-center shrink-0">
                <Trash2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </div>
              <h3 id="confirm-delete-draft-title" className="text-lg font-bold text-text">
                Delete this draft?
              </h3>
            </div>

            <p className="text-sm text-muted leading-relaxed">
              This removes the draft for {selectedDraft.applianceName || "this appliance"}. You can start a new draft anytime.
            </p>

            <div className="flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmDeleteOpen(false)}
                className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
              >
                Cancel
              </button>

              <button
                type="button"
                onClick={() => deleteMutation.mutate(selectedDraft.id)}
                disabled={deleteMutation.isPending}
                className="min-h-[44px] px-4 py-2 rounded-control bg-expired text-on-primary text-sm font-semibold transition-colors duration-150 disabled:opacity-50"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete draft"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
