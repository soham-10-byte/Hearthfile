import React, { useState } from "react";
import { X } from "lucide-react";
import {
  APPLIANCE_CATEGORIES,
  ApplianceCategory,
  CreateApplianceInput,
  ApplianceDTO,
} from "@homevault/shared";

interface ApplianceFormModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSubmit: (data: CreateApplianceInput) => Promise<void>;
  initialData?: ApplianceDTO | null;
}

export function ApplianceFormModal({
  isOpen,
  onClose,
  onSubmit,
  initialData,
}: ApplianceFormModalProps) {
  if (!isOpen) return null;

  const [name, setName] = useState(initialData?.name || "");
  const [brand, setBrand] = useState(initialData?.brand || "");
  const [model, setModel] = useState(initialData?.model || "");
  const [serialNumber, setSerialNumber] = useState(initialData?.serialNumber || "");
  const [category, setCategory] = useState<ApplianceCategory | "">(initialData?.category || "");

  const [purchaseDate, setPurchaseDate] = useState(initialData?.purchase.date || "");
  const [seller, setSeller] = useState(initialData?.purchase.seller || "");
  const [amount, setAmount] = useState(initialData?.purchase.amount?.toString() || "");
  const [invoiceNumber, setInvoiceNumber] = useState(initialData?.purchase.invoiceNumber || "");

  const [warrantyMonths, setWarrantyMonths] = useState(initialData?.warranty.durationMonths?.toString() || "");
  const [warrantyEndDate, setWarrantyEndDate] = useState(initialData?.warranty.endDate || "");
  const [warrantyTerms, setWarrantyTerms] = useState(initialData?.warranty.terms || "");

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSubmitting(true);

    try {
      await onSubmit({
        name,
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
      });
      onClose();
    } catch (err: any) {
      setError(err?.message || "Failed to save appliance");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-150">
      <div className="bg-surface border border-border w-full max-w-lg rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[90vh]">
        <div className="flex items-center justify-between px-6 py-4 border-b border-border">
          <h2 className="text-lg font-bold text-text">
            {initialData ? "Edit Appliance" : "Add Appliance Manually"}
          </h2>
          <button
            onClick={onClose}
            className="text-muted hover:text-text p-1 rounded-lg hover:bg-bg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="overflow-y-auto p-6 space-y-5">
          {error && (
            <div className="p-3 bg-rose-50 border border-rose-200 text-rose-700 text-xs rounded-lg">
              {error}
            </div>
          )}

          {/* Product Info */}
          <div>
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-2">
              Appliance Information
            </h3>
            <div className="space-y-3">
              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Product Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. LG 7kg Front Load Washing Machine"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text mb-1">Brand</label>
                  <input
                    type="text"
                    placeholder="e.g. LG, Daikin"
                    value={brand}
                    onChange={(e) => setBrand(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text mb-1">Category</label>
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
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-text mb-1">Model Number</label>
                  <input
                    type="text"
                    placeholder="e.g. FHM1207ZDL"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-text mb-1">Serial Number</label>
                  <input
                    type="text"
                    placeholder="e.g. SN-889102"
                    value={serialNumber}
                    onChange={(e) => setSerialNumber(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary font-mono"
                  />
                </div>
              </div>
            </div>
          </div>

          {/* Purchase Info */}
          <div className="pt-3 border-t border-border">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-2">
              Purchase Details
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text mb-1">Purchase Date</label>
                <input
                  type="date"
                  value={purchaseDate}
                  onChange={(e) => setPurchaseDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text mb-1">Price Paid (₹)</label>
                <input
                  type="number"
                  placeholder="e.g. 32990"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-3">
              <div>
                <label className="block text-xs font-semibold text-text mb-1">Seller / Store</label>
                <input
                  type="text"
                  placeholder="e.g. Croma, Amazon"
                  value={seller}
                  onChange={(e) => setSeller(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text mb-1">Invoice Number</label>
                <input
                  type="text"
                  placeholder="e.g. INV-2024-998"
                  value={invoiceNumber}
                  onChange={(e) => setInvoiceNumber(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>
            </div>
          </div>

          {/* Warranty Info */}
          <div className="pt-3 border-t border-border">
            <h3 className="text-xs font-bold text-muted uppercase tracking-wider mb-2">
              Warranty Details
            </h3>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Duration (Months)
                </label>
                <input
                  type="number"
                  placeholder="e.g. 24"
                  value={warrantyMonths}
                  onChange={(e) => setWarrantyMonths(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-text mb-1">
                  Warranty End Date
                </label>
                <input
                  type="date"
                  value={warrantyEndDate}
                  onChange={(e) => setWarrantyEndDate(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
                />
              </div>
            </div>

            <div className="mt-3">
              <label className="block text-xs font-semibold text-text mb-1">
                Warranty Terms & Notes
              </label>
              <textarea
                rows={2}
                placeholder="e.g. 2 years comprehensive, 10 years on motor"
                value={warrantyTerms}
                onChange={(e) => setWarrantyTerms(e.target.value)}
                className="w-full px-3 py-2 text-sm bg-bg border border-border rounded-lg text-text focus:outline-none focus:ring-2 focus:ring-primary/40 focus:border-primary"
              />
            </div>
          </div>

          <div className="pt-4 border-t border-border flex justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 rounded-lg border border-border text-xs font-medium text-muted hover:text-text hover:bg-bg transition-colors"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="px-5 py-2 rounded-lg bg-primary text-primary-fg text-xs font-semibold hover:opacity-95 transition-opacity disabled:opacity-50"
            >
              {isSubmitting ? "Saving..." : initialData ? "Save Changes" : "Create Appliance"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
