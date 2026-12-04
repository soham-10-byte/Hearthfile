import { useState } from "react";
import { useParams, Link, useNavigate } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  Calendar,
  DollarSign,
  Copy,
  Check,
  Edit2,
  Trash2,
  FileText,
  MessageSquare,
  Sparkles,
  Download,
  RotateCcw,
  CheckCircle2,
  AlertCircle,
  Loader2,
  Search,
  Mail,
  BellOff,
  Bell,
} from "lucide-react";
import { ApplianceDTO, UpdateApplianceInput, DocumentKind } from "@homevault/shared";
import { apiFetch } from "../../lib/api";
import { WarrantyBadge } from "../../components/WarrantyBadge";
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

export function ApplianceDetailPage({ initialTab = "overview" }: ApplianceDetailPageProps) {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<"overview" | "documents" | "chat">(initialTab);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [manualQuery, setManualQuery] = useState("");
  const [manualSearchSubmitted, setManualSearchSubmitted] = useState("");

  const { data, isLoading, error } = useQuery<{ appliance: ApplianceDTO }>({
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
      navigate("/");
    },
  });

  const deleteDocMutation = useMutation({
    mutationFn: (docId: string) => apiFetch(`/api/documents/${docId}`, { method: "DELETE" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents", id] });
    },
  });

  const retryDocMutation = useMutation({
    mutationFn: (docId: string) => apiFetch(`/api/documents/${docId}/retry`, { method: "POST" }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["documents", id] });
    },
  });

  const copyToClipboard = (text: string, fieldName: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldName);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleDelete = () => {
    if (
      window.confirm(
        `Are you sure you want to delete ${appliance?.name}? This will permanently delete all associated documents and history.`
      )
    ) {
      deleteMutation.mutate();
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-8">
        <div className="h-8 w-48 bg-slate-200 dark:bg-slate-800 rounded animate-pulse mb-6" />
        <div className="h-64 bg-slate-200 dark:bg-slate-800 rounded-xl animate-pulse" />
      </div>
    );
  }

  if (error || !appliance) {
    return (
      <div className="max-w-page mx-auto px-4 sm:px-6 py-8 text-center">
        <h2 className="text-lg font-bold text-text">Appliance not found</h2>
        <p className="text-xs text-muted mt-1 mb-4">
          This appliance may have been deleted or does not exist.
        </p>
        <Link
          to="/"
          className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-fg text-xs font-semibold rounded-lg"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to dashboard</span>
        </Link>
      </div>
    );
  }

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-8">
      {/* Back button */}
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-text mb-6 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to Appliances</span>
      </Link>

      {/* Appliance Header Card */}
      <div className="bg-surface rounded-xl border border-border p-6 shadow-sm mb-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-start gap-4">
            <div className="w-14 h-14 rounded-xl bg-bg border border-border flex items-center justify-center shrink-0">
              {getCategoryIcon(appliance.category)}
            </div>
            <div>
              <div className="flex items-center gap-3 flex-wrap">
                <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-text">
                  {appliance.name}
                </h1>
                <WarrantyBadge
                  status={appliance.warrantyStatus}
                  daysRemaining={appliance.daysRemaining}
                />
              </div>
              <p className="text-xs text-muted mt-1">
                {[appliance.brand, appliance.model].filter(Boolean).join(" · ")}
                {appliance.category && ` · ${appliance.category.replace("_", " ").toUpperCase()}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                updateMutation.mutate({ remindersMuted: !appliance.remindersMuted })
              }
              disabled={updateMutation.isPending}
              title={appliance.remindersMuted ? "Unmute warranty alerts" : "Mute warranty alerts"}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs font-medium transition-colors ${
                appliance.remindersMuted
                  ? "border-amber-300 bg-amber-50/70 text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300"
                  : "border-border text-muted hover:text-text hover:bg-bg"
              }`}
            >
              {appliance.remindersMuted ? (
                <>
                  <BellOff className="w-3.5 h-3.5" />
                  <span>Muted</span>
                </>
              ) : (
                <>
                  <Bell className="w-3.5 h-3.5" />
                  <span>Alerts On</span>
                </>
              )}
            </button>
            <Link
              to="/drafts"
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted hover:text-text hover:bg-bg transition-colors"
            >
              <Mail className="w-3.5 h-3.5 text-primary" />
              <span>Service Drafts</span>
            </Link>
            <button
              onClick={() => setIsEditModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted hover:text-text hover:bg-bg transition-colors"
            >
              <Edit2 className="w-3.5 h-3.5" />
              <span>Edit</span>
            </button>
            <button
              onClick={handleDelete}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted hover:text-danger hover:border-danger/30 transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" />
              <span>Delete</span>
            </button>
          </div>
        </div>

        {/* Warranty Timeline Bar */}
        {appliance.warranty.endDate && (
          <div className="mt-6 pt-6 border-t border-border">
            <div className="flex items-center justify-between text-xs font-medium mb-2">
              <span className="text-muted">
                Purchased {appliance.purchase.date || "Unknown"}
              </span>
              <span className="text-text font-bold">
                {appliance.warrantyStatus === "expired"
                  ? "Warranty Expired"
                  : `${appliance.daysRemaining} days left`}
              </span>
              <span className="text-muted">
                Expires {appliance.warranty.endDate}
              </span>
            </div>
            <div className="h-2 w-full bg-slate-100 dark:bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all duration-300 ${
                  appliance.warrantyStatus === "expired"
                    ? "bg-rose-500"
                    : appliance.warrantyStatus === "expiring_soon"
                    ? "bg-amber-500"
                    : "bg-emerald-500"
                }`}
                style={{ width: `${appliance.percentElapsed ?? 0}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-4 border-b border-border mb-6">
        <button
          onClick={() => setActiveTab("overview")}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "overview"
              ? "border-primary text-primary"
              : "border-transparent text-muted hover:text-text"
          }`}
        >
          <Sparkles className="w-4 h-4" />
          <span>Overview</span>
        </button>

        <button
          onClick={() => setActiveTab("documents")}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "documents"
              ? "border-primary text-primary"
              : "border-transparent text-muted hover:text-text"
          }`}
        >
          <FileText className="w-4 h-4" />
          <span>Documents & Manuals</span>
        </button>

        <button
          onClick={() => setActiveTab("chat")}
          className={`pb-3 text-sm font-semibold border-b-2 transition-colors flex items-center gap-2 ${
            activeTab === "chat"
              ? "border-primary text-primary"
              : "border-transparent text-muted hover:text-text"
          }`}
        >
          <MessageSquare className="w-4 h-4" />
          <span>Ask Assistant</span>
        </button>
      </div>

      {/* Tab Contents */}
      {activeTab === "overview" && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          {/* Key Identifiers */}
          <div className="bg-surface rounded-xl border border-border p-5 space-y-4">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider">
              Identification
            </h3>

            <div>
              <span className="text-xs text-muted block mb-0.5">Model Number</span>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-bg border border-border">
                <span className="font-mono text-xs font-semibold text-text">
                  {appliance.model || "Not recorded"}
                </span>
                {appliance.model && (
                  <button
                    onClick={() => copyToClipboard(appliance.model!, "model")}
                    className="text-muted hover:text-text transition-colors"
                  >
                    {copiedField === "model" ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div>
              <span className="text-xs text-muted block mb-0.5">Serial Number</span>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-bg border border-border">
                <span className="font-mono text-xs font-semibold text-text">
                  {appliance.serialNumber || "Not recorded"}
                </span>
                {appliance.serialNumber && (
                  <button
                    onClick={() => copyToClipboard(appliance.serialNumber!, "serial")}
                    className="text-muted hover:text-text transition-colors"
                  >
                    {copiedField === "serial" ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div>
              <span className="text-xs text-muted block mb-0.5">Warranty Terms</span>
              <p className="text-xs text-text bg-bg p-2.5 rounded-lg border border-border leading-relaxed">
                {appliance.warranty.terms || "Standard manufacturer warranty applies."}
              </p>
            </div>
          </div>

          {/* Purchase Details */}
          <div className="bg-surface rounded-xl border border-border p-5 space-y-4">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider">
              Purchase Information
            </h3>

            <div className="grid grid-cols-2 gap-3">
              <div className="p-3 rounded-lg bg-bg border border-border">
                <div className="flex items-center gap-1.5 text-xs text-muted mb-1">
                  <Calendar className="w-3.5 h-3.5" />
                  <span>Date</span>
                </div>
                <div className="text-xs font-semibold text-text">
                  {appliance.purchase.date || "Not set"}
                </div>
              </div>

              <div className="p-3 rounded-lg bg-bg border border-border">
                <div className="flex items-center gap-1.5 text-xs text-muted mb-1">
                  <DollarSign className="w-3.5 h-3.5" />
                  <span>Amount</span>
                </div>
                <div className="text-xs font-semibold text-text">
                  {appliance.purchase.amount !== null
                    ? `₹${appliance.purchase.amount.toLocaleString("en-IN")}`
                    : "Not set"}
                </div>
              </div>
            </div>

            <div>
              <span className="text-xs text-muted block mb-0.5">Seller / Retailer</span>
              <div className="p-2.5 rounded-lg bg-bg border border-border text-xs font-semibold text-text">
                {appliance.purchase.seller || "Not set"}
              </div>
            </div>

            <div>
              <span className="text-xs text-muted block mb-0.5">Invoice Number</span>
              <div className="flex items-center justify-between p-2.5 rounded-lg bg-bg border border-border">
                <span className="font-mono text-xs font-semibold text-text">
                  {appliance.purchase.invoiceNumber || "Not recorded"}
                </span>
                {appliance.purchase.invoiceNumber && (
                  <button
                    onClick={() =>
                      copyToClipboard(appliance.purchase.invoiceNumber!, "invoice")
                    }
                    className="text-muted hover:text-text transition-colors"
                  >
                    {copiedField === "invoice" ? (
                      <Check className="w-4 h-4 text-emerald-600" />
                    ) : (
                      <Copy className="w-4 h-4" />
                    )}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {activeTab === "documents" && (
        <div className="space-y-6">
          {/* Upload Dropzone for this appliance */}
          <div>
            <h3 className="text-sm font-bold text-text mb-2">Upload Document or Manual</h3>
            <UploadDropzone
              applianceId={appliance.id}
              onUploadSuccess={() => refetchDocs()}
            />
          </div>

          {/* Uploaded Documents List */}
          <div className="bg-surface rounded-xl border border-border p-6">
            <h3 className="text-sm font-bold text-text mb-4">
              Stored Documents ({documents.length})
            </h3>

            {documents.length === 0 ? (
              <div className="text-center py-8">
                <FileText className="w-10 h-10 text-muted mx-auto mb-2 opacity-60" />
                <p className="text-sm font-semibold text-text">No documents attached</p>
                <p className="text-xs text-muted max-w-sm mx-auto mt-1">
                  Upload purchase invoices, warranty cards, or manuals above to store them privately.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border/60">
                {documents.map((doc) => (
                  <div
                    key={doc.id}
                    className="py-3.5 flex items-center justify-between gap-4 first:pt-0 last:pb-0"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <div className="w-9 h-9 rounded-lg bg-bg border border-border flex items-center justify-center shrink-0 text-primary">
                        <FileText className="w-5 h-5" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-semibold text-text truncate max-w-md">
                          {doc.originalName}
                        </p>
                        <div className="flex items-center gap-2 mt-0.5 text-xs text-muted">
                          <span className="capitalize font-medium text-slate-700 dark:text-slate-300">
                            {doc.kind.replace("_", " ")}
                          </span>
                          <span>·</span>
                          <span>{(doc.sizeBytes / (1024 * 1024)).toFixed(2)} MB</span>
                          <span>·</span>
                          <span>{doc.createdAt.slice(0, 10)}</span>
                          <span>·</span>
                          {doc.status === "indexed" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-600 bg-emerald-500/10 px-2 py-0.5 rounded-full border border-emerald-500/20">
                              <CheckCircle2 className="w-3 h-3" /> Indexed
                            </span>
                          ) : ["queued", "processing", "parsing", "chunking", "embedding"].includes(doc.status) ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-medium text-amber-600 bg-amber-500/10 px-2 py-0.5 rounded-full border border-amber-500/20">
                              <Loader2 className="w-3 h-3 animate-spin" /> {doc.status}...
                            </span>
                          ) : doc.status === "failed" ? (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-rose-600 bg-rose-500/10 px-2 py-0.5 rounded-full border border-rose-500/20">
                              <AlertCircle className="w-3 h-3" /> Failed
                            </span>
                          ) : doc.status === "needs_review" ? (
                            <Link
                              to={`/documents/${doc.id}/review`}
                              className="text-[11px] text-primary font-semibold hover:underline"
                            >
                              Needs Review →
                            </Link>
                          ) : (
                            <span className="px-1.5 py-0.2 rounded bg-slate-100 dark:bg-slate-800 text-[10px] uppercase font-mono">
                              {doc.status}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {doc.status === "failed" && (
                        <button
                          onClick={() => retryDocMutation.mutate(doc.id)}
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg border border-border text-xs font-medium text-text hover:bg-bg transition-colors"
                          title="Retry processing"
                        >
                          <RotateCcw className="w-3.5 h-3.5 text-primary" />
                          <span>Retry</span>
                        </button>
                      )}
                      <a
                        href={`/api/documents/${doc.id}/file`}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-muted hover:text-primary hover:border-primary/40 transition-colors"
                      >
                        <Download className="w-3.5 h-3.5" />
                        <span>View</span>
                      </a>
                      <button
                        onClick={() => {
                          if (window.confirm(`Delete ${doc.originalName}?`)) {
                            deleteDocMutation.mutate(doc.id);
                          }
                        }}
                        className="p-1.5 rounded-lg border border-border text-muted hover:text-danger hover:border-danger/40 transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Interactive Manual Search / Debug Viewer per Phase 4 DoD */}
          {documents.some((d) => d.kind === "manual" && d.status === "indexed") && (
            <div className="bg-surface rounded-xl border border-border p-6">
              <div className="flex items-center gap-2 mb-2">
                <Search className="w-4 h-4 text-primary" />
                <h3 className="text-sm font-bold text-text">Search Indexed Manual</h3>
                <span className="text-[10px] uppercase font-mono px-2 py-0.5 rounded-full bg-primary/10 text-primary border border-primary/20">
                  Vector Search
                </span>
              </div>
              <p className="text-xs text-muted mb-4">
                Test vector retrieval against chunks indexed for {appliance.name}. Search by error code (e.g. &quot;E18&quot;) or keyword (e.g. &quot;clean filter&quot;).
              </p>

              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  setManualSearchSubmitted(manualQuery.trim());
                }}
                className="flex items-center gap-2 mb-4"
              >
                <div className="relative flex-1">
                  <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-muted" />
                  <input
                    type="text"
                    value={manualQuery}
                    onChange={(e) => setManualQuery(e.target.value)}
                    placeholder="Search manual (e.g. error E4, drum clean, child lock)..."
                    className="w-full pl-9 pr-4 py-2 rounded-lg bg-bg border border-border text-xs text-text placeholder:text-muted/60 focus:outline-none focus:ring-1 focus:ring-primary"
                  />
                </div>
                <button
                  type="submit"
                  disabled={!manualQuery.trim() || isSearching}
                  className="px-4 py-2 rounded-lg bg-primary text-white text-xs font-semibold hover:bg-primary/90 transition-colors disabled:opacity-50 shrink-0 flex items-center gap-1.5"
                >
                  {isSearching ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Search className="w-3.5 h-3.5" />}
                  <span>Search</span>
                </button>
              </form>

              {/* Search Results */}
              {searchResults && (
                <div className="space-y-3 pt-2 border-t border-border/60">
                  <div className="flex items-center justify-between text-xs text-muted">
                    <span>
                      Found {searchResults.count} matching excerpt{searchResults.count === 1 ? "" : "s"} for &quot;{searchResults.query}&quot;
                    </span>
                  </div>

                  {searchResults.results.length === 0 ? (
                    <p className="text-xs text-muted py-2">No matching chunks above threshold found in this manual.</p>
                  ) : (
                    searchResults.results.map((res) => (
                      <div
                        key={res.id}
                        className="p-3.5 rounded-lg bg-bg border border-border space-y-1.5 text-xs"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-text uppercase tracking-wide text-[11px] text-primary">
                            [{res.section}]
                          </span>
                          <div className="flex items-center gap-2">
                            <span className="px-1.5 py-0.5 rounded bg-surface border border-border text-[10px] text-muted font-mono">
                              Page {res.page}
                            </span>
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/10 text-emerald-600 border border-emerald-500/20 text-[10px] font-semibold">
                              {(res.score * 100).toFixed(0)}% match
                            </span>
                          </div>
                        </div>
                        <p className="text-slate-700 dark:text-slate-300 whitespace-pre-line leading-relaxed font-sans text-xs">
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
          hasIndexedManual={documents.some((d) => d.kind === "manual" && d.status === "indexed")}
        />
      )}

      {/* Mobile Sticky Action per DESIGN.md Section 5.4 */}
      {activeTab !== "chat" && (
        <div className="sm:hidden fixed bottom-20 right-4 z-20">
          <button
            type="button"
            onClick={() => setActiveTab("chat")}
            className="inline-flex items-center gap-2 px-4 py-3 rounded-full bg-primary text-primary-fg text-xs font-bold shadow-lg"
          >
            <MessageSquare className="w-4 h-4" />
            <span>Ask Assistant</span>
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
    </div>
  );
}
