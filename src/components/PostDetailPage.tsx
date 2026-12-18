import {
  ArrowLeft,
  Calendar,
  Clock,
  Eye,
  EyeOff,
  Pencil,
  Trash2,
} from 'lucide-react';
import type { WorshipPost } from '../types/diary';
import { formatReadableDate } from '../utils/format';
import { toEmbedInfo } from '../utils/links';
import { htmlToPlainText, renderPostContentHtml } from '../utils/richText';

interface PostDetailPageProps {
  post: WorshipPost;
  isAdmin: boolean;
  onBack: () => void;
  onEdit: (post: WorshipPost) => void;
  onToggleVisible: (post: WorshipPost) => void;
  onDelete: (post: WorshipPost) => void;
}

export function PostDetailPage({
  post,
  isAdmin,
  onBack,
  onEdit,
  onToggleVisible,
  onDelete,
}: PostDetailPageProps) {
  const hasContent = htmlToPlainText(post.content || '').trim() !== '';
  const rendered = renderPostContentHtml(post.content || '');
  const embeds = (post.embedUrls || []).map(toEmbedInfo);

  return (
    <article className="post-full-page">
      <div className="post-full-topbar">
        <button type="button" className="btn-secondary" onClick={onBack}>
          <ArrowLeft size={16} /> Back
        </button>

        {isAdmin && (
          <div className="post-admin-actions">
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={() => onToggleVisible(post)}
            >
              {post.visible ? <EyeOff size={14} /> : <Eye size={14} />}
              {post.visible ? 'Hide' : 'Show'}
            </button>
            <button
              type="button"
              className="btn-secondary btn-xs"
              onClick={() => onEdit(post)}
            >
              <Pencil size={14} /> Edit
            </button>
            <button
              type="button"
              className="btn-secondary btn-xs btn-danger-outline"
              onClick={() => onDelete(post)}
            >
              <Trash2 size={14} /> Delete
            </button>
          </div>
        )}
      </div>

      {post.imageUrl && (
        <div className="post-full-hero">
          <img src={post.imageUrl} alt={post.title} />
        </div>
      )}

      <div className="post-full-body">
        <div className="post-full-meta">
          <span className="entry-date">
            <Calendar size={13} /> {formatReadableDate(post.date)}
          </span>
          {post.time && (
            <span className="entry-date">
              <Clock size={13} /> {post.time}
            </span>
          )}
          {!post.visible && <span className="hidden-badge">Hidden</span>}
        </div>

        <h2 className="post-full-title">{post.title}</h2>

        {hasContent ? (
          <div
            className={`post-full-content${rendered.rich ? ' post-rich-content' : ''}`}
            dangerouslySetInnerHTML={{ __html: rendered.html }}
          />
        ) : (
          <div className="post-full-content">No additional content.</div>
        )}

        {embeds.length > 0 && (
          <div className="post-embeds-section">
            {embeds.map((item) => (
              <div key={item.originalUrl} className="post-embed-card">
                <div className="post-embed-frame-wrap">
                  <iframe
                    src={item.embedUrl}
                    title={item.label}
                    loading="lazy"
                    allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share"
                    allowFullScreen
                    sandbox="allow-scripts allow-same-origin allow-presentation allow-popups"
                  />
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </article>
  );
}
