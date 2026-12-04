import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, FileText, CheckCircle2, X, ShieldAlert } from "lucide-react";
import { DocumentKind } from "@homevault/shared";
import { authFetch } from "../lib/api";

interface UploadDropzoneProps {
  applianceId?: string;
  onUploadSuccess?: () => void;
  className?: string;
}

export function UploadDropzone({ applianceId, onUploadSuccess, className }: UploadDropzoneProps) {
  const navigate = useNavigate();
  const [dragActive, setDragActive] = useState(false);
  const [file, setFile] = useState<File | null>(null);
  const [kindHint, setKindHint] = useState<DocumentKind>("invoice");
  const [isUploading, setIsUploading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState(false);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDrag = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.type === "dragenter" || e.type === "dragover") {
      setDragActive(true);
    } else if (e.type === "dragleave") {
      setDragActive(false);
    }
  };

  const validateFile = (selectedFile: File): boolean => {
    setError(null);
    const validTypes = ["image/jpeg", "image/png", "application/pdf"];
    if (!validTypes.includes(selectedFile.type)) {
      setError("Please select a JPG, PNG, or PDF file.");
      return false;
    }
    const maxBytes = 15 * 1024 * 1024; // 15MB
    if (selectedFile.size > maxBytes) {
      setError("File is too large. Maximum size is 15 MB.");
      return false;
    }
    return true;
  };

  const handleDrop = (e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setDragActive(false);
    if (e.dataTransfer.files && e.dataTransfer.files[0]) {
      const dropped = e.dataTransfer.files[0];
      if (validateFile(dropped)) {
        setFile(dropped);
      }
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files[0]) {
      const selected = e.target.files[0];
      if (validateFile(selected)) {
        setFile(selected);
      }
    }
  };

  const handleUpload = async () => {
    if (!file) return;

    setIsUploading(true);
    setError(null);
    setProgress(20);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("kindHint", kindHint);
    if (applianceId) {
      formData.append("applianceId", applianceId);
    }

    try {
      setProgress(50);
      const res = await authFetch("/api/documents", {
        method: "POST",
        body: formData,
      });

      const data = await res.json().catch(() => ({}));

      if (!res.ok) {
        throw new Error(data?.error?.message || "Upload failed. Please try again.");
      }

      setProgress(100);
      setSuccess(true);
      setTimeout(() => {
        setFile(null);
        setSuccess(false);
        setProgress(0);
        if (onUploadSuccess) onUploadSuccess();
        if (data?.document?.id) {
          navigate(`/documents/${data.document.id}/review`);
        }
      }, 800);
    } catch (err: any) {
      setError(err?.message || "Failed to upload document");
      setProgress(0);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className={`bg-surface border border-border rounded-xl p-6 ${className || ""}`}>
      {/* Document Type Selector Segmented Control */}
      <div className="mb-4">
        <label className="block text-xs font-semibold text-text mb-2">Document Type</label>
        <div className="grid grid-cols-4 gap-2 bg-bg p-1 rounded-lg border border-border text-xs">
          {(
            [
              { id: "invoice", label: "Bill / Invoice" },
              { id: "warranty_card", label: "Warranty Card" },
              { id: "manual", label: "Manual" },
              { id: "other", label: "Other" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKindHint(item.id)}
              className={`py-1.5 px-2 rounded-md font-medium transition-colors text-center ${
                kindHint === item.id
                  ? "bg-surface text-primary shadow-sm font-semibold"
                  : "text-muted hover:text-text"
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Drag & Drop Area */}
      <div
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => !file && fileInputRef.current?.click()}
        className={`border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer flex flex-col items-center justify-center min-h-[170px] ${
          dragActive
            ? "border-primary bg-primary/5"
            : file
            ? "border-emerald-300 bg-emerald-50/30"
            : "border-border hover:border-primary/50 hover:bg-bg"
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept=".pdf,.png,.jpg,.jpeg,image/jpeg,image/png,application/pdf"
          onChange={handleFileChange}
          className="hidden"
        />

        {file ? (
          <div className="w-full max-w-sm flex flex-col items-center gap-3">
            <div className="w-12 h-12 rounded-xl bg-emerald-100 text-emerald-700 flex items-center justify-center">
              <FileText className="w-6 h-6" />
            </div>

            <div className="text-center w-full">
              <p className="font-semibold text-sm text-text truncate">{file.name}</p>
              <p className="text-xs text-muted mt-0.5">
                {(file.size / (1024 * 1024)).toFixed(2)} MB · {file.type || "Document"}
              </p>
            </div>

            {isUploading && (
              <div className="w-full bg-slate-200 dark:bg-slate-700 h-2 rounded-full overflow-hidden mt-1">
                <div
                  className="bg-primary h-full transition-all duration-300 rounded-full"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            {success ? (
              <div className="flex items-center gap-1.5 text-xs font-semibold text-emerald-700 animate-in fade-in">
                <CheckCircle2 className="w-4 h-4" />
                <span>Uploaded successfully!</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUpload();
                  }}
                  className="px-4 py-1.5 rounded-lg bg-primary text-primary-fg text-xs font-semibold hover:opacity-95 transition-opacity disabled:opacity-50"
                >
                  {isUploading ? "Uploading..." : "Upload File"}
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                  }}
                  className="p-1.5 rounded-lg border border-border text-muted hover:text-danger hover:bg-bg transition-colors"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="w-12 h-12 rounded-xl bg-primary/10 text-primary flex items-center justify-center mb-3">
              <Upload className="w-6 h-6" />
            </div>
            <p className="text-sm font-semibold text-text">
              Drag & drop your document here, or{" "}
              <span className="text-primary hover:underline">browse</span>
            </p>
            <p className="text-xs text-muted mt-1">Supports JPG, PNG, and PDF up to 15 MB</p>
          </>
        )}
      </div>

      {error && (
        <div className="mt-3 p-3 rounded-lg bg-rose-50 border border-rose-200 text-rose-700 text-xs flex items-center gap-2">
          <ShieldAlert className="w-4 h-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
