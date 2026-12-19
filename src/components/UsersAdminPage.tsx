import { useEffect, useMemo, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  Calendar,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  FolderOpen,
  Inbox,
  Paperclip,
  Pencil,
  Printer,
  RotateCcw,
  Save,
  Search,
  Share2,
  Trash2,
  User as UserIcon,
  Users,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import { saveDiaryDocToAdminDrive } from '../services/driveBridge';
import {
  ADMIN_EMAIL,
  archiveDiaryEntryInCloud,
  deleteDiaryEntryFromCloud,
  restoreDiaryEntryInCloud,
  saveDiaryEntryToCloud,
  subscribeAllUserProfiles,
  subscribeAllUsersDiaryEntries,
  syncSharedCopiesForEntry,
} from '../services/firebase';
import type {
  DriveUploadedFile,
  UserProfile,
  WorshipDiaryEntry,
} from '../types/diary';
import { formatReadableDate } from '../utils/format';
import { DiaryEntryForm } from './DiaryEntryForm';
import { DiaryPrintSheet } from './DiaryPrintSheet';

interface UsersAdminPageProps {
  currentUser: User;
  classifications: string[];
  onSaveClassifications: (
    nextList: string[],
    selected: string,
    mode: 'add' | 'edit' | 'remove'
  ) => void;
  onShareEntry: (entry: WorshipDiaryEntry) => void;
  onToast: (message: string) => void;
}

export function UsersAdminPage({
  currentUser,
  classifications,
  onSaveClassifications,
  onShareEntry,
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

  // Inline entry viewer state (stays inside Users tab — never jumps to Diary)
  const [openedRef, setOpenedRef] = useState<{
    ownerUid: string;
    entryId: string;
  } | null>(null);
  const [draftEdit, setDraftEdit] = useState<WorshipDiaryEntry | null>(null);
  const [hasDraftChanges, setHasDraftChanges] = useState(false);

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

  const getOwnerLabel = (entry: WorshipDiaryEntry): string => {
    const ownerProfile = entry.ownerUid ? profileMap.get(entry.ownerUid) : undefined;
    return (
      ownerProfile?.displayName ||
      ownerProfile?.email ||
      entry.ownerName ||
      entry.ownerEmail ||
      'Member'
    );
  };

  // Derive live original entry directly from real-time allEntries snapshot
  const liveOpenedEntry = useMemo(() => {
    if (!openedRef) return null;
    return (
      allEntries.find(
        (e) =>
          (e.ownerUid || currentUser.uid) === openedRef.ownerUid &&
          e.id === openedRef.entryId
      ) || null
    );
  }, [allEntries, openedRef, currentUser.uid]);

  const activeEntry = draftEdit ?? liveOpenedEntry;
  const isEditing = Boolean(draftEdit);

  const openedIndex = useMemo(() => {
    if (!openedRef) return -1;
    return visibleEntries.findIndex(
      (e) =>
        (e.ownerUid || currentUser.uid) === openedRef.ownerUid &&
        e.id === openedRef.entryId
    );
  }, [visibleEntries, openedRef, currentUser.uid]);

  const canDiscardUnsaved = () => {
    if (!hasDraftChanges) return true;
    return window.confirm('You have unsaved changes. Leave this entry anyway?');
  };

  const openEntry = (entry: WorshipDiaryEntry) => {
    if (!canDiscardUnsaved()) return;
    setOpenedRef({
      ownerUid: entry.ownerUid || currentUser.uid,
      entryId: entry.id,
    });
    setDraftEdit(null);
    setHasDraftChanges(false);
  };

  const closeViewer = () => {
    if (!canDiscardUnsaved()) return;
    setOpenedRef(null);
    setDraftEdit(null);
    setHasDraftChanges(false);
  };

  const stepEntry = (delta: -1 | 1) => {
    const target = visibleEntries[openedIndex + delta];
    if (!target) return;
    openEntry(target);
  };

  const handleArchive = async (entry: WorshipDiaryEntry, closeAfter = false) => {
    if (
      !window.confirm(
        `Delete "${entry.sermonTitle || 'this entry'}" (move to Archive Box)?`
      )
    ) {
      return;
    }
    const ownerUid = entry.ownerUid || currentUser.uid;
    const deletedAt = new Date().toISOString();
    const archivedItem: WorshipDiaryEntry = {
      ...entry,
      deletedAt,
      updatedAt: deletedAt,
    };
    await archiveDiaryEntryInCloud(ownerUid, archivedItem);
    void syncSharedCopiesForEntry(ownerUid, archivedItem).catch(() => undefined);
    if (
      closeAfter ||
      (openedRef &&
        openedRef.ownerUid === ownerUid &&
        openedRef.entryId === entry.id)
    ) {
      setOpenedRef(null);
      setDraftEdit(null);
      setHasDraftChanges(false);
    }
    onToast('Moved to Archive Box');
  };

  const handleRestore = async (entry: WorshipDiaryEntry) => {
    const ownerUid = entry.ownerUid || currentUser.uid;
    const restored: WorshipDiaryEntry = {
      ...entry,
      deletedAt: '',
      updatedAt: new Date().toISOString(),
    };
    await restoreDiaryEntryInCloud(ownerUid, entry);
    void syncSharedCopiesForEntry(ownerUid, restored).catch(() => undefined);
    onToast('Entry restored');
  };

  const handleDeleteForever = async (entry: WorshipDiaryEntry, closeAfter = false) => {
    if (
      !window.confirm(
        `Permanently delete "${entry.sermonTitle || 'this entry'}"? This cannot be undone.`
      )
    ) {
      return;
    }
    const ownerUid = entry.ownerUid || currentUser.uid;
    await deleteDiaryEntryFromCloud(ownerUid, entry.id);
    if (
      closeAfter ||
      (openedRef &&
        openedRef.ownerUid === ownerUid &&
        openedRef.entryId === entry.id)
    ) {
      setOpenedRef(null);
      setDraftEdit(null);
      setHasDraftChanges(false);
    }
    onToast('Entry deleted permanently');
  };

  const handleUpdateField = <K extends keyof WorshipDiaryEntry>(
    key: K,
    value: WorshipDiaryEntry[K]
  ) => {
    setDraftEdit((prev) => (prev ? { ...prev, [key]: value } : prev));
    setHasDraftChanges(true);
  };

  const handleUpdatePrepSong = (index: 0 | 1 | 2 | 3, value: string) => {
    const cleaned = value.replace(/[^\dA-Za-z-]/g, '');
    setDraftEdit((prev) => {
      if (!prev) return prev;
      const next = [...prev.preparationSongs] as [string, string, string, string];
      next[index] = cleaned;
      return { ...prev, preparationSongs: next };
    });
    setHasDraftChanges(true);
  };

  const handleFileUploaded = (uploaded: DriveUploadedFile) => {
    setDraftEdit((prev) =>
      prev ? { ...prev, sermonFiles: [...prev.sermonFiles, uploaded] } : prev
    );
    setHasDraftChanges(true);
  };

  const handleRemoveFile = (fileId: string) => {
    setDraftEdit((prev) =>
      prev
        ? { ...prev, sermonFiles: prev.sermonFiles.filter((f) => f.id !== fileId) }
        : prev
    );
    setHasDraftChanges(true);
  };

  const handleSaveDraft = async () => {
    if (!draftEdit) return;
    const ownerUid = draftEdit.ownerUid || currentUser.uid;
    const ownerEmail = (draftEdit.ownerEmail || '').toLowerCase();
    const ownerName = draftEdit.ownerName || '';
    const now = new Date().toISOString();
    const recordToSave: WorshipDiaryEntry = {
      ...draftEdit,
      updatedAt: now,
      ownerUid,
      ownerEmail,
      ownerName,
    };

    try {
      await saveDiaryEntryToCloud(ownerUid, recordToSave, ownerEmail, ownerName);
      void syncSharedCopiesForEntry(ownerUid, recordToSave).catch(() => undefined);

      const docIsAdmin = ownerEmail === ADMIN_EMAIL;
      void saveDiaryDocToAdminDrive(recordToSave, ownerEmail, docIsAdmin)
        .then((docId) => {
          if (!docId || docId === recordToSave.driveDocId) return;
          const withDocId = { ...recordToSave, driveDocId: docId };
          return saveDiaryEntryToCloud(
            ownerUid,
            withDocId,
            ownerEmail,
            ownerName
          ).then(() => syncSharedCopiesForEntry(ownerUid, withDocId));
        })
        .catch(() => undefined);

      setDraftEdit(null);
      setHasDraftChanges(false);
      onToast('Worship Diary saved');
    } catch (err) {
      onToast(err instanceof Error ? err.message : 'Failed to save entry.');
    }
  };

  // Inline original entry viewer inside Users tab
  if (openedRef && activeEntry) {
    const ownerLabel = getOwnerLabel(activeEntry);
    const hasPrev = openedIndex > 0;
    const hasNext = openedIndex >= 0 && openedIndex < visibleEntries.length - 1;

    return (
      <div className="admin-users-wrap">
        <div className="admin-viewer-toolbar no-print">
          <div className="admin-viewer-left">
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={closeViewer}
            >
              <ArrowLeft size={14} /> Back
            </button>

            <span className="shared-banner-label admin-viewer-owner">
              <span className="live-sync-dot" aria-hidden="true" />
              <Inbox size={14} /> by {ownerLabel}
            </span>

            {activeEntry.deletedAt && (
              <span className="hidden-badge">Archived</span>
            )}
          </div>

          <div className="admin-viewer-right">
            {openedIndex >= 0 && visibleEntries.length > 1 && (
              <div className="admin-viewer-nav">
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  disabled={!hasPrev}
                  onClick={() => stepEntry(-1)}
                  title="Previous entry"
                >
                  <ChevronLeft size={14} />
                </button>
                <span className="admin-viewer-pos">
                  {openedIndex + 1} / {visibleEntries.length}
                </span>
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  disabled={!hasNext}
                  onClick={() => stepEntry(1)}
                  title="Next entry"
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            )}

            <button
              type="button"
              className="btn-primary btn-xs"
              onClick={() => void handleSaveDraft()}
              disabled={!isEditing && !hasDraftChanges}
            >
              {isEditing || hasDraftChanges ? (
                <>
                  <Save size={14} /> Save
                </>
              ) : (
                <>
                  <Check size={14} /> Saved
                </>
              )}
            </button>

            <button
              type="button"
              className={`btn-edit btn-xs ${isEditing ? 'btn-edit--active' : ''}`}
              disabled={isEditing}
              onClick={() => {
                setDraftEdit(activeEntry);
                setHasDraftChanges(false);
                onToast('Edit mode enabled');
              }}
            >
              <Pencil size={14} /> {isEditing ? 'Editing' : 'Edit'}
            </button>

            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={() => onShareEntry(activeEntry)}
              title="Share this original entry"
            >
              <Share2 size={14} /> <span className="hide-sm">Share</span>
            </button>

            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={() => window.print()}
              title="Print or Save PDF (0.3 borders)"
            >
              <Printer size={14} /> <span className="hide-sm">PDF</span>
            </button>

            {activeEntry.deletedAt ? (
              <>
                <button
                  type="button"
                  className="btn-secondary btn-xs"
                  onClick={() => void handleRestore(activeEntry)}
                >
                  <RotateCcw size={13} /> Restore
                </button>
                <button
                  type="button"
                  className="btn-secondary btn-xs btn-danger-outline"
                  onClick={() => void handleDeleteForever(activeEntry, true)}
                >
                  <Trash2 size={13} /> Delete Forever
                </button>
              </>
            ) : (
              <button
                type="button"
                className="btn-secondary btn-xs btn-danger-outline"
                onClick={() => void handleArchive(activeEntry, true)}
                title="Delete entry (move to Archive Box)"
              >
                <Trash2 size={13} /> Delete
              </button>
            )}
          </div>
        </div>

        <DiaryEntryForm
          form={activeEntry}
          isEditing={isEditing}
          isAdmin
          classifications={classifications}
          userEmail={currentUser.email}
          onUpdateField={handleUpdateField}
          onUpdatePreparationSong={handleUpdatePrepSong}
          onFileUploaded={handleFileUploaded}
          onRemoveFile={handleRemoveFile}
          onSaveClassifications={(nextList, selected, mode) => {
            onSaveClassifications(nextList, selected, mode);
            handleUpdateField('classification', selected);
          }}
          onSubmit={() => void handleSaveDraft()}
        />
        <DiaryPrintSheet entry={activeEntry} />
      </div>
    );
  }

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
                  const ownerLabel = getOwnerLabel(entry);
                  return (
                    <div
                      key={`${entry.ownerUid || 'u'}-${entry.id}`}
                      className="recent-row admin-entry-row"
                    >
                      <button
                        type="button"
                        className="admin-entry-open-btn"
                        onClick={() => openEntry(entry)}
                      >
                        <div className="recent-row-badges">
                          <span className="entry-badge">
                            {entry.classification || 'Service'}
                          </span>
                          <span className="entry-date">
                            <Calendar size={12} /> {formatReadableDate(entry.date)}
                          </span>
                          <span className="owner-tag">by {ownerLabel}</span>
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
                          onClick={() => openEntry(entry)}
                        >
                          <Eye size={13} /> Open
                        </button>
                        {boxFilter === 'archive' ? (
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
                        ) : (
                          <button
                            type="button"
                            className="icon-btn icon-btn--danger"
                            title="Delete entry (move to Archive Box)"
                            onClick={() => void handleArchive(entry)}
                          >
                            <Trash2 size={14} />
                          </button>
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
