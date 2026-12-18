import { ArrowRight, Bell, Calendar, Clock, X } from 'lucide-react';
import type { WorshipPost } from '../types/diary';
import { formatReadableDate } from '../utils/format';
import { htmlToPlainText } from '../utils/richText';
import { PrayerHandsIcon } from './PrayerHandsIcon';

interface NewPostsPopupModalProps {
  open: boolean;
  posts: WorshipPost[];
  onOpenPost: (postId: string) => void;
  onDismiss: () => void;
}

export function NewPostsPopupModal({
  open,
  posts,
  onOpenPost,
  onDismiss,
}: NewPostsPopupModalProps) {
  if (!open || posts.length === 0) return null;

  return (
    <div
      className="modal-backdrop"
      role="dialog"
      aria-modal="true"
      aria-labelledby="new-posts-modal-title"
    >
      <div className="modal-card new-posts-modal">
        <div className="modal-header">
          <div className="modal-title-wrap">
            <div className="brand-mark">
              <Bell size={19} />
            </div>
            <div>
              <div className="new-posts-heading-row">
                <h2 id="new-posts-modal-title">New Worship Posts</h2>
                <span className="new-count-badge">{posts.length} New</span>
              </div>
              <p className="drawer-sub">Latest announcements & upcoming updates</p>
            </div>
          </div>
          <button
            type="button"
            className="icon-btn"
            onClick={onDismiss}
            aria-label="Close new posts popup"
          >
            <X size={18} />
          </button>
        </div>

        <div className="new-posts-list">
          {posts.map((post) => (
            <button
              key={post.id}
              type="button"
              className="new-post-item"
              onClick={() => onOpenPost(post.id)}
            >
              <div className="new-post-thumb">
                {post.imageUrl ? (
                  <img src={post.imageUrl} alt={post.title} />
                ) : (
                  <div className="new-post-thumb-fallback">
                    <PrayerHandsIcon size={20} />
                  </div>
                )}
              </div>

              <div className="new-post-meta">
                <div className="new-post-title">{post.title}</div>
                <div className="new-post-datetime">
                  <span>
                    <Calendar size={11} /> {formatReadableDate(post.date)}
                  </span>
                  {post.time && (
                    <span>
                      <Clock size={11} /> {post.time}
                    </span>
                  )}
                </div>
                {post.content && (
                  <div className="new-post-snippet">
                    {htmlToPlainText(post.content)}
                  </div>
                )}
              </div>

              <ArrowRight size={16} className="new-post-arrow" />
            </button>
          ))}
        </div>

        <div className="modal-actions new-posts-footer">
          <button type="button" className="btn-primary" onClick={onDismiss}>
            Got it
          </button>
        </div>
      </div>
    </div>
  );
}
