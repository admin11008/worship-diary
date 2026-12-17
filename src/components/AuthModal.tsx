import { X } from 'lucide-react';
import { AuthPanel } from './AuthPanel';
import { PrayerHandsIcon } from './PrayerHandsIcon';

interface AuthModalProps {
  open: boolean;
  onClose: () => void;
  onSuccess: (message: string) => void;
}

export function AuthModal({ open, onClose, onSuccess }: AuthModalProps) {
  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="auth-modal-title"
    >
      <div className="modal-card auth-modal-card">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="brand-mark">
              <PrayerHandsIcon size={20} />
            </div>
            <div>
              <h2 id="auth-modal-title">Sign in to Worship</h2>
              <p className="drawer-sub">Sync your Worship Diary across devices</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close sign-in modal"
          >
            <X size={18} />
          </button>
        </div>

        <div className="auth-modal-body">
          <AuthPanel
            onSuccess={(msg) => {
              onSuccess(msg);
              onClose();
            }}
          />
        </div>
      </div>
    </div>
  );
}
