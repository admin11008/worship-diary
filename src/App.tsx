import { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  Cloud,
  Download,
  FilePlus2,
  FolderOpen,
  Home as HomeIcon,
  LogIn,
  Pencil,
  Plus,
  Printer,
  Save,
  Settings as SettingsIcon,
} from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { AuthModal } from './components/AuthModal';
import { AutoResizeTextarea } from './components/AutoResizeTextarea';
import { DriveSetupModal } from './components/DriveSetupModal';
import { EntriesDrawer } from './components/EntriesDrawer';
import { HomePage } from './components/HomePage';
import { InstallAppModal } from './components/InstallAppModal';
import { PrayerHandsIcon } from './components/PrayerHandsIcon';
import { SermonAudioUploader } from './components/SermonAudioUploader';
import { SettingsPage } from './components/SettingsPage';
import { usePwaInstall } from './hooks/usePwaInstall';
import {
  auth,
  deleteDiaryEntryFromCloud,
  fetchDiaryEntriesFromCloud,
  isFirebaseConfigured,
  saveDiaryEntryToCloud,
} from './services/firebase';
import {
  clearStoredAccessToken,
  ensureWorshipDiaryFolder,
  getStoredAccessToken,
  requestGoogleDriveToken,
  syncEntriesBackupToDrive,
} from './services/googleDrive';
import {
  loadClassifications,
  loadDriveConfig,
  loadEntries,
  saveClassifications,
  saveDriveConfig,
  saveEntries,
} from './services/storage';
import {
  createEmptyEntry,
  type GoogleDriveConfig,
  type WorshipDiaryEntry,
} from './types/diary';
import { formatReadableDate } from './utils/format';
import './App.css';

type AppTab = 'home' | 'diary' | 'settings';

export function App() {
  const [activeTab, setActiveTab] = useState<AppTab>('diary');
  const [user, setUser] = useState<User | null>(null);
  const [, setProfileTick] = useState(0);

  const [entries, setEntries] = useState<WorshipDiaryEntry[]>(() => loadEntries());
  const [classifications, setClassifications] = useState<string[]>(() =>
    loadClassifications()
  );
  const [driveConfig, setDriveConfig] = useState<GoogleDriveConfig>(() =>
    loadDriveConfig()
  );

  const [form, setForm] = useState<WorshipDiaryEntry>(() => createEmptyEntry());
  const [isEditing, setIsEditing] = useState<boolean>(true);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState<boolean>(false);
  const [toast, setToast] = useState<string | null>(null);

  const [addingClassification, setAddingClassification] = useState(false);
  const [newClassificationText, setNewClassificationText] = useState('');

  const [drawerOpen, setDrawerOpen] = useState(false);
  const [driveModalOpen, setDriveModalOpen] = useState(false);
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [isDriveConnected, setIsDriveConnected] = useState<boolean>(() =>
    Boolean(getStoredAccessToken())
  );

  const pwa = usePwaInstall();

  useEffect(() => {
    saveEntries(entries);
  }, [entries]);

  useEffect(() => {
    saveClassifications(classifications);
  }, [classifications]);

  useEffect(() => {
    saveDriveConfig(driveConfig);
  }, [driveConfig]);

  useEffect(() => {
    if (!auth) return;
    const unsub = onAuthStateChanged(auth, (firebaseUser) => {
      setUser(firebaseUser);
      if (firebaseUser) {
        void fetchDiaryEntriesFromCloud(firebaseUser.uid)
          .then((cloudEntries) => {
            if (cloudEntries.length === 0) return;
            setEntries((localEntries) => {
              const merged = new Map<string, WorshipDiaryEntry>();
              for (const item of localEntries) merged.set(item.id, item);
              for (const item of cloudEntries) {
                const existing = merged.get(item.id);
                if (
                  !existing ||
                  (item.updatedAt || '').localeCompare(existing.updatedAt || '') > 0
                ) {
                  merged.set(item.id, item);
                }
              }
              return Array.from(merged.values());
            });
          })
          .catch(() => undefined);
      }
    });
    return unsub;
  }, []);

  const showToast = (msg: string) => {
    setToast(msg);
    window.setTimeout(() => {
      setToast((current) => (current === msg ? null : current));
    }, 3000);
  };

  const isExistingEntry = useMemo(
    () => entries.some((e) => e.id === form.id),
    [entries, form.id]
  );

  const membersCount = useMemo(() => {
    return form.membersList
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean).length;
  }, [form.membersList]);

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
    const recordToSave: WorshipDiaryEntry = {
      ...form,
      updatedAt: now,
    };

    setEntries((prev) => {
      const exists = prev.some((item) => item.id === recordToSave.id);
      if (exists) {
        return prev.map((item) =>
          item.id === recordToSave.id ? recordToSave : item
        );
      }
      return [{ ...recordToSave, createdAt: now }, ...prev];
    });

    if (user) {
      void saveDiaryEntryToCloud(user.uid, recordToSave).catch(() => undefined);
    }

    setForm(recordToSave);
    setIsEditing(false);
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
    setHasUnsavedChanges(false);
    setAddingClassification(false);
    setActiveTab('diary');
  };

  const handleAddClassification = () => {
    const trimmed = newClassificationText.trim();
    if (!trimmed) return;
    if (!classifications.includes(trimmed)) {
      setClassifications((prev) => [...prev, trimmed]);
    }
    updateField('classification', trimmed);
    setNewClassificationText('');
    setAddingClassification(false);
  };

  const handleSelectEntry = (entry: WorshipDiaryEntry) => {
    setForm(entry);
    setIsEditing(false);
    setHasUnsavedChanges(false);
    setAddingClassification(false);
    setActiveTab('diary');
  };

  const handleDeleteEntry = (id: string) => {
    if (!window.confirm('Delete this Worship Diary entry permanently?')) return;
    setEntries((prev) => prev.filter((item) => item.id !== id));
    if (user) {
      void deleteDiaryEntryFromCloud(user.uid, id).catch(() => undefined);
    }
    if (form.id === id) {
      const fresh = createEmptyEntry();
      fresh.classification = classifications[0] || fresh.classification;
      setForm(fresh);
      setIsEditing(true);
      setHasUnsavedChanges(false);
    }
    showToast('Entry deleted');
  };

  const handleSaveAndConnectDrive = async (nextConfig: GoogleDriveConfig) => {
    const token = await requestGoogleDriveToken(nextConfig.clientId, true);
    const folderId = await ensureWorshipDiaryFolder(token, nextConfig);
    const updatedConfig: GoogleDriveConfig = {
      ...nextConfig,
      folderId,
    };
    setDriveConfig(updatedConfig);
    setIsDriveConnected(true);
    showToast('Google Drive connected');
  };

  const handleDisconnectDrive = () => {
    clearStoredAccessToken();
    setIsDriveConnected(false);
    showToast('Disconnected from Google Drive');
  };

  const handleSyncAllToDrive = async () => {
    if (!driveConfig.clientId.trim()) {
      setDriveModalOpen(true);
      throw new Error('Please connect Google Drive first.');
    }
    const token = await requestGoogleDriveToken(driveConfig.clientId, true);
    setIsDriveConnected(true);
    const folderId = await ensureWorshipDiaryFolder(token, driveConfig);
    await syncEntriesBackupToDrive(
      token,
      folderId,
      JSON.stringify(entries, null, 2)
    );
    showToast('Backed up all entries to Google Drive');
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
                {activeTab === 'diary'
                  ? `${isExistingEntry ? 'Saved' : 'New'} • ${formatReadableDate(
                      form.date
                    )}${hasUnsavedChanges ? ' • Unsaved' : ''}`
                  : activeTab === 'home'
                  ? 'Ministry Home'
                  : 'App Settings'}
              </p>
            </div>
          </div>

          {/* Desktop Navigation Tabs */}
          <nav className="desktop-nav" aria-label="Primary navigation">
            <button
              type="button"
              className={`nav-tab ${activeTab === 'home' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('home')}
            >
              <HomeIcon size={16} /> Home
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'diary' ? 'nav-tab--active' : ''}`}
              onClick={() => setActiveTab('diary')}
            >
              <BookOpen size={16} /> Diary
            </button>
            <button
              type="button"
              className={`nav-tab ${activeTab === 'settings' ? 'nav-tab--active' : ''}`}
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
        {activeTab === 'diary' && (
          <div className="diary-toolbar-wrap">
            <div className="diary-toolbar">
              <div className="diary-toolbar-left">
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
                  onClick={() => setDrawerOpen(true)}
                  title="View saved entries"
                >
                  <FolderOpen size={15} />
                  <span className="hide-sm">Entries</span>
                  <span className="count-pill">{entries.length}</span>
                </button>

                <button
                  type="button"
                  className={`btn-secondary ${
                    isDriveConnected ? 'btn-drive--connected' : ''
                  }`}
                  onClick={() => setDriveModalOpen(true)}
                  title="Google Drive setup & connection"
                >
                  <Cloud size={15} />
                  <span className="hide-sm">
                    {isDriveConnected ? 'Drive Ready' : 'Drive'}
                  </span>
                </button>

                <button
                  type="button"
                  className="icon-btn"
                  onClick={() => window.print()}
                  title="Print Worship Diary"
                  aria-label="Print Worship Diary"
                >
                  <Printer size={16} />
                </button>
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
        {activeTab === 'home' && (
          <HomePage
            user={user}
            entries={entries}
            isInstalled={pwa.isInstalled}
            isDriveConnected={isDriveConnected}
            onOpenDiaryNew={handleNewEntry}
            onOpenDiaryTab={() => setActiveTab('diary')}
            onSelectEntry={handleSelectEntry}
            onOpenSettings={() => setActiveTab('settings')}
            onOpenAuth={() => setAuthModalOpen(true)}
            onTriggerInstall={() => void pwa.triggerInstall()}
          />
        )}

        {activeTab === 'diary' && (
          <form
            className={`diary-sheet ${!isEditing ? 'diary-sheet--locked' : ''}`}
            onSubmit={(e) => {
              e.preventDefault();
              handleSave();
            }}
          >
            {/* Section 1: Writer | Presider | Overseer/Worship Leader */}
            <section className="form-section">
              <div className="grid-3">
                <label className="field-block">
                  <span className="field-label">Writer</span>
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Enter Writer name"
                    value={form.writer}
                    disabled={!isEditing}
                    onChange={(e) => updateField('writer', e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">Presider</span>
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Enter Presider name"
                    value={form.presider}
                    disabled={!isEditing}
                    onChange={(e) => updateField('presider', e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">Overseer / Worship Leader</span>
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Enter Leader name"
                    value={form.overseer}
                    disabled={!isEditing}
                    onChange={(e) => updateField('overseer', e.target.value)}
                  />
                </label>
              </div>
            </section>

            <hr className="section-divider" />

            {/* Section 2: Worship Classification (Select + Add) | Date (Date Month Year) */}
            <section className="form-section">
              <div className="grid-2">
                <div className="field-block">
                  <div className="label-row">
                    <span className="field-label">Worship Classification</span>
                    {isEditing && (
                      <button
                        type="button"
                        className="btn-link-sm"
                        onClick={() => setAddingClassification((v) => !v)}
                      >
                        <Plus size={13} /> {addingClassification ? 'Cancel' : 'Add'}
                      </button>
                    )}
                  </div>

                  {addingClassification ? (
                    <div className="inline-add-row">
                      <input
                        type="text"
                        className="field-input"
                        placeholder="New classification name..."
                        value={newClassificationText}
                        onChange={(e) => setNewClassificationText(e.target.value)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            handleAddClassification();
                          }
                        }}
                        autoFocus
                      />
                      <button
                        type="button"
                        className="btn-primary btn-sm"
                        onClick={handleAddClassification}
                      >
                        Add
                      </button>
                    </div>
                  ) : (
                    <select
                      className="field-input"
                      value={form.classification}
                      disabled={!isEditing}
                      onChange={(e) => updateField('classification', e.target.value)}
                    >
                      {classifications.map((cls) => (
                        <option key={cls} value={cls}>
                          {cls}
                        </option>
                      ))}
                    </select>
                  )}
                </div>

                <label className="field-block">
                  <div className="label-row">
                    <span className="field-label">Date (Date Month Year)</span>
                    <span className="date-preview">
                      <Calendar size={13} /> {formatReadableDate(form.date)}
                    </span>
                  </div>
                  <input
                    type="date"
                    className="field-input"
                    value={form.date}
                    disabled={!isEditing}
                    onChange={(e) => updateField('date', e.target.value)}
                  />
                </label>
              </div>
            </section>

            <hr className="section-divider" />

            {/* Section 3: Preparation Song (4 Number Boxes) */}
            <section className="form-section">
              <div className="field-block">
                <span className="field-label">Preparation Song</span>
                <div className="prep-song-grid">
                  {([0, 1, 2, 3] as const).map((idx) => (
                    <div key={idx} className="song-box-wrap">
                      <span className="song-box-num">{idx + 1}</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        className="field-input song-number-input"
                        placeholder="No."
                        aria-label={`Preparation Song ${idx + 1}`}
                        value={form.preparationSongs[idx]}
                        disabled={!isEditing}
                        onChange={(e) => updatePreparationSong(idx, e.target.value)}
                      />
                    </div>
                  ))}
                </div>
              </div>
            </section>

            <hr className="section-divider" />

            {/* Section 4: Standing Song | Prayer */}
            <section className="form-section">
              <div className="grid-2">
                <label className="field-block">
                  <span className="field-label">Standing Song</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="field-input"
                    placeholder="Song number"
                    value={form.standingSong}
                    disabled={!isEditing}
                    onChange={(e) => updateField('standingSong', e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">Prayer</span>
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Enter Prayer name"
                    value={form.standingPrayer}
                    disabled={!isEditing}
                    onChange={(e) => updateField('standingPrayer', e.target.value)}
                  />
                </label>
              </div>
            </section>

            <hr className="section-divider" />

            {/* Section 5: Thanks Song | Prayer */}
            <section className="form-section">
              <div className="grid-2">
                <label className="field-block">
                  <span className="field-label">Thanks Song</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="field-input"
                    placeholder="Song number"
                    value={form.thanksSong}
                    disabled={!isEditing}
                    onChange={(e) => updateField('thanksSong', e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">Prayer</span>
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Enter Prayer name"
                    value={form.thanksPrayer}
                    disabled={!isEditing}
                    onChange={(e) => updateField('thanksPrayer', e.target.value)}
                  />
                </label>
              </div>
            </section>

            <hr className="section-divider" />

            {/* Section 6: Choir Song | Manager | Members List */}
            <section className="form-section stack-gap">
              <div className="grid-2">
                <label className="field-block">
                  <span className="field-label">Choir Song</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="field-input"
                    placeholder="Song number or title"
                    value={form.choirSong}
                    disabled={!isEditing}
                    onChange={(e) => updateField('choirSong', e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">Manager</span>
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Enter Manager name"
                    value={form.manager}
                    disabled={!isEditing}
                    onChange={(e) => updateField('manager', e.target.value)}
                  />
                </label>
              </div>

              <label className="field-block">
                <div className="label-row">
                  <span className="field-label">Members List</span>
                  {membersCount > 0 && (
                    <span className="meta-pill">
                      {membersCount} {membersCount === 1 ? 'member' : 'members'}
                    </span>
                  )}
                </div>
                <AutoResizeTextarea
                  placeholder="Write choir members' names (separated by commas or new lines)..."
                  value={form.membersList}
                  disabled={!isEditing}
                  onChange={(e) => updateField('membersList', e.target.value)}
                />
              </label>
            </section>

            <hr className="section-divider" />

            {/* Section 7: Sermon Title | Sermon Content | Sermon Audio */}
            <section className="form-section stack-gap">
              <label className="field-block">
                <span className="field-label">Sermon Title</span>
                <input
                  type="text"
                  className="field-input field-input--wide-title"
                  placeholder="Enter Sermon Title"
                  value={form.sermonTitle}
                  disabled={!isEditing}
                  onChange={(e) => updateField('sermonTitle', e.target.value)}
                />
              </label>

              <label className="field-block">
                <span className="field-label">Sermon Content</span>
                <AutoResizeTextarea
                  placeholder="Start writing sermon notes... box expands automatically as you write."
                  value={form.sermonContent}
                  disabled={!isEditing}
                  onChange={(e) => updateField('sermonContent', e.target.value)}
                />
              </label>

              <div className="field-block">
                <span className="field-label">Sermon Audio (Google Drive)</span>
                <SermonAudioUploader
                  files={form.sermonFiles}
                  disabled={!isEditing}
                  driveConfig={driveConfig}
                  isDriveConnected={isDriveConnected}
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
                  onRequireDriveSetup={() => setDriveModalOpen(true)}
                  onConnectionChanged={setIsDriveConnected}
                />
              </div>
            </section>

            <hr className="section-divider" />

            {/* Section 8: Closing Song | Closing Prayer */}
            <section className="form-section">
              <div className="grid-2">
                <label className="field-block">
                  <span className="field-label">Closing Song</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    className="field-input"
                    placeholder="Song number"
                    value={form.closingSong}
                    disabled={!isEditing}
                    onChange={(e) => updateField('closingSong', e.target.value)}
                  />
                </label>

                <label className="field-block">
                  <span className="field-label">Closing Prayer</span>
                  <input
                    type="text"
                    className="field-input"
                    placeholder="Enter Closing Prayer name"
                    value={form.closingPrayer}
                    disabled={!isEditing}
                    onChange={(e) => updateField('closingPrayer', e.target.value)}
                  />
                </label>
              </div>
            </section>

            <hr className="section-divider" />

            {/* Section 9: Announcement */}
            <section className="form-section">
              <label className="field-block">
                <span className="field-label">Announcement</span>
                <AutoResizeTextarea
                  placeholder="Write announcements... box expands automatically to show full text."
                  value={form.announcement}
                  disabled={!isEditing}
                  onChange={(e) => updateField('announcement', e.target.value)}
                />
              </label>
            </section>
          </form>
        )}

        {activeTab === 'settings' && (
          <SettingsPage
            key={user?.uid ?? 'guest'}
            user={user}
            entriesCount={entries.length}
            isInstalled={pwa.isInstalled}
            isDriveConnected={isDriveConnected}
            onTriggerInstall={() => void pwa.triggerInstall()}
            onOpenDriveSetup={() => setDriveModalOpen(true)}
            onSyncAllToDrive={handleSyncAllToDrive}
            onExportJson={handleExportJson}
            onToast={showToast}
            onProfileUpdated={() => setProfileTick((n) => n + 1)}
          />
        )}
      </main>

      {/* Mobile App-style Bottom Tab Bar */}
      <nav className="mobile-bottom-nav no-print" aria-label="Mobile navigation">
        <button
          type="button"
          className={`mobile-tab ${activeTab === 'home' ? 'mobile-tab--active' : ''}`}
          onClick={() => setActiveTab('home')}
        >
          <HomeIcon size={20} />
          <span>Home</span>
        </button>

        <button
          type="button"
          className={`mobile-tab ${activeTab === 'diary' ? 'mobile-tab--active' : ''}`}
          onClick={() => setActiveTab('diary')}
        >
          <BookOpen size={20} />
          <span>Diary</span>
        </button>

        <button
          type="button"
          className={`mobile-tab ${activeTab === 'settings' ? 'mobile-tab--active' : ''}`}
          onClick={() => setActiveTab('settings')}
        >
          <SettingsIcon size={20} />
          <span>Settings</span>
        </button>
      </nav>

      <EntriesDrawer
        open={drawerOpen}
        entries={entries}
        activeEntryId={form.id}
        classifications={classifications}
        onClose={() => setDrawerOpen(false)}
        onSelectEntry={handleSelectEntry}
        onDeleteEntry={handleDeleteEntry}
        onSyncAllToDrive={handleSyncAllToDrive}
        onExportJson={handleExportJson}
      />

      <DriveSetupModal
        open={driveModalOpen}
        config={driveConfig}
        isConnected={isDriveConnected}
        onClose={() => setDriveModalOpen(false)}
        onSaveAndConnect={handleSaveAndConnectDrive}
        onDisconnect={handleDisconnectDrive}
      />

      <AuthModal
        open={authModalOpen}
        onClose={() => setAuthModalOpen(false)}
        onSuccess={showToast}
      />

      <InstallAppModal
        open={pwa.popupOpen}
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
