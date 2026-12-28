import React, { useState, useEffect } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  Share2,
  ListPlus,
  Download,
  Bell,
  BadgeCheck,
  Flag,
  Pin,
  Heart,
  Trash2,
  CornerDownRight,
  Clock,
  Play,
  X,
} from 'lucide-react';
import { Video, CommentItem, Channel } from '../types';
import { KinoPlayer } from './KinoPlayer';
import { VideoCard } from './VideoCard';
import { AdSlot } from './AdSlot';
import { formatCompact, formatRelativeDate, formatViews } from '../lib/format';

interface WatchViewProps {
  video: Video;
  channel?: Channel;
  related: Video[];
  comments: CommentItem[];
  commentLikes: string[];
  subscribed: boolean;
  reaction?: 'like' | 'dislike';
  inWatchLater: boolean;
  resumePosition: number;
  autoplay: boolean;
  captionsEnabled?: boolean;
  onSelectVideo: (video: Video) => void;
  onSearchTag: (tag: string) => void;
  onOpenChannel: (channelId: string) => void;
  onToggleSubscribe: (channelId: string) => void;
  onReact: (reaction: 'like' | 'dislike') => void;
  onToggleWatchLater: (videoId: string) => void;
  onAddToPlaylist: (video: Video) => void;
  onShare: (video: Video) => void;
  onProgress: (seconds: number, duration: number) => void;
  onAddComment: (body: string, parentId?: string | null) => void;
  onMutateComment: (id: string, patch: { toggleLike?: boolean; isPinned?: boolean; isHearted?: boolean }) => void;
  onDeleteComment: (id: string) => void;
  onReport: (targetType: 'video' | 'comment', targetId: string) => void;
  onOpenMiniPlayer: () => void;
  onHideVideo: (videoId: string) => void;
  onHideChannel: (channelId: string) => void;
}

function parseTimestamp(str: string): number {
  const parts = str.split(':').map(Number);
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  return 0;
}

export function WatchView({
  video,
  channel,
  related,
  comments,
  commentLikes,
  subscribed,
  reaction,
  inWatchLater,
  resumePosition,
  autoplay,
  captionsEnabled = false,
  onSelectVideo,
  onSearchTag,
  onOpenChannel,
  onToggleSubscribe,
  onReact,
  onToggleWatchLater,
  onAddToPlaylist,
  onShare,
  onProgress,
  onAddComment,
  onMutateComment,
  onDeleteComment,
  onReport,
  onOpenMiniPlayer,
  onHideVideo,
  onHideChannel,
}: WatchViewProps) {
  const [theatreMode, setTheatreMode] = useState(false);
  const [descExpanded, setDescExpanded] = useState(false);
  const [notifLevel, setNotifLevel] = useState<'all' | 'personalised' | 'none'>('personalised');
  const [notifOpen, setNotifOpen] = useState(false);
  const [newComment, setNewComment] = useState('');
  const [commentSort, setCommentSort] = useState<'top' | 'newest'>('top');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [replyText, setReplyText] = useState('');
  const [seekRequest, setSeekRequest] = useState<{ seconds: number; nonce: number } | null>(null);
  const [upNextCountdown, setUpNextCountdown] = useState<number | null>(null);
  const [prerollVisible, setPrerollVisible] = useState(true);

  useEffect(() => {
    setUpNextCountdown(null);
    setDescExpanded(false);
    setPrerollVisible(true);
  }, [video.id]);

  useEffect(() => {
    if (upNextCountdown === null) return;
    if (upNextCountdown <= 0 && related[0]) {
      setUpNextCountdown(null);
      onSelectVideo(related[0]);
      return;
    }
    const id = window.setTimeout(() => setUpNextCountdown((c) => (c !== null ? c - 1 : null)), 1000);
    return () => window.clearTimeout(id);
  }, [upNextCountdown, related, onSelectVideo]);

  const topComments = comments
    .filter((c) => c.targetType === 'video' && c.targetId === video.id && !c.parentId)
    .sort((a, b) => {
      if (a.isPinned !== b.isPinned) return Number(b.isPinned) - Number(a.isPinned);
      if (commentSort === 'newest') return b.createdAt.localeCompare(a.createdAt);
      return b.likeCount - a.likeCount;
    });

  const getReplies = (parentId: string) =>
    comments.filter((c) => c.parentId === parentId).sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  const renderDescriptionLine = (line: string, key: number) => {
    const match = line.match(/^(\d{1,2}:\d{2}(?::\d{2})?)\s+(.*)$/);
    if (match) {
      const seconds = parseTimestamp(match[1]);
      return (
        <div key={key} className="flex items-baseline gap-2">
          <button
            type="button"
            onClick={() => setSeekRequest({ seconds, nonce: Date.now() })}
            className="font-mono text-xs px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--accent-solid)] hover:text-[var(--accent-foreground)] transition-colors shrink-0"
          >
            {match[1]}
          </button>
          <span>{match[2]}</span>
        </div>
      );
    }
    return <p key={key}>{line || '\u00A0'}</p>;
  };

  return (
    <div className={`mx-auto w-full max-w-[1600px] ${theatreMode ? 'space-y-6' : 'grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_380px] gap-8'}`}>
      <div className="min-w-0 space-y-5">
        <div className="relative">
          {prerollVisible && (
            <AdSlot placement="preroll" category={video.category} onDismiss={() => setPrerollVisible(false)} />
          )}
          <KinoPlayer
            src={video.videoUrl}
            hlsUrl={video.hlsUrl}
            poster={video.thumbnailUrl}
            title={video.title}
            subtitles={video.subtitles}
            initialPosition={resumePosition}
            autoplay={autoplay}
            captionsEnabled={captionsEnabled}
            isLive={video.isLive}
            theatreMode={theatreMode}
            seekRequest={seekRequest}
            onToggleTheatre={() => setTheatreMode((t) => !t)}
            onOpenMiniPlayer={onOpenMiniPlayer}
            onNext={related[0] ? () => onSelectVideo(related[0]) : undefined}
            onEnded={() => {
              if (autoplay && related[0]) setUpNextCountdown(5);
            }}
            onProgress={onProgress}
          />
          {upNextCountdown !== null && related[0] && (
            <div className="mt-2 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-4 py-3 flex items-center justify-between gap-4 text-xs">
              <div className="flex items-center gap-3 min-w-0">
                <img
                  src={related[0].thumbnailUrl}
                  alt={related[0].title}
                  className="w-16 aspect-video rounded object-cover shrink-0"
                />
                <div className="min-w-0">
                  <div className="text-[var(--text-muted)] tabular-nums">Playing next in {upNextCountdown}s</div>
                  <div className="font-semibold truncate">{related[0].title}</div>
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  onClick={() => setUpNextCountdown(null)}
                  className="p-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                  aria-label="Cancel autoplay"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => {
                    setUpNextCountdown(null);
                    onSelectVideo(related[0]);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-semibold"
                >
                  <Play className="h-3 w-3 fill-current" /> Play now
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Video heading & actions */}
        <div className="space-y-4">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight leading-snug text-[var(--text-primary)]">
            {video.title}
          </h1>

          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            {/* Creator row */}
            <div className="flex items-center gap-3 min-w-0">
              <button
                onClick={() => onOpenChannel(video.channelId)}
                className="h-10 w-10 rounded-full overflow-hidden shrink-0 bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center text-sm font-semibold uppercase text-[var(--text-primary)]"
              >
                {video.channelAvatar ? (
                  <img
                    src={video.channelAvatar}
                    alt={video.channelName}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                ) : (
                  video.channelName.slice(0, 1) || 'K'
                )}
              </button>
              <div className="min-w-0 mr-2">
                <button
                  onClick={() => onOpenChannel(video.channelId)}
                  className="flex items-center gap-1 text-sm font-semibold text-[var(--text-primary)] hover:underline truncate"
                >
                  {video.channelName}
                  {video.channelVerified && <BadgeCheck className="h-3.5 w-3.5 text-[var(--text-secondary)] shrink-0" />}
                </button>
                <p className="text-xs text-[var(--text-muted)] tabular-nums">
                  {formatCompact(channel?.subscriberCount ?? 1200)} subscribers
                </p>
              </div>

              <button
                onClick={() => onToggleSubscribe(video.channelId)}
                className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap shrink-0 ${
                  subscribed
                    ? 'bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-primary)] hover:bg-[var(--surface-hover)]'
                    : 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] hover:opacity-90'
                }`}
              >
                {subscribed ? 'Subscribed' : 'Subscribe'}
              </button>

              {subscribed && (
                <div className="relative">
                  <button
                    onClick={() => setNotifOpen((o) => !o)}
                    className="h-9 w-9 flex items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]"
                    aria-label="Notification preferences"
                  >
                    <Bell className={`h-4 w-4 ${notifLevel === 'none' ? 'opacity-40' : ''}`} />
                  </button>
                  {notifOpen && (
                    <div className="absolute left-0 top-11 z-30 w-40 rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-hairline)] p-1 text-xs shadow-xl">
                      {(['all', 'personalised', 'none'] as const).map((lvl) => (
                        <button
                          key={lvl}
                          onClick={() => {
                            setNotifLevel(lvl);
                            setNotifOpen(false);
                          }}
                          className={`w-full text-left px-3 py-2 rounded-lg capitalize hover:bg-[var(--surface-hover)] ${
                            notifLevel === lvl ? 'font-semibold' : 'text-[var(--text-secondary)]'
                          }`}
                        >
                          {lvl}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>

            {/* Action strip */}
            <div className="flex items-center gap-2 flex-wrap">
              <div className="inline-flex items-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] overflow-hidden">
                <button
                  onClick={() => onReact('like')}
                  className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                    reaction === 'like'
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)]'
                      : 'hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{formatCompact(video.likeCount)}</span>
                </button>
                <div className="h-5 w-px bg-[var(--border-hairline)]" />
                <button
                  onClick={() => onReact('dislike')}
                  className={`inline-flex items-center px-3 py-2 text-xs transition-colors ${
                    reaction === 'dislike'
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)]'
                      : 'hover:bg-[var(--surface-hover)]'
                  }`}
                  aria-label="Dislike"
                >
                  <ThumbsDown className="h-3.5 w-3.5" />
                </button>
              </div>

              <button
                onClick={() => onShare(video)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-xs font-medium whitespace-nowrap"
              >
                <Share2 className="h-3.5 w-3.5" />
                Share
              </button>

              <button
                onClick={() => onToggleWatchLater(video.id)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-xs font-medium whitespace-nowrap"
              >
                <Clock className="h-3.5 w-3.5" />
                {inWatchLater ? 'Saved' : 'Watch Later'}
              </button>

              <button
                onClick={() => onAddToPlaylist(video)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-xs font-medium whitespace-nowrap"
              >
                <ListPlus className="h-3.5 w-3.5" />
                Playlist
              </button>

              {video.allowDownloads && (
                <a
                  href={video.videoUrl}
                  download={`${video.title}.mp4`}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-xs font-medium whitespace-nowrap"
                >
                  <Download className="h-3.5 w-3.5" />
                  Download
                </a>
              )}

              <button
                onClick={() => onReport('video', video.id)}
                className="h-9 w-9 flex items-center justify-center rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-secondary)]"
                aria-label="Report video"
              >
                <Flag className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {/* Description block */}
          <div className="rounded-xl bg-[var(--surface-elevated)] border border-[var(--border-hairline)] p-4 text-sm space-y-2">
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] font-medium tabular-nums">
              <span>{formatViews(video.viewCount)}</span>
              <span aria-hidden="true">·</span>
              <span>{formatRelativeDate(video.createdAt)}</span>
              <span aria-hidden="true">·</span>
              <span>{video.category}</span>
              {video.hlsUrl && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>Adaptive HLS</span>
                </>
              )}
            </div>
            <div
              className={`space-y-1 text-[var(--text-primary)]/90 leading-relaxed max-w-[75ch] ${
                descExpanded ? '' : 'line-clamp-4'
              }`}
            >
              {video.description.split('\n').map((line, idx) => renderDescriptionLine(line, idx))}
            </div>
            {video.hashtags.length > 0 && (
              <div className="flex flex-wrap gap-2 text-xs pt-1">
                {video.hashtags.map((h) => (
                  <button
                    key={h}
                    onClick={() => onSearchTag(h.replace(/^#/, ''))}
                    className="text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                  >
                    {h}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={() => setDescExpanded((e) => !e)}
              className="text-xs font-semibold text-[var(--text-primary)] hover:underline pt-1"
            >
              {descExpanded ? 'Show less' : 'Show more'}
            </button>
          </div>
        </div>

        {/* Comments */}
        <section className="pt-4 space-y-5 border-t border-[var(--border-hairline)]">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-base font-semibold tabular-nums">
              {comments.filter((c) => c.targetId === video.id).length} Comments
            </h2>
            <div className="flex items-center gap-2 text-xs">
              {(['top', 'newest'] as const).map((sortKey) => (
                <button
                  key={sortKey}
                  onClick={() => setCommentSort(sortKey)}
                  className={`px-2.5 py-1 rounded-md capitalize transition-colors ${
                    commentSort === sortKey
                      ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-medium'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                  }`}
                >
                  {sortKey}
                </button>
              ))}
            </div>
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!newComment.trim()) return;
              onAddComment(newComment.trim(), null);
              setNewComment('');
            }}
            className="flex flex-col sm:flex-row gap-2.5"
          >
            <input
              value={newComment}
              onChange={(e) => setNewComment(e.target.value)}
              placeholder="Write a thoughtful comment..."
              className="flex-1 rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-4 py-2.5 text-sm focus:outline-none focus:border-neutral-400"
            />
            <button
              type="submit"
              disabled={!newComment.trim()}
              className="px-5 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40 whitespace-nowrap"
            >
              Comment
            </button>
          </form>

          <div className="space-y-5">
            {topComments.map((c) => {
              const liked = commentLikes.includes(c.id);
              const replies = getReplies(c.id);
              const isCreator = c.authorId === video.ownerId;
              return (
                <div key={c.id} className="flex gap-3 items-start">
                  {c.authorAvatar ? (
                    <img
                      src={c.authorAvatar}
                      alt={c.authorName}
                      referrerPolicy="no-referrer"
                      className="h-9 w-9 rounded-full object-cover shrink-0 bg-neutral-200 dark:bg-neutral-800"
                    />
                  ) : (
                    <div className="h-9 w-9 rounded-full shrink-0 bg-neutral-200 dark:bg-neutral-800 flex items-center justify-center text-xs font-semibold uppercase text-[var(--text-primary)]">
                      {c.authorName.slice(0, 1) || 'K'}
                    </div>
                  )}
                  <div className="flex-1 min-w-0 space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span className="font-semibold text-[var(--text-primary)]">{c.authorName}</span>
                      {isCreator && (
                        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                          Creator
                        </span>
                      )}
                      <span className="text-[var(--text-muted)]">{formatRelativeDate(c.createdAt)}</span>
                      {c.isPinned && (
                        <span className="inline-flex items-center gap-1 text-[var(--text-secondary)]">
                          <Pin className="h-3 w-3" /> Pinned
                        </span>
                      )}
                    </div>
                    <p className="text-sm text-[var(--text-primary)]/90 leading-relaxed max-w-[70ch]">{c.body}</p>
                    <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                      <button
                        onClick={() => onMutateComment(c.id, { toggleLike: true })}
                        className={`inline-flex items-center gap-1 hover:text-[var(--text-primary)] ${
                          liked ? 'text-[var(--text-primary)] font-semibold' : ''
                        }`}
                      >
                        <ThumbsUp className="h-3.5 w-3.5" />
                        <span className="tabular-nums">{c.likeCount}</span>
                      </button>
                      <button
                        onClick={() => onMutateComment(c.id, { isHearted: !c.isHearted })}
                        className={`inline-flex items-center gap-1 hover:text-[var(--text-primary)] ${
                          c.isHearted ? 'text-[var(--text-primary)]' : ''
                        }`}
                        aria-label="Creator heart"
                      >
                        <Heart className={`h-3.5 w-3.5 ${c.isHearted ? 'fill-current' : ''}`} />
                      </button>
                      <button
                        onClick={() => onMutateComment(c.id, { isPinned: !c.isPinned })}
                        className="inline-flex items-center gap-1 hover:text-[var(--text-primary)]"
                        aria-label="Pin comment"
                      >
                        <Pin className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => setReplyTo(replyTo === c.id ? null : c.id)}
                        className="hover:text-[var(--text-primary)]"
                      >
                        Reply
                      </button>
                      <button
                        onClick={() => onReport('comment', c.id)}
                        className="hover:text-[var(--text-primary)]"
                      >
                        Report
                      </button>
                      <button
                        onClick={() => onDeleteComment(c.id)}
                        className="hover:text-[var(--text-primary)]"
                        aria-label="Delete comment"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>

                    {replyTo === c.id && (
                      <form
                        onSubmit={(e) => {
                          e.preventDefault();
                          if (!replyText.trim()) return;
                          onAddComment(replyText.trim(), c.id);
                          setReplyText('');
                          setReplyTo(null);
                        }}
                        className="pt-2 flex gap-2"
                      >
                        <input
                          value={replyText}
                          onChange={(e) => setReplyText(e.target.value)}
                          placeholder={`Reply to ${c.authorName}...`}
                          className="flex-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-1.5 text-xs"
                        />
                        <button
                          type="submit"
                          className="px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-medium"
                        >
                          Reply
                        </button>
                      </form>
                    )}

                    {replies.length > 0 && (
                      <div className="pt-3 space-y-3 pl-4 border-l border-[var(--border-hairline)]">
                        {replies.map((r) => {
                          const rLiked = commentLikes.includes(r.id);
                          const rCreator = r.authorId === video.ownerId;
                          return (
                            <div key={r.id} className="flex gap-2.5 items-start">
                              <CornerDownRight className="h-3.5 w-3.5 text-[var(--text-muted)] mt-1 shrink-0" />
                              <div className="space-y-1 min-w-0 flex-1">
                                <div className="flex flex-wrap items-center gap-2 text-xs">
                                  <span className="font-semibold">{r.authorName}</span>
                                  {rCreator && (
                                    <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
                                      Creator
                                    </span>
                                  )}
                                  <span className="text-[var(--text-muted)]">{formatRelativeDate(r.createdAt)}</span>
                                </div>
                                <p className="text-xs text-[var(--text-primary)]/90 leading-relaxed">{r.body}</p>
                                <div className="flex items-center gap-3 text-[11px] text-[var(--text-muted)]">
                                  <button
                                    onClick={() => onMutateComment(r.id, { toggleLike: true })}
                                    className={`inline-flex items-center gap-1 hover:text-[var(--text-primary)] ${
                                      rLiked ? 'text-[var(--text-primary)] font-semibold' : ''
                                    }`}
                                  >
                                    <ThumbsUp className="h-3 w-3" />
                                    <span className="tabular-nums">{r.likeCount}</span>
                                  </button>
                                  <button
                                    onClick={() => onReport('comment', r.id)}
                                    className="hover:text-[var(--text-primary)]"
                                  >
                                    Report
                                  </button>
                                  <button
                                    onClick={() => onDeleteComment(r.id)}
                                    className="hover:text-[var(--text-primary)]"
                                    aria-label="Delete reply"
                                  >
                                    <Trash2 className="h-3 w-3" />
                                  </button>
                                </div>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Recommendations column */}
      <aside className={theatreMode ? 'grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5' : 'space-y-4'}>
        <AdSlot placement="watch_sidebar" category={video.category} />
        <h3 className="text-sm font-semibold text-[var(--text-primary)] col-span-full">Up next</h3>
        {related.map((rv) => (
          <VideoCard
            key={rv.id}
            video={rv}
            compact={!theatreMode}
            onPlay={onSelectVideo}
            onOpenChannel={onOpenChannel}
            onToggleWatchLater={onToggleWatchLater}
            onAddToPlaylist={onAddToPlaylist}
            onShare={onShare}
            onHideVideo={onHideVideo}
            onHideChannel={onHideChannel}
          />
        ))}
      </aside>
    </div>
  );
}

