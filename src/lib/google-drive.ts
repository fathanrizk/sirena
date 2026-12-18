export type DriveModuleFolder =
  | "Surat-Masuk"
  | "Surat-Keluar"
  | "Hasil-Tugas"
  | "Bank-Data";

const DRIVE_API_BASE = "https://www.googleapis.com/drive/v3";
const DRIVE_UPLOAD_BASE = "https://www.googleapis.com/upload/drive/v3";
const OAUTH_TOKEN_URL = "https://oauth2.googleapis.com/token";

let cachedToken: { accessToken: string; expiresAt: number } | null = null;

export function isGoogleDriveConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_CLIENT_ID &&
      process.env.GOOGLE_CLIENT_SECRET &&
      process.env.GOOGLE_REFRESH_TOKEN &&
      process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID
  );
}

export async function getDriveAccessToken(): Promise<string> {
  if (!isGoogleDriveConfigured()) {
    throw new Error("Integrasi Google Drive belum dikonfigurasi di environment.");
  }

  const now = Date.now();
  if (cachedToken && cachedToken.expiresAt > now + 60_000) {
    return cachedToken.accessToken;
  }

  const res = await fetch(OAUTH_TOKEN_URL, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: process.env.GOOGLE_REFRESH_TOKEN!,
      grant_type: "refresh_token",
    }),
    cache: "no-store",
  });

  const data = (await res.json()) as {
    access_token?: string;
    expires_in?: number;
    error_description?: string;
    error?: string;
  };

  if (!res.ok || !data.access_token) {
    throw new Error(
      `Gagal mendapatkan token Google Drive: ${data.error_description || data.error || res.statusText}`
    );
  }

  cachedToken = {
    accessToken: data.access_token,
    expiresAt: now + (data.expires_in ?? 3500) * 1000,
  };

  return data.access_token;
}

function escapeDriveQuery(val: string): string {
  return val.replace(/\\/g, "\\\\").replace(/'/g, "\\'");
}

async function ensureChildFolder(
  accessToken: string,
  folderName: string,
  parentId: string
): Promise<string> {
  const q = [
    `name = '${escapeDriveQuery(folderName)}'`,
    `mimeType = 'application/vnd.google-apps.folder'`,
    `'${escapeDriveQuery(parentId)}' in parents`,
    `trashed = false`,
  ].join(" and ");

  const searchRes = await fetch(
    `${DRIVE_API_BASE}/files?q=${encodeURIComponent(q)}&fields=files(id,name)&pageSize=1`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!searchRes.ok) {
    const errText = await searchRes.text();
    throw new Error(`Gagal mencari folder Google Drive: ${errText}`);
  }

  const searchData = (await searchRes.json()) as { files?: Array<{ id: string }> };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createRes = await fetch(`${DRIVE_API_BASE}/files?fields=id`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      name: folderName,
      mimeType: "application/vnd.google-apps.folder",
      parents: [parentId],
    }),
  });

  if (!createRes.ok) {
    const errText = await createRes.text();
    throw new Error(`Gagal membuat folder '${folderName}' di Google Drive: ${errText}`);
  }

  const created = (await createRes.json()) as { id: string };
  return created.id;
}

/**
 * Ensures folder structure: SIRENA_ARCHIVE/<year>/<moduleFolder>
 */
export async function ensureTargetDriveFolder(
  year: number,
  moduleFolder: DriveModuleFolder
): Promise<string> {
  const rootId = process.env.GOOGLE_DRIVE_ROOT_FOLDER_ID!;
  const accessToken = await getDriveAccessToken();
  const yearFolderId = await ensureChildFolder(accessToken, String(year), rootId);
  return ensureChildFolder(accessToken, moduleFolder, yearFolderId);
}

/**
 * Initiates a Google Drive Direct Resumable Upload session (supports > 4.5 MB on Vercel).
 */
export async function initDriveResumableUpload(params: {
  fileName: string;
  mimeType: string;
  fileSize?: number;
  year: number;
  moduleFolder: DriveModuleFolder;
  origin?: string | null;
}): Promise<{ uploadUrl: string; folderId: string }> {
  const accessToken = await getDriveAccessToken();
  const folderId = await ensureTargetDriveFolder(params.year, params.moduleFolder);

  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    "Content-Type": "application/json; charset=UTF-8",
    "X-Upload-Content-Type": params.mimeType || "application/octet-stream",
  };

  if (params.fileSize && params.fileSize > 0) {
    headers["X-Upload-Content-Length"] = String(params.fileSize);
  }
  if (params.origin) {
    headers["Origin"] = params.origin;
  }

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink`,
    {
      method: "POST",
      headers,
      body: JSON.stringify({
        name: params.fileName,
        parents: [folderId],
      }),
    }
  );

  const uploadUrl = res.headers.get("location");
  if (!res.ok || !uploadUrl) {
    const errText = await res.text();
    throw new Error(`Gagal memulai sesi upload Google Drive: ${errText}`);
  }

  return { uploadUrl, folderId };
}

/**
 * Server-side multipart upload fallback for smaller files (<= 4 MB).
 */
export async function uploadBufferToDrive(params: {
  buffer: Buffer;
  fileName: string;
  mimeType: string;
  year: number;
  moduleFolder: DriveModuleFolder;
}): Promise<{
  id: string;
  name: string;
  mimeType: string;
  size: number;
  webViewLink: string;
}> {
  const accessToken = await getDriveAccessToken();
  const folderId = await ensureTargetDriveFolder(params.year, params.moduleFolder);

  const boundary = `sirena_boundary_${Date.now()}`;
  const metadata = JSON.stringify({
    name: params.fileName,
    parents: [folderId],
  });

  const prefix = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${metadata}\r\n` +
      `--${boundary}\r\nContent-Type: ${params.mimeType || "application/octet-stream"}\r\n\r\n`,
    "utf8"
  );
  const suffix = Buffer.from(`\r\n--${boundary}--`, "utf8");
  const body = Buffer.concat([prefix, params.buffer, suffix]);

  const res = await fetch(
    `${DRIVE_UPLOAD_BASE}/files?uploadType=multipart&fields=id,name,mimeType,size,webViewLink`,
    {
      method: "POST",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": `multipart/related; boundary=${boundary}`,
        "Content-Length": String(body.length),
      },
      body,
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengunggah file ke Google Drive: ${errText}`);
  }

  const data = (await res.json()) as {
    id: string;
    name: string;
    mimeType?: string;
    size?: string;
    webViewLink?: string;
  };

  return {
    id: data.id,
    name: data.name || params.fileName,
    mimeType: data.mimeType || params.mimeType,
    size: data.size ? Number(data.size) : params.buffer.length,
    webViewLink:
      data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

/**
 * Fetches file stream from Google Drive for authenticated proxy preview/download.
 */
export async function fetchDriveFileContent(driveFileId: string): Promise<Response> {
  const accessToken = await getDriveAccessToken();
  const res = await fetch(
    `${DRIVE_API_BASE}/files/${encodeURIComponent(driveFileId)}?alt=media`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: "no-store",
    }
  );

  if (!res.ok) {
    const errText = await res.text().catch(() => res.statusText);
    throw new Error(`Gagal mengambil file dari Google Drive (${res.status}): ${errText}`);
  }

  return res;
}

/**
 * Moves a file to Google Drive Trash (recoverable for 30 days).
 */
export async function trashDriveFile(driveFileId: string): Promise<void> {
  if (!isGoogleDriveConfigured() || !driveFileId) return;

  try {
    const accessToken = await getDriveAccessToken();
    await fetch(`${DRIVE_API_BASE}/files/${encodeURIComponent(driveFileId)}`, {
      method: "PATCH",
      headers: {
        Authorization: `Bearer ${accessToken}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ trashed: true }),
    });
  } catch (err) {
    // Non-fatal: log error so DB cleanup still succeeds cleanly
    console.error(`Gagal memindahkan file Drive ${driveFileId} ke Trash:`, err);
  }
}
