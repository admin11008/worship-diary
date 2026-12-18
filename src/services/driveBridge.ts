import type { DriveUploadedFile, WorshipDiaryEntry, WorshipPost } from '../types/diary';
import type { UploadProgressPayload } from './googleDrive';
import { htmlToPlainText } from '../utils/richText';

const BRIDGE_URL =
  (import.meta.env.VITE_DRIVE_BRIDGE_URL as string | undefined)?.trim() || '';

const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MiB

export function isDriveBridgeConfigured(): boolean {
  return Boolean(BRIDGE_URL);
}

export async function ensureUserDriveFolders(
  ownerEmail?: string | null,
  isAdmin = false
): Promise<boolean> {
  if (!BRIDGE_URL || !ownerEmail?.trim()) return false;

  const res = await fetch(BRIDGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'ensureUserFolders',
      ownerEmail: ownerEmail.trim().toLowerCase(),
      isAdmin,
    }),
  });

  if (!res.ok) return false;
  const json = (await res.json()) as { ok?: boolean };
  return Boolean(json.ok);
}

export async function saveDiaryDocToAdminDrive(
  entry: WorshipDiaryEntry,
  ownerEmail?: string | null,
  isAdmin = false
): Promise<string | null> {
  if (!BRIDGE_URL) return null;

  const res = await fetch(BRIDGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'saveDoc',
      entry,
      ownerEmail: (ownerEmail || entry.ownerEmail || '').trim().toLowerCase(),
      isAdmin,
      existingDocId: entry.driveDocId || '',
    }),
  });

  if (!res.ok) return null;
  const json = (await res.json()) as { ok?: boolean; docId?: string };
  return json.ok && json.docId ? json.docId : null;
}

export async function savePostDocToAdminDrive(
  post: WorshipPost
): Promise<string | null> {
  if (!BRIDGE_URL) return null;

  const res = await fetch(BRIDGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'savePostDoc',
      post: { ...post, content: htmlToPlainText(post.content || '') },
      existingDocId: post.driveDocId || '',
    }),
  });

  if (!res.ok) return null;
  const json = (await res.json()) as { ok?: boolean; docId?: string };
  return json.ok && json.docId ? json.docId : null;
}

export async function trashAdminDriveDoc(docId?: string): Promise<void> {
  if (!BRIDGE_URL || !docId) return;
  await fetch(BRIDGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({ action: 'trashDoc', docId }),
  }).catch(() => undefined);
}

export async function uploadPostImageToAdminDrive(file: File): Promise<string> {
  if (!BRIDGE_URL) {
    throw new Error('Image upload service is not configured.');
  }

  const controller = startHiddenAdminDriveUpload(
    file,
    () => undefined,
    'admin11008@gmail.com',
    true
  );
  const uploaded = await controller.promise;

  const res = await fetch(BRIDGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'makePublicImage',
      fileId: uploaded.id,
    }),
  });

  if (!res.ok) {
    throw new Error('Failed to publish post image.');
  }

  const json = (await res.json()) as { ok?: boolean; imageUrl?: string; error?: string };
  if (!json.ok || !json.imageUrl) {
    throw new Error(json.error || 'Could not generate image URL.');
  }
  return json.imageUrl;
}

export interface HiddenUploadController {
  pause: () => void;
  resume: () => void;
  cancel: () => void;
  promise: Promise<DriveUploadedFile>;
}

function parseRangeEnd(rangeHeader: string | null): number | null {
  if (!rangeHeader) return null;
  const match = /bytes=0-(\d+)/.exec(rangeHeader);
  return match ? Number(match[1]) + 1 : null;
}

export function startHiddenAdminDriveUpload(
  file: File,
  onProgress: (payload: UploadProgressPayload) => void,
  ownerEmail?: string | null,
  isAdmin = false
): HiddenUploadController {
  let paused = false;
  let cancelled = false;
  let activeXhr: XMLHttpRequest | null = null;
  let resumeResolver: (() => void) | null = null;

  const waitWhilePaused = () =>
    new Promise<void>((resolve) => {
      if (!paused || cancelled) {
        resolve();
        return;
      }
      resumeResolver = resolve;
    });

  const promise = (async (): Promise<DriveUploadedFile> => {
    if (!BRIDGE_URL) {
      throw new Error('Upload service is not configured yet.');
    }

    const initRes = await fetch(BRIDGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'initUpload',
        fileName: file.name,
        mimeType: file.type || 'application/octet-stream',
        fileSize: file.size,
        ownerEmail: (ownerEmail || '').trim().toLowerCase(),
        isAdmin,
        origin: window.location.origin,
      }),
    });

    if (!initRes.ok) {
      throw new Error('Could not initialize file upload.');
    }

    const initJson = (await initRes.json()) as {
      ok?: boolean;
      sessionUri?: string;
      error?: string;
    };

    if (!initJson.ok || !initJson.sessionUri) {
      throw new Error(initJson.error || 'Could not initialize file upload.');
    }

    const sessionUri = initJson.sessionUri;

    if (file.size === 0) {
      const emptyRes = await fetch(sessionUri, {
        method: 'PUT',
        headers: {
          'Content-Length': '0',
          'Content-Range': 'bytes */0',
        },
      });
      if (!emptyRes.ok) {
        throw new Error(`Upload failed (${emptyRes.status})`);
      }
      const data = (await emptyRes.json()) as {
        id: string;
        name: string;
        mimeType: string;
        size?: number | string;
      };
      return {
        id: data.id,
        name: data.name || file.name,
        mimeType: data.mimeType || file.type || 'application/octet-stream',
        size: Number(data.size ?? 0),
        webViewLink: '',
        uploadedAt: new Date().toISOString(),
      };
    }

    let offset = 0;
    let retries = 0;
    const maxRetries = 6;
    const startedAt = Date.now();

    while (offset < file.size) {
      if (cancelled) throw new Error('Upload cancelled by user.');
      if (paused) {
        onProgress({
          bytesUploaded: offset,
          totalBytes: file.size,
          progress: Math.round((offset / file.size) * 100),
          speedBps: 0,
          status: 'paused',
        });
        await waitWhilePaused();
        if (cancelled) throw new Error('Upload cancelled by user.');
      }

      const end = Math.min(offset + CHUNK_SIZE, file.size);
      const chunk = file.slice(offset, end);

      try {
        const result = await new Promise<{
          done: boolean;
          nextOffset: number;
          file?: { id: string; name?: string; mimeType?: string; size?: number | string };
        }>((resolve, reject) => {
          const xhr = new XMLHttpRequest();
          activeXhr = xhr;
          xhr.open('PUT', sessionUri, true);
          xhr.setRequestHeader(
            'Content-Type',
            file.type || 'application/octet-stream'
          );
          xhr.setRequestHeader(
            'Content-Range',
            `bytes ${offset}-${end - 1}/${file.size}`
          );

          xhr.upload.onprogress = (evt) => {
            if (!evt.lengthComputable) return;
            const currentBytes = Math.min(offset + evt.loaded, file.size);
            const elapsedSec = Math.max((Date.now() - startedAt) / 1000, 0.25);
            onProgress({
              bytesUploaded: currentBytes,
              totalBytes: file.size,
              progress: Math.min(99, Math.round((currentBytes / file.size) * 100)),
              speedBps: currentBytes / elapsedSec,
              status: 'uploading',
            });
          };

          xhr.onload = () => {
            activeXhr = null;
            if (xhr.status === 200 || xhr.status === 201) {
              const parsed = JSON.parse(xhr.responseText) as {
                id: string;
                name?: string;
                mimeType?: string;
                size?: number | string;
              };
              resolve({ done: true, nextOffset: file.size, file: parsed });
              return;
            }
            if (xhr.status === 308) {
              const confirmed = parseRangeEnd(xhr.getResponseHeader('Range'));
              resolve({ done: false, nextOffset: confirmed ?? end });
              return;
            }
            reject(new Error(`HTTP ${xhr.status}`));
          };

          xhr.onerror = () => {
            activeXhr = null;
            reject(new Error('Network error while uploading chunk.'));
          };

          xhr.onabort = () => {
            activeXhr = null;
            reject(new Error(cancelled ? 'ABORT_CANCEL' : 'ABORT_PAUSE'));
          };

          xhr.send(chunk);
        });

        retries = 0;
        if (result.done && result.file) {
          onProgress({
            bytesUploaded: file.size,
            totalBytes: file.size,
            progress: 100,
            speedBps: file.size / Math.max((Date.now() - startedAt) / 1000, 0.1),
            status: 'uploading',
          });
          return {
            id: result.file.id,
            name: result.file.name || file.name,
            mimeType: result.file.mimeType || file.type || 'application/octet-stream',
            size: Number(result.file.size ?? file.size),
            webViewLink: '',
            uploadedAt: new Date().toISOString(),
          };
        }

        offset = result.nextOffset;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (message === 'ABORT_CANCEL' || cancelled) {
          throw new Error('Upload cancelled by user.');
        }
        if (message === 'ABORT_PAUSE' || paused) {
          continue;
        }
        retries += 1;
        if (retries > maxRetries) {
          throw err instanceof Error ? err : new Error(message);
        }
        const backoffMs = Math.min(1000 * 2 ** (retries - 1), 16000);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }

    throw new Error('Upload ended unexpectedly.');
  })();

  return {
    pause: () => {
      paused = true;
      activeXhr?.abort();
    },
    resume: () => {
      paused = false;
      resumeResolver?.();
      resumeResolver = null;
    },
    cancel: () => {
      cancelled = true;
      paused = false;
      resumeResolver?.();
      resumeResolver = null;
      activeXhr?.abort();
    },
    promise,
  };
}

export type ResolvedMedia =
  | {
      mode: 'blob';
      objectUrl: string;
      mimeType: string;
      name: string;
    }
  | {
      mode: 'embed';
      previewUrl: string;
      downloadUrl: string;
      mimeType: string;
      name: string;
    };

function base64ToBlob(base64: string, mimeType: string): Blob {
  const binary = atob(base64);
  const len = binary.length;
  const bytes = new Uint8Array(len);
  for (let i = 0; i < len; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mimeType });
}

export async function fetchHiddenFileMedia(
  fileId: string,
  fallbackName: string,
  fallbackMime: string
): Promise<ResolvedMedia> {
  if (!BRIDGE_URL) {
    throw new Error('File playback service is not configured.');
  }
  if (!fileId || fileId.startsWith('local-')) {
    throw new Error('This file was attached offline and is not available to open.');
  }

  const res = await fetch(BRIDGE_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'text/plain;charset=utf-8' },
    body: JSON.stringify({
      action: 'getFileMedia',
      fileId,
    }),
  });

  if (!res.ok) {
    throw new Error('Could not load file.');
  }

  const json = (await res.json()) as {
    ok?: boolean;
    mode?: 'data' | 'embed';
    mimeType?: string;
    name?: string;
    base64?: string;
    previewUrl?: string;
    downloadUrl?: string;
    error?: string;
  };

  if (!json.ok) {
    throw new Error(json.error || 'Could not open this file.');
  }

  const mimeType = json.mimeType || fallbackMime || 'application/octet-stream';
  const name = json.name || fallbackName;

  if (json.mode === 'data' && json.base64) {
    const blob = base64ToBlob(json.base64, mimeType);
    const objectUrl = URL.createObjectURL(blob);
    return { mode: 'blob', objectUrl, mimeType, name };
  }

  if (json.mode === 'embed' && json.previewUrl) {
    return {
      mode: 'embed',
      previewUrl: json.previewUrl,
      downloadUrl: json.downloadUrl || json.previewUrl,
      mimeType,
      name,
    };
  }

  throw new Error('Unsupported file preview response.');
}

export interface LinkPreviewData {
  url: string;
  title: string;
  description: string;
  image: string;
  siteName: string;
  icon: string;
}

const LINK_PREVIEW_STORAGE_PREFIX = 'worship_link_preview_v1:';
const LINK_PREVIEW_TTL_MS = 24 * 60 * 60 * 1000;
const linkPreviewMemoryCache = new Map<string, LinkPreviewData>();

export function getCachedLinkPreview(url: string): LinkPreviewData | null {
  const mem = linkPreviewMemoryCache.get(url);
  if (mem) return mem;

  try {
    const raw = localStorage.getItem(LINK_PREVIEW_STORAGE_PREFIX + url);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as { t?: number; d?: LinkPreviewData };
    if (
      typeof parsed?.t === 'number' &&
      Date.now() - parsed.t < LINK_PREVIEW_TTL_MS &&
      parsed.d
    ) {
      linkPreviewMemoryCache.set(url, parsed.d);
      return parsed.d;
    }
    localStorage.removeItem(LINK_PREVIEW_STORAGE_PREFIX + url);
  } catch {
    // Ignore storage/parse errors
  }
  return null;
}

export async function fetchLinkPreview(
  url: string
): Promise<LinkPreviewData | null> {
  const cached = getCachedLinkPreview(url);
  if (cached) return cached;
  if (!BRIDGE_URL) return null;

  try {
    const res = await fetch(BRIDGE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({ action: 'linkPreview', url }),
    });
    if (!res.ok) return null;
    const json = (await res.json()) as Partial<LinkPreviewData> & { ok?: boolean };
    if (!json.ok) return null;

    const preview: LinkPreviewData = {
      url: json.url || url,
      title: json.title || '',
      description: json.description || '',
      image: json.image || '',
      siteName: json.siteName || '',
      icon: json.icon || '',
    };

    linkPreviewMemoryCache.set(url, preview);
    try {
      localStorage.setItem(
        LINK_PREVIEW_STORAGE_PREFIX + url,
        JSON.stringify({ t: Date.now(), d: preview })
      );
    } catch {
      // Ignore quota errors
    }
    return preview;
  } catch {
    return null;
  }
}
