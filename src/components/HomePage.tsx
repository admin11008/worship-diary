import { useMemo, useState } from 'react';
import {
  ArrowRight,
  BookOpen,
  Calendar,
  Clock,
  Download,
  Eye,
  EyeOff,
  FilePlus2,
  History,
  Inbox,
  Pencil,
  Plus,
  Settings as SettingsIcon,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { WorshipDiaryEntry, WorshipPost } from '../types/diary';
import { formatReadableDate } from '../utils/format';
import { PostDetailPage } from './PostDetailPage';
import { PrayerHandsIcon } from './PrayerHandsIcon';

interface HomePageProps {
  user: User | null;
  isAdmin: boolean;
  posts: WorshipPost[];
  selectedPostId: string | null;
  entries: WorshipDiaryEntry[];
  sharedCount: number;
  isInstalled: boolean;
  onSelectPost: (postId: string | null) => void;
  onCreatePost: () => void;
  onEditPost: (post: WorshipPost) => void;
  onTogglePostVisible: (post: WorshipPost) => void;
  onDeletePost: (post: WorshipPost) => void;
  onOpenDiaryNew: () => void;
  onOpenDiaryTab: () => void;
  onOpenShared: () => void;
  onSelectEntry: (entry: WorshipDiaryEntry) => void;
  onOpenSettings: () => void;
  onTriggerInstall: () => void;
}

function getPostTimestamp(post: WorshipPost): number {
  const datePart = post.date || '1970-01-01';
  const timePart = post.time || '00:00';
  const parsed = Date.parse(`${datePart}T${timePart}:00`);
  return Number.isNaN(parsed) ? 0 : parsed;
}

function getCurrentLocalDateTimeKey(): string {
  const now = new Date();
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const hh = String(now.getHours()).padStart(2, '0');
  const min = String(now.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}T${hh}:${min}`;
}

export function HomePage({
  user,
  isAdmin,
  posts,
  selectedPostId,
  entries,
  sharedCount,
  isInstalled,
  onSelectPost,
  onCreatePost,
  onEditPost,
  onTogglePostVisible,
  onDeletePost,
  onOpenDiaryNew,
  onOpenDiaryTab,
  onOpenShared,
  onSelectEntry,
  onOpenSettings,
  onTriggerInstall,
}: HomePageProps) {
  const [postFilter, setPostFilter] = useState<'upcoming' | 'passed'>('upcoming');

  const visiblePosts = useMemo(
    () => posts.filter((p) => isAdmin || p.visible),
    [posts, isAdmin]
  );

  const nowKey = getCurrentLocalDateTimeKey();

  const { upcomingPosts, passedPosts } = useMemo(() => {
    const upcoming: WorshipPost[] = [];
    const passed: WorshipPost[] = [];
    for (const p of visiblePosts) {
      const key = `${p.date || '0000-00-00'}T${p.time || '00:00'}`;
      if (key >= nowKey) {
        upcoming.push(p);
      } else {
        passed.push(p);
      }
    }
    // Upcoming: soonest upcoming date & time on top
    upcoming.sort((a, b) => getPostTimestamp(a) - getPostTimestamp(b));
    // Passed: most recently passed on top
    passed.sort((a, b) => getPostTimestamp(b) - getPostTimestamp(a));
    return { upcomingPosts: upcoming, passedPosts: passed };
  }, [visiblePosts, nowKey]);

  const activePost = useMemo(
    () => (selectedPostId ? visiblePosts.find((p) => p.id === selectedPostId) || null : null),
    [selectedPostId, visiblePosts]
  );

  if (activePost) {
    return (
      <PostDetailPage
        post={activePost}
        isAdmin={isAdmin}
        onBack={() => onSelectPost(null)}
        onEdit={onEditPost}
        onToggleVisible={onTogglePostVisible}
        onDelete={(post) => {
          onDeletePost(post);
          onSelectPost(null);
        }}
      />
    );
  }

  const displayedPosts = postFilter === 'upcoming' ? upcomingPosts : passedPosts;

  const recentEntries = [...entries]
    .sort(
      (a, b) =>
        (b.date || '').localeCompare(a.date || '') ||
        b.updatedAt.localeCompare(a.updatedAt)
    )
    .slice(0, 5);

  const greetingName = user?.displayName || user?.email?.split('@')[0] || 'Friend';

  return (
    <div className="home-wrap">
      {/* Posts Section RIGHT AT THE TOP of Home */}
      <section className="card-panel posts-top-panel">
        <div className="card-panel-header">
          <div>
            <h3>Worship Posts</h3>
            <p className="card-panel-sub">
              {postFilter === 'upcoming'
                ? 'Upcoming updates & schedules'
                : 'Passed posts archive'}
            </p>
          </div>

          <div className="posts-header-actions">
            <div className="posts-filter-pills">
              <button
                type="button"
                className={`scope-pill scope-pill--sm ${
                  postFilter === 'upcoming' ? 'scope-pill--active' : ''
                }`}
                onClick={() => setPostFilter('upcoming')}
              >
                Upcoming ({upcomingPosts.length})
              </button>
              <button
                type="button"
                className={`scope-pill scope-pill--sm ${
                  postFilter === 'passed' ? 'scope-pill--active' : ''
                }`}
                onClick={() => setPostFilter('passed')}
              >
                <History size={13} /> Passed Posts ({passedPosts.length})
              </button>
            </div>

            {isAdmin && (
              <button
                type="button"
                className="btn-primary btn-xs"
                onClick={onCreatePost}
              >
                <Plus size={14} /> New Post
              </button>
            )}
          </div>
        </div>

        {displayedPosts.length === 0 ? (
          <div className="empty-state-box">
            <Sparkles size={20} className="accent-icon" />
            <p>
              {postFilter === 'upcoming'
                ? 'No upcoming posts right now.'
                : 'No passed posts yet.'}
            </p>
            {postFilter === 'upcoming' && passedPosts.length > 0 && (
              <button
                type="button"
                className="btn-secondary btn-xs"
                onClick={() => setPostFilter('passed')}
              >
                View Passed Posts ({passedPosts.length})
              </button>
            )}
          </div>
        ) : (
          <div className="yt-posts-grid">
            {displayedPosts.map((post) => (
              <div key={post.id} className="yt-post-card">
                <button
                  type="button"
                  className="yt-post-click"
                  onClick={() => onSelectPost(post.id)}
                >
                  <div className="yt-thumb-wrap">
                    {post.imageUrl ? (
                      <img src={post.imageUrl} alt={post.title} loading="lazy" />
                    ) : (
                      <div className="yt-thumb-fallback">
                        <PrayerHandsIcon size={34} />
                      </div>
                    )}
                    <div className="yt-thumb-datetime">
                      <span>
                        <Calendar size={11} /> {formatReadableDate(post.date)}
                      </span>
                      {post.time && (
                        <span>
                          <Clock size={11} /> {post.time}
                        </span>
                      )}
                    </div>
                    {!post.visible && <span className="yt-hidden-chip">Hidden</span>}
                  </div>
                  <div className="yt-post-title">{post.title}</div>
                </button>

                {isAdmin && (
                  <div className="yt-admin-bar">
                    <button
                      type="button"
                      className="btn-link-sm"
                      onClick={() => onTogglePostVisible(post)}
                    >
                      {post.visible ? <EyeOff size={13} /> : <Eye size={13} />}
                      {post.visible ? 'Hide' : 'Show'}
                    </button>
                    <button
                      type="button"
                      className="btn-link-sm"
                      onClick={() => onEditPost(post)}
                    >
                      <Pencil size={13} /> Edit
                    </button>
                    <button
                      type="button"
                      className="btn-link-danger"
                      onClick={() => onDeletePost(post)}
                    >
                      <Trash2 size={13} /> Delete
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Welcome Hero Card */}
      <section className="hero-card">
        <div className="hero-top">
          <div className="hero-icon-badge">
            <PrayerHandsIcon size={28} />
          </div>
          <div>
            <span className="hero-eyebrow">Worship Companion</span>
            <h2 className="hero-title">Welcome, {greetingName}</h2>
            <p className="hero-sub">
              Record service logs, songs, sermon notes, announcements, and audio in your Worship Diary.
            </p>
          </div>
        </div>

        <div className="hero-actions">
          <button type="button" className="btn-primary" onClick={onOpenDiaryNew}>
            <FilePlus2 size={16} /> New Diary Entry
          </button>

          <button type="button" className="btn-secondary" onClick={onOpenDiaryTab}>
            <BookOpen size={16} /> Open Diary
          </button>

          {!isInstalled && (
            <button type="button" className="btn-secondary" onClick={onTriggerInstall}>
              <Download size={16} /> Install App
            </button>
          )}
        </div>
      </section>

      {/* Summary Stats */}
      <section className="stats-grid">
        <div className="stat-card">
          <div className="stat-label">Saved Diary Entries</div>
          <div className="stat-value">{entries.length}</div>
          <div className="stat-note">Live synced to your account</div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Latest Sermon</div>
          <div className="stat-value stat-value--text">
            {recentEntries[0]?.sermonTitle || 'No sermon recorded yet'}
          </div>
          <div className="stat-note">
            {recentEntries[0]
              ? formatReadableDate(recentEntries[0].date)
              : 'Tap New Diary Entry to begin'}
          </div>
        </div>

        <div className="stat-card">
          <div className="stat-label">Shared With Me</div>
          <div className="stat-value">{sharedCount}</div>
          <div className="stat-note">
            {user ? `Inbox for ${user.email}` : 'Shared entries inbox'}
          </div>
        </div>
      </section>

      {/* Recent Diary Records */}
      <section className="card-panel">
        <div className="card-panel-header">
          <div>
            <h3>Recent Worship Diary</h3>
            <p className="card-panel-sub">Tap any service record to view or edit in Diary</p>
          </div>
          <button type="button" className="btn-link" onClick={onOpenDiaryTab}>
            Go to Diary <ArrowRight size={14} />
          </button>
        </div>

        {recentEntries.length === 0 ? (
          <div className="empty-state-box">
            <Sparkles size={20} className="accent-icon" />
            <p>Your Worship Diary is ready for its first entry.</p>
            <button
              type="button"
              className="btn-primary btn-xs"
              onClick={onOpenDiaryNew}
            >
              Create First Entry
            </button>
          </div>
        ) : (
          <div className="recent-list">
            {recentEntries.map((entry) => (
              <button
                key={entry.id}
                type="button"
                className="recent-row"
                onClick={() => onSelectEntry(entry)}
              >
                <div className="recent-row-main">
                  <div className="recent-row-badges">
                    <span className="entry-badge">
                      {entry.classification || 'Service'}
                    </span>
                    <span className="entry-date">
                      <Calendar size={12} /> {formatReadableDate(entry.date)}
                    </span>
                  </div>
                  <div className="recent-row-title">
                    {entry.sermonTitle || 'Untitled Sermon'}
                  </div>
                  <div className="recent-row-sub">
                    {[
                      entry.writer && `Writer: ${entry.writer}`,
                      entry.presider && `Presider: ${entry.presider}`,
                      entry.overseer && `Leader: ${entry.overseer}`,
                    ]
                      .filter(Boolean)
                      .join(' • ') || 'Tap to open details'}
                  </div>
                </div>
                <ArrowRight size={16} className="recent-arrow" />
              </button>
            ))}
          </div>
        )}
      </section>

      {/* Quick Links */}
      <section className="quick-links-grid">
        <button type="button" className="quick-tile" onClick={onOpenSettings}>
          <SettingsIcon size={18} className="accent-icon" />
          <div>
            <div className="quick-tile-title">Account & Settings</div>
            <div className="quick-tile-sub">Name, password change, app install</div>
          </div>
        </button>

        <button type="button" className="quick-tile" onClick={onOpenShared}>
          <Inbox size={18} className="accent-icon" />
          <div>
            <div className="quick-tile-title">Shared Worship Entries</div>
            <div className="quick-tile-sub">View entries shared with your Gmail</div>
          </div>
        </button>
      </section>
    </div>
  );
}
