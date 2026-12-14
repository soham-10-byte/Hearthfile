import { useEffect, useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Plus,
  Search,
  Filter,
  ShieldCheck,
  Clock,
  AlertTriangle,
  Layers,
  UploadCloud,
  X,
  MessageSquareText,
  ArrowRight,
  RotateCcw,
} from "lucide-react";
import {
  ApplianceDTO,
  WarrantyStatus,
  APPLIANCE_CATEGORIES,
  CreateApplianceInput,
} from "@homevault/shared";
import { apiFetch } from "../../lib/api";
import { useAppShell } from "../../lib/appShell";
import { ApplianceCard } from "../../components/ApplianceCard";
import { ApplianceCardSkeleton } from "../../components/Skeleton";
import { ApplianceFormModal } from "./ApplianceFormModal";
import { UploadDropzone } from "../../components/UploadDropzone";

interface ApplianceListResponse {
  items: ApplianceDTO[];
  total: number;
  stats: {
    active: number;
    expiring_soon: number;
    expired: number;
    unknown: number;
  };
}

function formatCategoryOption(category: string): string {
  const spaced = category.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function DashboardPage() {
  const queryClient = useQueryClient();
  const {
    openAssistant,
    pendingAction,
    clearPendingAction,
    searchQuery,
    setSearchQuery,
  } = useAppShell();

  const [statusFilter, setStatusFilter] = useState<WarrantyStatus | "">("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [sortBy, setSortBy] = useState("soonest_expiry");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);
  const [quickPromptInput, setQuickPromptInput] = useState("");

  useEffect(() => {
    if (pendingAction === "add_appliance") {
      setIsModalOpen(true);
      clearPendingAction();
    } else if (pendingAction === "upload_document") {
      setIsUploadModalOpen(true);
      clearPendingAction();
    }
  }, [pendingAction, clearPendingAction]);

  const launchAssistantWithPrompt = (promptText: string) => {
    const trimmed = promptText.trim();
    if (!trimmed) {
      openAssistant();
      return;
    }
    setQuickPromptInput("");
    openAssistant(trimmed);
  };

  const queryParams = new URLSearchParams();
  if (statusFilter) queryParams.set("status", statusFilter);
  if (categoryFilter) queryParams.set("category", categoryFilter);
  if (searchQuery) queryParams.set("q", searchQuery);
  if (sortBy) queryParams.set("sort", sortBy);

  const { data, isLoading, error, refetch } = useQuery<ApplianceListResponse>({
    queryKey: ["appliances", statusFilter, categoryFilter, searchQuery, sortBy],
    queryFn: () => apiFetch(`/api/appliances?${queryParams.toString()}`),
  });

  const createMutation = useMutation({
    mutationFn: (newAppliance: CreateApplianceInput) =>
      apiFetch("/api/appliances", {
        method: "POST",
        body: JSON.stringify(newAppliance),
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["appliances"] });
    },
  });

  const items = data?.items ?? [];
  const hasActiveFilters = Boolean(statusFilter || categoryFilter || searchQuery);
  const showEmptyWithoutFilters = !isLoading && !error && items.length === 0 && !hasActiveFilters;

  const attentionItems = items.filter(
    (item) => item.warrantyStatus === "expiring_soon" || item.warrantyStatus === "expired"
  );
  const remainingItems = items.filter(
    (item) => item.warrantyStatus !== "expiring_soon" && item.warrantyStatus !== "expired"
  );

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-text">
            Your appliances
          </h1>
          <p className="text-sm text-muted mt-1 tabular-nums">
            {data?.total ?? 0} tracked appliances with warranty reminders and manual answers
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsUploadModalOpen(true)}
            className="min-h-[44px] inline-flex items-center gap-2 px-3.5 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
          >
            <UploadCloud className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Upload receipt or manual</span>
          </button>

          {!showEmptyWithoutFilters && (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
            >
              <Plus className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Add appliance</span>
            </button>
          )}
        </div>
      </div>

      {/* Ask Hearthfile Quick-Ask Banner */}
      <div className="mb-6 rounded-card border border-border bg-surface p-4 sm:p-6">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-control bg-surface-sunken border border-border text-primary flex items-center justify-center shrink-0">
              <MessageSquareText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <div>
              <h2 className="font-display text-lg font-semibold text-text">Ask Hearthfile</h2>
              <p className="text-sm text-muted mt-0.5 max-w-[70ch]">
                Ask about expiring warranties, check your manuals, or start a service request draft.
              </p>
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              launchAssistantWithPrompt(quickPromptInput);
            }}
            className="flex items-center gap-2 w-full md:w-auto md:min-w-[320px]"
          >
            <input
              type="text"
              aria-label="Ask Hearthfile"
              value={quickPromptInput}
              onChange={(e) => setQuickPromptInput(e.target.value)}
              placeholder="Ask e.g. Which warranties end soon?"
              className="flex-1 min-w-0 min-h-[44px] px-3.5 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted"
            />
            <button
              type="submit"
              className="min-h-[44px] inline-flex items-center gap-1.5 px-4 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150 shrink-0"
            >
              <span>Ask</span>
              <ArrowRight className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            </button>
          </form>
        </div>

        <div className="flex flex-wrap items-center gap-2 mt-4 pt-4 border-t border-border">
          <span className="text-xs font-semibold text-muted">Quick prompts:</span>
          {[
            "Which warranties expire soon?",
            "List all my tracked appliances",
            "Draft a service request",
          ].map((chip) => (
            <button
              key={chip}
              type="button"
              onClick={() => launchAssistantWithPrompt(chip)}
              className="min-h-[44px] text-xs font-semibold px-3 py-2 rounded-pill bg-surface-sunken border border-border hover:border-border-strong text-text transition-colors duration-150"
            >
              {chip}
            </button>
          ))}
        </div>
      </div>

      {/* Summary Filter Strip */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-6">
        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === "active" ? "" : "active"))}
          aria-pressed={statusFilter === "active"}
          className={`min-h-[44px] p-4 sm:p-6 rounded-card border transition-colors duration-150 text-left ${
            statusFilter === "active"
              ? "bg-covered-bg border-covered"
              : "bg-surface border-border hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-sm font-semibold text-muted">Active</span>
            <span className="p-1.5 rounded-control bg-covered-bg text-covered">
              <ShieldCheck className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.stats.active ?? 0}
          </div>
        </button>

        <button
          type="button"
          onClick={() =>
            setStatusFilter((prev) => (prev === "expiring_soon" ? "" : "expiring_soon"))
          }
          aria-pressed={statusFilter === "expiring_soon"}
          className={`min-h-[44px] p-4 sm:p-6 rounded-card border transition-colors duration-150 text-left ${
            statusFilter === "expiring_soon"
              ? "bg-expiring-bg border-expiring"
              : "bg-surface border-border hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-sm font-semibold text-muted">Expiring soon</span>
            <span className="p-1.5 rounded-control bg-expiring-bg text-expiring">
              <Clock className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.stats.expiring_soon ?? 0}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter((prev) => (prev === "expired" ? "" : "expired"))}
          aria-pressed={statusFilter === "expired"}
          className={`min-h-[44px] p-4 sm:p-6 rounded-card border transition-colors duration-150 text-left ${
            statusFilter === "expired"
              ? "bg-expired-bg border-expired"
              : "bg-surface border-border hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-sm font-semibold text-muted">Expired</span>
            <span className="p-1.5 rounded-control bg-expired-bg text-expired">
              <AlertTriangle className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.stats.expired ?? 0}
          </div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter("")}
          aria-pressed={statusFilter === ""}
          className={`min-h-[44px] p-4 sm:p-6 rounded-card border transition-colors duration-150 text-left ${
            statusFilter === ""
              ? "bg-surface-sunken border-border-strong"
              : "bg-surface border-border hover:border-border-strong"
          }`}
        >
          <div className="flex items-center justify-between gap-2 mb-2">
            <span className="text-sm font-semibold text-muted">All tracked</span>
            <span className="p-1.5 rounded-control bg-surface-sunken text-text">
              <Layers className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </span>
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.total ?? 0}
          </div>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 mb-6">
        <div className="relative w-full sm:flex-1">
          <Search
            className="w-5 h-5 text-muted absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            strokeWidth={1.75}
            aria-hidden="true"
          />
          <input
            type="search"
            aria-label="Search appliance, brand, or model"
            placeholder="Search appliance, brand, or model..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full min-h-[44px] pl-10 pr-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted"
          />
        </div>

        <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 w-full sm:w-auto">
          <div className="w-full sm:w-44">
            <select
              aria-label="Filter by category"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
            >
              <option value="">All categories</option>
              {APPLIANCE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {formatCategoryOption(cat)}
                </option>
              ))}
            </select>
          </div>

          <div className="w-full sm:w-44">
            <select
              aria-label="Sort appliances"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
            >
              <option value="soonest_expiry">Soonest expiry</option>
              <option value="latest_expiry">Latest expiry</option>
              <option value="newest">Recently added</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Content: Loading / Error / Empty / Needs attention + Your appliances */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <ApplianceCardSkeleton key={i} />
          ))}
        </div>
      ) : error ? (
        <div
          role="alert"
          className="bg-expired-bg border border-expired text-expired p-4 sm:p-6 rounded-card text-center flex flex-col items-center gap-3"
        >
          <AlertTriangle className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          <div>
            <p className="text-base font-bold">Could not load your appliances</p>
            <p className="text-sm mt-1">Check your connection and try again.</p>
          </div>
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
          >
            <RotateCcw className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Try again</span>
          </button>
        </div>
      ) : items.length === 0 ? (
        <div className="bg-surface rounded-card border border-border p-6 sm:p-12 text-center flex flex-col items-center">
          <div className="w-12 h-12 rounded-pill bg-surface-sunken border border-border text-primary flex items-center justify-center mb-4">
            <Filter className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </div>
          <h2 className="font-display text-lg font-semibold text-text mb-1">
            {hasActiveFilters ? "No appliances match your filters" : "No appliances yet"}
          </h2>
          <p className="text-sm text-muted max-w-sm mb-6">
            {hasActiveFilters
              ? "Try adjusting your search or clearing the filters to see all appliances."
              : "Add your first appliance to start tracking its warranty."}
          </p>
          {hasActiveFilters ? (
            <button
              type="button"
              onClick={() => {
                setStatusFilter("");
                setCategoryFilter("");
                setSearchQuery("");
              }}
              className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-text hover:bg-surface-sunken text-sm font-semibold transition-colors duration-150"
            >
              Clear filters
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setIsModalOpen(true)}
              className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150"
            >
              <Plus className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Add appliance</span>
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-8">
          {attentionItems.length > 0 && (
            <section aria-labelledby="needs-attention-heading">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2
                  id="needs-attention-heading"
                  className="font-display text-xl font-semibold text-text"
                >
                  Needs attention
                </h2>
                <span className="text-sm font-semibold text-muted tabular-nums">
                  {attentionItems.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {attentionItems.map((appliance) => (
                  <ApplianceCard key={appliance.id} appliance={appliance} />
                ))}
              </div>
            </section>
          )}

          {remainingItems.length > 0 && (
            <section aria-labelledby="your-appliances-heading">
              <div className="flex items-center justify-between gap-2 mb-3">
                <h2
                  id="your-appliances-heading"
                  className="font-display text-xl font-semibold text-text"
                >
                  Your appliances
                </h2>
                <span className="text-sm font-semibold text-muted tabular-nums">
                  {remainingItems.length}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {remainingItems.map((appliance) => (
                  <ApplianceCard key={appliance.id} appliance={appliance} />
                ))}
              </div>
            </section>
          )}
        </div>
      )}

      {/* Add Modal */}
      <ApplianceFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={async (formData) => {
          await createMutation.mutateAsync(formData);
        }}
      />

      {/* Upload Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 transition-opacity duration-150">
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="upload-modal-title"
            className="bg-surface border border-border w-full max-w-lg rounded-card shadow-overlay overflow-hidden flex flex-col"
          >
            <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border">
              <h2 id="upload-modal-title" className="font-display text-lg font-bold text-text">
                Upload receipt or manual
              </h2>
              <button
                type="button"
                onClick={() => setIsUploadModalOpen(false)}
                aria-label="Close upload dialog"
                className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-control text-muted hover:text-text hover:bg-surface-sunken transition-colors duration-150"
              >
                <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <div className="p-4 sm:p-6">
              <UploadDropzone
                onUploadSuccess={() => {
                  queryClient.invalidateQueries({ queryKey: ["appliances"] });
                  setIsUploadModalOpen(false);
                }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
