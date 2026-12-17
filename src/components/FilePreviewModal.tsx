import { Download, X } from 'lucide-react';
import type { ResolvedMedia } from '../services/driveBridge';

interface FilePreviewModalProps {
  open: boolean;
  fileName: string;
  loading: boolean;
  error: string | null;
  media: ResolvedMedia | null;
  onClose: () => void;
}

function isAudioFile(mime: string, name: string): boolean {
  return (
    mime.toLowerCase().startsWith('audio/') ||
    /\.(mp3|wav|m4a|aac|ogg|flac|wma)$/i.test(name)
  );
}

function isVideoFile(mime: string, name: string): boolean {
  return (
    mime.toLowerCase().startsWith('video/') ||
    /\.(mp4|mov|mkv|webm|avi)$/i.test(name)
  );
}

function isImageFile(mime: string, name: string): boolean {
  return (
    mime.toLowerCase().startsWith('image/') ||
    /\.(png|jpg|jpeg|webp|gif|svg)$/i.test(name)
  );
}

function isFramePreviewable(mime: string, name: string): boolean {
  const lower = mime.toLowerCase();
  return (
    lower.includes('pdf') ||
    lower.startsWith('text/') ||
    /\.(pdf|txt|csv|json|md)$/i.test(name)
  );
}

export function FilePreviewModal({
  open,
  fileName,
  loading,
  error,
  media,
  onClose,
}: FilePreviewModalProps) {
  if (!open) return null;

  const mime = media?.mimeType || '';
  const resolvedName = media?.name || fileName;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="file-preview-title"
    >
      <div className="modal-card file-preview-modal">
        <div className="modal-header">
          <h2 id="file-preview-title" className="file-preview-heading">
            {resolvedName}
          </h2>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close file viewer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="file-preview-body">
          {loading && <div className="drawer-empty">Loading file...</div>}
          {error && <div className="status-banner status-banner--error">{error}</div>}

          {!loading && !error && media?.mode === 'blob' && (
            <>
              {isAudioFile(mime, resolvedName) ? (
                <div className="file-audio-stage">
                  <audio
                    controls
                    autoPlay
                    src={media.objectUrl}
                    className="inline-audio-el"
                  />
                </div>
              ) : isVideoFile(mime, resolvedName) ? (
                <video
                  controls
                  autoPlay
                  src={media.objectUrl}
                  className="file-video-el"
                />
              ) : isImageFile(mime, resolvedName) ? (
                <img
                  src={media.objectUrl}
                  alt={resolvedName}
                  className="file-image-el"
                />
              ) : isFramePreviewable(mime, resolvedName) ? (
                <iframe
                  src={media.objectUrl}
                  title={resolvedName}
                  className="file-iframe-el"
                />
              ) : (
                <div className="empty-state-box">
                  <p>Preview is not supported for this file format. Download to open on your device.</p>
                </div>
              )}

              <div className="file-preview-footer">
                <a
                  href={media.objectUrl}
                  download={resolvedName}
                  className="btn-primary btn-xs"
                >
                  <Download size={14} /> Download File
                </a>
              </div>
            </>
          )}

          {!loading && !error && media?.mode === 'embed' && (
            <>
              <div className="post-embed-frame-wrap">
                <iframe
                  src={media.previewUrl}
                  title={resolvedName}
                  allow="autoplay"
                  allowFullScreen
                />
              </div>
              <div className="file-preview-footer">
                <a
                  href={media.downloadUrl}
                  download={resolvedName}
                  className="btn-primary btn-xs"
                >
                  <Download size={14} /> Download File
                </a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
