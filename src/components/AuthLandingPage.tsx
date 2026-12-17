import { Download } from 'lucide-react';
import { AuthPanel } from './AuthPanel';

interface AuthLandingPageProps {
  isInstalled: boolean;
  onTriggerInstall: () => void;
  onSuccess: (message: string) => void;
}

export function AuthLandingPage({
  isInstalled,
  onTriggerInstall,
  onSuccess,
}: AuthLandingPageProps) {
  return (
    <div className="auth-landing-shell">
      <div className="auth-landing-card">
        <div className="auth-landing-header">
          <img
            src="/icon-192.png"
            alt="Worship App Icon"
            className="install-app-icon"
            width={64}
            height={64}
          />
          <h1 className="auth-landing-title">Worship</h1>
          <p className="auth-landing-sub">
            Login or Sign Up to access your Worship Diary, shared notes, and service logs.
          </p>
        </div>

        <AuthPanel onSuccess={onSuccess} />

        {!isInstalled && (
          <div className="auth-landing-install">
            <button
              type="button"
              className="btn-secondary auth-install-btn"
              onClick={onTriggerInstall}
            >
              <Download size={16} /> Install Worship App on Phone
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
