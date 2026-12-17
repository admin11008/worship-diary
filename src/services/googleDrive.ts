import type { DriveUploadedFile, GoogleDriveConfig } from '../types/diary';

const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const CHUNK_SIZE = 8 * 1024 * 1024; // 8 MiB (must be multiple of 256 KiB for Google Drive)

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: {
              access_token?: string;
              expires_in?: number;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
          revoke: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export interface ResumableUploadController {
  pause: () => void;
  resume: () => void;
  cancel: () => void;
  promise: Promise<DriveUploadedFile>;
}

export interface UploadProgressPayload {
  bytesUploaded: number;
  totalBytes: number;
  progress: number;
  speedBps: number;
  status: 'uploading' | 'paused';
}

let cachedToken: string | null = null;
let cachedTokenExpiresAt = 0;

export function getStoredAccessToken(): string | null {
  if (cachedToken && Date.now() < cachedTokenExpiresAt - 30_000) {
    return cachedToken;
  }
  return null;
}

export function clearStoredAccessToken(): void {
  if (cachedToken && window.google?.accounts?.oauth2) {
    try {
      window.google.accounts.oauth2.revoke(cachedToken);
    } catch {
      // Ignore revoke errors on stale tokens
    }
  }
  cachedToken = null;
  cachedTokenExpiresAt = 0;
}

export function requestGoogleDriveToken(
  clientId: string,
  interactive = true
): Promise<string> {
  const existing = getStoredAccessToken();
  if (existing) {
    return Promise.resolve(existing);
  }

  return new Promise((resolve, reject) => {
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      reject(
        new Error(
          'Google Identity Services script is still loading or blocked. Please allow accounts.google.com and try again.'
        )
      );
      return;
    }
    if (!clientId.trim()) {
      reject(new Error('Please configure your Google OAuth Client ID first.'));
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId.trim(),
      scope: DRIVE_SCOPE,
      callback: (res) => {
        if (res.error || !res.access_token) {
          reject(
            new Error(
              res.error_description || res.error || 'Google Drive sign-in failed.'
            )
          );
          return;
        }
        cachedToken = res.access_token;
        cachedTokenExpiresAt = Date.now() + (res.expires_in ?? 3600) * 1000;
        resolve(res.access_token);
      },
      error_callback: (err) => {
        reject(new Error(err.message || err.type || 'Google sign-in popup closed.'));
      },
    });

    tokenClient.requestAccessToken({ prompt: interactive ? '' : 'none' });
  });
}

export async function ensureWorshipDiaryFolder(
  accessToken: string,
  config: GoogleDriveConfig
): Promise<string> {
  if (config.folderId?.trim()) {
    return config.folderId.trim();
  }

  const folderName = (config.folderName || 'Worship Diary').trim();
  const escaped = folderName.replace(/'/g, "\\'");
  const q = encodeURIComponent(
    `name='${escaped}' and mimeType='application/vnd.google-apps.folder' and trashed=false`
  );
  const searchRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!searchRes.ok) {
    throw new Error(`Unable to inspect Google Drive folders (${searchRes.status}).`);
  }

  const searchJson = (await searchRes.json()) as {
    files?: Array<{ id: string; name: string }>;
  };

  if (searchJson.files && searchJson.files.length > 0) {
    return searchJson.files[0].id;
  }

  const createRes = await fetch(
    'https://www.googleapis.com/drive/v3/files?fields=id,name',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        name: folderName,
        mimeType: 'application/vnd.google-apps.folder',
      }),
    }
  );

  if (!createRes.ok) {
    throw new Error(`Failed to create "${folderName}" folder in Google Drive.`);
  }

  const created = (await createRes.json()) as { id: string };
  return created.id;
}

function parseRangeEnd(rangeHeader: string | null): number | null {
  if (!rangeHeader) return null;
  const match = /bytes=0-(\d+)/.exec(rangeHeader);
  return match ? Number(match[1]) + 1 : null;
}

export function startResumableDriveUpload(
  file: File,
  accessToken: string,
  folderId: string | undefined,
  onProgress: (payload: UploadProgressPayload) => void
): ResumableUploadController {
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
    const metadata: Record<string, unknown> = {
      name: file.name,
      mimeType: file.type || 'application/octet-stream',
    };
    if (folderId) {
      metadata.parents = [folderId];
    }

    const initRes = await fetch(
      'https://www.googleapis.com/upload/drive/v3/files?uploadType=resumable&fields=id,name,mimeType,size,webViewLink,webContentLink',
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json; charset=UTF-8',
          'X-Upload-Content-Type': file.type || 'application/octet-stream',
          'X-Upload-Content-Length': String(file.size),
        },
        body: JSON.stringify(metadata),
      }
    );

    if (!initRes.ok) {
      const errorText = await initRes.text().catch(() => '');
      throw new Error(
        `Could not start Google Drive upload (${initRes.status}): ${errorText || initRes.statusText}`
      );
    }

    const sessionUri = initRes.headers.get('Location');
    if (!sessionUri) {
      throw new Error('Google Drive did not return a resumable upload session URL.');
    }

    // Handle zero-byte files cleanly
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
      const data = (await emptyRes.json()) as DriveUploadedFile;
      return {
        ...data,
        size: Number(data.size ?? 0),
        uploadedAt: new Date().toISOString(),
        driveFolderId: folderId,
      };
    }

    let offset = 0;
    let retries = 0;
    const maxRetries = 6;
    const startedAt = Date.now();

    while (offset < file.size) {
      if (cancelled) {
        throw new Error('Upload cancelled by user.');
      }
      if (paused) {
        onProgress({
          bytesUploaded: offset,
          totalBytes: file.size,
          progress: Math.round((offset / file.size) * 100),
          speedBps: 0,
          status: 'paused',
        });
        await waitWhilePaused();
        if (cancelled) {
          throw new Error('Upload cancelled by user.');
        }
      }

      const end = Math.min(offset + CHUNK_SIZE, file.size);
      const chunk = file.slice(offset, end);

      try {
        const result = await new Promise<{
          done: boolean;
          nextOffset: number;
          file?: DriveUploadedFile;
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
              const parsed = JSON.parse(xhr.responseText) as DriveUploadedFile;
              resolve({ done: true, nextOffset: file.size, file: parsed });
              return;
            }
            if (xhr.status === 308) {
              const confirmed = parseRangeEnd(xhr.getResponseHeader('Range'));
              resolve({ done: false, nextOffset: confirmed ?? end });
              return;
            }
            reject(
              new Error(`HTTP ${xhr.status}: ${xhr.responseText || xhr.statusText}`)
            );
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
            ...result.file,
            size: Number(result.file.size ?? file.size),
            webViewLink:
              result.file.webViewLink ||
              `https://drive.google.com/file/d/${result.file.id}/view`,
            uploadedAt: new Date().toISOString(),
            driveFolderId: folderId,
          };
        }

        offset = result.nextOffset;
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        if (message === 'ABORT_CANCEL' || cancelled) {
          throw new Error('Upload cancelled by user.');
        }
        if (message === 'ABORT_PAUSE' || paused) {
          // Query server for exact received byte offset before pausing/resuming
          continue;
        }

        retries += 1;
        if (retries > maxRetries) {
          throw err instanceof Error ? err : new Error(message);
        }

        // Query Google Drive for confirmed offset before retrying
        try {
          const checkRes = await fetch(sessionUri, {
            method: 'PUT',
            headers: {
              'Content-Range': `bytes */${file.size}`,
            },
          });
          if (checkRes.status === 308) {
            const confirmed = parseRangeEnd(checkRes.headers.get('Range'));
            if (confirmed !== null) {
              offset = confirmed;
            }
          } else if (checkRes.status === 200 || checkRes.status === 201) {
            const parsed = (await checkRes.json()) as DriveUploadedFile;
            return {
              ...parsed,
              size: Number(parsed.size ?? file.size),
              webViewLink:
                parsed.webViewLink ||
                `https://drive.google.com/file/d/${parsed.id}/view`,
              uploadedAt: new Date().toISOString(),
              driveFolderId: folderId,
            };
          }
        } catch {
          // Ignore status probe errors and back off
        }

        const backoffMs = Math.min(1000 * 2 ** (retries - 1), 16000);
        await new Promise((r) => setTimeout(r, backoffMs));
      }
    }

    throw new Error('Upload ended unexpectedly before completion.');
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

export async function syncEntriesBackupToDrive(
  accessToken: string,
  folderId: string,
  entriesJson: string
): Promise<string> {
  const fileName = 'worship-diary-entries.json';
  const q = encodeURIComponent(
    `name='${fileName}' and '${folderId}' in parents and trashed=false`
  );
  const listRes = await fetch(
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)`,
    { headers: { Authorization: `Bearer ${accessToken}` } }
  );

  if (!listRes.ok) {
    throw new Error(`Could not check backup file (${listRes.status})`);
  }

  const listData = (await listRes.json()) as {
    files?: Array<{ id: string }>;
  };
  const existingId = listData.files?.[0]?.id;

  const boundary = `wd_${Date.now()}`;
  const metadata = existingId
    ? { name: fileName }
    : { name: fileName, parents: [folderId] };

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${entriesJson}\r\n` +
    `--${boundary}--`;

  const url = existingId
    ? `https://www.googleapis.com/upload/drive/v3/files/${existingId}?uploadType=multipart&fields=id,webViewLink`
    : 'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,webViewLink';

  const res = await fetch(url, {
    method: existingId ? 'PATCH' : 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
  });

  if (!res.ok) {
    throw new Error(`Failed to back up entries to Google Drive (${res.status})`);
  }

  const json = (await res.json()) as { id: string };
  return json.id;
}
