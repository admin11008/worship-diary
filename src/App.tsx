import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  BookOpen,
  Check,
  Download,
  FilePlus2,
  FolderOpen,
  Home as HomeIcon,
  Inbox,
  LogIn,
  Pencil,
  Plus,
  Printer,
  Save,
  Settings as SettingsIcon,
  Share2,
  Trash2,
  Users,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AuthLandingPage } from './components/AuthLandingPage';
import { AuthModal } from './components/AuthModal';
import { DiaryEntryForm } from './components/DiaryEntryForm';
import { DiaryPrintSheet } from './components/DiaryPrintSheet';
import { EntriesDrawer } from './components/EntriesDrawer';
import { HomePage } from './components/HomePage';
import { InstallAppModal } from './components/InstallAppModal';
import { NewPostsPopupModal } from './components/NewPostsPopupModal';
import { PostEditorModal } from './components/PostEditorModal';
import { PrayerHandsIcon } from './components/PrayerHandsIcon';
import { SettingsPage } from './components/SettingsPage';
import { ShareModal } from './components/ShareModal';
import { SharedEntriesDrawer } from './components/SharedEntriesDrawer';
import { UsersAdminPage } from './components/UsersAdminPage';
import { usePwaInstall } from './hooks/usePwaInstall';
import {
  ensureUserDriveFolders,
  saveDiaryDocToAdminDrive,
  savePostDocToAdminDrive,
  trashAdminDriveDoc,
} from './services/driveBridge';
import {
  ADMIN_EMAIL,
  addSharedLinkToMyShared,
  archiveDiaryEntryInCloud,
  auth,
  deleteDiaryEntryFromCloud,
  deletePostFromCloud,
  deleteSharedEntry,
  isAdminUser,
  isArchivedEntryExpired,
  isEntryOlderThan7Days,
  isFirebaseConfigured,
  isUserBlocked,
  logoutUser,
  restoreDiaryEntryInCloud,
  saveClassificationsToCloud,
  saveDiaryEntryToCloud,
  savePostToCloud,
  subscribeBlockedStatus,
  subscribeClassifications,
  subscribePosts,
  subscribeSharedLink,
  subscribeSharedWithMeEntries,
  subscribeSingleDiaryEntry,
  subscribeUserDiaryEntries,
  syncSharedCopiesForEntry,
  upsertUserProfile,
} from './services/firebase';
import {
  loadClassifications,
  loadEntries,
  saveClassifications,
  saveEntries,
} from './services/storage';
import {
  DEFAULT_CLASSIFICATIONS,
  createEmptyEntry,
  type SharedEntryRecord,
  type SharedLinkRecord,
  type WorshipDiaryEntry,
  type WorshipPost,
} from './types/diary';
import { formatReadableDate } from './utils/format';
import './App.css';

type AppTab = 'home' | 'diary' | 'users' | 'settings';

type ActiveViewContext =
  | { kind: 'link'; linkId: string; record: SharedLinkRecord }
  | { kind: 'shared'; shareId: string; ownerName: string; ownerEmail: string }
  | { kind: 'admin-original'; ownerUid: string; ownerName: string; ownerEmail: string }
  | null;

const SEEN_POSTS_KEY = 'worship_seen_posts_v1';

function getLocalNowKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(
    2,
    '0'
  )}-${String(now.getDate()).padStart(2, '0')}T${String(now.getHours()).padStart(
    2,
    '0'
  )}:${String(now.getMinutes()).padStart(2, '0')}`;
}

function loadSeenPosts(): Record<string, string> {
  try {
    const raw = localStorage.getItem(SEEN_POSTS_KEY);
    return raw ? (JSON.parse(raw) as Record<string, string>) : {};
  } catch {
    return {};
  }
}

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('home');
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState<boolean>(() => !auth);
  const [isShareLinkView, setIsShareLinkView] = useState<boolean>(() =>
    Boolean(new URLSearchParams(window.location.search).get('share'))
  );
  const [, setProfileTick] = useState(0);

  const [entries, setEntries] = useState<WorshipDiaryEntry[]>(() => loadEntries());
  const [posts, setPosts] = useState<WorshipPost[]>([]);
  const [seenPostsMap, setSeenPostsMap] = useState<Record<string, string>>(() =>
    loadSeenPosts()
  );
  const [nowKey, setNowKey] = useState<string>(() => getLocalNowKey());
  const [selectedPostId, setSelectedPostId] = useState<string | null>(null);
  const [postEditorOpen, setPostEditorOpen] = useState(false);
  const [editingPost, setEditingPost] = useState<WorshipPost | null>(null);
  const [sharedEntries, setSharedEntries] = useState<SharedEntryRecord[]>([]);
  const [classifications, setClassifications] = useState<string[]>(() =>
    loadClassifications()
  );

  const [form, setForm] = useState<WorshipDiaryEntry>(() => createEmptyEntry());
  const [isEditing, setIsEditing] = useState<boolean>(true);
  const [activeViewContext, setActiveViewContext] = useState<ActiveViewContext>(null);
  const [addingShareLink, setAddingShareLink] = useState(false);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);
  const pendingAddLinkRef = useRef<SharedLinkRecord | null>(null);
  const activeViewContextRef = useRef<ActiveViewContext>(null);
  useEffect(() => {
    activeViewContextRef.current = activeViewContext;
  }, [activeViewContext]);

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [drawerInitialView, setDrawerInitialView] = useState<'active' | 'archive'>(
    'active'
  );
  const [sharedDrawerOpen, setSharedDrawerOpen] = useState(false);
  const [shareTargetEntry, setShareTargetEntry] = useState<WorshipDiaryEntry | null>(
    null
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);

  const pwa = usePwaInstall();
  const isAdmin = isAdminUser(user);
  const ensuredDriveEmailRef = useRef<string | null>(null);

  useEffect(() => {
    saveEntries(entries);
  }, [entries]);

  useEffect(() => {
    saveClassifications(classifications);
  }, [classifications]);

  // Handle ?share=<linkId> shared Worship Diary URL with live updates
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const shareId = params.get('share');
    if (!shareId) return;

    let firstLoad = true;
    const unsub = subscribeSharedLink(shareId, (record) => {
      if (!record) {
        if (firstLoad) {
          setIsShareLinkView(false);
        }
        firstLoad = false;
        return;
      }
      firstLoad = false;
      setForm(record.entry);
      setIsEditing(false);
      setHasUnsavedChanges(false);
      setActiveViewContext({ kind: 'link', linkId: shareId, record });
      setActiveTab('diary');
    });
    return unsub;
  }, []);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser((prevUser) => {
        if (!prevUser && firebaseUser && !isShareLinkView) {
          setActiveTab('home');
        }
        return firebaseUser;
      });
      setAuthReady(true);
      if (!firebaseUser) {
        ensuredDriveEmailRef.current = null;
        setSharedEntries([]);
        setPosts([]);
        return;
      }
    });
    return unsub;
  }, [isShareLinkView]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3000);
  }, []);

  // Real-time live subscriptions (no manual refresh needed) + automatic per-user Drive folders
  useEffect(() => {
    if (!user) return;
    let active = true;
    const userIsAdmin = isAdminUser(user);
    const normalizedEmail = (user.email || '').trim().toLowerCase();

    void (async () => {
      if (!userIsAdmin) {
        const blocked = await isUserBlocked(user.uid).catch(() => false);
        if (!active) return;
        if (blocked) {
          void logoutUser();
          showToast('Your account access was removed by the administrator.');
          return;
        }
      }

      void upsertUserProfile(user).catch(() => undefined);

      if (normalizedEmail && ensuredDriveEmailRef.current !== normalizedEmail) {
        ensuredDriveEmailRef.current = normalizedEmail;
        void ensureUserDriveFolders(normalizedEmail, userIsAdmin).catch(
          () => undefined
        );
      }
    })();

    const unsubEntries = subscribeUserDiaryEntries(user.uid, (cloudEntries) => {
      setEntries((localEntries) => {
        if (cloudEntries.length === 0 && localEntries.length === 0) return [];
        const merged = new Map<string, WorshipDiaryEntry>();
        for (const item of cloudEntries) {
          merged.set(item.id, item);
        }
        // Keep unsynced local-only drafts created offline/before login
        for (const localItem of localEntries) {
          if (!merged.has(localItem.id) && !localItem.ownerUid) {
            merged.set(localItem.id, localItem);
          }
        }
        return Array.from(merged.values());
      });
    });

    const unsubShared = user.email
      ? subscribeSharedWithMeEntries(user.email, (items) => {
          setSharedEntries(items);
          const ctx = activeViewContextRef.current;
          if (ctx?.kind === 'shared') {
            const latest = items.find((s) => s.id === ctx.shareId);
            if (latest) {
              setForm((prev) =>
                prev.id === latest.entry.id &&
                prev.updatedAt === latest.entry.updatedAt
                  ? prev
                  : latest.entry
              );
            }
          }
        })
      : () => undefined;

    const unsubPosts = subscribePosts(isAdminUser(user), setPosts);

    const unsubClassifications = subscribeClassifications((cloudList) => {
      if (cloudList && cloudList.length > 0) {
        if (userIsAdmin && !localStorage.getItem('worship_cls_v3_synced')) {
          localStorage.setItem('worship_cls_v3_synced', '1');
          const missing = DEFAULT_CLASSIFICATIONS.filter(
            (item) => !cloudList.includes(item)
          );
          if (missing.length > 0) {
            const merged = [...cloudList, ...missing];
            setClassifications(merged);
            void saveClassificationsToCloud(merged).catch(() => undefined);
            return;
          }
        }
        setClassifications(cloudList);
      } else if (userIsAdmin) {
        localStorage.setItem('worship_cls_v3_synced', '1');
        void saveClassificationsToCloud(DEFAULT_CLASSIFICATIONS).catch(
          () => undefined
        );
      }
    });

    const unsubBlocked = !isAdminUser(user)
      ? subscribeBlockedStatus(user.uid, () => {
          void logoutUser();
          showToast('Your account access was removed by the administrator.');
        })
      : () => undefined;

    return () => {
      active = false;
      unsubEntries();
      unsubShared();
      unsubPosts();
      unsubClassifications();
      unsubBlocked();
    };
  }, [user, showToast]);

  // Auto-purge archived entries older than 30 days for non-admin users (Admin has no limit)
  useEffect(() => {
    if (!user || isAdmin) return;
    const expired = entries.filter((e) => isArchivedEntryExpired(e));
    if (expired.length === 0) return;

    const expiredIds = new Set(expired.map((e) => e.id));
    void Promise.all(
      expired.map((item) =>
        deleteDiaryEntryFromCloud(user.uid, item.id).catch(() => undefined)
      )
    ).then(() => {
      setEntries((prev) => prev.filter((item) => !expiredIds.has(item.id)));
    });
  }, [entries, user, isAdmin]);

  const activeEntries = useMemo(
    () => entries.filter((e) => !e.deletedAt),
    [entries]
  );

  const archivedEntries = useMemo(
    () =>
      entries.filter(
        (e) => Boolean(e.deletedAt) && (isAdmin || !isArchivedEntryExpired(e))
      ),
    [entries, isAdmin]
  );

  // Keep Admin's open original user entry live-synced (including uploaded files)
  useEffect(() => {
    if (!isAdmin || activeViewContext?.kind !== 'admin-original') return;
    if (isEditing || hasUnsavedChanges) return;
    const { ownerUid } = activeViewContext;
    const entryId = form.id;
    return subscribeSingleDiaryEntry(ownerUid, entryId, (liveEntry) => {
      if (!liveEntry) return;
      setForm((prev) => {
        if (prev.id !== liveEntry.id) return prev;
        if (prev.updatedAt === liveEntry.updatedAt) return prev;
        return liveEntry;
      });
    });
  }, [isAdmin, activeViewContext, form.id, isEditing, hasUnsavedChanges]);

  // Complete pending "Add to Shared" automatically right after sign-in
  useEffect(() => {
    if (!user || !pendingAddLinkRef.current) return;
    const pending = pendingAddLinkRef.current;
    pendingAddLinkRef.current = null;
    if (pending.ownerUid === user.uid) return;
    setAddingShareLink(true);
    void addSharedLinkToMyShared(user, pending)
      .then(() => {
        showToast('Added to Shared With Me');
      })
      .catch(() => showToast('Failed to add to Shared With Me'))
      .finally(() => setAddingShareLink(false));
  }, [user, showToast]);

  const isExistingEntry = useMemo(
    () =>
      activeEntries.some((e) => e.id === form.id) ||
      activeViewContext?.kind === 'admin-original',
    [activeEntries, form.id, activeViewContext]
  );

  const isViewingReadOnlyShared =
    (activeViewContext?.kind === 'link' &&
      (!user || (user.uid !== activeViewContext.record.ownerUid && !isAdmin))) ||
    (activeViewContext?.kind === 'shared' && !isAdmin);

  // Silent 7-day edit/delete limit for regular users (Admin has no limit)
  const canModifyCurrentEntry =
    !isViewingReadOnlyShared &&
    (isAdmin || !isExistingEntry || !isEntryOlderThan7Days(form));

  const updateField = <K extends keyof WorshipDiaryEntry>(
    key: K,
    value: WorshipDiaryEntry[K]
  ) => {
    setForm((prev) => ({
      ...prev,
      [key]: value,
    }));
    setHasUnsavedChanges(true);
  };

  const updatePreparationSong = (index: 0 | 1 | 2 | 3, value: string) => {
    const cleaned = value.replace(/[^\dA-Za-z-]/g, '');
    setForm((prev) => {
      const next: [string, string, string, string] = [...prev.preparationSongs] as [
        string,
        string,
        string,
        string,
      ];
      next[index] = cleaned;
      return { ...prev, preparationSongs: next };
    });
    setHasUnsavedChanges(true);
  };

  const handleSave = () => {
    const now = new Date().toISOString();
    const isAdminEditingOther =
      isAdmin && Boolean(form.ownerUid) && form.ownerUid !== user?.uid;
    const targetOwnerUid = isAdminEditingOther
      ? form.ownerUid!
      : user?.uid || form.ownerUid || '';
    const targetOwnerEmail = (
      isAdminEditingOther
        ? form.ownerEmail || ''
        : user?.email || form.ownerEmail || ''
    ).toLowerCase();
    const targetOwnerName = isAdminEditingOther
      ? form.ownerName || ''
      : user?.displayName || form.ownerName || '';

    const recordToSave: WorshipDiaryEntry = {
      ...form,
      updatedAt: now,
      ownerUid: targetOwnerUid,
      ownerEmail: targetOwnerEmail,
      ownerName: targetOwnerName,
    };

    if (!isAdminEditingOther) {
      setEntries((prev) => {
        const exists = prev.some((item) => item.id === recordToSave.id);
        if (exists) {
          return prev.map((item) =>
            item.id === recordToSave.id ? recordToSave : item
          );
        }
        return [{ ...recordToSave, createdAt: now }, ...prev];
      });
    }

    if (user && targetOwnerUid) {
      void saveDiaryEntryToCloud(
        targetOwnerUid,
        recordToSave,
        targetOwnerEmail,
        targetOwnerName
      )
        .then(() => syncSharedCopiesForEntry(targetOwnerUid, recordToSave))
        .catch(() => undefined);
    }

    const docIsAdmin = targetOwnerEmail === ADMIN_EMAIL;
    // Silently sync formatted Google Doc (0.3" margins, Print PDF layout) to Worship Diary/<owner-email>/
    void saveDiaryDocToAdminDrive(recordToSave, targetOwnerEmail, docIsAdmin)
      .then((docId) => {
        if (!docId || docId === recordToSave.driveDocId) return;
        const withDocId = { ...recordToSave, driveDocId: docId };
        setForm(withDocId);
        if (!isAdminEditingOther) {
          setEntries((prev) =>
            prev.map((item) => (item.id === withDocId.id ? withDocId : item))
          );
        }
        if (user && targetOwnerUid) {
          void saveDiaryEntryToCloud(
            targetOwnerUid,
            withDocId,
            targetOwnerEmail,
            targetOwnerName
          )
            .then(() => syncSharedCopiesForEntry(targetOwnerUid, withDocId))
            .catch(() => undefined);
        }
      })
      .catch(() => undefined);

    setForm(recordToSave);
    setIsEditing(false);
    if (!isAdminEditingOther) {
      setActiveViewContext(null);
    }
    setHasUnsavedChanges(false);
    showToast('Worship Diary saved');
  };

  const handleEdit = () => {
    setIsEditing(true);
    showToast('Edit mode enabled');
  };

  const handleNewEntry = () => {
    if (
      hasUnsavedChanges &&
      !window.confirm('You have unsaved changes. Start a new entry anyway?')
    ) {
      return;
    }
    const fresh = createEmptyEntry();
    fresh.classification = classifications[0] || fresh.classification;
    setForm(fresh);
    setIsEditing(true);
    setActiveViewContext(null);
    setHasUnsavedChanges(false);
    setActiveTab('diary');
  };

  const handleSaveClassifications = (
    nextList: string[],
    selected: string,
    mode: 'add' | 'edit' | 'remove'
  ) => {
    if (!isAdmin) return;
    setClassifications(nextList);
    if (selected) {
      updateField('classification', selected);
    }
    void saveClassificationsToCloud(nextList)
      .then(() => {
        showToast(
          mode === 'edit'
            ? 'Classification updated'
            : mode === 'remove'
            ? 'Classification removed'
            : 'Classification added'
        );
      })
      .catch(() => showToast('Failed to save classification'));
  };

  const handleSelectEntry = (
    entry: WorshipDiaryEntry,
    context: ActiveViewContext = null
  ) => {
    setForm(entry);
    setIsEditing(false);
    setActiveViewContext(context);
    setHasUnsavedChanges(false);
    setActiveTab('diary');
  };

  const handleAddLinkToShared = async (record: SharedLinkRecord) => {
    if (!user) {
      pendingAddLinkRef.current = record;
      setAuthModalOpen(true);
      return;
    }
    setAddingShareLink(true);
    try {
      await addSharedLinkToMyShared(user, record);
      showToast('Added to Shared With Me');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Failed to add to Shared With Me'
      );
    } finally {
      setAddingShareLink(false);
    }
  };

  const handleDeleteEntry = (id: string) => {
    const target =
      entries.find((item) => item.id === id) ||
      (isAdmin && form.id === id ? form : undefined);
    if (!target) return;
    if (!isAdmin && isEntryOlderThan7Days(target)) return;
    if (!window.confirm('Move this Worship Diary entry to Archive Box?')) return;

    const deletedAt = new Date().toISOString();
    const archivedItem: WorshipDiaryEntry = {
      ...target,
      deletedAt,
      updatedAt: deletedAt,
    };

    setEntries((prev) =>
      prev.map((item) => (item.id === id ? archivedItem : item))
    );
    if (user) {
      const targetUid = archivedItem.ownerUid || user.uid;
      void archiveDiaryEntryInCloud(targetUid, archivedItem)
        .then(() => syncSharedCopiesForEntry(targetUid, archivedItem))
        .catch(() => undefined);
    }
    if (form.id === id) {
      const fresh = createEmptyEntry();
      fresh.classification = classifications[0] || fresh.classification;
      setForm(fresh);
      setIsEditing(true);
      setHasUnsavedChanges(false);
    }
    showToast('Moved to Archive Box');
  };

  const handleRestoreEntry = (entry: WorshipDiaryEntry) => {
    const now = new Date().toISOString();
    const restored: WorshipDiaryEntry = {
      ...entry,
      deletedAt: '',
      updatedAt: now,
    };
    setEntries((prev) =>
      prev.map((item) => (item.id === entry.id ? restored : item))
    );
    if (user) {
      const targetUid = restored.ownerUid || user.uid;
      void restoreDiaryEntryInCloud(targetUid, entry)
        .then(() => syncSharedCopiesForEntry(targetUid, restored))
        .catch(() => undefined);
    }
    showToast('Entry restored');
  };

  const handlePermanentDeleteEntry = (entry: WorshipDiaryEntry) => {
    if (
      !window.confirm(
        `Permanently delete "${entry.sermonTitle || 'this entry'}"? This cannot be undone.`
      )
    ) {
      return;
    }
    setEntries((prev) => prev.filter((item) => item.id !== entry.id));
    if (user) {
      void deleteDiaryEntryFromCloud(
        entry.ownerUid || user.uid,
        entry.id
      ).catch(() => undefined);
    }
    showToast('Deleted permanently');
  };

  const handleDeleteShared = (shareId: string) => {
    setSharedEntries((prev) => prev.filter((item) => item.id !== shareId));
    if (activeViewContext?.kind === 'shared' && activeViewContext.shareId === shareId) {
      setActiveViewContext(null);
    }
    void deleteSharedEntry(shareId).catch(() => undefined);
    showToast('Removed from Shared');
  };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(entries, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `worship-diary-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  };

  useEffect(() => {
    const id = window.setInterval(() => setNowKey(getLocalNowKey()), 60_000);
    return () => window.clearInterval(id);
  }, []);

  const unseenNewPosts = useMemo(() => {
    if (!user || isShareLinkView) return [];
    return posts
      .filter(
        (p) =>
          p.visible && `${p.date || '0000-00-00'}T${p.time || '00:00'}` >= nowKey
      )
      .filter((p) => seenPostsMap[p.id] !== p.updatedAt)
      .sort((a, b) =>
        `${a.date || ''}T${a.time || ''}`.localeCompare(
          `${b.date || ''}T${b.time || ''}`
        )
      );
  }, [posts, seenPostsMap, user, isShareLinkView, nowKey]);

  const markPostsAsSeen = (items: WorshipPost[]) => {
    if (items.length === 0) return;
    setSeenPostsMap((prev) => {
      const next = { ...prev };
      for (const p of items) {
        next[p.id] = p.updatedAt;
      }
      localStorage.setItem(SEEN_POSTS_KEY, JSON.stringify(next));
      return next;
    });
  };

  const handleSavePost = async (post: WorshipPost) => {
    await savePostToCloud(post);
    markPostsAsSeen([post]);
    showToast(editingPost ? 'Post updated' : 'Post published');

    void savePostDocToAdminDrive(post)
      .then((docId) => {
        if (!docId || docId === post.driveDocId) return;
        return savePostToCloud({ ...post, driveDocId: docId });
      })
      .catch(() => undefined);
  };

  const handleTogglePostVisible = (post: WorshipPost) => {
    const updated: WorshipPost = {
      ...post,
      visible: !post.visible,
      updatedAt: new Date().toISOString(),
    };
    void savePostToCloud(updated)
      .then(() => {
        showToast(updated.visible ? 'Post shown to everyone' : 'Post hidden');
        return savePostDocToAdminDrive(updated);
      })
      .catch(() => showToast('Failed to update post visibility'));
  };

  const handleDeletePost = (post: WorshipPost) => {
    if (!window.confirm(`Delete post "${post.title}" for everyone?`)) return;
    void deletePostFromCloud(post.id)
      .then(() => {
        showToast('Post deleted');
        return trashAdminDriveDoc(post.driveDocId);
      })
      .catch(() => showToast('Failed to delete post'));
  };

  const resolvedTab: AppTab = activeTab === 'users' && !isAdmin ? 'diary' : activeTab;

  if (isFirebaseConfigured && !authReady && !isShareLinkView) {
    return (
      <div className="auth-landing-shell">
        <div className="auth-loading-card">
          <img
            src="/icon-192.png"
            alt="Worship"
            className="install-app-icon"
            width={56}
            height={56}
          />
          <p className="auth-loading-text">Loading Worship...</p>
        </div>
      </div>
    );
  }

  if (isFirebaseConfigured && authReady && !user && !isShareLinkView) {
    return (
      <>
        <AuthLandingPage
          isInstalled={pwa.isInstalled}
          onTriggerInstall={() => void pwa.triggerInstall()}
          onSuccess={showToast}
        />
        {toast && (
          <div className="toast-banner no-print" role="status">
            <Check size={15} /> {toast}
          </div>
        )}
        <InstallAppModal
          open={pwa.popupOpen}
          isInstalled={pwa.isInstalled}
          isIos={pwa.isIos}
          canNativeInstall={pwa.canNativeInstall}
          onInstall={pwa.triggerInstall}
          onClose={pwa.dismissPopup}
        />
      </>
    );
  }

  return (
    <div className="app-shell">
      {/* Main App Header */}
      <header className="top-bar no-print">
        <div className="top-bar-inner">
          <div className="brand-group">
            <div className="brand-mark">
              <PrayerHandsIcon size={21} />
            </div>
            <div>
              <h1 className="brand-title">Worship</h1>
              <p className="brand-status">
                {resolvedTab === 'diary'
                  ? `${isExistingEntry ? 'Saved' : 'New'} • ${formatReadableDate(
                      form.date
                    )}${hasUnsavedChanges ? ' • Unsaved' : ''}`
                  : resolvedTab === 'home'
                  ? 'Ministry Home'
                  : resolvedTab === 'users'
                  ? 'Admin Users'
                  : 'App Settings'}
              </p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="desktop-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-tab ${resolvedTab === 'home' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('home')}
            >
              <HomeIcon size={16} /> Home
            </button>
            <button
              type="button"
              className={`nav-tab ${resolvedTab === 'diary' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('diary')}
            >
              <BookOpen size={16} /> Diary
            </button>
            {isAdmin && (
              <button
                type="button"
                className={`nav-tab ${resolvedTab === 'users' ? 'nav-tab--active' : ''}`}
                onClick={() => setActiveTab('users')}
              >
                <Users size={16} /> Users
              </button>
            )}
            <button
              type="button"
              className={`nav-tab ${resolvedTab === 'settings' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('settings')}
            >
              <SettingsIcon size={16} /> Settings
            </button>
          </nav>

          {/* Header Right Quick Actions */}
          <div className="top-actions">
            {!pwa.isInstalled && (
              <button
                type="button"
                className="btn-secondary btn-install-top"
                onClick={() => void pwa.triggerInstall()}
                title="Install Worship App"
              >
                <Download size={15} />
                <span className="hide-sm">Install</span>
              </button>
            )}

            {isFirebaseConfigured &&
              (user ? (
                <button
                  type="button"
                  className="user-chip"
                  onClick={() => setActiveTab('settings')}
                  title={user.email || 'Account'}
                >
                  <span className="user-chip-avatar">
                    {(user.displayName || user.email || 'W')[0].toUpperCase()}
                  </span>
                  <span className="hide-sm user-chip-name">
                    {user.displayName || user.email?.split('@')[0]}
                  </span>
                </button>
              ) : (
                <button
                  type="button"
                  className="btn-primary"
                  onClick={() => setAuthModalOpen(true)}
                >
                  <LogIn size={15} />
                  <span>Sign In</span>
                </button>
              ))}
          </div>
        </div>

        {/* Diary Page Top Action Bar (Save & Edit buttons at the top) */}
        {resolvedTab === 'diary' && (
          <div className="diary-toolbar-wrap">
            <div className="diary-toolbar">
              <div className="diary-toolbar-left">
                {canModifyCurrentEntry && (
                  <>
                    <button
                      type="button"
                      className="btn-primary top-action-btn"
                      onClick={handleSave}
                      disabled={!isEditing && !hasUnsavedChanges}
                      title="Save Worship Diary entry"
                    >
                      {isEditing || hasUnsavedChanges ? (
                        <>
                          <Save size={16} /> Save
                        </>
                      ) : (
                        <>
                          <Check size={16} /> Saved
                        </>
                      )}
                    </button>

                    <button
                      type="button"
                      className={`btn-edit top-action-btn ${
                        isEditing ? 'btn-edit--active' : ''
                      }`}
                      onClick={handleEdit}
                      disabled={isEditing}
                      title="Enable editing"
                    >
                      <Pencil size={16} /> {isEditing ? 'Editing' : 'Edit'}
                    </button>
                  </>
                )}
              </div>

              <div className="diary-toolbar-right">
                <button
                  type="button"
                  className="btn-secondary"
                  onClick={handleNewEntry}
                  title="Create new entry"
                >
                  <FilePlus2 size={15} /> <span className="hide-sm">New</span>
                </button>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setDrawerInitialView('active');
                    setDrawerOpen(true);
                  }}
                  title="View saved entries"
                >
                  <FolderOpen size={15} />
                  <span className="hide-sm">Entries</span>
                  <span className="count-pill">{activeEntries.length}</span>
                </button>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => {
                    setDrawerInitialView('archive');
                    setDrawerOpen(true);
                  }}
                  title="View Archive Box"
                >
                  <Archive size={15} />
                  <span className="hide-sm">Archive</span>
                  {archivedEntries.length > 0 && (
                    <span className="count-pill">{archivedEntries.length}</span>
                  )}
                </button>

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => setSharedDrawerOpen(true)}
                  title="Entries shared with your Gmail"
                >
                  <Inbox size={15} />
                  <span className="hide-sm">Shared</span>
                  {sharedEntries.length > 0 && (
                    <span className="count-pill">{sharedEntries.length}</span>
                  )}
                </button>

                {isExistingEntry && !isViewingReadOnlyShared && (
                  <button
                    type="button"
                    className="btn-secondary"
                    onClick={() => setShareTargetEntry(form)}
                    title="Share this entry via link or Gmail"
                  >
                    <Share2 size={15} />
                    <span className="hide-sm">Share</span>
                  </button>
                )}

                <button
                  type="button"
                  className="btn-secondary"
                  onClick={() => window.print()}
                  title="Print or Save PDF (0.3 borders)"
                >
                  <Printer size={15} />
                  <span className="hide-sm">PDF</span>
                </button>

                {isAdmin && isExistingEntry && !form.deletedAt && (
                  <button
                    type="button"
                    className="btn-secondary btn-danger-outline"
                    onClick={() => handleDeleteEntry(form.id)}
                    title="Delete entry (move to Archive Box)"
                  >
                    <Trash2 size={15} />
                    <span className="hide-sm">Delete</span>
                  </button>
                )}
              </div>
            </div>
          </div>
        )}
      </header>

      {toast && (
        <div className="toast-banner no-print" role="status">
          <Check size={15} /> {toast}
        </div>
      )}

      {/* Main Content Area */}
      <main className="page-container">
        {resolvedTab === 'home' && (
          <HomePage
            user={user}
            isAdmin={isAdmin}
            posts={posts}
            selectedPostId={selectedPostId}
            entries={activeEntries}
            sharedCount={sharedEntries.length}
            onSelectPost={setSelectedPostId}
            onCreatePost={() => {
              setEditingPost(null);
              setPostEditorOpen(true);
            }}
            onEditPost={(post) => {
              setEditingPost(post);
              setPostEditorOpen(true);
            }}
            onTogglePostVisible={handleTogglePostVisible}
            onDeletePost={handleDeletePost}
            onOpenDiaryNew={handleNewEntry}
            onOpenDiaryTab={() => setActiveTab('diary')}
            onOpenShared={() => setSharedDrawerOpen(true)}
            onSelectEntry={(entry) => handleSelectEntry(entry)}
            onOpenSettings={() => setActiveTab('settings')}
          />
        )}

        {resolvedTab === 'diary' && (
          <>
            {activeViewContext && (() => {
              const ctxOwnerLabel =
                activeViewContext.kind === 'link'
                  ? activeViewContext.record.ownerName ||
                    activeViewContext.record.ownerEmail ||
                    'User'
                  : activeViewContext.ownerName ||
                    activeViewContext.ownerEmail ||
                    'User';
              const linkAlreadyAdded =
                activeViewContext.kind === 'link' &&
                sharedEntries.some(
                  (s) =>
                    s.sourceLinkId === activeViewContext.linkId ||
                    (s.ownerUid === activeViewContext.record.ownerUid &&
                      s.entryId === activeViewContext.record.entryId)
                );
              const isLinkOwner =
                activeViewContext.kind === 'link' &&
                Boolean(user) &&
                user?.uid === activeViewContext.record.ownerUid;

              return (
                <div className="shared-view-banner no-print">
                  <span className="shared-banner-label">
                    <span className="live-sync-dot" aria-hidden="true" />
                    <Inbox size={15} /> by {ctxOwnerLabel}
                  </span>

                  {activeViewContext.kind === 'link' && !isLinkOwner && (
                    linkAlreadyAdded ? (
                      <button
                        type="button"
                        className="btn-secondary btn-xs"
                        onClick={() => setSharedDrawerOpen(true)}
                      >
                        <Check size={14} /> In Shared
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="btn-primary btn-xs"
                        disabled={addingShareLink}
                        onClick={() =>
                          void handleAddLinkToShared(activeViewContext.record)
                        }
                      >
                        <Plus size={14} />
                        {addingShareLink ? 'Adding...' : 'Add to Shared'}
                      </button>
                    )
                  )}
                </div>
              );
            })()}

            <DiaryEntryForm
              form={form}
              isEditing={isEditing}
              isAdmin={isAdmin}
              classifications={classifications}
              userEmail={user?.email}
              onUpdateField={updateField}
              onUpdatePreparationSong={updatePreparationSong}
              onFileUploaded={(uploaded) => {
                setForm((prev) => ({
                  ...prev,
                  sermonFiles: [...prev.sermonFiles, uploaded],
                }));
                setHasUnsavedChanges(true);
              }}
              onRemoveFile={(fileId) => {
                setForm((prev) => ({
                  ...prev,
                  sermonFiles: prev.sermonFiles.filter((f) => f.id !== fileId),
                }));
                setHasUnsavedChanges(true);
              }}
              onSaveClassifications={isAdmin ? handleSaveClassifications : undefined}
              onSubmit={handleSave}
            />
            <DiaryPrintSheet entry={form} />
          </>
        )}

        {resolvedTab === 'users' && isAdmin && user && (
          <UsersAdminPage
            currentUser={user}
            classifications={classifications}
            onSaveClassifications={handleSaveClassifications}
            onShareEntry={(entry) => setShareTargetEntry(entry)}
            onToast={showToast}
          />
        )}

        {resolvedTab === 'settings' && (
          <SettingsPage
            key={user?.uid ?? 'guest'}
            user={user}
            isAdmin={isAdmin}
            entriesCount={activeEntries.length}
            isInstalled={pwa.isInstalled}
            onTriggerInstall={() => void pwa.triggerInstall()}
            onExportJson={handleExportJson}
            onToast={showToast}
            onProfileUpdated={() => setProfileTick((n) => n + 1)}
          />
        )}
      </main>

      {/* Mobile App-style Bottom Tab Bar */}
      <nav
        className={`mobile-bottom-nav no-print ${
          isAdmin ? 'mobile-bottom-nav--4' : ''
        }`}
        aria-label="Mobile navigation"
      >
        <button
          type="button"
          className={`mobile-tab ${resolvedTab === 'home' ? 'mobile-tab--active' : ''}`}
          onClick={() => setActiveTab('home')}
        >
          <HomeIcon size={20} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className={`mobile-tab ${resolvedTab === 'diary' ? 'mobile-tab--active' : ''}`}
          onClick={() => setActiveTab('diary')}
        >
          <BookOpen size={20} />
          <span>Diary</span>
        </button>

        {isAdmin && (
          <button
            type="button"
            className={`mobile-tab ${resolvedTab === 'users' ? 'mobile-tab--active' : ''}`}
            onClick={() => setActiveTab('users')}
          >
            <Users size={20} />
            <span>Users</span>
          </button>
        )}

        <button
          type="button"
          className={`mobile-tab ${resolvedTab === 'settings' ? 'mobile-tab--active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <SettingsIcon size={20} />
          <span>Settings</span>
        </button>
      </nav>

      <EntriesDrawer
        key={`${drawerOpen}-${drawerInitialView}`}
        open={drawerOpen}
        initialView={drawerInitialView}
        isAdmin={isAdmin}
        entries={activeEntries}
        archivedEntries={archivedEntries}
        activeEntryId={form.id}
        classifications={classifications}
        onClose={() => setDrawerOpen(false)}
        onSelectEntry={(entry) => handleSelectEntry(entry)}
        onShareEntry={(entry) => {
          setDrawerOpen(false);
          setShareTargetEntry(entry);
        }}
        onDeleteEntry={handleDeleteEntry}
        onRestoreEntry={handleRestoreEntry}
        onPermanentDeleteEntry={handlePermanentDeleteEntry}
        onExportJson={handleExportJson}
      />

      <SharedEntriesDrawer
        open={sharedDrawerOpen}
        items={sharedEntries}
        onClose={() => setSharedDrawerOpen(false)}
        onOpenSharedEntry={(record) =>
          handleSelectEntry(record.entry, {
            kind: 'shared',
            shareId: record.id,
            ownerName: record.ownerName || '',
            ownerEmail: record.ownerEmail || '',
          })
        }
        onDeleteShared={handleDeleteShared}
      />

      <ShareModal
        open={Boolean(shareTargetEntry)}
        user={user}
        entry={shareTargetEntry || form}
        onClose={() => setShareTargetEntry(null)}
        onRequireAuth={() => {
          setShareTargetEntry(null);
          setAuthModalOpen(true);
        }}
        onToast={showToast}
      />

      <PostEditorModal
        key={editingPost?.id ?? (postEditorOpen ? 'new-post' : 'closed')}
        open={postEditorOpen}
        initialPost={editingPost}
        onClose={() => {
          setPostEditorOpen(false);
          setEditingPost(null);
        }}
        onSavePost={handleSavePost}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={showToast}
      />

      <NewPostsPopupModal
        open={unseenNewPosts.length > 0 && !postEditorOpen}
        posts={unseenNewPosts}
        onOpenPost={(postId) => {
          markPostsAsSeen(unseenNewPosts);
          setSelectedPostId(postId);
          setActiveTab('home');
        }}
        onDismiss={() => markPostsAsSeen(unseenNewPosts)}
      />

      <InstallAppModal
        open={pwa.popupOpen && unseenNewPosts.length === 0}
        isInstalled={pwa.isInstalled}
        isIos={pwa.isIos}
        canNativeInstall={pwa.canNativeInstall}
        onInstall={pwa.triggerInstall}
        onClose={pwa.dismissPopup}
      />
    </div>
  );
}

export default App;
