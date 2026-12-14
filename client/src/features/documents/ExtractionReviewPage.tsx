import React, { useState, useEffect } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ArrowLeft,
  ShieldCheck,
  AlertCircle,
  FileText,
  RotateCw,
  Tag,
} from "lucide-react";
import {
  APPLIANCE_CATEGORIES,
  ApplianceCategory,
  CreateApplianceInput,
  DocumentKind,
  ExtractionData,
  ApplianceDTO,
} from "@homevault/shared";
import { apiFetch } from "../../lib/api";
import { formatHearthDate, formatCurrency } from "../../lib/format";
import { useToast } from "../../components/Toast";
import { ConfidenceField } from "../../components/ConfidenceField";
import { ProcessingStatus } from "../../components/ProcessingStatus";

interface DocumentDetailResponse {
  document: {
    id: string;
    kind?: DocumentKind;
    originalName: string;
    mimeType: string;
    sizeBytes: number;
    status: string;
    createdAt?: string;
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

function formatCategoryOption(category: string): string {
  const spaced = category.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function ExtractionReviewPage() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  // Poll status while queued or processing
  const { data, isLoading, error, refetch } = useQuery<DocumentDetailResponse>({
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
  const [currency, setCurrency] = useState("INR");
  const [invoiceNumber, setInvoiceNumber] = useState("");

  const [warrantyMonths, setWarrantyMonths] = useState("");
  const [warrantyEndDate, setWarrantyEndDate] = useState("");
  const [warrantyTerms, setWarrantyTerms] = useState("");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);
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
      setAmount(
        extraction.purchase.amount !== null && extraction.purchase.amount !== undefined
          ? extraction.purchase.amount.toString()
          : ""
      );
      setCurrency(extraction.purchase.currency || "INR");
      setInvoiceNumber(extraction.purchase.invoiceNumber || "");

      setWarrantyMonths(
        extraction.warranty.durationMonths !== null &&
          extraction.warranty.durationMonths !== undefined
          ? extraction.warranty.durationMonths.toString()
          : ""
      );
      setWarrantyEndDate(extraction.warranty.endDate || "");
      setWarrantyTerms(extraction.warranty.terms || "");
    }
  }, [extraction]);

  // Check for potential duplicate appliance
  const { data: existingAppliances } = useQuery<{ items: ApplianceDTO[] }>({
    queryKey: ["appliances"],
    queryFn: () => apiFetch("/api/appliances"),
  });

  const duplicateMatch = existingAppliances?.items.find((item) => {
    if (
      serialNumber &&
      item.serialNumber &&
      serialNumber.toLowerCase() === item.serialNumber.toLowerCase()
    ) {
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

  const isReceiptKind = !doc?.kind || doc.kind === "invoice" || doc.kind === "warranty_card";

  const confirmMutation = useMutation({
    mutationFn: (payload: { fields: CreateApplianceInput; attachToApplianceId?: string }) =>
      apiFetch<{ appliance: { id: string } }>(`/api/documents/${id}/confirm`, {
        method: "POST",
        body: JSON.stringify(payload),
      }),
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["appliances"] });
      queryClient.invalidateQueries({ queryKey: ["documents"] });
      showToast(isReceiptKind ? "Receipt saved" : "Appliance saved", "success");
      navigate(`/appliances/${res.appliance.id}`);
    },
  });

  const retryMutation = useMutation({
    mutationFn: () => apiFetch(`/api/documents/${id}/retry`, { method: "POST" }),
    onSuccess: () => refetch(),
  });

  const handleConfirm = async (e: React.FormEvent, attachId?: string) => {
    e.preventDefault();
    setSubmitError(null);
    setNameError(null);

    if (!attachId && !name.trim()) {
      setNameError("Enter a product name before saving.");
      return;
    }

    setIsSubmitting(true);

    try {
      await confirmMutation.mutateAsync({
        attachToApplianceId: attachId,
        fields: {
          name: name.trim() || "Appliance",
          brand: brand.trim() || null,
          model: model.trim() || null,
          serialNumber: serialNumber.trim() || null,
          category: category ? (category as ApplianceCategory) : null,
          purchase: {
            date: purchaseDate || null,
            seller: seller.trim() || null,
            amount: amount ? parseFloat(amount) : null,
            currency: currency || "INR",
            invoiceNumber: invoiceNumber.trim() || null,
          },
          warranty: {
            durationMonths: warrantyMonths ? parseInt(warrantyMonths, 10) : null,
            endDate: warrantyEndDate || null,
            terms: warrantyTerms.trim() || null,
          },
          remindersMuted: false,
        },
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Could not save this receipt. Check the details and try again.";
      setSubmitError(message);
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

  if (error || !doc) {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-pill bg-expired-bg text-expired flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-display text-lg font-bold text-text">Could not load document</h1>
          <p className="text-sm text-muted mt-1">
            This file may have been deleted or could not be fetched right now.
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => refetch()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold rounded-control transition-colors duration-150"
          >
            <RotateCw className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Try again</span>
          </button>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center px-4 py-2 border border-border-strong bg-surface text-sm font-semibold rounded-control text-text hover:bg-surface-sunken transition-colors duration-150"
          >
            Back to home
          </Link>
        </div>
      </div>
    );
  }

  if (doc.status === "queued" || doc.status === "processing") {
    return (
      <div className="max-w-page mx-auto px-4 py-16">
        <ProcessingStatus status={doc.status} />
      </div>
    );
  }

  if (doc.status === "failed") {
    return (
      <div className="max-w-md mx-auto px-4 py-16 text-center space-y-4">
        <div className="w-12 h-12 rounded-pill bg-expired-bg text-expired flex items-center justify-center mx-auto">
          <AlertCircle className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
        </div>
        <div>
          <h1 className="font-display text-lg font-bold text-text">
            Could not read this document
          </h1>
          <p className="text-sm text-muted mt-1">
            {doc.failure?.message ||
              "We could not read the text clearly. Try again or upload a clearer photo."}
          </p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-3">
          <button
            type="button"
            onClick={() => retryMutation.mutate()}
            className="min-h-[44px] inline-flex items-center gap-2 px-4 py-2 bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold rounded-control transition-colors duration-150"
          >
            <RotateCw className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
            <span>Retry reading</span>
          </button>
          <Link
            to="/"
            className="min-h-[44px] inline-flex items-center px-4 py-2 border border-border-strong bg-surface text-sm font-semibold rounded-control text-text hover:bg-surface-sunken transition-colors duration-150"
          >
            Cancel
          </Link>
        </div>
      </div>
    );
  }

  const parsedAmount = amount ? parseFloat(amount) : NaN;
  const formattedAmountHint = !Number.isNaN(parsedAmount)
    ? formatCurrency(parsedAmount, currency)
    : "";
  const formattedPurchaseDateHint = formatHearthDate(purchaseDate);
  const formattedWarrantyEndHint = formatHearthDate(warrantyEndDate);

  return (
    <div className="max-w-page mx-auto px-4 sm:px-6 py-6 sm:py-8">
      {/* Back link */}
      <Link
        to="/"
        className="inline-flex items-center gap-2 min-h-[44px] text-sm font-semibold text-muted hover:text-text mb-4 transition-colors duration-150"
      >
        <ArrowLeft className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>Back to home</span>
      </Link>

      {/* Top Review Banner */}
      <div className="bg-surface-sunken border border-border rounded-card p-4 sm:p-6 mb-6 flex items-start gap-3">
        <ShieldCheck className="w-5 h-5 text-primary shrink-0 mt-0.5" strokeWidth={1.75} aria-hidden="true" />
        <div>
          <h1 className="font-display text-xl sm:text-2xl font-bold text-text">
            Review extracted details
          </h1>
          <p className="text-sm text-muted mt-1 max-w-[70ch]">
            Check or edit the details extracted from your file before saving. Nothing is saved until you confirm.
          </p>
        </div>
      </div>

      {/* Duplicate Appliance Hint */}
      {duplicateMatch && (
        <div className="bg-expiring-bg border border-expiring rounded-card p-4 sm:p-6 mb-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="text-sm space-y-1 min-w-0">
            <span className="font-bold text-expiring block">Existing appliance match found</span>
            <p className="text-text">
              This looks like your saved <strong>{duplicateMatch.name}</strong>
              {duplicateMatch.brand || duplicateMatch.model
                ? ` (${[duplicateMatch.brand, duplicateMatch.model].filter(Boolean).join(" ")})`
                : ""}
              .
              {duplicateMatch.warranty.endDate && (
                <span className="tabular-nums">
                  {" "}
                  Covered until {formatHearthDate(duplicateMatch.warranty.endDate)}.
                </span>
              )}{" "}
              Attach this file to it instead?
            </p>
          </div>
          <button
            type="button"
            onClick={(e) => handleConfirm(e, duplicateMatch.id)}
            disabled={isSubmitting}
            className="min-h-[44px] px-4 py-2 bg-surface border border-border-strong text-text hover:bg-surface-sunken rounded-control text-sm font-semibold shrink-0 transition-colors duration-150"
          >
            Attach to existing
          </button>
        </div>
      )}

      {/* Mobile Document Preview Toggle (<1024px) */}
      <div className="lg:hidden mb-4">
        <button
          type="button"
          onClick={() => setShowMobilePreview((prev) => !prev)}
          className="w-full min-h-[44px] py-2.5 px-4 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text flex items-center justify-center gap-2 hover:bg-surface-sunken transition-colors duration-150"
        >
          <FileText className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{showMobilePreview ? "Hide uploaded file" : "View uploaded file"}</span>
        </button>
      </div>

      {/* Two-Column Review Layout */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start">
        {/* Left Column: Document Preview */}
        <div
          className={`${
            showMobilePreview ? "block" : "hidden lg:block"
          } bg-surface rounded-card border border-border p-4 sm:p-6 lg:sticky lg:top-6`}
        >
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-3 border-b border-border">
            <div className="flex items-center gap-2 min-w-0">
              <FileText className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <div className="min-w-0">
                <p className="text-sm font-semibold text-text truncate">{doc.originalName}</p>
                <p className="text-xs text-muted tabular-nums">
                  {(doc.sizeBytes / (1024 * 1024)).toFixed(2)} MB
                  {doc.createdAt ? ` · ${formatHearthDate(doc.createdAt)}` : ""}
                </p>
              </div>
            </div>
            <a
              href={`/api/documents/${id}/file`}
              target="_blank"
              rel="noreferrer"
              className="inline-flex items-center min-h-[44px] px-2 text-primary hover:underline shrink-0 text-sm font-semibold"
            >
              Open in new tab
            </a>
          </div>

          <div className="h-[400px] sm:h-[600px] bg-bg rounded-control overflow-hidden border border-border flex items-center justify-center">
            {doc.mimeType === "application/pdf" ? (
              <iframe
                src={`/api/documents/${id}/file#toolbar=0`}
                title="Document preview"
                className="w-full h-full"
              />
            ) : (
              <img
                src={`/api/documents/${id}/file`}
                alt="Uploaded document"
                className="max-h-full max-w-full object-contain"
              />
            )}
          </div>
        </div>

        {/* Right Column: Editable Form */}
        <form
          onSubmit={handleConfirm}
          noValidate
          className="space-y-6 bg-surface rounded-card border border-border p-4 sm:p-6"
        >
          {submitError && (
            <div
              role="alert"
              className="p-3 bg-expired-bg border border-expired text-expired text-sm font-semibold rounded-control flex items-center gap-2"
            >
              <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{submitError}</span>
            </div>
          )}

          {/* Group 1: Product Identification */}
          <div>
            <h2 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3 flex items-center gap-2">
              <Tag className="w-5 h-5 text-primary shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>Product details</span>
            </h2>

            <div className="space-y-3">
              <ConfidenceField
                label="Product name *"
                confidence={confidence["product.name"]}
                error={nameError || undefined}
              >
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
                />
              </ConfidenceField>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ConfidenceField label="Brand" confidence={confidence["product.brand"]}>
                  <input
                    type="text"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
                  />
                </ConfidenceField>

                <ConfidenceField label="Category" confidence={confidence["product.category"]}>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ApplianceCategory | "")}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
                  >
                    <option value="">Select category...</option>
                    {APPLIANCE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatCategoryOption(cat)}
                      </option>
                    ))}
                  </select>
                </ConfidenceField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ConfidenceField label="Model number" confidence={confidence["product.model"]}>
                  <input
                    type="text"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text font-mono"
                  />
                </ConfidenceField>

                <ConfidenceField label="Serial number" confidence={confidence["product.serialNumber"]}>
                  <input
                    type="text"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text font-mono"
                  />
                </ConfidenceField>
              </div>
            </div>
          </div>

          {/* Group 2: Purchase Details */}
          <div className="pt-4 border-t border-border">
            <h2 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              Purchase information
            </h2>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ConfidenceField
                  label="Purchase date"
                  confidence={confidence["purchase.date"]}
                  derivedHint={
                    formattedPurchaseDateHint ? `Shown as ${formattedPurchaseDateHint}` : undefined
                  }
                >
                  <input
                    type="date"
                    value={purchaseDate}
                    onChange={(e) => setPurchaseDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text tabular-nums"
                  />
                </ConfidenceField>

                <ConfidenceField
                  label={`Price paid (${currency})`}
                  confidence={confidence["purchase.amount"]}
                  derivedHint={formattedAmountHint ? `Formatted: ${formattedAmountHint}` : undefined}
                >
                  <input
                    type="number"
                    min="0"
                    step="any"
                    value={amount}
                    onChange={(e) => setAmount(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text tabular-nums"
                  />
                </ConfidenceField>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ConfidenceField label="Seller or store" confidence={confidence["purchase.seller"]}>
                  <input
                    type="text"
                    value={seller}
                    onChange={(e) => setSeller(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
                  />
                </ConfidenceField>

                <ConfidenceField label="Invoice number" confidence={confidence["purchase.invoiceNumber"]}>
                  <input
                    type="text"
                    value={invoiceNumber}
                    onChange={(e) => setInvoiceNumber(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text font-mono"
                  />
                </ConfidenceField>
              </div>
            </div>
          </div>

          {/* Group 3: Warranty Details */}
          <div className="pt-4 border-t border-border">
            <h2 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              Warranty details
            </h2>

            <div className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <ConfidenceField
                  label="Duration (months)"
                  confidence={confidence["warranty.durationMonths"]}
                >
                  <input
                    type="number"
                    min="1"
                    max="240"
                    value={warrantyMonths}
                    onChange={(e) => setWarrantyMonths(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text tabular-nums"
                  />
                </ConfidenceField>

                <ConfidenceField
                  label="Warranty end date"
                  confidence={confidence["warranty.endDate"]}
                  isDerived={!extraction?.warranty.endDate && !!warrantyEndDate}
                  derivedHint={
                    !extraction?.warranty.endDate && !!warrantyEndDate
                      ? `Derived from purchase date and duration${
                          formattedWarrantyEndHint ? ` (${formattedWarrantyEndHint})` : ""
                        }`
                      : formattedWarrantyEndHint
                        ? `Ends ${formattedWarrantyEndHint}`
                        : undefined
                  }
                >
                  <input
                    type="date"
                    value={warrantyEndDate}
                    onChange={(e) => setWarrantyEndDate(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text tabular-nums"
                  />
                </ConfidenceField>
              </div>

              <ConfidenceField
                label="Warranty terms and notes"
                confidence={confidence["warranty.terms"]}
              >
                <textarea
                  rows={2}
                  value={warrantyTerms}
                  onChange={(e) => setWarrantyTerms(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
                />
              </ConfidenceField>
            </div>
          </div>

          {/* Submit Actions */}
          <div className="pt-4 border-t border-border flex flex-col-reverse sm:flex-row sm:items-center sm:justify-between gap-3">
            <Link
              to="/"
              className="min-h-[44px] inline-flex items-center justify-center px-4 py-2 text-sm font-semibold text-text rounded-control border border-border-strong bg-surface hover:bg-surface-sunken transition-colors duration-150"
            >
              Discard
            </Link>

            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-6 py-2.5 bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold rounded-control transition-colors duration-150 disabled:opacity-50"
            >
              {isSubmitting
                ? isReceiptKind
                  ? "Saving receipt..."
                  : "Saving appliance..."
                : isReceiptKind
                  ? "Save receipt"
                  : "Save appliance"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
