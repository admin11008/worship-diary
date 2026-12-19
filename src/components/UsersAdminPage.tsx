import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  Eye,
  FolderOpen,
  Paperclip,
  RotateCcw,
  Search,
  Trash2,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  deleteDiaryEntryFromCloud,
  restoreDiaryEntryInCloud,
  subscribeAllUserProfiles,
  subscribeAllUsersDiaryEntries,
} from '../services/firebase';
import type { UserProfile, WorshipDiaryEntry } from '../types/diary';
import { formatReadableDate } from '../utils/format';

interface UsersAdminPageProps {
  currentUser: User;
  onInspectEntry: (entry: WorshipDiaryEntry) => void;
  onToast: (message: string) => void;
}

export function UsersAdminPage({
  currentUser,
  onInspectEntry,
  onToast,
}: UsersAdminPageProps) {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [allEntries, setAllEntries] = useState<WorshipDiaryEntry[]>([]);
  const [selectedScope, setSelectedScope] = useState<'ALL' | 'MYSELF' | string>('ALL');
  const [boxFilter, setBoxFilter] = useState<'active' | 'archive'>('active');
  const [userSearch, setUserSearch] = useState('');
  const [entrySearch, setEntrySearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const unsubProfiles = subscribeAllUserProfiles(
      (list) => {
        setProfiles(list);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );
    const unsubEntries = subscribeAllUsersDiaryEntries(
      (items) => {
        setAllEntries(items);
        setLoading(false);
      },
      (err) => {
        setError(err.message);
        setLoading(false);
      }
    );

    return () => {
      unsubProfiles();
      unsubEntries();
    };
  }, []);

  const profileMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const p of profiles) {
      map.set(p.uid, p);
    }
    return map;
  }, [profiles]);

  const boxEntries = useMemo(
    () =>
      allEntries.filter((e) =>
        boxFilter === 'archive' ? Boolean(e.deletedAt) : !e.deletedAt
      ),
    [allEntries, boxFilter]
  );

  const activeTotalCount = useMemo(
    () => allEntries.filter((e) => !e.deletedAt).length,
    [allEntries]
  );
  const archiveTotalCount = useMemo(
    () => allEntries.filter((e) => Boolean(e.deletedAt)).length,
    [allEntries]
  );

  const filteredProfiles = useMemo(() => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return profiles;
    return profiles.filter(
      (p) =>
        p.email.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q)
    );
  }, [profiles, userSearch]);

  const visibleEntries = useMemo(() => {
    const q = entrySearch.trim().toLowerCase();
    return [...boxEntries]
      .filter((entry) => {
        if (selectedScope === 'MYSELF') {
          return entry.ownerUid === currentUser.uid;
        }
        if (selectedScope !== 'ALL') {
          return entry.ownerUid === selectedScope;
        }
        return true;
      })
      .filter((entry) => {
        if (!q) return true;
        return [
          entry.sermonTitle,
          entry.writer,
          entry.presider,
          entry.overseer,
          entry.classification,
          entry.date,
          entry.ownerEmail,
          entry.ownerName,
        ]
          .filter(Boolean)
          .join(' ')
          .toLowerCase()
          .includes(q);
      })
      .sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          (b.updatedAt || '').localeCompare(a.updatedAt || '')
      );
  }, [boxEntries, selectedScope, currentUser.uid, entrySearch]);

  const selectedLabel = useMemo(() => {
    if (selectedScope === 'ALL') return 'All Users';
    if (selectedScope === 'MYSELF') return 'Myself (Admin)';
    const prof = profileMap.get(selectedScope);
    return prof ? prof.displayName || prof.email : 'Selected User';
  }, [selectedScope, profileMap]);

  const handleRestore = async (entry: WorshipDiaryEntry) => {
    const ownerUid = entry.ownerUid || currentUser.uid;
    await restoreDiaryEntryInCloud(ownerUid, entry);
    onToast('Entry restored');
  };

  const handleDeleteForever = async (entry: WorshipDiaryEntry) => {
    if (
      !window.confirm(
        `Permanently delete "${entry.sermonTitle || 'this entry'}"?`
      )
    ) {
      return;
    }
    const ownerUid = entry.ownerUid || currentUser.uid;
    await deleteDiaryEntryFromCloud(ownerUid, entry.id);
    onToast('Entry deleted permanently');
  };

  return (
    <div className="admin-users-wrap">
      <section className="card-panel">
        <div className="card-panel-header">
          <div className="title-with-icon">
            <Users size={20} className="accent-icon" />
            <div>
              <h3>Users & Diary Records</h3>
              <p className="card-panel-sub">
                {profiles.length} logged-in {profiles.length === 1 ? 'user' : 'users'} •{' '}
                {activeTotalCount} active • {archiveTotalCount} archived • Live updates
              </p>
            </div>
          </div>

          <div className="posts-filter-pills">
            <button
              type="button"
              className={`scope-pill scope-pill--sm ${
                boxFilter === 'active' ? 'scope-pill--active' : ''
              }`}
              onClick={() => setBoxFilter('active')}
            >
              <FolderOpen size={13} /> Active ({activeTotalCount})
            </button>
            <button
              type="button"
              className={`scope-pill scope-pill--sm ${
                boxFilter === 'archive' ? 'scope-pill--active' : ''
              }`}
              onClick={() => setBoxFilter('archive')}
            >
              <Archive size={13} /> Archive Box ({archiveTotalCount})
            </button>
          </div>
        </div>

        {/* All / Myself Quick Buttons */}
        <div className="admin-scope-bar">
          <button
            type="button"
            className={`scope-pill ${selectedScope === 'ALL' ? 'scope-pill--active' : ''}`}
            onClick={() => setSelectedScope('ALL')}
          >
            <Users size={14} /> All ({boxEntries.length})
          </button>

          <button
            type="button"
            className={`scope-pill ${
              selectedScope === 'MYSELF' ? 'scope-pill--active' : ''
            }`}
            onClick={() => setSelectedScope('MYSELF')}
          >
            <UserIcon size={14} /> Myself (
            {boxEntries.filter((e) => e.ownerUid === currentUser.uid).length})
          </button>
        </div>

        {error && <div className="status-banner status-banner--error">{error}</div>}

        <div className="admin-split-grid">
          {/* Left: Logged-in Users List */}
          <div className="admin-users-col">
            <div className="search-box">
              <Search size={14} />
              <input
                type="text"
                placeholder="Search users by name or Gmail..."
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
              />
            </div>

            <div className="admin-user-list">
              {filteredProfiles.length === 0 ? (
                <div className="drawer-empty">No signed-in users found yet.</div>
              ) : (
                filteredProfiles.map((prof) => {
                  const count = boxEntries.filter((e) => e.ownerUid === prof.uid).length;
                  const active = selectedScope === prof.uid;
                  return (
                    <button
                      key={prof.uid}
                      type="button"
                      className={`admin-user-item ${
                        active ? 'admin-user-item--active' : ''
                      }`}
                      onClick={() => setSelectedScope(prof.uid)}
                    >
                      <div className="account-avatar account-avatar--sm">
                        {prof.photoURL ? (
                          <img src={prof.photoURL} alt={prof.displayName || prof.email} />
                        ) : (
                          <span>
                            {(prof.displayName || prof.email || 'U')[0].toUpperCase()}
                          </span>
                        )}
                      </div>
                      <div className="admin-user-meta">
                        <div className="admin-user-name">
                          {prof.displayName || prof.email.split('@')[0] || 'User'}
                        </div>
                        <div className="admin-user-email">{prof.email}</div>
                      </div>
                      <span className="count-pill">{count}</span>
                    </button>
                  );
                })
              )}
            </div>
          </div>

          {/* Right: Selected User / All / Myself Entries */}
          <div className="admin-entries-col">
            <div className="admin-entries-head">
              <div>
                <strong>
                  {selectedLabel} — {boxFilter === 'archive' ? 'Archive Box' : 'Active'}
                </strong>
                <span className="admin-entries-count">
                  {visibleEntries.length}{' '}
                  {visibleEntries.length === 1 ? 'entry' : 'entries'}
                </span>
              </div>
              <div className="search-box search-box--compact">
                <Search size={14} />
                <input
                  type="text"
                  placeholder="Filter entries..."
                  value={entrySearch}
                  onChange={(e) => setEntrySearch(e.target.value)}
                />
              </div>
            </div>

            <div className="admin-entry-list">
              {loading ? (
                <div className="drawer-empty">Loading records...</div>
              ) : visibleEntries.length === 0 ? (
                <div className="drawer-empty">
                  {boxFilter === 'archive'
                    ? 'No archived entries in this view.'
                    : 'No diary entries in this view.'}
                </div>
              ) : (
                visibleEntries.map((entry) => {
                  const ownerProfile = entry.ownerUid
                    ? profileMap.get(entry.ownerUid)
                    : undefined;
                  const ownerLabel =
                    ownerProfile?.displayName ||
                    ownerProfile?.email ||
                    entry.ownerName ||
                    entry.ownerEmail ||
                    'Member';
                  return (
                    <div
                      key={`${entry.ownerUid || 'u'}-${entry.id}`}
                      className="recent-row admin-entry-row"
                    >
                      <button
                        type="button"
                        className="admin-entry-open-btn"
                        onClick={() => onInspectEntry(entry)}
                      >
                        <div className="recent-row-badges">
                          <span className="entry-badge">
                            {entry.classification || 'Service'}
                          </span>
                          <span className="entry-date">
                            <Calendar size={12} /> {formatReadableDate(entry.date)}
                          </span>
                          <span className="owner-tag">
                            by {ownerLabel}
                          </span>
                          {entry.sermonFiles && entry.sermonFiles.length > 0 && (
                            <span className="entry-files-pill">
                              <Paperclip size={11} /> {entry.sermonFiles.length}{' '}
                              {entry.sermonFiles.length === 1 ? 'file' : 'files'}
                            </span>
                          )}
                          {entry.deletedAt && (
                            <span className="hidden-badge">Archived</span>
                          )}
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
                            .join(' • ') || 'Tap to view full entry'}
                        </div>
                      </button>

                      <div className="admin-entry-actions">
                        <button
                          type="button"
                          className="btn-secondary btn-xs"
                          onClick={() => onInspectEntry(entry)}
                        >
                          <Eye size={13} /> Open
                        </button>
                        {boxFilter === 'archive' && (
                          <>
                            <button
                              type="button"
                              className="btn-secondary btn-xs"
                              title="Restore entry"
                              onClick={() => void handleRestore(entry)}
                            >
                              <RotateCcw size={13} /> Restore
                            </button>
                            <button
                              type="button"
                              className="icon-btn icon-btn--danger"
                              title="Delete permanently"
                              onClick={() => void handleDeleteForever(entry)}
                            >
                              <Trash2 size={14} />
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
