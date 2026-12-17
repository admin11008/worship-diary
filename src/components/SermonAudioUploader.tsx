import { useEffect, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  FileAudio,
  File as FileIcon,
  FileText,
  FileVideo,
  Image as ImageIcon,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  fetchHiddenFileMedia,
  isDriveBridgeConfigured,
  startHiddenAdminDriveUpload,
  type HiddenUploadController,
  type ResolvedMedia,
} from '../services/driveBridge';
import type { DriveUploadedFile, UploadTaskState } from '../types/diary';
import { formatBytes } from '../utils/format';
import { FilePreviewModal } from './FilePreviewModal';

interface SermonAudioUploaderProps {
  files: DriveUploadedFile[];
  disabled: boolean;
  ownerEmail?: string | null;
  isAdmin?: boolean;
  onFileUploaded: (file: DriveUploadedFile) => void;
  onRemoveFile: (fileId: string) => void;
}

function isAudioAttachment(mimeType: string, fileName: string): boolean {
  const lower = (mimeType || fileName).toLowerCase();
  return (
    lower.startsWith('audio/') ||
    /\.(mp3|wav|m4a|aac|ogg|flac|wma)$/i.test(fileName)
  );
}

function getFileIcon(mimeType: string, fileName: string) {
  const lower = (mimeType || fileName).toLowerCase();
  if (isAudioAttachment(mimeType, fileName)) {
    return <FileAudio size={18} />;
  }
  if (lower.startsWith('video/') || /\.(mp4|mov|mkv|webm|avi)$/i.test(fileName)) {
    return <FileVideo size={18} />;
  }
  if (lower.startsWith('image/') || /\.(png|jpg|jpeg|webp|gif)$/i.test(fileName)) {
    return <ImageIcon size={18} />;
  }
  if (lower.includes('pdf') || lower.includes('text') || lower.includes('document')) {
    return <FileText size={18} />;
  }
  return <FileIcon size={18} />;
}

export function SermonAudioUploader({
  files,
  disabled,
  ownerEmail,
  isAdmin = false,
  onFileUploaded,
  onRemoveFile,
}: SermonAudioUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controllersRef = useRef<Record<string, HiddenUploadController>>({});
  const pendingFilesRef = useRef<Record<string, File>>({});
  const mediaCacheRef = useRef<Record<string, ResolvedMedia>>({});

  const [dragOver, setDragOver] = useState(false);
  const [tasks, setTasks] = useState<UploadTaskState[]>([]);

  const [inlineAudioMap, setInlineAudioMap] = useState<Record<string, ResolvedMedia>>({});
  const [loadingFileId, setLoadingFileId] = useState<string | null>(null);
  const [fileErrorMap, setFileErrorMap] = useState<Record<string, string>>({});

  const [previewFileName, setPreviewFileName] = useState('');
  const [previewOpen, setPreviewOpen] = useState(false);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [previewMedia, setPreviewMedia] = useState<ResolvedMedia | null>(null);

  useEffect(() => {
    const cache = mediaCacheRef.current;
    return () => {
      for (const item of Object.values(cache)) {
        if (item.mode === 'blob') {
          URL.revokeObjectURL(item.objectUrl);
        }
      }
    };
  }, []);

  const updateTask = (tempId: string, patch: Partial<UploadTaskState>) => {
    setTasks((prev) =>
      prev.map((t) => (t.tempId === tempId ? { ...t, ...patch } : t))
    );
  };

  const resolveMedia = async (file: DriveUploadedFile): Promise<ResolvedMedia> => {
    const cached = mediaCacheRef.current[file.id];
    if (cached) return cached;
    const resolved = await fetchHiddenFileMedia(
      file.id,
      file.name,
      file.mimeType
    );
    mediaCacheRef.current[file.id] = resolved;
    return resolved;
  };

  const handlePlayAudio = async (file: DriveUploadedFile) => {
    if (inlineAudioMap[file.id]) {
      setInlineAudioMap((prev) => {
        const next = { ...prev };
        delete next[file.id];
        return next;
      });
      return;
    }

    setLoadingFileId(file.id);
    setFileErrorMap((prev) => {
      const next = { ...prev };
      delete next[file.id];
      return next;
    });
    try {
      const resolved = await resolveMedia(file);
      setInlineAudioMap((prev) => ({ ...prev, [file.id]: resolved }));
    } catch (err) {
      setFileErrorMap((prev) => ({
        ...prev,
        [file.id]: err instanceof Error ? err.message : 'Unable to play audio.',
      }));
    } finally {
      setLoadingFileId(null);
    }
  };

  const handleOpenFile = async (file: DriveUploadedFile) => {
    setPreviewFileName(file.name);
    setPreviewMedia(null);
    setPreviewError(null);
    setPreviewLoading(true);
    setPreviewOpen(true);

    try {
      const resolved = await resolveMedia(file);
      setPreviewMedia(resolved);
    } catch (err) {
      setPreviewError(
        err instanceof Error ? err.message : 'Unable to open this file.'
      );
    } finally {
      setPreviewLoading(false);
    }
  };

  const runUploadForFile = async (file: File, existingTempId?: string) => {
    const tempId = existingTempId || crypto.randomUUID();
    pendingFilesRef.current[tempId] = file;

    setTasks((prev) => {
      const exists = prev.some((t) => t.tempId === tempId);
      const nextItem: UploadTaskState = {
        tempId,
        fileName: file.name,
        fileSize: file.size,
        mimeType: file.type || 'application/octet-stream',
        bytesUploaded: 0,
        progress: 0,
        speedBps: 0,
        status: 'uploading',
      };
      return exists
        ? prev.map((t) => (t.tempId === tempId ? nextItem : t))
        : [...prev, nextItem];
    });

    if (!isDriveBridgeConfigured()) {
      delete pendingFilesRef.current[tempId];
      setTasks((prev) => prev.filter((t) => t.tempId !== tempId));
      onFileUploaded({
        id: `local-${crypto.randomUUID()}`,
        name: file.name,
        mimeType: file.type || 'application/octet-stream',
        size: file.size,
        webViewLink: '',
        uploadedAt: new Date().toISOString(),
      });
      return;
    }

    try {
      const controller = startHiddenAdminDriveUpload(
        file,
        (payload) => {
          updateTask(tempId, {
            bytesUploaded: payload.bytesUploaded,
            progress: payload.progress,
            speedBps: payload.speedBps,
            status: payload.status,
          });
        },
        ownerEmail,
        isAdmin
      );

      controllersRef.current[tempId] = controller;
      const uploadedFile = await controller.promise;

      delete controllersRef.current[tempId];
      delete pendingFilesRef.current[tempId];
      setTasks((prev) => prev.filter((t) => t.tempId !== tempId));
      onFileUploaded(uploadedFile);
    } catch (err) {
      delete controllersRef.current[tempId];
      const msg = err instanceof Error ? err.message : 'Upload failed.';
      if (msg === 'Upload cancelled by user.') {
        setTasks((prev) => prev.filter((t) => t.tempId !== tempId));
        delete pendingFilesRef.current[tempId];
        return;
      }
      updateTask(tempId, {
        status: 'error',
        errorMessage: msg,
      });
    }
  };

  const handleSelectedFiles = async (selectedList: FileList | File[]) => {
    const incoming = Array.from(selectedList);
    if (incoming.length === 0) return;

    for (const file of incoming) {
      void runUploadForFile(file);
    }
  };

  return (
    <div className="uploader-shell">
      {!disabled && (
        <div
          className={`dropzone ${dragOver ? 'dropzone--active' : ''}`}
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragOver(false);
            if (e.dataTransfer.files.length > 0) {
              void handleSelectedFiles(e.dataTransfer.files);
            }
          }}
        >
          <input
            ref={inputRef}
            type="file"
            multiple
            accept="*/*"
            className="sr-only"
            onChange={(e) => {
              if (e.target.files) {
                void handleSelectedFiles(e.target.files);
                e.target.value = '';
              }
            }}
          />

          <div className="dropzone-content">
            <div className="dropzone-icon">
              <Upload size={20} />
            </div>
            <div className="dropzone-copy">
              <div className="dropzone-title">
                Upload Sermon Audio or Any File
              </div>
              <div className="dropzone-sub">
                All file types supported • Unlimited size
              </div>
            </div>
            <button
              type="button"
              className="btn-secondary"
              onClick={() => inputRef.current?.click()}
            >
              Choose File(s)
            </button>
          </div>
        </div>
      )}

      {tasks.length > 0 && (
        <div className="upload-task-list">
          {tasks.map((task) => (
            <div key={task.tempId} className="upload-task-card">
              <div className="upload-task-top">
                <div className="file-row-main">
                  <span className="file-row-icon">
                    {getFileIcon(task.mimeType, task.fileName)}
                  </span>
                  <div className="file-row-meta">
                    <span className="file-name">{task.fileName}</span>
                    <span className="file-sub">
                      {formatBytes(task.bytesUploaded)} / {formatBytes(task.fileSize)}
                      {task.status === 'uploading' && task.speedBps > 0
                        ? ` • ${formatBytes(task.speedBps)}/s`
                        : ''}
                      {task.status === 'paused' ? ' • Paused' : ''}
                      {task.status === 'error' ? ` • ${task.errorMessage}` : ''}
                    </span>
                  </div>
                </div>
                <div className="upload-task-actions">
                  {task.status === 'uploading' && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Pause upload"
                      onClick={() => controllersRef.current[task.tempId]?.pause()}
                    >
                      <Pause size={15} />
                    </button>
                  )}
                  {task.status === 'paused' && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Resume upload"
                      onClick={() => controllersRef.current[task.tempId]?.resume()}
                    >
                      <Play size={15} />
                    </button>
                  )}
                  {task.status === 'error' && (
                    <button
                      type="button"
                      className="icon-btn"
                      title="Retry upload"
                      onClick={() => {
                        const retryFile = pendingFilesRef.current[task.tempId];
                        if (retryFile) {
                          void runUploadForFile(retryFile, task.tempId);
                        }
                      }}
                    >
                      <RotateCcw size={15} />
                    </button>
                  )}
                  <button
                    type="button"
                    className="icon-btn"
                    title="Cancel"
                    onClick={() => {
                      const ctrl = controllersRef.current[task.tempId];
                      if (ctrl) {
                        ctrl.cancel();
                      } else {
                        setTasks((prev) =>
                          prev.filter((t) => t.tempId !== task.tempId)
                        );
                        delete pendingFilesRef.current[task.tempId];
                      }
                    }}
                  >
                    <X size={15} />
                  </button>
                </div>
              </div>
              <div className="progress-track">
                <div
                  className={`progress-fill ${
                    task.status === 'error' ? 'progress-fill--error' : ''
                  }`}
                  style={{ width: `${task.progress}%` }}
                />
              </div>
            </div>
          ))}
        </div>
      )}

      {files.length > 0 ? (
        <div className="saved-files-list">
          {files.map((file) => {
            const isAudio = isAudioAttachment(file.mimeType, file.name);
            const activeMedia = inlineAudioMap[file.id];
            const isLoading = loadingFileId === file.id;
            const errMsg = fileErrorMap[file.id];

            return (
              <div key={file.id} className="file-card-wrap">
                <div className="file-row file-row--saved">
                  <div className="file-row-main">
                    <span className="file-row-icon file-row-icon--drive">
                      {getFileIcon(file.mimeType, file.name)}
                    </span>
                    <div className="file-row-meta">
                      <span className="file-name">{file.name}</span>
                      <span className="file-sub">
                        {formatBytes(file.size)} • Uploaded
                      </span>
                    </div>
                  </div>
                  <div className="file-row-actions">
                    {isAudio && (
                      <button
                        type="button"
                        className="btn-primary btn-xs"
                        disabled={isLoading}
                        onClick={() => void handlePlayAudio(file)}
                      >
                        {isLoading ? (
                          <Loader2 size={13} className="spin-icon" />
                        ) : activeMedia ? (
                          <Pause size={13} />
                        ) : (
                          <Play size={13} />
                        )}
                        {isLoading
                          ? 'Loading...'
                          : activeMedia
                          ? 'Hide Player'
                          : 'Play'}
                      </button>
                    )}

                    <button
                      type="button"
                      className="btn-secondary btn-xs"
                      onClick={() => void handleOpenFile(file)}
                    >
                      <Eye size={13} /> Open
                    </button>

                    <span className="drive-pill drive-pill--on hide-sm">
                      <CheckCircle2 size={12} /> Saved
                    </span>

                    {!disabled && (
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger"
                        title="Remove attachment from entry"
                        onClick={() => onRemoveFile(file.id)}
                      >
                        <Trash2 size={15} />
                      </button>
                    )}
                  </div>
                </div>

                {errMsg && (
                  <div className="status-banner status-banner--error file-inline-err">
                    {errMsg}
                  </div>
                )}

                {activeMedia && (
                  <div className="inline-player-wrap">
                    {activeMedia.mode === 'blob' ? (
                      <audio
                        controls
                        autoPlay
                        src={activeMedia.objectUrl}
                        className="inline-audio-el"
                      />
                    ) : (
                      <iframe
                        src={activeMedia.previewUrl}
                        title={file.name}
                        className="inline-embed-audio"
                        allow="autoplay"
                      />
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        disabled && (
          <div className="file-empty-note">No files attached to this entry.</div>
        )
      )}

      <FilePreviewModal
        open={previewOpen}
        fileName={previewFileName}
        loading={previewLoading}
        error={previewError}
        media={previewMedia}
        onClose={() => setPreviewOpen(false)}
      />
    </div>
  );
}
