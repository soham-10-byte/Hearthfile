import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  Banknote,
  Copy,
  Check,
  Edit2,
  Trash2,
  FileText,
  MessageSquareText,
  ClipboardList,
  Download,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Mail,
  BellOff,
  Bell,
  UploadCloud,
  Send,
} from "lucide-react";
import { ApplianceDTO, UpdateApplianceInput, DocumentKind } from "@homevault/shared";
import { apiFetch } from "../../lib/api";
import { formatHearthDate, formatCurrency } from "../../lib/format";
import { useAppShell } from "../../lib/appShell";
import { useToast } from "../../components/Toast";
import { WarrantyBadge } from "../../components/WarrantyBadge";
import { CoverageLine } from "../../components/CoverageLine";
import { DetailSkeleton } from "../../components/Skeleton";
import { getCategoryIcon } from "../../components/ApplianceCard";
import { ApplianceFormModal } from "./ApplianceFormModal";
import { UploadDropzone } from "../../components/UploadDropzone";
import { ApplianceChat } from "../chat/ApplianceChat";

interface DocumentItem {
  id: string;
  userId: string;
  applianceId: string | null;
  kind: DocumentKind;
  originalName: string;
  mimeType: string;
  sizeBytes: number;
  status: string;
  failure?: { step: string; message: string } | null;
  createdAt: string;
}

interface ApplianceDetailPageProps {
  initialTab?: "overview" | "documents" | "chat";
}

function formatCategoryLabel(category: string): string {
  const spaced = category.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function ApplianceDetailPage({ initialTab = "overview" }: ApplianceDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { openAssistant } = useAppShell();
  const { showToast } = useToast();

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "documents" | "chat">(initialTab);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);
  const [docToDelete, setDocToDelete] = useState<DocumentItem | null>(null);
  const [manualQuery, setManualQuery] = useState("");
  const [manualSearchSubmitted, setManualSearchSubmitted] = useState("");

  const { data, isLoading, error, refetch } = useQuery<{ appliance: ApplianceDTO }>({
    queryKey: ["appliance", id],
    queryFn: () => apiFetch(`/api/appliances/${id}`),
    enabled: !!id,
  });

  const { data: docsData, refetch: refetchDocs } = useQuery<{ documents: DocumentItem[] }>({
    queryKey: ["documents", id],
    queryFn: () => apiFetch(`/api/documents?applianceId=${id}`),
    enabled: !!id,
    refetchInterval: (query) => {
      const docs = query.state.data?.documents || [];
      const isProcessing = docs.some((d) =>
        ["queued", "processing", "parsing", "chunking", "embedding"].includes(d.status)
      );
      return isProcessing ? 2000 : false;
    },
  });

  const { data: searchResults, isFetching: isSearching } = useQuery<{
    query: string;
    count: number;
    results: Array<{ id: string; text: string; page: number; section: string; score: number }>;
  }>({
    queryKey: ["manualSearch", id, manualSearchSubmitted],
    queryFn: () =>
      apiFetch(`/api/appliances/${id}/manual/search?q=${encodeURIComponent(manualSearchSubmitted)}`),
    enabled: !!id && manualSearchSubmitted.trim().length > 1,
  });

  const appliance = data?.appliance;
  const documents = docsData?.documents || [];

  const receiptDocs = documents.filter(
    (d) => d.kind === "invoice" || d.kind === "warranty_card"
  );
  const manualDocs = documents.filter((d) => d.kind === "manual");
  const hasIndexedManual = manualDocs.some((d) => d.status === "indexed");

  const updateMutation = useMutation({
    mutationFn: (updated: UpdateApplianceInput) =>
      apiFetch(`/api/appliances/${id}`, {
        method: "PATCH",
        body: JSON.stringify(updated),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["appliance", id] });
      queryClient.invalidateQueries({ queryKey: ["appliances"] });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: () => apiFetch(`/api/appliances/${id}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["appliances"] });
      showToast("Appliance deleted", "success");
      navigate("/");
    },
    onError: () => {
      showToast("Could not delete appliance", "error");
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) => apiFetch(`/api/documents/${docId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents", id] });
      setDocToDelete(null);
      showToast("File deleted", "success");
    },
    onError: () => {
      showToast("Could not delete file", "error");
    },
  });

  const retryDocMutation = useMutation({
    mutationFn: (docId: string) => apiFetch(`/api/documents/${docId}/retry`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents", id] });
    },
  });

  const copyToClipboard = async (text: string, fieldName: "model" | "serial" | "invoice") => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedField(fieldName);
      setTimeout(() => setCopiedField(null), 2000);
      if (fieldName === "serial") {
        showToast("Serial copied", "success");
      } else if (fieldName === "model") {
        showToast("Model number copied", "success");
      } else {
        showToast("Invoice number copied", "success");
      }
    } catch {
      showToast("Could not copy to clipboard", "error");
    }
  };

  if (isLoading) {
    return <DetailSkeleton />;
  }

  if (error || !appliance) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-8">
        <div
          role="alert"
          className="bg-surface border border-border rounded-card p-6 sm:p-8 text-center max-w-md mx-auto space-y-4"
        >
          <AlertCircle className="w-5 h-5 text-expired mx-auto" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <h1 className="font-display text-xl font-bold text-text">Appliance not found</h1>
            <p className="text-sm text-muted mt-1">
              This appliance may have been deleted or could not be loaded right now.
            </p>
          </div>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => refetch()}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
            >
              <RotateCcw className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Try again</span>
            </button>
            <Link
              to="/"
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold rounded-control transition-colors duration-150"
            >
              <ArrowLeft className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Back to home</span>
            </Link>
          </div>
        </div>
      </div>
    );
  }

  const purchaseDateFormatted = formatHearthDate(appliance.purchase.date);
  const formattedPrice =
    appliance.purchase.amount !== null
      ? formatCurrency(appliance.purchase.amount, appliance.purchase.currency)
      : "";

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Back link */}
      <Link
        to="/"
        className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-muted hover:text-text mb-4 transition-colors duration-150"
      >
        <ArrowLeft className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Back to appliances</span>
      </Link>

      {/* Appliance Header Card */}
      <div className="bg-surface rounded-card border border-border p-4 sm:p-6 mb-6">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-12 h-12 rounded-control bg-surface-sunken border border-border flex items-center justify-center shrink-0">
              {getCategoryIcon(appliance.category)}
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text break-words">
                  {appliance.name}
                </h1>
                <WarrantyBadge
                  status={appliance.warrantyStatus}
                  daysRemaining={appliance.daysRemaining}
                />
              </div>
              <p className="text-sm text-muted mt-1">
                {[
                  appliance.brand,
                  appliance.model,
                  appliance.category ? formatCategoryLabel(appliance.category) : null,
                ]
                  .filter(Boolean)
                  .join(" · ") || "Appliance on file"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                openAssistant(
                  `Draft a service request for ${appliance.name}${
                    appliance.model ? ` (${appliance.model})` : ""
                  }.`
                )
              }
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
            >
              <Send className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Draft service request</span>
            </button>

            <Link
              to="/drafts"
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
            >
              <Mail className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Service requests</span>
            </Link>

            <button
              type="button"
              onClick={() => {
                const nextMuted = !appliance.remindersMuted;
                updateMutation.mutate(
                  { remindersMuted: nextMuted },
                  {
                    onSuccess: () => {
                      showToast(nextMuted ? "Alerts muted" : "Alerts enabled", "info");
                    },
                  }
                );
              }}
              disabled={updateMutation.isPending}
              title={appliance.remindersMuted ? "Unmute warranty alerts" : "Mute warranty alerts"}
              className={`min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border text-sm font-semibold transition-colors duration-150 ${
                appliance.remindersMuted
                  ? "border-expiring bg-expiring-bg text-expiring"
                  : "border-border-strong bg-surface text-text hover:bg-surface-sunken"
              }`}
            >
              {appliance.remindersMuted ? (
                <>
                  <BellOff className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Alerts muted</span>
                </>
              ) : (
                <>
                  <Bell className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>Alerts on</span>
                </>
              )}
            </button>

            <button
              type="button"
              onClick={() => setIsEditModalOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
            >
              <Edit2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Edit</span>
            </button>

            <button
              type="button"
              onClick={() => setIsDeleteModalOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border border-expired bg-surface text-sm font-semibold text-expired hover:bg-expired-bg transition-colors duration-150"
            >
              <Trash2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Coverage Line */}
        <div className="mt-6 pt-5 border-t border-border">
          <CoverageLine
            status={appliance.warrantyStatus}
            daysRemaining={appliance.daysRemaining}
            percentElapsed={appliance.percentElapsed}
            endDate={appliance.warranty.endDate}
            startDate={appliance.warranty.startDate || appliance.purchase.date}
            onAddWarrantyDate={() => setIsEditModalOpen(true)}
          />
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border mb-6">
        <button
          type="button"
          onClick={() => setActiveTab("overview")}
          className={`min-h-[44px] px-3 py-2 text-sm font-semibold border-b-2 transition-colors duration-150 flex items-center gap-2 ${
            activeTab === "overview"
              ? "border-primary text-primary"
              : "border-transparent text-muted hover:text-text"
          }`}
        >
          <ClipboardList className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Overview</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("documents")}
          className={`min-h-[44px] px-3 py-2 text-sm font-semibold border-b-2 transition-colors duration-150 flex items-center gap-2 ${
            activeTab === "documents"
              ? "border-primary text-primary"
              : "border-transparent text-muted hover:text-text"
          }`}
        >
          <FileText className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Documents &amp; manuals</span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("chat")}
          className={`min-h-[44px] px-3 py-2 text-sm font-semibold border-b-2 transition-colors duration-150 flex items-center gap-2 ${
            activeTab === "chat"
              ? "border-primary text-primary"
              : "border-transparent text-muted hover:text-text"
          }`}
        >
          <MessageSquareText className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>Ask Hearthfile</span>
        </button>
      </div>

      {/* Tab Contents */}
      {activeTab === "overview" && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Key Identifiers */}
            <div className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-text">Identification</h2>

              <div>
                <span className="text-sm font-semibold text-muted block mb-1">Model number</span>
                <div className="flex items-center justify-between gap-2 min-h-[44px] px-3 py-1.5 rounded-control bg-bg border border-border">
                  <span className="font-mono text-sm font-semibold text-text truncate">
                    {appliance.model || "Not recorded"}
                  </span>
                  {appliance.model && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(appliance.model!, "model")}
                      aria-label="Copy model number"
                      className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-control text-muted hover:text-text transition-colors duration-150 shrink-0"
                    >
                      {copiedField === "model" ? (
                        <Check className="w-5 h-5 text-covered" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Copy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <span className="text-sm font-semibold text-muted block mb-1">Serial number</span>
                <div className="flex items-center justify-between gap-2 min-h-[44px] px-3 py-1.5 rounded-control bg-bg border border-border">
                  <span className="font-mono text-sm font-semibold text-text truncate">
                    {appliance.serialNumber || "Not recorded"}
                  </span>
                  {appliance.serialNumber && (
                    <button
                      type="button"
                      onClick={() => copyToClipboard(appliance.serialNumber!, "serial")}
                      aria-label="Copy serial number"
                      className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-control text-muted hover:text-text transition-colors duration-150 shrink-0"
                    >
                      {copiedField === "serial" ? (
                        <Check className="w-5 h-5 text-covered" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Copy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>

              <div>
                <span className="text-sm font-semibold text-muted block mb-1">Warranty terms</span>
                <p className="text-sm text-text bg-bg p-3 rounded-control border border-border leading-relaxed max-w-[70ch]">
                  {appliance.warranty.terms || "Standard manufacturer warranty applies."}
                </p>
              </div>
            </div>

            {/* Purchase Details */}
            <div className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-4">
              <h2 className="font-display text-lg font-semibold text-text">Purchase details</h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="p-3 rounded-control bg-bg border border-border">
                  <div className="flex items-center gap-2 text-sm text-muted mb-1">
                    <Calendar className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Purchase date</span>
                  </div>
                  <div className="text-base font-semibold text-text tabular-nums">
                    {purchaseDateFormatted || "Not set"}
                  </div>
                </div>

                <div className="p-3 rounded-control bg-bg border border-border">
                  <div className="flex items-center gap-2 text-sm text-muted mb-1">
                    <Banknote className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Price paid</span>
                  </div>
                  <div className="text-base font-semibold text-text tabular-nums">
                    {formattedPrice || "Not set"}
                  </div>
                </div>
              </div>

              <div>
                <span className="text-sm font-semibold text-muted block mb-1">
                  Seller or retailer
                </span>
                <div className="min-h-[44px] flex items-center px-3 py-2 rounded-control bg-bg border border-border text-sm font-semibold text-text">
                  {appliance.purchase.seller || "Not set"}
                </div>
              </div>

              <div>
                <span className="text-sm font-semibold text-muted block mb-1">Invoice number</span>
                <div className="flex items-center justify-between gap-2 min-h-[44px] px-3 py-1.5 rounded-control bg-bg border border-border">
                  <span className="font-mono text-sm font-semibold text-text truncate">
                    {appliance.purchase.invoiceNumber || "Not recorded"}
                  </span>
                  {appliance.purchase.invoiceNumber && (
                    <button
                      type="button"
                      onClick={() =>
                        copyToClipboard(appliance.purchase.invoiceNumber!, "invoice")
                      }
                      aria-label="Copy invoice number"
                      className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-control text-muted hover:text-text transition-colors duration-150 shrink-0"
                    >
                      {copiedField === "invoice" ? (
                        <Check className="w-5 h-5 text-covered" strokeWidth={1.75} aria-hidden="true" />
                      ) : (
                        <Copy className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* Receipt & Manual Sections */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            {/* Receipt Section */}
            <section
              aria-labelledby="receipt-section-heading"
              className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="receipt-section-heading" className="font-display text-lg font-semibold text-text">
                  Receipt &amp; warranty proof
                </h2>
                <span className="text-sm font-semibold text-muted tabular-nums">
                  {receiptDocs.length}
                </span>
              </div>

              {receiptDocs.length === 0 ? (
                <div className="p-4 rounded-control bg-bg border border-dashed border-border-strong space-y-3">
                  <p className="text-sm text-muted">
                    No receipt saved yet. Upload a receipt to keep proof of purchase on file.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("documents")}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
                  >
                    <UploadCloud className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Upload receipt</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {receiptDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3 rounded-control bg-bg border border-border flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text truncate">{doc.originalName}</p>
                        <p className="text-xs text-muted tabular-nums mt-0.5">
                          {formatHearthDate(doc.createdAt)} ·{" "}
                          {(doc.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                      <a
                        href={`/api/documents/${doc.id}/file`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken shrink-0 transition-colors duration-150"
                      >
                        <Download className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>View</span>
                      </a>
                    </div>
                  ))}
                </div>
              )}
            </section>

            {/* Manual Section */}
            <section
              aria-labelledby="manual-section-heading"
              className="bg-surface rounded-card border border-border p-4 sm:p-6 space-y-4"
            >
              <div className="flex items-center justify-between gap-2">
                <h2 id="manual-section-heading" className="font-display text-lg font-semibold text-text">
                  Owner&apos;s manual
                </h2>
                <span className="text-sm font-semibold text-muted tabular-nums">
                  {manualDocs.length}
                </span>
              </div>

              {manualDocs.length === 0 ? (
                <div className="p-4 rounded-control bg-bg border border-dashed border-border-strong space-y-3">
                  <p className="text-sm text-muted">
                    No manual saved yet. Upload a manual to search it and ask questions.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab("documents")}
                    className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
                  >
                    <UploadCloud className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>Upload manual</span>
                  </button>
                </div>
              ) : (
                <div className="space-y-2.5">
                  {manualDocs.map((doc) => (
                    <div
                      key={doc.id}
                      className="p-3 rounded-control bg-bg border border-border flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text truncate">{doc.originalName}</p>
                        <p className="text-xs text-muted tabular-nums mt-0.5">
                          {formatHearthDate(doc.createdAt)} ·{" "}
                          {(doc.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                        </p>
                      </div>
                      <a
                        href={`/api/documents/${doc.id}/file`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken shrink-0 transition-colors duration-150"
                      >
                        <Download className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>View</span>
                      </a>
                    </div>
                  ))}
                  {hasIndexedManual && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => setActiveTab("documents")}
                        className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
                      >
                        <Search className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Search manual</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setActiveTab("chat")}
                        className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
                      >
                        <MessageSquareText className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>Ask Hearthfile</span>
                      </button>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        </div>
      )}

      {activeTab === "documents" && (
        <div className="space-y-6">
          {/* Upload Dropzone for this appliance */}
          <div>
            <h2 className="font-display text-lg font-semibold text-text mb-2">
              Upload receipt or manual
            </h2>
            <UploadDropzone
              applianceId={appliance.id}
              onUploadSuccess={() => refetchDocs()}
            />
          </div>

          {/* Uploaded Documents List */}
          <div className="bg-surface rounded-card border border-border p-4 sm:p-6">
            <h2 className="font-display text-lg font-semibold text-text mb-4 tabular-nums">
              Saved files ({documents.length})
            </h2>

            {documents.length === 0 ? (
              <div className="text-center py-8 space-y-3">
                <FileText className="w-5 h-5 text-muted mx-auto" strokeWidth={1.75} aria-hidden="true" />
                <p className="text-base font-semibold text-text">No files saved yet</p>
                <p className="text-sm text-muted max-w-md mx-auto">
                  No receipt saved yet. Upload a receipt to keep proof of purchase on file, or upload a manual to search it and ask questions.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-start sm:items-center gap-3 min-w-0">
                      <div className="w-10 h-10 rounded-control bg-surface-sunken border border-border flex items-center justify-center shrink-0 text-primary">
                        <FileText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-text truncate max-w-md">
                          {doc.originalName}
                        </p>
                        <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-muted tabular-nums">
                          <span className="font-semibold text-text">
                            {formatCategoryLabel(doc.kind)}
                          </span>
                          <span>·</span>
                          <span>{(doc.sizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
                          <span>·</span>
                          <span>{formatHearthDate(doc.createdAt)}</span>
                          <span>·</span>
                          {doc.status === "indexed" ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-covered bg-covered-bg px-2.5 py-0.5 rounded-pill">
                              <CheckCircle2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                              <span>Indexed</span>
                            </span>
                          ) : ["queued", "processing", "parsing", "chunking", "embedding"].includes(
                              doc.status
                            ) ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-expiring bg-expiring-bg px-2.5 py-0.5 rounded-pill">
                              <Loader2 className="w-5 h-5 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
                              <span>{doc.status}</span>
                            </span>
                          ) : doc.status === "failed" ? (
                            <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-expired bg-expired-bg px-2.5 py-0.5 rounded-pill">
                              <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                              <span>Failed</span>
                            </span>
                          ) : doc.status === "needs_review" ? (
                            <Link
                              to={`/documents/${doc.id}/review`}
                              className="inline-flex items-center min-h-[44px] text-xs text-primary font-semibold hover:underline"
                            >
                              Needs review →
                            </Link>
                          ) : (
                            <span className="px-2 py-0.5 rounded-pill bg-surface-sunken border border-border text-xs font-semibold text-muted">
                              {doc.status}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 shrink-0">
                      {doc.status === "failed" && (
                        <button
                          type="button"
                          onClick={() => retryDocMutation.mutate(doc.id)}
                          className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
                          title="Retry processing"
                        >
                          <RotateCcw className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                          <span>Retry</span>
                        </button>
                      )}
                      <a
                        href={`/api/documents/${doc.id}/file`}
                        target="_blank"
                        rel="noreferrer"
                        className="min-h-[44px] inline-flex items-center gap-1.5 px-3 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
                      >
                        <Download className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                        <span>View</span>
                      </a>
                      <button
                        type="button"
                        aria-label={`Delete ${doc.originalName}`}
                        onClick={() => setDocToDelete(doc)}
                        className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control border border-expired bg-surface text-expired hover:bg-expired-bg transition-colors duration-150"
                      >
                        <Trash2 className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Search Indexed Manual */}
          {hasIndexedManual && (
            <div className="bg-surface rounded-card border border-border p-4 sm:p-6">
              <div className="flex items-center gap-2 mb-2">
                <Search className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
                <h2 className="font-display text-lg font-semibold text-text">
                  Search indexed manual
                </h2>
              </div>
              <p className="text-sm text-muted mb-4 max-w-[70ch]">
                Search the saved manual for {appliance.name} by error code (e.g. &quot;E18&quot;) or keyword (e.g. &quot;clean filter&quot;).
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setManualSearchSubmitted(manualQuery.trim());
                }}
                className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 mb-4"
              >
                <div className="relative flex-1">
                  <Search
                    className="w-5 h-5 absolute left-3 top-1/2 -translate-y-1/2 text-muted pointer-events-none"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <input
                    type="search"
                    aria-label="Search manual"
                    value={manualQuery}
                    onChange={(e) => setManualQuery(e.target.value)}
                    placeholder="Search manual (e.g. error E4, drum clean, child lock)..."
                    className="w-full min-h-[44px] pl-10 pr-4 py-2 rounded-control bg-surface border border-border-strong text-base text-text placeholder:text-muted"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!manualQuery.trim() || isSearching}
                  className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150 disabled:opacity-50 shrink-0 inline-flex items-center justify-center gap-2"
                >
                  {isSearching ? (
                    <Loader2 className="w-5 h-5 animate-spin shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  ) : (
                    <Search className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  )}
                  <span>Search</span>
                </button>
              </form>

              {/* Search Results */}
              {searchResults && (
                <div className="space-y-3 pt-3 border-t border-border">
                  <div className="text-sm text-muted tabular-nums">
                    Found {searchResults.count} matching excerpt
                    {searchResults.count === 1 ? "" : "s"} for &quot;{searchResults.query}&quot;
                  </div>

                  {searchResults.results.length === 0 ? (
                    <p className="text-sm text-muted py-2">
                      No matching sections found in this manual.
                    </p>
                  ) : (
                    searchResults.results.map((res) => (
                      <div
                        key={res.id}
                        className="p-4 rounded-control bg-bg border border-border space-y-2"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-semibold text-sm text-primary">
                            {res.section}
                          </span>
                          <div className="flex items-center gap-2 tabular-nums">
                            <span className="px-2 py-0.5 rounded-pill bg-surface border border-border text-xs text-muted font-mono">
                              Page {res.page}
                            </span>
                            <span className="px-2 py-0.5 rounded-pill bg-covered-bg text-covered text-xs font-semibold">
                              {(res.score * 100).toFixed(0)}% match
                            </span>
                          </div>
                        </div>
                        <p className="text-sm text-text whitespace-pre-line leading-relaxed max-w-[70ch]">
                          {res.text}
                        </p>
                      </div>
                    ))
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {activeTab === "chat" && (
        <ApplianceChat
          applianceId={appliance.id}
          applianceName={appliance.name}
          hasIndexedManual={hasIndexedManual}
        />
      )}

      {/* Mobile Sticky Action */}
      {activeTab !== "chat" && (
        <div className="sm:hidden fixed bottom-20 right-4 z-20">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-pill border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold shadow-overlay transition-colors duration-150"
          >
            <MessageSquareText className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Ask Hearthfile</span>
          </button>
        </div>
      )}

      {/* Edit Modal */}
      <ApplianceFormModal
        isOpen={isEditModalOpen}
        onClose={() => setIsEditModalOpen(false)}
        initialData={appliance}
        onSubmit={async (formData) => {
          await updateMutation.mutateAsync(formData);
        }}
      />

      {/* Delete Appliance Confirmation Dialog */}
      {isDeleteModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 transition-opacity duration-150">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-appliance-title"
            className="bg-surface border border-border rounded-card shadow-overlay max-w-md w-full p-4 sm:p-6 space-y-4"
          >
            <h2 id="delete-appliance-title" className="font-display text-lg font-bold text-text">
              Delete {appliance.name}?
            </h2>
            <p className="text-sm text-muted">
              This will permanently remove this appliance along with its saved receipts, manuals, and chat history.
            </p>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setIsDeleteModalOpen(false)}
                disabled={deleteMutation.isPending}
                className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteMutation.mutate()}
                disabled={deleteMutation.isPending}
                className="min-h-[44px] px-4 py-2 rounded-control bg-expired text-on-primary text-sm font-semibold hover:opacity-90 transition-opacity duration-150 disabled:opacity-50"
              >
                {deleteMutation.isPending ? "Deleting..." : "Delete appliance"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Delete Document Confirmation Dialog */}
      {docToDelete && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 transition-opacity duration-150">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-doc-title"
            className="bg-surface border border-border rounded-card shadow-overlay max-w-md w-full p-4 sm:p-6 space-y-4"
          >
            <h2 id="delete-doc-title" className="font-display text-lg font-bold text-text">
              Delete {docToDelete.originalName}?
            </h2>
            <p className="text-sm text-muted">
              This file will be permanently deleted from Hearthfile.
            </p>
            <div className="flex flex-col-reverse sm:flex-row sm:justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setDocToDelete(null)}
                disabled={deleteDocMutation.isPending}
                className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => deleteDocMutation.mutate(docToDelete.id)}
                disabled={deleteDocMutation.isPending}
                className="min-h-[44px] px-4 py-2 rounded-control bg-expired text-on-primary text-sm font-semibold hover:opacity-90 transition-opacity duration-150 disabled:opacity-50"
              >
                {deleteDocMutation.isPending ? "Deleting..." : "Delete file"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
