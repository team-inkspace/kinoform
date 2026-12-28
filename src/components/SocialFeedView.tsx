import React, { useMemo, useState } from 'react';
import {
  Heart,
  MessageCircle,
  Repeat2,
  Bookmark,
  Image as ImageIcon,
  BarChart2,
  MapPin,
  Music2,
  Trash2,
  Send,
  Share2,
  X,
  BadgeCheck,
  Loader2,
  UserPlus,
  UserCheck,
  Eye,
} from 'lucide-react';
import { SocialPost, StoryItem, UserProfile, SoundTrack, FollowSuggestion } from '../types';
import { StoriesBar } from './StoriesBar';
import { SoundLibrary } from './SoundPickerModal';
import { FollowSuggestions } from './FollowSuggestions';
import { formatRelativeDate } from '../lib/format';

interface SocialFeedViewProps {
  posts: SocialPost[];
  stories: StoryItem[];
  profile: UserProfile | null;
  following: string[];
  suggestions?: FollowSuggestion[];
  savedSounds: SoundTrack[];
  onSavedSoundsChange: (sounds: SoundTrack[]) => void;
  onToggleFollow: (targetId: string) => void;
  onPostCreated: (post: SocialPost) => void;
  onPostUpdated: (post: SocialPost) => void;
  onPostDeleted: (id: string) => void;
  onStoryCreated: (story: StoryItem) => void;
  onStoryDeleted: (id: string) => void;
  onMessageUser: (name: string, handle: string, id: string, avatar?: string, initialText?: string) => void;
}

const POST_FILTERS = ['For you', 'Following', 'Photos & Video', 'Polls', 'Bookmarks'] as const;

export function SocialFeedView({
  posts,
  stories,
  profile,
  following,
  suggestions = [],
  savedSounds,
  onSavedSoundsChange,
  onToggleFollow,
  onPostCreated,
  onPostUpdated,
  onPostDeleted,
  onStoryCreated,
  onStoryDeleted,
  onMessageUser,
}: SocialFeedViewProps) {
  const [feedTab, setFeedTab] = useState<(typeof POST_FILTERS)[number]>('For you');
  const [body, setBody] = useState('');
  const [mediaUrl, setMediaUrl] = useState('');
  const [mediaType, setMediaType] = useState<'image' | 'video'>('image');
  const [uploading, setUploading] = useState(false);
  const [showPoll, setShowPoll] = useState(false);
  const [pollDraft, setPollDraft] = useState(['', '']);
  const [location, setLocation] = useState('');
  const [showLocation, setShowLocation] = useState(false);
  const [sound, setSound] = useState<SoundTrack | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [posting, setPosting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [expandedReplies, setExpandedReplies] = useState<Record<string, boolean>>({});
  const [replyDrafts, setReplyDrafts] = useState<Record<string, string>>({});
  const [tagFilter, setTagFilter] = useState<string | null>(null);

  // Pop-up modal states (Post Detail Pop-up & Repost/Quote Pop-up)
  const [viewingPostId, setViewingPostId] = useState<string | null>(null);
  const [repostModalPost, setRepostModalPost] = useState<SocialPost | null>(null);
  const [quoteText, setQuoteText] = useState('');
  const [reposting, setReposting] = useState(false);

  const myId = profile?.id || 'u-local-creator';
  const viewingPost = viewingPostId ? posts.find((p) => p.id === viewingPostId) || null : null;

  const trendingTags = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const p of posts) {
      for (const t of p.hashtags || []) counts[t] = (counts[t] || 0) + 1;
    }
    return Object.entries(counts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 6);
  }, [posts]);

  const filteredPosts = useMemo(() => {
    let list = [...posts];
    if (tagFilter) list = list.filter((p) => (p.hashtags || []).includes(tagFilter));
    if (feedTab === 'Following') list = list.filter((p) => p.ownerId === myId || following.includes(p.ownerId));
    else if (feedTab === 'Photos & Video') list = list.filter((p) => Boolean(p.mediaUrl));
    else if (feedTab === 'Polls') list = list.filter((p) => Boolean(p.pollOptions?.length));
    else if (feedTab === 'Bookmarks') list = list.filter((p) => p.bookmarkedBy?.includes(myId));
    return list;
  }, [posts, feedTab, tagFilter, myId, following]);

  const handleUpload = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/media', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      setMediaUrl(data.url);
      setMediaType(file.type.startsWith('video/') ? 'video' : 'image');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handlePublish = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setPosting(true);
    try {
      const res = await fetch('/api/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId: myId,
          authorName: profile?.displayName || 'Creator',
          authorHandle: profile ? `@${profile.username}` : '@creator',
          authorAvatar: profile?.avatarUrl || '',
          verified: profile?.role === 'admin',
          body: body.trim(),
          mediaUrl: mediaUrl || undefined,
          mediaType: mediaUrl ? mediaType : undefined,
          sound,
          pollOptions: showPoll ? pollDraft.map((s) => s.trim()).filter(Boolean) : undefined,
          location: showLocation ? location.trim() : undefined,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not publish post.');
      onPostCreated(data);
      setBody('');
      setMediaUrl('');
      setSound(null);
      setShowPoll(false);
      setPollDraft(['', '']);
      setShowLocation(false);
      setLocation('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setPosting(false);
    }
  };

  const toggleAction = async (postId: string, action: 'like' | 'bookmark') => {
    const res = await fetch(`/api/posts/${postId}/${action}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: myId }),
    });
    if (res.ok) onPostUpdated(await res.json());
  };

  const handleRepostSubmit = async (target: SocialPost, withQuote: boolean) => {
    setReposting(true);
    try {
      const res = await fetch(`/api/posts/${target.id}/repost`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          userId: myId,
          authorName: profile?.displayName || 'Creator',
          authorHandle: profile ? `@${profile.username}` : '@creator',
          authorAvatar: profile?.avatarUrl || '',
          quoteText: withQuote ? quoteText.trim() : '',
          createEntry: true,
        }),
      });
      if (res.ok) {
        const data = await res.json();
        if (data.post) onPostUpdated(data.post);
        if (data.repost) onPostCreated(data.repost);
        setRepostModalPost(null);
        setQuoteText('');
      }
    } finally {
      setReposting(false);
    }
  };

  const submitVote = async (postId: string, optionId: string) => {
    const res = await fetch(`/api/posts/${postId}/vote`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ userId: myId, optionId }),
    });
    if (res.ok) onPostUpdated(await res.json());
  };

  const submitReply = async (postId: string) => {
    const text = (replyDrafts[postId] || '').trim();
    if (!text) return;
    const res = await fetch(`/api/posts/${postId}/reply`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        authorId: myId,
        authorName: profile?.displayName || 'Creator',
        authorHandle: profile ? `@${profile.username}` : '@creator',
        authorAvatar: profile?.avatarUrl || '',
        body: text,
      }),
    });
    if (res.ok) {
      onPostUpdated(await res.json());
      setReplyDrafts((prev) => ({ ...prev, [postId]: '' }));
    }
  };

  const renderQuotedCard = (quotedId?: string) => {
    if (!quotedId) return null;
    const orig = posts.find((x) => x.id === quotedId);
    if (!orig) {
      return (
        <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3 text-xs text-[var(--text-muted)]">
          Original post is no longer available.
        </div>
      );
    }
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          setViewingPostId(orig.id);
        }}
        className="w-full text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)]/70 hover:bg-[var(--surface-hover)] p-3.5 space-y-2 transition-colors"
      >
        <div className="flex items-center gap-2 text-xs">
          <div className="h-5 w-5 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] flex items-center justify-center text-[10px] font-semibold shrink-0">
            {orig.authorName.slice(0, 1).toUpperCase()}
          </div>
          <span className="font-semibold truncate">{orig.authorName}</span>
          <span className="text-[var(--text-muted)] truncate">{orig.authorHandle}</span>
          <span className="text-[var(--text-muted)] ml-auto shrink-0">{formatRelativeDate(orig.createdAt)}</span>
        </div>
        {orig.body && <p className="text-xs leading-relaxed line-clamp-3 break-words">{orig.body}</p>}
        {orig.mediaUrl && (
          <div className="rounded-lg overflow-hidden border border-[var(--border-hairline)] bg-black max-h-52">
            {orig.mediaType === 'video' ? (
              <video src={orig.mediaUrl} className="w-full max-h-52 object-cover" />
            ) : (
              <img src={orig.mediaUrl} alt="" className="w-full max-h-52 object-cover" />
            )}
          </div>
        )}
      </button>
    );
  };

  return (
    <div className="max-w-5xl mx-auto grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_280px] gap-6 pb-16">
      <div className="space-y-5 min-w-0">
        {/* Stories Strip (only people you follow/subscribe + your own stories) */}
        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-2">
          <StoriesBar
            stories={stories}
            profile={profile}
            savedSounds={savedSounds}
            onSavedSoundsChange={onSavedSoundsChange}
            onStoryCreated={onStoryCreated}
            onStoryDeleted={onStoryDeleted}
            onReplyToAuthor={(st, text) =>
              onMessageUser(st.authorName, st.authorHandle, st.ownerId, st.authorAvatar, `Story reply: ${text}`)
            }
          />
          {following.length === 0 && stories.length === 0 && (
            <p className="text-[11px] text-[var(--text-muted)]">
              Stories are private to followers &amp; subscribers. Follow creators below to see their 24h stories here.
            </p>
          )}
        </section>

        {/* Unified Composer */}
        <form
          onSubmit={handlePublish}
          className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-3"
        >
          <div className="flex gap-3">
            <div className="h-9 w-9 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] overflow-hidden flex items-center justify-center shrink-0 text-xs font-semibold">
              {profile?.avatarUrl ? (
                <img src={profile.avatarUrl} alt="" className="h-full w-full object-cover" />
              ) : (
                (profile?.displayName || 'U').slice(0, 1).toUpperCase()
              )}
            </div>
            <textarea
              value={body}
              onChange={(e) => setBody(e.target.value)}
              rows={2}
              maxLength={1200}
              placeholder="Share an update, photo, thread, or poll... use #hashtags"
              className="flex-1 min-w-0 bg-transparent text-sm resize-none focus:outline-none placeholder:text-[var(--text-muted)] pt-1"
            />
          </div>

          {error && <div className="text-xs text-[var(--text-secondary)]">{error}</div>}

          {mediaUrl && (
            <div className="relative rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-black max-h-[380px]">
              {mediaType === 'video' ? (
                <video src={mediaUrl} controls className="w-full max-h-[380px] object-contain" />
              ) : (
                <img src={mediaUrl} alt="" className="w-full max-h-[380px] object-cover" />
              )}
              <button
                type="button"
                onClick={() => setMediaUrl('')}
                className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/75 text-white flex items-center justify-center"
                aria-label="Remove attachment"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {showPoll && (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3 space-y-2 text-xs">
              <div className="flex items-center justify-between font-medium">
                <span>Poll options</span>
                <button type="button" onClick={() => setShowPoll(false)} className="text-[var(--text-muted)]">
                  Remove
                </button>
              </div>
              {pollDraft.map((opt, idx) => (
                <input
                  key={idx}
                  value={opt}
                  onChange={(e) =>
                    setPollDraft((prev) => prev.map((v, i) => (i === idx ? e.target.value : v)))
                  }
                  placeholder={`Option ${idx + 1}`}
                  className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3 py-1.5"
                />
              ))}
              {pollDraft.length < 4 && (
                <button
                  type="button"
                  onClick={() => setPollDraft((prev) => [...prev, ''])}
                  className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  + Add option
                </button>
              )}
            </div>
          )}

          {showLocation && (
            <input
              value={location}
              onChange={(e) => setLocation(e.target.value)}
              placeholder="Location (e.g. Mumbai, Studio B)"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-1.5 text-xs"
            />
          )}

          {sound && (
            <div className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[11px]">
              <Music2 className="h-3 w-3" />
              <span className="truncate max-w-[220px]">{sound.title} · {sound.artist}</span>
              <button type="button" onClick={() => setSound(null)} aria-label="Remove sound">
                <X className="h-3 w-3" />
              </button>
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
            <div className="flex items-center gap-1">
              <label className="h-8 px-2.5 rounded-lg hover:bg-[var(--surface-hover)] flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)] cursor-pointer">
                {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <ImageIcon className="h-3.5 w-3.5" />}
                <span className="hidden sm:inline">Media</span>
                <input
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUpload(f);
                    e.target.value = '';
                  }}
                />
              </label>
              <button
                type="button"
                onClick={() => setShowPoll((v) => !v)}
                className="h-8 px-2.5 rounded-lg hover:bg-[var(--surface-hover)] flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <BarChart2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Poll</span>
              </button>
              <button
                type="button"
                onClick={() => setSoundOpen(true)}
                className="h-8 px-2.5 rounded-lg hover:bg-[var(--surface-hover)] flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <Music2 className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Sound</span>
              </button>
              <button
                type="button"
                onClick={() => setShowLocation((v) => !v)}
                className="h-8 px-2.5 rounded-lg hover:bg-[var(--surface-hover)] flex items-center gap-1.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
              >
                <MapPin className="h-3.5 w-3.5" />
                <span className="hidden sm:inline">Place</span>
              </button>
            </div>
            <button
              type="submit"
              disabled={posting || uploading || (!body.trim() && !mediaUrl && !pollDraft.some((o) => o.trim()))}
              className="px-5 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
            >
              {posting ? 'Posting...' : 'Post'}
            </button>
          </div>
        </form>

        {/* Filter Tabs */}
        <div className="flex items-center gap-5 border-b border-[var(--border-hairline)] overflow-x-auto no-scrollbar">
          {POST_FILTERS.map((t) => (
            <button
              key={t}
              onClick={() => setFeedTab(t)}
              className={`pb-3 text-xs sm:text-sm whitespace-nowrap border-b-2 transition-colors ${
                feedTab === t
                  ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                  : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t}
            </button>
          ))}
          {tagFilter && (
            <button
              onClick={() => setTagFilter(null)}
              className="ml-auto mb-2 px-2.5 py-1 rounded-md bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[11px] flex items-center gap-1"
            >
              {tagFilter} <X className="h-3 w-3" />
            </button>
          )}
        </div>

        {/* Feed Timeline */}
        {filteredPosts.length === 0 ? (
          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] py-16 px-6 text-center space-y-2">
            <h3 className="text-sm font-semibold">No posts here yet</h3>
            <p className="text-xs text-[var(--text-muted)]">
              {feedTab === 'Following'
                ? 'Follow creators to see their posts and stories here.'
                : 'Share your first update, photo, clip, or poll above.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-[var(--border-hairline)] rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] overflow-hidden">
            {filteredPosts.map((p) => {
              const liked = p.likedBy?.includes(myId);
              const reposted = p.repostedBy?.includes(myId);
              const bookmarked = p.bookmarkedBy?.includes(myId);
              const isFollowing = following.includes(p.ownerId);
              const totalVotes = (p.pollOptions || []).reduce((s, o) => s + (o.votes || 0), 0);
              const myVote = p.pollVotes?.[myId];
              const repliesOpen = Boolean(expandedReplies[p.id]);

              return (
                <article
                  key={p.id}
                  onClick={() => setViewingPostId(p.id)}
                  className="p-4 sm:p-5 space-y-3 hover:bg-[var(--surface-subtle)]/30 cursor-pointer transition-colors"
                >
                  {p.quotedPostId && !p.body && (
                    <div className="flex items-center gap-1.5 text-[11px] text-[var(--text-muted)]">
                      <Repeat2 className="h-3.5 w-3.5" />
                      <span>{p.authorName} reposted</span>
                    </div>
                  )}

                  {/* Author row */}
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="h-9 w-9 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] overflow-hidden flex items-center justify-center shrink-0 text-xs font-semibold">
                        {p.authorAvatar ? (
                          <img src={p.authorAvatar} alt="" className="h-full w-full object-cover" />
                        ) : (
                          p.authorName.slice(0, 1).toUpperCase()
                        )}
                      </div>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1 text-xs font-semibold truncate">
                          <span className="truncate">{p.authorName}</span>
                          {p.verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0" />}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)] truncate">
                          {p.authorHandle} · {formatRelativeDate(p.createdAt)}
                          {p.location ? ` · ${p.location}` : ''}
                        </div>
                      </div>
                    </div>
                    <div className="flex items-center gap-1 shrink-0" onClick={(e) => e.stopPropagation()}>
                      {p.ownerId !== myId && (
                        <button
                          onClick={() => onToggleFollow(p.ownerId)}
                          className={`h-8 px-2.5 rounded-lg text-[11px] inline-flex items-center gap-1 border transition-colors ${
                            isFollowing
                              ? 'border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-[var(--text-primary)] font-medium'
                              : 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold'
                          }`}
                        >
                          {isFollowing ? <UserCheck className="h-3 w-3" /> : <UserPlus className="h-3 w-3" />}
                          <span className="hidden sm:inline">{isFollowing ? 'Following' : 'Follow'}</span>
                        </button>
                      )}
                      <button
                        onClick={() => onMessageUser(p.authorName, p.authorHandle, p.ownerId, p.authorAvatar)}
                        className="h-8 px-2.5 rounded-lg text-[11px] border border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                      >
                        Chat
                      </button>
                      {(p.ownerId === myId || profile?.role === 'admin') && (
                        <button
                          onClick={async () => {
                            await fetch(`/api/posts/${p.id}`, { method: 'DELETE' });
                            onPostDeleted(p.id);
                          }}
                          className="h-8 w-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                          aria-label="Delete post"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {p.body && (
                    <p className="text-sm leading-relaxed whitespace-pre-wrap break-words text-[var(--text-primary)]">
                      {p.body}
                    </p>
                  )}

                  {p.mediaUrl && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-black"
                    >
                      {p.mediaType === 'video' ? (
                        <video src={p.mediaUrl} controls playsInline className="w-full max-h-[480px] object-contain" />
                      ) : (
                        <img
                          src={p.mediaUrl}
                          alt=""
                          onClick={() => setViewingPostId(p.id)}
                          className="w-full max-h-[520px] object-cover cursor-pointer"
                        />
                      )}
                    </div>
                  )}

                  {renderQuotedCard(p.quotedPostId)}

                  {p.sound && (
                    <div
                      onClick={(e) => e.stopPropagation()}
                      className="flex items-center gap-2 text-[11px] text-[var(--text-secondary)] px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)]"
                    >
                      <Music2 className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate flex-1">{p.sound.title} · {p.sound.artist}</span>
                      <audio src={p.sound.previewUrl} controls className="h-6 max-w-[150px]" />
                    </div>
                  )}

                  {p.pollOptions && p.pollOptions.length > 0 && (
                    <div className="space-y-1.5 pt-1" onClick={(e) => e.stopPropagation()}>
                      {p.pollOptions.map((opt) => {
                        const pct = totalVotes > 0 ? Math.round(((opt.votes || 0) / totalVotes) * 100) : 0;
                        const picked = myVote === opt.id;
                        return (
                          <button
                            key={opt.id}
                            disabled={Boolean(myVote)}
                            onClick={() => submitVote(p.id, opt.id)}
                            className={`relative w-full text-left rounded-lg border px-3 py-2 text-xs overflow-hidden transition-colors ${
                              picked ? 'border-[var(--text-primary)] font-semibold' : 'border-[var(--border-hairline)] hover:bg-[var(--surface-subtle)]'
                            }`}
                          >
                            {myVote && (
                              <span
                                className="absolute inset-y-0 left-0 bg-[var(--surface-hover)]"
                                style={{ width: `${pct}%` }}
                              />
                            )}
                            <div className="relative z-10 flex justify-between gap-2">
                              <span>{opt.label}</span>
                              {myVote && <span className="tabular-nums text-[var(--text-muted)]">{pct}%</span>}
                            </div>
                          </button>
                        );
                      })}
                      <div className="text-[11px] text-[var(--text-muted)] tabular-nums">{totalVotes} votes</div>
                    </div>
                  )}

                  {p.hashtags && p.hashtags.length > 0 && (
                    <div className="flex flex-wrap gap-1.5" onClick={(e) => e.stopPropagation()}>
                      {p.hashtags.map((t) => (
                        <button
                          key={t}
                          onClick={() => setTagFilter(t)}
                          className="text-[11px] text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                        >
                          {t}
                        </button>
                      ))}
                    </div>
                  )}

                  {/* Action Bar */}
                  <div
                    onClick={(e) => e.stopPropagation()}
                    className="flex items-center justify-between pt-2 border-t border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]"
                  >
                    <button
                      onClick={() => setExpandedReplies((prev) => ({ ...prev, [p.id]: !prev[p.id] }))}
                      className="inline-flex items-center gap-1.5 hover:text-[var(--text-primary)] tabular-nums"
                    >
                      <MessageCircle className="h-4 w-4" /> {p.replies?.length || 0}
                    </button>
                    <button
                      onClick={() => {
                        setRepostModalPost(p);
                        setQuoteText('');
                      }}
                      className={`inline-flex items-center gap-1.5 tabular-nums ${reposted ? 'text-[var(--text-primary)] font-semibold' : 'hover:text-[var(--text-primary)]'}`}
                    >
                      <Repeat2 className="h-4 w-4" /> {p.repostCount || 0}
                    </button>
                    <button
                      onClick={() => toggleAction(p.id, 'like')}
                      className={`inline-flex items-center gap-1.5 tabular-nums ${liked ? 'text-[var(--text-primary)] font-semibold' : 'hover:text-[var(--text-primary)]'}`}
                    >
                      <Heart className={`h-4 w-4 ${liked ? 'fill-current' : ''}`} /> {p.likeCount || 0}
                    </button>
                    <button
                      onClick={() => toggleAction(p.id, 'bookmark')}
                      className={`inline-flex items-center gap-1 ${bookmarked ? 'text-[var(--text-primary)]' : 'hover:text-[var(--text-primary)]'}`}
                      aria-label="Bookmark"
                    >
                      <Bookmark className={`h-4 w-4 ${bookmarked ? 'fill-current' : ''}`} />
                    </button>
                    <button
                      onClick={() => setViewingPostId(p.id)}
                      className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                      aria-label="View post"
                      title="Open post"
                    >
                      <Eye className="h-4 w-4" />
                    </button>
                  </div>

                  {repliesOpen && (
                    <div className="pt-3 border-t border-[var(--border-hairline)] space-y-3" onClick={(e) => e.stopPropagation()}>
                      {(p.replies || []).map((r) => (
                        <div key={r.id} className="flex gap-2.5 text-xs">
                          <div className="h-6 w-6 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-[10px] font-semibold">
                            {r.authorName.slice(0, 1).toUpperCase()}
                          </div>
                          <div className="min-w-0 flex-1 rounded-xl bg-[var(--surface-subtle)] px-3 py-2">
                            <div className="font-semibold flex items-center gap-1.5">
                              <span>{r.authorName}</span>
                              <span className="font-normal text-[var(--text-muted)]">{formatRelativeDate(r.createdAt)}</span>
                            </div>
                            <p className="text-[var(--text-secondary)] mt-0.5 break-words">{r.body}</p>
                          </div>
                        </div>
                      ))}
                      <div className="flex gap-2">
                        <input
                          value={replyDrafts[p.id] || ''}
                          onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [p.id]: e.target.value }))}
                          onKeyDown={(e) => {
                            if (e.key === 'Enter' && !e.shiftKey) {
                              e.preventDefault();
                              submitReply(p.id);
                            }
                          }}
                          placeholder="Write a reply..."
                          className="flex-1 min-w-0 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-1.5 text-xs"
                        />
                        <button
                          onClick={() => submitReply(p.id)}
                          disabled={!(replyDrafts[p.id] || '').trim()}
                          className="px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs disabled:opacity-40"
                          aria-label="Send reply"
                        >
                          <Send className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </div>

      {/* Right Discovery Rail */}
      <aside className="hidden lg:block space-y-4">
        <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Trending tags</h3>
          {trendingTags.length === 0 ? (
            <p className="text-xs text-[var(--text-muted)]">Hashtags from community posts appear here automatically.</p>
          ) : (
            <div className="space-y-2">
              {trendingTags.map(([tag, count]) => (
                <button
                  key={tag}
                  onClick={() => setTagFilter(tag)}
                  className="w-full flex items-center justify-between text-xs py-1 hover:opacity-75"
                >
                  <span className="font-medium">{tag}</span>
                  <span className="text-[var(--text-muted)] tabular-nums">{count}</span>
                </button>
              ))}
            </div>
          )}
        </div>

        <FollowSuggestions
          title="Who to follow"
          suggestions={suggestions}
          following={following}
          onToggleFollow={onToggleFollow}
          onMessage={(s) => onMessageUser(s.displayName, s.handle, s.id, s.avatarUrl)}
          maxItems={5}
        />
      </aside>

      {/* Post Detail Pop-Up Modal */}
      {viewingPost && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
          onClick={() => setViewingPostId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-2xl max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 sm:p-6 space-y-4 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="h-10 w-10 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-xs font-semibold">
                  {viewingPost.authorName.slice(0, 1).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="text-sm font-semibold flex items-center gap-1 truncate">
                    <span className="truncate">{viewingPost.authorName}</span>
                    {viewingPost.verified && <BadgeCheck className="h-3.5 w-3.5 shrink-0" />}
                  </div>
                  <div className="text-xs text-[var(--text-muted)] truncate">
                    {viewingPost.authorHandle} · {formatRelativeDate(viewingPost.createdAt)}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setViewingPostId(null)}
                className="h-8 w-8 rounded-lg hover:bg-[var(--surface-hover)] flex items-center justify-center shrink-0"
                aria-label="Close post"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {viewingPost.body && (
              <p className="text-base leading-relaxed whitespace-pre-wrap break-words">{viewingPost.body}</p>
            )}

            {viewingPost.mediaUrl && (
              <div className="rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-black">
                {viewingPost.mediaType === 'video' ? (
                  <video src={viewingPost.mediaUrl} controls autoPlay className="w-full max-h-[55vh] object-contain" />
                ) : (
                  <img src={viewingPost.mediaUrl} alt="" className="w-full max-h-[55vh] object-contain" />
                )}
              </div>
            )}

            {renderQuotedCard(viewingPost.quotedPostId)}

            {viewingPost.sound && (
              <div className="flex items-center gap-2 text-xs px-3 py-2 rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                <Music2 className="h-4 w-4 shrink-0" />
                <span className="truncate flex-1">{viewingPost.sound.title} · {viewingPost.sound.artist}</span>
                <audio src={viewingPost.sound.previewUrl} controls className="h-7 max-w-[180px]" />
              </div>
            )}

            <div className="flex items-center gap-6 py-2.5 border-y border-[var(--border-hairline)] text-xs text-[var(--text-secondary)]">
              <span className="tabular-nums"><strong className="text-[var(--text-primary)]">{viewingPost.replies?.length || 0}</strong> replies</span>
              <span className="tabular-nums"><strong className="text-[var(--text-primary)]">{viewingPost.repostCount || 0}</strong> reposts</span>
              <span className="tabular-nums"><strong className="text-[var(--text-primary)]">{viewingPost.likeCount || 0}</strong> likes</span>
              <button
                onClick={() => {
                  const p = viewingPost;
                  setViewingPostId(null);
                  setRepostModalPost(p);
                }}
                className="ml-auto inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-semibold"
              >
                <Repeat2 className="h-3.5 w-3.5" /> Repost
              </button>
              <button
                onClick={() => navigator.clipboard?.writeText(viewingPost.body || window.location.href).catch(() => {})}
                className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                aria-label="Share"
              >
                <Share2 className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3">
              {(viewingPost.replies || []).map((r) => (
                <div key={r.id} className="flex gap-2.5 text-xs">
                  <div className="h-7 w-7 rounded-full bg-[var(--surface-subtle)] border border-[var(--border-hairline)] flex items-center justify-center shrink-0 text-[10px] font-semibold">
                    {r.authorName.slice(0, 1).toUpperCase()}
                  </div>
                  <div className="min-w-0 flex-1 rounded-xl bg-[var(--surface-subtle)] px-3.5 py-2.5">
                    <div className="font-semibold flex items-center gap-1.5">
                      <span>{r.authorName}</span>
                      <span className="font-normal text-[var(--text-muted)]">{formatRelativeDate(r.createdAt)}</span>
                    </div>
                    <p className="text-[var(--text-secondary)] mt-0.5 break-words">{r.body}</p>
                  </div>
                </div>
              ))}
              <div className="flex gap-2 pt-1">
                <input
                  value={replyDrafts[viewingPost.id] || ''}
                  onChange={(e) => setReplyDrafts((prev) => ({ ...prev, [viewingPost.id]: e.target.value }))}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) {
                      e.preventDefault();
                      submitReply(viewingPost.id);
                    }
                  }}
                  placeholder="Write a reply..."
                  className="flex-1 min-w-0 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2 text-xs"
                />
                <button
                  onClick={() => submitReply(viewingPost.id)}
                  disabled={!(replyDrafts[viewingPost.id] || '').trim()}
                  className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
                >
                  Reply
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Repost / Quote Pop-Up Modal */}
      {repostModalPost && (
        <div
          className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setRepostModalPost(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-lg rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold flex items-center gap-2">
                <Repeat2 className="h-4 w-4" /> Repost
              </h3>
              <button
                onClick={() => setRepostModalPost(null)}
                className="h-8 w-8 rounded-lg hover:bg-[var(--surface-hover)] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <textarea
              value={quoteText}
              onChange={(e) => setQuoteText(e.target.value)}
              rows={2}
              maxLength={600}
              placeholder="Add your thoughts (optional) to quote repost..."
              className="w-full rounded-xl bg-[var(--surface-subtle)] border border-[var(--border-hairline)] p-3 text-sm focus:outline-none resize-none"
            />

            {/* Embedded original post preview (click to open full post modal!) */}
            <div
              onClick={() => {
                const id = repostModalPost.id;
                setRepostModalPost(null);
                setViewingPostId(id);
              }}
              className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-3.5 space-y-2 cursor-pointer hover:bg-[var(--surface-hover)] transition-colors"
            >
              <div className="flex items-center gap-2 text-xs">
                <div className="h-6 w-6 rounded-full bg-[var(--surface-elevated)] border border-[var(--border-hairline)] flex items-center justify-center text-[10px] font-semibold">
                  {repostModalPost.authorName.slice(0, 1).toUpperCase()}
                </div>
                <span className="font-semibold">{repostModalPost.authorName}</span>
                <span className="text-[var(--text-muted)]">{repostModalPost.authorHandle}</span>
              </div>
              {repostModalPost.body && <p className="text-xs leading-relaxed line-clamp-3">{repostModalPost.body}</p>}
              {repostModalPost.mediaUrl && (
                <div className="rounded-lg overflow-hidden border border-[var(--border-hairline)] bg-black max-h-40">
                  {repostModalPost.mediaType === 'video' ? (
                    <video src={repostModalPost.mediaUrl} className="w-full max-h-40 object-cover" />
                  ) : (
                    <img src={repostModalPost.mediaUrl} alt="" className="w-full max-h-40 object-cover" />
                  )}
                </div>
              )}
              <div className="text-[11px] text-[var(--text-muted)]">Click preview to inspect full post</div>
            </div>

            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  const id = repostModalPost.id;
                  setRepostModalPost(null);
                  setViewingPostId(id);
                }}
                className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
              >
                See full post
              </button>
              <button
                type="button"
                disabled={reposting}
                onClick={() => handleRepostSubmit(repostModalPost, false)}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs font-semibold hover:bg-[var(--surface-hover)]"
              >
                Instant repost
              </button>
              <button
                type="button"
                disabled={reposting}
                onClick={() => handleRepostSubmit(repostModalPost, true)}
                className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
              >
                {reposting ? 'Posting...' : quoteText.trim() ? 'Quote repost' : 'Repost to feed'}
              </button>
            </div>
          </div>
        </div>
      )}

      {soundOpen && (
        <SoundLibrary
          mode="modal"
          savedSounds={savedSounds}
          onSavedSoundsChange={onSavedSoundsChange}
          selectedId={sound?.id}
          onSelect={(s) => {
            setSound(s);
            setSoundOpen(false);
          }}
          onClose={() => setSoundOpen(false)}
        />
      )}
    </div>
  );
}
