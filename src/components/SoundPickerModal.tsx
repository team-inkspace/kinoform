import React, { useEffect, useRef, useState } from 'react';
import {
  Search,
  Play,
  Pause,
  Music2,
  Download,
  Upload,
  Check,
  X,
  Bookmark,
  Trash2,
  Loader2,
} from 'lucide-react';
import { SoundTrack } from '../types';

interface SoundLibraryProps {
  mode?: 'modal' | 'page';
  savedSounds: SoundTrack[];
  onSavedSoundsChange?: (sounds: SoundTrack[]) => void;
  onSelect?: (sound: SoundTrack) => void;
  onClose?: () => void;
  selectedId?: string | null;
}

const PRESET_MOODS = ['ambient', 'lo-fi', 'cinematic', 'piano', 'acoustic', 'rain', 'electronic', 'beats'];

function formatDur(sec: number) {
  if (!sec || !Number.isFinite(sec)) return 'Audio';
  const m = Math.floor(sec / 60);
  const s = Math.floor(sec % 60);
  return `${m}:${String(s).padStart(2, '0')}`;
}

export function SoundLibrary({
  mode = 'page',
  savedSounds,
  onSavedSoundsChange,
  onSelect,
  onClose,
  selectedId,
}: SoundLibraryProps) {
  const [query, setQuery] = useState('ambient');
  const [results, setResults] = useState<SoundTrack[]>([]);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<'discover' | 'saved'>('discover');
  const [playingId, setPlayingId] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [freesoundActive, setFreesoundActive] = useState(false);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const search = async (term: string) => {
    setLoading(true);
    setError(null);
    try {
      const res = await fetch(`/api/sounds/search?q=${encodeURIComponent(term.trim() || 'ambient')}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not search sounds.');
      setResults(Array.isArray(data.sounds) ? data.sounds : []);
      setFreesoundActive(Boolean(data.freesoundConfigured));
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    search('ambient');
    return () => {
      if (audioRef.current) {
        audioRef.current.pause();
        audioRef.current = null;
      }
    };
  }, []);

  const togglePlay = (sound: SoundTrack) => {
    if (playingId === sound.id) {
      audioRef.current?.pause();
      setPlayingId(null);
      return;
    }
    if (audioRef.current) {
      audioRef.current.pause();
    }
    const audio = new Audio(sound.previewUrl);
    audio.crossOrigin = 'anonymous';
    audio.onended = () => setPlayingId(null);
    audio.onerror = () => {
      setPlayingId(null);
      setError('This audio source could not be previewed directly.');
    };
    audioRef.current = audio;
    setPlayingId(sound.id);
    audio.play().catch(() => {
      setPlayingId(null);
      setError('Click again to allow browser audio playback.');
    });
  };

  const handleUploadAudio = async (file: File) => {
    setError(null);
    setUploading(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const up = await fetch('/api/upload/media', { method: 'POST', body: fd });
      const upData = await up.json();
      if (!up.ok) throw new Error(upData.error || 'Audio upload failed.');

      let dur = 0;
      try {
        const probe = document.createElement('audio');
        probe.src = upData.url;
        await new Promise<void>((res) => {
          probe.onloadedmetadata = () => {
            dur = Math.round(probe.duration || 0);
            res();
          };
          probe.onerror = () => res();
          setTimeout(res, 1500);
        });
      } catch {
        // Ignore duration probe
      }

      const saveRes = await fetch('/api/sounds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '),
          artist: 'Uploaded by you',
          durationSeconds: dur,
          previewUrl: upData.url,
          downloadUrl: upData.url,
          source: 'upload',
          license: 'Original upload',
        }),
      });
      const saved = await saveRes.json();
      if (saveRes.ok) {
        const next = [saved, ...savedSounds.filter((s) => s.id !== saved.id)];
        onSavedSoundsChange?.(next);
        setTab('saved');
      }
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
    }
  };

  const handleSave = async (sound: SoundTrack) => {
    try {
      const res = await fetch('/api/sounds', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(sound),
      });
      if (res.ok) {
        const saved = await res.json();
        if (!savedSounds.some((s) => s.previewUrl === saved.previewUrl)) {
          onSavedSoundsChange?.([saved, ...savedSounds]);
        }
      }
    } catch {
      // Ignore
    }
  };

  const handleDeleteSaved = async (id: string) => {
    await fetch(`/api/sounds/${id}`, { method: 'DELETE' });
    onSavedSoundsChange?.(savedSounds.filter((s) => s.id !== id));
  };

  const list = tab === 'discover' ? results : savedSounds;

  const content = (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="h-9 w-9 rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center justify-center shrink-0">
            <Music2 className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <h2 className={`${mode === 'page' ? 'text-xl' : 'text-base'} font-semibold tracking-tight truncate`}>
              Free Sounds
            </h2>
            <p className="text-[11px] text-[var(--text-muted)] truncate">
              {freesoundActive ? 'Freesound · iTunes · Wikimedia Commons' : 'iTunes Previews · Wikimedia Commons'} · for Shorts, Stories &amp; Editor
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-xs font-medium hover:bg-[var(--surface-hover)] cursor-pointer">
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>{uploading ? 'Uploading...' : 'Upload audio'}</span>
            <input
              type="file"
              accept="audio/*,.mp3,.wav,.ogg,.m4a,.aac"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) handleUploadAudio(f);
                e.target.value = '';
              }}
            />
          </label>
          {mode === 'modal' && onClose && (
            <button
              onClick={() => {
                audioRef.current?.pause();
                onClose();
              }}
              className="h-9 w-9 rounded-lg border border-[var(--border-hairline)] flex items-center justify-center hover:bg-[var(--surface-hover)]"
              aria-label="Close sounds"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {/* Tabs + Search */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-hairline)] pb-3">
        <div className="flex items-center gap-4 text-xs">
          <button
            onClick={() => setTab('discover')}
            className={`pb-1 border-b-2 transition-colors ${
              tab === 'discover'
                ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Discover
          </button>
          <button
            onClick={() => setTab('saved')}
            className={`pb-1 border-b-2 transition-colors ${
              tab === 'saved'
                ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            Saved ({savedSounds.length})
          </button>
        </div>

        {tab === 'discover' && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              search(query);
            }}
            className="flex items-center gap-2 flex-1 max-w-sm"
          >
            <div className="relative flex-1">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search free sounds or tracks..."
                className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] pl-8 pr-3 py-1.5 text-xs"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-3.5 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
            >
              Search
            </button>
          </form>
        )}
      </div>

      {tab === 'discover' && (
        <div className="flex items-center gap-1.5 overflow-x-auto no-scrollbar pb-1">
          {PRESET_MOODS.map((m) => (
            <button
              key={m}
              onClick={() => {
                setQuery(m);
                search(m);
              }}
              className={`px-3 py-1 rounded-md text-[11px] capitalize border whitespace-nowrap shrink-0 ${
                query.toLowerCase() === m
                  ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-medium'
                  : 'border-[var(--border-hairline)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
              }`}
            >
              {m}
            </button>
          ))}
        </div>
      )}

      {error && (
        <div className="text-xs px-3.5 py-2.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-[var(--text-secondary)]">
          {error}
        </div>
      )}

      {/* Results list */}
      <div className={`space-y-1.5 ${mode === 'modal' ? 'max-h-[420px] overflow-y-auto pr-1' : ''}`}>
        {loading ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)] flex items-center justify-center gap-2">
            <Loader2 className="h-4 w-4 animate-spin" /> Searching free audio catalogs...
          </div>
        ) : list.length === 0 ? (
          <div className="py-12 text-center text-xs text-[var(--text-muted)] border border-[var(--border-hairline)] rounded-xl bg-[var(--surface-elevated)]">
            {tab === 'saved'
              ? 'No saved sounds yet. Bookmark a track from Discover or upload your own audio.'
              : 'No tracks matched that search. Try another mood or keyword.'}
          </div>
        ) : (
          list.map((s) => {
            const isPlaying = playingId === s.id;
            const isSaved = savedSounds.some((x) => x.previewUrl === s.previewUrl);
            const isSelected = selectedId === s.id;
            return (
              <div
                key={s.id}
                className={`flex items-center gap-3 p-2.5 rounded-xl border transition-colors ${
                  isSelected
                    ? 'border-[var(--text-primary)] bg-[var(--surface-hover)]'
                    : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-subtle)]'
                }`}
              >
                <button
                  onClick={() => togglePlay(s)}
                  className="relative h-10 w-10 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] overflow-hidden flex items-center justify-center shrink-0"
                  aria-label={isPlaying ? 'Pause' : 'Play preview'}
                >
                  {s.coverUrl ? (
                    <img src={s.coverUrl} alt="" className="h-full w-full object-cover opacity-70 grayscale" />
                  ) : null}
                  <span className="absolute inset-0 flex items-center justify-center bg-black/35 text-white">
                    {isPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5 ml-0.5" />}
                  </span>
                </button>

                <div className="min-w-0 flex-1">
                  <div className="text-xs font-semibold truncate">{s.title}</div>
                  <div className="text-[11px] text-[var(--text-muted)] truncate flex items-center gap-1.5">
                    <span>{s.artist}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">{formatDur(s.durationSeconds)}</span>
                    <span aria-hidden="true">·</span>
                    <span className="capitalize">{s.source}</span>
                  </div>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <a
                    href={s.downloadUrl || s.previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    download
                    className="h-8 w-8 rounded-lg border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:bg-[var(--surface-hover)]"
                    title="Export / open audio"
                    aria-label="Export audio"
                  >
                    <Download className="h-3.5 w-3.5" />
                  </a>

                  {tab === 'saved' ? (
                    <button
                      onClick={() => handleDeleteSaved(s.id)}
                      className="h-8 w-8 rounded-lg border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      aria-label="Remove saved sound"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  ) : (
                    <button
                      onClick={() => handleSave(s)}
                      disabled={isSaved}
                      className="h-8 w-8 rounded-lg border border-[var(--border-hairline)] flex items-center justify-center text-[var(--text-secondary)] hover:text-[var(--text-primary)] disabled:opacity-40"
                      title={isSaved ? 'Saved' : 'Save sound'}
                      aria-label="Save sound"
                    >
                      <Bookmark className={`h-3.5 w-3.5 ${isSaved ? 'fill-current' : ''}`} />
                    </button>
                  )}

                  {onSelect && (
                    <button
                      onClick={() => {
                        audioRef.current?.pause();
                        onSelect(s);
                      }}
                      className="inline-flex items-center gap-1 px-3 h-8 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-[11px] font-semibold"
                    >
                      {isSelected ? <Check className="h-3 w-3" /> : null}
                      {isSelected ? 'Selected' : 'Use'}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  if (mode === 'modal') {
    return (
      <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="w-full max-w-2xl rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 shadow-2xl">
          {content}
        </div>
      </div>
    );
  }

  return <div className="max-w-4xl mx-auto pb-16">{content}</div>;
}
