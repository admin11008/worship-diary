import { useState } from 'react';
import { CheckCircle2, Cloud, Copy, ExternalLink, X } from 'lucide-react';
import type { GoogleDriveConfig } from '../types/diary';

interface DriveSetupModalProps {
  open: boolean;
  config: GoogleDriveConfig;
  isConnected: boolean;
  onClose: () => void;
  onSaveAndConnect: (config: GoogleDriveConfig) => Promise<void>;
  onDisconnect: () => void;
}

export function DriveSetupModal({
  open,
  config,
  isConnected,
  onClose,
  onSaveAndConnect,
  onDisconnect,
}: DriveSetupModalProps) {
  const [clientId, setClientId] = useState(config.clientId);
  const [folderName, setFolderName] = useState(config.folderName || 'Worship Diary');
  const [folderId, setFolderId] = useState(config.folderId || '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copiedOrigin, setCopiedOrigin] = useState(false);

  if (!open) return null;

  const currentOrigin = window.location.origin;

  const handleCopyOrigin = async () => {
    try {
      await navigator.clipboard.writeText(currentOrigin);
      setCopiedOrigin(true);
      setTimeout(() => setCopiedOrigin(false), 2000);
    } catch {
      // Ignore clipboard failures
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    try {
      await onSaveAndConnect({
        clientId: clientId.trim(),
        folderName: folderName.trim() || 'Worship Diary',
        folderId: folderId.trim() || undefined,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to connect Google Drive.');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="drive-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <Cloud size={20} className="accent-icon" />
            <h2 id="drive-modal-title">Google Drive Connection</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close modal"
          >
            <X size={18} />
          </button>
        </div>

        <p className="modal-subtitle">
          Files uploaded under <strong>Sermon Audio</strong> use Google Drive Resumable
          Chunked Upload directly from your browser—supporting <strong>all file types</strong> and{' '}
          <strong>unlimited file sizes</strong> (up to your Google Drive storage limit).
        </p>

        {isConnected && (
          <div className="status-banner status-banner--success">
            <CheckCircle2 size={16} />
            <span>Connected to Google Drive</span>
            <button
              type="button"
              className="btn-link-danger"
              onClick={onDisconnect}
            >
              Sign out
            </button>
          </div>
        )}

        {error && <div className="status-banner status-banner--error">{error}</div>}

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-block">
            <span className="field-label">Google OAuth 2.0 Client ID</span>
            <input
              type="text"
              className="field-input"
              placeholder="1234567890-abcdefg.apps.googleusercontent.com"
              value={clientId}
              onChange={(e) => setClientId(e.target.value)}
              required
            />
          </label>

          <div className="grid-2">
            <label className="field-block">
              <span className="field-label">Target Folder Name</span>
              <input
                type="text"
                className="field-input"
                placeholder="Worship Diary"
                value={folderName}
                onChange={(e) => setFolderName(e.target.value)}
              />
            </label>

            <label className="field-block">
              <span className="field-label">Specific Folder ID (Optional)</span>
              <input
                type="text"
                className="field-input"
                placeholder="Auto-creates folder if blank"
                value={folderId}
                onChange={(e) => setFolderId(e.target.value)}
              />
            </label>
          </div>

          <details className="setup-guide" open={!config.clientId}>
            <summary>How to get your free Google OAuth Client ID (one-time setup)</summary>
            <ol>
              <li>
                Open{' '}
                <a
                  href="https://console.cloud.google.com/apis/library/drive.googleapis.com"
                  target="_blank"
                  rel="noreferrer"
                >
                  Google Cloud Console <ExternalLink size={12} />
                </a>{' '}
                and enable the <strong>Google Drive API</strong>.
              </li>
              <li>
                Go to <strong>Google Auth Platform / OAuth Consent Screen</strong>, choose{' '}
                <strong>External</strong>, and add your Google email under <strong>Test users</strong>.
              </li>
              <li>
                Create an <strong>OAuth Client ID</strong> of type{' '}
                <strong>Web application</strong>.
              </li>
              <li>
                Add this exact URL under <strong>Authorized JavaScript origins</strong>:
                <div className="origin-copy-row">
                  <code>{currentOrigin}</code>
                  <button
                    type="button"
                    className="btn-secondary btn-xs"
                    onClick={handleCopyOrigin}
                  >
                    <Copy size={12} />
                    {copiedOrigin ? 'Copied' : 'Copy'}
                  </button>
                </div>
              </li>
            </ol>
          </details>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? 'Connecting...' : 'Save & Connect Google Drive'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
