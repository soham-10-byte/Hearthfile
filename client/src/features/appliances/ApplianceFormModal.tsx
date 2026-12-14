import React, { useEffect, useState } from "react";
import { AlertCircle, X } from "lucide-react";
import {
  APPLIANCE_CATEGORIES,
  ApplianceCategory,
  CreateApplianceInput,
  ApplianceDTO,
} from "@homevault/shared";
import { useToast } from "../../components/Toast";

interface ApplianceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateApplianceInput) => Promise<void>;
  initialData?: ApplianceDTO | null;
}

function formatCategoryLabel(category: string): string {
  const spaced = category.replace(/_/g, " ");
  return spaced.charAt(0).toUpperCase() + spaced.slice(1);
}

export function ApplianceFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
}: ApplianceFormModalProps) {
  const { showToast } = useToast();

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
  const [error, setError] = useState<string | null>(null);
  const [nameError, setNameError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setName(initialData?.name || "");
    setBrand(initialData?.brand || "");
    setModel(initialData?.model || "");
    setSerialNumber(initialData?.serialNumber || "");
    setCategory(initialData?.category || "");
    setPurchaseDate(initialData?.purchase.date || "");
    setSeller(initialData?.purchase.seller || "");
    setAmount(
      initialData?.purchase.amount !== null && initialData?.purchase.amount !== undefined
        ? initialData.purchase.amount.toString()
        : ""
    );
    setInvoiceNumber(initialData?.purchase.invoiceNumber || "");
    setWarrantyMonths(
      initialData?.warranty.durationMonths !== null &&
        initialData?.warranty.durationMonths !== undefined
        ? initialData.warranty.durationMonths.toString()
        : ""
    );
    setWarrantyEndDate(initialData?.warranty.endDate || "");
    setWarrantyTerms(initialData?.warranty.terms || "");
    setError(null);
    setNameError(null);
  }, [isOpen, initialData]);

  if (!isOpen) return null;

  const activeCurrency = initialData?.purchase.currency || "INR";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNameError(null);

    if (!name.trim()) {
      setNameError("Enter a product name to save this appliance.");
      return;
    }

    setIsSubmitting(true);

    try {
      await onSubmit({
        name: name.trim(),
        brand: brand.trim() || null,
        model: model.trim() || null,
        serialNumber: serialNumber.trim() || null,
        category: category ? (category as ApplianceCategory) : null,
        purchase: {
          date: purchaseDate || null,
          seller: seller.trim() || null,
          amount: amount ? parseFloat(amount) : null,
          currency: activeCurrency,
          invoiceNumber: invoiceNumber.trim() || null,
        },
        warranty: {
          durationMonths: warrantyMonths ? parseInt(warrantyMonths, 10) : null,
          endDate: warrantyEndDate || null,
          terms: warrantyTerms.trim() || null,
        },
        remindersMuted: initialData?.remindersMuted ?? false,
      });
      showToast(initialData ? "Appliance saved" : "Appliance added", "success");
      onClose();
    } catch (err: unknown) {
      const message =
        err instanceof Error && err.message
          ? err.message
          : "Could not save this appliance. Check your details and try again.";
      setError(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 transition-opacity duration-150">
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="appliance-form-title"
        className="bg-surface border border-border w-full max-w-lg rounded-card shadow-overlay overflow-hidden flex flex-col max-h-[90vh]"
      >
        <div className="flex items-center justify-between px-4 sm:px-6 py-4 border-b border-border">
          <h2 id="appliance-form-title" className="font-display text-lg font-bold text-text">
            {initialData ? "Edit appliance" : "Add appliance"}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close modal"
            className="min-h-[44px] min-w-[44px] -mr-2 inline-flex items-center justify-center rounded-control text-muted hover:text-text hover:bg-surface-sunken transition-colors duration-150"
          >
            <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
          </button>
        </div>

        <form onSubmit={handleSubmit} noValidate className="overflow-y-auto p-4 sm:p-6 space-y-5">
          {error && (
            <div
              role="alert"
              className="p-3 bg-expired-bg border border-expired text-expired text-sm font-semibold rounded-control flex items-center gap-2"
            >
              <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {/* Product Info */}
          <div>
            <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              Appliance details
            </h3>
            <div className="space-y-3">
              <div>
                <label
                  htmlFor="appliance-name"
                  className="block text-sm font-semibold text-text mb-1.5"
                >
                  Product name *
                </label>
                <input
                  id="appliance-name"
                  type="text"
                  required
                  aria-invalid={Boolean(nameError)}
                  aria-describedby={nameError ? "appliance-name-error" : undefined}
                  placeholder="e.g. LG 7kg Front Load Washing Machine"
                  value={name}
                  onChange={(e) => {
                    setName(e.target.value);
                    if (nameError) setNameError(null);
                  }}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted"
                />
                {nameError && (
                  <p
                    id="appliance-name-error"
                    className="mt-1.5 flex items-center gap-1.5 text-xs font-semibold text-expired"
                  >
                    <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                    <span>{nameError}</span>
                  </p>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="appliance-brand"
                    className="block text-sm font-semibold text-text mb-1.5"
                  >
                    Brand
                  </label>
                  <input
                    id="appliance-brand"
                    type="text"
                    placeholder="e.g. LG, Daikin"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted"
                  />
                </div>
                <div>
                  <label
                    htmlFor="appliance-category"
                    className="block text-sm font-semibold text-text mb-1.5"
                  >
                    Category
                  </label>
                  <select
                    id="appliance-category"
                    value={category}
                    onChange={(e) => setCategory(e.target.value as ApplianceCategory | "")}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text"
                  >
                    <option value="">Select category...</option>
                    {APPLIANCE_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {formatCategoryLabel(cat)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label
                    htmlFor="appliance-model"
                    className="block text-sm font-semibold text-text mb-1.5"
                  >
                    Model number
                  </label>
                  <input
                    id="appliance-model"
                    type="text"
                    placeholder="e.g. FHM1207ZDL"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted font-mono"
                  />
                </div>
                <div>
                  <label
                    htmlFor="appliance-serial"
                    className="block text-sm font-semibold text-text mb-1.5"
                  >
                    Serial number
                  </label>
                  <input
                    id="appliance-serial"
                    type="text"
                    placeholder="e.g. SN-889102"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Purchase Info */}
          <div className="pt-4 border-t border-border">
            <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              Purchase details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="appliance-purchase-date"
                  className="block text-sm font-semibold text-text mb-1.5"
                >
                  Purchase date
                </label>
                <input
                  id="appliance-purchase-date"
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="appliance-amount"
                  className="block text-sm font-semibold text-text mb-1.5"
                >
                  Price paid ({activeCurrency})
                </label>
                <input
                  id="appliance-amount"
                  type="number"
                  min="0"
                  step="any"
                  placeholder="e.g. 32990"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted tabular-nums"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mt-3">
              <div>
                <label
                  htmlFor="appliance-seller"
                  className="block text-sm font-semibold text-text mb-1.5"
                >
                  Seller or store
                </label>
                <input
                  id="appliance-seller"
                  type="text"
                  placeholder="e.g. Croma, Amazon"
                  value={seller}
                  onChange={(e) => setSeller(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted"
                />
              </div>
              <div>
                <label
                  htmlFor="appliance-invoice"
                  className="block text-sm font-semibold text-text mb-1.5"
                >
                  Invoice number
                </label>
                <input
                  id="appliance-invoice"
                  type="text"
                  placeholder="e.g. INV-2024-998"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted font-mono"
                />
              </div>
            </div>
          </div>

          {/* Warranty Info */}
          <div className="pt-4 border-t border-border">
            <h3 className="text-xs font-semibold text-muted uppercase tracking-wider mb-3">
              Warranty details
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label
                  htmlFor="appliance-warranty-months"
                  className="block text-sm font-semibold text-text mb-1.5"
                >
                  Duration (months)
                </label>
                <input
                  id="appliance-warranty-months"
                  type="number"
                  min="1"
                  max="240"
                  placeholder="e.g. 24"
                  value={warrantyMonths}
                  onChange={(e) => setWarrantyMonths(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted tabular-nums"
                />
              </div>
              <div>
                <label
                  htmlFor="appliance-warranty-end"
                  className="block text-sm font-semibold text-text mb-1.5"
                >
                  Warranty end date
                </label>
                <input
                  id="appliance-warranty-end"
                  type="date"
                  value={warrantyEndDate}
                  onChange={(e) => setWarrantyEndDate(e.target.value)}
                  className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text tabular-nums"
                />
              </div>
            </div>

            <div className="mt-3">
              <label
                htmlFor="appliance-warranty-terms"
                className="block text-sm font-semibold text-text mb-1.5"
              >
                Warranty terms and notes
              </label>
              <textarea
                id="appliance-warranty-terms"
                rows={2}
                placeholder="e.g. 2 years comprehensive, 10 years on motor"
                value={warrantyTerms}
                onChange={(e) => setWarrantyTerms(e.target.value)}
                className="w-full min-h-[44px] px-3 py-2 text-base bg-surface border border-border-strong rounded-control text-text placeholder:text-muted"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-border flex flex-col-reverse sm:flex-row sm:justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="min-h-[44px] px-4 py-2 rounded-control border border-border-strong bg-surface text-sm font-semibold text-text hover:bg-surface-sunken transition-colors duration-150"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="min-h-[44px] px-5 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150 disabled:opacity-50"
            >
              {isSubmitting ? "Saving..." : initialData ? "Save changes" : "Add appliance"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
