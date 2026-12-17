import { CheckCircle2, Download, Share, Smartphone, X } from 'lucide-react';

interface InstallAppModalProps {
  open: boolean;
  isInstalled: boolean;
  isIos: boolean;
  canNativeInstall: boolean;
  onInstall: () => Promise<'accepted' | 'dismissed' | 'manual'>;
  onClose: (dontShowAgain?: boolean) => void;
}

export function InstallAppModal({
  open,
  isInstalled,
  isIos,
  canNativeInstall,
  onInstall,
  onClose,
}: InstallAppModalProps) {
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="install-modal-title"
    >
      <div className="modal-card install-modal-card">
        <div className="modal-header">
          <div className="install-brand-row">
            <img
              src="/icon-192.png"
              alt="Worship App Icon"
              className="install-app-icon"
              width={52}
              height={52}
            />
            <div>
              <h2 id="install-modal-title" className="install-title">
                Install Worship App
              </h2>
              <p className="install-domain">worship.sni.org.in</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={() => onClose(false)}
            aria-label="Close install popup"
          >
            <X size={18} />
          </button>
        </div>

        <p className="modal-subtitle">
          Add <strong>Worship</strong> to your phone home screen for one-tap access,
          full-screen bottom tabs (Home, Diary, Settings), and quick Worship Diary entry.
        </p>

        {isInstalled ? (
          <div className="status-banner status-banner--success">
            <CheckCircle2 size={17} />
            <span>Worship app is already installed on this device.</span>
          </div>
        ) : canNativeInstall ? (
          <div className="install-actions-stack">
            <button
              type="button"
              className="btn-primary install-cta-btn"
              onClick={() => void onInstall()}
            >
              <Download size={18} />
              Install Worship App
            </button>
          </div>
        ) : isIos ? (
          <div className="install-guide-box">
            <div className="install-guide-title">
              <Smartphone size={16} /> Install on iPhone / iPad
            </div>
            <ol>
              <li>
                Tap the <Share size={13} className="inline-icon" /> <strong>Share</strong>{' '}
                button at the bottom of Safari.
              </li>
              <li>
                Scroll down and tap <strong>Add to Home Screen</strong>.
              </li>
              <li>
                Tap <strong>Add</strong> to install <strong>Worship</strong> with the
                prayer hands icon.
              </li>
            </ol>
          </div>
        ) : (
          <div className="install-guide-box">
            <div className="install-guide-title">
              <Smartphone size={16} /> Install on Android / Chrome
            </div>
            <ol>
              <li>
                Tap the browser menu (<strong>⋮</strong>) in Chrome or Edge.
              </li>
              <li>
                Select <strong>Install app</strong> or <strong>Add to Home screen</strong>.
              </li>
            </ol>
          </div>
        )}

        <div className="install-footer-links">
          <button
            type="button"
            className="btn-link-sm"
            onClick={() => onClose(true)}
          >
            Don&apos;t show on startup
          </button>
          <button
            type="button"
            className="btn-secondary btn-xs"
            onClick={() => onClose(false)}
          >
            Maybe Later
          </button>
        </div>
      </div>
    </div>
  );
}
