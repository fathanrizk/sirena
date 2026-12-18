"use client";

import { useState, useEffect } from "react";
import {
  X,
  ZoomIn,
  ZoomOut,
  RotateCw,
  Download,
  ExternalLink,
  FileText,
  Image as ImageIcon,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
} from "lucide-react";
import { formatFileSize } from "@/lib/client-upload";

export interface PreviewableAttachment {
  id: string;
  fileName: string;
  mimeType: string | null;
  fileSize: number | null;
  storageType: "GDRIVE" | "EXTERNAL_LINK";
  driveFileId?: string | null;
  fileUrl: string;
  previewUrl?: string;
  downloadUrl?: string;
}

interface DocumentPreviewModalProps {
  attachments: PreviewableAttachment[];
  initialIndex?: number;
  title?: string;
  onClose: () => void;
}

export function DocumentPreviewModal({
  attachments,
  initialIndex = 0,
  title,
  onClose,
}: DocumentPreviewModalProps) {
  const [index, setIndex] = useState(
    Math.min(Math.max(0, initialIndex), Math.max(0, attachments.length - 1))
  );
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [loadingPreview, setLoadingPreview] = useState(true);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);
  const [previewError, setPreviewError] = useState<string | null>(null);

  const current = attachments[index];

  const isExternal = current
    ? current.storageType === "EXTERNAL_LINK" || !current.driveFileId
    : false;
  const mime = (current?.mimeType || "").toLowerCase();
  const isImage = Boolean(
    current &&
      !isExternal &&
      (mime.startsWith("image/") ||
        /\.(jpe?g|png|webp|gif|bmp)$/i.test(current.fileName))
  );
  const isPdf = Boolean(
    current &&
      !isExternal &&
      (mime === "application/pdf" || /\.pdf$/i.test(current.fileName))
  );

  const inlineUrl = !current
    ? ""
    : isExternal
      ? current.fileUrl
      : current.previewUrl || `/api/attachments/${current.id}/file`;
  const downloadUrl = !current
    ? ""
    : isExternal
      ? current.fileUrl
      : current.downloadUrl || `/api/attachments/${current.id}/file?download=1`;

  useEffect(() => {
    setZoom(1);
    setRotation(0);
    setLoadingPreview(true);
    setPreviewError(null);
  }, [index]);

  // Load PDF via fetch() -> Blob URL so download managers (IDM) do NOT intercept inline preview
  useEffect(() => {
    if (!isPdf || !inlineUrl) {
      setPdfBlobUrl(null);
      return;
    }

    let objectUrl: string | null = null;
    const controller = new AbortController();
    setLoadingPreview(true);
    setPreviewError(null);
    setPdfBlobUrl(null);

    const rawUrl = inlineUrl.includes("?")
      ? `${inlineUrl}&raw=1`
      : `${inlineUrl}?raw=1`;

    fetch(rawUrl, { credentials: "same-origin", signal: controller.signal })
      .then(async (res) => {
        if (!res.ok) {
          throw new Error(`Gagal memuat dokumen (HTTP ${res.status}).`);
        }
        const buf = await res.arrayBuffer();
        if (buf.byteLength === 0) {
          throw new Error("Respons file kosong (kemungkinan dicegat ekstensi browser).");
        }
        const blob = new Blob([buf], { type: "application/pdf" });
        objectUrl = URL.createObjectURL(blob);
        setPdfBlobUrl(objectUrl);
        setLoadingPreview(false);
      })
      .catch((err) => {
        if (err instanceof DOMException && err.name === "AbortError") return;
        setPreviewError(
          err instanceof Error ? err.message : "Gagal memuat pratinjau PDF."
        );
        setLoadingPreview(false);
      });

    return () => {
      controller.abort();
      if (objectUrl) URL.revokeObjectURL(objectUrl);
    };
  }, [isPdf, inlineUrl]);

  useEffect(() => {
    function handleKey(e: KeyboardEvent) {
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowLeft" && attachments.length > 1) {
        setIndex((prev) => (prev - 1 + attachments.length) % attachments.length);
      }
      if (e.key === "ArrowRight" && attachments.length > 1) {
        setIndex((prev) => (prev + 1) % attachments.length);
      }
    }
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [attachments.length, onClose]);

  if (!current) return null;

  const openTabUrl = isPdf && pdfBlobUrl ? pdfBlobUrl : inlineUrl;

  return (
    <div
      className="fixed inset-0 z-[70] !mt-0 flex flex-col bg-slate-950/85 backdrop-blur-xs"
      role="dialog"
      aria-modal="true"
    >
      {/* Top Toolbar */}
      <div className="flex items-center justify-between gap-3 border-b border-slate-800 bg-slate-900/95 px-4 py-3 text-white">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            {isImage ? (
              <ImageIcon className="h-4 w-4 text-sky-400 shrink-0" />
            ) : (
              <FileText className="h-4 w-4 text-blue-400 shrink-0" />
            )}
            <p className="truncate text-sm font-semibold">{current.fileName}</p>
            {attachments.length > 1 && (
              <span className="shrink-0 rounded-full bg-slate-800 px-2 py-0.5 text-[11px] font-medium text-slate-300">
                {index + 1} / {attachments.length}
              </span>
            )}
          </div>
          {title && (
            <p className="mt-0.5 truncate text-xs text-slate-400">
              {title}
              {current.fileSize ? ` · ${formatFileSize(current.fileSize)}` : ""}
            </p>
          )}
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          {isImage && (
            <>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                title="Perkecil"
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition"
              >
                <ZoomOut className="h-4 w-4" />
              </button>
              <span className="hidden sm:inline-block min-w-[3.2rem] text-center text-xs font-medium text-slate-300">
                {Math.round(zoom * 100)}%
              </span>
              <button
                type="button"
                onClick={() => setZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                title="Perbesar"
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition"
              >
                <ZoomIn className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                title="Putar 90°"
                className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition"
              >
                <RotateCw className="h-4 w-4" />
              </button>
              {(zoom !== 1 || rotation !== 0) && (
                <button
                  type="button"
                  onClick={() => {
                    setZoom(1);
                    setRotation(0);
                  }}
                  title="Reset tampilan"
                  className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition"
                >
                  <RotateCcw className="h-4 w-4" />
                </button>
              )}
              <div className="mx-1 h-5 w-px bg-slate-700" />
            </>
          )}

          {isExternal ? (
            <a
              href={current.fileUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition"
            >
              <ExternalLink className="h-3.5 w-3.5" />
              Buka Link
            </a>
          ) : (
            <>
              <a
                href={openTabUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="Buka di tab baru"
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-slate-100 hover:bg-slate-700 transition"
              >
                <ExternalLink className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Tab Baru</span>
              </a>
              <a
                href={downloadUrl}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-blue-700 transition"
              >
                <Download className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Unduh</span>
              </a>
            </>
          )}

          <button
            type="button"
            onClick={onClose}
            title="Tutup (Esc)"
            className="rounded-lg p-2 text-slate-300 hover:bg-slate-800 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>
      </div>

      {/* Main Preview Canvas */}
      <div className="relative flex-1 overflow-auto flex items-center justify-center p-4">
        {attachments.length > 1 && (
          <>
            <button
              type="button"
              onClick={() =>
                setIndex((prev) => (prev - 1 + attachments.length) % attachments.length)
              }
              title="File sebelumnya"
              className="fixed left-3 top-1/2 -translate-y-1/2 z-10 rounded-full bg-slate-900/80 p-2.5 text-white border border-slate-700 hover:bg-slate-800 transition"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              onClick={() => setIndex((prev) => (prev + 1) % attachments.length)}
              title="File berikutnya"
              className="fixed right-3 top-1/2 -translate-y-1/2 z-10 rounded-full bg-slate-900/80 p-2.5 text-white border border-slate-700 hover:bg-slate-800 transition"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </>
        )}

        {isImage ? (
          <div className="relative flex items-center justify-center min-h-full min-w-full">
            {loadingPreview && (
              <div className="absolute inset-0 flex items-center justify-center">
                <div className="rounded-xl bg-slate-900/90 px-4 py-2.5 text-xs font-medium text-slate-200 border border-slate-700">
                  Memuat gambar dari Google Drive...
                </div>
              </div>
            )}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={inlineUrl}
              alt={current.fileName}
              onLoad={() => setLoadingPreview(false)}
              onError={() => setLoadingPreview(false)}
              style={{
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transformOrigin: "center center",
              }}
              className="max-h-[82vh] max-w-[90vw] rounded-lg object-contain shadow-2xl transition-transform duration-150"
            />
          </div>
        ) : isPdf ? (
          <div className="relative flex h-[82vh] w-full max-w-5xl flex-col gap-2">
            {loadingPreview ? (
              <div className="flex flex-1 items-center justify-center rounded-xl border border-slate-700 bg-slate-900/90">
                <div className="rounded-xl bg-slate-800 px-5 py-3.5 text-xs font-medium text-slate-200 border border-slate-700 shadow-lg">
                  Memuat pratinjau PDF dari Google Drive...
                </div>
              </div>
            ) : previewError ? (
              <div className="flex flex-1 flex-col items-center justify-center rounded-xl border border-slate-700 bg-slate-900 p-6 text-center text-slate-200">
                <FileText className="h-10 w-10 text-red-400" />
                <p className="mt-3 text-sm font-semibold">{previewError}</p>
                <a
                  href={downloadUrl}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="h-4 w-4" />
                  Unduh File
                </a>
              </div>
            ) : pdfBlobUrl ? (
              <iframe
                src={pdfBlobUrl}
                title={current.fileName}
                className="flex-1 w-full rounded-xl border border-slate-700 bg-white shadow-2xl"
              />
            ) : null}
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg bg-slate-900/90 px-3 py-1.5 text-[11px] text-slate-300 border border-slate-800">
              <span>Ingin membaca layar penuh di tab terpisah?</span>
              <a
                href={openTabUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="font-semibold text-sky-400 hover:underline"
              >
                Buka PDF di Tab Baru →
              </a>
            </div>
          </div>
        ) : (
          <div className="max-w-md rounded-2xl border border-slate-700 bg-slate-900 p-8 text-center text-slate-200 shadow-xl">
            <FileText className="mx-auto h-12 w-12 text-blue-400" />
            <h3 className="mt-4 text-base font-semibold text-white">
              {current.fileName}
            </h3>
            <p className="mt-1.5 text-xs text-slate-400">
              {isExternal
                ? "Lampiran ini berupa tautan eksternal. Klik tombol di bawah untuk membukanya di tab baru."
                : "Pratinjau langsung belum tersedia untuk tipe file ini. Anda dapat mengunduhnya langsung."}
            </p>
            <div className="mt-5 flex justify-center gap-2">
              {isExternal ? (
                <a
                  href={current.fileUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <ExternalLink className="h-4 w-4" />
                  Buka di Tab Baru
                </a>
              ) : (
                <a
                  href={downloadUrl}
                  className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-700"
                >
                  <Download className="h-4 w-4" />
                  Unduh File
                </a>
              )}
            </div>
          </div>
        )}
      </div>

      {/* Bottom File Switcher Strip */}
      {attachments.length > 1 && (
        <div className="flex items-center justify-center gap-2 overflow-x-auto border-t border-slate-800 bg-slate-900/95 px-4 py-2.5">
          {attachments.map((att, i) => (
            <button
              key={att.id}
              type="button"
              onClick={() => setIndex(i)}
              className={`shrink-0 rounded-lg px-3 py-1.5 text-xs font-medium transition ${
                i === index
                  ? "bg-blue-600 text-white"
                  : "bg-slate-800 text-slate-300 hover:bg-slate-700"
              }`}
            >
              {i + 1}. {att.fileName.length > 26 ? `${att.fileName.slice(0, 24)}…` : att.fileName}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
