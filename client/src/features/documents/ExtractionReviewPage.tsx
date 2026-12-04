import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  FileText,
  RotateCw,
  Sparkles,
} from "lucide-react";
import {
  APPLIANCE_CATEGORIES,
  ApplianceCategory,
  CreateApplianceInput,
  ExtractionData,
  ApplianceDTO,
} from "@homevault/shared";
import { apiFetch } from "../../lib/api";
import { ConfidenceField } from "../../components/ConfidenceField";
import { ProcessingStatus } from "../../components/ProcessingStatus";

interface DocumentDetailResponse {
  document: {
    id: string;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    status: string;
    extraction?: {
      data: ExtractionData;
      confidence: Record<string, number>;
      promptVersion: string;
      model: string;
    } | null;
    failure?: {
      step: string;
      message: string;
    } | null;
  };
}

export function ExtractionReviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();

  // Poll status while queued or processing per DESIGN.md section 10
  const { data, isLoading, refetch } = useQuery<DocumentDetailResponse>({
    queryKey: ["document", id],
    queryFn: () => apiFetch(`/api/documents/${id}`),
    enabled: !!id,
    refetchInterval: (query) => {
      const status = query.state.data?.document.status;
      return status === "queued" || status === "processing" ? 2000 : false;
    },
  });

  const doc = data?.document;
  const extraction = doc?.extraction?.data;
  const confidence = doc?.extraction?.confidence || {};

  // Form states initialized from AI extraction
  const [name, setName] = useState("");
  const [brand, setBrand] = useState("");
  const [model, setModel] = useState("");
  const [serialNumber, setSerialNumber] = useState("");
  const [category, setCategory] = useState<ApplianceCategory | "">("");

  const [purchaseDate, setPurchaseDate] = useState("");
  const [seller, setSeller] = useState("");
  const [amount, setAmount] = useState("");
  const [invoiceNumber, setInvoiceNumber] = useState("");

  const [warrantyMonths, setWarrantyMonths] = useState("");
  const [warrantyEndDate, setWarrantyEndDate] = useState("");
  const [warrantyTerms, setWarrantyTerms] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [showMobilePreview, setShowMobilePreview] = useState(false);

  // Sync AI extraction values into form when available
  useEffect(() => {
    if (extraction) {
      setName(extraction.product.name || `${extraction.product.brand || ""} Appliance`.trim());
      setBrand(extraction.product.brand || "");
      setModel(extraction.product.model || "");
      setSerialNumber(extraction.product.serialNumber || "");
      setCategory(extraction.product.category || "");

      setPurchaseDate(extraction.purchase.date || "");
      setSeller(extraction.purchase.seller || "");
      setAmount(extraction.purchase.amount !== null && extraction.purchase.amount !== undefined ? extraction.purchase.amount.toString() : "");
      setInvoiceNumber(extraction.purchase.invoiceNumber || "");

      setWarrantyMonths(
        extraction.warranty.durationMonths !== null && extraction.warranty.durationMonths !== undefined
          ? extraction.warranty.durationMonths.toString()
          : ""
      );
      setWarrantyEndDate(extraction.warranty.endDate || "");
      setWarrantyTerms(extraction.warranty.terms || "");
    }
  }, [extraction]);

  // Check for potential duplicate appliance (P1 US-5)
  const { data: existingAppliances } = useQuery<{ items: ApplianceDTO[] }>({
    queryKey: ["appliances"],
    queryFn: () => apiFetch("/api/appliances"),
  });

  const duplicateMatch = existingAppliances?.items.find((item) => {
    if (serialNumber && item.serialNumber && serialNumber.toLowerCase() === item.serialNumber.toLowerCase()) {
      return true;
    }
    if (brand && model && item.brand && item.model) {
      return (
        brand.toLowerCase() === item.brand.toLowerCase() &&
        model.toLowerCase() === item.model.toLowerCase()
      );
    }
    return false;
  });

  const confirmMutation = useMutation({
    mutationFn: (payload: { fields: CreateApplianceInput; attachToApplianceId?: string }) =>
      apiFetch(`/api/documents/${id}/confirm`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res: any) => {
      queryClient.invalidateQueries({ queryKey: ["appliances"] });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      navigate(`/appliances/${res.appliance.id}`);
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => apiFetch(`/api/documents/${id}/retry`, { method: "POST" }),
    onSuccess: () => refetch(),
  });

  const handleConfirm = async (e: React.FormEvent, attachId?: string) => {
    e.preventDefault();
    setIsSubmitting(true);
    setSubmitError(null);

    try {
      await confirmMutation.mutateAsync({
        attachToApplianceId: attachId,
        fields: {
          name: name || "Appliance",
          brand: brand || null,
          model: model || null,
          serialNumber: serialNumber || null,
          category: category ? (category as ApplianceCategory) : null,
          purchase: {
            date: purchaseDate || null,
            seller: seller || null,
            amount: amount ? parseFloat(amount) : null,
            currency: "INR",
            invoiceNumber: invoiceNumber || null,
          },
          warranty: {
            durationMonths: warrantyMonths ? parseInt(warrantyMonths, 10) : null,
            endDate: warrantyEndDate || null,
            terms: warrantyTerms || null,
          },
          remindersMuted: false,
        },
      });
    } catch (err: any) {
      setSubmitError(err?.message || "Failed to confirm and save appliance.");
      setIsSubmitting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="max-w-page mx-auto px-4 py-16 flex items-center justify-center">
        <ProcessingStatus status="queued" />
      </div>
    );
  }

  if (doc?.status === "queued" || doc?.status === "processing") {
    return (
      <div className="max-w-page mx-auto px-4 py-16">
        <ProcessingStatus status={doc.status} />
      </div>
    );
  }

  if (doc?.status === "failed") {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center">
        <div className="w-12 h-12 rounded-full bg-rose-100 text-rose-600 flex items-center justify-center mx-auto mb-4">
          <AlertCircle className="w-6 h-6" />
        </div>
        <h2 className="text-lg font-bold text-text">Extraction Could Not Complete</h2>
        <p className="text-xs text-muted mt-1 mb-6">
          {doc.failure?.message || "We could not read the text clearly. You can retry or enter details manually."}
        </p>
        <div className="flex items-center justify-center gap-3">
          <button
            onClick={() => retryMutation.mutate()}
            className="inline-flex items-center gap-2 px-4 py-2 bg-primary text-primary-fg text-xs font-semibold rounded-lg hover:opacity-95"
          >
            <RotateCw className="w-4 h-4" />
            <span>Retry Extraction</span>
          </button>
          <Link
            to="/"
            className="px-4 py-2 border border-border text-xs font-medium rounded-lg text-muted hover:text-text"
          >
            Cancel
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-8">
      {/* Back button */}
      <Link
        to="/"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted hover:text-text mb-4 transition-colors"
      >
        <ArrowLeft className="w-3.5 h-3.5" />
        <span>Back to dashboard</span>
      </Link>

      {/* Top Review Banner per DESIGN.md 5.3 */}
      <div className="bg-teal-50/70 border border-teal-200 dark:bg-teal-950/30 dark:border-teal-800 rounded-xl p-4 mb-6 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" />
        <div>
          <h2 className="text-sm font-bold text-text">Review Extracted Appliance Facts</h2>
          <p className="text-xs text-muted mt-0.5">
            AI has extracted these fields from your document. Please verify or edit any details below before saving. Nothing is saved until you confirm.
          </p>
        </div>
      </div>

      {/* Duplicate Appliance Hint (P1 US-5) */}
      {duplicateMatch && (
        <div className="bg-amber-50 border border-amber-200 rounded-xl p-4 mb-6 flex items-center justify-between gap-4">
          <div className="text-xs">
            <span className="font-bold text-amber-900 block">Existing Appliance Match Found</span>
            <span className="text-amber-800">
              Looks like your existing <strong>{duplicateMatch.name}</strong> ({duplicateMatch.brand} {duplicateMatch.model}). Attach this bill to it instead?
            </span>
          </div>
          <button
            type="button"
            onClick={(e) => handleConfirm(e, duplicateMatch.id)}
            disabled={isSubmitting}
            className="px-3.5 py-1.5 bg-amber-600 text-white rounded-lg text-xs font-semibold hover:bg-amber-700 shrink-0"
          >
            Attach to Existing
          </button>
        </div>
      )}

      {/* Mobile Document Preview Toggle (<1024px) per DESIGN.md 5.3 & 9 */}
      <div className="lg:hidden mb-4">
        <button
          type="button"
          onClick={() => setShowMobilePreview((prev) => !prev)}
          className="w-full py-2.5 px-4 rounded-xl border border-border bg-surface text-xs font-semibold text-text flex items-center justify-center gap-2 shadow-sm"
        >
          <FileText className="w-4 h-4 text-primary" />
          <span>{showMobilePreview ? "Hide Uploaded Document" : "View Uploaded Document"}</span>
        </button>
      </div>

      {/* Two-Column Review Layout: Left = Document Preview, Right = Editable Form */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
        {/* Left Column: Document Preview */}
        <div
          className={`${
            showMobilePreview ? "block" : "hidden lg:block"
          } bg-surface rounded-xl border border-border p-4 lg:sticky lg:top-20 shadow-sm`}
        >
          <div className="flex items-center justify-between pb-3 mb-3 border-b border-border text-xs">
            <div className="flex items-center gap-2 truncate">
              <FileText className="w-4 h-4 text-primary" />
              <span className="font-semibold text-text truncate">{doc?.originalName}</span>
            </div>
            <a
              href={`/api/documents/${id}/file`}
              target="_blank"
              rel="noreferrer"
              className="text-primary hover:underline shrink-0 text-xs font-medium"
            >
              Open in new tab
            </a>
          </div>

          <div className="h-[600px] bg-bg rounded-lg overflow-hidden border border-border/60 flex items-center justify-center">
            {doc?.mimeType === "application/pdf" ? (
              <iframe
                src={`/api/documents/${id}/file#toolbar=0`}
                title="Document Preview"
                className="w-full h-full"
              />
            ) : (
              <img
                src={`/api/documents/${id}/file`}
                alt="Uploaded Document"
                className="max-h-full max-w-full object-contain"
              />
            )}
          </div>
        </div>

        {/* Right Column: Editable Form */}
        <form onSubmit={handleConfirm} className="space-y-6 bg-surface rounded-xl border border-border p-6 shadow-sm">
          {submitError && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
              {submitError}
            </div>
          )}

          {/* Group 1: Product Identification */}
          <div>
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-3 flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-primary" />
              <span>Product Details</span>
            </h3>

            <div className="space-y-3">
              <ConfidenceField label="Product Name *" confidence={confidence["product.name"]}>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </ConfidenceField>

              <div className="grid grid-cols-2 gap-3">
                <ConfidenceField label="Brand" confidence={confidence["product.brand"]}>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  />
                </ConfidenceField>

                <ConfidenceField label="Category" confidence={confidence["product.category"]}>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ApplianceCategory)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  >
                    <option value="">Select category...</option>
                    {APPLIANCE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {cat.replace("_", " ").toUpperCase()}
                      </option>
                    ))}
                  </select>
                </ConfidenceField>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <ConfidenceField label="Model Number" confidence={confidence["product.model"]}>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary font-mono"
                  />
                </ConfidenceField>

                <ConfidenceField label="Serial Number" confidence={confidence["product.serialNumber"]}>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary font-mono"
                  />
                </ConfidenceField>
              </div>
            </div>
          </div>

          {/* Group 2: Purchase Details */}
          <div className="pt-4 border-t border-border">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-3">
              Purchase Information
            </h3>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <ConfidenceField label="Purchase Date" confidence={confidence["purchase.date"]}>
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  />
                </ConfidenceField>

                <ConfidenceField label="Price Paid (₹)" confidence={confidence["purchase.amount"]}>
                  <input
                    type="number"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  />
                </ConfidenceField>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <ConfidenceField label="Seller / Store" confidence={confidence["purchase.seller"]}>
                  <input
                    type="text"
                    value={seller}
                    onChange={(e) => setSeller(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  />
                </ConfidenceField>

                <ConfidenceField label="Invoice Number" confidence={confidence["purchase.invoiceNumber"]}>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary font-mono"
                  />
                </ConfidenceField>
              </div>
            </div>
          </div>

          {/* Group 3: Warranty Details */}
          <div className="pt-4 border-t border-border">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-3">
              Warranty Details
            </h3>

            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3">
                <ConfidenceField label="Duration (Months)" confidence={confidence["warranty.durationMonths"]}>
                  <input
                    type="number"
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  />
                </ConfidenceField>

                <ConfidenceField
                  label="Warranty End Date"
                  confidence={confidence["warranty.endDate"]}
                  isDerived={!extraction?.warranty.endDate && !!warrantyEndDate}
                  derivedHint={!extraction?.warranty.endDate && !!warrantyEndDate ? "Derived from purchase date + duration" : undefined}
                >
                  <input
                    type="date"
                    value={warrantyEndDate}
                    onChange={(e) => setWarrantyEndDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  />
                </ConfidenceField>
              </div>

              <ConfidenceField label="Warranty Terms & Special Notes" confidence={confidence["warranty.terms"]}>
                <textarea
                  rows={2}
                  value={warrantyTerms}
                  onChange={(e) => setWarrantyTerms(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </ConfidenceField>
            </div>
          </div>

          {/* Submit Actions */}
          <div className="pt-4 border-t border-border flex items-center justify-between">
            <Link
              to="/"
              className="px-4 py-2 text-xs font-medium text-muted hover:text-text rounded-lg border border-border hover:bg-bg transition-colors"
            >
              Discard
            </Link>

            <button
              type="submit"
              disabled={isSubmitting}
              className="px-6 py-2.5 bg-primary text-primary-fg text-xs font-semibold rounded-lg shadow-sm hover:opacity-95 transition-opacity disabled:opacity-50"
            >
              {isSubmitting ? "Saving Appliance..." : "Confirm & Save Appliance"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
