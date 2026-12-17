import { useEffect, useMemo, useState } from 'react';
import { RotateCcw, Search, Trash2, Users } from 'lucide-react';
import {
  ADMIN_EMAIL,
  ADMIN_UID,
  removeUserByAdmin,
  restoreBlockedUserByAdmin,
  subscribeAllUserProfiles,
  subscribeBlockedUsers,
} from '../services/firebase';
import type { BlockedUserRecord, UserProfile } from '../types/diary';

interface AdminManageUsersCardProps {
  onToast: (message: string) => void;
}

export function AdminManageUsersCard({ onToast }: AdminManageUsersCardProps) {
  const [profiles, setProfiles] = useState<UserProfile[]>([]);
  const [blockedUsers, setBlockedUsers] = useState<BlockedUserRecord[]>([]);
  const [query, setQuery] = useState('');
  const [busyUid, setBusyUid] = useState<string | null>(null);

  useEffect(() => {
    const unsubProfiles = subscribeAllUserProfiles(setProfiles);
    const unsubBlocked = subscribeBlockedUsers(setBlockedUsers);
    return () => {
      unsubProfiles();
      unsubBlocked();
    };
  }, []);

  const blockedUidSet = useMemo(
    () => new Set(blockedUsers.map((b) => b.uid)),
    [blockedUsers]
  );

  const activeProfiles = useMemo(
    () => profiles.filter((p) => !blockedUidSet.has(p.uid)),
    [profiles, blockedUidSet]
  );

  const filteredProfiles = useMemo(() => {
    const q = query.trim().toLowerCase();
    return activeProfiles.filter((p) => {
      if (!q) return true;
      return (
        p.email.toLowerCase().includes(q) ||
        p.displayName.toLowerCase().includes(q)
      );
    });
  }, [activeProfiles, query]);

  const handleRemove = async (profile: UserProfile) => {
    const label = profile.email || profile.displayName || profile.uid;
    if (
      !window.confirm(
        `Remove "${label}" in Settings? Their app access will be blocked, while their diary entries, Users list record, and Drive folders will remain.`
      )
    ) {
      return;
    }
    setBusyUid(profile.uid);
    try {
      await removeUserByAdmin(profile);
      onToast(`Removed ${label}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to remove user.');
    } finally {
      setBusyUid(null);
    }
  };

  const handleRestore = async (record: BlockedUserRecord) => {
    setBusyUid(record.uid);
    try {
      await restoreBlockedUserByAdmin(record.uid);
      onToast(`Restored access for ${record.email}`);
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to restore access.');
    } finally {
      setBusyUid(null);
    }
  };

  return (
    <section className="card-panel">
      <div className="card-panel-header">
        <div className="title-with-icon">
          <Users size={18} className="accent-icon" />
          <div>
            <h3>Manage Users</h3>
            <p className="card-panel-sub">
              {activeProfiles.length} active {activeProfiles.length === 1 ? 'user' : 'users'}
              {blockedUsers.length > 0 ? ` • ${blockedUsers.length} removed` : ''}
            </p>
          </div>
        </div>
      </div>

      <div className="search-box">
        <Search size={14} />
        <input
          type="text"
          placeholder="Search users by name or Gmail..."
          value={query}
          onChange={(e) => setQuery(e.target.value)}
        />
      </div>

      <div className="manage-users-list">
        {filteredProfiles.length === 0 ? (
          <div className="drawer-empty">No users match your search.</div>
        ) : (
          filteredProfiles.map((prof) => {
            const isSelfAdmin =
              prof.uid === ADMIN_UID ||
              prof.email.toLowerCase() === ADMIN_EMAIL;
            return (
              <div key={prof.uid} className="manage-user-row">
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
                    {isSelfAdmin && <span className="owner-tag ml-tag">Admin</span>}
                  </div>
                  <div className="admin-user-email">{prof.email}</div>
                </div>
                {!isSelfAdmin && (
                  <button
                    type="button"
                    className="btn-secondary btn-xs btn-danger-outline"
                    disabled={busyUid === prof.uid}
                    onClick={() => void handleRemove(prof)}
                  >
                    <Trash2 size={13} />
                    {busyUid === prof.uid ? 'Removing...' : 'Remove'}
                  </button>
                )}
              </div>
            );
          })
        )}
      </div>

      {blockedUsers.length > 0 && (
        <details className="setup-guide">
          <summary>Removed Users ({blockedUsers.length})</summary>
          <div className="manage-users-list manage-users-list--mt">
            {blockedUsers.map((b) => (
              <div key={b.uid} className="manage-user-row">
                <div className="admin-user-meta">
                  <div className="admin-user-name">
                    {b.displayName || b.email}
                  </div>
                  <div className="admin-user-email">{b.email}</div>
                </div>
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  disabled={busyUid === b.uid}
                  onClick={() => void handleRestore(b)}
                >
                  <RotateCcw size={13} /> Restore Access
                </button>
              </div>
            ))}
          </div>
        </details>
      )}
    </section>
  );
}
