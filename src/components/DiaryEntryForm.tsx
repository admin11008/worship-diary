import { useMemo, useState } from 'react';
import { Calendar, Pencil, Plus, Trash2 } from 'lucide-react';
import { ADMIN_EMAIL } from '../services/firebase';
import type { DriveUploadedFile, WorshipDiaryEntry } from '../types/diary';
import { formatReadableDate } from '../utils/format';
import { AutoResizeTextarea } from './AutoResizeTextarea';
import { SermonAudioUploader } from './SermonAudioUploader';

interface DiaryEntryFormProps {
  form: WorshipDiaryEntry;
  isEditing: boolean;
  isAdmin: boolean;
  classifications: string[];
  userEmail?: string | null;
  onUpdateField: <K extends keyof WorshipDiaryEntry>(
    key: K,
    value: WorshipDiaryEntry[K]
  ) => void;
  onUpdatePreparationSong: (index: 0 | 1 | 2 | 3, value: string) => void;
  onFileUploaded: (file: DriveUploadedFile) => void;
  onRemoveFile: (fileId: string) => void;
  onSaveClassifications?: (nextList: string[], selected: string, mode: 'add' | 'edit' | 'remove') => void;
  onSubmit: () => void;
}

export function DiaryEntryForm({
  form,
  isEditing,
  isAdmin,
  classifications,
  userEmail,
  onUpdateField,
  onUpdatePreparationSong,
  onFileUploaded,
  onRemoveFile,
  onSaveClassifications,
  onSubmit,
}: DiaryEntryFormProps) {
  const [classificationMode, setClassificationMode] = useState<'none' | 'add' | 'edit'>(
    'none'
  );
  const [classificationDraft, setClassificationDraft] = useState('');
  const [editingClassificationOld, setEditingClassificationOld] = useState('');

  const membersCount = useMemo(() => {
    return form.membersList
      .split(/[\n,;]+/)
      .map((s) => s.trim())
      .filter(Boolean).length;
  }, [form.membersList]);

  const handleSaveClassification = () => {
    if (!isAdmin || !onSaveClassifications) return;
    const trimmed = classificationDraft.trim();
    if (!trimmed) return;

    const mode = classificationMode === 'edit' ? 'edit' : 'add';
    let nextList: string[];
    if (mode === 'edit') {
      const mapped = classifications.map((item) =>
        item === editingClassificationOld ? trimmed : item
      );
      nextList = Array.from(new Set(mapped));
    } else {
      nextList = classifications.includes(trimmed)
        ? classifications
        : [...classifications, trimmed];
    }

    onSaveClassifications(nextList, trimmed, mode);
    setClassificationDraft('');
    setEditingClassificationOld('');
    setClassificationMode('none');
  };

  const handleRemoveClassification = () => {
    if (!isAdmin || !onSaveClassifications) return;
    const target = form.classification;
    if (!target || classifications.length <= 1) return;
    if (!window.confirm(`Remove "${target}" from Worship Classification list?`)) {
      return;
    }

    const nextList = classifications.filter((item) => item !== target);
    onSaveClassifications(nextList, nextList[0] || '', 'remove');
    setClassificationMode('none');
  };

  const showClsAdminActions = isAdmin && isEditing && Boolean(onSaveClassifications);

  return (
    <form
      className={`diary-sheet ${!isEditing ? 'diary-sheet--locked' : ''}`}
      onSubmit={(e) => {
        e.preventDefault();
        onSubmit();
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
              onChange={(e) => onUpdateField('writer', e.target.value)}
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
              onChange={(e) => onUpdateField('presider', e.target.value)}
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
              onChange={(e) => onUpdateField('overseer', e.target.value)}
            />
          </label>
        </div>
      </section>

      <hr className="section-divider" />

      {/* Section 2: Worship Classification (Select + Admin Add/Edit/Remove) | Date (Date Month Year) */}
      <section className="form-section">
        <div className="grid-2">
          <div className="field-block">
            <div className="label-row">
              <span className="field-label">Worship Classification</span>
              {showClsAdminActions && (
                <div className="cls-admin-actions no-print">
                  {classificationMode !== 'none' ? (
                    <button
                      type="button"
                      className="btn-link-sm"
                      onClick={() => {
                        setClassificationMode('none');
                        setClassificationDraft('');
                        setEditingClassificationOld('');
                      }}
                    >
                      Cancel
                    </button>
                  ) : (
                    <>
                      <button
                        type="button"
                        className="btn-link-sm"
                        onClick={() => {
                          setClassificationMode('add');
                          setClassificationDraft('');
                          setEditingClassificationOld('');
                        }}
                      >
                        <Plus size={13} /> Add
                      </button>
                      <button
                        type="button"
                        className="btn-link-sm"
                        disabled={!form.classification}
                        onClick={() => {
                          setClassificationMode('edit');
                          setEditingClassificationOld(form.classification);
                          setClassificationDraft(form.classification);
                        }}
                      >
                        <Pencil size={12} /> Edit
                      </button>
                      <button
                        type="button"
                        className="btn-link-sm btn-link-sm--danger"
                        disabled={!form.classification || classifications.length <= 1}
                        onClick={handleRemoveClassification}
                      >
                        <Trash2 size={12} /> Remove
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            {showClsAdminActions && classificationMode !== 'none' ? (
              <div className="inline-add-row">
                <input
                  type="text"
                  className="field-input"
                  placeholder={
                    classificationMode === 'edit'
                      ? 'Edit classification name...'
                      : 'New classification name...'
                  }
                  value={classificationDraft}
                  onChange={(e) => setClassificationDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault();
                      handleSaveClassification();
                    }
                  }}
                  autoFocus
                />
                <button
                  type="button"
                  className="btn-primary btn-sm"
                  onClick={handleSaveClassification}
                >
                  {classificationMode === 'edit' ? 'Save' : 'Add'}
                </button>
              </div>
            ) : (
              <select
                className="field-input"
                value={form.classification}
                disabled={!isEditing}
                onChange={(e) => onUpdateField('classification', e.target.value)}
              >
                {(form.classification && !classifications.includes(form.classification)
                  ? [form.classification, ...classifications]
                  : classifications
                ).map((cls) => (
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
              onChange={(e) => onUpdateField('date', e.target.value)}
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
                  onChange={(e) => onUpdatePreparationSong(idx, e.target.value)}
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
              onChange={(e) => onUpdateField('standingSong', e.target.value)}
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
              onChange={(e) => onUpdateField('standingPrayer', e.target.value)}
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
              onChange={(e) => onUpdateField('thanksSong', e.target.value)}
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
              onChange={(e) => onUpdateField('thanksPrayer', e.target.value)}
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
              onChange={(e) => onUpdateField('choirSong', e.target.value)}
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
              onChange={(e) => onUpdateField('manager', e.target.value)}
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
            onChange={(e) => onUpdateField('membersList', e.target.value)}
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
            onChange={(e) => onUpdateField('sermonTitle', e.target.value)}
          />
        </label>

        <label className="field-block">
          <span className="field-label">Sermon Content</span>
          <AutoResizeTextarea
            placeholder="Start writing sermon notes... box expands automatically as you write."
            value={form.sermonContent}
            disabled={!isEditing}
            onChange={(e) => onUpdateField('sermonContent', e.target.value)}
          />
        </label>

        <div className="field-block">
          <span className="field-label">Sermon Audio</span>
          <SermonAudioUploader
            files={form.sermonFiles}
            disabled={!isEditing}
            ownerEmail={form.ownerEmail || userEmail}
            isAdmin={
              form.ownerEmail
                ? form.ownerEmail.toLowerCase() === ADMIN_EMAIL
                : isAdmin
            }
            onFileUploaded={onFileUploaded}
            onRemoveFile={onRemoveFile}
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
              onChange={(e) => onUpdateField('closingSong', e.target.value)}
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
              onChange={(e) => onUpdateField('closingPrayer', e.target.value)}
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
            onChange={(e) => onUpdateField('announcement', e.target.value)}
          />
        </label>
      </section>
    </form>
  );
}
