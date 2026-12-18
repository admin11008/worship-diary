import { useMemo, useRef, useState } from 'react';
import {
  Code2,
  Eye,
  EyeOff,
  Image as ImageIcon,
  Link2,
  Plus,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type { WorshipPost } from '../types/diary';
import { uploadPostImageToAdminDrive } from '../services/driveBridge';
import { toEmbedInfo } from '../utils/links';
import {
  contentToEditorHtml,
  extractContentUrls,
  isRichContentEmpty,
  isRichHtml,
  sanitizeRichHtml,
} from '../utils/richText';
import { RichTextEditor } from './RichTextEditor';

interface PostEditorModalProps {
  open: boolean;
  initialPost: WorshipPost | null;
  onClose: () => void;
  onSavePost: (post: WorshipPost) => Promise<void>;
}

function normalizeImageInput(raw: string): string {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  const ytMatch =
    /(?:youtube\.com\/watch\?v=|youtu\.be\/|youtube\.com\/shorts\/)([A-Za-z0-9_-]{11})/.exec(
      trimmed
    );
  if (ytMatch) {
    return `https://img.youtube.com/vi/${ytMatch[1]}/hqdefault.jpg`;
  }
  return trimmed;
}

function getDefaultDateAndTime(): { date: string; time: string } {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(todayDay(now)).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return { date: `${yyyy}-${mm}-${dd}`, time: `${hh}:${min}` };
}

function todayDay(d: Date): number {
  return d.getDate();
}

export function PostEditorModal({
  open,
  initialPost,
  onClose,
  onSavePost,
}: PostEditorModalProps) {
  const defaults = getDefaultDateAndTime();
  const fileRef = useRef<HTMLInputElement | null>(null);

  const [title, setTitle] = useState(initialPost?.title || '');
  const [content, setContent] = useState(initialPost?.content || '');
  const [initialEditorHtml] = useState(() =>
    contentToEditorHtml(initialPost?.content || '')
  );
  const [imageUrl, setImageUrl] = useState(initialPost?.imageUrl || '');
  const [embedUrls, setEmbedUrls] = useState<string[]>(
    initialPost?.embedUrls || []
  );
  const [customEmbedInput, setCustomEmbedInput] = useState('');
  const [date, setDate] = useState(initialPost?.date || defaults.date);
  const [time, setTime] = useState(initialPost?.time || defaults.time);
  const [visible, setVisible] = useState(initialPost ? initialPost.visible : true);

  const [uploadingImage, setUploadingImage] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const detectedLinks = useMemo(() => extractContentUrls(content), [content]);

  if (!open) return null;

  const toggleEmbedUrl = (url: string) => {
    setEmbedUrls((prev) =>
      prev.includes(url) ? prev.filter((u) => u !== url) : [...prev, url].slice(0, 10)
    );
  };

  const handleAddCustomEmbed = () => {
    const cleaned = customEmbedInput.trim();
    if (!/^https?:\/\//i.test(cleaned)) {
      setError('Embed URL must start with http:// or https://');
      return;
    }
    setError(null);
    if (!embedUrls.includes(cleaned)) {
      setEmbedUrls((prev) => [...prev, cleaned].slice(0, 10));
    }
    setCustomEmbedInput('');
  };

  const handleImageFile = async (file: File) => {
    setError(null);
    setUploadingImage(true);
    try {
      const uploadedUrl = await uploadPostImageToAdminDrive(file);
      setImageUrl(uploadedUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Photo upload failed.');
    } finally {
      setUploadingImage(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setError('Please enter a post title.');
      return;
    }
    setError(null);
    setSaving(true);
    try {
      const cleanedContent = isRichContentEmpty(content)
        ? ''
        : isRichHtml(content)
        ? sanitizeRichHtml(content)
        : content.trim();
      if (cleanedContent.length > 95000) {
        setError('Post content is too long. Please shorten it.');
        setSaving(false);
        return;
      }

      const now = new Date().toISOString();
      const post: WorshipPost = {
        id: initialPost?.id || crypto.randomUUID(),
        title: title.trim(),
        content: cleanedContent,
        imageUrl: normalizeImageInput(imageUrl),
        embedUrls: embedUrls.filter((u) => /^https?:\/\//i.test(u)).slice(0, 10),
        date,
        time,
        visible,
        driveDocId: initialPost?.driveDocId,
        createdAt: initialPost?.createdAt || now,
        updatedAt: now,
      };
      await onSavePost(post);
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save post.');
    } finally {
      setSaving(false);
    }
  };

  const previewUrl = normalizeImageInput(imageUrl);
  const extraManualEmbeds = embedUrls.filter((u) => !detectedLinks.includes(u));

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="post-editor-title"
    >
      <div className="modal-card post-editor-card">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <ImageIcon size={19} className="accent-icon" />
            <h2 id="post-editor-title">
              {initialPost ? 'Edit Post' : 'Create New Post'}
            </h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close post editor"
          >
            <X size={18} />
          </button>
        </div>

        {error && <div className="status-banner status-banner--error">{error}</div>}

        <form onSubmit={handleSubmit} className="modal-form">
          <label className="field-block">
            <span className="field-label">Post Title</span>
            <input
              type="text"
              className="field-input field-input--wide-title"
              placeholder="Enter post title"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              required
            />
          </label>

          <div className="field-block">
            <span className="field-label">
              Photo (Upload Image or Paste Image / YouTube Link)
            </span>
            <div className="inline-add-row">
              <input
                type="text"
                className="field-input"
                placeholder="Paste image URL or YouTube link..."
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
              />
              <input
                ref={fileRef}
                type="file"
                accept="image/*"
                className="sr-only"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) void handleImageFile(f);
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                className="btn-secondary btn-sm"
                disabled={uploadingImage}
                onClick={() => fileRef.current?.click()}
              >
                <Upload size={15} /> {uploadingImage ? 'Uploading...' : 'Upload'}
              </button>
            </div>
            {previewUrl && (
              <div className="post-preview-thumb">
                <img src={previewUrl} alt="Post preview" />
                <button
                  type="button"
                  className="icon-btn post-preview-clear"
                  title="Remove photo"
                  onClick={() => setImageUrl('')}
                >
                  <X size={14} />
                </button>
              </div>
            )}
          </div>

          <div className="grid-3">
            <label className="field-block">
              <span className="field-label">Date</span>
              <input
                type="date"
                className="field-input"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
              />
            </label>

            <label className="field-block">
              <span className="field-label">Time</span>
              <input
                type="time"
                className="field-input"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                required
              />
            </label>

            <div className="field-block">
              <span className="field-label">Visibility</span>
              <button
                type="button"
                className={`visibility-toggle ${
                  visible ? 'visibility-toggle--show' : 'visibility-toggle--hide'
                }`}
                onClick={() => setVisible((v) => !v)}
              >
                {visible ? (
                  <>
                    <Eye size={15} /> Show (Public)
                  </>
                ) : (
                  <>
                    <EyeOff size={15} /> Hidden
                  </>
                )}
              </button>
            </div>
          </div>

          <div className="field-block">
            <span className="field-label">
              Post Content (Select text to format • Links become clickable automatically)
            </span>
            <RichTextEditor
              initialHtml={initialEditorHtml}
              placeholder="Write full post content or paste links (https://...)..."
              onChange={setContent}
            />
          </div>

          {/* Detected Links & Embed Options */}
          <div className="embed-options-panel">
            <div className="label-row">
              <span className="field-label title-with-icon">
                <Code2 size={14} /> Embed Links Option
              </span>
              <span className="drawer-sub">
                Choose which links embed inline on the post page
              </span>
            </div>

            {detectedLinks.length > 0 && (
              <div className="detected-links-list">
                {detectedLinks.map((url) => {
                  const isEmbedded = embedUrls.includes(url);
                  const info = toEmbedInfo(url);
                  return (
                    <div key={url} className="detected-link-row">
                      <div className="detected-link-meta">
                        <Link2 size={13} className="accent-icon" />
                        <span className="detected-link-url" title={url}>
                          {url}
                        </span>
                        <span className="meta-pill">{info.label}</span>
                      </div>
                      <button
                        type="button"
                        className={`btn-xs ${
                          isEmbedded ? 'btn-primary' : 'btn-secondary'
                        }`}
                        onClick={() => toggleEmbedUrl(url)}
                      >
                        <Code2 size={12} />
                        {isEmbedded ? 'Embedded' : 'Embed'}
                      </button>
                    </div>
                  );
                })}
              </div>
            )}

            <div className="inline-add-row">
              <input
                type="url"
                className="field-input"
                placeholder="Or paste a link to embed (YouTube, Drive, or webpage URL)..."
                value={customEmbedInput}
                onChange={(e) => setCustomEmbedInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleAddCustomEmbed();
                  }
                }}
              />
              <button
                type="button"
                className="btn-secondary btn-sm"
                onClick={handleAddCustomEmbed}
              >
                <Plus size={14} /> Embed
              </button>
            </div>

            {extraManualEmbeds.length > 0 && (
              <div className="detected-links-list">
                {extraManualEmbeds.map((url) => (
                  <div key={url} className="detected-link-row">
                    <div className="detected-link-meta">
                      <Code2 size={13} className="accent-icon" />
                      <span className="detected-link-url" title={url}>
                        {url}
                      </span>
                    </div>
                    <button
                      type="button"
                      className="icon-btn icon-btn--danger"
                      title="Remove embed"
                      onClick={() => toggleEmbedUrl(url)}
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Cancel
            </button>
            <button
              type="submit"
              className="btn-primary"
              disabled={saving || uploadingImage}
            >
              {saving ? 'Publishing...' : initialPost ? 'Update Post' : 'Publish Post'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
