import React, { useState, useRef, useEffect } from 'react';
import {
  UploadCloud,
  Image as ImageIcon,
  FileText,
  X,
  CheckCircle2,
  AlertCircle,
  Scissors,
  Music2,
  Film,
  Smartphone,
} from 'lucide-react';
import { Video, ShortItem, UserProfile, SoundTrack } from '../types';
import { VideoEditor } from './VideoEditor';
import { SoundLibrary } from './SoundPickerModal';

interface UploadViewProps {
  profile: UserProfile | null;
  savedSounds: SoundTrack[];
  onSavedSoundsChange: (sounds: SoundTrack[]) => void;
  onPublished: (video: Video) => void;
  onShortPublished?: (short: ShortItem) => void;
  onCancel: () => void;
}

const CATEGORIES = ['Education', 'Technology', 'Music', 'Entertainment', 'Gaming', 'Podcasts', 'Sports', 'News'];

export function UploadView({
  profile,
  savedSounds,
  onSavedSoundsChange,
  onPublished,
  onShortPublished,
  onCancel,
}: UploadViewProps) {
  const [publishKind, setPublishKind] = useState<'video' | 'short'>('video');
  const [videoFile, setVideoFile] = useState<File | null>(null);
  const [localPreviewUrl, setLocalPreviewUrl] = useState('');
  const [showEditor, setShowEditor] = useState(false);

  const [uploadedVideoUrl, setUploadedVideoUrl] = useState('');
  const [thumbUrl, setThumbUrl] = useState('');
  const [vttUrl, setVttUrl] = useState('');
  const [uploadPct, setUploadPct] = useState(0);
  const [uploading, setUploading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [dragActive, setDragActive] = useState(false);

  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [category, setCategory] = useState('Technology');
  const [tags, setTags] = useState('');
  const [hashtags, setHashtags] = useState('');
  const [visibility, setVisibility] = useState<Video['visibility']>('public');
  const [audience, setAudience] = useState<Video['audience']>('general');
  const [allowDownloads, setAllowDownloads] = useState(false);
  const [scheduledAt, setScheduledAt] = useState('');
  const [detectedDuration, setDetectedDuration] = useState(0);
  const [selectedSound, setSelectedSound] = useState<SoundTrack | null>(null);
  const [soundPickerOpen, setSoundPickerOpen] = useState(false);

  const xhrRef = useRef<XMLHttpRequest | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    return () => {
      if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    };
  }, [localPreviewUrl]);

  const uploadSingleFile = (file: File, trackProgress: boolean): Promise<string> => {
    return new Promise((resolve, reject) => {
      const formData = new FormData();
      formData.append('file', file);
      const xhr = new XMLHttpRequest();
      if (trackProgress) xhrRef.current = xhr;
      xhr.open('POST', '/api/upload/media');
      if (trackProgress) {
        xhr.upload.onprogress = (ev) => {
          if (ev.lengthComputable) setUploadPct(Math.round((ev.loaded / ev.total) * 100));
        };
      }
      xhr.onload = () => {
        try {
          const parsed = JSON.parse(xhr.responseText);
          if (xhr.status >= 200 && xhr.status < 300 && parsed.url) {
            resolve(parsed.url);
          } else {
            reject(new Error(parsed.error || 'Upload failed.'));
          }
        } catch {
          reject(new Error(`Upload failed (HTTP ${xhr.status}).`));
        }
      };
      xhr.onerror = () => reject(new Error('Network error during upload.'));
      xhr.onabort = () => reject(new Error('Upload cancelled.'));
      xhr.send(formData);
    });
  };

  const handleVideoPick = async (file: File) => {
    setError(null);
    const isVideoExt = /\.(mp4|webm|mov|mkv|m4v|avi|ogv|3gp|mpeg|mpg)$/i.test(file.name);
    if (!file.type.startsWith('video/') && !isVideoExt) {
      setError('Select a valid video file (MP4, WebM, MOV, MKV, AVI, or OGG).');
      return;
    }
    if (localPreviewUrl) URL.revokeObjectURL(localPreviewUrl);
    const objUrl = URL.createObjectURL(file);
    setLocalPreviewUrl(objUrl);
    setVideoFile(file);
    if (!title) setTitle(file.name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '));

    const probe = document.createElement('video');
    probe.preload = 'metadata';
    probe.onloadedmetadata = () => {
      setDetectedDuration(Math.round(probe.duration || 0));
    };
    probe.src = objUrl;

    setUploading(true);
    setUploadPct(0);
    try {
      const url = await uploadSingleFile(file, true);
      setUploadedVideoUrl(url);
      setUploadPct(100);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      xhrRef.current = null;
    }
  };

  const handleEditorExport = async (
    editedFile: File,
    _previewUrl: string,
    dur: number,
    sound?: SoundTrack | null
  ) => {
    setError(null);
    setVideoFile(editedFile);
    setDetectedDuration(dur);
    if (sound) setSelectedSound(sound);
    setUploading(true);
    setUploadPct(0);
    try {
      const url = await uploadSingleFile(editedFile, true);
      setUploadedVideoUrl(url);
      setUploadPct(100);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setUploading(false);
      xhrRef.current = null;
    }
  };

  const handleThumbnailDataUrl = async (dataUrl: string) => {
    try {
      const blob = await (await fetch(dataUrl)).blob();
      const file = new File([blob], 'cover-frame.jpg', { type: 'image/jpeg' });
      const url = await uploadSingleFile(file, false);
      setThumbUrl(url);
    } catch {
      setThumbUrl(dataUrl);
    }
  };

  const handleThumbnailPick = async (file: File) => {
    if (!file.type.startsWith('image/')) {
      setError('Thumbnail must be JPG, PNG, WebP, or GIF.');
      return;
    }
    try {
      const url = await uploadSingleFile(file, false);
      setThumbUrl(url);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handleVttPick = async (file: File) => {
    try {
      const url = await uploadSingleFile(file, false);
      setVttUrl(url);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const handlePublish = async (asDraft = false) => {
    setError(null);
    if (!title.trim()) {
      setError('Enter a title.');
      return;
    }
    if (!uploadedVideoUrl) {
      setError('Upload a video file before publishing.');
      return;
    }
    setSubmitting(true);
    try {
      const parsedHashtags = hashtags
        .split(/\s+/)
        .map((h) => (h.startsWith('#') ? h : h ? `#${h}` : ''))
        .filter(Boolean);

      if (publishKind === 'short') {
        const res = await fetch('/api/shorts', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            title: title.trim(),
            description: description.trim(),
            hashtags: parsedHashtags,
            audioLabel: selectedSound ? `${selectedSound.title} · ${selectedSound.artist}` : 'Original audio',
            sound: selectedSound || null,
            videoUrl: uploadedVideoUrl,
            thumbnailUrl: thumbUrl || undefined,
            durationSeconds: detectedDuration || 15,
            channelName: profile?.displayName || 'Creator Channel',
            channelHandle: profile ? `@${profile.username}` : '@creator',
            channelAvatar: profile?.avatarUrl,
          }),
        });
        const data = await res.json();
        if (!res.ok) throw new Error(data.error || 'Could not publish short.');
        onShortPublished?.(data);
        return;
      }

      const res = await fetch('/api/videos', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          title: title.trim(),
          description: description.trim(),
          category,
          tags: tags
            .split(',')
            .map((t) => t.trim())
            .filter(Boolean),
          hashtags: parsedHashtags,
          videoUrl: uploadedVideoUrl,
          thumbnailUrl: thumbUrl || undefined,
          durationSeconds: detectedDuration,
          visibility: asDraft ? 'draft' : visibility,
          audience,
          allowDownloads,
          scheduledAt: visibility === 'scheduled' && scheduledAt ? scheduledAt : undefined,
          subtitles: vttUrl ? [{ lang: 'en', label: 'English', src: vttUrl }] : [],
          channelName: profile?.displayName || 'Creator Channel',
          channelHandle: profile ? `@${profile.username}` : '@creator',
          channelAvatar: profile?.avatarUrl,
          ownerId: profile?.id,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Could not save video.');
      onPublished(data);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto py-4 space-y-6 pb-16">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Create &amp; Upload</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            Upload any video, trim &amp; edit right in the browser, mix free music, and publish as Video or Short.
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-[var(--border-hairline)] p-0.5 bg-[var(--surface-subtle)] text-xs">
            <button
              type="button"
              onClick={() => setPublishKind('video')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md ${
                publishKind === 'video' ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Film className="h-3.5 w-3.5" /> Video
            </button>
            <button
              type="button"
              onClick={() => setPublishKind('short')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md ${
                publishKind === 'short' ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-semibold' : 'text-[var(--text-secondary)]'
              }`}
            >
              <Smartphone className="h-3.5 w-3.5" /> Short
            </button>
          </div>
          <button
            onClick={onCancel}
            className="px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
          >
            Back
          </button>
        </div>
      </div>

      {error && (
        <div className="flex items-center gap-2.5 rounded-xl border border-neutral-400/40 bg-[var(--surface-elevated)] px-4 py-3 text-xs text-[var(--text-primary)]">
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span>{error}</span>
        </div>
      )}

      {/* Dropzone */}
      <div
        onDragOver={(e) => {
          e.preventDefault();
          setDragActive(true);
        }}
        onDragLeave={() => setDragActive(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragActive(false);
          const f = e.dataTransfer.files[0];
          if (f) handleVideoPick(f);
        }}
        className={`rounded-2xl border border-dashed p-8 text-center transition-colors ${
          dragActive
            ? 'border-[var(--text-primary)] bg-[var(--surface-hover)]'
            : 'border-[var(--border-hairline)] bg-[var(--surface-elevated)]'
        }`}
      >
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,.mp4,.webm,.mov,.mkv,.m4v,.avi,.ogv,.3gp"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) handleVideoPick(f);
            e.target.value = '';
          }}
        />
        {!videoFile ? (
          <div className="space-y-3">
            <div className="mx-auto h-12 w-12 rounded-full bg-[var(--surface-subtle)] flex items-center justify-center">
              <UploadCloud className="h-5 w-5 text-[var(--text-primary)]" />
            </div>
            <div className="space-y-1">
              <p className="text-sm font-medium">Drag and drop video file to upload</p>
              <p className="text-xs text-[var(--text-muted)]">MP4, WebM, MOV, MKV, AVI or OGG · up to 250 MB</p>
            </div>
            <button
              onClick={() => fileInputRef.current?.click()}
              className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
            >
              Select video
            </button>
          </div>
        ) : (
          <div className="max-w-lg mx-auto space-y-3">
            <div className="flex items-center justify-between gap-3 text-xs">
              <span className="font-medium truncate">{videoFile.name}</span>
              <span className="font-mono tabular-nums text-[var(--text-muted)]">{uploadPct}%</span>
            </div>
            <div className="h-1.5 w-full rounded-full bg-[var(--surface-subtle)] overflow-hidden">
              <div style={{ width: `${uploadPct}%` }} className="h-full bg-[var(--text-primary)] transition-all" />
            </div>
            <div className="flex flex-wrap items-center justify-center gap-3 text-xs">
              {uploading ? (
                <button
                  onClick={() => xhrRef.current?.abort()}
                  className="inline-flex items-center gap-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                >
                  <X className="h-3.5 w-3.5" /> Cancel upload
                </button>
              ) : uploadedVideoUrl ? (
                <span className="inline-flex items-center gap-1.5 text-[var(--text-primary)]">
                  <CheckCircle2 className="h-4 w-4" /> Uploaded and ready
                </span>
              ) : null}
              <button
                type="button"
                onClick={() => setShowEditor((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] font-medium"
              >
                <Scissors className="h-3.5 w-3.5" /> {showEditor ? 'Hide editor' : 'Edit video'}
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                Replace file
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Built-in In-Browser Video Editor */}
      {videoFile && localPreviewUrl && showEditor && (
        <VideoEditor
          sourceFile={videoFile}
          sourceUrl={localPreviewUrl}
          savedSounds={savedSounds}
          onSavedSoundsChange={onSavedSoundsChange}
          onExported={handleEditorExport}
          onThumbnailCaptured={handleThumbnailDataUrl}
        />
      )}

      {/* Metadata form */}
      <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_300px] gap-6">
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Title</label>
            <input
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              maxLength={140}
              placeholder={publishKind === 'short' ? 'Short caption title...' : 'Give your video a concise title'}
              className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-400"
            />
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-[var(--text-secondary)]">Description</label>
            <textarea
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              rows={4}
              placeholder="Chapters, credits, and context..."
              className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-400"
            />
          </div>

          {/* Background Sound Picker (especially for Shorts) */}
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <Music2 className="h-4 w-4 shrink-0" />
              <div className="min-w-0">
                <div className="font-medium truncate">
                  {selectedSound ? `${selectedSound.title} · ${selectedSound.artist}` : 'Original audio'}
                </div>
                <div className="text-[11px] text-[var(--text-muted)]">
                  Attach a free track for {publishKind === 'short' ? 'this Short' : 'background music'}
                </div>
              </div>
            </div>
            <div className="flex items-center gap-2">
              {selectedSound && (
                <button
                  type="button"
                  onClick={() => setSelectedSound(null)}
                  className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                >
                  Clear
                </button>
              )}
              <button
                type="button"
                onClick={() => setSoundPickerOpen(true)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] font-medium"
              >
                Choose sound
              </button>
            </div>
          </div>

          {publishKind === 'video' && (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Category</label>
                  <select
                    value={category}
                    onChange={(e) => setCategory(e.target.value)}
                    className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
                  >
                    {CATEGORIES.map((c) => (
                      <option key={c} value={c}>
                        {c}
                      </option>
                    ))}
                  </select>
                </div>
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Visibility</label>
                  <select
                    value={visibility}
                    onChange={(e) => setVisibility(e.target.value as Video['visibility'])}
                    className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
                  >
                    <option value="public">Public</option>
                    <option value="unlisted">Unlisted</option>
                    <option value="private">Private</option>
                    <option value="scheduled">Scheduled</option>
                  </select>
                </div>
              </div>

              {visibility === 'scheduled' && (
                <div className="space-y-1.5">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">Schedule date &amp; time</label>
                  <input
                    type="datetime-local"
                    value={scheduledAt}
                    onChange={(e) => setScheduledAt(e.target.value)}
                    className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
                  />
                </div>
              )}
            </>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Tags (comma separated)</label>
              <input
                value={tags}
                onChange={(e) => setTags(e.target.value)}
                placeholder="cinema, optics, documentary"
                className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-xs font-medium text-[var(--text-secondary)]">Hashtags</label>
              <input
                value={hashtags}
                onChange={(e) => setHashtags(e.target.value)}
                placeholder="#monochrome #film"
                className="w-full rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          {publishKind === 'video' && (
            <div className="flex flex-wrap items-center justify-between gap-4 pt-2 border-t border-[var(--border-hairline)]">
              <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowDownloads}
                  onChange={(e) => setAllowDownloads(e.target.checked)}
                  className="accent-neutral-900 dark:accent-white"
                />
                Allow viewer download
              </label>
              <div className="flex items-center gap-2 text-xs">
                <span className="text-[var(--text-secondary)]">Audience:</span>
                <select
                  value={audience}
                  onChange={(e) => setAudience(e.target.value as Video['audience'])}
                  className="rounded-lg bg-[var(--surface-elevated)] border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs"
                >
                  <option value="general">General</option>
                  <option value="kids">Made for kids</option>
                  <option value="mature">18+ mature</option>
                </select>
              </div>
            </div>
          )}
        </div>

        {/* Thumbnail & Subtitles sidebar */}
        <div className="space-y-4">
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-3">
            <h3 className="text-xs font-semibold">Custom cover thumbnail</h3>
            <div className={`${publishKind === 'short' ? 'aspect-[9/16] max-h-60 mx-auto' : 'aspect-video'} rounded-lg bg-[var(--surface-subtle)] overflow-hidden flex items-center justify-center`}>
              {thumbUrl ? (
                <img src={thumbUrl} alt="Thumbnail preview" className="w-full h-full object-cover" />
              ) : (
                <ImageIcon className="h-5 w-5 text-[var(--text-muted)]" />
              )}
            </div>
            <label className="block w-full text-center py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)] cursor-pointer">
              Upload cover
              <input
                type="file"
                accept="image/jpeg,image/png,image/webp,image/gif"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleThumbnailPick(f);
                }}
              />
            </label>
          </div>

          {publishKind === 'video' && (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-3">
              <h3 className="text-xs font-semibold">Subtitles (.vtt)</h3>
              <label className="flex items-center justify-center gap-2 py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)] cursor-pointer">
                <FileText className="h-3.5 w-3.5" />
                {vttUrl ? 'Captions attached' : 'Attach WebVTT file'}
                <input
                  type="file"
                  accept=".vtt,text/vtt"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleVttPick(f);
                  }}
                />
              </label>
            </div>
          )}
        </div>
      </div>

      {/* Footer actions */}
      <div className="flex items-center justify-end gap-3 pt-4 border-t border-[var(--border-hairline)]">
        {publishKind === 'video' && (
          <button
            disabled={submitting || !uploadedVideoUrl}
            onClick={() => handlePublish(true)}
            className="px-4 py-2.5 rounded-lg border border-[var(--border-hairline)] text-xs font-medium hover:bg-[var(--surface-hover)] disabled:opacity-40"
          >
            Save draft
          </button>
        )}
        <button
          disabled={submitting || !uploadedVideoUrl}
          onClick={() => handlePublish(false)}
          className="px-6 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
        >
          {submitting ? 'Publishing...' : publishKind === 'short' ? 'Publish Short' : 'Publish video'}
        </button>
      </div>

      {soundPickerOpen && (
        <SoundLibrary
          mode="modal"
          savedSounds={savedSounds}
          onSavedSoundsChange={onSavedSoundsChange}
          selectedId={selectedSound?.id}
          onSelect={(s) => {
            setSelectedSound(s);
            setSoundPickerOpen(false);
          }}
          onClose={() => setSoundPickerOpen(false)}
        />
      )}
    </div>
  );
}
