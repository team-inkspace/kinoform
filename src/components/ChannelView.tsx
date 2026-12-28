import React, { useState } from 'react';
import { BadgeCheck, ThumbsUp, Globe, Pencil, Trash2, Plus, X, UploadCloud, Play } from 'lucide-react';
import { Channel, Video, ShortItem, Playlist, CommunityPost, LiveStream } from '../types';
import { VideoCard } from './VideoCard';
import { formatCompact, formatRelativeDate } from '../lib/format';

interface ChannelViewProps {
  channel: Channel;
  videos: Video[];
  shorts: ShortItem[];
  playlists: Playlist[];
  posts: CommunityPost[];
  liveStreams: LiveStream[];
  subscribed: boolean;
  postLikes: string[];
  pollVotes: Record<string, string>;
  onToggleSubscribe: (channelId: string) => void;
  onPlayVideo: (video: Video) => void;
  onOpenShorts: (shortId?: string) => void;
  onOpenLive: () => void;
  onToggleWatchLater: (videoId: string) => void;
  onAddToPlaylist: (video: Video) => void;
  onShare: (video: Video) => void;
  onUpdateChannel: (id: string, patch: Partial<Channel>) => Promise<void> | void;
  onLikePost: (postId: string) => void;
  onVotePoll: (postId: string, optionId: string) => void;
  onCreatePost: (payload: { content: string; postType: 'text' | 'poll' | 'announcement'; pollOptions?: string[] }) => void;
  onDeletePost: (postId: string) => void;
  onHideVideo: (videoId: string) => void;
  onHideChannel: (channelId: string) => void;
}

const TABS = ['Home', 'Videos', 'Shorts', 'Live', 'Playlists', 'Community', 'About'] as const;

export function ChannelView({
  channel,
  videos,
  shorts,
  playlists,
  posts,
  liveStreams,
  subscribed,
  postLikes,
  pollVotes,
  onToggleSubscribe,
  onPlayVideo,
  onOpenShorts,
  onOpenLive,
  onToggleWatchLater,
  onAddToPlaylist,
  onShare,
  onUpdateChannel,
  onLikePost,
  onVotePoll,
  onCreatePost,
  onDeletePost,
  onHideVideo,
  onHideChannel,
}: ChannelViewProps) {
  const [tab, setTab] = useState<(typeof TABS)[number]>('Home');
  const [postText, setPostText] = useState('');
  const [postType, setPostType] = useState<'text' | 'poll' | 'announcement'>('text');
  const [pollOptions, setPollOptions] = useState<string[]>(['', '']);
  const [expandedPlaylist, setExpandedPlaylist] = useState<string | null>(null);
  const [editOpen, setEditOpen] = useState(false);
  const [editName, setEditName] = useState(channel.name);
  const [editHandle, setEditHandle] = useState(channel.handle);
  const [editDesc, setEditDesc] = useState(channel.description);
  const [editSite, setEditSite] = useState(channel.websiteUrl || '');
  const [editAvatar, setEditAvatar] = useState(channel.avatarUrl);
  const [editBanner, setEditBanner] = useState(channel.bannerUrl || '');
  const [uploadingAsset, setUploadingAsset] = useState<'avatar' | 'banner' | null>(null);
  const [assetError, setAssetError] = useState<string | null>(null);

  const chVideos = videos.filter((v) => v.channelId === channel.id);
  const chShorts = shorts.filter((s) => s.channelId === channel.id);
  const chPosts = posts.filter((p) => p.channelId === channel.id);
  const chStreams = liveStreams.filter((l) => l.channelId === channel.id);
  const featured = chVideos.find((v) => v.id === channel.featuredVideoId) || chVideos[0];

  const openEditModal = () => {
    setEditName(channel.name);
    setEditHandle(channel.handle);
    setEditDesc(channel.description);
    setEditSite(channel.websiteUrl || '');
    setEditAvatar(channel.avatarUrl || '');
    setEditBanner(channel.bannerUrl || '');
    setAssetError(null);
    setEditOpen(true);
  };

  const uploadImage = async (file: File, target: 'avatar' | 'banner') => {
    setAssetError(null);
    setUploadingAsset(target);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/media', { method: 'POST', body: fd });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setAssetError(data.error || 'Could not upload image. Use JPG, PNG, WebP, or GIF.');
        return;
      }
      if (target === 'avatar') setEditAvatar(data.url);
      else setEditBanner(data.url);
    } catch {
      setAssetError('Upload failed. Please try again.');
    } finally {
      setUploadingAsset(null);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Banner */}
      <div className="relative h-44 sm:h-60 w-full rounded-2xl overflow-hidden bg-neutral-900 border border-[var(--border-hairline)] group">
        {channel.bannerUrl && (
          <img
            src={channel.bannerUrl}
            alt={`${channel.name} banner`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-cover opacity-85"
          />
        )}
        <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-transparent" />
        <button
          onClick={openEditModal}
          className="absolute bottom-3 right-3 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-black/75 border border-white/20 text-white text-xs font-medium backdrop-blur-sm hover:bg-black transition-colors"
        >
          <UploadCloud className="h-3.5 w-3.5" /> {channel.bannerUrl ? 'Edit cover' : 'Add cover'}
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-5 px-1">
        <div className="flex items-center gap-4 min-w-0">
          <button
            onClick={openEditModal}
            title="Change profile photo"
            className="relative h-20 w-20 sm:h-24 sm:w-24 rounded-full overflow-hidden border border-[var(--border-hairline)] shrink-0 bg-neutral-900 text-white flex items-center justify-center text-2xl font-semibold uppercase group"
          >
            {channel.avatarUrl ? (
              <img
                src={channel.avatarUrl}
                alt={channel.name}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
            ) : (
              channel.name.slice(0, 1) || 'K'
            )}
            <span className="absolute inset-0 bg-black/55 opacity-0 group-hover:opacity-100 transition-opacity flex items-center justify-center text-[10px] font-medium normal-case">
              Edit
            </span>
          </button>
          <div className="min-w-0 space-y-1">
            <h1 className="text-2xl sm:text-3xl font-semibold tracking-tight flex items-center gap-2 truncate">
              {channel.name}
              {channel.verified && <BadgeCheck className="h-5 w-5 text-[var(--text-secondary)] shrink-0" />}
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-xs text-[var(--text-secondary)] tabular-nums">
              <span>{channel.handle}</span>
              <span aria-hidden="true">·</span>
              <span>{formatCompact(channel.subscriberCount)} subscribers</span>
              <span aria-hidden="true">·</span>
              <span>{chVideos.length} videos</span>
            </div>
            <p className="text-xs text-[var(--text-muted)] line-clamp-2 max-w-xl">{channel.description}</p>
          </div>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <button
            onClick={openEditModal}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] text-xs font-medium"
          >
            <Pencil className="h-3.5 w-3.5" /> Customize
          </button>
          <button
            onClick={() => onToggleSubscribe(channel.id)}
            className={`px-5 py-2.5 rounded-lg text-xs font-semibold shrink-0 transition-colors ${
              subscribed
                ? 'border border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)]'
                : 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] hover:opacity-90'
            }`}
          >
            {subscribed ? 'Subscribed' : 'Subscribe'}
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[var(--border-hairline)] overflow-x-auto no-scrollbar">
        {TABS.map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`pb-3 text-sm whitespace-nowrap shrink-0 border-b-2 transition-colors ${
              tab === t
                ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {/* Tab content */}
      {tab === 'Home' && (
        <div className="space-y-8">
          {featured && (
            <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_1fr] gap-6 items-center">
              <button
                onClick={() => onPlayVideo(featured)}
                className="relative aspect-video rounded-xl overflow-hidden bg-black group"
              >
                <img
                  src={featured.thumbnailUrl}
                  alt={featured.title}
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                />
              </button>
              <div className="space-y-3">
                <p className="text-xs text-[var(--text-muted)]">Featured film</p>
                <h2 className="text-xl font-semibold leading-snug">{featured.title}</h2>
                <p className="text-sm text-[var(--text-secondary)] line-clamp-3 leading-relaxed">{featured.description}</p>
                <button
                  onClick={() => onPlayVideo(featured)}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
                >
                  <Play className="h-3.5 w-3.5 fill-current" /> Watch now
                </button>
              </div>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
            {chVideos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                onPlay={onPlayVideo}
                onOpenChannel={() => {}}
                onToggleWatchLater={onToggleWatchLater}
                onAddToPlaylist={onAddToPlaylist}
                onShare={onShare}
                onHideVideo={onHideVideo}
                onHideChannel={onHideChannel}
              />
            ))}
          </div>
        </div>
      )}

      {tab === 'Videos' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {chVideos.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] col-span-full">No videos published on this channel yet.</p>
          ) : (
            chVideos.map((v) => (
              <VideoCard
                key={v.id}
                video={v}
                onPlay={onPlayVideo}
                onOpenChannel={() => {}}
                onToggleWatchLater={onToggleWatchLater}
                onAddToPlaylist={onAddToPlaylist}
                onShare={onShare}
                onHideVideo={onHideVideo}
                onHideChannel={onHideChannel}
              />
            ))
          )}
        </div>
      )}

      {tab === 'Shorts' && (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-4">
          {chShorts.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)] col-span-full">No Shorts published on this channel yet.</p>
          ) : (
            chShorts.map((s) => (
              <button key={s.id} onClick={() => onOpenShorts(s.id)} className="text-left space-y-2 group">
                <div className="aspect-[9/16] rounded-xl overflow-hidden bg-neutral-900">
                  <img
                    src={s.thumbnailUrl}
                    alt={s.title}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform"
                  />
                </div>
                <p className="text-xs font-medium line-clamp-2">{s.title}</p>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'Live' && (
        <div className="space-y-4">
          {chStreams.length === 0 ? (
            <p className="text-sm text-[var(--text-muted)]">No active or archived live broadcasts for this channel.</p>
          ) : (
            chStreams.map((ls) => (
              <button
                key={ls.id}
                onClick={onOpenLive}
                className="w-full text-left rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] transition-colors p-4 flex flex-col sm:flex-row gap-4"
              >
                <img src={ls.thumbnailUrl} alt={ls.title} referrerPolicy="no-referrer" className="w-full sm:w-56 aspect-video rounded-lg object-cover" />
                <div className="space-y-1.5">
                  <div className="text-xs text-[var(--text-muted)]">{ls.streamStatus.toUpperCase()}</div>
                  <h3 className="text-base font-semibold">{ls.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">{ls.description}</p>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {tab === 'Playlists' && (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-5">
          {playlists.map((pl) => {
            const expanded = expandedPlaylist === pl.id;
            return (
              <div key={pl.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-3">
                <button
                  onClick={() => setExpandedPlaylist(expanded ? null : pl.id)}
                  className="w-full text-left space-y-1"
                >
                  <div className="text-xs text-[var(--text-muted)] capitalize tabular-nums">
                    {pl.visibility} · {pl.videoIds.length} videos
                  </div>
                  <h3 className="text-base font-semibold">{pl.title}</h3>
                  <p className="text-xs text-[var(--text-secondary)]">{pl.description}</p>
                </button>
                {expanded && (
                  <div className="pt-3 border-t border-[var(--border-hairline)] space-y-2 text-xs">
                    {pl.videoIds.map((vid) => {
                      const v = videos.find((x) => x.id === vid);
                      if (!v) return null;
                      return (
                        <button
                          key={vid}
                          onClick={() => onPlayVideo(v)}
                          className="w-full text-left flex items-center gap-2.5 hover:bg-[var(--surface-hover)] p-1.5 rounded-lg"
                        >
                          <img src={v.thumbnailUrl} alt={v.title} className="w-12 aspect-video rounded object-cover shrink-0" />
                          <span className="truncate">{v.title}</span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {tab === 'Community' && (
        <div className="max-w-2xl space-y-6">
          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!postText.trim()) return;
              onCreatePost({
                content: postText.trim(),
                postType,
                pollOptions: postType === 'poll' ? pollOptions.map((o) => o.trim()).filter(Boolean) : undefined,
              });
              setPostText('');
              setPollOptions(['', '']);
            }}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-3"
          >
            <div className="flex items-center gap-2 text-xs">
              {(['text', 'announcement', 'poll'] as const).map((pt) => (
                <button
                  type="button"
                  key={pt}
                  onClick={() => setPostType(pt)}
                  className={`px-3 py-1 rounded-md capitalize ${
                    postType === pt ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)]' : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)]'
                  }`}
                >
                  {pt}
                </button>
              ))}
            </div>
            <textarea
              value={postText}
              onChange={(e) => setPostText(e.target.value)}
              rows={2}
              placeholder="Share an update, screening note, or poll..."
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            {postType === 'poll' && (
              <div className="space-y-2">
                {pollOptions.map((opt, idx) => (
                  <input
                    key={idx}
                    value={opt}
                    onChange={(e) =>
                      setPollOptions((prev) => prev.map((x, i) => (i === idx ? e.target.value : x)))
                    }
                    placeholder={`Option ${idx + 1}`}
                    className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
                  />
                ))}
                {pollOptions.length < 4 && (
                  <button
                    type="button"
                    onClick={() => setPollOptions((p) => [...p, ''])}
                    className="inline-flex items-center gap-1 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                  >
                    <Plus className="h-3 w-3" /> Add option
                  </button>
                )}
              </div>
            )}
            <div className="flex justify-end">
              <button
                type="submit"
                className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
              >
                Post
              </button>
            </div>
          </form>

          {chPosts.map((p) => {
            const totalVotes = (p.pollOptions || []).reduce((sum, o) => sum + o.votes, 0);
            const selectedOpt = pollVotes[p.id];
            const liked = postLikes.includes(p.id);
            return (
              <div key={p.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="flex items-center gap-3">
                    {p.channelAvatar ? (
                      <img src={p.channelAvatar} alt={p.channelName} referrerPolicy="no-referrer" className="h-9 w-9 rounded-full object-cover shrink-0" />
                    ) : (
                      <div className="h-9 w-9 rounded-full bg-neutral-900 text-white flex items-center justify-center text-xs font-semibold uppercase shrink-0">
                        {p.channelName.slice(0, 1) || 'K'}
                      </div>
                    )}
                    <div className="text-xs">
                      <div className="font-semibold text-[var(--text-primary)]">{p.channelName}</div>
                      <div className="text-[var(--text-muted)] capitalize">
                        {p.postType} · {formatRelativeDate(p.createdAt)}
                      </div>
                    </div>
                  </div>
                  <button
                    onClick={() => onDeletePost(p.id)}
                    className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)]"
                    aria-label="Delete post"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
                <p className="text-sm leading-relaxed">{p.content}</p>
                {p.pollOptions && (
                  <div className="space-y-2 pt-1">
                    {p.pollOptions.map((o) => {
                      const pct = totalVotes > 0 ? Math.round((o.votes / totalVotes) * 100) : 0;
                      return (
                        <button
                          key={o.id}
                          onClick={() => onVotePoll(p.id, o.id)}
                          className={`relative w-full text-left overflow-hidden rounded-lg border px-3.5 py-2.5 text-xs transition-colors ${
                            selectedOpt === o.id ? 'border-[var(--text-primary)]' : 'border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]'
                          }`}
                        >
                          <div
                            style={{ width: `${pct}%` }}
                            className="absolute inset-y-0 left-0 bg-[var(--text-primary)]/10 transition-all"
                          />
                          <div className="relative flex items-center justify-between gap-4">
                            <span>{o.label}</span>
                            <span className="font-mono tabular-nums text-[var(--text-muted)]">{pct}%</span>
                          </div>
                        </button>
                      );
                    })}
                    <div className="text-[11px] text-[var(--text-muted)] tabular-nums">{totalVotes} votes</div>
                  </div>
                )}
                <button
                  onClick={() => onLikePost(p.id)}
                  className={`inline-flex items-center gap-1.5 text-xs pt-1 ${
                    liked ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <ThumbsUp className="h-3.5 w-3.5" />
                  <span className="tabular-nums">{p.likeCount}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {tab === 'About' && (
        <div className="max-w-2xl space-y-5 text-sm">
          <div>
            <h3 className="font-semibold mb-2">Description</h3>
            <p className="text-[var(--text-secondary)] leading-relaxed">{channel.description}</p>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 border-t border-[var(--border-hairline)] pt-5 tabular-nums">
            <div>
              <div className="text-xs text-[var(--text-muted)]">Total views</div>
              <div className="text-lg font-semibold mt-0.5">{formatCompact(channel.totalViews)}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Subscribers</div>
              <div className="text-lg font-semibold mt-0.5">{formatCompact(channel.subscriberCount)}</div>
            </div>
            <div>
              <div className="text-xs text-[var(--text-muted)]">Monetisation</div>
              <div className="text-lg font-semibold mt-0.5 capitalize">{channel.monetisationStatus}</div>
            </div>
          </div>
          {channel.websiteUrl && (
            <div className="flex items-center gap-2 text-xs text-[var(--text-secondary)]">
              <Globe className="h-3.5 w-3.5" />
              <span>{channel.websiteUrl}</span>
            </div>
          )}
        </div>
      )}

      {/* Customize Channel Modal */}
      {editOpen && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Customize channel</h2>
              <button onClick={() => setEditOpen(false)} className="p-1 rounded hover:bg-[var(--surface-hover)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            {/* Live preview of cover + profile photo */}
            <div className="relative rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-neutral-900 h-28">
              {editBanner && (
                <img src={editBanner} alt="Banner preview" className="w-full h-full object-cover opacity-85" />
              )}
              <div className="absolute inset-0 bg-gradient-to-t from-black/65 via-transparent to-transparent" />
              <div className="absolute bottom-2.5 left-3 flex items-center gap-2.5">
                <div className="h-12 w-12 rounded-full overflow-hidden border border-white/30 bg-neutral-800 text-white flex items-center justify-center text-base font-semibold uppercase shrink-0">
                  {editAvatar ? (
                    <img src={editAvatar} alt="Avatar preview" className="w-full h-full object-cover" />
                  ) : (
                    editName.slice(0, 1) || 'K'
                  )}
                </div>
                <span className="text-xs text-white/90 font-medium drop-shadow">{editName || 'Channel'}</span>
              </div>
            </div>

            {assetError && (
              <div className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs text-[var(--text-primary)]">
                {assetError}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3 text-xs">
              <div className="space-y-1.5">
                <label className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-dashed border-[var(--border-hairline)] cursor-pointer hover:bg-[var(--surface-hover)]">
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{uploadingAsset === 'avatar' ? 'Uploading...' : 'Upload photo'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) uploadImage(f, 'avatar');
                    }}
                  />
                </label>
                {editAvatar && (
                  <button
                    type="button"
                    onClick={() => setEditAvatar('')}
                    className="w-full text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Remove photo
                  </button>
                )}
              </div>
              <div className="space-y-1.5">
                <label className="flex items-center justify-center gap-2 py-2.5 rounded-lg border border-dashed border-[var(--border-hairline)] cursor-pointer hover:bg-[var(--surface-hover)]">
                  <UploadCloud className="h-3.5 w-3.5" />
                  <span>{uploadingAsset === 'banner' ? 'Uploading...' : 'Upload cover'}</span>
                  <input
                    type="file"
                    accept="image/*"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0];
                      e.target.value = '';
                      if (f) uploadImage(f, 'banner');
                    }}
                  />
                </label>
                {editBanner && (
                  <button
                    type="button"
                    onClick={() => setEditBanner('')}
                    className="w-full text-[11px] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  >
                    Remove cover
                  </button>
                )}
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                value={editName}
                onChange={(e) => setEditName(e.target.value)}
                placeholder="Channel name"
                className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
              />
              <input
                value={editHandle}
                onChange={(e) => setEditHandle(e.target.value)}
                placeholder="@handle"
                className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
              />
            </div>
            <textarea
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              rows={3}
              placeholder="Channel description"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            <input
              value={editSite}
              onChange={(e) => setEditSite(e.target.value)}
              placeholder="Website URL (https://...)"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setEditOpen(false)}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs"
              >
                Cancel
              </button>
              <button
                disabled={Boolean(uploadingAsset) || !editName.trim()}
                onClick={async () => {
                  await onUpdateChannel(channel.id, {
                    name: editName.trim(),
                    handle: editHandle.trim(),
                    description: editDesc.trim(),
                    websiteUrl: editSite.trim(),
                    avatarUrl: editAvatar,
                    bannerUrl: editBanner,
                  });
                  setEditOpen(false);
                }}
                className="px-5 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
              >
                Save changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

