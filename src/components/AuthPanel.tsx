import { useState } from 'react';
import { LogIn, Mail, UserPlus } from 'lucide-react';
import {
  formatAuthError,
  isFirebaseConfigured,
  resetUserPassword,
  signInWithEmail,
  signInWithGoogle,
  signUpWithEmail,
} from '../services/firebase';

interface AuthPanelProps {
  onSuccess?: (message: string) => void;
}

export function AuthPanel({ onSuccess }: AuthPanelProps) {
  const [mode, setMode] = useState<'signin' | 'signup' | 'reset'>('signin');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);

  if (!isFirebaseConfigured) {
    return (
      <div className="status-banner status-banner--error">
        Firebase Auth configuration is pending setup.
      </div>
    );
  }

  const switchMode = (next: 'signin' | 'signup' | 'reset') => {
    setMode(next);
    setError(null);
    setInfo(null);
  };

  const handleGoogle = async () => {
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      const user = await signInWithGoogle();
      onSuccess?.(`Welcome, ${user.displayName || user.email || 'Friend'}`);
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setInfo(null);
    setBusy(true);
    try {
      if (mode === 'signin') {
        const user = await signInWithEmail(email, password);
        onSuccess?.(`Signed in as ${user.displayName || user.email}`);
      } else if (mode === 'signup') {
        const user = await signUpWithEmail(name, email, password);
        onSuccess?.(`Account created for ${user.displayName || user.email}`);
      } else {
        await resetUserPassword(email);
        setInfo('Password reset link sent to your email.');
      }
    } catch (err) {
      setError(formatAuthError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-panel">
      {/* Visible Login / Sign Up Switcher */}
      {mode !== 'reset' && (
        <div className="auth-mode-tabs" role="tablist" aria-label="Authentication mode">
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signin'}
            className={`auth-mode-tab ${mode === 'signin' ? 'auth-mode-tab--active' : ''}`}
            onClick={() => switchMode('signin')}
          >
            <LogIn size={15} /> Login
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'signup'}
            className={`auth-mode-tab ${mode === 'signup' ? 'auth-mode-tab--active' : ''}`}
            onClick={() => switchMode('signup')}
          >
            <UserPlus size={15} /> Sign Up
          </button>
        </div>
      )}

      <button
        type="button"
        className="btn-google"
        disabled={busy}
        onClick={() => void handleGoogle()}
      >
        <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
          <path
            fill="#4285F4"
            d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z"
          />
          <path
            fill="#34A853"
            d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z"
          />
          <path
            fill="#FBBC05"
            d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z"
          />
          <path
            fill="#EA4335"
            d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z"
          />
        </svg>
        Continue with Google
      </button>

      <div className="auth-divider">
        <span>or use Gmail / Email</span>
      </div>

      {error && <div className="status-banner status-banner--error">{error}</div>}
      {info && <div className="status-banner status-banner--success">{info}</div>}

      <form onSubmit={handleSubmit} className="stack-gap">
        {mode === 'signup' && (
          <label className="field-block">
            <span className="field-label">Full Name</span>
            <input
              type="text"
              className="field-input"
              placeholder="Your name"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
            />
          </label>
        )}

        <label className="field-block">
          <span className="field-label">Email (Gmail)</span>
          <input
            type="email"
            className="field-input"
            placeholder="name@gmail.com"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            required
          />
        </label>

        {mode !== 'reset' && (
          <label className="field-block">
            <span className="field-label">Password</span>
            <input
              type="password"
              className="field-input"
              placeholder="Enter password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              minLength={6}
              required
            />
          </label>
        )}

        <button type="submit" className="btn-primary" disabled={busy}>
          {mode === 'signin' && (
            <>
              <LogIn size={16} /> {busy ? 'Signing in...' : 'Login'}
            </>
          )}
          {mode === 'signup' && (
            <>
              <UserPlus size={16} /> {busy ? 'Creating account...' : 'Create Account'}
            </>
          )}
          {mode === 'reset' && (
            <>
              <Mail size={16} /> {busy ? 'Sending...' : 'Send Reset Email'}
            </>
          )}
        </button>
      </form>

      <div className="auth-switch-row">
        {mode === 'signin' ? (
          <>
            <button
              type="button"
              className="btn-link-sm"
              onClick={() => switchMode('signup')}
            >
              Create new account
            </button>
            <button
              type="button"
              className="btn-link-sm"
              onClick={() => switchMode('reset')}
            >
              Forgot password?
            </button>
          </>
        ) : (
          <button
            type="button"
            className="btn-link-sm"
            onClick={() => switchMode('signin')}
          >
            Back to Login
          </button>
        )}
      </div>
    </div>
  );
}
