import { useEffect, useMemo, useState } from 'react';
import {
  Calendar,
  Eye,
  RefreshCw,
  Search,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  fetchAllUserProfiles,
  fetchAllUsersDiaryEntries,
} from '../services/firebase';
import type { UserProfile, WorshipDiaryEntry } from '../types/diary';
import { formatReadableDate } from '../utils/format';

interface UsersAdminPageProps {
  currentUser: User;
  onInspectEntry: (entry: WorshipDiaryEntry) => void;
}

export function UsersAdminPage({
  currentUser,
  onInspectEntry,
}: UsersAdminPageProps) {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [allEntries, setAllEntries] = useState<WorshipDiaryEntry[]>([]);
  const [selectedScope, setSelectedScope] = useState<'ALL' | 'MYSELF' | string>('ALL');
  const [userSearch, setUserSearch] = useState('');
  const [entrySearch, setEntrySearch] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [userList, diaryList] = await Promise.all([
        fetchAllUserProfiles(),
        fetchAllUsersDiaryEntries(),
      ]);
      setProfiles(userList);
      setAllEntries(diaryList);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : 'Unable to load users and entries.'
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    Promise.all([fetchAllUserProfiles(), fetchAllUsersDiaryEntries()])
      .then(([userList, diaryList]) => {
        if (!active) return;
        setProfiles(userList);
        setAllEntries(diaryList);
      })
      .catch((err) => {
        if (!active) return;
        setError(
          err instanceof Error ? err.message : 'Unable to load users and entries.'
        );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const profileMap = useMemo(() => {
    const map = new Map<string, UserProfile>();
    for (const p of profiles) {
      map.set(p.uid, p);
    }
    return map;
  }, [profiles]);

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
    return [...allEntries]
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
  }, [allEntries, selectedScope, currentUser.uid, entrySearch]);

  const selectedLabel = useMemo(() => {
    if (selectedScope === 'ALL') return 'All Users';
    if (selectedScope === 'MYSELF') return 'Myself (Admin)';
    const prof = profileMap.get(selectedScope);
    return prof ? prof.displayName || prof.email : 'Selected User';
  }, [selectedScope, profileMap]);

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
                {allEntries.length} total entries
              </p>
            </div>
          </div>

          <button
            type="button"
            className="btn-secondary btn-xs"
            onClick={() => void loadAdminData()}
            disabled={loading}
          >
            <RefreshCw size={13} /> {loading ? 'Refreshing...' : 'Refresh'}
          </button>
        </div>

        {/* All / Myself Quick Buttons */}
        <div className="admin-scope-bar">
          <button
            type="button"
            className={`scope-pill ${selectedScope === 'ALL' ? 'scope-pill--active' : ''}`}
            onClick={() => setSelectedScope('ALL')}
          >
            <Users size={14} /> All ({allEntries.length})
          </button>

          <button
            type="button"
            className={`scope-pill ${
              selectedScope === 'MYSELF' ? 'scope-pill--active' : ''
            }`}
            onClick={() => setSelectedScope('MYSELF')}
          >
            <UserIcon size={14} /> Myself (
            {allEntries.filter((e) => e.ownerUid === currentUser.uid).length})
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
                  const count = allEntries.filter((e) => e.ownerUid === prof.uid).length;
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
                <strong>{selectedLabel}</strong>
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
                <div className="drawer-empty">No diary entries in this view.</div>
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
                    <button
                      key={`${entry.ownerUid || 'u'}-${entry.id}`}
                      type="button"
                      className="recent-row"
                      onClick={() => onInspectEntry(entry)}
                    >
                      <div className="recent-row-main">
                        <div className="recent-row-badges">
                          <span className="entry-badge">
                            {entry.classification || 'Service'}
                          </span>
                          <span className="entry-date">
                            <Calendar size={12} /> {formatReadableDate(entry.date)}
                          </span>
                          <span className="owner-tag">{ownerLabel}</span>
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
                      </div>
                      <span className="btn-secondary btn-xs">
                        <Eye size={13} /> Open
                      </span>
                    </button>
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
