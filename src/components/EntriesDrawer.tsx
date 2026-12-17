import { useMemo, useState } from 'react';
import {
  Archive,
  Calendar,
  Download,
  FolderOpen,
  RotateCcw,
  Search,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import {
  getArchiveDaysRemaining,
  isEntryOlderThan7Days,
} from '../services/firebase';
import type { WorshipDiaryEntry } from '../types/diary';
import { formatReadableDate } from '../utils/format';

interface EntriesDrawerProps {
  open: boolean;
  initialView: 'active' | 'archive';
  isAdmin: boolean;
  entries: WorshipDiaryEntry[];
  archivedEntries: WorshipDiaryEntry[];
  activeEntryId: string;
  classifications: string[];
  onClose: () => void;
  onSelectEntry: (entry: WorshipDiaryEntry) => void;
  onShareEntry: (entry: WorshipDiaryEntry) => void;
  onDeleteEntry: (id: string) => void;
  onRestoreEntry: (entry: WorshipDiaryEntry) => void;
  onPermanentDeleteEntry: (entry: WorshipDiaryEntry) => void;
  onExportJson: () => void;
}

export function EntriesDrawer({
  open,
  initialView,
  isAdmin,
  entries,
  archivedEntries,
  activeEntryId,
  classifications,
  onClose,
  onSelectEntry,
  onShareEntry,
  onDeleteEntry,
  onRestoreEntry,
  onPermanentDeleteEntry,
  onExportJson,
}: EntriesDrawerProps) {
  const [view, setView] = useState<'active' | 'archive'>(initialView);
  const [query, setQuery] = useState('');
  const [filterClass, setFilterClass] = useState('ALL');

  const sourceList = view === 'active' ? entries : archivedEntries;

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return [...sourceList]
      .sort(
        (a, b) =>
          (b.date || '').localeCompare(a.date || '') ||
          b.updatedAt.localeCompare(a.updatedAt)
      )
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
  }, [sourceList, query, filterClass]);

  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        aria-label="Worship Diary Entries and Archive Box"
      >
        <div className="drawer-header">
          <div>
            <h2>
              {view === 'active'
                ? `Saved Entries (${entries.length})`
                : `Archive Box (${archivedEntries.length})`}
            </h2>
            <p className="drawer-sub">
              {view === 'active'
                ? 'Select any record to view, edit, or share'
                : isAdmin
                ? 'Archived entries (no expiry limit)'
                : 'Deleted entries stay here for 30 days before permanent removal'}
            </p>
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

        <div className="drawer-tabs-row">
          <button
            type="button"
            className={`scope-pill scope-pill--sm ${
              view === 'active' ? 'scope-pill--active' : ''
            }`}
            onClick={() => setView('active')}
          >
            <FolderOpen size={13} /> Entries ({entries.length})
          </button>
          <button
            type="button"
            className={`scope-pill scope-pill--sm ${
              view === 'archive' ? 'scope-pill--active' : ''
            }`}
            onClick={() => setView('archive')}
          >
            <Archive size={13} /> Archive Box ({archivedEntries.length})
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

          {view === 'active' && (
            <div className="drawer-btn-row">
              <button
                type="button"
                className="btn-secondary btn-xs"
                onClick={onExportJson}
                disabled={entries.length === 0}
              >
                <Download size={13} /> Export JSON
              </button>
            </div>
          )}
        </div>

        <div className="drawer-list">
          {filtered.length === 0 ? (
            <div className="drawer-empty">
              {view === 'active'
                ? 'No worship diary entries match your filter yet.'
                : 'Archive Box is empty.'}
            </div>
          ) : (
            filtered.map((entry) => {
              const canDeleteActive = isAdmin || !isEntryOlderThan7Days(entry);
              const daysLeft = getArchiveDaysRemaining(entry);

              return (
                <div
                  key={entry.id}
                  className={`entry-card ${
                    view === 'active' && entry.id === activeEntryId
                      ? 'entry-card--active'
                      : ''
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
                      <span className="entry-badge">
                        {entry.classification || 'Service'}
                      </span>
                      <span className="entry-date">
                        <Calendar size={12} /> {formatReadableDate(entry.date)}
                      </span>
                    </div>
                    <div className="entry-title">
                      {entry.sermonTitle || 'Untitled Sermon'}
                    </div>
                    <div className="entry-people">
                      {view === 'archive'
                        ? isAdmin
                          ? `Archived ${formatReadableDate((entry.deletedAt || '').slice(0, 10))}`
                          : `${daysLeft} ${daysLeft === 1 ? 'day' : 'days'} left before permanent delete`
                        : [
                            entry.writer && `Writer: ${entry.writer}`,
                            entry.presider && `Presider: ${entry.presider}`,
                            entry.overseer && `Leader: ${entry.overseer}`,
                          ]
                            .filter(Boolean)
                            .join(' • ') || 'No names recorded'}
                    </div>
                  </button>

                  {view === 'active' ? (
                    <>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Share this entry"
                        onClick={() => onShareEntry(entry)}
                      >
                        <Share2 size={14} />
                      </button>
                      {canDeleteActive && (
                        <button
                          type="button"
                          className="icon-btn icon-btn--danger entry-delete"
                          title="Move to Archive Box"
                          onClick={() => onDeleteEntry(entry.id)}
                        >
                          <Trash2 size={14} />
                        </button>
                      )}
                    </>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="icon-btn"
                        title="Restore entry"
                        onClick={() => onRestoreEntry(entry)}
                      >
                        <RotateCcw size={14} />
                      </button>
                      <button
                        type="button"
                        className="icon-btn icon-btn--danger entry-delete"
                        title="Delete permanently"
                        onClick={() => onPermanentDeleteEntry(entry)}
                      >
                        <Trash2 size={14} />
                      </button>
                    </>
                  )}
                </div>
              );
            })
          )}
        </div>
      </aside>
    </div>
  );
}
