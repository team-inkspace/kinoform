import React, { useState, useEffect, useRef } from 'react';
import {
  ThumbsUp,
  ThumbsDown,
  MessageSquare,
  Share2,
  ChevronUp,
  ChevronDown,
  Volume2,
  VolumeX,
  Music2,
  BadgeCheck,
  Send,
  X,
  Plus,
  UploadCloud,
  Image as ImageIcon,
  Trash2,
} from 'lucide-react';
import { ShortItem, CommentItem } from '../types';
import { formatCompact } from '../lib/format';

interface ShortsViewProps {
  shorts: ShortItem[];
  comments: CommentItem[];
  subscriptions: string[];
  reactions: Record<string, 'like' | 'dislike'>;
  initialShortId?: string | null;
  onReact: (targetId: string, reaction: 'like' | 'dislike') => void;
  onToggleSubscribe: (channelId: string) => void;
  onOpenChannel: (channelId: string) => void;
  onAddComment: (targetId: string, body: string) => void;
  onDeleteComment: (commentId: string) => void;
  onReportComment: (commentId: string) => void;
  onShare: (short: ShortItem) => void;
  onCreateShort: (payload: {
    title: string;
    description: string;
    audioLabel: string;
    videoUrl: string;
    thumbnailUrl?: string;
  }) => Promise<void> | void;
}

export function ShortsView({
  shorts,
  comments,
  subscriptions,
  reactions,
  initialShortId = null,
  onReact,
  onToggleSubscribe,
  onOpenChannel,
  onAddComment,
  onDeleteComment,
  onReportComment,
  onShare,
  onCreateShort,
}: ShortsViewProps) {
  const [index, setIndex] = useState(() => {
    if (!initialShortId) return 0;
    const found = shorts.findIndex((s) => s.id === initialShortId);
    return found >= 0 ? found : 0;
  });
  const [muted, setMuted] = useState(true);
  const [commentsOpen, setCommentsOpen] = useState(false);
  const [draftComment, setDraftComment] = useState('');
  const [uploadOpen, setUploadOpen] = useState(false);
  const [newTitle, setNewTitle] = useState('');
  const [newDesc, setNewDesc] = useState('');
  const [newAudio, setNewAudio] = useState('Original audio');
  const [newUrl, setNewUrl] = useState('');
  const [newThumb, setNewThumb] = useState('');
  const [uploadingFile, setUploadingFile] = useState(false);
  const [uploadErr, setUploadErr] = useState<string | null>(null);
  const [likePulse, setLikePulse] = useState(false);
  const videoRef = useRef<HTMLVideoElement>(null);
  const touchStartY = useRef<number | null>(null);

  useEffect(() => {
    if (!initialShortId) return;
    const found = shorts.findIndex((s) => s.id === initialShortId);
    if (found >= 0) setIndex(found);
  }, [initialShortId, shorts]);

  const current = shorts[index] || shorts[0];

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (target && ['INPUT', 'TEXTAREA'].includes(target.tagName)) return;
      if (e.key === 'ArrowDown') {
        e.preventDefault();
        setIndex((i) => Math.min(shorts.length - 1, i + 1));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setIndex((i) => Math.max(0, i - 1));
      } else if (e.key.toLowerCase() === 'm') {
        setMuted((m) => !m);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [shorts.length]);

  useEffect(() => {
    videoRef.current?.play().catch(() => {});
  }, [index, current?.id]);

  const handleUploadAsset = async (file: File, kind: 'video' | 'thumb') => {
    setUploadErr(null);
    setUploadingFile(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/media', { method: 'POST', body: fd });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Upload failed.');
      if (kind === 'video') setNewUrl(data.url);
      else setNewThumb(data.url);
    } catch (err) {
      setUploadErr((err as Error).message);
    } finally {
      setUploadingFile(false);
    }
  };

  if (!current) {
    return (
      <div className="flex flex-col items-center justify-center py-24 text-center">
        <p className="text-sm text-[var(--text-secondary)]">No Shorts published yet.</p>
      </div>
    );
  }

  const activeReaction = reactions[`short:${current.id}`];
  const isSubbed = subscriptions.includes(current.channelId);
  const shortComments = comments.filter((c) => c.targetType === 'short' && c.targetId === current.id);

  return (
    <div className="flex flex-col lg:flex-row items-center justify-center gap-6 py-4 px-2 min-h-[calc(100vh-110px)]">
      {/* Vertical frame */}
      <div
        onTouchStart={(e) => {
          touchStartY.current = e.touches[0]?.clientY ?? null;
        }}
        onTouchEnd={(e) => {
          if (touchStartY.current === null) return;
          const delta = touchStartY.current - (e.changedTouches[0]?.clientY ?? 0);
          if (delta > 50) setIndex((i) => Math.min(shorts.length - 1, i + 1));
          else if (delta < -50) setIndex((i) => Math.max(0, i - 1));
          touchStartY.current = null;
        }}
        className="relative w-full max-w-[390px] aspect-[9/16] max-h-[80vh] rounded-2xl overflow-hidden bg-black border border-white/10 shadow-2xl"
      >
        <video
          ref={videoRef}
          key={current.id}
          src={current.videoUrl}
          poster={current.thumbnailUrl}
          autoPlay
          loop
          muted={muted}
          playsInline
          onClick={() => setMuted((m) => !m)}
          onDoubleClick={() => {
            onReact(current.id, 'like');
            setLikePulse(true);
            window.setTimeout(() => setLikePulse(false), 600);
          }}
          className="w-full h-full object-cover cursor-pointer"
        />

        {likePulse && (
          <div className="pointer-events-none absolute inset-0 flex items-center justify-center">
            <div className="h-20 w-20 rounded-full bg-white/90 text-black flex items-center justify-center animate-ping opacity-75">
              <ThumbsUp className="h-8 w-8" />
            </div>
          </div>
        )}

        {/* Top bar */}
        <div className="absolute inset-x-0 top-0 flex items-center justify-between p-4 bg-gradient-to-b from-black/70 to-transparent">
          <button
            onClick={() => setUploadOpen(true)}
            className="inline-flex items-center gap-1.5 rounded-lg bg-black/55 border border-white/15 px-3 py-1.5 text-xs font-medium text-white hover:bg-black/75"
          >
            <Plus className="h-3.5 w-3.5" />
            Upload Short
          </button>
          <button
            onClick={() => setMuted((m) => !m)}
            className="h-9 w-9 flex items-center justify-center rounded-full bg-black/55 text-white hover:bg-black/75"
            aria-label={muted ? 'Unmute Short' : 'Mute Short'}
          >
            {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
        </div>

        {/* Bottom metadata scrim */}
        <div className="pointer-events-none absolute inset-x-0 bottom-0 p-4 pr-16 bg-gradient-to-t from-black/90 via-black/45 to-transparent text-white">
          <div className="pointer-events-auto flex items-center gap-2.5 mb-2">
            <button
              onClick={() => onOpenChannel(current.channelId)}
              className="h-8 w-8 rounded-full overflow-hidden border border-white/20 shrink-0"
            >
              <img
                src={current.channelAvatar}
                alt={current.channelName}
                referrerPolicy="no-referrer"
                className="w-full h-full object-cover"
              />
            </button>
            <button
              onClick={() => onOpenChannel(current.channelId)}
              className="text-xs font-semibold hover:underline truncate flex items-center gap-1"
            >
              {current.channelHandle}
              {current.channelVerified && <BadgeCheck className="h-3.5 w-3.5" />}
            </button>
            <button
              onClick={() => onToggleSubscribe(current.channelId)}
              className={`px-2.5 py-1 rounded-md text-[11px] font-medium transition-colors shrink-0 ${
                isSubbed ? 'bg-white/15 text-white' : 'bg-white text-black hover:bg-neutral-200'
              }`}
            >
              {isSubbed ? 'Subscribed' : 'Subscribe'}
            </button>
          </div>
          <h2 className="text-sm font-semibold leading-snug mb-1">{current.title}</h2>
          <p className="text-xs text-neutral-300 line-clamp-2 mb-2">{current.description}</p>
          <div className="flex items-center gap-1.5 text-[11px] text-neutral-300">
            <Music2 className="h-3 w-3 shrink-0" />
            <span className="truncate">{current.audioLabel}</span>
          </div>
        </div>

        {/* Right rail actions */}
        <div className="absolute right-3 bottom-5 flex flex-col items-center gap-4 text-white">
          <button
            onClick={() => onReact(current.id, 'like')}
            className="flex flex-col items-center gap-1"
            aria-label="Like Short"
          >
            <span
              className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                activeReaction === 'like' ? 'bg-white text-black' : 'bg-black/55 hover:bg-black/75'
              }`}
            >
              <ThumbsUp className="h-4 w-4" />
            </span>
            <span className="text-[11px] font-mono tabular-nums">{formatCompact(current.likeCount)}</span>
          </button>

          <button
            onClick={() => onReact(current.id, 'dislike')}
            className="flex flex-col items-center gap-1"
            aria-label="Dislike Short"
          >
            <span
              className={`h-10 w-10 rounded-full flex items-center justify-center transition-colors ${
                activeReaction === 'dislike' ? 'bg-white text-black' : 'bg-black/55 hover:bg-black/75'
              }`}
            >
              <ThumbsDown className="h-4 w-4" />
            </span>
          </button>

          <button
            onClick={() => setCommentsOpen((o) => !o)}
            className="flex flex-col items-center gap-1"
            aria-label="Open comments"
          >
            <span className="h-10 w-10 rounded-full bg-black/55 hover:bg-black/75 flex items-center justify-center">
              <MessageSquare className="h-4 w-4" />
            </span>
            <span className="text-[11px] font-mono tabular-nums">{shortComments.length}</span>
          </button>

          <button
            onClick={() => onShare(current)}
            className="flex flex-col items-center gap-1"
            aria-label="Share Short"
          >
            <span className="h-10 w-10 rounded-full bg-black/55 hover:bg-black/75 flex items-center justify-center">
              <Share2 className="h-4 w-4" />
            </span>
          </button>
        </div>
      </div>

      {/* Desktop prev/next navigation */}
      <div className="flex lg:flex-col items-center gap-2">
        <button
          disabled={index === 0}
          onClick={() => setIndex((i) => Math.max(0, i - 1))}
          className="h-10 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] flex items-center justify-center disabled:opacity-30 hover:bg-[var(--surface-hover)] transition-colors"
          aria-label="Previous Short"
        >
          <ChevronUp className="h-4 w-4" />
        </button>
        <span className="text-[11px] font-mono text-[var(--text-muted)] tabular-nums">
          {index + 1}/{shorts.length}
        </span>
        <button
          disabled={index === shorts.length - 1}
          onClick={() => setIndex((i) => Math.min(shorts.length - 1, i + 1))}
          className="h-10 w-10 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] flex items-center justify-center disabled:opacity-30 hover:bg-[var(--surface-hover)] transition-colors"
          aria-label="Next Short"
        >
          <ChevronDown className="h-4 w-4" />
        </button>
      </div>

      {/* Comments panel */}
      {commentsOpen && (
        <div className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 flex flex-col max-h-[75vh]">
          <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
            <h3 className="text-sm font-semibold">Comments · {shortComments.length}</h3>
            <button onClick={() => setCommentsOpen(false)} className="p-1 hover:bg-[var(--surface-hover)] rounded-md">
              <X className="h-4 w-4" />
            </button>
          </div>
          <div className="flex-1 overflow-y-auto py-3 space-y-3 min-h-[160px]">
            {shortComments.length === 0 ? (
              <p className="text-xs text-[var(--text-muted)]">Start the conversation on this Short.</p>
            ) : (
              shortComments.map((c) => (
                <div key={c.id} className="group flex items-start justify-between gap-2 text-xs">
                  <div className="space-y-0.5 min-w-0">
                    <div className="font-semibold text-[var(--text-primary)]">{c.authorName}</div>
                    <p className="text-[var(--text-secondary)] leading-relaxed break-words">{c.body}</p>
                    <button
                      onClick={() => onReportComment(c.id)}
                      className="text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                    >
                      Report
                    </button>
                  </div>
                  <button
                    onClick={() => onDeleteComment(c.id)}
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] shrink-0"
                    aria-label="Delete comment"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              ))
            )}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!draftComment.trim()) return;
              onAddComment(current.id, draftComment.trim());
              setDraftComment('');
            }}
            className="pt-3 border-t border-[var(--border-hairline)] flex gap-2"
          >
            <input
              value={draftComment}
              onChange={(e) => setDraftComment(e.target.value)}
              placeholder="Add a comment..."
              className="flex-1 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs focus:outline-none"
            />
            <button
              type="submit"
              className="px-3 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)]"
              aria-label="Send comment"
            >
              <Send className="h-3.5 w-3.5" />
            </button>
          </form>
        </div>
      )}

      {/* Upload Short modal */}
      {uploadOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-md rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-hairline)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">Publish a Short</h3>
              <button onClick={() => setUploadOpen(false)} className="p-1 rounded hover:bg-[var(--surface-hover)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            {uploadErr && <div className="text-xs px-3 py-2 rounded-lg bg-[var(--surface-subtle)]">{uploadErr}</div>}
            <div className="grid grid-cols-2 gap-2.5">
              <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-4 text-xs cursor-pointer hover:bg-[var(--surface-hover)]">
                <UploadCloud className="h-4 w-4" />
                <span>{newUrl ? 'Video ready' : 'Upload vertical MP4'}</span>
                <input
                  type="file"
                  accept="video/mp4,video/webm,video/quicktime"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadAsset(f, 'video');
                  }}
                />
              </label>
              <label className="flex flex-col items-center justify-center gap-1.5 rounded-xl border border-dashed border-[var(--border-hairline)] bg-[var(--surface-subtle)] p-4 text-xs cursor-pointer hover:bg-[var(--surface-hover)]">
                <ImageIcon className="h-4 w-4" />
                <span>{newThumb ? 'Cover attached' : 'Upload cover'}</span>
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadAsset(f, 'thumb');
                  }}
                />
              </label>
            </div>
            <input
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Short title"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            <textarea
              value={newDesc}
              onChange={(e) => setNewDesc(e.target.value)}
              rows={2}
              placeholder="Description and hashtags"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            <input
              value={newAudio}
              onChange={(e) => setNewAudio(e.target.value)}
              placeholder="Audio credit"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            <input
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              placeholder="Or paste MP4 URL"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs font-mono"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setUploadOpen(false)}
                className="px-4 py-2 text-xs rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
              >
                Cancel
              </button>
              <button
                disabled={uploadingFile || !newTitle.trim() || !newUrl.trim()}
                onClick={async () => {
                  if (!newTitle.trim() || !newUrl.trim()) return;
                  await onCreateShort({
                    title: newTitle.trim(),
                    description: newDesc.trim(),
                    audioLabel: newAudio.trim() || 'Original audio',
                    videoUrl: newUrl.trim(),
                    thumbnailUrl: newThumb || undefined,
                  });
                  setNewTitle('');
                  setNewDesc('');
                  setNewUrl('');
                  setNewThumb('');
                  setIndex(0);
                  setUploadOpen(false);
                }}
                className="px-4 py-2 text-xs font-medium rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] disabled:opacity-40"
              >
                {uploadingFile ? 'Uploading...' : 'Publish'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

