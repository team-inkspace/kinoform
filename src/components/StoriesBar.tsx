import React, { useEffect, useRef, useState } from 'react';
import {
  Plus,
  X,
  ChevronLeft,
  ChevronRight,
  Music2,
  Eye,
  Heart,
  Trash2,
  Upload,
  Type,
  Send,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { StoryItem, UserProfile, SoundTrack } from '../types';
import { SoundLibrary } from './SoundPickerModal';
import { formatRelativeDate } from '../lib/format';

interface StoriesBarProps {
  stories: StoryItem[];
  profile: UserProfile | null;
  savedSounds: SoundTrack[];
  onSavedSoundsChange: (sounds: SoundTrack[]) => void;
  onStoryCreated: (story: StoryItem) => void;
  onStoryDeleted: (id: string) => void;
  onReplyToAuthor?: (story: StoryItem, text: string) => void;
}

const TONE_CLASSES: Record<string, string> = {
  obsidian: 'bg-neutral-950 text-white',
  charcoal: 'bg-neutral-800 text-white',
  slate: 'bg-zinc-900 text-zinc-100',
  bone: 'bg-neutral-100 text-neutral-950',
};

const STORY_FILTERS: Array<{ id: string; label: string; css: string }> = [
  { id: 'none', label: 'Original', css: 'none' },
  { id: 'noir', label: 'Noir', css: 'grayscale(1) contrast(1.2)' },
  { id: 'silver', label: 'Silver', css: 'grayscale(1) brightness(1.08)' },
  { id: 'warm', label: 'Warm', css: 'sepia(0.32) contrast(1.08)' },
];

export function StoriesBar({
  stories,
  profile,
  savedSounds,
  onSavedSoundsChange,
  onStoryCreated,
  onStoryDeleted,
  onReplyToAuthor,
}: StoriesBarProps) {
  const [viewerIndex, setViewerIndex] = useState<number | null>(null);
  const [composerOpen, setComposerOpen] = useState(false);
  const [progress, setProgress] = useState(0);
  const [muted, setMuted] = useState(false);
  const [replyText, setReplyText] = useState('');

  // Composer state
  const [mediaType, setMediaType] = useState<'text' | 'image' | 'video'>('text');
  const [textContent, setTextContent] = useState('');
  const [caption, setCaption] = useState('');
  const [bgTone, setBgTone] = useState<'obsidian' | 'slate' | 'bone' | 'charcoal'>('obsidian');
  const [filter, setFilter] = useState('none');
  const [mediaUrl, setMediaUrl] = useState('');
  const [uploading, setUploading] = useState(false);
  const [posting, setPosting] = useState(false);
  const [sound, setSound] = useState<SoundTrack | null>(null);
  const [soundOpen, setSoundOpen] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const myId = profile?.id || 'u-local-creator';
  const activeStory = viewerIndex !== null ? stories[viewerIndex] : null;

  // Progress timer + view tracking when viewing a story
  useEffect(() => {
    if (viewerIndex === null || !activeStory) {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
      return;
    }

    fetch(`/api/stories/${activeStory.id}/view`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ viewerId: myId }),
    }).catch(() => {});

    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
    }
    if (activeStory.sound?.previewUrl) {
      const a = new Audio(activeStory.sound.previewUrl);
      a.muted = muted;
      a.loop = true;
      audioRef.current = a;
      a.play().catch(() => {});
    }

    setProgress(0);
    const stepMs = 80;
    const totalMs = activeStory.mediaType === 'video' ? 12000 : 6000;
    const id = window.setInterval(() => {
      setProgress((p) => {
        const next = p + (stepMs / totalMs) * 100;
        if (next >= 100) {
          if (viewerIndex < stories.length - 1) setViewerIndex(viewerIndex + 1);
          else setViewerIndex(null);
          return 0;
        }
        return next;
      });
    }, stepMs);

    return () => {
      window.clearInterval(id);
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, [viewerIndex, activeStory?.id]);

  useEffect(() => {
    if (audioRef.current) audioRef.current.muted = muted;
  }, [muted]);

  const handleUploadMedia = async (file: File) => {
    setErr(null);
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
      setErr((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleCreateStory = async (e: React.FormEvent) => {
    e.preventDefault();
    setErr(null);
    setPosting(true);
    try {
      const res = await fetch('/api/stories', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ownerId: myId,
          authorName: profile?.displayName || 'Creator',
          authorHandle: profile ? `@${profile.username}` : '@creator',
          authorAvatar: profile?.avatarUrl || '',
          mediaType,
          mediaUrl: mediaType !== 'text' ? mediaUrl : undefined,
          caption: caption.trim(),
          textContent: textContent.trim(),
          bgTone,
          filter,
          sound,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not post story.');
      onStoryCreated(data);
      setComposerOpen(false);
      setTextContent('');
      setCaption('');
      setMediaUrl('');
      setSound(null);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setPosting(false);
    }
  };

  return (
    <>
      <div className="flex items-center gap-3 overflow-x-auto no-scrollbar pb-1">
        {/* Add Story tile */}
        <button
          onClick={() => setComposerOpen(true)}
          className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group"
        >
          <div className="h-14 w-14 rounded-full border border-dashed border-[var(--border-hairline)] bg-[var(--surface-elevated)] group-hover:border-[var(--text-primary)] flex items-center justify-center transition-colors">
            <Plus className="h-5 w-5 text-[var(--text-primary)]" />
          </div>
          <span className="text-[11px] text-[var(--text-secondary)] truncate w-full text-center">Add story</span>
        </button>

        {stories.map((st, idx) => {
          const seen = st.viewedBy?.includes(myId);
          return (
            <button
              key={st.id}
              onClick={() => setViewerIndex(idx)}
              className="flex flex-col items-center gap-1.5 shrink-0 w-[68px] group"
            >
              <div
                className={`p-[2px] rounded-full ${
                  seen
                    ? 'bg-[var(--border-hairline)]'
                    : 'bg-gradient-to-tr from-neutral-500 via-neutral-200 to-white dark:from-neutral-600 dark:via-neutral-300 dark:to-white'
                }`}
              >
                <div className="h-[52px] w-[52px] rounded-full overflow-hidden border-2 border-[var(--surface-canvas)] bg-[var(--surface-subtle)] flex items-center justify-center">
                  {st.mediaType === 'image' && st.mediaUrl ? (
                    <img src={st.mediaUrl} alt={st.authorName} className="h-full w-full object-cover" />
                  ) : st.authorAvatar ? (
                    <img src={st.authorAvatar} alt={st.authorName} className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-xs font-semibold uppercase">{st.authorName.slice(0, 2)}</span>
                  )}
                </div>
              </div>
              <span className="text-[11px] text-[var(--text-primary)] truncate w-full text-center">
                {st.authorName.split(' ')[0]}
              </span>
            </button>
          );
        })}
      </div>

      {/* Create Story Modal */}
      {composerOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateStory}
            className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">New story (24h)</h3>
              <button
                type="button"
                onClick={() => setComposerOpen(false)}
                className="h-8 w-8 rounded-lg hover:bg-[var(--surface-hover)] flex items-center justify-center"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {err && (
              <div className="text-xs px-3 py-2 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                {err}
              </div>
            )}

            <div className="flex gap-2 text-xs">
              <button
                type="button"
                onClick={() => setMediaType('text')}
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border ${
                  mediaType === 'text' ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold' : 'border-[var(--border-hairline)]'
                }`}
              >
                <Type className="h-3.5 w-3.5" /> Text
              </button>
              <label
                className={`flex-1 inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border cursor-pointer ${
                  mediaType !== 'text' ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold' : 'border-[var(--border-hairline)]'
                }`}
              >
                <Upload className="h-3.5 w-3.5" /> {uploading ? 'Uploading...' : 'Photo / Video'}
                <input
                  type="file"
                  accept="image/*,video/*"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleUploadMedia(f);
                  }}
                />
              </label>
            </div>

            {/* Live Story Card Preview */}
            <div
              className={`aspect-[9/14] max-h-[300px] w-full rounded-xl overflow-hidden flex items-center justify-center relative border border-[var(--border-hairline)] ${
                mediaType === 'text' ? TONE_CLASSES[bgTone] : 'bg-black'
              }`}
            >
              {mediaType === 'text' ? (
                <textarea
                  value={textContent}
                  onChange={(e) => setTextContent(e.target.value)}
                  maxLength={280}
                  placeholder="Share a quick thought..."
                  className="w-full h-full bg-transparent text-center p-6 text-lg font-semibold resize-none focus:outline-none flex items-center justify-center"
                />
              ) : mediaType === 'video' && mediaUrl ? (
                <video
                  src={mediaUrl}
                  autoPlay
                  muted
                  loop
                  playsInline
                  style={{ filter: STORY_FILTERS.find((f) => f.id === filter)?.css }}
                  className="w-full h-full object-cover"
                />
              ) : mediaUrl ? (
                <img
                  src={mediaUrl}
                  alt="Story preview"
                  style={{ filter: STORY_FILTERS.find((f) => f.id === filter)?.css }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <span className="text-xs text-neutral-400">Upload a photo or short clip</span>
              )}

              {sound && (
                <div className="absolute bottom-3 left-3 right-3 px-3 py-1.5 rounded-full bg-black/70 text-white text-[11px] flex items-center gap-1.5 truncate">
                  <Music2 className="h-3 w-3 shrink-0" />
                  <span className="truncate">{sound.title} · {sound.artist}</span>
                </div>
              )}
            </div>

            {mediaType === 'text' ? (
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-muted)]">Backdrop:</span>
                {(['obsidian', 'charcoal', 'slate', 'bone'] as const).map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => setBgTone(t)}
                    className={`h-6 w-6 rounded-full border ${TONE_CLASSES[t]} ${
                      bgTone === t ? 'ring-2 ring-[var(--text-primary)] ring-offset-2 ring-offset-[var(--surface-elevated)]' : 'border-[var(--border-hairline)]'
                    }`}
                    aria-label={t}
                  />
                ))}
              </div>
            ) : (
              <div className="space-y-2">
                <div className="flex items-center gap-1.5 text-xs">
                  {STORY_FILTERS.map((f) => (
                    <button
                      key={f.id}
                      type="button"
                      onClick={() => setFilter(f.id)}
                      className={`px-2.5 py-1 rounded-md border ${
                        filter === f.id ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-medium' : 'border-[var(--border-hairline)]'
                      }`}
                    >
                      {f.label}
                    </button>
                  ))}
                </div>
                <input
                  value={caption}
                  onChange={(e) => setCaption(e.target.value)}
                  placeholder="Optional caption..."
                  className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
                />
              </div>
            )}

            <div className="flex items-center justify-between gap-2 pt-2 border-t border-[var(--border-hairline)]">
              <button
                type="button"
                onClick={() => setSoundOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
              >
                <Music2 className="h-3.5 w-3.5" /> {sound ? 'Change sound' : 'Add music'}
              </button>
              <button
                type="submit"
                disabled={posting || uploading || (mediaType === 'text' ? !textContent.trim() : !mediaUrl)}
                className="px-5 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
              >
                {posting ? 'Sharing...' : 'Share story'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Fullscreen Story Viewer */}
      {viewerIndex !== null && activeStory && (
        <div className="fixed inset-0 z-50 bg-black flex items-center justify-center p-2 sm:p-4">
          <div className="relative w-full max-w-[420px] h-[min(92vh,760px)] rounded-2xl overflow-hidden bg-neutral-950 border border-white/10 flex flex-col">
            {/* Progress bars */}
            <div className="absolute top-3 left-3 right-3 z-20 flex gap-1">
              {stories.map((s, i) => (
                <div key={s.id} className="h-0.5 flex-1 bg-white/25 rounded-full overflow-hidden">
                  <div
                    className="h-full bg-white transition-all duration-75"
                    style={{
                      width: i < viewerIndex ? '100%' : i === viewerIndex ? `${progress}%` : '0%',
                    }}
                  />
                </div>
              ))}
            </div>

            {/* Header */}
            <div className="absolute top-6 left-3 right-3 z-20 flex items-center justify-between gap-2 text-white">
              <div className="flex items-center gap-2 min-w-0">
                <div className="h-8 w-8 rounded-full overflow-hidden bg-white/15 flex items-center justify-center shrink-0 text-[11px] font-semibold">
                  {activeStory.authorAvatar ? (
                    <img src={activeStory.authorAvatar} alt="" className="h-full w-full object-cover" />
                  ) : (
                    activeStory.authorName.slice(0, 2).toUpperCase()
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold truncate">{activeStory.authorName}</div>
                  <div className="text-[10px] text-neutral-300 flex items-center gap-1.5">
                    <span>{formatRelativeDate(activeStory.createdAt)}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-0.5 tabular-nums">
                      <Eye className="h-2.5 w-2.5" /> {activeStory.viewCount || 1}
                    </span>
                  </div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {activeStory.sound && (
                  <button
                    onClick={() => setMuted((m) => !m)}
                    className="h-8 w-8 rounded-full bg-black/40 flex items-center justify-center hover:bg-black/70"
                    aria-label={muted ? 'Unmute' : 'Mute'}
                  >
                    {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
                  </button>
                )}
                {(activeStory.ownerId === myId || profile?.role === 'admin') && (
                  <button
                    onClick={async () => {
                      await fetch(`/api/stories/${activeStory.id}`, { method: 'DELETE' });
                      onStoryDeleted(activeStory.id);
                      setViewerIndex(null);
                    }}
                    className="h-8 w-8 rounded-full bg-black/40 flex items-center justify-center hover:bg-black/70"
                    aria-label="Delete story"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
                <button
                  onClick={() => setViewerIndex(null)}
                  className="h-8 w-8 rounded-full bg-black/40 flex items-center justify-center hover:bg-black/70"
                  aria-label="Close"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
            </div>

            {/* Body */}
            <div
              className={`flex-1 flex items-center justify-center relative ${
                activeStory.mediaType === 'text' ? TONE_CLASSES[activeStory.bgTone || 'obsidian'] : 'bg-black'
              }`}
            >
              {activeStory.mediaType === 'text' ? (
                <p className="px-8 text-center text-2xl font-semibold leading-snug break-words">
                  {activeStory.textContent}
                </p>
              ) : activeStory.mediaType === 'video' ? (
                <video
                  src={activeStory.mediaUrl}
                  autoPlay
                  playsInline
                  muted={muted}
                  loop
                  style={{ filter: STORY_FILTERS.find((f) => f.id === activeStory.filter)?.css }}
                  className="w-full h-full object-cover"
                />
              ) : (
                <img
                  src={activeStory.mediaUrl}
                  alt=""
                  style={{ filter: STORY_FILTERS.find((f) => f.id === activeStory.filter)?.css }}
                  className="w-full h-full object-cover"
                />
              )}

              {/* Prev / Next tap areas */}
              {viewerIndex > 0 && (
                <button
                  onClick={() => setViewerIndex(viewerIndex - 1)}
                  className="absolute left-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/75"
                  aria-label="Previous story"
                >
                  <ChevronLeft className="h-4 w-4" />
                </button>
              )}
              {viewerIndex < stories.length - 1 && (
                <button
                  onClick={() => setViewerIndex(viewerIndex + 1)}
                  className="absolute right-2 top-1/2 -translate-y-1/2 h-9 w-9 rounded-full bg-black/45 text-white flex items-center justify-center hover:bg-black/75"
                  aria-label="Next story"
                >
                  <ChevronRight className="h-4 w-4" />
                </button>
              )}
            </div>

            {/* Footer caption + sound + reply */}
            <div className="absolute bottom-0 inset-x-0 z-20 p-3.5 bg-gradient-to-t from-black/90 via-black/55 to-transparent space-y-2.5 text-white">
              {activeStory.caption && <p className="text-xs leading-relaxed">{activeStory.caption}</p>}
              {activeStory.sound && (
                <div className="inline-flex items-center gap-1.5 text-[11px] text-neutral-200">
                  <Music2 className="h-3 w-3" /> {activeStory.sound.title} · {activeStory.sound.artist}
                </div>
              )}
              <div className="flex items-center gap-2">
                <form
                  onSubmit={(e) => {
                    e.preventDefault();
                    if (!replyText.trim()) return;
                    onReplyToAuthor?.(activeStory, replyText.trim());
                    setReplyText('');
                  }}
                  className="flex-1 flex items-center gap-2"
                >
                  <input
                    value={replyText}
                    onChange={(e) => setReplyText(e.target.value)}
                    placeholder={`Reply to ${activeStory.authorName.split(' ')[0]}...`}
                    className="flex-1 min-w-0 rounded-full bg-white/10 border border-white/20 px-3.5 py-2 text-xs placeholder:text-neutral-300 focus:outline-none"
                  />
                  <button
                    type="submit"
                    disabled={!replyText.trim()}
                    className="h-8 w-8 rounded-full bg-white text-black flex items-center justify-center disabled:opacity-40 shrink-0"
                    aria-label="Send reply"
                  >
                    <Send className="h-3.5 w-3.5" />
                  </button>
                </form>
                <button
                  onClick={() => {
                    fetch(`/api/stories/${activeStory.id}/react`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ emoji: 'heart' }),
                    }).catch(() => {});
                  }}
                  className="h-8 w-8 rounded-full bg-white/15 flex items-center justify-center hover:bg-white/30 shrink-0"
                  aria-label="Like story"
                >
                  <Heart className="h-4 w-4" />
                </button>
              </div>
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
    </>
  );
}
