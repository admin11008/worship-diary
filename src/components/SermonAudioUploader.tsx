import { useRef, useState } from 'react';
import {
  Cloud,
  ExternalLink,
  FileAudio,
  File as FileIcon,
  FileText,
  FileVideo,
  Image as ImageIcon,
  Pause,
  Play,
  RotateCcw,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import {
  ensureWorshipDiaryFolder,
  requestGoogleDriveToken,
  startResumableDriveUpload,
  type ResumableUploadController,
} from '../services/googleDrive';
import type {
  DriveUploadedFile,
  GoogleDriveConfig,
  UploadTaskState,
} from '../types/diary';

import { formatBytes } from '../utils/format';

interface SermonAudioUploaderProps {
  files: DriveUploadedFile[];
  disabled: boolean;
  driveConfig: GoogleDriveConfig;
  isDriveConnected: boolean;
  onFileUploaded: (file: DriveUploadedFile) => void;
  onRemoveFile: (fileId: string) => void;
  onRequireDriveSetup: () => void;
  onConnectionChanged: (connected: boolean) => void;
}

interface PendingLocalFile {
  tempId: string;
  file: File;
}

function getFileIcon(mimeType: string, fileName: string) {
  const lower = (mimeType || fileName).toLowerCase();
  if (lower.startsWith('audio/') || /\.(mp3|wav|m4a|aac|ogg|flac)$/i.test(fileName)) {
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
  driveConfig,
  isDriveConnected,
  onFileUploaded,
  onRemoveFile,
  onRequireDriveSetup,
  onConnectionChanged,
}: SermonAudioUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controllersRef = useRef<Record<string, ResumableUploadController>>({});
  const pendingFilesRef = useRef<Record<string, File>>({});

  const [dragOver, setDragOver] = useState(false);
  const [tasks, setTasks] = useState<UploadTaskState[]>([]);
  const [pendingQueue, setPendingQueue] = useState<PendingLocalFile[]>([]);

  const updateTask = (tempId: string, patch: Partial<UploadTaskState>) => {
    setTasks((prev) =>
      prev.map((t) => (t.tempId === tempId ? { ...t, ...patch } : t))
    );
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

    try {
      const token = await requestGoogleDriveToken(driveConfig.clientId, true);
      onConnectionChanged(true);
      const folderId = await ensureWorshipDiaryFolder(token, driveConfig);

      const controller = startResumableDriveUpload(
        file,
        token,
        folderId,
        (payload) => {
          updateTask(tempId, {
            bytesUploaded: payload.bytesUploaded,
            progress: payload.progress,
            speedBps: payload.speedBps,
            status: payload.status,
          });
        }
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

    if (!driveConfig.clientId.trim()) {
      const queued = incoming.map((file) => ({
        tempId: crypto.randomUUID(),
        file,
      }));
      setPendingQueue((prev) => [...prev, ...queued]);
      onRequireDriveSetup();
      return;
    }

    for (const file of incoming) {
      void runUploadForFile(file);
    }
  };

  const handleUploadPending = async () => {
    if (!driveConfig.clientId.trim()) {
      onRequireDriveSetup();
      return;
    }
    const toProcess = [...pendingQueue];
    setPendingQueue([]);
    for (const item of toProcess) {
      void runUploadForFile(item.file);
    }
  };

  return (
    <div className="uploader-shell">
      <div
        className={`dropzone ${dragOver ? 'dropzone--active' : ''} ${
          disabled ? 'dropzone--disabled' : ''
        }`}
        onDragOver={(e) => {
          if (disabled) return;
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          if (disabled) return;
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
          disabled={disabled}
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
              Upload Sermon Audio or Any File to Google Drive
            </div>
            <div className="dropzone-sub">
              All file types supported • Unlimited size (resumable chunk upload) •{' '}
              {isDriveConnected ? (
                <span className="drive-pill drive-pill--on">
                  <Cloud size={12} /> Drive Ready
                </span>
              ) : (
                <button
                  type="button"
                  className="btn-link"
                  onClick={onRequireDriveSetup}
                >
                  Connect Google Drive
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            className="btn-secondary"
            disabled={disabled}
            onClick={() => inputRef.current?.click()}
          >
            Choose File(s)
          </button>
        </div>
      </div>

      {pendingQueue.length > 0 && (
        <div className="pending-queue">
          <div className="pending-queue-header">
            <span>
              {pendingQueue.length} file{pendingQueue.length > 1 ? 's' : ''} ready to
              upload to Google Drive
            </span>
            <button
              type="button"
              className="btn-primary btn-xs"
              onClick={handleUploadPending}
            >
              {driveConfig.clientId.trim()
                ? 'Upload to Google Drive'
                : 'Connect Drive & Upload'}
            </button>
          </div>
          {pendingQueue.map((item) => (
            <div key={item.tempId} className="file-row">
              <div className="file-row-main">
                <span className="file-row-icon">
                  {getFileIcon(item.file.type, item.file.name)}
                </span>
                <div className="file-row-meta">
                  <span className="file-name">{item.file.name}</span>
                  <span className="file-sub">
                    {formatBytes(item.file.size)} • Waiting for Google Drive connection
                  </span>
                </div>
              </div>
              <button
                type="button"
                className="icon-btn"
                title="Remove queued file"
                onClick={() =>
                  setPendingQueue((prev) =>
                    prev.filter((q) => q.tempId !== item.tempId)
                  )
                }
              >
                <X size={16} />
              </button>
            </div>
          ))}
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

      {files.length > 0 && (
        <div className="saved-files-list">
          {files.map((file) => (
            <div key={file.id} className="file-row file-row--saved">
              <div className="file-row-main">
                <span className="file-row-icon file-row-icon--drive">
                  {getFileIcon(file.mimeType, file.name)}
                </span>
                <div className="file-row-meta">
                  <span className="file-name">{file.name}</span>
                  <span className="file-sub">
                    {formatBytes(file.size)} • Saved in Google Drive
                  </span>
                </div>
              </div>
              <div className="file-row-actions">
                <a
                  href={file.webViewLink}
                  target="_blank"
                  rel="noreferrer"
                  className="btn-secondary btn-xs"
                >
                  Open in Drive <ExternalLink size={12} />
                </a>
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
          ))}
        </div>
      )}
    </div>
  );
}
