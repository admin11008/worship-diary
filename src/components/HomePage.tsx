import {
  ArrowRight,
  BookOpen,
  Calendar,
  Cloud,
  Download,
  FilePlus2,
  LogIn,
  Settings as SettingsIcon,
  Sparkles,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { WorshipDiaryEntry } from '../types/diary';
import { formatReadableDate } from '../utils/format';
import { PrayerHandsIcon } from './PrayerHandsIcon';

interface HomePageProps {
  user: User | null;
  entries: WorshipDiaryEntry[];
  isInstalled: boolean;
  isDriveConnected: boolean;
  onOpenDiaryNew: () => void;
  onOpenDiaryTab: () => void;
  onSelectEntry: (entry: WorshipDiaryEntry) => void;
  onOpenSettings: () => void;
  onOpenAuth: () => void;
  onTriggerInstall: () => void;
}

export function HomePage({
  user,
  entries,
  isInstalled,
  isDriveConnected,
  onOpenDiaryNew,
  onOpenDiaryTab,
  onSelectEntry,
  onOpenSettings,
  onOpenAuth,
  onTriggerInstall,
}: HomePageProps) {
  const recentEntries = [...entries]
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt.localeCompare(a.updatedAt))
    .slice(0, 5);

  const greetingName = user?.displayName || user?.email?.split('@')[0] || 'Friend';

  return (
    <div className="home-wrap">
      {/* Welcome Hero Card */}
      <section className="hero-card">
        <div className="hero-top">
          <div className="hero-icon-badge">
            <PrayerHandsIcon size={28} />
          </div>
          <div>
            <span className="hero-eyebrow">Worship Companion</span>
            <h2 className="hero-title">Welcome, {greetingName}</h2>
            <p className="hero-sub">
              Record service logs, songs, sermon notes, announcements, and audio in your Worship Diary.
            </p>
          </div>
        </div>

        <div className="hero-actions">
          <button
            type="button"
            className="btn-primary"
            onClick={onOpenDiaryNew}
          >
            <FilePlus2 size={16} /> New Diary Entry
          </button>

          <button
            type="button"
            className="btn-secondary"
            onClick={onOpenDiaryTab}
          >
            <BookOpen size={16} /> Open Diary
          </button>

          {!isInstalled && (
            <button
              type="button"
              className="btn-secondary"
              onClick={onTriggerInstall}
            >
              <Download size={16} /> Install App
            </button>
          )}

          {!user && (
            <button
              type="button"
              className="btn-secondary"
              onClick={onOpenAuth}
            >
              <LogIn size={16} /> Sign In
            </button>
          )}
        </div>
      </section>

      {/* Summary Stats */}
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Saved Diary Entries</div>
          <div className="stat-value">{entries.length}</div>
          <div className="stat-note">
            {user ? 'Synced to your account & device' : 'Saved on this device'}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Latest Sermon</div>
          <div className="stat-value stat-value--text">
            {recentEntries[0]?.sermonTitle || 'No sermon recorded yet'}
          </div>
          <div className="stat-note">
            {recentEntries[0]
              ? formatReadableDate(recentEntries[0].date)
              : 'Tap New Diary Entry to begin'}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Cloud & Storage</div>
          <div className="stat-value stat-value--text">
            {isDriveConnected ? 'Google Drive Connected' : 'Ready to Connect'}
          </div>
          <div className="stat-note">
            {user ? `Signed in as ${user.email}` : 'Sign in via Settings to sync'}
          </div>
        </div>
      </section>

      {/* Recent Diary Records */}
      <section className="card-panel">
        <div className="card-panel-header">
          <div>
            <h3>Recent Worship Diary</h3>
            <p className="card-panel-sub">Tap any service record to view or edit in Diary</p>
          </div>
          <button
            type="button"
            className="btn-link"
            onClick={onOpenDiaryTab}
          >
            Go to Diary <ArrowRight size={14} />
          </button>
        </div>

        {recentEntries.length === 0 ? (
          <div className="empty-state-box">
            <Sparkles size={20} className="accent-icon" />
            <p>Your Worship Diary is ready for its first entry.</p>
            <button
              type="button"
              className="btn-primary btn-xs"
              onClick={onOpenDiaryNew}
            >
              Create First Entry
            </button>
          </div>
        ) : (
          <div className="recent-list">
            {recentEntries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="recent-row"
                onClick={() => onSelectEntry(entry)}
              >
                <div className="recent-row-main">
                  <div className="recent-row-badges">
                    <span className="entry-badge">
                      {entry.classification || 'Service'}
                    </span>
                    <span className="entry-date">
                      <Calendar size={12} /> {formatReadableDate(entry.date)}
                    </span>
                  </div>
                  <div className="recent-row-title">
                    {entry.sermonTitle || 'Untitled Sermon'}
                  </div>
                  <div className="recent-row-sub">
                    {[
                      entry.writer && `Writer: ${entry.writer}`,
                      entry.presider && `Presider: ${entry.presider}`,
                      entry.overseer && `Leader: ${entry.overseer}`,
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'Tap to open details'}
                  </div>
                </div>
                <ArrowRight size={16} className="recent-arrow" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Quick Links */}
      <section className="quick-links-grid">
        <button
          type="button"
          className="quick-tile"
          onClick={onOpenSettings}
        >
          <SettingsIcon size={18} className="accent-icon" />
          <div>
            <div className="quick-tile-title">Account & Settings</div>
            <div className="quick-tile-sub">Name, password change, app install</div>
          </div>
        </button>

        <button
          type="button"
          className="quick-tile"
          onClick={onOpenSettings}
        >
          <Cloud size={18} className="accent-icon" />
          <div>
            <div className="quick-tile-title">Google Drive & Backups</div>
            <div className="quick-tile-sub">Sermon media storage & JSON export</div>
          </div>
        </button>
      </section>
    </div>
  );
}
