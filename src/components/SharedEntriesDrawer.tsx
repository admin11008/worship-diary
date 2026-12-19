import { Calendar, Inbox, Paperclip, Trash2, X } from 'lucide-react';
import type { SharedEntryRecord } from '../types/diary';
import { formatReadableDate } from '../utils/format';

interface SharedEntriesDrawerProps {
  open: boolean;
  items: SharedEntryRecord[];
  onClose: () => void;
  onOpenSharedEntry: (record: SharedEntryRecord) => void;
  onDeleteShared: (shareId: string) => void;
}

export function SharedEntriesDrawer({
  open,
  items,
  onClose,
  onOpenSharedEntry,
  onDeleteShared,
}: SharedEntriesDrawerProps) {
  if (!open) return null;

  return (
    <div className="drawer-backdrop" onClick={onClose}>
      <aside
        className="drawer-panel"
        onClick={(e) => e.stopPropagation()}
        aria-label="Shared Worship Entries"
      >
        <div className="drawer-header">
          <div>
            <h2>Shared With Me ({items.length})</h2>
            <p className="drawer-sub">Live original entries shared with you</p>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close shared drawer"
          >
            <X size={18} />
          </button>
        </div>

        <div className="drawer-list">
          {items.length === 0 ? (
            <div className="drawer-empty">
              <Inbox size={24} className="accent-icon" />
              <p>Nothing in Shared With Me yet.</p>
            </div>
          ) : (
            items.map((item) => (
              <div key={item.id} className="entry-card">
                <button
                  type="button"
                  className="entry-card-btn"
                  onClick={() => {
                    onOpenSharedEntry(item);
                    onClose();
                  }}
                >
                  <div className="entry-card-top">
                    <span className="entry-badge">
                      {item.entry.classification || 'Service'}
                    </span>
                    <span className="entry-date">
                      <Calendar size={12} /> {formatReadableDate(item.entry.date)}
                    </span>
                  </div>
                  <div className="entry-title">
                    {item.entry.sermonTitle || 'Untitled Sermon'}
                  </div>
                  <div className="entry-people shared-entry-meta">
                    <span>by {item.ownerName || item.ownerEmail}</span>
                    {item.entry.sermonFiles && item.entry.sermonFiles.length > 0 && (
                      <span className="entry-files-pill">
                        <Paperclip size={11} /> {item.entry.sermonFiles.length}{' '}
                        {item.entry.sermonFiles.length === 1 ? 'file' : 'files'}
                      </span>
                    )}
                  </div>
                </button>
                <button
                  type="button"
                  className="icon-btn icon-btn--danger entry-delete"
                  title="Remove from Shared"
                  onClick={() => onDeleteShared(item.id)}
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
