"use client";

import type { DriveModuleFolder } from "./google-drive";

export interface UploadedAttachmentPayload {
  fileName: string;
  mimeType: string;
  fileSize: number;
  storageType: "GDRIVE";
  driveFileId: string;
  fileUrl: string;
  docStage: "LAMPIRAN" | "DRAF" | "FINAL";
  compressedFrom?: number;
}

export function formatFileSize(bytes: number | null | undefined): string {
  if (!bytes || bytes <= 0) return "-";
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Compresses camera photos / large images in the browser to ~300–500 KB
 * while preserving crisp text readability (max 1800px on longest side).
 */
export async function compressImageIfNeeded(file: File): Promise<{
  file: File;
  originalSize: number;
  wasCompressed: boolean;
}> {
  const originalSize = file.size;

  // Only compress JPEG/PNG/WEBP images larger than 350 KB
  const compressibleTypes = new Set(["image/jpeg", "image/png", "image/webp"]);
  if (!compressibleTypes.has(file.type) || originalSize <= 350 * 1024) {
    return { file, originalSize, wasCompressed: false };
  }

  try {
    const bitmap = await createImageBitmap(file);
    const maxDim = 1800;
    let width = bitmap.width;
    let height = bitmap.height;

    if (width > maxDim || height > maxDim) {
      if (width >= height) {
        height = Math.round((height * maxDim) / width);
        width = maxDim;
      } else {
        width = Math.round((width * maxDim) / height);
        height = maxDim;
      }
    }

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    if (!ctx) {
      bitmap.close();
      return { file, originalSize, wasCompressed: false };
    }

    // White background so transparent PNG scans don't turn black in JPEG
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(bitmap, 0, 0, width, height);
    bitmap.close();

    // Try quality 0.82 first; if still > 600 KB, step down to 0.72
    const toBlob = (quality: number) =>
      new Promise<Blob | null>((resolve) =>
        canvas.toBlob((b) => resolve(b), "image/jpeg", quality)
      );

    let blob = await toBlob(0.82);
    if (blob && blob.size > 600 * 1024) {
      const smaller = await toBlob(0.72);
      if (smaller) blob = smaller;
    }

    if (!blob || blob.size >= originalSize) {
      return { file, originalSize, wasCompressed: false };
    }

    const baseName = file.name.replace(/\.[^.]+$/, "");
    const compressedFile = new File([blob], `${baseName}.jpg`, {
      type: "image/jpeg",
      lastModified: Date.now(),
    });

    return { file: compressedFile, originalSize, wasCompressed: true };
  } catch {
    return { file, originalSize, wasCompressed: false };
  }
}

function putResumableToDrive(
  uploadUrl: string,
  file: File,
  onProgress?: (pct: number) => void
): Promise<{
  id: string;
  name?: string;
  mimeType?: string;
  size?: string | number;
  webViewLink?: string;
}> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open("PUT", uploadUrl, true);
    xhr.setRequestHeader("Content-Type", file.type || "application/octet-stream");

    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable && onProgress) {
        const pct = Math.min(99, Math.round((evt.loaded / evt.total) * 100));
        onProgress(pct);
      }
    };

    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        try {
          const data = JSON.parse(xhr.responseText);
          onProgress?.(100);
          resolve(data);
        } catch {
          reject(new Error("Respons Google Drive tidak valid."));
        }
      } else {
        reject(new Error(`Upload Google Drive gagal (HTTP ${xhr.status}).`));
      }
    };

    xhr.onerror = () => {
      reject(new Error("CORS_OR_NETWORK_ERROR"));
    };

    xhr.send(file);
  });
}

async function uploadViaDirectFallback(
  file: File,
  year: number,
  moduleFolder: DriveModuleFolder,
  onProgress?: (pct: number) => void
): Promise<{
  driveFileId: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  fileUrl: string;
}> {
  onProgress?.(35);
  const formData = new FormData();
  formData.append("file", file);
  formData.append("year", String(year));
  formData.append("moduleFolder", moduleFolder);

  const res = await fetch("/api/upload/direct", {
    method: "POST",
    body: formData,
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(data.error || "Gagal mengunggah file ke Google Drive.");
  }
  onProgress?.(100);
  return data;
}

/**
 * Compresses images automatically, then uploads via Google Drive Direct Resumable Upload
 * (supports > 4.5 MB on Vercel), with seamless server fallback for <= 4 MB files if needed.
 */
export async function uploadFileToDrive(params: {
  file: File;
  year: number;
  moduleFolder: DriveModuleFolder;
  docStage?: "LAMPIRAN" | "DRAF" | "FINAL";
  onProgress?: (pct: number) => void;
}): Promise<UploadedAttachmentPayload> {
  const { file: readyFile, originalSize, wasCompressed } =
    await compressImageIfNeeded(params.file);

  const docStage = params.docStage ?? "LAMPIRAN";

  // 1. Init Direct Resumable Upload session
  const initRes = await fetch("/api/upload/init", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      fileName: readyFile.name,
      mimeType: readyFile.type || "application/octet-stream",
      fileSize: readyFile.size,
      year: params.year,
      moduleFolder: params.moduleFolder,
    }),
  });

  const initData = await initRes.json().catch(() => ({}));
  if (!initRes.ok || !initData.uploadUrl) {
    throw new Error(initData.error || "Gagal memulai sesi upload Google Drive.");
  }

  // 2. Direct browser PUT to Google Drive (with fallback for <= 4 MB on CORS/network glitch)
  try {
    const driveFile = await putResumableToDrive(
      initData.uploadUrl,
      readyFile,
      params.onProgress
    );

    return {
      fileName: driveFile.name || readyFile.name,
      mimeType: driveFile.mimeType || readyFile.type || "application/octet-stream",
      fileSize: driveFile.size ? Number(driveFile.size) : readyFile.size,
      storageType: "GDRIVE",
      driveFileId: driveFile.id,
      fileUrl:
        driveFile.webViewLink ||
        `https://drive.google.com/file/d/${driveFile.id}/view`,
      docStage,
      ...(wasCompressed ? { compressedFrom: originalSize } : {}),
    };
  } catch (err) {
    if (
      err instanceof Error &&
      err.message === "CORS_OR_NETWORK_ERROR" &&
      readyFile.size <= 4 * 1024 * 1024
    ) {
      const direct = await uploadViaDirectFallback(
        readyFile,
        params.year,
        params.moduleFolder,
        params.onProgress
      );
      return {
        ...direct,
        storageType: "GDRIVE",
        docStage,
        ...(wasCompressed ? { compressedFrom: originalSize } : {}),
      };
    }
    throw err;
  }
}
