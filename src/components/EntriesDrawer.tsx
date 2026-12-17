import { useMemo, useState } from 'react';
import { Calendar, CloudUpload, Download, Search, Trash2, X } from 'lucide-react';
import type { WorshipDiaryEntry } from '../types/diary';

interface EntriesDrawerProps {
  open: boolean;
  entries: WorshipDiaryEntry[];
  activeEntryId: string;
  classifications: string[];
  onClose: () => void;
  onSelectEntry: (entry: WorshipDiaryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onSyncAllToDrive: () => Promise<void>;
  onExportJson: () => void;
}

import { formatReadableDate } from '../utils/format';

export function EntriesDrawer({
  open,
  entries,
  activeEntryId,
  classifications,
  onClose,
  onSelectEntry,
  onDeleteEntry,
  onSyncAllToDrive,
  onExportJson,
}: EntriesDrawerProps) {
  const [query, setQuery] = useState('');
  const [filterClass, setFilterClass] = useState('ALL');
  const [syncing, setSyncing] = useState(false);
  const [syncNote, setSyncNote] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...entries]
      .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.updatedAt.localeCompare(a.updatedAt))
      .filter((entry) => {
        if (filterClass !== 'ALL' && entry.classification !== filterClass) {
          return false;
        }
        if (!q) return true;
        return [
          entry.sermonTitle,
          entry.writer,
          entry.presider,
          entry.overseer,
          entry.classification,
          entry.date,
          entry.sermonContent,
        ]
          .join(' ')
          .toLowerCase()
          .includes(q);
      });
  }, [entries, query, filterClass]);

  if (!open) return null;

  const handleSync = async () => {
    setSyncNote(null);
    setSyncing(true);
    try {
      await onSyncAllToDrive();
      setSyncNote('All entries backed up to Google Drive.');
    } catch (err) {
      setSyncNote(err instanceof Error ? err.message : 'Drive sync failed.');
    } finally {
      setSyncing(false);
    }
  };

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        aria-label="Saved Worship Diary Entries"
      >
        <div className="drawer-header">
          <div>
            <h2>Saved Entries ({entries.length})</h2>
            <p className="drawer-sub">Select any record to view or edit</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close entries drawer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-tools">
          <div className="search-box">
            <Search size={15} />
            <input
              type="text"
              placeholder="Search sermon title, writer, date..."
              value={query}
              onChange={(e) => setQuery(e.target.value)}
            />
          </div>

          <select
            className="field-input"
            value={filterClass}
            onChange={(e) => setFilterClass(e.target.value)}
          >
            <option value="ALL">All Worship Classifications</option>
            {classifications.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </select>

          <div className="drawer-btn-row">
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={onExportJson}
              disabled={entries.length === 0}
            >
              <Download size={13} /> Export JSON
            </button>
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={() => void handleSync()}
              disabled={syncing || entries.length === 0}
            >
              <CloudUpload size={13} /> {syncing ? 'Syncing...' : 'Backup to Drive'}
            </button>
          </div>
          {syncNote && <div className="drawer-note">{syncNote}</div>}
        </div>

        <div className="drawer-list">
          {filtered.length === 0 ? (
            <div className="drawer-empty">
              No worship diary entries match your filter yet.
            </div>
          ) : (
            filtered.map((entry) => (
              <div
                key={entry.id}
                className={`entry-card ${
                  entry.id === activeEntryId ? 'entry-card--active' : ''
                }`}
              >
                <button
                  type="button"
                  className="entry-card-btn"
                  onClick={() => {
                    onSelectEntry(entry);
                    onClose();
                  }}
                >
                  <div className="entry-card-top">
                    <span className="entry-badge">{entry.classification || 'Service'}</span>
                    <span className="entry-date">
                      <Calendar size={12} /> {formatReadableDate(entry.date)}
                    </span>
                  </div>
                  <div className="entry-title">
                    {entry.sermonTitle || 'Untitled Sermon'}
                  </div>
                  <div className="entry-people">
                    {[
                      entry.writer && `Writer: ${entry.writer}`,
                      entry.presider && `Presider: ${entry.presider}`,
                      entry.overseer && `Leader: ${entry.overseer}`,
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'No names recorded'}
                  </div>
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger entry-delete"
                  title="Delete entry"
                  onClick={() => onDeleteEntry(entry.id)}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          )}
        </div>
      </aside>
    </div>
  );
}
