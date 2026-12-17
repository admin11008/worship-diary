import { useState } from 'react';
import {
  CheckCircle2,
  Cloud,
  CloudUpload,
  Download,
  KeyRound,
  LogOut,
  Mail,
  ShieldCheck,
  User as UserIcon,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  changeUserPassword,
  formatAuthError,
  logoutUser,
  resetUserPassword,
  updateUserDisplayName,
} from '../services/firebase';
import { AuthPanel } from './AuthPanel';

interface SettingsPageProps {
  user: User | null;
  entriesCount: number;
  isInstalled: boolean;
  isDriveConnected: boolean;
  onTriggerInstall: () => void;
  onOpenDriveSetup: () => void;
  onSyncAllToDrive: () => Promise<void>;
  onExportJson: () => void;
  onToast: (message: string) => void;
  onProfileUpdated: () => void;
}

export function SettingsPage({
  user,
  entriesCount,
  isInstalled,
  isDriveConnected,
  onTriggerInstall,
  onOpenDriveSetup,
  onSyncAllToDrive,
  onExportJson,
  onToast,
  onProfileUpdated,
}: SettingsPageProps) {
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [savingName, setSavingName] = useState(false);

  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [passwordError, setPasswordError] = useState<string | null>(null);
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null);

  const [syncingDrive, setSyncingDrive] = useState(false);

  const hasPasswordProvider = Boolean(
    user?.providerData.some((p) => p.providerId === 'password')
  );

  const handleSaveName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user || !displayName.trim()) return;
    setSavingName(true);
    try {
      await updateUserDisplayName(user, displayName);
      onProfileUpdated();
      onToast('Display name updated');
    } catch (err) {
      onToast(formatAuthError(err));
    } finally {
      setSavingName(false);
    }
  };

  const handleChangePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setPasswordError(null);
    setPasswordSuccess(null);

    if (newPassword.length < 6) {
      setPasswordError('New password must be at least 6 characters.');
      return;
    }
    if (newPassword !== confirmPassword) {
      setPasswordError('New passwords do not match.');
      return;
    }

    setSavingPassword(true);
    try {
      await changeUserPassword(user, currentPassword, newPassword);
      setCurrentPassword('');
      setNewPassword('');
      setConfirmPassword('');
      setPasswordSuccess('Password updated successfully.');
      onToast('Password updated');
    } catch (err) {
      setPasswordError(formatAuthError(err));
    } finally {
      setSavingPassword(false);
    }
  };

  const handleSendResetEmail = async () => {
    if (!user?.email) return;
    setPasswordError(null);
    setPasswordSuccess(null);
    try {
      await resetUserPassword(user.email);
      setPasswordSuccess(`Password reset link sent to ${user.email}.`);
    } catch (err) {
      setPasswordError(formatAuthError(err));
    }
  };

  const handleBackupDrive = async () => {
    setSyncingDrive(true);
    try {
      await onSyncAllToDrive();
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Drive backup failed');
    } finally {
      setSyncingDrive(false);
    }
  };

  return (
    <div className="settings-wrap">
      {/* Install App Card */}
      <section className="card-panel">
        <div className="install-settings-row">
          <div className="install-brand-row">
            <img
              src="/icon-192.png"
              alt="Worship App Icon"
              className="install-app-icon"
              width={48}
              height={48}
            />
            <div>
              <h3>Worship App</h3>
              <p className="card-panel-sub">
                {isInstalled
                  ? 'Installed on this device as an app'
                  : 'Install on your phone home screen for one-tap access'}
              </p>
            </div>
          </div>

          {isInstalled ? (
            <span className="drive-pill drive-pill--on">
              <CheckCircle2 size={14} /> Installed
            </span>
          ) : (
            <button
              type="button"
              className="btn-primary"
              onClick={onTriggerInstall}
            >
              <Download size={16} /> Install App
            </button>
          )}
        </div>
      </section>

      {/* Account & Authentication Card */}
      <section className="card-panel">
        <div className="card-panel-header">
          <div className="title-with-icon">
            <UserIcon size={18} className="accent-icon" />
            <div>
              <h3>Account & Profile</h3>
              <p className="card-panel-sub">
                {user
                  ? `Signed in with ${user.email}`
                  : 'Sign in with Google or Gmail & Password'}
              </p>
            </div>
          </div>

          {user && (
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={() => void logoutUser().then(() => onToast('Signed out'))}
            >
              <LogOut size={14} /> Sign Out
            </button>
          )}
        </div>

        {!user ? (
          <AuthPanel onSuccess={(msg) => onToast(msg)} />
        ) : (
          <div className="stack-gap">
            <div className="account-summary-box">
              <div className="account-avatar">
                {user.photoURL ? (
                  <img src={user.photoURL} alt={user.displayName || 'Profile'} />
                ) : (
                  <span>
                    {(user.displayName || user.email || 'W')[0].toUpperCase()}
                  </span>
                )}
              </div>
              <div className="account-meta">
                <div className="account-name">
                  {user.displayName || 'Worship Member'}
                </div>
                <div className="account-email">{user.email}</div>
                <div className="account-providers">
                  <ShieldCheck size={13} />
                  {user.providerData
                    .map((p) =>
                      p.providerId === 'google.com' ? 'Google' : 'Email & Password'
                    )
                    .join(' + ')}
                </div>
              </div>
            </div>

            {/* Update Display Name */}
            <form onSubmit={handleSaveName} className="settings-subform">
              <label className="field-block">
                <span className="field-label">Display Name</span>
                <div className="inline-add-row">
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Your full name"
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    required
                  />
                  <button
                    type="submit"
                    className="btn-primary btn-sm"
                    disabled={savingName}
                  >
                    {savingName ? 'Saving...' : 'Update Name'}
                  </button>
                </div>
              </label>
            </form>

            <hr className="section-divider" />

            {/* Password Change */}
            <form onSubmit={handleChangePassword} className="settings-subform stack-gap">
              <div className="label-row">
                <span className="field-label title-with-icon">
                  <KeyRound size={14} /> Change Password
                </span>
                {user.email && (
                  <button
                    type="button"
                    className="btn-link-sm"
                    onClick={() => void handleSendResetEmail()}
                  >
                    <Mail size={13} /> Send Reset Email
                  </button>
                )}
              </div>

              {passwordError && (
                <div className="status-banner status-banner--error">
                  {passwordError}
                </div>
              )}
              {passwordSuccess && (
                <div className="status-banner status-banner--success">
                  {passwordSuccess}
                </div>
              )}

              {hasPasswordProvider && (
                <label className="field-block">
                  <span className="field-label">Current Password</span>
                  <input
                    type="password"
                    className="field-input"
                    placeholder="Enter current password"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                    required
                  />
                </label>
              )}

              <div className="grid-2">
                <label className="field-block">
                  <span className="field-label">New Password</span>
                  <input
                    type="password"
                    className="field-input"
                    placeholder="Min. 6 characters"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">Confirm New Password</span>
                  <input
                    type="password"
                    className="field-input"
                    placeholder="Re-enter new password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    minLength={6}
                    required
                  />
                </label>
              </div>

              <div>
                <button
                  type="submit"
                  className="btn-secondary"
                  disabled={savingPassword}
                >
                  {savingPassword ? 'Updating...' : 'Update Password'}
                </button>
              </div>
            </form>
          </div>
        )}
      </section>

      {/* Google Drive & Data Backup Card */}
      <section className="card-panel">
        <div className="card-panel-header">
          <div className="title-with-icon">
            <Cloud size={18} className="accent-icon" />
            <div>
              <h3>Google Drive & Diary Backups</h3>
              <p className="card-panel-sub">
                {entriesCount} saved diary {entriesCount === 1 ? 'entry' : 'entries'} •{' '}
                {isDriveConnected ? 'Google Drive connected' : 'Drive setup available'}
              </p>
            </div>
          </div>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="btn-secondary"
            onClick={onOpenDriveSetup}
          >
            <Cloud size={16} />
            {isDriveConnected ? 'Manage Drive Connection' : 'Connect Google Drive'}
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={() => void handleBackupDrive()}
            disabled={syncingDrive || entriesCount === 0}
          >
            <CloudUpload size={16} />
            {syncingDrive ? 'Backing up...' : 'Backup Entries to Drive'}
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={onExportJson}
            disabled={entriesCount === 0}
          >
            <Download size={16} /> Export JSON
          </button>
        </div>
      </section>
    </div>
  );
}
