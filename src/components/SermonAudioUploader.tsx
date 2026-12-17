import { useRef, useState } from 'react';
import {
  CheckCircle2,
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
  isDriveBridgeConfigured,
  startHiddenAdminDriveUpload,
  type HiddenUploadController,
} from '../services/driveBridge';
import type { DriveUploadedFile, UploadTaskState } from '../types/diary';
import { formatBytes } from '../utils/format';

interface SermonAudioUploaderProps {
  files: DriveUploadedFile[];
  disabled: boolean;
  onFileUploaded: (file: DriveUploadedFile) => void;
  onRemoveFile: (fileId: string) => void;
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
  onFileUploaded,
  onRemoveFile,
}: SermonAudioUploaderProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const controllersRef = useRef<Record<string, HiddenUploadController>>({});
  const pendingFilesRef = useRef<Record<string, File>>({});

  const [dragOver, setDragOver] = useState(false);
  const [tasks, setTasks] = useState<UploadTaskState[]>([]);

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

    if (!isDriveBridgeConfigured()) {
      // Store attachment metadata cleanly if bridge URL is pending configuration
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
      const controller = startHiddenAdminDriveUpload(file, (payload) => {
        updateTask(tempId, {
          bytesUploaded: payload.bytesUploaded,
          progress: payload.progress,
          speedBps: payload.speedBps,
          status: payload.status,
        });
      });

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
              Upload Sermon Audio or Any File
            </div>
            <div className="dropzone-sub">
              All file types supported • Unlimited size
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
                    {formatBytes(file.size)} • Uploaded
                  </span>
                </div>
              </div>
              <div className="file-row-actions">
                <span className="drive-pill drive-pill--on">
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
          ))}
        </div>
      )}
    </div>
  );
}
