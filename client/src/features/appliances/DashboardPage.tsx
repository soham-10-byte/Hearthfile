import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Plus, Search, Filter, ShieldCheck, Clock, AlertTriangle, Layers, UploadCloud, X } from "lucide-react";
import { ApplianceDTO, WarrantyStatus, APPLIANCE_CATEGORIES, CreateApplianceInput } from "@homevault/shared";
import { apiFetch } from "../../lib/api";
import { ApplianceCard } from "../../components/ApplianceCard";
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

export function DashboardPage() {
  const queryClient = useQueryClient();

  const [statusFilter, setStatusFilter] = useState<WarrantyStatus | "">("");
  const [categoryFilter, setCategoryFilter] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [sortBy, setSortBy] = useState("soonest_expiry");

  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isUploadModalOpen, setIsUploadModalOpen] = useState(false);

  const queryParams = new URLSearchParams();
  if (statusFilter) queryParams.set("status", statusFilter);
  if (categoryFilter) queryParams.set("category", categoryFilter);
  if (searchQuery) queryParams.set("q", searchQuery);
  if (sortBy) queryParams.set("sort", sortBy);

  const { data, isLoading, error } = useQuery<ApplianceListResponse>({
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

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-8">
      {/* Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-text">Your Appliances</h1>
          <p className="text-xs text-muted mt-1">
            {data?.total ?? 0} tracked appliances with active warranty monitoring
          </p>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={() => setIsUploadModalOpen(true)}
            className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-border bg-surface text-text hover:bg-bg text-xs font-semibold shadow-sm transition-colors"
          >
            <UploadCloud className="w-4 h-4 text-primary" />
            <span>Upload Document</span>
          </button>

          <button
            onClick={() => setIsModalOpen(true)}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-primary text-primary-fg text-xs font-semibold shadow-sm hover:opacity-95 transition-opacity"
          >
            <Plus className="w-4 h-4" />
            <span>Add Appliance</span>
          </button>
        </div>
      </div>

      {/* Summary Strip (Clickable per DESIGN.md 5.1) */}
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mb-8">
        <button
          onClick={() => setStatusFilter((prev) => (prev === "active" ? "" : "active"))}
          className={`p-4 rounded-xl border transition-all text-left ${
            statusFilter === "active"
              ? "bg-emerald-50/80 border-emerald-400 ring-2 ring-emerald-500/20"
              : "bg-surface border-border hover:border-emerald-200"
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-muted">Active</span>
            <ShieldCheck className="w-4 h-4 text-emerald-600" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.stats.active ?? 0}
          </div>
        </button>

        <button
          onClick={() => setStatusFilter((prev) => (prev === "expiring_soon" ? "" : "expiring_soon"))}
          className={`p-4 rounded-xl border transition-all text-left ${
            statusFilter === "expiring_soon"
              ? "bg-amber-50/80 border-amber-400 ring-2 ring-amber-500/20"
              : "bg-surface border-border hover:border-amber-200"
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-muted">Expiring soon</span>
            <Clock className="w-4 h-4 text-amber-600" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.stats.expiring_soon ?? 0}
          </div>
        </button>

        <button
          onClick={() => setStatusFilter((prev) => (prev === "expired" ? "" : "expired"))}
          className={`p-4 rounded-xl border transition-all text-left ${
            statusFilter === "expired"
              ? "bg-rose-50/80 border-rose-400 ring-2 ring-rose-500/20"
              : "bg-surface border-border hover:border-rose-200"
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-muted">Expired</span>
            <AlertTriangle className="w-4 h-4 text-rose-600" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.stats.expired ?? 0}
          </div>
        </button>

        <button
          onClick={() => setStatusFilter("")}
          className={`p-4 rounded-xl border transition-all text-left ${
            statusFilter === ""
              ? "bg-slate-100/70 border-slate-400 ring-2 ring-slate-400/20"
              : "bg-surface border-border hover:border-slate-300"
          }`}
        >
          <div className="flex items-center justify-between mb-1.5">
            <span className="text-xs font-medium text-muted">All tracked</span>
            <Layers className="w-4 h-4 text-slate-600" />
          </div>
          <div className="text-2xl font-bold text-text tabular-nums">
            {data?.total ?? 0}
          </div>
        </button>
      </div>

      {/* Filter and Search Bar */}
      <div className="flex flex-col sm:flex-row items-center gap-3 mb-6">
        <div className="relative w-full sm:flex-1">
          <Search className="w-4 h-4 text-muted absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            placeholder="Search appliance, brand, or model..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-2 text-xs bg-surface border border-border rounded-lg text-text placeholder:text-muted focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
          />
        </div>

        <div className="flex items-center gap-2 w-full sm:w-auto">
          <div className="relative flex-1 sm:w-44">
            <select
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
            >
              <option value="">All Categories</option>
              {APPLIANCE_CATEGORIES.map((cat) => (
                <option key={cat} value={cat}>
                  {cat.replace("_", " ").toUpperCase()}
                </option>
              ))}
            </select>
          </div>

          <div className="relative flex-1 sm:w-44">
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              className="w-full px-3 py-2 text-xs bg-surface border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
            >
              <option value="soonest_expiry">Soonest Expiry</option>
              <option value="latest_expiry">Latest Expiry</option>
              <option value="newest">Recently Added</option>
              <option value="name">Name (A-Z)</option>
            </select>
          </div>
        </div>
      </div>

      {/* Main Grid / Skeletons / Empty State */}
      {isLoading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div
              key={i}
              className="bg-surface rounded-xl border border-border p-5 animate-pulse space-y-3"
            >
              <div className="flex items-center justify-between">
                <div className="w-10 h-10 rounded-lg bg-slate-200 dark:bg-slate-800" />
                <div className="w-20 h-5 rounded-full bg-slate-200 dark:bg-slate-800" />
              </div>
              <div className="w-3/4 h-4 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="w-1/2 h-3 rounded bg-slate-200 dark:bg-slate-800" />
              <div className="w-full h-1.5 rounded-full bg-slate-200 dark:bg-slate-800 pt-2" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="bg-rose-50 border border-rose-200 text-rose-700 p-6 rounded-xl text-center">
          <p className="text-sm font-semibold">Failed to load appliances</p>
          <p className="text-xs mt-1">Please try refreshing the page.</p>
        </div>
      ) : data?.items.length === 0 ? (
        <div className="bg-surface rounded-xl border border-border p-12 text-center flex flex-col items-center">
          <div className="w-14 h-14 rounded-full bg-primary/10 text-primary flex items-center justify-center mb-4">
            <Filter className="w-6 h-6" />
          </div>
          <h3 className="text-base font-bold text-text mb-1">
            {statusFilter || categoryFilter || searchQuery
              ? "No appliances match your filter"
              : "No appliances yet"}
          </h3>
          <p className="text-xs text-muted max-w-sm mb-6">
            {statusFilter || categoryFilter || searchQuery
              ? "Try adjusting your search query or reset the filters to see all appliances."
              : "Add your first bill or appliance details. We'll track warranty expiry dates and keep your manuals handy."}
          </p>
          <button
            onClick={() => {
              if (statusFilter || categoryFilter || searchQuery) {
                setStatusFilter("");
                setCategoryFilter("");
                setSearchQuery("");
              } else {
                setIsModalOpen(true);
              }
            }}
            className="px-4 py-2 rounded-lg bg-primary text-primary-fg text-xs font-semibold hover:opacity-95 transition-opacity"
          >
            {statusFilter || categoryFilter || searchQuery ? "Clear filters" : "Add first appliance"}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {data?.items.map((appliance) => (
            <ApplianceCard key={appliance.id} appliance={appliance} />
          ))}
        </div>
      )}

      {/* Add Modal */}
      <ApplianceFormModal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        onSubmit={async (data) => {
          await createMutation.mutateAsync(data);
        }}
      />

      {/* Upload Modal */}
      {isUploadModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
          <div className="bg-surface border border-border w-full max-w-lg rounded-xl shadow-xl overflow-hidden flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-border">
              <h2 className="text-base font-bold text-text">Upload Document</h2>
              <button
                onClick={() => setIsUploadModalOpen(false)}
                className="text-muted hover:text-text p-1 rounded-lg hover:bg-bg transition-colors"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <div className="p-6">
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
