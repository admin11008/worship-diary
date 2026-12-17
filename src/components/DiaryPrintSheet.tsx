import type { WorshipDiaryEntry } from '../types/diary';
import { formatReadableDate } from '../utils/format';

interface DiaryPrintSheetProps {
  entry: WorshipDiaryEntry;
}

export function DiaryPrintSheet({ entry }: DiaryPrintSheetProps) {
  return (
    <div className="print-sheet" aria-hidden="true">
      <div className="print-header">
        <span className="print-title">WORSHIP DIARY</span>
        <span className="print-subtitle">
          {entry.classification || 'Worship Service'} • {formatReadableDate(entry.date)}
        </span>
      </div>

      {/* Row 1: Writer | Presider | Overseer */}
      <div className="print-grid-3">
        <div className="print-cell">
          <div className="print-label">Writer</div>
          <div className="print-val">{entry.writer || '\u00A0'}</div>
        </div>
        <div className="print-cell">
          <div className="print-label">Presider</div>
          <div className="print-val">{entry.presider || '\u00A0'}</div>
        </div>
        <div className="print-cell">
          <div className="print-label">Overseer / Worship Leader</div>
          <div className="print-val">{entry.overseer || '\u00A0'}</div>
        </div>
      </div>

      <hr className="print-divider" />

      {/* Row 2: Classification | Date */}
      <div className="print-grid-2">
        <div className="print-cell">
          <div className="print-label">Worship Classification</div>
          <div className="print-val">{entry.classification || '\u00A0'}</div>
        </div>
        <div className="print-cell">
          <div className="print-label">Date (Date Month Year)</div>
          <div className="print-val">{formatReadableDate(entry.date)}</div>
        </div>
      </div>

      <hr className="print-divider" />

      {/* Row 3: Preparation Song (4 boxes) */}
      <div className="print-block">
        <div className="print-label">Preparation Song</div>
        <div className="print-grid-4">
          {([0, 1, 2, 3] as const).map((idx) => (
            <div key={idx} className="print-song-box">
              <span className="print-song-idx">{idx + 1}.</span>
              <span>{entry.preparationSongs[idx] || '\u00A0'}</span>
            </div>
          ))}
        </div>
      </div>

      <hr className="print-divider" />

      {/* Row 4: Standing Song | Prayer */}
      <div className="print-grid-2">
        <div className="print-cell">
          <div className="print-label">Standing Song</div>
          <div className="print-val">{entry.standingSong || '\u00A0'}</div>
        </div>
        <div className="print-cell">
          <div className="print-label">Prayer</div>
          <div className="print-val">{entry.standingPrayer || '\u00A0'}</div>
        </div>
      </div>

      <hr className="print-divider" />

      {/* Row 5: Thanks Song | Prayer */}
      <div className="print-grid-2">
        <div className="print-cell">
          <div className="print-label">Thanks Song</div>
          <div className="print-val">{entry.thanksSong || '\u00A0'}</div>
        </div>
        <div className="print-cell">
          <div className="print-label">Prayer</div>
          <div className="print-val">{entry.thanksPrayer || '\u00A0'}</div>
        </div>
      </div>

      <hr className="print-divider" />

      {/* Row 6: Choir Song | Manager + Members List */}
      <div className="print-grid-2">
        <div className="print-cell">
          <div className="print-label">Choir Song</div>
          <div className="print-val">{entry.choirSong || '\u00A0'}</div>
        </div>
        <div className="print-cell">
          <div className="print-label">Manager</div>
          <div className="print-val">{entry.manager || '\u00A0'}</div>
        </div>
      </div>
      <div className="print-cell print-cell--mt">
        <div className="print-label">Members List</div>
        <div className="print-val print-val--flow">{entry.membersList || '\u00A0'}</div>
      </div>

      <hr className="print-divider" />

      {/* Row 7: Sermon Title + Flowing Sermon Content */}
      <div className="print-cell">
        <div className="print-label">Sermon Title</div>
        <div className="print-val print-val--title">{entry.sermonTitle || '\u00A0'}</div>
      </div>
      <div className="print-cell print-cell--mt print-cell--flow">
        <div className="print-label">Sermon Content</div>
        <div className="print-val print-val--flow print-sermon-text">
          {entry.sermonContent || '\u00A0'}
        </div>
      </div>
      {entry.sermonFiles.length > 0 && (
        <div className="print-attachments">
          <strong>Sermon Audio / Files:</strong>{' '}
          {entry.sermonFiles.map((f) => f.name).join(', ')}
        </div>
      )}

      <hr className="print-divider" />

      {/* Row 8: Closing Song | Closing Prayer */}
      <div className="print-grid-2">
        <div className="print-cell">
          <div className="print-label">Closing Song</div>
          <div className="print-val">{entry.closingSong || '\u00A0'}</div>
        </div>
        <div className="print-cell">
          <div className="print-label">Closing Prayer</div>
          <div className="print-val">{entry.closingPrayer || '\u00A0'}</div>
        </div>
      </div>

      <hr className="print-divider" />

      {/* Row 9: Announcement */}
      <div className="print-cell print-cell--flow">
        <div className="print-label">Announcement</div>
        <div className="print-val print-val--flow">{entry.announcement || '\u00A0'}</div>
      </div>
    </div>
  );
}
