import React, { useMemo, useState } from 'react';
import { ResponsiveContainer, AreaChart, Area, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { Trash2, UploadCloud, Pencil, X, Heart, Pin, Search, Image as ImageIcon } from 'lucide-react';
import { Video, CommentItem, AnalyticsPoint, Channel } from '../types';
import { formatCompact, formatRelativeDate } from '../lib/format';

interface StudioViewProps {
  videos: Video[];
  comments: CommentItem[];
  analytics: AnalyticsPoint[];
  channel?: Channel;
  onGoUpload: () => void;
  onUpdateVideo: (id: string, patch: Partial<Video>) => Promise<void> | void;
  onDeleteVideo: (id: string) => void;
  onMutateComment: (id: string, patch: { isHearted?: boolean; isPinned?: boolean }) => void;
  onDeleteComment: (id: string) => void;
}

type MetricKey = 'views' | 'watchMinutes' | 'impressions' | 'subscribersGained';

const METRIC_LABELS: Record<MetricKey, string> = {
  views: 'Views',
  watchMinutes: 'Watch minutes',
  impressions: 'Impressions',
  subscribersGained: 'Subscribers gained',
};

export function StudioView({
  videos,
  comments,
  analytics,
  channel,
  onGoUpload,
  onUpdateVideo,
  onDeleteVideo,
  onMutateComment,
  onDeleteComment,
}: StudioViewProps) {
  const [tab, setTab] = useState<'overview' | 'content' | 'comments' | 'monetisation'>('overview');
  const [metric, setMetric] = useState<MetricKey>('views');
  const [contentQuery, setContentQuery] = useState('');
  const [visFilter, setVisFilter] = useState<'all' | Video['visibility']>('all');
  const [editing, setEditing] = useState<Video | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editCat, setEditCat] = useState('Technology');
  const [editVis, setEditVis] = useState<Video['visibility']>('public');
  const [editAllowDl, setEditAllowDl] = useState(false);
  const [editThumb, setEditThumb] = useState('');
  const [uploadingThumb, setUploadingThumb] = useState(false);

  const totalViews = videos.reduce((acc, v) => acc + v.viewCount, 0);
  const totalWatchHours = Math.round(analytics.reduce((acc, p) => acc + p.watchMinutes, 0) / 60);
  const totalSubs = channel?.subscriberCount ?? 184200;

  const filteredVideos = useMemo(() => {
    const q = contentQuery.trim().toLowerCase();
    return videos.filter((v) => {
      if (visFilter !== 'all' && v.visibility !== visFilter) return false;
      if (!q) return true;
      return v.title.toLowerCase().includes(q) || v.category.toLowerCase().includes(q);
    });
  }, [videos, contentQuery, visFilter]);

  const startEdit = (v: Video) => {
    setEditing(v);
    setEditTitle(v.title);
    setEditDesc(v.description);
    setEditCat(v.category);
    setEditVis(v.visibility);
    setEditAllowDl(v.allowDownloads);
    setEditThumb(v.thumbnailUrl);
  };

  const handleThumbUpload = async (file: File) => {
    setUploadingThumb(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/media', { method: 'POST', body: fd });
      if (res.ok) {
        const d = await res.json();
        setEditThumb(d.url);
      }
    } finally {
      setUploadingThumb(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Creator Studio</h1>
          <p className="text-xs text-[var(--text-muted)] mt-1">
            {channel?.name || 'Your Channel'} · Content management, audience metrics & monetisation readiness
          </p>
        </div>
        <button
          onClick={onGoUpload}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
        >
          <UploadCloud className="h-3.5 w-3.5" />
          Upload video
        </button>
      </div>

      {/* Tabs */}
      <div className="flex items-center gap-6 border-b border-[var(--border-hairline)] overflow-x-auto no-scrollbar">
        {(['overview', 'content', 'comments', 'monetisation'] as const).map((t) => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`pb-3 text-sm capitalize whitespace-nowrap border-b-2 transition-colors ${
              tab === t
                ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Total views</div>
              <div className="text-2xl font-semibold mt-1">{formatCompact(totalViews)}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Subscribers</div>
              <div className="text-2xl font-semibold mt-1">{formatCompact(totalSubs)}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Watch time (14d)</div>
              <div className="text-2xl font-semibold mt-1">{formatCompact(totalWatchHours)} hrs</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Published videos</div>
              <div className="text-2xl font-semibold mt-1">{videos.length}</div>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold">{METRIC_LABELS[metric]} — last 14 days</h2>
              <div className="flex flex-wrap items-center gap-1.5 text-xs">
                {(Object.keys(METRIC_LABELS) as MetricKey[]).map((k) => (
                  <button
                    key={k}
                    onClick={() => setMetric(k)}
                    className={`px-2.5 py-1 rounded-md transition-colors ${
                      metric === k
                        ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-medium'
                        : 'bg-[var(--surface-subtle)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)]'
                    }`}
                  >
                    {METRIC_LABELS[k]}
                  </button>
                ))}
              </div>
            </div>
            <div className="h-72 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={analytics}>
                  <CartesianGrid strokeDasharray="3 3" stroke="rgba(128,128,134,0.15)" />
                  <XAxis dataKey="date" tick={{ fill: '#888890', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: '#888890', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: '#111112',
                      border: '1px solid rgba(255,255,255,0.12)',
                      borderRadius: 8,
                      fontSize: 12,
                      color: '#fff',
                    }}
                  />
                  <Area type="monotone" dataKey={metric} stroke="#a3a3a8" strokeWidth={2} fill="rgba(163,163,168,0.14)" />
                </AreaChart>
              </ResponsiveContainer>
            </div>
          </div>
        </div>
      )}

      {tab === 'content' && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-3 py-2 flex-1 max-w-sm">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)]" />
              <input
                value={contentQuery}
                onChange={(e) => setContentQuery(e.target.value)}
                placeholder="Filter by title or category..."
                className="bg-transparent text-xs flex-1 focus:outline-none"
              />
            </div>
            <select
              value={visFilter}
              onChange={(e) => setVisFilter(e.target.value as 'all' | Video['visibility'])}
              className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-3 py-2 text-xs"
            >
              <option value="all">All visibility</option>
              <option value="public">Public</option>
              <option value="unlisted">Unlisted</option>
              <option value="private">Private</option>
              <option value="draft">Draft</option>
              <option value="scheduled">Scheduled</option>
            </select>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-3 px-4 font-medium">Video</th>
                  <th className="py-3 px-4 font-medium">Visibility</th>
                  <th className="py-3 px-4 font-medium text-right">Views</th>
                  <th className="py-3 px-4 font-medium text-right">Likes</th>
                  <th className="py-3 px-4 font-medium text-right">Published</th>
                  <th className="py-3 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredVideos.map((v) => (
                  <tr key={v.id} className="hover:bg-[var(--surface-hover)]/40">
                    <td className="py-3 px-4">
                      <div className="flex items-center gap-3 min-w-[220px]">
                        <img src={v.thumbnailUrl} alt={v.title} referrerPolicy="no-referrer" className="w-20 aspect-video rounded object-cover shrink-0" />
                        <div className="min-w-0">
                          <div className="font-medium line-clamp-2">{v.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">{v.category}</div>
                        </div>
                      </div>
                    </td>
                    <td className="py-3 px-4">
                      <select
                        value={v.visibility}
                        onChange={(e) => onUpdateVideo(v.id, { visibility: e.target.value as Video['visibility'] })}
                        className="rounded-md bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-2 py-1 text-xs"
                      >
                        <option value="public">Public</option>
                        <option value="unlisted">Unlisted</option>
                        <option value="private">Private</option>
                        <option value="draft">Draft</option>
                        <option value="scheduled">Scheduled</option>
                      </select>
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCompact(v.viewCount)}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums">{formatCompact(v.likeCount)}</td>
                    <td className="py-3 px-4 text-right text-[var(--text-muted)] whitespace-nowrap">{formatRelativeDate(v.createdAt)}</td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <button
                        onClick={() => startEdit(v)}
                        className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)] mr-1"
                        aria-label={`Edit ${v.title}`}
                      >
                        <Pencil className="h-3.5 w-3.5" />
                      </button>
                      <button
                        onClick={() => onDeleteVideo(v.id)}
                        className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        aria-label={`Delete ${v.title}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {tab === 'comments' && (
        <div className="space-y-3 max-w-3xl">
          {comments.map((c) => (
            <div key={c.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 flex items-start justify-between gap-4">
              <div className="space-y-1 text-xs min-w-0">
                <div className="font-semibold">
                  {c.authorName} <span className="text-[var(--text-muted)] font-normal">· {formatRelativeDate(c.createdAt)}</span>
                  {c.isPinned && <span className="ml-2 text-[var(--text-muted)] font-normal">Pinned</span>}
                </div>
                <p className="text-[var(--text-secondary)] leading-relaxed">{c.body}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <button
                  onClick={() => onMutateComment(c.id, { isHearted: !c.isHearted })}
                  className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label="Heart comment"
                >
                  <Heart className={`h-3.5 w-3.5 ${c.isHearted ? 'fill-current text-[var(--text-primary)]' : ''}`} />
                </button>
                <button
                  onClick={() => onMutateComment(c.id, { isPinned: !c.isPinned })}
                  className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label="Pin comment"
                >
                  <Pin className="h-3.5 w-3.5" />
                </button>
                <button
                  onClick={() => onDeleteComment(c.id)}
                  className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                  aria-label="Remove comment"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'monetisation' && (
        <div className="max-w-2xl rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-5">
          <div>
            <h2 className="text-base font-semibold">Monetisation & payouts</h2>
            <p className="text-xs text-[var(--text-secondary)] mt-1 leading-relaxed">
              No simulated revenue is displayed. Connect a verified payment processor (such as Stripe Connect) to enable memberships, live tips, ad revenue splits, and real creator payouts.
            </p>
          </div>
          <div className="space-y-3 text-xs border-t border-[var(--border-hairline)] pt-4 tabular-nums">
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Subscriber threshold (1,000 required)</span>
              <span className="font-semibold">{formatCompact(totalSubs)}</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Public watch time</span>
              <span className="font-semibold">{formatCompact(totalWatchHours)} hrs</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Payment provider</span>
              <span className="text-[var(--text-muted)]">Not configured</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[var(--text-secondary)]">Recorded payouts</span>
              <span className="font-mono">$0.00</span>
            </div>
          </div>
        </div>
      )}

      {/* Edit Video Modal */}
      {editing && (
        <div className="fixed inset-0 z-50 bg-black/75 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-4">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold">Edit video details</h2>
              <button onClick={() => setEditing(null)} className="p-1 rounded hover:bg-[var(--surface-hover)]">
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="flex items-center gap-4">
              <img src={editThumb} alt="Thumbnail" className="w-32 aspect-video rounded-lg object-cover bg-neutral-900 shrink-0" />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-xs cursor-pointer hover:bg-[var(--surface-hover)]">
                <ImageIcon className="h-3.5 w-3.5" />
                {uploadingThumb ? 'Uploading...' : 'Replace thumbnail'}
                <input
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  className="hidden"
                  onChange={(e) => e.target.files?.[0] && handleThumbUpload(e.target.files[0])}
                />
              </label>
            </div>
            <input
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
              placeholder="Title"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            <textarea
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              rows={4}
              placeholder="Description"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-sm"
            />
            <div className="grid grid-cols-2 gap-3">
              <select
                value={editCat}
                onChange={(e) => setEditCat(e.target.value)}
                className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
              >
                {['Education', 'Technology', 'Music', 'Entertainment', 'Gaming', 'Podcasts', 'Sports', 'News'].map((c) => (
                  <option key={c} value={c}>{c}</option>
                ))}
              </select>
              <select
                value={editVis}
                onChange={(e) => setEditVis(e.target.value as Video['visibility'])}
                className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
              >
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
                <option value="draft">Draft</option>
                <option value="scheduled">Scheduled</option>
              </select>
            </div>
            <label className="inline-flex items-center gap-2 text-xs text-[var(--text-secondary)] cursor-pointer">
              <input
                type="checkbox"
                checked={editAllowDl}
                onChange={(e) => setEditAllowDl(e.target.checked)}
                className="accent-neutral-900 dark:accent-white"
              />
              Allow viewer MP4 download
            </label>
            <div className="flex justify-end gap-2 pt-2">
              <button
                onClick={() => setEditing(null)}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)] text-xs"
              >
                Cancel
              </button>
              <button
                disabled={uploadingThumb || !editTitle.trim()}
                onClick={async () => {
                  await onUpdateVideo(editing.id, {
                    title: editTitle.trim(),
                    description: editDesc,
                    category: editCat,
                    visibility: editVis,
                    allowDownloads: editAllowDl,
                    thumbnailUrl: editThumb,
                  });
                  setEditing(null);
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

