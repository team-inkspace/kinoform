import React, { useEffect, useState, useCallback } from 'react';
import {
  Shield,
  Trash2,
  Star,
  CheckCircle2,
  Ban,
  Sliders,
  Megaphone,
  BadgeCheck,
  Download,
  Plus,
  Pause,
  Play,
  EyeOff,
  Eye,
  Upload,
  Search,
  BarChart3,
  Radio,
  Bell,
  Send,
  Mail,
  LogOut,
} from 'lucide-react';
import { ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import {
  Video,
  ShortItem,
  LiveStream,
  Channel,
  ReportItem,
  ModerationAction,
  FeedbackItem,
  AlgorithmConfig,
  VideoScoreBreakdown,
  AdCampaign,
  AdPlacement,
  AnnouncementItem,
  NotificationItem,
} from '../types';
import { supabase } from '../lib/supabase';
import { formatCompact, formatRelativeDate } from '../lib/format';

interface AdminOverview {
  adminName: string;
  stats: {
    totalUsers: number;
    activeUsers: number;
    totalVideos: number;
    totalShorts: number;
    totalChannels: number;
    totalLiveStreams: number;
    totalViews: number;
    totalComments: number;
    totalSubscriptions: number;
    pendingReports: number;
    openFeedback: number;
    activeAds: number;
    totalAdImpressions: number;
    totalAdClicks: number;
    totalAdSpend: number;
  };
  users: Array<{ id: string; email: string; username: string; displayName: string; role: string; accountStatus: string }>;
  channels: Channel[];
  videos: Video[];
  shorts: ShortItem[];
  liveStreams: LiveStream[];
  reports: ReportItem[];
  feedback: FeedbackItem[];
  ads: AdCampaign[];
  announcements: AnnouncementItem[];
  notifications: NotificationItem[];
  algorithmConfig: AlgorithmConfig;
  scoreBreakdowns: VideoScoreBreakdown[];
  moderationActions: ModerationAction[];
}

interface AdminViewProps {
  supabaseAccessToken?: string;
  currentUserEmail?: string;
  onRefreshState: () => void;
}

type AdminTab =
  | 'overview'
  | 'algorithm'
  | 'ads'
  | 'notifications'
  | 'announcements'
  | 'users'
  | 'content'
  | 'reports'
  | 'feedback'
  | 'audit';

const AD_CATEGORIES = ['All', 'Education', 'Technology', 'Music', 'Entertainment', 'Gaming', 'Podcasts', 'Sports', 'News'];

const DEFAULT_ALGO: AlgorithmConfig = {
  engagementWeight: 1.0,
  completionWeight: 1.2,
  recencyHalfLifeHours: 72,
  subscriptionBoost: 1.5,
  categoryAffinityBoost: 1.25,
  diversityPenalty: 0.25,
  trendingWindowHours: 48,
  adsEnabled: true,
  allowGuestUploads: true,
  maintenanceMode: false,
  adFrequency: 6,
};

function exportCsv(filename: string, headers: string[], rows: Array<Array<string | number>>) {
  const escape = (v: string | number) => `"${String(v ?? '').replace(/"/g, '""')}"`;
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export function AdminView({ supabaseAccessToken, currentUserEmail, onRefreshState }: AdminViewProps) {
  const [adminEmail, setAdminEmail] = useState('praveen.space@gmail.com');
  const [adminPassword, setAdminPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [loading, setLoading] = useState(false);
  const [tab, setTab] = useState<AdminTab>('overview');
  const [notice, setNotice] = useState<string | null>(null);

  // Algorithm editor state
  const [algoDraft, setAlgoDraft] = useState<AlgorithmConfig>(DEFAULT_ALGO);
  const [savingAlgo, setSavingAlgo] = useState(false);

  // Ad Manager state
  const [adModalOpen, setAdModalOpen] = useState(false);
  const [editingAd, setEditingAd] = useState<AdCampaign | null>(null);
  const [adForm, setAdForm] = useState({
    title: '',
    sponsorName: '',
    description: '',
    creativeUrl: '',
    clickUrl: '',
    ctaLabel: 'Learn more',
    placement: 'home_feed' as AdPlacement,
    targetCategory: 'All',
    status: 'active' as AdCampaign['status'],
    budget: 250,
    cpm: 8,
    dailyCap: 10000,
  });
  const [uploadingCreative, setUploadingCreative] = useState(false);

  // Announcements state
  const [annTitle, setAnnTitle] = useState('');
  const [annMessage, setAnnMessage] = useState('');
  const [annSeverity, setAnnSeverity] = useState<AnnouncementItem['severity']>('info');

  // Send Notification state
  const [notifTitle, setNotifTitle] = useState('');
  const [notifBody, setNotifBody] = useState('');
  const [notifType, setNotifType] = useState<NotificationItem['type']>('community');
  const [notifUrl, setNotifUrl] = useState('');
  const [sendingNotif, setSendingNotif] = useState(false);

  // Search / filters
  const [userSearch, setUserSearch] = useState('');
  const [contentSearch, setContentSearch] = useState('');
  const [auditSearch, setAuditSearch] = useState('');
  const [inviteAdminEmail, setInviteAdminEmail] = useState('');
  const [assigningAdmin, setAssigningAdmin] = useState(false);
  const [sbHealth, setSbHealth] = useState<{ connected: boolean; tablesFound: string[]; tablesMissing: string[]; storageBuckets: string[] } | null>(null);

  const authHeaders = useCallback(
    (json = false, bearerOverride?: string): Record<string, string> => {
      const h: Record<string, string> = {};
      if (json) h['Content-Type'] = 'application/json';
      const jwt = bearerOverride || supabaseAccessToken;
      if (jwt) h.Authorization = `Bearer ${jwt}`;
      return h;
    },
    [supabaseAccessToken]
  );

  const flash = (msg: string) => {
    setNotice(msg);
    window.setTimeout(() => setNotice((c) => (c === msg ? null : c)), 2800);
  };

  const fetchOverview = useCallback(
    async (bearerOverride?: string) => {
      const jwt = bearerOverride || supabaseAccessToken;
      if (!jwt) return false;
      const res = await fetch('/api/admin/overview', { headers: authHeaders(false, jwt) });
      if (!res.ok) return false;
      const data: AdminOverview = await res.json();
      setOverview(data);
      setAlgoDraft(data.algorithmConfig || DEFAULT_ALGO);
      return true;
    },
    [authHeaders, supabaseAccessToken]
  );

  useEffect(() => {
    fetch('/api/supabase/health')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => setSbHealth(d))
      .catch(() => {});
    if (supabaseAccessToken) {
      fetchOverview(supabaseAccessToken);
    } else {
      setOverview(null);
    }
  }, [supabaseAccessToken, fetchOverview]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setLoading(true);
    try {
      const { data, error } = await supabase.auth.signInWithPassword({
        email: adminEmail.trim(),
        password: adminPassword,
      });
      if (error || !data.session) {
        throw new Error(error?.message || 'Sign-in failed. Confirm your admin email and password.');
      }
      const ok = await fetchOverview(data.session.access_token);
      if (!ok) {
        setAuthError('This email is signed in, but does not have verified administrator access yet.');
      } else {
        setAdminPassword('');
      }
    } catch (err) {
      setAuthError((err as Error).message);
    } finally {
      setLoading(false);
    }
  };

  const runAction = async (targetType: string, targetId: string, action: string, value?: string) => {
    const res = await fetch('/api/admin/action', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ targetType, targetId, action, value }),
    });
    if (res.ok) {
      await fetchOverview();
      onRefreshState();
      flash(`Action applied: ${action}`);
    }
  };

  const saveAlgorithm = async (cfg: AlgorithmConfig) => {
    setSavingAlgo(true);
    try {
      const res = await fetch('/api/admin/algorithm', {
        method: 'PATCH',
        headers: authHeaders(true),
        body: JSON.stringify(cfg),
      });
      if (res.ok) {
        await fetchOverview();
        onRefreshState();
        flash('Algorithm weights saved and applied live');
      }
    } finally {
      setSavingAlgo(false);
    }
  };

  const openCreateAd = () => {
    setEditingAd(null);
    setAdForm({
      title: '',
      sponsorName: '',
      description: '',
      creativeUrl: '',
      clickUrl: '',
      ctaLabel: 'Learn more',
      placement: 'home_feed',
      targetCategory: 'All',
      status: 'active',
      budget: 250,
      cpm: 8,
      dailyCap: 10000,
    });
    setAdModalOpen(true);
  };

  const openEditAd = (ad: AdCampaign) => {
    setEditingAd(ad);
    setAdForm({
      title: ad.title,
      sponsorName: ad.sponsorName,
      description: ad.description,
      creativeUrl: ad.creativeUrl,
      clickUrl: ad.clickUrl,
      ctaLabel: ad.ctaLabel,
      placement: ad.placement,
      targetCategory: ad.targetCategory,
      status: ad.status,
      budget: ad.budget,
      cpm: ad.cpm,
      dailyCap: ad.dailyCap,
    });
    setAdModalOpen(true);
  };

  const handleUploadCreative = async (file?: File) => {
    if (!file) return;
    setUploadingCreative(true);
    try {
      const fd = new FormData();
      fd.append('file', file);
      const res = await fetch('/api/upload/media', { method: 'POST', body: fd });
      if (res.ok) {
        const d = await res.json();
        setAdForm((f) => ({ ...f, creativeUrl: d.url }));
      }
    } finally {
      setUploadingCreative(false);
    }
  };

  const submitAd = async (e: React.FormEvent) => {
    e.preventDefault();
    const url = editingAd ? `/api/admin/ads/${editingAd.id}` : '/api/admin/ads';
    const method = editingAd ? 'PATCH' : 'POST';
    const res = await fetch(url, {
      method,
      headers: authHeaders(true),
      body: JSON.stringify(adForm),
    });
    if (res.ok) {
      setAdModalOpen(false);
      await fetchOverview();
      onRefreshState();
      flash(editingAd ? 'Ad campaign updated' : 'Ad campaign created');
    } else {
      const d = await res.json().catch(() => ({}));
      flash(d.error || 'Could not save campaign');
    }
  };

  const updateAdStatus = async (ad: AdCampaign, nextStatus: AdCampaign['status']) => {
    const res = await fetch(`/api/admin/ads/${ad.id}`, {
      method: 'PATCH',
      headers: authHeaders(true),
      body: JSON.stringify({ status: nextStatus }),
    });
    if (res.ok) {
      await fetchOverview();
      flash(`Campaign ${nextStatus}`);
    }
  };

  const deleteAd = async (id: string) => {
    const res = await fetch(`/api/admin/ads/${id}`, { method: 'DELETE', headers: authHeaders() });
    if (res.ok) {
      await fetchOverview();
      flash('Campaign deleted');
    }
  };

  const publishAnnouncement = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!annTitle.trim() || !annMessage.trim()) return;
    const res = await fetch('/api/admin/announcements', {
      method: 'POST',
      headers: authHeaders(true),
      body: JSON.stringify({ title: annTitle.trim(), message: annMessage.trim(), severity: annSeverity }),
    });
    if (res.ok) {
      setAnnTitle('');
      setAnnMessage('');
      await fetchOverview();
      onRefreshState();
      flash('Announcement broadcast live');
    }
  };

  const toggleAnnouncement = async (a: AnnouncementItem) => {
    const res = await fetch(`/api/admin/announcements/${a.id}`, {
      method: 'PATCH',
      headers: authHeaders(true),
      body: JSON.stringify({ active: !a.active }),
    });
    if (res.ok) {
      await fetchOverview();
      onRefreshState();
    }
  };

  const deleteAnnouncement = async (id: string) => {
    const res = await fetch(`/api/admin/announcements/${id}`, { method: 'DELETE', headers: authHeaders() });
    if (res.ok) {
      await fetchOverview();
      onRefreshState();
    }
  };

  const sendNotification = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!notifTitle.trim() || !notifBody.trim()) return;
    setSendingNotif(true);
    try {
      const res = await fetch('/api/admin/notifications', {
        method: 'POST',
        headers: authHeaders(true),
        body: JSON.stringify({
          title: notifTitle.trim(),
          body: notifBody.trim(),
          type: notifType,
          targetUrl: notifUrl.trim() || undefined,
        }),
      });
      if (res.ok) {
        setNotifTitle('');
        setNotifBody('');
        setNotifUrl('');
        await fetchOverview();
        onRefreshState();
        flash('Notification delivered live to everyone');
      }
    } finally {
      setSendingNotif(false);
    }
  };

  const deleteNotification = async (id: string) => {
    const res = await fetch(`/api/admin/notifications/${id}`, { method: 'DELETE', headers: authHeaders() });
    if (res.ok) {
      await fetchOverview();
      onRefreshState();
      flash('Notification removed');
    }
  };

  if (!overview) {
    return (
      <div className="max-w-md mx-auto py-16 space-y-6">
        <div className="text-center space-y-2.5">
          <div className="mx-auto h-12 w-12 rounded-2xl bg-[var(--surface-elevated)] border border-[var(--border-hairline)] flex items-center justify-center shadow-[0_8px_30px_rgba(0,0,0,0.24)]">
            <Mail className="h-5 w-5" />
          </div>
          <h1 className="text-2xl font-semibold tracking-tight">Admin email sign-in</h1>
          <p className="text-xs text-[var(--text-secondary)] leading-relaxed max-w-sm mx-auto">
            No admin passcode is used. Sign in with your verified administrator email (<span className="font-medium text-[var(--text-primary)]">praveen.space@gmail.com</span>) or any account assigned <span className="font-mono">role = admin</span>.
          </p>
        </div>

        {currentUserEmail && (
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 flex items-center justify-between gap-3 text-xs">
            <div className="min-w-0">
              <div className="text-[var(--text-muted)]">Currently signed in</div>
              <div className="font-medium truncate">{currentUserEmail}</div>
            </div>
            <button
              type="button"
              onClick={async () => {
                await supabase.auth.signOut();
                setAuthError(null);
              }}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] shrink-0"
            >
              <LogOut className="h-3.5 w-3.5" /> Switch
            </button>
          </div>
        )}

        <form onSubmit={handleAuthSubmit} className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-4 shadow-[0_12px_40px_rgba(0,0,0,0.2)]">
          {authError && (
            <div className="text-xs text-neutral-300 bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded-lg px-3.5 py-2.5 leading-relaxed">
              {authError}
            </div>
          )}
          <label className="block space-y-1.5 text-xs">
            <span className="text-[var(--text-secondary)] font-medium">Admin email</span>
            <input
              type="email"
              required
              value={adminEmail}
              onChange={(e) => setAdminEmail(e.target.value)}
              placeholder="praveen.space@gmail.com"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-400"
            />
          </label>
          <label className="block space-y-1.5 text-xs">
            <span className="text-[var(--text-secondary)] font-medium">Account password</span>
            <input
              type="password"
              required
              value={adminPassword}
              onChange={(e) => setAdminPassword(e.target.value)}
              placeholder="Enter your account password"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3.5 py-2.5 text-sm focus:outline-none focus:border-neutral-400"
            />
          </label>
          <button
            type="submit"
            disabled={loading || !adminEmail.trim() || !adminPassword}
            className="w-full py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90 disabled:opacity-40 transition-opacity"
          >
            {loading ? 'Verifying email session...' : 'Sign in to Admin Console'}
          </button>
        </form>
      </div>
    );
  }

  const filteredUsers = overview.users.filter((u) => {
    const q = userSearch.trim().toLowerCase();
    if (!q) return true;
    return u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.toLowerCase().includes(q);
  });

  const filteredVideos = overview.videos.filter((v) => {
    const q = contentSearch.trim().toLowerCase();
    if (!q) return true;
    return v.title.toLowerCase().includes(q) || v.channelName.toLowerCase().includes(q) || v.category.toLowerCase().includes(q);
  });

  const filteredAudit = overview.moderationActions.filter((m) => {
    const q = auditSearch.trim().toLowerCase();
    if (!q) return true;
    return m.adminName.toLowerCase().includes(q) || m.action.toLowerCase().includes(q) || m.targetType.toLowerCase().includes(q) || m.notes.toLowerCase().includes(q);
  });

  const overallCtr =
    overview.stats.totalAdImpressions > 0
      ? ((overview.stats.totalAdClicks / overview.stats.totalAdImpressions) * 100).toFixed(2)
      : '0.00';

  const adChartData = overview.ads.map((a) => ({
    name: a.title.length > 16 ? `${a.title.slice(0, 16)}…` : a.title,
    impressions: a.impressions,
    clicks: a.clicks,
  }));

  return (
    <div className="space-y-6 pb-12">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[var(--border-hairline)] pb-4">
        <div className="flex items-center gap-3">
          <Shield className="h-5 w-5" />
          <div>
            <h1 className="text-2xl font-semibold tracking-tight">Administration</h1>
            <p className="text-xs text-[var(--text-muted)]">
              Signed in as {overview.adminName} · Server-verified session
            </p>
          </div>
        </div>
        <div className="flex items-center gap-2">
          {notice && (
            <span className="px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs text-[var(--text-primary)]">
              {notice}
            </span>
          )}
          <button
            onClick={async () => {
              await supabase.auth.signOut();
              setOverview(null);
            }}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)] transition-colors"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </div>

      {/* Navigation Tabs */}
      <div className="flex items-center gap-5 border-b border-[var(--border-hairline)] overflow-x-auto no-scrollbar">
        {([
          ['overview', 'Overview'],
          ['algorithm', 'Algorithm'],
          ['ads', `Ad Manager (${overview.ads.length})`],
          ['notifications', `Notifications (${(overview.notifications || []).length})`],
          ['announcements', `Announcements (${overview.announcements.filter((a) => a.active).length})`],
          ['users', `Users (${overview.users.length})`],
          ['content', `Content (${overview.videos.length + overview.shorts.length})`],
          ['reports', `Reports (${overview.stats.pendingReports})`],
          ['feedback', `Feedback (${overview.stats.openFeedback})`],
          ['audit', 'Audit log'],
        ] as Array<[AdminTab, string]>).map(([id, label]) => (
          <button
            key={id}
            onClick={() => setTab(id)}
            className={`pb-3 text-xs sm:text-sm whitespace-nowrap border-b-2 transition-colors ${
              tab === id
                ? 'border-[var(--text-primary)] text-[var(--text-primary)] font-semibold'
                : 'border-transparent text-[var(--text-secondary)] hover:text-[var(--text-primary)]'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Videos · Shorts</div>
              <div className="text-2xl font-semibold mt-1">
                {overview.stats.totalVideos} · {overview.stats.totalShorts}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">{overview.stats.totalChannels} channels</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Total views</div>
              <div className="text-2xl font-semibold mt-1">{formatCompact(overview.stats.totalViews)}</div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">{overview.stats.totalComments} comments</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Active ads · CTR</div>
              <div className="text-2xl font-semibold mt-1">
                {overview.stats.activeAds} · {overallCtr}%
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">
                ${overview.stats.totalAdSpend.toFixed(2)} spend · {formatCompact(overview.stats.totalAdImpressions)} impr.
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5">
              <div className="text-xs text-[var(--text-muted)]">Users · Reports</div>
              <div className="text-2xl font-semibold mt-1">
                {overview.stats.totalUsers} · {overview.stats.pendingReports}
              </div>
              <div className="text-[11px] text-[var(--text-muted)] mt-1">{overview.stats.openFeedback} open feedback</div>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-2.5">
              <div className="text-sm font-semibold">Platform health</div>
              <div className="text-xs text-[var(--text-secondary)] space-y-1.5">
                <div className="flex justify-between">
                  <span>Database status</span>
                  <span className="font-medium text-[var(--text-primary)]">{sbHealth?.connected ? 'Connected' : 'Checking'}</span>
                </div>
                <div className="flex justify-between">
                  <span>Database tables</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {sbHealth ? `${sbHealth.tablesFound.length} present · ${sbHealth.tablesMissing.length} missing` : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Storage buckets</span>
                  <span className="font-medium text-[var(--text-primary)] tabular-nums">
                    {sbHealth ? sbHealth.storageBuckets.length : '—'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Ad serving</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {overview.algorithmConfig.adsEnabled ? 'Enabled' : 'Paused'}
                  </span>
                </div>
                <div className="flex justify-between">
                  <span>Maintenance mode</span>
                  <span className="font-medium text-[var(--text-primary)]">
                    {overview.algorithmConfig.maintenanceMode ? 'Active' : 'Off'}
                  </span>
                </div>
              </div>
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-3">
              <div className="text-sm font-semibold">Quick controls</div>
              <div className="grid grid-cols-2 gap-2.5 text-xs">
                <button
                  onClick={() => setTab('notifications')}
                  className="col-span-2 flex items-center gap-2 p-3 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-medium hover:opacity-90 transition-opacity text-left"
                >
                  <Send className="h-4 w-4 shrink-0" /> Send live notification
                </button>
                <button
                  onClick={() => setTab('algorithm')}
                  className="flex items-center gap-2 p-3 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] transition-colors text-left"
                >
                  <Sliders className="h-4 w-4 shrink-0" /> Tune ranking algorithm
                </button>
                <button
                  onClick={() => {
                    setTab('ads');
                    openCreateAd();
                  }}
                  className="flex items-center gap-2 p-3 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] transition-colors text-left"
                >
                  <Plus className="h-4 w-4 shrink-0" /> Launch ad campaign
                </button>
                <button
                  onClick={() => setTab('announcements')}
                  className="flex items-center gap-2 p-3 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] transition-colors text-left"
                >
                  <Megaphone className="h-4 w-4 shrink-0" /> Post announcement
                </button>
                <button
                  onClick={() => setTab('content')}
                  className="flex items-center gap-2 p-3 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] transition-colors text-left"
                >
                  <BarChart3 className="h-4 w-4 shrink-0" /> Moderate content
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ALGORITHM TAB */}
      {tab === 'algorithm' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Ranking & Discovery Algorithm</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Real server-side scoring engine using engagement ratio, watch completion, recency decay, subscriptions, category affinity, and creator diversity.
              </p>
            </div>
            <div className="flex gap-2">
              <button
                onClick={() => setAlgoDraft(DEFAULT_ALGO)}
                className="px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
              >
                Reset defaults
              </button>
              <button
                disabled={savingAlgo}
                onClick={() => saveAlgorithm(algoDraft)}
                className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
              >
                {savingAlgo ? 'Saving...' : 'Save weights'}
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Scoring weights</div>
              {([
                ['engagementWeight', 'Engagement weight (likes, views, comments)', 0, 5, 0.1],
                ['completionWeight', 'Watch completion affinity weight', 0, 5, 0.1],
                ['recencyHalfLifeHours', 'Recency decay half-life (hours)', 1, 720, 1],
                ['subscriptionBoost', 'Subscribed channel multiplier', 1, 5, 0.05],
                ['categoryAffinityBoost', 'Category affinity multiplier', 1, 5, 0.05],
                ['diversityPenalty', 'Same-creator consecutive penalty', 0, 2, 0.05],
                ['trendingWindowHours', 'Trending velocity window (hours)', 6, 336, 6],
              ] as Array<[keyof AlgorithmConfig, string, number, number, number]>).map(([key, label, min, max, step]) => (
                <div key={key} className="space-y-1.5">
                  <div className="flex items-center justify-between text-xs">
                    <span className="text-[var(--text-secondary)]">{label}</span>
                    <span className="font-mono tabular-nums font-medium">{String(algoDraft[key])}</span>
                  </div>
                  <input
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={Number(algoDraft[key])}
                    onChange={(e) => setAlgoDraft((d) => ({ ...d, [key]: Number(e.target.value) }))}
                    className="w-full accent-white"
                  />
                </div>
              ))}
            </div>

            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
              <div className="text-xs font-semibold uppercase tracking-wider text-[var(--text-muted)]">Platform switches</div>
              {([
                ['adsEnabled', 'Enable ad serving', 'Serve active campaigns in feed, sidebar, and pre-roll slots.'],
                ['allowGuestUploads', 'Allow uploads', 'Permit creators to publish new videos and shorts.'],
                ['maintenanceMode', 'Maintenance notice', 'Display a platform-wide maintenance indicator to visitors.'],
              ] as Array<[keyof AlgorithmConfig, string, string]>).map(([key, title, desc]) => (
                <label key={key} className="flex items-start justify-between gap-4 cursor-pointer py-1">
                  <div>
                    <div className="text-xs font-medium">{title}</div>
                    <div className="text-[11px] text-[var(--text-muted)]">{desc}</div>
                  </div>
                  <input
                    type="checkbox"
                    checked={Boolean(algoDraft[key])}
                    onChange={(e) => setAlgoDraft((d) => ({ ...d, [key]: e.target.checked }))}
                    className="mt-1 h-4 w-4 accent-white"
                  />
                </label>
              ))}
              <div className="pt-2 border-t border-[var(--border-hairline)] space-y-1.5">
                <div className="flex items-center justify-between text-xs">
                  <span className="text-[var(--text-secondary)]">Feed ad spacing (every N videos)</span>
                  <span className="font-mono tabular-nums font-medium">{algoDraft.adFrequency}</span>
                </div>
                <input
                  type="range"
                  min={2}
                  max={24}
                  step={1}
                  value={algoDraft.adFrequency}
                  onChange={(e) => setAlgoDraft((d) => ({ ...d, adFrequency: Number(e.target.value) }))}
                  className="w-full accent-white"
                />
              </div>
            </div>
          </div>

          <section className="space-y-3">
            <h3 className="text-sm font-semibold">Live score inspector</h3>
            <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
              <table className="w-full text-left text-xs tabular-nums">
                <thead className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                  <tr>
                    <th className="py-2.5 px-4 font-medium">Rank</th>
                    <th className="py-2.5 px-4 font-medium">Video</th>
                    <th className="py-2.5 px-4 font-medium">Engagement</th>
                    <th className="py-2.5 px-4 font-medium">Recency</th>
                    <th className="py-2.5 px-4 font-medium">Completion</th>
                    <th className="py-2.5 px-4 font-medium">Sub / Aff</th>
                    <th className="py-2.5 px-4 font-medium">Penalty</th>
                    <th className="py-2.5 px-4 font-medium text-right">Total</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[var(--border-hairline)]">
                  {overview.scoreBreakdowns.length === 0 ? (
                    <tr>
                      <td colSpan={8} className="py-8 px-4 text-center text-[var(--text-muted)]">
                        No public videos available to rank yet. Upload a video to inspect live algorithm scores.
                      </td>
                    </tr>
                  ) : (
                    overview.scoreBreakdowns.map((s, idx) => (
                      <tr key={s.videoId}>
                        <td className="py-2.5 px-4 font-mono text-[var(--text-muted)]">#{idx + 1}</td>
                        <td className="py-2.5 px-4">
                          <div className="font-medium truncate max-w-[220px]">{s.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {s.channelName} · {s.category}
                          </div>
                        </td>
                        <td className="py-2.5 px-4">{s.engagement}</td>
                        <td className="py-2.5 px-4">{s.recency}</td>
                        <td className="py-2.5 px-4">{s.completion}</td>
                        <td className="py-2.5 px-4">
                          {s.subscription} / {s.affinity}
                        </td>
                        <td className="py-2.5 px-4 text-[var(--text-muted)]">-{s.diversityPenalty}</td>
                        <td className="py-2.5 px-4 text-right font-semibold">{s.total}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </section>
        </div>
      )}

      {/* AD MANAGER TAB */}
      {tab === 'ads' && (
        <div className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="text-base font-semibold">Ad Manager</h2>
              <p className="text-xs text-[var(--text-muted)]">
                Create and control native feed, watch sidebar, and skippable pre-roll campaigns with live impression, click, CTR, and budget tracking. No ads appear unless you create an active campaign.
              </p>
            </div>
            <button
              onClick={openCreateAd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
            >
              <Plus className="h-3.5 w-3.5" /> New campaign
            </button>
          </div>

          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 tabular-nums">
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4">
              <div className="text-xs text-[var(--text-muted)]">Active campaigns</div>
              <div className="text-xl font-semibold mt-1">{overview.stats.activeAds}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4">
              <div className="text-xs text-[var(--text-muted)]">Impressions</div>
              <div className="text-xl font-semibold mt-1">{formatCompact(overview.stats.totalAdImpressions)}</div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4">
              <div className="text-xs text-[var(--text-muted)]">Clicks · CTR</div>
              <div className="text-xl font-semibold mt-1">
                {formatCompact(overview.stats.totalAdClicks)} · {overallCtr}%
              </div>
            </div>
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4">
              <div className="text-xs text-[var(--text-muted)]">Tracked spend</div>
              <div className="text-xl font-semibold mt-1">${overview.stats.totalAdSpend.toFixed(2)}</div>
            </div>
          </div>

          {adChartData.length > 0 && (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-3">
              <div className="text-xs font-semibold text-[var(--text-secondary)]">Campaign impressions vs clicks</div>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={adChartData}>
                    <CartesianGrid stroke="var(--border-hairline)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 11, fill: 'var(--text-muted)' }} axisLine={false} tickLine={false} />
                    <Tooltip
                      contentStyle={{
                        background: 'var(--surface-elevated)',
                        border: '1px solid var(--border-hairline)',
                        borderRadius: '8px',
                        fontSize: '12px',
                      }}
                    />
                    <Bar dataKey="impressions" fill="#d4d4d4" radius={[4, 4, 0, 0]} />
                    <Bar dataKey="clicks" fill="#525252" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          )}

          <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
            <table className="w-full text-left text-xs tabular-nums">
              <thead className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Campaign</th>
                  <th className="py-2.5 px-4 font-medium">Placement</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium">Impr. / Clicks</th>
                  <th className="py-2.5 px-4 font-medium">Spend / Budget</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {overview.ads.length === 0 ? (
                  <tr>
                    <td colSpan={6} className="py-10 px-4 text-center text-[var(--text-muted)]">
                      No ad campaigns configured yet. Click "New campaign" to create a real sponsored placement.
                    </td>
                  </tr>
                ) : (
                  overview.ads.map((ad) => {
                    const ctr = ad.impressions > 0 ? ((ad.clicks / ad.impressions) * 100).toFixed(2) : '0.00';
                    const pct = ad.budget > 0 ? Math.min(100, (ad.spend / ad.budget) * 100) : 0;
                    return (
                      <tr key={ad.id}>
                        <td className="py-3 px-4">
                          <div className="font-semibold">{ad.title}</div>
                          <div className="text-[11px] text-[var(--text-muted)]">
                            {ad.sponsorName} · {ad.targetCategory}
                          </div>
                        </td>
                        <td className="py-3 px-4 capitalize">{ad.placement.replace('_', ' ')}</td>
                        <td className="py-3 px-4 capitalize">{ad.status}</td>
                        <td className="py-3 px-4">
                          {ad.impressions} / {ad.clicks} ({ctr}%)
                        </td>
                        <td className="py-3 px-4">
                          <div>
                            ${ad.spend.toFixed(2)} / ${ad.budget.toFixed(0)}
                          </div>
                          {ad.budget > 0 && (
                            <div className="w-24 h-1 rounded bg-[var(--surface-subtle)] mt-1 overflow-hidden">
                              <div className="h-full bg-[var(--text-primary)]" style={{ width: `${pct}%` }} />
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-4 text-right whitespace-nowrap space-x-1.5">
                          <button
                            onClick={() => openEditAd(ad)}
                            className="px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                          >
                            Edit
                          </button>
                          {ad.status === 'active' ? (
                            <button
                              onClick={() => updateAdStatus(ad, 'paused')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                            >
                              <Pause className="h-3 w-3" /> Pause
                            </button>
                          ) : (
                            <button
                              onClick={() => updateAdStatus(ad, 'active')}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded bg-[var(--accent-solid)] text-[var(--accent-foreground)]"
                            >
                              <Play className="h-3 w-3" /> Activate
                            </button>
                          )}
                          <button
                            onClick={() => deleteAd(ad.id)}
                            className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                            aria-label="Delete campaign"
                          >
                            <Trash2 className="h-3 w-3" />
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* NOTIFICATIONS TAB */}
      {tab === 'notifications' && (
        <div className="space-y-6">
          <form
            onSubmit={sendNotification}
            className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-4"
          >
            <div className="flex items-center gap-2.5">
              <Bell className="h-4 w-4" />
              <div>
                <h2 className="text-sm font-semibold">Send live notification to everyone</h2>
                <p className="text-[11px] text-[var(--text-muted)]">
                  Delivered immediately over WebSocket to every viewer&apos;s notification bell.
                </p>
              </div>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              <input
                required
                value={notifTitle}
                onChange={(e) => setNotifTitle(e.target.value)}
                placeholder="Notification title"
                className="sm:col-span-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5"
              />
              <select
                value={notifType}
                onChange={(e) => setNotifType(e.target.value as NotificationItem['type'])}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2.5 capitalize"
              >
                <option value="community">General / Community</option>
                <option value="upload">New Upload</option>
                <option value="live">Live Broadcast</option>
                <option value="security">Security / Policy</option>
                <option value="subscription">Creator Update</option>
              </select>
            </div>
            <textarea
              required
              value={notifBody}
              onChange={(e) => setNotifBody(e.target.value)}
              rows={2}
              placeholder="Write the message users will see in their bell inbox..."
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2.5 text-xs"
            />
            <div className="flex flex-col sm:flex-row sm:items-center gap-3">
              <input
                value={notifUrl}
                onChange={(e) => setNotifUrl(e.target.value)}
                placeholder="Optional link (e.g. /live or https://...)"
                className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3.5 py-2 text-xs"
              />
              <button
                type="submit"
                disabled={sendingNotif || !notifTitle.trim() || !notifBody.trim()}
                className="inline-flex items-center justify-center gap-1.5 px-5 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90 disabled:opacity-40 whitespace-nowrap"
              >
                <Send className="h-3.5 w-3.5" /> {sendingNotif ? 'Sending...' : 'Send notification'}
              </button>
            </div>
          </form>

          <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
            {(overview.notifications || []).length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">No notifications sent yet.</div>
            ) : (
              (overview.notifications || []).map((n) => (
                <div key={n.id} className="p-4 flex items-start justify-between gap-4 text-xs">
                  <div className="space-y-0.5 max-w-2xl">
                    <div className="font-semibold">
                      {n.title}{' '}
                      <span className="font-normal text-[var(--text-muted)] capitalize">
                        · {n.type} · {formatRelativeDate(n.createdAt)}
                      </span>
                    </div>
                    <p className="text-[var(--text-secondary)]">{n.body}</p>
                  </div>
                  <button
                    onClick={() => deleteNotification(n.id)}
                    className="p-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)] shrink-0"
                    aria-label="Delete notification"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* ANNOUNCEMENTS TAB */}
      {tab === 'announcements' && (
        <div className="space-y-6">
          <form
            onSubmit={publishAnnouncement}
            className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-3"
          >
            <div className="text-sm font-semibold">Broadcast platform announcement</div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <input
                value={annTitle}
                onChange={(e) => setAnnTitle(e.target.value)}
                placeholder="Announcement headline"
                className="sm:col-span-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
              />
              <select
                value={annSeverity}
                onChange={(e) => setAnnSeverity(e.target.value as AnnouncementItem['severity'])}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-xs capitalize"
              >
                <option value="info">Info</option>
                <option value="warning">Warning</option>
                <option value="maintenance">Maintenance</option>
              </select>
            </div>
            <textarea
              value={annMessage}
              onChange={(e) => setAnnMessage(e.target.value)}
              rows={2}
              placeholder="Write the message visitors will see at the top of Kinoform..."
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
            />
            <button
              type="submit"
              disabled={!annTitle.trim() || !annMessage.trim()}
              className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
            >
              Publish announcement
            </button>
          </form>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
            {overview.announcements.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">No announcements published yet.</div>
            ) : (
              overview.announcements.map((a) => (
                <div key={a.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="space-y-0.5 max-w-2xl">
                    <div className="font-semibold">
                      {a.title} <span className="font-normal text-[var(--text-muted)]">· {a.severity} · {a.active ? 'Live' : 'Hidden'}</span>
                    </div>
                    <p className="text-[var(--text-secondary)]">{a.message}</p>
                  </div>
                  <div className="flex gap-2">
                    <button
                      onClick={() => toggleAnnouncement(a)}
                      className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      {a.active ? 'Hide' : 'Show'}
                    </button>
                    <button
                      onClick={() => deleteAnnouncement(a.id)}
                      className="p-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                      aria-label="Delete announcement"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* USERS TAB */}
      {tab === 'users' && (
        <section className="space-y-4">
          {Boolean((overview as any).isOwner) && (
            <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold">Assign admin access</h3>
                <p className="text-xs text-[var(--text-muted)] mt-0.5">
                  Only <span className="font-medium text-[var(--text-primary)]">praveen.space@gmail.com</span> can grant or revoke admin panel visibility.
                </p>
              </div>
              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  const email = inviteAdminEmail.trim().toLowerCase();
                  if (!email) return;
                  setAssigningAdmin(true);
                  try {
                    const res = await fetch('/api/admin/assign-role', {
                      method: 'POST',
                      headers: authHeaders(true),
                      body: JSON.stringify({ email, grant: true }),
                    });
                    const data = await res.json().catch(() => ({}));
                    if (!res.ok) {
                      flash(data.error || 'Could not assign admin.');
                    } else {
                      setInviteAdminEmail('');
                      flash(`Granted admin access to ${email}`);
                      await fetchOverview();
                    }
                  } finally {
                    setAssigningAdmin(false);
                  }
                }}
                className="flex flex-wrap gap-2"
              >
                <input
                  type="email"
                  required
                  value={inviteAdminEmail}
                  onChange={(e) => setInviteAdminEmail(e.target.value)}
                  placeholder="Enter user email to grant admin access"
                  className="flex-1 min-w-[220px] rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2 text-xs"
                />
                <button
                  type="submit"
                  disabled={assigningAdmin || !inviteAdminEmail.trim()}
                  className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold disabled:opacity-40"
                >
                  {assigningAdmin ? 'Assigning...' : 'Grant admin'}
                </button>
              </form>

              {Array.isArray((overview as any).adminEmails) && (overview as any).adminEmails.length > 0 && (
                <div className="flex flex-wrap gap-2 pt-1">
                  {((overview as any).adminEmails as string[]).map((em) => (
                    <span
                      key={em}
                      className="inline-flex items-center gap-2 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-2.5 py-1 text-[11px]"
                    >
                      <span>{em}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          const res = await fetch('/api/admin/assign-role', {
                            method: 'POST',
                            headers: authHeaders(true),
                            body: JSON.stringify({ email: em, grant: false }),
                          });
                          if (res.ok) {
                            flash(`Revoked admin access from ${em}`);
                            await fetchOverview();
                          }
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)] font-semibold"
                        title="Revoke admin access"
                      >
                        ×
                      </button>
                    </span>
                  ))}
                </div>
              )}
            </div>
          )}

          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">User accounts & channels</h2>
            <div className="relative">
              <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Search users..."
                className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-xs"
              />
            </div>
          </div>

          <div className="overflow-x-auto rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)]">
            <table className="w-full text-left text-xs">
              <thead className="border-b border-[var(--border-hairline)] text-[var(--text-muted)]">
                <tr>
                  <th className="py-2.5 px-4 font-medium">Name</th>
                  <th className="py-2.5 px-4 font-medium">Email</th>
                  <th className="py-2.5 px-4 font-medium">Role</th>
                  <th className="py-2.5 px-4 font-medium">Status</th>
                  <th className="py-2.5 px-4 font-medium text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-hairline)]">
                {filteredUsers.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 px-4 text-center text-[var(--text-muted)]">
                      No registered users found yet.
                    </td>
                  </tr>
                ) : (
                  filteredUsers.map((u) => {
                    const isPrimary = u.email.toLowerCase() === 'praveen.space@gmail.com';
                    return (
                    <tr key={u.id}>
                      <td className="py-2.5 px-4 font-medium">
                        {u.displayName}
                        {isPrimary && (
                          <span className="ml-2 text-[10px] font-medium px-1.5 py-0.5 rounded bg-[var(--surface-subtle)] border border-[var(--border-hairline)]">
                            Owner
                          </span>
                        )}
                      </td>
                      <td className="py-2.5 px-4 text-[var(--text-secondary)]">{u.email}</td>
                      <td className="py-2.5 px-4">
                        <select
                          value={u.role}
                          disabled={isPrimary || (!Boolean((overview as any).isOwner) && u.role === 'admin')}
                          onChange={(e) => runAction('user', u.id, 'role', e.target.value)}
                          className="rounded bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-2 py-1 text-xs capitalize disabled:opacity-50"
                        >
                          <option value="user">User</option>
                          <option value="creator">Creator</option>
                          <option value="moderator">Moderator</option>
                          {Boolean((overview as any).isOwner) || u.role === 'admin' ? (
                            <option value="admin">Admin</option>
                          ) : null}
                        </select>
                      </td>
                      <td className="py-2.5 px-4 capitalize">{u.accountStatus}</td>
                      <td className="py-2.5 px-4 text-right space-x-1.5 whitespace-nowrap">
                        {!isPrimary && (
                          <>
                            {u.accountStatus === 'active' ? (
                              <button
                                onClick={() => runAction('user', u.id, 'suspend')}
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                              >
                                <Ban className="h-3 w-3" /> Suspend
                              </button>
                            ) : (
                              <button
                                onClick={() => runAction('user', u.id, 'activate')}
                                className="px-2.5 py-1 rounded bg-[var(--accent-solid)] text-[var(--accent-foreground)]"
                              >
                                Restore
                              </button>
                            )}
                            <button
                              onClick={() => runAction('user', u.id, 'delete')}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                              aria-label="Delete user"
                            >
                              <Trash2 className="h-3 w-3" />
                            </button>
                          </>
                        )}
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>

          {overview.channels.length > 0 && (
            <div className="space-y-2 pt-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Channels verification</h3>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
                {overview.channels.map((ch) => (
                  <div key={ch.id} className="p-3.5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <span className="font-semibold">{ch.name}</span>{' '}
                      <span className="text-[var(--text-muted)]">
                        {ch.handle} · {ch.verified ? 'Verified' : 'Standard'}
                      </span>
                    </div>
                    <button
                      onClick={() => runAction('channel', ch.id, 'verify')}
                      className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      <BadgeCheck className="h-3.5 w-3.5" /> {ch.verified ? 'Remove badge' : 'Verify channel'}
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* CONTENT TAB */}
      {tab === 'content' && (
        <section className="space-y-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Content moderation</h2>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={contentSearch}
                  onChange={(e) => setContentSearch(e.target.value)}
                  placeholder="Search videos..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-xs"
                />
              </div>
              <button
                onClick={() =>
                  exportCsv(
                    'kinoform-content.csv',
                    ['ID', 'Title', 'Channel', 'Category', 'Visibility', 'Views', 'Likes'],
                    overview.videos.map((v) => [v.id, v.title, v.channelName, v.category, v.visibility, v.viewCount, v.likeCount])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
            {filteredVideos.length === 0 ? (
              <div className="p-8 text-center text-xs text-[var(--text-muted)]">No videos uploaded yet.</div>
            ) : (
              filteredVideos.map((v) => (
                <div key={v.id} className="p-3.5 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="flex items-center gap-3 min-w-0">
                    {v.thumbnailUrl ? (
                      <img src={v.thumbnailUrl} alt={v.title} referrerPolicy="no-referrer" className="w-16 aspect-video rounded object-cover shrink-0" />
                    ) : (
                      <div className="w-16 aspect-video rounded bg-neutral-900 shrink-0" />
                    )}
                    <div className="min-w-0">
                      <div className="font-medium truncate">{v.title}</div>
                      <div className="text-[var(--text-muted)]">
                        {v.channelName} · {v.visibility} · {formatCompact(v.viewCount)} views · {v.isFeatured ? 'Featured' : 'Standard'}
                      </div>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      onClick={() => runAction('video', v.id, 'feature')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      <Star className="h-3 w-3" /> {v.isFeatured ? 'Unfeature' : 'Feature'}
                    </button>
                    <button
                      onClick={() => runAction('video', v.id, 'hide')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      {v.visibility === 'public' ? <EyeOff className="h-3 w-3" /> : <Eye className="h-3 w-3" />}
                      {v.visibility === 'public' ? 'Unlist' : 'Publish'}
                    </button>
                    <button
                      onClick={() => runAction('video', v.id, 'remove')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>

          {overview.shorts.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Shorts ({overview.shorts.length})</h3>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
                {overview.shorts.map((s) => (
                  <div key={s.id} className="p-3.5 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <div className="font-medium">{s.title}</div>
                      <div className="text-[var(--text-muted)]">{s.channelName} · {formatCompact(s.viewCount)} views</div>
                    </div>
                    <button
                      onClick={() => runAction('short', s.id, 'remove')}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                    >
                      <Trash2 className="h-3 w-3" /> Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {overview.liveStreams.length > 0 && (
            <div className="space-y-2">
              <h3 className="text-xs font-semibold text-[var(--text-muted)] uppercase tracking-wider">Live streams ({overview.liveStreams.length})</h3>
              <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
                {overview.liveStreams.map((l) => (
                  <div key={l.id} className="p-3.5 flex items-center justify-between gap-4 text-xs">
                    <div className="flex items-center gap-2">
                      <Radio className="h-3.5 w-3.5" />
                      <div>
                        <div className="font-medium">{l.title}</div>
                        <div className="text-[var(--text-muted)] capitalize">{l.channelName} · {l.streamStatus}</div>
                      </div>
                    </div>
                    <div className="flex gap-2">
                      {l.streamStatus === 'live' && (
                        <button
                          onClick={() => runAction('live', l.id, 'end')}
                          className="px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                        >
                          End stream
                        </button>
                      )}
                      <button
                        onClick={() => runAction('live', l.id, 'remove')}
                        className="px-2.5 py-1 rounded border border-[var(--border-hairline)] hover:bg-[var(--surface-hover)]"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </section>
      )}

      {/* REPORTS TAB */}
      {tab === 'reports' && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">Reports queue</h2>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
            {overview.reports.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">Queue is clear.</div>
            ) : (
              overview.reports.map((r) => (
                <div key={r.id} className="p-4 flex flex-wrap items-center justify-between gap-4 text-xs">
                  <div className="space-y-0.5">
                    <div className="font-semibold capitalize">
                      {r.targetType} · {r.reason}
                    </div>
                    <div className="text-[var(--text-muted)]">
                      Target: {r.targetId} · Status: {r.status} · {formatRelativeDate(r.createdAt)}
                    </div>
                  </div>
                  {r.status === 'pending' && (
                    <div className="flex gap-2">
                      <button
                        onClick={() => runAction('report', r.id, 'resolve')}
                        className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)]"
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" /> Resolve
                      </button>
                      <button
                        onClick={() => runAction('report', r.id, 'dismiss')}
                        className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)]"
                      >
                        Dismiss
                      </button>
                    </div>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* FEEDBACK TAB */}
      {tab === 'feedback' && (
        <section className="space-y-3">
          <h2 className="text-sm font-semibold">User feedback</h2>
          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
            {overview.feedback.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">No feedback submitted yet.</div>
            ) : (
              overview.feedback.map((fb) => (
                <div key={fb.id} className="p-4 flex flex-wrap items-start justify-between gap-4 text-xs">
                  <div className="space-y-1 max-w-2xl">
                    <div className="font-semibold capitalize">
                      {fb.category} · {fb.authorName}{' '}
                      <span className="font-normal text-[var(--text-muted)]">· {formatRelativeDate(fb.createdAt)}</span>
                    </div>
                    <p className="text-[var(--text-secondary)] leading-relaxed">{fb.message}</p>
                  </div>
                  {fb.status === 'open' ? (
                    <button
                      onClick={() => runAction('feedback', fb.id, 'review')}
                      className="px-3 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)]"
                    >
                      Mark reviewed
                    </button>
                  ) : (
                    <span className="text-[var(--text-muted)]">Reviewed</span>
                  )}
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* AUDIT TAB */}
      {tab === 'audit' && (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-semibold">Moderation audit log</h2>
            <div className="flex items-center gap-2">
              <div className="relative">
                <Search className="h-3.5 w-3.5 text-[var(--text-muted)] absolute left-3 top-1/2 -translate-y-1/2" />
                <input
                  value={auditSearch}
                  onChange={(e) => setAuditSearch(e.target.value)}
                  placeholder="Filter audit log..."
                  className="pl-8 pr-3 py-1.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] text-xs"
                />
              </div>
              <button
                onClick={() =>
                  exportCsv(
                    'kinoform-audit-log.csv',
                    ['Timestamp', 'Admin', 'Action', 'Target Type', 'Target ID', 'Notes'],
                    overview.moderationActions.map((m) => [m.createdAt, m.adminName, m.action, m.targetType, m.targetId, m.notes])
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
              >
                <Download className="h-3.5 w-3.5" /> Export CSV
              </button>
            </div>
          </div>

          <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)]">
            {filteredAudit.length === 0 ? (
              <div className="p-6 text-center text-xs text-[var(--text-muted)]">No moderation actions recorded yet.</div>
            ) : (
              filteredAudit.map((m) => (
                <div key={m.id} className="p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                  <div>
                    <span className="font-semibold">{m.adminName}</span>{' '}
                    <span className="text-[var(--text-secondary)]">
                      performed <span className="font-mono">{m.action}</span> on {m.targetType} ({m.targetId})
                    </span>
                    {m.notes && <span className="text-[var(--text-muted)]"> · {m.notes}</span>}
                  </div>
                  <span className="text-[var(--text-muted)] tabular-nums">{formatRelativeDate(m.createdAt)}</span>
                </div>
              ))
            )}
          </div>
        </section>
      )}

      {/* CREATE / EDIT AD MODAL */}
      {adModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={submitAd}
            className="w-full max-w-lg max-h-[90vh] overflow-y-auto rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-6 space-y-4 text-xs"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-semibold">{editingAd ? 'Edit ad campaign' : 'Create ad campaign'}</h3>
              <button type="button" onClick={() => setAdModalOpen(false)} className="text-[var(--text-muted)] hover:text-[var(--text-primary)]">
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={adForm.title}
                onChange={(e) => setAdForm((f) => ({ ...f, title: e.target.value }))}
                placeholder="Campaign headline"
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              />
              <input
                required
                value={adForm.sponsorName}
                onChange={(e) => setAdForm((f) => ({ ...f, sponsorName: e.target.value }))}
                placeholder="Sponsor name"
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              />
            </div>

            <textarea
              value={adForm.description}
              onChange={(e) => setAdForm((f) => ({ ...f, description: e.target.value }))}
              rows={2}
              placeholder="Short ad copy..."
              className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
            />

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                required
                value={adForm.clickUrl}
                onChange={(e) => setAdForm((f) => ({ ...f, clickUrl: e.target.value }))}
                placeholder="Destination URL (https://...)"
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              />
              <input
                value={adForm.ctaLabel}
                onChange={(e) => setAdForm((f) => ({ ...f, ctaLabel: e.target.value }))}
                placeholder="Button label (e.g. Learn more)"
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              />
            </div>

            <div className="flex items-center gap-2">
              <input
                value={adForm.creativeUrl}
                onChange={(e) => setAdForm((f) => ({ ...f, creativeUrl: e.target.value }))}
                placeholder="Creative image URL (optional)"
                className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              />
              <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-[var(--border-hairline)] cursor-pointer hover:bg-[var(--surface-hover)] shrink-0">
                <Upload className="h-3.5 w-3.5" /> {uploadingCreative ? 'Uploading...' : 'Upload'}
                <input
                  type="file"
                  accept="image/*"
                  className="hidden"
                  onChange={(e) => handleUploadCreative(e.target.files?.[0])}
                />
              </label>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              <select
                value={adForm.placement}
                onChange={(e) => setAdForm((f) => ({ ...f, placement: e.target.value as AdPlacement }))}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              >
                <option value="home_feed">Home feed</option>
                <option value="watch_sidebar">Watch sidebar</option>
                <option value="preroll">Pre-roll banner</option>
              </select>
              <select
                value={adForm.targetCategory}
                onChange={(e) => setAdForm((f) => ({ ...f, targetCategory: e.target.value }))}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              >
                {AD_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
              <select
                value={adForm.status}
                onChange={(e) => setAdForm((f) => ({ ...f, status: e.target.value as AdCampaign['status'] }))}
                className="rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
              >
                <option value="active">Active</option>
                <option value="paused">Paused</option>
                <option value="ended">Ended</option>
              </select>
            </div>

            <div className="grid grid-cols-3 gap-3">
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">Budget ($)</span>
                <input
                  type="number"
                  min={0}
                  value={adForm.budget}
                  onChange={(e) => setAdForm((f) => ({ ...f, budget: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">CPM ($)</span>
                <input
                  type="number"
                  min={0}
                  step={0.5}
                  value={adForm.cpm}
                  onChange={(e) => setAdForm((f) => ({ ...f, cpm: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
                />
              </label>
              <label className="space-y-1">
                <span className="text-[var(--text-muted)]">Impr. cap</span>
                <input
                  type="number"
                  min={0}
                  value={adForm.dailyCap}
                  onChange={(e) => setAdForm((f) => ({ ...f, dailyCap: Number(e.target.value) }))}
                  className="w-full rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] px-3 py-2"
                />
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAdModalOpen(false)}
                className="px-4 py-2 rounded-lg border border-[var(--border-hairline)]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] font-semibold"
              >
                {editingAd ? 'Save campaign' : 'Launch campaign'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
