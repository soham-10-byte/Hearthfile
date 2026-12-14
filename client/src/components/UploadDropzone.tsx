import React, { useState, useRef } from "react";
import { useNavigate } from "react-router-dom";
import { Upload, FileText, CheckCircle2, X, AlertCircle } from "lucide-react";
import { DocumentKind } from "@homevault/shared";
import { authFetch } from "../lib/api";
import { useToast } from "./Toast";

interface UploadDropzoneProps {
  applianceId?: string;
  onUploadSuccess?: () => void;
  className?: string;
}

export function UploadDropzone({ applianceId, onUploadSuccess, className }: UploadDropzoneProps) {
  const navigate = useNavigate();
  const { showToast } = useToast();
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
    setSuccess(false);
    const validTypes = ["image/jpeg", "image/png", "application/pdf"];
    if (!validTypes.includes(selectedFile.type)) {
      setError("Unsupported file type. Choose a JPG, PNG, or PDF.");
      return false;
    }
    const maxBytes = 15 * 1024 * 1024; // 15 MB
    if (selectedFile.size > maxBytes) {
      setError("That file is too large. Upload one under 15 MB.");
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
    setProgress(25);

    const formData = new FormData();
    formData.append("file", file);
    formData.append("kindHint", kindHint);
    if (applianceId) {
      formData.append("applianceId", applianceId);
    }

    try {
      setProgress(55);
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
      showToast("File uploaded", "success");
      setTimeout(() => {
        setFile(null);
        setSuccess(false);
        setProgress(0);
        if (onUploadSuccess) onUploadSuccess();
        if (data?.document?.id) {
          navigate(`/documents/${data.document.id}/review`);
        }
      }, 600);
    } catch (err: any) {
      setError(err?.message || "Upload failed. Please try again.");
      setProgress(0);
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <div className={`bg-surface border border-border rounded-card p-4 sm:p-6 ${className || ""}`}>
      {/* Document Type Selector */}
      <div className="mb-4">
        <span className="block text-sm font-semibold text-text mb-2">Document type</span>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5 bg-surface-sunken p-1 rounded-control border border-border">
          {(
            [
              { id: "invoice", label: "Bill / Invoice" },
              { id: "warranty_card", label: "Warranty card" },
              { id: "manual", label: "Manual" },
              { id: "other", label: "Other" },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setKindHint(item.id)}
              className={`min-h-[44px] px-2 rounded-control text-xs font-semibold transition-colors duration-150 text-center ${
                kindHint === item.id
                  ? "bg-surface text-primary border border-border"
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
        role={!file ? "button" : undefined}
        tabIndex={!file ? 0 : undefined}
        aria-label={!file ? "Drop a receipt or manual here, or choose a file." : undefined}
        onDragEnter={handleDrag}
        onDragLeave={handleDrag}
        onDragOver={handleDrag}
        onDrop={handleDrop}
        onClick={() => !file && fileInputRef.current?.click()}
        onKeyDown={(e) => {
          if (!file && (e.key === "Enter" || e.key === " ")) {
            e.preventDefault();
            fileInputRef.current?.click();
          }
        }}
        className={`border-2 border-dashed rounded-card p-6 sm:p-8 text-center transition-colors duration-150 flex flex-col items-center justify-center min-h-[176px] ${
          !file ? "cursor-pointer" : ""
        } ${
          dragActive
            ? "border-primary bg-surface-sunken"
            : file
              ? "border-covered bg-covered-bg"
              : "border-border-strong bg-bg hover:bg-surface-sunken"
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
            <div className="w-11 h-11 rounded-control bg-surface text-covered border border-border flex items-center justify-center">
              <FileText className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>

            <div className="text-center w-full min-w-0">
              <p className="font-semibold text-base text-text truncate">{file.name}</p>
              <p className="text-xs text-muted mt-0.5 tabular-nums">
                {(file.size / (1024 * 1024)).toFixed(2)} MB · {file.type || "Document"}
              </p>
            </div>

            {(isUploading || progress > 0) && (
              <div
                role="progressbar"
                aria-label="Upload progress"
                aria-valuenow={progress}
                aria-valuemin={0}
                aria-valuemax={100}
                className="w-full bg-surface-sunken h-2 rounded-pill overflow-hidden"
              >
                <div
                  className="bg-primary h-full transition-all duration-150 rounded-pill"
                  style={{ width: `${progress}%` }}
                />
              </div>
            )}

            {success ? (
              <div className="flex items-center gap-2 text-sm font-semibold text-covered">
                <CheckCircle2 className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                <span>File uploaded</span>
              </div>
            ) : (
              <div className="flex items-center gap-2 mt-1">
                <button
                  type="button"
                  disabled={isUploading}
                  onClick={(e) => {
                    e.stopPropagation();
                    handleUpload();
                  }}
                  className="min-h-[44px] px-4 py-2 rounded-control bg-primary hover:bg-primary-hover text-on-primary text-sm font-semibold transition-colors duration-150 disabled:opacity-50"
                >
                  {isUploading ? "Uploading..." : "Upload file"}
                </button>
                <button
                  type="button"
                  disabled={isUploading}
                  aria-label="Remove selected file"
                  onClick={(e) => {
                    e.stopPropagation();
                    setFile(null);
                    setError(null);
                  }}
                  className="min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-control border border-border-strong bg-surface text-muted hover:text-expired transition-colors duration-150"
                >
                  <X className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <>
            <div className="w-11 h-11 rounded-control bg-surface border border-border text-primary flex items-center justify-center mb-3">
              <Upload className="w-5 h-5" strokeWidth={1.75} aria-hidden="true" />
            </div>
            <p className="text-base font-semibold text-text">
              Drop a receipt or manual here, or choose a file.
            </p>
            <p className="text-xs text-muted mt-1">JPG, PNG, or PDF under 15 MB</p>
          </>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-3 p-3 rounded-control bg-expired-bg border border-expired text-expired text-sm font-semibold flex items-center gap-2"
        >
          <AlertCircle className="w-5 h-5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>{error}</span>
        </div>
      )}
    </div>
  );
}
