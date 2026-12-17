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

        <div className="post-full-content">
          {post.content || 'No additional content.'}
        </div>
      </div>
    </article>
  );
}
