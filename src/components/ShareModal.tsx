import { useState } from 'react';
import { Check, Copy, Link2, Mail, Send, Share2, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  createOrUpdateShareLink,
  shareEntryWithEmails,
} from '../services/firebase';
import type { WorshipDiaryEntry } from '../types/diary';

interface ShareModalProps {
  open: boolean;
  user: User | null;
  entry: WorshipDiaryEntry;
  onClose: () => void;
  onRequireAuth: () => void;
  onToast: (message: string) => void;
}

export function ShareModal({
  open,
  user,
  entry,
  onClose,
  onRequireAuth,
  onToast,
}: ShareModalProps) {
  const [shareUrl, setShareUrl] = useState<string>('');
  const [copied, setCopied] = useState(false);
  const [linkBusy, setLinkBusy] = useState(false);

  const [gmailInput, setGmailInput] = useState('');
  const [gmailBusy, setGmailBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sentNote, setSentNote] = useState<string | null>(null);

  if (!open) return null;

  const handleGenerateLink = async () => {
    if (!user) {
      onRequireAuth();
      return;
    }
    setError(null);
    setLinkBusy(true);
    try {
      const linkId = await createOrUpdateShareLink(user, entry);
      const url = `${window.location.origin}/?share=${encodeURIComponent(linkId)}`;
      setShareUrl(url);
      await navigator.clipboard.writeText(url).catch(() => undefined);
      setCopied(true);
      setTimeout(() => setCopied(false), 2500);
      onToast('Share link copied');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create share link.');
    } finally {
      setLinkBusy(false);
    }
  };

  const handleShareGmail = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    setError(null);
    setSentNote(null);
    setGmailBusy(true);
    try {
      const emails = gmailInput.split(/[\n,;]+/);
      const count = await shareEntryWithEmails(user, entry, emails);
      setGmailInput('');
      setSentNote(
        `Shared with ${count} Gmail ${count === 1 ? 'account' : 'accounts'}. They will see it under "Shared" in Worship.`
      );
      onToast('Shared via Gmail');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to share via Gmail.');
    } finally {
      setGmailBusy(false);
    }
  };

  return (
    <div className="modal-backdrop" role="dialog" aria-modal="true" aria-labelledby="share-modal-title">
      <div className="modal-card">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <Share2 size={19} className="accent-icon" />
            <h2 id="share-modal-title">Share Worship Diary</h2>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onClose}
            aria-label="Close share dialog"
          >
            <X size={18} />
          </button>
        </div>

        <p className="modal-subtitle">
          Share <strong>{entry.sermonTitle || entry.classification || 'this entry'}</strong> via
          a direct link or send it straight to another person&apos;s Gmail inside the app.
        </p>

        {!user && (
          <div className="status-banner status-banner--error">
            <span>Sign in first to share entries.</span>
            <button type="button" className="btn-link" onClick={onRequireAuth}>
              Sign In
            </button>
          </div>
        )}

        {error && <div className="status-banner status-banner--error">{error}</div>}
        {sentNote && <div className="status-banner status-banner--success">{sentNote}</div>}

        {/* Option 1: Share Link */}
        <div className="share-box">
          <div className="label-row">
            <span className="field-label title-with-icon">
              <Link2 size={14} /> Share Link
            </span>
          </div>
          <div className="inline-add-row">
            <input
              type="text"
              className="field-input"
              readOnly
              placeholder="Click Generate Link to create shareable URL"
              value={shareUrl}
            />
            <button
              type="button"
              className="btn-primary btn-sm"
              disabled={linkBusy}
              onClick={() => void handleGenerateLink()}
            >
              {copied ? (
                <>
                  <Check size={14} /> Copied
                </>
              ) : shareUrl ? (
                <>
                  <Copy size={14} /> Copy Link
                </>
              ) : linkBusy ? (
                'Creating...'
              ) : (
                'Generate Link'
              )}
            </button>
          </div>
        </div>

        <hr className="section-divider" />

        {/* Option 2: Share Gmail */}
        <form onSubmit={handleShareGmail} className="stack-gap">
          <label className="field-block">
            <span className="field-label title-with-icon">
              <Mail size={14} /> Share to Gmail
            </span>
            <input
              type="text"
              className="field-input"
              placeholder="Enter recipient Gmail (e.g. friend@gmail.com)"
              value={gmailInput}
              onChange={(e) => setGmailInput(e.target.value)}
              required
            />
          </label>
          <div className="modal-actions">
            <button type="button" className="btn-secondary" onClick={onClose}>
              Close
            </button>
            <button type="submit" className="btn-primary" disabled={gmailBusy}>
              <Send size={14} /> {gmailBusy ? 'Sharing...' : 'Share to Gmail'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
