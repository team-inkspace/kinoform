import express from 'express';
import http from 'http';
import path from 'path';
import fs from 'fs';
import crypto from 'crypto';
import multer from 'multer';
import { WebSocketServer, WebSocket } from 'ws';
import { createClient } from '@supabase/supabase-js';
import dotenv from 'dotenv';

dotenv.config();

const PORT = Number(process.env.PORT) || 3000;
const SUPABASE_URL = process.env.VITE_SUPABASE_URL || 'https://hcnolpjkqcslvefyodgs.supabase.co';
const SUPABASE_PUBLISHABLE_KEY =
  process.env.VITE_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_WauQZEU_mh-miiVlzW1N_w_Q39ycu3_';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const ADMIN_PASSCODE = process.env.ADMIN_PASSCODE || '';

const EXPECTED_TABLES = [
  'profiles',
  'channels',
  'videos',
  'shorts',
  'subscriptions',
  'video_likes',
  'comments',
  'comment_likes',
  'playlists',
  'playlist_videos',
  'watch_history',
  'watch_later',
  'notifications',
  'community_posts',
  'post_likes',
  'reports',
  'live_streams',
  'live_chat_messages',
  'user_settings',
  'creator_analytics',
  'moderation_actions',
];

const DATA_DIR = path.resolve(process.cwd(), 'data');
const UPLOAD_DIR = path.resolve(DATA_DIR, 'uploads');
const STORE_PATH = path.resolve(DATA_DIR, 'store.json');
const MIGRATION_PATH = path.resolve(process.cwd(), 'supabase', 'migrations', '001_initial_schema.sql');

fs.mkdirSync(UPLOAD_DIR, { recursive: true });

const supabaseServer = createClient(
  SUPABASE_URL,
  SUPABASE_SERVICE_ROLE_KEY || SUPABASE_PUBLISHABLE_KEY,
  { auth: { persistSession: false, autoRefreshToken: false } }
);

const hashSecret = (secret: string, salt?: string) => {
  const s = salt || crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(secret, s, 64).toString('hex');
  return `${s}:${derived}`;
};

const verifySecret = (secret: string, stored: string) => {
  const parts = stored.split(':');
  if (parts.length !== 2) return false;
  const [salt, key] = parts;
  const derived = crypto.scryptSync(secret, salt, 64);
  const keyBuf = Buffer.from(key, 'hex');
  if (derived.length !== keyBuf.length) return false;
  return crypto.timingSafeEqual(derived, keyBuf);
};

const adminTokens = new Map<string, { name: string; createdAt: number }>();

const DEFAULT_ALGORITHM_CONFIG = {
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

const SEEDED_VIDEO_IDS = new Set([
  'vid-concrete-light',
  'vid-anamorphic-craft',
  'vid-modular-harmony',
  'vid-voltage-studies',
  'vid-tokyo-rain',
]);
const SEEDED_CHANNEL_IDS = new Set([
  'ch-atelier-nocturne',
  'ch-monolith-optics',
  'ch-voltage-studies',
  'ch-field-notes',
]);
const SEEDED_MEDIA_PREFIXES = [
  '/media/arch_concrete',
  '/media/film_camera',
  '/media/analog_synth',
  '/media/tokyo_rain',
  '/media/shorts/coastal_mist',
  '/media/hls/arch/',
];

function isSafeHttpOrRelativeUrl(url: unknown): string {
  if (typeof url !== 'string') return '';
  const trimmed = url.trim();
  if (!trimmed) return '';
  if (trimmed.startsWith('/') || trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }
  return '';
}

function createInitialStore() {
  return {
    adminCredentialHash: '' as string,
    channels: [] as Array<{
      id: string;
      ownerId: string;
      name: string;
      handle: string;
      description: string;
      avatarUrl: string;
      bannerUrl?: string;
      subscriberCount: number;
      totalViews: number;
      verified: boolean;
      monetisationStatus: 'ineligible' | 'pending' | 'approved' | 'paused';
      websiteUrl?: string;
      featuredVideoId?: string;
      createdAt: string;
    }>,
    videos: [] as Array<Record<string, any>>,
    shorts: [] as Array<Record<string, any>>,
    comments: [] as Array<Record<string, any>>,
    playlists: [] as Array<Record<string, any>>,
    subscriptions: [] as string[],
    watchLater: [] as string[],
    watchHistory: [] as Array<{
      videoId: string;
      progressSeconds: number;
      durationSeconds: number;
      watchedAt: string;
    }>,
    reactions: {} as Record<string, 'like' | 'dislike'>,
    commentLikes: [] as string[],
    postLikes: [] as string[],
    pollVotes: {} as Record<string, string>,
    notifications: [] as Array<Record<string, any>>,
    communityPosts: [] as Array<Record<string, any>>,
    liveStreams: [] as Array<Record<string, any>>,
    liveChatMessages: [] as Array<Record<string, any>>,
    reports: [] as Array<Record<string, any>>,
    moderationActions: [] as Array<{
      id: string;
      adminName: string;
      targetType: string;
      targetId: string;
      action: string;
      notes: string;
      createdAt: string;
    }>,
    feedback: [] as Array<{
      id: string;
      category: 'bug' | 'feature' | 'design' | 'general';
      message: string;
      authorName: string;
      authorEmail: string;
      status: 'open' | 'reviewed';
      createdAt: string;
    }>,
    ads: [] as Array<{
      id: string;
      title: string;
      sponsorName: string;
      description: string;
      creativeUrl: string;
      clickUrl: string;
      ctaLabel: string;
      placement: 'home_feed' | 'watch_sidebar' | 'preroll';
      targetCategory: string;
      status: 'active' | 'paused' | 'ended';
      budget: number;
      cpm: number;
      impressions: number;
      clicks: number;
      spend: number;
      dailyCap: number;
      createdAt: string;
    }>,
    announcements: [] as Array<{
      id: string;
      title: string;
      message: string;
      severity: 'info' | 'warning' | 'maintenance';
      active: boolean;
      createdAt: string;
    }>,
    stories: [] as Array<Record<string, any>>,
    socialPosts: [] as Array<Record<string, any>>,
    conversations: [] as Array<Record<string, any>>,
    chatMessages: [] as Array<Record<string, any>>,
    sounds: [] as Array<Record<string, any>>,
    following: [] as string[],
    algorithmConfig: { ...DEFAULT_ALGORITHM_CONFIG },
    userProfiles: [] as Array<{
      id: string;
      email: string;
      username: string;
      displayName: string;
      avatarUrl?: string;
      bannerUrl?: string;
      bio?: string;
      websiteUrl?: string;
      role: 'user' | 'creator' | 'moderator' | 'admin';
      accountStatus: 'active' | 'restricted' | 'suspended' | 'banned';
    }>,
    adminEmails: [] as string[],
    analyticsSeries: [] as Array<{
      date: string;
      views: number;
      watchMinutes: number;
      impressions: number;
      subscribersGained: number;
    }>,
    settings: {
      theme: 'dark',
      autoplay: true,
      defaultQuality: 'auto',
      captionsEnabled: false,
      pauseWatchHistory: false,
      pauseSearchHistory: false,
      restrictedMode: false,
      language: 'en',
      emailNotifications: true,
      inAppNotifications: true,
    },
  };
}

function purgeSeededFakeData(data: any) {
  let changed = false;
  const isFakeMedia = (url?: string) =>
    typeof url === 'string' && SEEDED_MEDIA_PREFIXES.some((p) => url.startsWith(p));

  if (Array.isArray(data.videos)) {
    const next = data.videos.filter(
      (v: any) => !SEEDED_VIDEO_IDS.has(v.id) && !isFakeMedia(v.videoUrl) && !isFakeMedia(v.hlsUrl)
    );
    if (next.length !== data.videos.length) {
      data.videos = next;
      changed = true;
    }
  }
  const realVideoIds = new Set((data.videos || []).map((v: any) => v.id));

  if (Array.isArray(data.shorts)) {
    const next = data.shorts.filter(
      (s: any) => !SEEDED_CHANNEL_IDS.has(s.channelId) && !isFakeMedia(s.videoUrl)
    );
    if (next.length !== data.shorts.length) {
      data.shorts = next;
      changed = true;
    }
  }
  if (Array.isArray(data.channels)) {
    const next = data.channels.filter((c: any) => !SEEDED_CHANNEL_IDS.has(c.id));
    if (next.length !== data.channels.length) {
      data.channels = next;
      changed = true;
    }
  }
  const realChannelIds = new Set((data.channels || []).map((c: any) => c.id));

  if (Array.isArray(data.userProfiles)) {
    const next = data.userProfiles.filter(
      (u: any) => typeof u.email === 'string' && !u.email.endsWith('.example')
    );
    if (next.length !== data.userProfiles.length) {
      data.userProfiles = next;
      changed = true;
    }
  }
  if (Array.isArray(data.comments)) {
    const next = data.comments.filter((c: any) => !SEEDED_VIDEO_IDS.has(c.targetId));
    if (next.length !== data.comments.length) {
      data.comments = next;
      changed = true;
    }
  }
  if (Array.isArray(data.communityPosts)) {
    const next = data.communityPosts.filter((p: any) => !SEEDED_CHANNEL_IDS.has(p.channelId));
    if (next.length !== data.communityPosts.length) {
      data.communityPosts = next;
      changed = true;
    }
  }
  if (Array.isArray(data.liveStreams)) {
    const next = data.liveStreams.filter(
      (l: any) => !SEEDED_CHANNEL_IDS.has(l.channelId) && !isFakeMedia(l.playbackUrl)
    );
    if (next.length !== data.liveStreams.length) {
      data.liveStreams = next;
      changed = true;
    }
  }
  const realStreamIds = new Set((data.liveStreams || []).map((l: any) => l.id));
  if (Array.isArray(data.liveChatMessages)) {
    const next = data.liveChatMessages.filter((m: any) => realStreamIds.has(m.streamId));
    if (next.length !== data.liveChatMessages.length) {
      data.liveChatMessages = next;
      changed = true;
    }
  }
  if (Array.isArray(data.reports)) {
    const next = data.reports.filter(
      (r: any) => !SEEDED_VIDEO_IDS.has(r.targetId) && r.details !== 'Flagged for moderation queue demonstration.'
    );
    if (next.length !== data.reports.length) {
      data.reports = next;
      changed = true;
    }
  }
  if (Array.isArray(data.notifications)) {
    const next = data.notifications.filter(
      (n: any) => (!n.videoId || realVideoIds.has(n.videoId)) && !String(n.title || '').includes('Voltage Studies')
    );
    if (next.length !== data.notifications.length) {
      data.notifications = next;
      changed = true;
    }
  }
  if (Array.isArray(data.subscriptions)) {
    const next = data.subscriptions.filter((id: string) => realChannelIds.has(id));
    if (next.length !== data.subscriptions.length) {
      data.subscriptions = next;
      changed = true;
    }
  }
  if (Array.isArray(data.watchHistory)) {
    const next = data.watchHistory.filter((h: any) => realVideoIds.has(h.videoId));
    if (next.length !== data.watchHistory.length) {
      data.watchHistory = next;
      changed = true;
    }
  }
  if (Array.isArray(data.watchLater)) {
    const next = data.watchLater.filter((id: string) => realVideoIds.has(id));
    if (next.length !== data.watchLater.length) {
      data.watchLater = next;
      changed = true;
    }
  }
  if (Array.isArray(data.playlists)) {
    const next = data.playlists
      .filter((p: any) => p.id !== 'pl-monochrome-study' && p.id !== 'pl-evening-studies')
      .map((p: any) => ({
        ...p,
        videoIds: Array.isArray(p.videoIds) ? p.videoIds.filter((id: string) => realVideoIds.has(id)) : [],
      }));
    if (JSON.stringify(next) !== JSON.stringify(data.playlists)) {
      data.playlists = next;
      changed = true;
    }
  }
  if ((data.videos || []).length === 0 && Array.isArray(data.analyticsSeries) && data.analyticsSeries.length > 0) {
    data.analyticsSeries = [];
    changed = true;
  }
  if (!Array.isArray(data.ads)) {
    data.ads = [];
    changed = true;
  }
  if (!Array.isArray(data.announcements)) {
    data.announcements = [];
    changed = true;
  }
  if (!Array.isArray(data.feedback)) {
    data.feedback = [];
    changed = true;
  }
  if (!data.algorithmConfig || typeof data.algorithmConfig !== 'object') {
    data.algorithmConfig = { ...DEFAULT_ALGORITHM_CONFIG };
    changed = true;
  } else {
    data.algorithmConfig = { ...DEFAULT_ALGORITHM_CONFIG, ...data.algorithmConfig };
  }
  // Strip legacy stock avatar placeholder from any existing saved records
  const isLegacyPlaceholder = (url: unknown) =>
    typeof url === 'string' && url.includes('avatar_director_1798450996288');
  const scrubFields = (arr: unknown, fields: string[]) => {
    if (!Array.isArray(arr)) return;
    for (const item of arr) {
      if (!item || typeof item !== 'object') continue;
      for (const f of fields) {
        if (isLegacyPlaceholder((item as any)[f])) {
          (item as any)[f] = '';
          changed = true;
        }
      }
    }
  };
  scrubFields(data.channels, ['avatarUrl']);
  scrubFields(data.videos, ['channelAvatar']);
  scrubFields(data.shorts, ['channelAvatar']);
  scrubFields(data.liveStreams, ['channelAvatar']);
  scrubFields(data.comments, ['authorAvatar']);
  scrubFields(data.communityPosts, ['channelAvatar']);
  scrubFields(data.stories, ['authorAvatar']);
  scrubFields(data.socialPosts, ['authorAvatar']);
  scrubFields(data.userProfiles, ['avatarUrl']);
  scrubFields(data.chatMessages, ['senderAvatar']);

  return changed;
}

function ensureChannel(opts: {
  channelId?: string;
  channelName?: string;
  channelHandle?: string;
  channelAvatar?: string;
  ownerId?: string;
}) {
  const existing = opts.channelId
    ? store.channels.find((c: any) => c.id === opts.channelId)
    : store.channels[0];
  if (existing) return existing;
  const name = (opts.channelName || 'Creator Channel').trim().slice(0, 60);
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '') || 'creator';
  const ch = {
    id: `ch-${crypto.randomBytes(4).toString('hex')}`,
    ownerId: opts.ownerId || 'u-local-creator',
    name,
    handle: opts.channelHandle || `@${slug}`,
    description: '',
    avatarUrl: isSafeHttpOrRelativeUrl(opts.channelAvatar),
    subscriberCount: 0,
    totalViews: 0,
    verified: false,
    monetisationStatus: 'ineligible' as const,
    createdAt: new Date().toISOString(),
  };
  store.channels.push(ch);
  return ch;
}

function computeRankedVideos(
  videos: Array<any>,
  opts?: { category?: string; query?: string; mode?: 'home' | 'trending' | 'related'; excludeId?: string }
) {
  const cfg = { ...DEFAULT_ALGORITHM_CONFIG, ...(store.algorithmConfig || {}) };
  const now = Date.now();
  const mode = opts?.mode || 'home';
  const q = (opts?.query || '').trim().toLowerCase();
  const tokens = q ? q.split(/\s+/).filter(Boolean) : [];

  const categoryWatch: Record<string, number> = {};
  const categoryCompletion: Record<string, { sum: number; count: number }> = {};
  const channelAffinity: Record<string, number> = {};
  const videoCompletion: Record<string, number> = {};

  for (const h of store.watchHistory || []) {
    const ratio = h.durationSeconds > 0 ? Math.min(1, h.progressSeconds / h.durationSeconds) : 0;
    videoCompletion[h.videoId] = Math.max(videoCompletion[h.videoId] || 0, ratio);
    const v = videos.find((x: any) => x.id === h.videoId);
    if (!v) continue;
    categoryWatch[v.category] = (categoryWatch[v.category] || 0) + ratio;
    if (!categoryCompletion[v.category]) categoryCompletion[v.category] = { sum: 0, count: 0 };
    categoryCompletion[v.category].sum += ratio;
    categoryCompletion[v.category].count += 1;
    channelAffinity[v.channelId] = (channelAffinity[v.channelId] || 0) + ratio;
  }

  for (const [key, val] of Object.entries(store.reactions || {})) {
    if (key.startsWith('video:') && val === 'like') {
      const id = key.slice(6);
      const v = videos.find((x: any) => x.id === id);
      if (v) {
        categoryWatch[v.category] = (categoryWatch[v.category] || 0) + 1.5;
        channelAffinity[v.channelId] = (channelAffinity[v.channelId] || 0) + 1.5;
      }
    }
  }

  const eligible = videos.filter((v: any) => {
    if (v.visibility !== 'public') return false;
    if (opts?.excludeId && v.id === opts.excludeId) return false;
    if (opts?.category && opts.category !== 'All' && v.category !== opts.category) return false;
    if (tokens.length > 0) {
      const haystack = `${v.title} ${v.description} ${v.channelName} ${v.category} ${(v.tags || []).join(' ')} ${(v.hashtags || []).join(' ')}`.toLowerCase();
      return tokens.some((t) => haystack.includes(t));
    }
    return true;
  });

  const scored = eligible.map((v: any) => {
    const views = Number(v.viewCount) || 0;
    const likes = Number(v.likeCount) || 0;
    const dislikes = Number(v.dislikeCount) || 0;
    const comments = (store.comments || []).filter((c: any) => c.targetType === 'video' && c.targetId === v.id).length;
    const ageHours = Math.max(0.1, (now - new Date(v.createdAt).getTime()) / 3600000);

    const likeRatio = (likes + 1) / (likes + dislikes + 5);
    const engagementRaw = Math.log10(views + 10) * (0.6 + likeRatio) + Math.min(2, comments * 0.15);
    const engagement = Number((engagementRaw * cfg.engagementWeight * 20).toFixed(2));

    const recency = Number((Math.pow(0.5, ageHours / Math.max(1, cfg.recencyHalfLifeHours)) * 25).toFixed(2));

    const catComp = categoryCompletion[v.category];
    const avgCatComp = catComp && catComp.count > 0 ? catComp.sum / catComp.count : 0;
    const vidComp = videoCompletion[v.id] || 0;
    const completion = Number(((avgCatComp * 0.7 + vidComp * 0.3) * cfg.completionWeight * 20).toFixed(2));

    const isSub = (store.subscriptions || []).includes(v.channelId);
    const subscription = isSub ? Number((cfg.subscriptionBoost * 15).toFixed(2)) : 0;
    const affinityScore = (categoryWatch[v.category] || 0) * 0.5 + (channelAffinity[v.channelId] || 0) * 0.8;
    const affinity = Number((Math.min(25, affinityScore * 5) * (cfg.categoryAffinityBoost - 1 + 0.5)).toFixed(2));

    const windowFactor = ageHours <= cfg.trendingWindowHours ? 1.35 : 0.75;
    const trending = Number(
      ((((views + likes * 4 + comments * 6 + 1) / Math.pow(ageHours + 2, 1.2)) * windowFactor) * 10).toFixed(2)
    );

    let searchBoost = 0;
    if (tokens.length > 0) {
      const titleL = (v.title || '').toLowerCase();
      const descL = (v.description || '').toLowerCase();
      const chL = (v.channelName || '').toLowerCase();
      const catL = (v.category || '').toLowerCase();
      const tagsL = `${(v.tags || []).join(' ')} ${(v.hashtags || []).join(' ')}`.toLowerCase();
      for (const t of tokens) {
        if (titleL.includes(t)) searchBoost += 40;
        if (tagsL.includes(t)) searchBoost += 28;
        if (chL.includes(t)) searchBoost += 24;
        if (catL.includes(t)) searchBoost += 18;
        if (descL.includes(t)) searchBoost += 8;
      }
    }

    const featuredBonus = v.isFeatured ? 30 : 0;
    const baseTotal =
      mode === 'trending'
        ? trending + engagement * 0.35 + recency * 0.25
        : searchBoost + engagement + recency + completion + subscription + affinity + featuredBonus;

    return {
      video: v,
      breakdown: {
        videoId: v.id,
        title: v.title,
        channelName: v.channelName,
        category: v.category,
        total: Number(baseTotal.toFixed(2)),
        engagement,
        recency,
        completion,
        subscription,
        affinity,
        trending,
        diversityPenalty: 0,
      },
    };
  });

  const remaining = [...scored];
  const ordered: typeof scored = [];
  const channelCounts: Record<string, number> = {};

  while (remaining.length > 0) {
    let bestIdx = 0;
    let bestScore = -Infinity;
    for (let i = 0; i < remaining.length; i++) {
      const item = remaining[i];
      const count = channelCounts[item.video.channelId] || 0;
      const pen = count * cfg.diversityPenalty * 18;
      const eff = item.breakdown.total - pen;
      if (eff > bestScore) {
        bestScore = eff;
        bestIdx = i;
      }
    }
    const [picked] = remaining.splice(bestIdx, 1);
    const count = channelCounts[picked.video.channelId] || 0;
    const pen = Number((count * cfg.diversityPenalty * 18).toFixed(2));
    picked.breakdown.diversityPenalty = pen;
    picked.breakdown.total = Number(Math.max(0, picked.breakdown.total - pen).toFixed(2));
    channelCounts[picked.video.channelId] = count + 1;
    ordered.push(picked);
  }

  return ordered;
}

let store = (() => {
  try {
    if (fs.existsSync(STORE_PATH)) {
      const loaded = JSON.parse(fs.readFileSync(STORE_PATH, 'utf-8'));
      const changed = purgeSeededFakeData(loaded);
      for (const k of ['stories', 'socialPosts', 'conversations', 'chatMessages', 'sounds', 'following']) {
        if (!Array.isArray(loaded[k])) loaded[k] = [];
      }
      if (changed) {
        fs.writeFileSync(STORE_PATH, JSON.stringify(loaded, null, 2));
      }
      return loaded;
    }
  } catch {
    // Fallback to clean store
  }
  const initial = createInitialStore();
  fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2));
  return initial;
})();

function saveStore() {
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2));
}

const allowedMimes = new Set([
  'video/mp4',
  'video/webm',
  'video/quicktime',
  'video/ogg',
  'video/x-matroska',
  'video/x-m4v',
  'video/x-msvideo',
  'video/3gpp',
  'video/mpeg',
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/webp',
  'image/gif',
  'audio/mpeg',
  'audio/mp3',
  'audio/wav',
  'audio/x-wav',
  'audio/ogg',
  'audio/mp4',
  'audio/x-m4a',
  'audio/aac',
  'audio/webm',
  'text/vtt',
]);

const allowedExts = new Set([
  '.mp4',
  '.webm',
  '.mov',
  '.mkv',
  '.m4v',
  '.avi',
  '.ogv',
  '.3gp',
  '.mpeg',
  '.mpg',
  '.jpg',
  '.jpeg',
  '.png',
  '.webp',
  '.gif',
  '.mp3',
  '.wav',
  '.ogg',
  '.m4a',
  '.aac',
  '.vtt',
]);

if (!fs.existsSync(UPLOAD_DIR)) {
  fs.mkdirSync(UPLOAD_DIR, { recursive: true });
}

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => {
    if (!fs.existsSync(UPLOAD_DIR)) fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    cb(null, UPLOAD_DIR);
  },
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname || '').toLowerCase().replace(/[^.a-z0-9]/g, '');
    cb(null, `${Date.now()}-${crypto.randomBytes(6).toString('hex')}${ext || '.mp4'}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 250 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => {
    const mime = (file.mimetype || '').toLowerCase();
    const ext = path.extname(file.originalname || '').toLowerCase();
    const mimeOk =
      allowedMimes.has(mime) ||
      mime.startsWith('video/') ||
      mime.startsWith('image/') ||
      mime.startsWith('audio/');
    const extOk = allowedExts.has(ext);
    if (!mimeOk && !extOk) {
      cb(
        new Error(
          'Unsupported file format. Upload video (MP4, WebM, MOV, MKV, AVI, OGG), image (JPG, PNG, WebP, GIF), audio (MP3, WAV, M4A, OGG, AAC), or VTT.'
        )
      );
      return;
    }
    cb(null, true);
  },
});

const app = express();
app.use(express.json({ limit: '5mb' }));

app.use(
  '/uploads',
  express.static(UPLOAD_DIR, {
    setHeaders: (res) => {
      res.setHeader('X-Content-Type-Options', 'nosniff');
    },
  })
);

const PRIMARY_ADMIN_EMAIL = 'praveen.space@gmail.com';
const ADMIN_EMAILS = new Set([PRIMARY_ADMIN_EMAIL]);

function getDelegatedAdminSet(): Set<string> {
  const list = Array.isArray(store.adminEmails) ? store.adminEmails : [];
  return new Set(list.map((e: string) => String(e || '').trim().toLowerCase()).filter(Boolean));
}

async function isAuthorizedAdmin(req: express.Request): Promise<{ ok: boolean; isOwner?: boolean; adminName?: string; email?: string }> {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const jwt = authHeader.slice(7).trim();
    if (jwt && jwt !== SUPABASE_PUBLISHABLE_KEY) {
      try {
        const { data: userRes, error } = await supabaseServer.auth.getUser(jwt);
        if (!error && userRes?.user) {
          const email = (userRes.user.email || '').toLowerCase();
          const confirmed = Boolean(userRes.user.email_confirmed_at);
          const displayName =
            (userRes.user.user_metadata?.display_name as string) ||
            userRes.user.email ||
            'Admin';

          if (email && ADMIN_EMAILS.has(email) && confirmed) {
            return { ok: true, isOwner: true, adminName: displayName, email };
          }
          // Check delegated admins assigned by primary owner
          if (email && confirmed && getDelegatedAdminSet().has(email)) {
            return { ok: true, isOwner: false, adminName: displayName, email };
          }
          const localProfile = (store.userProfiles || []).find(
            (u: { id: string; email: string; role: string }) =>
              u.id === userRes.user.id || (email && u.email.toLowerCase() === email)
          );
          if (localProfile?.role === 'admin') {
            return { ok: true, isOwner: false, adminName: localProfile.displayName || displayName, email };
          }
          const { data: profile } = await supabaseServer
            .from('profiles')
            .select('role, display_name')
            .eq('id', userRes.user.id)
            .single();
          if (profile?.role === 'admin') {
            return { ok: true, isOwner: false, adminName: profile.display_name || displayName, email };
          }
        }
      } catch {
        // Ignore if table not yet migrated
      }
    }
  }
  return { ok: false };
}

app.get('/api/supabase/health', async (_req, res) => {
  let authReachable = false;
  let emailAuthEnabled = false;
  let emailAutoConfirm = false;
  let storageBuckets: string[] = [];
  const tablesFound: string[] = [];
  const tablesMissing: string[] = [];

  try {
    const authResp = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_PUBLISHABLE_KEY },
    });
    if (authResp.ok) {
      authReachable = true;
      const settings = (await authResp.json()) as {
        external?: { email?: boolean };
        mailer_autoconfirm?: boolean;
      };
      emailAuthEnabled = Boolean(settings.external?.email);
      emailAutoConfirm = Boolean(settings.mailer_autoconfirm);
    }
  } catch {
    authReachable = false;
  }

  try {
    const keyToUse = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_PUBLISHABLE_KEY;
    const bResp = await fetch(`${SUPABASE_URL}/storage/v1/bucket`, {
      headers: { apikey: keyToUse, Authorization: `Bearer ${keyToUse}` },
    });
    if (bResp.ok) {
      const buckets = (await bResp.json()) as Array<{ name?: string; id?: string }>;
      storageBuckets = Array.isArray(buckets) ? buckets.map((b) => b.name || b.id || '') : [];
    }
  } catch {
    storageBuckets = [];
  }

  await Promise.all(
    EXPECTED_TABLES.map(async (table) => {
      try {
        const keyToUse = SUPABASE_SERVICE_ROLE_KEY || SUPABASE_PUBLISHABLE_KEY;
        const tResp = await fetch(`${SUPABASE_URL}/rest/v1/${table}?select=*&limit=1`, {
          headers: { apikey: keyToUse },
        });
        if (tResp.status === 404) tablesMissing.push(table);
        else tablesFound.push(table);
      } catch {
        tablesMissing.push(table);
      }
    })
  );

  res.json({
    connected: authReachable,
    authReachable,
    emailAuthEnabled,
    emailAutoConfirm,
    tablesFound: tablesFound.sort(),
    tablesMissing: tablesMissing.sort(),
    storageBuckets,
    needsMigration: tablesMissing.length > 0,
    checkedAt: new Date().toISOString(),
  });
});

app.get('/api/supabase/migration', (_req, res) => {
  if (!fs.existsSync(MIGRATION_PATH)) {
    res.status(404).send('-- Migration file not found');
    return;
  }
  res.setHeader('Content-Type', 'text/plain; charset=utf-8');
  res.send(fs.readFileSync(MIGRATION_PATH, 'utf-8'));
});

app.get('/api/state', (_req, res) => {
  const rankedHome = computeRankedVideos(store.videos, { mode: 'home' }).map((x) => x.video);
  res.json({
    channels: store.channels,
    videos: store.videos,
    rankedOrder: rankedHome.map((v: any) => v.id),
    shorts: store.shorts,
    comments: store.comments,
    playlists: store.playlists,
    subscriptions: store.subscriptions,
    watchLater: store.watchLater,
    watchHistory: store.watchHistory,
    reactions: store.reactions,
    commentLikes: store.commentLikes,
    postLikes: store.postLikes,
    pollVotes: store.pollVotes,
    notifications: store.notifications,
    communityPosts: store.communityPosts,
    liveStreams: (store.liveStreams || []).map((s: any) => sanitizePublicStream(s)),
    liveChatMessages: store.liveChatMessages,
    analyticsSeries: store.analyticsSeries,
    settings: store.settings,
    algorithmConfig: { ...DEFAULT_ALGORITHM_CONFIG, ...(store.algorithmConfig || {}) },
    announcements: (store.announcements || []).filter((a: any) => a.active),
    stories: (store.stories || []).filter((s: any) => new Date(s.expiresAt).getTime() > Date.now()),
    socialPosts: store.socialPosts || [],
    conversations: store.conversations || [],
    sounds: store.sounds || [],
    following: store.following || [],
    directory: (store.userProfiles || []).map((u: any) => ({
      id: u.id,
      username: u.username,
      displayName: u.displayName,
      avatarUrl: u.avatarUrl || '',
    })),
  });
});

// Real server-side ranked discovery & search algorithm endpoint
app.get('/api/feed', (req, res) => {
  const category = typeof req.query.category === 'string' ? req.query.category : 'All';
  const query = typeof req.query.q === 'string' ? req.query.q : '';
  const mode = req.query.mode === 'trending' ? 'trending' : req.query.mode === 'related' ? 'related' : 'home';
  const excludeId = typeof req.query.excludeId === 'string' ? req.query.excludeId : undefined;
  const ranked = computeRankedVideos(store.videos, { category, query, mode, excludeId });
  res.json({
    videos: ranked.map((r) => r.video),
    breakdowns: ranked.map((r) => r.breakdown),
    algorithmConfig: { ...DEFAULT_ALGORITHM_CONFIG, ...(store.algorithmConfig || {}) },
  });
});

// Paginated public catalog endpoint (excludes private & unlisted from discovery)
app.get('/api/videos', (req, res) => {
  const limit = Math.max(1, Math.min(60, Number(req.query.limit) || 20));
  const offset = Math.max(0, Number(req.query.offset) || 0);
  const category = typeof req.query.category === 'string' ? req.query.category : 'All';
  const publicOnly = (store.videos || []).filter((v: any) => {
    if (v.visibility !== 'public') return false;
    if (category && category !== 'All' && String(v.category || '').toLowerCase() !== category.toLowerCase()) {
      return false;
    }
    return true;
  });
  const sorted = [...publicOnly].sort(
    (a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime()
  );
  const page = sorted.slice(offset, offset + limit);
  res.json({
    videos: page,
    total: sorted.length,
    offset,
    limit,
    hasMore: offset + page.length < sorted.length,
    nextOffset: offset + page.length < sorted.length ? offset + page.length : null,
  });
});

// Authenticated cross-device account sync endpoint (JWT verified)
app.get('/api/me/sync', async (req, res) => {
  const auth = await requireAuthUser(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const uid = auth.user.id;
  const profile = (store.userProfiles || []).find((u: any) => u.id === uid) || null;
  const channel = (store.channels || []).find((c: any) => c.ownerId === uid) || null;
  res.json({
    userId: uid,
    profile,
    channel,
    syncedAt: new Date().toISOString(),
  });
});

// Real Ad serving & tracking (returns null when no active campaign qualifies — zero fake ads)
app.get('/api/ads/serve', (req, res) => {
  const cfg = { ...DEFAULT_ALGORITHM_CONFIG, ...(store.algorithmConfig || {}) };
  if (!cfg.adsEnabled) {
    res.json({ ad: null });
    return;
  }
  const placement = typeof req.query.placement === 'string' ? req.query.placement : 'home_feed';
  const category = typeof req.query.category === 'string' ? req.query.category : 'All';
  const eligible = (store.ads || []).filter((ad: any) => {
    if (ad.status !== 'active') return false;
    if (ad.placement !== placement) return false;
    if (ad.budget > 0 && ad.spend >= ad.budget) return false;
    if (ad.dailyCap > 0 && ad.impressions >= ad.dailyCap) return false;
    if (ad.targetCategory && ad.targetCategory !== 'All' && category !== 'All' && ad.targetCategory !== category) {
      return false;
    }
    return true;
  });
  if (eligible.length === 0) {
    res.json({ ad: null });
    return;
  }
  // Pacing rotation: pick campaign with lowest budget-utilization ratio
  eligible.sort((a: any, b: any) => {
    const ratioA = a.budget > 0 ? a.spend / a.budget : a.impressions / 10000;
    const ratioB = b.budget > 0 ? b.spend / b.budget : b.impressions / 10000;
    return ratioA - ratioB;
  });
  res.json({ ad: eligible[0] });
});

app.post('/api/ads/:id/impression', (req, res) => {
  const ad = (store.ads || []).find((a: any) => a.id === req.params.id);
  if (!ad) {
    res.status(404).json({ error: 'Campaign not found.' });
    return;
  }
  ad.impressions = (ad.impressions || 0) + 1;
  ad.spend = Number((((ad.impressions || 0) / 1000) * (ad.cpm || 0)).toFixed(4));
  if (ad.budget > 0 && ad.spend >= ad.budget) {
    ad.status = 'ended';
  }
  saveStore();
  res.json({ ok: true, impressions: ad.impressions, spend: ad.spend, status: ad.status });
});

app.post('/api/ads/:id/click', (req, res) => {
  const ad = (store.ads || []).find((a: any) => a.id === req.params.id);
  if (!ad) {
    res.status(404).json({ error: 'Campaign not found.' });
    return;
  }
  ad.clicks = (ad.clicks || 0) + 1;
  saveStore();
  res.json({ ok: true, clicks: ad.clicks, clickUrl: ad.clickUrl });
});

app.post('/api/upload/media', (req, res) => {
  upload.single('file')(req, res, (err: any) => {
    if (err) {
      const msg =
        err.code === 'LIMIT_FILE_SIZE'
          ? 'File is too large (max 250 MB).'
          : err.message || 'Upload failed.';
      res.status(400).json({ error: msg });
      return;
    }
    if (!req.file) {
      res.status(400).json({ error: 'No file received.' });
      return;
    }
    const resolved = path.resolve(req.file.path);
    if (!resolved.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Invalid upload destination.' });
      return;
    }
    res.json({
      url: `/uploads/${req.file.filename}`,
      originalName: req.file.originalname,
      mimeType: req.file.mimetype || 'application/octet-stream',
      size: req.file.size,
    });
  });
});

app.post('/api/videos', (req, res) => {
  const {
    title,
    description,
    category,
    tags,
    hashtags,
    videoUrl,
    hlsUrl,
    thumbnailUrl,
    durationSeconds,
    visibility,
    audience,
    allowDownloads,
    channelId,
    channelName,
    channelHandle,
    channelAvatar,
    ownerId,
    subtitles,
    scheduledAt,
  } = req.body || {};

  if (!title || typeof title !== 'string' || !videoUrl || typeof videoUrl !== 'string') {
    res.status(400).json({ error: 'Title and video file URL are required.' });
    return;
  }
  const safeUrl =
    videoUrl.startsWith('/') || videoUrl.startsWith('https://') || videoUrl.startsWith('http://')
      ? videoUrl
      : '';
  if (!safeUrl) {
    res.status(400).json({ error: 'Invalid video URL.' });
    return;
  }

  const targetChannel = ensureChannel({ channelId, channelName, channelHandle, channelAvatar, ownerId });

  const newVideo = {
    id: `vid-${crypto.randomBytes(5).toString('hex')}`,
    channelId: targetChannel.id,
    channelName: channelName || targetChannel.name,
    channelHandle: channelHandle || targetChannel.handle,
    channelAvatar: isSafeHttpOrRelativeUrl(channelAvatar) || targetChannel.avatarUrl || '',
    channelVerified: targetChannel.verified,
    ownerId: ownerId || targetChannel.ownerId || 'u-local-creator',
    title: title.trim().slice(0, 140),
    description: typeof description === 'string' ? description.slice(0, 5000) : '',
    category: typeof category === 'string' ? category : 'Technology',
    tags: Array.isArray(tags) ? tags.slice(0, 20) : [],
    hashtags: Array.isArray(hashtags) ? hashtags.slice(0, 15) : [],
    videoUrl: safeUrl,
    hlsUrl: typeof hlsUrl === 'string' ? hlsUrl : undefined,
    thumbnailUrl: isSafeHttpOrRelativeUrl(thumbnailUrl) || '',
    durationSeconds: Number(durationSeconds) || 0,
    qualities: ['720p'],
    subtitles: Array.isArray(subtitles) ? subtitles : [],
    visibility: ['public', 'unlisted', 'private', 'draft', 'scheduled'].includes(visibility)
      ? visibility
      : 'public',
    processingStatus: 'ready',
    audience: ['general', 'kids', 'mature'].includes(audience) ? audience : 'general',
    allowDownloads: Boolean(allowDownloads),
    viewCount: 0,
    likeCount: 0,
    dislikeCount: 0,
    commentCount: 0,
    isFeatured: false,
    scheduledAt: typeof scheduledAt === 'string' ? scheduledAt : undefined,
    createdAt: new Date().toISOString(),
  };

  store.videos.unshift(newVideo);
  const notif = {
    id: `ntf-${crypto.randomBytes(4).toString('hex')}`,
    type: 'upload',
    title: `${newVideo.channelName} published a new video`,
    body: newVideo.title,
    videoId: newVideo.id,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  saveStore();
  broadcast({ type: 'notification:new', payload: notif });
  res.status(201).json(newVideo);
});

app.patch('/api/videos/:id', (req, res) => {
  const idx = store.videos.findIndex((v: { id: string }) => v.id === req.params.id);
  if (idx === -1) {
    res.status(404).json({ error: 'Video not found.' });
    return;
  }
  const allowed = ['title', 'description', 'category', 'visibility', 'allowDownloads', 'thumbnailUrl', 'isFeatured'];
  for (const key of allowed) {
    if (key in (req.body || {})) store.videos[idx][key] = req.body[key];
  }
  saveStore();
  res.json(store.videos[idx]);
});

app.delete('/api/videos/:id', (req, res) => {
  store.videos = store.videos.filter((v: { id: string }) => v.id !== req.params.id);
  saveStore();
  res.json({ ok: true });
});

app.post('/api/videos/:id/view', (req, res) => {
  const v = store.videos.find((x: { id: string }) => x.id === req.params.id);
  if (v) {
    v.viewCount = (v.viewCount || 0) + 1;
    saveStore();
  }
  res.json({ ok: true, viewCount: v?.viewCount ?? 0 });
});

app.post('/api/reactions', (req, res) => {
  const { targetType, targetId, reaction } = req.body || {};
  if (!targetId || !['like', 'dislike'].includes(reaction)) {
    res.status(400).json({ error: 'Invalid reaction.' });
    return;
  }
  const key = `${targetType || 'video'}:${targetId}`;
  const prev = store.reactions[key];
  const list = targetType === 'short' ? store.shorts : store.videos;
  const item = list.find((x: { id: string }) => x.id === targetId);
  if (item) {
    if (prev === 'like') item.likeCount = Math.max(0, item.likeCount - 1);
    if (prev === 'dislike') item.dislikeCount = Math.max(0, item.dislikeCount - 1);
    if (prev === reaction) {
      delete store.reactions[key];
    } else {
      store.reactions[key] = reaction;
      if (reaction === 'like') item.likeCount += 1;
      if (reaction === 'dislike') item.dislikeCount += 1;
    }
  }
  saveStore();
  res.json({ reaction: store.reactions[key] || null, likeCount: item?.likeCount, dislikeCount: item?.dislikeCount });
});

app.post('/api/subscriptions/toggle', (req, res) => {
  const { channelId } = req.body || {};
  if (!channelId) {
    res.status(400).json({ error: 'channelId required.' });
    return;
  }
  const ch = store.channels.find((c: { id: string }) => c.id === channelId);
  const exists = store.subscriptions.includes(channelId);
  if (exists) {
    store.subscriptions = store.subscriptions.filter((id: string) => id !== channelId);
    if (ch) ch.subscriberCount = Math.max(0, ch.subscriberCount - 1);
  } else {
    store.subscriptions.push(channelId);
    if (ch) ch.subscriberCount += 1;
  }
  saveStore();
  res.json({ subscribed: !exists, subscriberCount: ch?.subscriberCount ?? 0, subscriptions: store.subscriptions });
});

app.post('/api/watch-later/toggle', (req, res) => {
  const { videoId } = req.body || {};
  if (!videoId) {
    res.status(400).json({ error: 'videoId required.' });
    return;
  }
  const exists = store.watchLater.includes(videoId);
  store.watchLater = exists
    ? store.watchLater.filter((id: string) => id !== videoId)
    : [videoId, ...store.watchLater];
  saveStore();
  res.json({ saved: !exists, watchLater: store.watchLater });
});

app.patch('/api/channels/:id', (req, res) => {
  const ch = store.channels.find((c: { id: string }) => c.id === req.params.id);
  if (!ch) {
    res.status(404).json({ error: 'Channel not found.' });
    return;
  }
  const { name, handle, description, websiteUrl, avatarUrl, bannerUrl, featuredVideoId } = req.body || {};
  const safeMedia = (u: unknown) =>
    typeof u === 'string' && (u.startsWith('/') || u.startsWith('https://') || u.startsWith('http://'))
      ? u.trim()
      : undefined;

  if (typeof name === 'string' && name.trim()) {
    ch.name = name.trim().slice(0, 80);
    store.videos.forEach((v: { channelId: string; channelName: string }) => {
      if (v.channelId === ch.id) v.channelName = ch.name;
    });
    store.shorts.forEach((s: { channelId: string; channelName: string }) => {
      if (s.channelId === ch.id) s.channelName = ch.name;
    });
  }
  if (typeof handle === 'string' && handle.trim()) {
    const formatted = handle.trim().startsWith('@') ? handle.trim() : `@${handle.trim()}`;
    ch.handle = formatted.slice(0, 40);
    store.videos.forEach((v: { channelId: string; channelHandle: string }) => {
      if (v.channelId === ch.id) v.channelHandle = ch.handle;
    });
  }
  if (typeof description === 'string') ch.description = description.slice(0, 1500);
  if (typeof websiteUrl === 'string') ch.websiteUrl = websiteUrl.trim().slice(0, 200);
  const safeAv = typeof avatarUrl === 'string'
    ? (avatarUrl.trim() === '' ? '' : safeMedia(avatarUrl))
    : undefined;
  if (safeAv !== undefined) {
    ch.avatarUrl = safeAv;
    store.videos.forEach((v: { channelId: string; channelAvatar: string }) => {
      if (v.channelId === ch.id) v.channelAvatar = safeAv;
    });
    store.shorts.forEach((s: { channelId: string; channelAvatar: string }) => {
      if (s.channelId === ch.id) s.channelAvatar = safeAv;
    });
    store.liveStreams.forEach((l: { channelId: string; channelAvatar: string }) => {
      if (l.channelId === ch.id) l.channelAvatar = safeAv;
    });
    store.communityPosts.forEach((p: { channelId: string; channelAvatar: string }) => {
      if (p.channelId === ch.id) p.channelAvatar = safeAv;
    });
    const ownerProfile = store.userProfiles.find((u: { id: string }) => u.id === ch.ownerId);
    if (ownerProfile) ownerProfile.avatarUrl = safeAv;
  }
  const safeBn = typeof bannerUrl === 'string'
    ? (bannerUrl.trim() === '' ? '' : safeMedia(bannerUrl))
    : undefined;
  if (safeBn !== undefined) {
    ch.bannerUrl = safeBn;
    const ownerProfile = store.userProfiles.find((u: { id: string }) => u.id === ch.ownerId);
    if (ownerProfile) ownerProfile.bannerUrl = safeBn;
  }
  if (typeof featuredVideoId === 'string') ch.featuredVideoId = featuredVideoId;

  saveStore();
  res.json(ch);
});

app.post('/api/profile/sync', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication token required.' });
    return;
  }
  const jwt = authHeader.slice(7).trim();
  try {
    const { data, error } = await supabaseServer.auth.getUser(jwt);
    if (error || !data?.user) {
      res.status(401).json({ error: 'Invalid session token.' });
      return;
    }
    const email = (data.user.email || '').toLowerCase();
    const isPrimary = ADMIN_EMAILS.has(email) && Boolean(data.user.email_confirmed_at);
    const isDelegated = getDelegatedAdminSet().has(email) && Boolean(data.user.email_confirmed_at);
    const isAdminEmail = isPrimary || isDelegated;
    const displayName =
      (data.user.user_metadata?.display_name as string) ||
      email.split('@')[0] ||
      'Member';
    const rawMetaUsername = String(data.user.user_metadata?.username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
    const username = rawMetaUsername || email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '') || 'member';
    const metaAvatar = isSafeHttpOrRelativeUrl(data.user.user_metadata?.avatar_url);
    const metaBanner = isSafeHttpOrRelativeUrl(data.user.user_metadata?.banner_url);
    const cleanMetaAvatar = metaAvatar.includes('avatar_director_1798450996288') ? '' : metaAvatar;
    const existing = store.userProfiles.find((u: { id: string; email: string }) => u.id === data.user.id || u.email.toLowerCase() === email);
    if (existing) {
      if (!existing.displayName) existing.displayName = displayName;
      if (rawMetaUsername && !existing.username) existing.username = username;
      if (existing.avatarUrl === undefined) existing.avatarUrl = cleanMetaAvatar;
      else if (!existing.avatarUrl && cleanMetaAvatar) existing.avatarUrl = cleanMetaAvatar;
      if (existing.bannerUrl === undefined) existing.bannerUrl = metaBanner;
      else if (!existing.bannerUrl && metaBanner) existing.bannerUrl = metaBanner;
      if (isAdminEmail) existing.role = 'admin';
      saveStore();
      res.json(existing);
      return;
    }
    const created = {
      id: data.user.id,
      email,
      username,
      displayName,
      avatarUrl: cleanMetaAvatar,
      bannerUrl: metaBanner,
      bio: '',
      websiteUrl: '',
      role: isAdminEmail ? 'admin' : 'creator',
      accountStatus: 'active',
    };
    store.userProfiles.unshift(created);
    saveStore();
    res.status(201).json(created);
  } catch {
    res.status(500).json({ error: 'Could not sync profile.' });
  }
});

app.post('/api/profile/update', async (req, res) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Please sign in to update your profile.' });
    return;
  }
  const jwt = authHeader.slice(7).trim();
  try {
    const { data, error } = await supabaseServer.auth.getUser(jwt);
    if (error || !data?.user) {
      res.status(401).json({ error: 'Your session expired. Please sign in again.' });
      return;
    }
    const userId = data.user.id;
    const email = (data.user.email || '').toLowerCase();
    const isAdminEmail = ADMIN_EMAILS.has(email) && Boolean(data.user.email_confirmed_at);
    const { displayName, bio, websiteUrl, avatarUrl, bannerUrl } = req.body || {};

    let profile = store.userProfiles.find(
      (u: { id: string; email: string }) => u.id === userId || u.email.toLowerCase() === email
    );
    if (!profile) {
      const rawMetaUsername = String(data.user.user_metadata?.username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '');
      profile = {
        id: userId,
        email,
        username: rawMetaUsername || email.split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, '') || 'member',
        displayName: (data.user.user_metadata?.display_name as string) || email.split('@')[0] || 'Member',
        avatarUrl: '',
        bannerUrl: '',
        bio: '',
        websiteUrl: '',
        role: isAdminEmail ? 'admin' : 'creator',
        accountStatus: 'active',
      };
      store.userProfiles.unshift(profile);
    }

    if (typeof displayName === 'string' && displayName.trim()) {
      profile.displayName = displayName.trim().slice(0, 60);
    }
    if (typeof bio === 'string') {
      profile.bio = bio.trim().slice(0, 500);
    }
    if (typeof websiteUrl === 'string') {
      const trimmedSite = websiteUrl.trim();
      profile.websiteUrl = trimmedSite ? isSafeHttpOrRelativeUrl(trimmedSite).slice(0, 200) : '';
    }
    if (typeof avatarUrl === 'string') {
      profile.avatarUrl = avatarUrl.trim() === '' ? '' : isSafeHttpOrRelativeUrl(avatarUrl);
    }
    if (typeof bannerUrl === 'string') {
      profile.bannerUrl = bannerUrl.trim() === '' ? '' : isSafeHttpOrRelativeUrl(bannerUrl);
    }

    // Keep owned channel and all authored content synced with updated profile media/name
    let channel = store.channels.find((c: any) => c.ownerId === userId);
    if (!channel && (profile.avatarUrl || profile.bannerUrl || profile.displayName)) {
      channel = {
        id: `ch-${crypto.randomBytes(4).toString('hex')}`,
        ownerId: userId,
        name: profile.displayName,
        handle: `@${profile.username}`,
        description: profile.bio || '',
        websiteUrl: profile.websiteUrl || '',
        avatarUrl: profile.avatarUrl || '',
        bannerUrl: profile.bannerUrl || '',
        subscriberCount: 0,
        totalViews: 0,
        verified: false,
        monetisationStatus: 'ineligible',
        createdAt: new Date().toISOString(),
      };
      store.channels.unshift(channel);
    } else if (channel) {
      if (typeof displayName === 'string' && displayName.trim()) channel.name = profile.displayName;
      if (typeof bio === 'string') channel.description = profile.bio || '';
      if (typeof websiteUrl === 'string') channel.websiteUrl = profile.websiteUrl || '';
      if (typeof avatarUrl === 'string') channel.avatarUrl = profile.avatarUrl || '';
      if (typeof bannerUrl === 'string') channel.bannerUrl = profile.bannerUrl || '';
    }

    const chId = channel?.id;
    store.videos.forEach((v: any) => {
      if ((chId && v.channelId === chId) || v.ownerId === userId) {
        if (typeof displayName === 'string' && displayName.trim()) v.channelName = profile!.displayName;
        if (typeof avatarUrl === 'string') v.channelAvatar = profile!.avatarUrl || '';
      }
    });
    store.shorts.forEach((s: any) => {
      if ((chId && s.channelId === chId) || s.ownerId === userId) {
        if (typeof displayName === 'string' && displayName.trim()) s.channelName = profile!.displayName;
        if (typeof avatarUrl === 'string') s.channelAvatar = profile!.avatarUrl || '';
      }
    });
    store.liveStreams.forEach((l: any) => {
      if ((chId && l.channelId === chId) || l.ownerId === userId) {
        if (typeof displayName === 'string' && displayName.trim()) l.channelName = profile!.displayName;
        if (typeof avatarUrl === 'string') l.channelAvatar = profile!.avatarUrl || '';
      }
    });
    store.comments.forEach((c: any) => {
      if (c.authorId === userId) {
        if (typeof displayName === 'string' && displayName.trim()) c.authorName = profile!.displayName;
        if (typeof avatarUrl === 'string') c.authorAvatar = profile!.avatarUrl || '';
      }
    });
    store.stories.forEach((st: any) => {
      if (st.ownerId === userId) {
        if (typeof displayName === 'string' && displayName.trim()) st.authorName = profile!.displayName;
        if (typeof avatarUrl === 'string') st.authorAvatar = profile!.avatarUrl || '';
      }
    });
    store.socialPosts.forEach((p: any) => {
      if (p.ownerId === userId) {
        if (typeof displayName === 'string' && displayName.trim()) p.authorName = profile!.displayName;
        if (typeof avatarUrl === 'string') p.authorAvatar = profile!.avatarUrl || '';
      }
    });
    store.communityPosts.forEach((p: any) => {
      if (chId && p.channelId === chId) {
        if (typeof displayName === 'string' && displayName.trim()) p.channelName = profile!.displayName;
        if (typeof avatarUrl === 'string') p.channelAvatar = profile!.avatarUrl || '';
      }
    });

    saveStore();
    res.json({ profile, channel });
  } catch {
    res.status(500).json({ error: 'Could not save profile changes.' });
  }
});

// Username availability check & safe public lookup for ?chat=@username URLs
app.get('/api/users/check', (req, res) => {
  const raw = String(req.query.username || '').trim().toLowerCase().replace(/^@/, '');
  const clean = raw.replace(/[^a-z0-9_.]/g, '');
  if (!clean || clean.length < 3 || clean.length > 24 || clean !== raw) {
    res.json({ available: false, reason: 'Use 3–24 lowercase letters, numbers, dots, or underscores.' });
    return;
  }
  const takenProfile = (store.userProfiles || []).some((u: any) => String(u.username || '').toLowerCase() === clean);
  const takenChannel = (store.channels || []).some(
    (c: any) => String(c.handle || '').replace(/^@/, '').toLowerCase() === clean
  );
  res.json({ available: !takenProfile && !takenChannel, username: clean });
});

app.get('/api/users/by-username/:username', (req, res) => {
  const clean = String(req.params.username || '').trim().toLowerCase().replace(/^@/, '');
  const u = (store.userProfiles || []).find((x: any) => String(x.username || '').toLowerCase() === clean);
  if (u) {
    res.json({ id: u.id, username: u.username, displayName: u.displayName, handle: `@${u.username}`, avatarUrl: u.avatarUrl || '' });
    return;
  }
  const ch = (store.channels || []).find((c: any) => String(c.handle || '').replace(/^@/, '').toLowerCase() === clean);
  if (ch) {
    res.json({ id: ch.ownerId || ch.id, username: clean, displayName: ch.name, handle: ch.handle, avatarUrl: ch.avatarUrl || '' });
    return;
  }
  res.status(404).json({ error: 'User not found.' });
});

app.post('/api/follow', (req, res) => {
  const targetId = String(req.body?.targetId || '').trim();
  if (!targetId) {
    res.status(400).json({ error: 'targetId required.' });
    return;
  }
  if (!Array.isArray(store.following)) store.following = [];
  if (store.following.includes(targetId)) {
    store.following = store.following.filter((x: string) => x !== targetId);
  } else {
    store.following.push(targetId);
  }
  saveStore();
  res.json({ following: store.following, isFollowing: store.following.includes(targetId) });
});

// Multi-signal real-data Follow & Direct-Chat Recommendation Algorithm
function computeFollowSuggestions(opts: {
  viewerId?: string;
  viewerHandle?: string;
  includeFollowing?: boolean;
  limit?: number;
}) {
  const viewerId = String(opts.viewerId || '').trim();
  const viewerHandle = String(opts.viewerHandle || '').trim().toLowerCase().replace(/^@/, '');
  const includeFollowing = Boolean(opts.includeFollowing);
  const limit = Math.max(1, Math.min(30, Number(opts.limit) || 12));
  const followingSet = new Set<string>(Array.isArray(store.following) ? store.following : []);

  // Build viewer interest profile from real watchHistory & liked videos
  const interestCounts = new Map<string, number>();
  const addInterest = (raw: string, weight: number) => {
    const key = String(raw || '').trim().toLowerCase();
    if (!key) return;
    interestCounts.set(key, (interestCounts.get(key) || 0) + weight);
  };
  for (const h of store.watchHistory || []) {
    const v = (store.videos || []).find((x: any) => x.id === h.videoId);
    if (!v) continue;
    addInterest(v.category, 2);
    for (const t of v.tags || []) addInterest(t, 1);
  }
  for (const [k, reaction] of Object.entries(store.reactions || {})) {
    if (reaction === 'like' && k.startsWith('video:')) {
      const vid = k.slice(6);
      const v = (store.videos || []).find((x: any) => x.id === vid);
      if (!v) continue;
      addInterest(v.category, 3);
      for (const t of v.tags || []) addInterest(t, 1.5);
    }
  }
  for (const cid of store.subscriptions || []) {
    const vids = (store.videos || []).filter((v: any) => v.channelId === cid);
    for (const v of vids.slice(0, 5)) addInterest(v.category, 2);
  }

  // Track which users viewer has already chatted with
  const chattedIds = new Set<string>();
  const coParticipants = new Set<string>();
  for (const c of store.conversations || []) {
    const pIds = (c.participants || []).map((p: any) => String(p.id || ''));
    if (viewerId && pIds.includes(viewerId)) {
      for (const pid of pIds) {
        if (pid && pid !== viewerId) {
          chattedIds.add(pid);
          if (c.type === 'group') coParticipants.add(pid);
        }
      }
    }
  }

  // Track users who engaged on the same videos/posts as viewer
  const sharedContextUsers = new Set<string>();
  const viewerCommentedTargets = new Set<string>(
    (store.comments || []).filter((c: any) => c.authorId === viewerId).map((c: any) => String(c.targetId))
  );
  for (const c of store.comments || []) {
    if (c.authorId && c.authorId !== viewerId && viewerCommentedTargets.has(String(c.targetId))) {
      sharedContextUsers.add(String(c.authorId));
    }
  }

  // Merge real candidates from userProfiles, channels, videos, and socialPosts
  const candidates = new Map<
    string,
    {
      id: string;
      channelId?: string;
      username: string;
      displayName: string;
      handle: string;
      avatarUrl: string;
      verified: boolean;
      subscriberCount: number;
      totalViews: number;
      categories: Set<string>;
      videoCount: number;
      postCount: number;
      likeSum: number;
      isLive: boolean;
      latestActivityTs: number;
    }
  >();

  const ensureCandidate = (raw: {
    id: string;
    channelId?: string;
    username?: string;
    displayName: string;
    handle: string;
    avatarUrl?: string;
    verified?: boolean;
    subscriberCount?: number;
    totalViews?: number;
    createdAt?: string;
  }) => {
    const id = String(raw.id || '').trim();
    if (!id) return null;
    const cleanHandle = String(raw.handle || raw.username || id).trim().toLowerCase().replace(/^@/, '');
    if (viewerId && id === viewerId) return null;
    if (viewerHandle && cleanHandle === viewerHandle) return null;
    if (id === 'u-local-creator' && !viewerId) return null;

    let entry = candidates.get(id);
    if (!entry) {
      entry = {
        id,
        channelId: raw.channelId,
        username: cleanHandle || id,
        displayName: String(raw.displayName || cleanHandle || 'Creator').trim(),
        handle: `@${cleanHandle || id}`,
        avatarUrl: isSafeHttpOrRelativeUrl(raw.avatarUrl) || '',
        verified: Boolean(raw.verified),
        subscriberCount: Number(raw.subscriberCount) || 0,
        totalViews: Number(raw.totalViews) || 0,
        categories: new Set<string>(),
        videoCount: 0,
        postCount: 0,
        likeSum: 0,
        isLive: false,
        latestActivityTs: raw.createdAt ? new Date(raw.createdAt).getTime() || 0 : 0,
      };
      candidates.set(id, entry);
    } else {
      if (!entry.channelId && raw.channelId) entry.channelId = raw.channelId;
      if (!entry.avatarUrl && raw.avatarUrl) entry.avatarUrl = isSafeHttpOrRelativeUrl(raw.avatarUrl) || '';
      if (raw.verified) entry.verified = true;
      entry.subscriberCount = Math.max(entry.subscriberCount, Number(raw.subscriberCount) || 0);
      entry.totalViews = Math.max(entry.totalViews, Number(raw.totalViews) || 0);
      const ts = raw.createdAt ? new Date(raw.createdAt).getTime() || 0 : 0;
      if (ts > entry.latestActivityTs) entry.latestActivityTs = ts;
    }
    return entry;
  };

  for (const u of store.userProfiles || []) {
    ensureCandidate({
      id: u.id,
      username: u.username,
      displayName: u.displayName || u.username,
      handle: `@${u.username}`,
      avatarUrl: u.avatarUrl,
      createdAt: u.createdAt,
    });
  }

  for (const ch of store.channels || []) {
    ensureCandidate({
      id: ch.ownerId || ch.id,
      channelId: ch.id,
      username: String(ch.handle || ch.name).replace(/^@/, '').toLowerCase(),
      displayName: ch.name,
      handle: ch.handle,
      avatarUrl: ch.avatarUrl,
      verified: ch.verified,
      subscriberCount: ch.subscriberCount,
      totalViews: ch.totalViews,
      createdAt: ch.createdAt,
    });
  }

  const now = Date.now();
  const weekMs = 7 * 86400_000;

  for (const v of store.videos || []) {
    if (v.visibility !== 'public') continue;
    const entry = ensureCandidate({
      id: v.ownerId || v.channelId,
      channelId: v.channelId,
      displayName: v.channelName,
      handle: v.channelHandle,
      avatarUrl: v.channelAvatar,
      verified: v.channelVerified,
      createdAt: v.createdAt,
    });
    if (!entry) continue;
    entry.videoCount += 1;
    entry.totalViews += Number(v.viewCount) || 0;
    entry.likeSum += Number(v.likeCount) || 0;
    if (v.category) entry.categories.add(String(v.category).toLowerCase());
    for (const t of v.tags || []) entry.categories.add(String(t).toLowerCase());
    const ts = new Date(v.createdAt).getTime() || 0;
    if (ts > entry.latestActivityTs) entry.latestActivityTs = ts;
  }

  for (const s of store.shorts || []) {
    const entry = ensureCandidate({
      id: s.ownerId || s.channelId,
      channelId: s.channelId,
      displayName: s.channelName,
      handle: s.channelHandle,
      avatarUrl: s.channelAvatar,
      verified: s.channelVerified,
      createdAt: s.createdAt,
    });
    if (!entry) continue;
    entry.videoCount += 1;
    entry.totalViews += Number(s.viewCount) || 0;
    entry.likeSum += Number(s.likeCount) || 0;
    const ts = new Date(s.createdAt).getTime() || 0;
    if (ts > entry.latestActivityTs) entry.latestActivityTs = ts;
  }

  for (const p of store.socialPosts || []) {
    const entry = ensureCandidate({
      id: p.ownerId,
      displayName: p.authorName,
      handle: p.authorHandle,
      avatarUrl: p.authorAvatar,
      verified: p.authorVerified,
      createdAt: p.createdAt,
    });
    if (!entry) continue;
    entry.postCount += 1;
    entry.likeSum += Number(p.likeCount) || 0;
    for (const t of p.hashtags || []) entry.categories.add(String(t).replace(/^#/, '').toLowerCase());
    const ts = new Date(p.createdAt).getTime() || 0;
    if (ts > entry.latestActivityTs) entry.latestActivityTs = ts;
  }

  for (const st of store.liveStreams || []) {
    if (st.streamStatus !== 'live' || st.visibility === 'private') continue;
    const entry = ensureCandidate({
      id: st.ownerId || st.channelId,
      channelId: st.channelId,
      displayName: st.channelName,
      handle: st.hostHandle || st.channelName,
      avatarUrl: st.channelAvatar,
      createdAt: st.startedAt || st.createdAt,
    });
    if (entry) entry.isLive = true;
  }

  const scored = Array.from(candidates.values()).map((c) => {
    const isFollowing = followingSet.has(c.id) || (c.channelId ? (store.subscriptions || []).includes(c.channelId) : false);
    const hasChat = chattedIds.has(c.id);

    let interestScore = 0;
    for (const cat of c.categories) {
      interestScore += (interestCounts.get(cat) || 0) * 10;
    }
    interestScore = Math.min(48, interestScore);

    const mutualScore = (coParticipants.has(c.id) ? 26 : 0) + (sharedContextUsers.has(c.id) ? 22 : 0);
    const isRecent = c.latestActivityTs > 0 && now - c.latestActivityTs <= weekMs;
    const activityScore = (c.isLive ? 35 : 0) + (isRecent ? 20 : 0);
    const momentumScore =
      Math.round(Math.log1p(c.totalViews + c.likeSum * 5 + c.subscriberCount * 3) * 4) +
      Math.min(18, c.videoCount * 4 + c.postCount * 3) +
      (c.verified ? 10 : 0);
    const discoveryScore = hasChat ? 0 : 10;

    // Prioritize unfollowed accounts cleanly for Follow discovery
    const totalScore = interestScore + mutualScore + activityScore + momentumScore + discoveryScore + (isFollowing ? -15 : 0);

    let reason = 'New on KINOFORM';
    if (c.isLive) reason = 'Live now';
    else if (interestScore >= 16) reason = 'Matches your interests';
    else if (mutualScore >= 20) reason = 'Active in your network';
    else if (isRecent) reason = 'Active this week';
    else if (c.verified) reason = 'Verified creator';
    else if (c.videoCount + c.postCount > 0 || c.subscriberCount > 0) reason = 'Popular creator';
    else if (isFollowing) reason = 'Following';

    return {
      id: c.id,
      channelId: c.channelId,
      username: c.username,
      displayName: c.displayName,
      handle: c.handle,
      avatarUrl: c.avatarUrl,
      verified: c.verified,
      isLive: c.isLive,
      isFollowing,
      hasChat,
      videoCount: c.videoCount,
      postCount: c.postCount,
      subscriberCount: c.subscriberCount,
      score: Math.round(totalScore),
      reason,
    };
  });

  const filtered = includeFollowing ? scored : scored.filter((s) => !s.isFollowing);
  filtered.sort((a, b) => b.score - a.score || b.subscriberCount - a.subscriberCount);

  return {
    suggestions: filtered.slice(0, limit),
    totalCandidates: candidates.size,
  };
}

app.get('/api/suggestions', (req, res) => {
  const viewerId = typeof req.query.viewerId === 'string' ? req.query.viewerId : '';
  const viewerHandle = typeof req.query.viewerHandle === 'string' ? req.query.viewerHandle : '';
  const includeFollowing = req.query.includeFollowing === '1' || req.query.includeFollowing === 'true';
  const limit = Number(req.query.limit) || 12;
  const result = computeFollowSuggestions({ viewerId, viewerHandle, includeFollowing, limit });
  res.json(result);
});

app.post('/api/history', (req, res) => {
  const { videoId, progressSeconds, durationSeconds } = req.body || {};
  if (!videoId || store.settings?.pauseWatchHistory) {
    res.json({ ok: true, watchHistory: store.watchHistory });
    return;
  }
  store.watchHistory = [
    {
      videoId,
      progressSeconds: Math.max(0, Number(progressSeconds) || 0),
      durationSeconds: Math.max(0, Number(durationSeconds) || 0),
      watchedAt: new Date().toISOString(),
    },
    ...store.watchHistory.filter((h: { videoId: string }) => h.videoId !== videoId),
  ].slice(0, 100);
  saveStore();
  res.json({ ok: true, watchHistory: store.watchHistory });
});

app.delete('/api/history', (_req, res) => {
  store.watchHistory = [];
  saveStore();
  res.json({ ok: true });
});

app.post('/api/comments', (req, res) => {
  const { targetType, targetId, parentId, body, authorId, authorName, authorHandle, authorAvatar } = req.body || {};
  if (!targetId || typeof body !== 'string' || !body.trim()) {
    res.status(400).json({ error: 'Comment text is required.' });
    return;
  }
  const newComment = {
    id: `cmt-${crypto.randomBytes(4).toString('hex')}`,
    targetType: targetType || 'video',
    targetId,
    parentId: parentId || null,
    authorId: authorId || 'u-viewer',
    authorName: authorName || 'Kinoform Member',
    authorHandle: authorHandle || '@member',
    authorAvatar: isSafeHttpOrRelativeUrl(authorAvatar),
    body: body.trim().slice(0, 2000),
    likeCount: 0,
    isPinned: false,
    isHearted: false,
    isRemoved: false,
    createdAt: new Date().toISOString(),
  };
  store.comments.unshift(newComment);
  const v = store.videos.find((x: { id: string }) => x.id === targetId);
  if (v) v.commentCount = (v.commentCount || 0) + 1;
  saveStore();
  res.status(201).json(newComment);
});

app.patch('/api/comments/:id', (req, res) => {
  const c = store.comments.find((x: { id: string }) => x.id === req.params.id);
  if (!c) {
    res.status(404).json({ error: 'Comment not found.' });
    return;
  }
  if (typeof req.body?.body === 'string') c.body = req.body.body.trim().slice(0, 2000);
  if (typeof req.body?.isPinned === 'boolean') c.isPinned = req.body.isPinned;
  if (typeof req.body?.isHearted === 'boolean') c.isHearted = req.body.isHearted;
  if (req.body?.toggleLike) {
    const liked = store.commentLikes.includes(c.id);
    if (liked) {
      store.commentLikes = store.commentLikes.filter((id: string) => id !== c.id);
      c.likeCount = Math.max(0, c.likeCount - 1);
    } else {
      store.commentLikes.push(c.id);
      c.likeCount += 1;
    }
  }
  saveStore();
  res.json({ comment: c, commentLikes: store.commentLikes });
});

app.delete('/api/comments/:id', (req, res) => {
  store.comments = store.comments.filter((x: { id: string }) => x.id !== req.params.id);
  saveStore();
  res.json({ ok: true });
});

app.post('/api/shorts', (req, res) => {
  const { title, description, videoUrl, thumbnailUrl, audioLabel, hashtags, channelName, channelHandle, channelAvatar } = req.body || {};
  if (!title || !videoUrl) {
    res.status(400).json({ error: 'Title and video URL required.' });
    return;
  }
  const targetChannel = ensureChannel({ channelName, channelHandle, channelAvatar });
  const s = {
    id: `short-${crypto.randomBytes(4).toString('hex')}`,
    channelId: targetChannel.id,
    channelName: channelName || targetChannel.name,
    channelHandle: channelHandle || targetChannel.handle,
    channelAvatar: isSafeHttpOrRelativeUrl(channelAvatar) || targetChannel.avatarUrl || '',
    channelVerified: targetChannel.verified,
    ownerId: targetChannel.ownerId || 'u-local-creator',
    title: String(title).trim().slice(0, 120),
    description: typeof description === 'string' ? description.slice(0, 1000) : '',
    hashtags: Array.isArray(hashtags) ? hashtags : [],
    audioLabel: typeof audioLabel === 'string' && audioLabel.trim() ? audioLabel.trim().slice(0, 100) : 'Original audio',
    sound: req.body?.sound && typeof req.body.sound === 'object' ? req.body.sound : null,
    videoUrl: String(videoUrl),
    thumbnailUrl: isSafeHttpOrRelativeUrl(thumbnailUrl) || '',
    durationSeconds: Number(req.body?.durationSeconds) || 8,
    viewCount: 0,
    likeCount: 0,
    dislikeCount: 0,
    commentCount: 0,
    createdAt: new Date().toISOString(),
  };
  store.shorts.unshift(s);
  saveStore();
  broadcast({ type: 'short:new', payload: s });
  res.status(201).json(s);
});

app.post('/api/playlists', (req, res) => {
  const { title, description, visibility, videoId } = req.body || {};
  if (!title || typeof title !== 'string') {
    res.status(400).json({ error: 'Playlist title is required.' });
    return;
  }
  const pl = {
    id: `pl-${crypto.randomBytes(4).toString('hex')}`,
    ownerId: 'u-local-creator',
    title: title.trim().slice(0, 120),
    description: typeof description === 'string' ? description.slice(0, 500) : '',
    visibility: ['public', 'unlisted', 'private'].includes(visibility) ? visibility : 'public',
    videoIds: videoId ? [videoId] : [],
    createdAt: new Date().toISOString(),
  };
  store.playlists.unshift(pl);
  saveStore();
  res.status(201).json(pl);
});

app.post('/api/playlists/:id/videos', (req, res) => {
  const pl = store.playlists.find((p: { id: string }) => p.id === req.params.id);
  const { videoId } = req.body || {};
  if (!pl || !videoId) {
    res.status(404).json({ error: 'Playlist or video not found.' });
    return;
  }
  if (!pl.videoIds.includes(videoId)) pl.videoIds.push(videoId);
  saveStore();
  res.json(pl);
});

app.delete('/api/playlists/:id/videos/:videoId', (req, res) => {
  const pl = store.playlists.find((p: { id: string }) => p.id === req.params.id);
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found.' });
    return;
  }
  pl.videoIds = pl.videoIds.filter((id: string) => id !== req.params.videoId);
  saveStore();
  res.json(pl);
});

app.patch('/api/playlists/:id', (req, res) => {
  const pl = store.playlists.find((p: { id: string }) => p.id === req.params.id);
  if (!pl) {
    res.status(404).json({ error: 'Playlist not found.' });
    return;
  }
  const { title, description, visibility } = req.body || {};
  if (typeof title === 'string' && title.trim()) pl.title = title.trim().slice(0, 120);
  if (typeof description === 'string') pl.description = description.slice(0, 500);
  if (['public', 'unlisted', 'private'].includes(visibility)) pl.visibility = visibility;
  saveStore();
  res.json(pl);
});

app.delete('/api/playlists/:id', (req, res) => {
  store.playlists = store.playlists.filter((p: { id: string }) => p.id !== req.params.id);
  saveStore();
  res.json({ ok: true });
});

app.post('/api/community', (req, res) => {
  const { content, postType, pollOptions, channelName, channelAvatar } = req.body || {};
  if (!content || typeof content !== 'string') {
    res.status(400).json({ error: 'Post content is required.' });
    return;
  }
  const targetChannel = ensureChannel({ channelName, channelAvatar });
  const post = {
    id: `post-${crypto.randomBytes(4).toString('hex')}`,
    channelId: targetChannel.id,
    channelName: channelName || targetChannel.name,
    channelAvatar: isSafeHttpOrRelativeUrl(channelAvatar) || targetChannel.avatarUrl || '',
    ownerId: targetChannel.ownerId || 'u-local-creator',
    postType: ['text', 'image', 'poll', 'announcement'].includes(postType) ? postType : 'text',
    content: content.trim().slice(0, 2000),
    pollOptions:
      postType === 'poll' && Array.isArray(pollOptions)
        ? pollOptions.map((label: string, idx: number) => ({ id: `opt-${idx}`, label: String(label), votes: 0 }))
        : undefined,
    likeCount: 0,
    commentCount: 0,
    createdAt: new Date().toISOString(),
  };
  store.communityPosts.unshift(post);
  saveStore();
  res.status(201).json(post);
});

app.post('/api/community/:id/vote', (req, res) => {
  const post = store.communityPosts.find((p: { id: string }) => p.id === req.params.id);
  const { optionId } = req.body || {};
  if (!post || !post.pollOptions) {
    res.status(404).json({ error: 'Poll not found.' });
    return;
  }
  const prev = store.pollVotes[post.id];
  if (prev === optionId) {
    res.json({ post, pollVotes: store.pollVotes });
    return;
  }
  post.pollOptions.forEach((o: { id: string; votes: number }) => {
    if (o.id === prev) o.votes = Math.max(0, o.votes - 1);
    if (o.id === optionId) o.votes += 1;
  });
  store.pollVotes[post.id] = optionId;
  saveStore();
  res.json({ post, pollVotes: store.pollVotes });
});

app.post('/api/community/:id/like', (req, res) => {
  const post = store.communityPosts.find((p: { id: string }) => p.id === req.params.id);
  if (!post) {
    res.status(404).json({ error: 'Post not found.' });
    return;
  }
  const liked = store.postLikes.includes(post.id);
  if (liked) {
    store.postLikes = store.postLikes.filter((id: string) => id !== post.id);
    post.likeCount = Math.max(0, post.likeCount - 1);
  } else {
    store.postLikes.push(post.id);
    post.likeCount += 1;
  }
  saveStore();
  res.json({ post, postLikes: store.postLikes });
});

app.delete('/api/community/:id', (req, res) => {
  store.communityPosts = store.communityPosts.filter((p: { id: string }) => p.id !== req.params.id);
  saveStore();
  res.json({ ok: true });
});

app.post('/api/notifications/read-all', (_req, res) => {
  store.notifications.forEach((n: { isRead: boolean }) => (n.isRead = true));
  saveStore();
  res.json({ ok: true, notifications: store.notifications });
});

app.post('/api/notifications/clear', (_req, res) => {
  store.notifications = store.notifications.filter((n: { isRead: boolean }) => !n.isRead);
  saveStore();
  res.json({ ok: true, notifications: store.notifications });
});

app.post('/api/feedback', (req, res) => {
  const { category, message, authorName, authorEmail } = req.body || {};
  if (typeof message !== 'string' || !message.trim()) {
    res.status(400).json({ error: 'Feedback message is required.' });
    return;
  }
  if (!Array.isArray(store.feedback)) store.feedback = [];
  const item = {
    id: `fb-${crypto.randomBytes(4).toString('hex')}`,
    category: ['bug', 'feature', 'design', 'general'].includes(category) ? category : 'general',
    message: message.trim().slice(0, 2000),
    authorName: typeof authorName === 'string' && authorName.trim() ? authorName.trim().slice(0, 80) : 'Viewer',
    authorEmail: typeof authorEmail === 'string' ? authorEmail.trim().slice(0, 120) : '',
    status: 'open',
    createdAt: new Date().toISOString(),
  };
  store.feedback.unshift(item);
  saveStore();
  res.status(201).json(item);
});

app.post('/api/reports', (req, res) => {
  const { targetType, targetId, reason, details } = req.body || {};
  if (!targetId || !reason) {
    res.status(400).json({ error: 'Target and reason required.' });
    return;
  }
  const report = {
    id: `rep-${crypto.randomBytes(4).toString('hex')}`,
    reporterId: 'u-member',
    targetType: targetType || 'video',
    targetId,
    reason: String(reason).slice(0, 200),
    details: typeof details === 'string' ? details.slice(0, 1000) : '',
    status: 'pending',
    createdAt: new Date().toISOString(),
  };
  store.reports.unshift(report);
  saveStore();
  res.status(201).json(report);
});

const ALLOWED_LIVE_STATUSES = new Set(['scheduled', 'preparing', 'live', 'reconnecting', 'ended', 'cancelled']);
const liveCreateRate = new Map<string, number>();

function sanitizePublicStream(s: any) {
  if (!s || typeof s !== 'object') return s;
  const { hostToken: _hidden, ...pub } = s;
  return pub;
}

async function requireAuthUser(
  req: express.Request
): Promise<{ ok: true; user: { id: string; email: string; displayName: string; username: string; avatarUrl: string; confirmed: boolean } } | { ok: false; status: number; error: string }> {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith('Bearer ')) {
    return { ok: false, status: 401, error: 'Please sign in to perform this action.' };
  }
  const jwt = authHeader.slice(7).trim();
  if (!jwt || jwt === SUPABASE_PUBLISHABLE_KEY) {
    return { ok: false, status: 401, error: 'Valid user session required.' };
  }
  try {
    const { data, error } = await supabaseServer.auth.getUser(jwt);
    if (error || !data?.user) {
      return { ok: false, status: 401, error: 'Session expired or invalid. Please sign in again.' };
    }
    const email = (data.user.email || '').toLowerCase();
    const localProf = (store.userProfiles || []).find(
      (u: any) => u.id === data.user.id || (email && u.email?.toLowerCase() === email)
    );
    const username =
      localProf?.username ||
      String(data.user.user_metadata?.username || '').trim().toLowerCase().replace(/[^a-z0-9_.]/g, '') ||
      email.split('@')[0] ||
      'creator';
    const displayName =
      localProf?.displayName ||
      String(data.user.user_metadata?.display_name || '').trim() ||
      username;
    const avatarUrl = localProf?.avatarUrl || isSafeHttpOrRelativeUrl(data.user.user_metadata?.avatar_url) || '';
    return {
      ok: true,
      user: {
        id: data.user.id,
        email,
        displayName,
        username,
        avatarUrl: avatarUrl.includes('avatar_director_1798450996288') ? '' : avatarUrl,
        confirmed: Boolean(data.user.email_confirmed_at),
      },
    };
  } catch {
    return { ok: false, status: 401, error: 'Could not verify session.' };
  }
}

app.get('/api/live', async (req, res) => {
  let viewerId = '';
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    const auth = await requireAuthUser(req);
    if (auth.ok) viewerId = auth.user.id;
  }
  const visible = (store.liveStreams || [])
    .filter((s: any) => s.visibility !== 'private' || (viewerId && s.ownerId === viewerId))
    .map((s: any) => sanitizePublicStream(s));
  res.json({ streams: visible });
});

app.get('/api/live/:id', async (req, res) => {
  const s = (store.liveStreams || []).find((x: any) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Live stream not found.' });
    return;
  }
  if (s.visibility === 'private') {
    const auth = await requireAuthUser(req);
    if (!auth.ok || auth.user.id !== s.ownerId) {
      res.status(403).json({ error: 'This live stream is private.' });
      return;
    }
  }
  res.json({
    stream: sanitizePublicStream(s),
    messages: (store.liveChatMessages || []).filter((m: any) => m.streamId === s.id),
  });
});

app.post('/api/live', async (req, res) => {
  const auth = await requireAuthUser(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const lastAt = liveCreateRate.get(auth.user.id) || 0;
  if (Date.now() - lastAt < 4000) {
    res.status(429).json({ error: 'Please wait a moment before starting another stream.' });
    return;
  }
  liveCreateRate.set(auth.user.id, Date.now());

  const {
    title,
    description,
    playbackUrl,
    thumbnailUrl,
    visibility,
    chatEnabled,
    slowModeSeconds,
    blockedWords,
    streamStatus,
    scheduledFor,
  } = req.body || {};

  if (!title || !String(title).trim()) {
    res.status(400).json({ error: 'Stream title is required.' });
    return;
  }

  // Strictly bind ownership to the verified JWT user (never trust body.ownerId)
  const ownedChannel = (store.channels || []).find((c: any) => c.ownerId === auth.user.id);
  const targetChannel =
    ownedChannel ||
    ensureChannel({
      channelName: auth.user.displayName,
      channelAvatar: auth.user.avatarUrl,
      channelHandle: `@${auth.user.username}`,
      ownerId: auth.user.id,
    });

  const nextStatus =
    streamStatus && ALLOWED_LIVE_STATUSES.has(streamStatus) && streamStatus !== 'ended' && streamStatus !== 'cancelled'
      ? streamStatus
      : 'live';
  const hostToken = crypto.randomBytes(24).toString('hex');
  const nowIso = new Date().toISOString();

  const stream = {
    id: `live-${crypto.randomBytes(4).toString('hex')}`,
    channelId: targetChannel.id,
    channelName: auth.user.displayName || targetChannel.name,
    channelAvatar: auth.user.avatarUrl || targetChannel.avatarUrl || '',
    hostHandle: `@${auth.user.username}`,
    ownerId: auth.user.id,
    hostToken,
    title: String(title).trim().slice(0, 140),
    description: typeof description === 'string' ? description.trim().slice(0, 1500) : '',
    thumbnailUrl: isSafeHttpOrRelativeUrl(thumbnailUrl) || '',
    playbackUrl: isSafeHttpOrRelativeUrl(playbackUrl),
    visibility: visibility === 'private' ? 'private' : 'public',
    chatEnabled: chatEnabled !== false,
    streamStatus: nextStatus,
    viewerCount: 0,
    peakViewerCount: 0,
    totalViewers: 0,
    likeCount: 0,
    likedBy: [] as string[],
    pinnedMessageId: null as string | null,
    slowModeSeconds: Math.max(0, Math.min(300, Number(slowModeSeconds) || 0)),
    blockedWords: Array.isArray(blockedWords)
      ? blockedWords.map((w: unknown) => String(w || '').trim().slice(0, 40)).filter(Boolean).slice(0, 50)
      : [],
    startedAt: nextStatus === 'live' ? nowIso : undefined,
    scheduledFor: typeof scheduledFor === 'string' ? scheduledFor : undefined,
    createdAt: nowIso,
  };
  store.liveStreams.unshift(stream);

  const publicStream = sanitizePublicStream(stream);

  if (stream.visibility === 'public' && stream.streamStatus === 'live') {
    const notif = {
      id: `ntf-${crypto.randomBytes(4).toString('hex')}`,
      type: 'live',
      title: `${stream.channelName} is live now`,
      body: stream.title,
      targetUrl: `/live?id=${stream.id}`,
      isRead: false,
      createdAt: nowIso,
    };
    store.notifications.unshift(notif);
    broadcast({ type: 'live:started', payload: publicStream });
    broadcast({ type: 'notification:new', payload: notif });
  }
  saveStore();
  // Return private hostToken ONLY to the verified creator in this response
  res.status(201).json({ ...publicStream, hostToken });
});

app.patch('/api/live/:id', async (req, res) => {
  const auth = await requireAuthUser(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const s = store.liveStreams.find((x: { id: string }) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Stream not found.' });
    return;
  }
  // STRICT HOST-ONLY CONTROL: only the original creator can update or end their stream
  if (s.ownerId !== auth.user.id) {
    res.status(403).json({ error: 'Only the original host can control this live stream.' });
    return;
  }
  const wasStatus = s.streamStatus;
  if (req.body?.streamStatus && ALLOWED_LIVE_STATUSES.has(req.body.streamStatus)) {
    s.streamStatus = req.body.streamStatus;
    if (s.streamStatus === 'live' && !s.startedAt) s.startedAt = new Date().toISOString();
    if (s.streamStatus === 'ended' && !s.endedAt) s.endedAt = new Date().toISOString();
  }
  if (typeof req.body?.slowModeSeconds === 'number') {
    s.slowModeSeconds = Math.max(0, Math.min(300, req.body.slowModeSeconds));
  }
  if (Array.isArray(req.body?.blockedWords)) {
    s.blockedWords = req.body.blockedWords.map((w: unknown) => String(w || '').trim().slice(0, 40)).filter(Boolean).slice(0, 50);
  }
  if (typeof req.body?.chatEnabled === 'boolean') s.chatEnabled = req.body.chatEnabled;
  if (req.body?.visibility === 'public' || req.body?.visibility === 'private') s.visibility = req.body.visibility;
  if (typeof req.body?.title === 'string' && req.body.title.trim()) s.title = req.body.title.trim().slice(0, 140);
  if (typeof req.body?.description === 'string') s.description = req.body.description.trim().slice(0, 1500);
  if (typeof req.body?.playbackUrl === 'string') s.playbackUrl = isSafeHttpOrRelativeUrl(req.body.playbackUrl);
  if (typeof req.body?.thumbnailUrl === 'string') {
    s.thumbnailUrl = isSafeHttpOrRelativeUrl(req.body.thumbnailUrl) || s.thumbnailUrl;
  }
  saveStore();
  const pub = sanitizePublicStream(s);
  broadcast({ type: 'room:updated', streamId: s.id, payload: pub });
  if (wasStatus !== 'ended' && s.streamStatus === 'ended') {
    clearReconnectTimer(s.id);
    latestFrames.delete(s.id);
    broadcast({ type: 'live:ended', payload: pub });
  } else {
    broadcast({ type: 'live:updated', payload: pub });
  }
  res.json(pub);
});

app.post('/api/live/:id/end', async (req, res) => {
  const auth = await requireAuthUser(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const s = store.liveStreams.find((x: { id: string }) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Stream not found.' });
    return;
  }
  // STRICT HOST-ONLY: even admins cannot impersonate the host via end-stream endpoint
  if (s.ownerId !== auth.user.id) {
    res.status(403).json({ error: 'Forbidden: only the host who started this stream can end it.' });
    return;
  }
  clearReconnectTimer(s.id);
  latestFrames.delete(s.id);
  s.streamStatus = 'ended';
  s.endedAt = new Date().toISOString();
  s.viewerCount = 0;
  saveStore();
  const pub = sanitizePublicStream(s);
  broadcast({ type: 'live:ended', payload: pub });
  broadcast({ type: 'room:updated', streamId: s.id, payload: pub });
  res.json({ ok: true, stream: pub });
});

app.post('/api/live/:id/like', async (req, res) => {
  const auth = await requireAuthUser(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const s = store.liveStreams.find((x: { id: string }) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Stream not found.' });
    return;
  }
  if (!Array.isArray(s.likedBy)) s.likedBy = [];
  const exists = s.likedBy.includes(auth.user.id);
  if (exists) s.likedBy = s.likedBy.filter((id: string) => id !== auth.user.id);
  else s.likedBy.push(auth.user.id);
  s.likeCount = s.likedBy.length;
  saveStore();
  const pub = sanitizePublicStream(s);
  broadcast({ type: 'live:updated', payload: pub });
  res.json({ liked: !exists, likeCount: s.likeCount, likedBy: s.likedBy });
});

app.post('/api/live/:id/messages/:msgId/pin', async (req, res) => {
  const auth = await requireAuthUser(req);
  if (!auth.ok) {
    res.status(auth.status).json({ error: auth.error });
    return;
  }
  const s = store.liveStreams.find((x: { id: string }) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Stream not found.' });
    return;
  }
  if (s.ownerId !== auth.user.id) {
    res.status(403).json({ error: 'Only the host can pin messages.' });
    return;
  }
  const nextPin = s.pinnedMessageId === req.params.msgId ? null : req.params.msgId;
  s.pinnedMessageId = nextPin;
  store.liveChatMessages.forEach((m: any) => {
    if (m.streamId === s.id) m.isPinned = m.id === nextPin;
  });
  saveStore();
  const pub = sanitizePublicStream(s);
  broadcast({ type: 'chat:pinned', streamId: s.id, payload: { pinnedMessageId: nextPin } });
  broadcast({ type: 'live:updated', payload: pub });
  res.json({ ok: true, pinnedMessageId: nextPin });
});

// ==========================================
// FREE SOUND API (Freesound + iTunes + Wikimedia Commons) & Saved Sounds
// ==========================================
app.get('/api/sounds', (_req, res) => {
  res.json({ sounds: store.sounds || [] });
});

app.post('/api/sounds', (req, res) => {
  const { title, artist, durationSeconds, previewUrl, downloadUrl, source, license, coverUrl, tags } = req.body || {};
  const safePreview = isSafeHttpOrRelativeUrl(previewUrl);
  if (!title || !safePreview) {
    res.status(400).json({ error: 'Sound title and valid audio URL are required.' });
    return;
  }
  const sound = {
    id: `snd-${crypto.randomBytes(4).toString('hex')}`,
    title: String(title).trim().slice(0, 120),
    artist: typeof artist === 'string' ? artist.trim().slice(0, 80) : 'Independent',
    durationSeconds: Math.max(0, Number(durationSeconds) || 0),
    previewUrl: safePreview,
    downloadUrl: isSafeHttpOrRelativeUrl(downloadUrl) || safePreview,
    source: ['freesound', 'itunes', 'wikimedia', 'upload'].includes(source) ? source : 'upload',
    license: typeof license === 'string' ? license.slice(0, 80) : 'Creator uploaded',
    coverUrl: isSafeHttpOrRelativeUrl(coverUrl) || '',
    tags: Array.isArray(tags) ? tags.slice(0, 8).map(String) : [],
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(store.sounds)) store.sounds = [];
  if (!store.sounds.some((x: any) => x.previewUrl === sound.previewUrl)) {
    store.sounds.unshift(sound);
    saveStore();
  }
  res.status(201).json(sound);
});

app.delete('/api/sounds/:id', (req, res) => {
  store.sounds = (store.sounds || []).filter((x: any) => x.id !== req.params.id);
  saveStore();
  res.json({ ok: true });
});

app.get('/api/sounds/search', async (req, res) => {
  const q = typeof req.query.q === 'string' && req.query.q.trim() ? req.query.q.trim() : 'ambient cinematic';
  const results: Array<Record<string, any>> = [];
  const sourcesQueried: string[] = [];

  // 1) Freesound API (uses env key if configured by host)
  const freesoundKey = process.env.FREESOUND_API_KEY;
  if (freesoundKey) {
    sourcesQueried.push('freesound');
    try {
      const fsUrl = `https://freesound.org/apiv2/search/text/?query=${encodeURIComponent(q)}&fields=id,name,username,duration,previews,license,tags&page_size=12&token=${encodeURIComponent(freesoundKey)}`;
      const r = await fetch(fsUrl, { signal: AbortSignal.timeout(5000) });
      if (r.ok) {
        const data: any = await r.json();
        for (const item of data.results || []) {
          const preview = item.previews?.['preview-hq-mp3'] || item.previews?.['preview-lq-mp3'];
          if (!preview) continue;
          results.push({
            id: `fs-${item.id}`,
            title: String(item.name || 'Sound').replace(/\.[^.]+$/, ''),
            artist: item.username || 'Freesound Creator',
            durationSeconds: Math.round(Number(item.duration) || 0),
            previewUrl: preview,
            downloadUrl: preview,
            source: 'freesound',
            license: item.license || 'Creative Commons',
            tags: Array.isArray(item.tags) ? item.tags.slice(0, 5) : [],
          });
        }
      }
    } catch {
      // Ignore upstream timeout
    }
  }

  // 2) Free zero-key iTunes Preview API (30s music/sound previews)
  sourcesQueried.push('itunes');
  try {
    const itUrl = `https://itunes.apple.com/search?media=music&entity=song&limit=18&term=${encodeURIComponent(q)}`;
    const r = await fetch(itUrl, { signal: AbortSignal.timeout(5500) });
    if (r.ok) {
      const data: any = await r.json();
      for (const item of data.results || []) {
        if (!item.previewUrl) continue;
        results.push({
          id: `it-${item.trackId}`,
          title: String(item.trackName || 'Track'),
          artist: String(item.artistName || 'Artist'),
          durationSeconds: 30,
          previewUrl: item.previewUrl,
          downloadUrl: item.previewUrl,
          source: 'itunes',
          license: 'Preview clip',
          coverUrl: typeof item.artworkUrl100 === 'string' ? item.artworkUrl100 : '',
          tags: item.primaryGenreName ? [item.primaryGenreName] : [],
        });
      }
    }
  } catch {
    // Ignore upstream timeout
  }

  // 3) Free zero-key Wikimedia Commons Audio API (public domain / CC full audio)
  sourcesQueried.push('wikimedia');
  try {
    const wmUrl = `https://commons.wikimedia.org/w/api.php?action=query&format=json&generator=search&gsrnamespace=6&gsrlimit=10&gsrsearch=${encodeURIComponent(`${q} filetype:audio`)}&prop=imageinfo&iiprop=url|mime|size|extmetadata`;
    const r = await fetch(wmUrl, {
      headers: { 'User-Agent': 'KinoformWebApp/1.0' },
      signal: AbortSignal.timeout(5500),
    });
    if (r.ok) {
      const data: any = await r.json();
      const pages = Object.values(data?.query?.pages || {}) as Array<any>;
      for (const p of pages) {
        const info = p.imageinfo?.[0];
        if (!info?.url) continue;
        const mime = String(info.mime || '');
        if (!mime.startsWith('audio/') && !/\.(ogg|mp3|wav|flac)$/i.test(info.url)) continue;
        const cleanTitle = String(p.title || 'Audio')
          .replace(/^File:/i, '')
          .replace(/\.[^.]+$/, '')
          .replace(/[_-]+/g, ' ');
        results.push({
          id: `wm-${p.pageid}`,
          title: cleanTitle.slice(0, 90),
          artist: info.extmetadata?.Artist?.value?.replace(/<[^>]+>/g, '').slice(0, 60) || 'Wikimedia Commons',
          durationSeconds: 0,
          previewUrl: info.url,
          downloadUrl: info.url,
          source: 'wikimedia',
          license: info.extmetadata?.LicenseShortName?.value || 'CC / Public Domain',
          tags: ['free-audio'],
        });
      }
    }
  } catch {
    // Ignore upstream timeout
  }

  res.json({ query: q, sourcesQueried, sounds: results, freesoundConfigured: Boolean(freesoundKey) });
});

// ==========================================
// STORIES (Instagram / WhatsApp style — 24h auto-expiring)
// ==========================================
app.get('/api/stories', (_req, res) => {
  const active = (store.stories || []).filter((s: any) => new Date(s.expiresAt).getTime() > Date.now());
  res.json({ stories: active });
});

app.post('/api/stories', (req, res) => {
  const { ownerId, authorName, authorHandle, authorAvatar, mediaType, mediaUrl, caption, textContent, bgTone, filter, sound } = req.body || {};
  const mType = ['image', 'video', 'text'].includes(mediaType) ? mediaType : 'text';
  if (mType !== 'text' && !isSafeHttpOrRelativeUrl(mediaUrl)) {
    res.status(400).json({ error: 'Valid media URL required for image/video story.' });
    return;
  }
  if (mType === 'text' && (!textContent || !String(textContent).trim())) {
    res.status(400).json({ error: 'Enter text for your story.' });
    return;
  }
  const now = Date.now();
  const story = {
    id: `sty-${crypto.randomBytes(4).toString('hex')}`,
    ownerId: typeof ownerId === 'string' && ownerId ? ownerId : 'u-local-creator',
    authorName: typeof authorName === 'string' && authorName.trim() ? authorName.trim().slice(0, 60) : 'Creator',
    authorHandle: typeof authorHandle === 'string' && authorHandle.trim() ? authorHandle.trim().slice(0, 40) : '@creator',
    authorAvatar: isSafeHttpOrRelativeUrl(authorAvatar) || '',
    mediaType: mType,
    mediaUrl: mType !== 'text' ? isSafeHttpOrRelativeUrl(mediaUrl) : undefined,
    caption: typeof caption === 'string' ? caption.slice(0, 300) : '',
    textContent: typeof textContent === 'string' ? textContent.slice(0, 400) : '',
    bgTone: ['obsidian', 'slate', 'bone', 'charcoal'].includes(bgTone) ? bgTone : 'obsidian',
    filter: typeof filter === 'string' ? filter.slice(0, 30) : 'none',
    sound: sound && typeof sound === 'object' ? sound : null,
    viewCount: 0,
    viewedBy: [],
    reactions: {},
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + 24 * 60 * 60 * 1000).toISOString(),
  };
  if (!Array.isArray(store.stories)) store.stories = [];
  store.stories.unshift(story);
  saveStore();
  broadcast({ type: 'story:new', payload: story });
  res.status(201).json(story);
});

app.post('/api/stories/:id/view', (req, res) => {
  const s = (store.stories || []).find((x: any) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Story not found.' });
    return;
  }
  const viewerId = typeof req.body?.viewerId === 'string' && req.body.viewerId ? req.body.viewerId : 'anon';
  if (!Array.isArray(s.viewedBy)) s.viewedBy = [];
  if (!s.viewedBy.includes(viewerId)) {
    s.viewedBy.push(viewerId);
    s.viewCount = s.viewedBy.length;
    saveStore();
  }
  res.json(s);
});

app.post('/api/stories/:id/react', (req, res) => {
  const s = (store.stories || []).find((x: any) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Story not found.' });
    return;
  }
  const key = typeof req.body?.emoji === 'string' ? req.body.emoji.slice(0, 8) : 'heart';
  if (!s.reactions || typeof s.reactions !== 'object') s.reactions = {};
  s.reactions[key] = (s.reactions[key] || 0) + 1;
  saveStore();
  res.json(s);
});

app.delete('/api/stories/:id', (req, res) => {
  store.stories = (store.stories || []).filter((x: any) => x.id !== req.params.id);
  saveStore();
  broadcast({ type: 'story:deleted', payload: { id: req.params.id } });
  res.json({ ok: true });
});

// ==========================================
// SOCIAL FEED (Twitter/X + Instagram + Facebook unified posts)
// ==========================================
app.get('/api/posts', (_req, res) => {
  res.json({ posts: store.socialPosts || [] });
});

app.post('/api/posts', (req, res) => {
  const { ownerId, authorName, authorHandle, authorAvatar, verified, body, mediaUrl, mediaType, mediaFilter, sound, hashtags, pollOptions, location, quotedPostId } = req.body || {};
  const text = typeof body === 'string' ? body.trim().slice(0, 1200) : '';
  const safeMedia = isSafeHttpOrRelativeUrl(mediaUrl);
  const cleanPolls = Array.isArray(pollOptions)
    ? pollOptions
        .map((l: unknown) => String(l || '').trim().slice(0, 80))
        .filter(Boolean)
        .slice(0, 4)
        .map((label: string) => ({ id: `po-${crypto.randomBytes(3).toString('hex')}`, label, votes: 0 }))
    : [];

  if (!text && !safeMedia && cleanPolls.length < 2) {
    res.status(400).json({ error: 'Add text, media, or a poll to publish.' });
    return;
  }

  const autoTags = (text.match(/#[a-zA-Z0-9_]+/g) || []).map((t) => t.toLowerCase());
  const combinedTags = Array.from(
    new Set([
      ...autoTags,
      ...(Array.isArray(hashtags) ? hashtags.map((h: any) => String(h).trim().toLowerCase()).filter(Boolean) : []),
    ])
  ).slice(0, 12);

  const post = {
    id: `pst-${crypto.randomBytes(4).toString('hex')}`,
    ownerId: typeof ownerId === 'string' && ownerId ? ownerId : 'u-local-creator',
    authorName: typeof authorName === 'string' && authorName.trim() ? authorName.trim().slice(0, 60) : 'Creator',
    authorHandle: typeof authorHandle === 'string' && authorHandle.trim() ? authorHandle.trim().slice(0, 40) : '@creator',
    authorAvatar: isSafeHttpOrRelativeUrl(authorAvatar) || '',
    verified: Boolean(verified),
    body: text,
    mediaUrl: safeMedia || undefined,
    mediaType: safeMedia ? (mediaType === 'video' ? 'video' : 'image') : undefined,
    mediaFilter: typeof mediaFilter === 'string' ? mediaFilter : 'none',
    sound: sound && typeof sound === 'object' ? sound : null,
    hashtags: combinedTags,
    pollOptions: cleanPolls.length >= 2 ? cleanPolls : undefined,
    pollVotes: cleanPolls.length >= 2 ? {} : undefined,
    quotedPostId: typeof quotedPostId === 'string' ? quotedPostId : undefined,
    likeCount: 0,
    likedBy: [],
    repostCount: 0,
    repostedBy: [],
    bookmarkCount: 0,
    bookmarkedBy: [],
    replies: [],
    location: typeof location === 'string' ? location.trim().slice(0, 60) : undefined,
    createdAt: new Date().toISOString(),
  };

  if (!Array.isArray(store.socialPosts)) store.socialPosts = [];
  store.socialPosts.unshift(post);
  saveStore();
  broadcast({ type: 'post:new', payload: post });
  res.status(201).json(post);
});

app.post('/api/posts/:id/like', (req, res) => {
  const p = (store.socialPosts || []).find((x: any) => x.id === req.params.id);
  if (!p) { res.status(404).json({ error: 'Post not found.' }); return; }
  const uid = typeof req.body?.userId === 'string' && req.body.userId ? req.body.userId : 'u-local-creator';
  if (!Array.isArray(p.likedBy)) p.likedBy = [];
  if (p.likedBy.includes(uid)) p.likedBy = p.likedBy.filter((x: string) => x !== uid);
  else p.likedBy.push(uid);
  p.likeCount = p.likedBy.length;
  saveStore();
  broadcast({ type: 'post:updated', payload: p });
  res.json(p);
});

app.post('/api/posts/:id/repost', (req, res) => {
  const p = (store.socialPosts || []).find((x: any) => x.id === req.params.id);
  if (!p) { res.status(404).json({ error: 'Post not found.' }); return; }
  const uid = typeof req.body?.userId === 'string' && req.body.userId ? req.body.userId : 'u-local-creator';
  const quoteText = typeof req.body?.quoteText === 'string' ? req.body.quoteText.trim().slice(0, 600) : '';
  const createRepostEntry = Boolean(req.body?.createEntry);
  if (!Array.isArray(p.repostedBy)) p.repostedBy = [];
  let createdRepost = null;

  if (createRepostEntry || quoteText) {
    if (!p.repostedBy.includes(uid)) p.repostedBy.push(uid);
    createdRepost = {
      id: `pst-${crypto.randomBytes(4).toString('hex')}`,
      ownerId: uid,
      authorName: typeof req.body?.authorName === 'string' && req.body.authorName.trim() ? req.body.authorName.trim().slice(0, 60) : 'Creator',
      authorHandle: typeof req.body?.authorHandle === 'string' && req.body.authorHandle.trim() ? req.body.authorHandle.trim().slice(0, 40) : '@creator',
      authorAvatar: isSafeHttpOrRelativeUrl(req.body?.authorAvatar) || '',
      body: quoteText,
      hashtags: (quoteText.match(/#[a-zA-Z0-9_]+/g) || []).map((t: string) => t.toLowerCase()),
      quotedPostId: p.id,
      likeCount: 0,
      likedBy: [],
      repostCount: 0,
      repostedBy: [],
      bookmarkCount: 0,
      bookmarkedBy: [],
      replies: [],
      createdAt: new Date().toISOString(),
    };
    store.socialPosts.unshift(createdRepost);
    broadcast({ type: 'post:new', payload: createdRepost });
  } else {
    if (p.repostedBy.includes(uid)) p.repostedBy = p.repostedBy.filter((x: string) => x !== uid);
    else p.repostedBy.push(uid);
  }
  p.repostCount = p.repostedBy.length;
  saveStore();
  broadcast({ type: 'post:updated', payload: p });
  res.json({ post: p, repost: createdRepost });
});

app.post('/api/posts/:id/bookmark', (req, res) => {
  const p = (store.socialPosts || []).find((x: any) => x.id === req.params.id);
  if (!p) { res.status(404).json({ error: 'Post not found.' }); return; }
  const uid = typeof req.body?.userId === 'string' && req.body.userId ? req.body.userId : 'u-local-creator';
  if (!Array.isArray(p.bookmarkedBy)) p.bookmarkedBy = [];
  if (p.bookmarkedBy.includes(uid)) p.bookmarkedBy = p.bookmarkedBy.filter((x: string) => x !== uid);
  else p.bookmarkedBy.push(uid);
  p.bookmarkCount = p.bookmarkedBy.length;
  saveStore();
  res.json(p);
});

app.post('/api/posts/:id/vote', (req, res) => {
  const p = (store.socialPosts || []).find((x: any) => x.id === req.params.id);
  if (!p || !Array.isArray(p.pollOptions)) { res.status(404).json({ error: 'Poll not found.' }); return; }
  const uid = typeof req.body?.userId === 'string' && req.body.userId ? req.body.userId : 'u-local-creator';
  const optionId = String(req.body?.optionId || '');
  if (!p.pollVotes) p.pollVotes = {};
  if (p.pollVotes[uid]) { res.json(p); return; }
  const opt = p.pollOptions.find((o: any) => o.id === optionId);
  if (!opt) { res.status(400).json({ error: 'Option not found.' }); return; }
  opt.votes = (opt.votes || 0) + 1;
  p.pollVotes[uid] = optionId;
  saveStore();
  broadcast({ type: 'post:updated', payload: p });
  res.json(p);
});

app.post('/api/posts/:id/reply', (req, res) => {
  const p = (store.socialPosts || []).find((x: any) => x.id === req.params.id);
  if (!p) { res.status(404).json({ error: 'Post not found.' }); return; }
  const body = typeof req.body?.body === 'string' ? req.body.body.trim().slice(0, 600) : '';
  if (!body) { res.status(400).json({ error: 'Reply text required.' }); return; }
  const reply = {
    id: `rpl-${crypto.randomBytes(4).toString('hex')}`,
    authorId: typeof req.body?.authorId === 'string' ? req.body.authorId : 'u-local-creator',
    authorName: typeof req.body?.authorName === 'string' && req.body.authorName.trim() ? req.body.authorName.trim().slice(0, 60) : 'Creator',
    authorHandle: typeof req.body?.authorHandle === 'string' && req.body.authorHandle.trim() ? req.body.authorHandle.trim().slice(0, 40) : '@creator',
    authorAvatar: isSafeHttpOrRelativeUrl(req.body?.authorAvatar) || '',
    body,
    likeCount: 0,
    createdAt: new Date().toISOString(),
  };
  if (!Array.isArray(p.replies)) p.replies = [];
  p.replies.push(reply);
  saveStore();
  broadcast({ type: 'post:updated', payload: p });
  res.status(201).json(p);
});

app.delete('/api/posts/:id', (req, res) => {
  store.socialPosts = (store.socialPosts || []).filter((x: any) => x.id !== req.params.id);
  saveStore();
  broadcast({ type: 'post:deleted', payload: { id: req.params.id } });
  res.json({ ok: true });
});

// ==========================================
// WHATSAPP-STYLE REAL-TIME CHAT (NO CALLING / VOICE / VIDEO CALLING)
// ==========================================
app.get('/api/conversations', (_req, res) => {
  const sorted = [...(store.conversations || [])].sort(
    (a: any, b: any) =>
      new Date(b.lastMessageAt || b.createdAt).getTime() - new Date(a.lastMessageAt || a.createdAt).getTime()
  );
  res.json({ conversations: sorted });
});

app.post('/api/conversations', (req, res) => {
  const { type, name, participants } = req.body || {};
  const list = Array.isArray(participants)
    ? participants
        .filter((p: any) => p && typeof p.name === 'string' && p.name.trim())
        .map((p: any) => ({
          id: typeof p.id === 'string' && p.id ? p.id : `u-${crypto.randomBytes(3).toString('hex')}`,
          name: p.name.trim().slice(0, 60),
          handle: typeof p.handle === 'string' ? p.handle.trim().slice(0, 40) : `@${p.name.trim().toLowerCase().replace(/\s+/g, '')}`,
          avatarUrl: isSafeHttpOrRelativeUrl(p.avatarUrl) || '',
        }))
    : [];
  if (list.length === 0) {
    res.status(400).json({ error: 'Add at least one participant.' });
    return;
  }
  const convType = type === 'group' ? 'group' : 'direct';
  if (!Array.isArray(store.conversations)) store.conversations = [];

  // Reuse existing direct conversation if matching pair
  if (convType === 'direct' && list.length === 2) {
    const ids = list.map((x) => x.id).sort().join('|');
    const existing = store.conversations.find(
      (c: any) =>
        c.type === 'direct' &&
        Array.isArray(c.participants) &&
        c.participants.map((x: any) => x.id).sort().join('|') === ids
    );
    if (existing) {
      res.json(existing);
      return;
    }
  }

  const conv = {
    id: `conv-${crypto.randomBytes(4).toString('hex')}`,
    type: convType,
    name: convType === 'group' ? (typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : 'Group chat') : undefined,
    participants: list,
    lastMessageText: '',
    lastMessageAt: new Date().toISOString(),
    unreadBy: {},
    createdAt: new Date().toISOString(),
  };
  store.conversations.unshift(conv);
  saveStore();
  broadcast({ type: 'dm:conversation', payload: conv });
  res.status(201).json(conv);
});

app.get('/api/conversations/:id/messages', (req, res) => {
  const msgs = (store.chatMessages || []).filter((m: any) => m.conversationId === req.params.id);
  res.json({ messages: msgs });
});

app.post('/api/conversations/:id/messages', (req, res) => {
  const conv = (store.conversations || []).find((c: any) => c.id === req.params.id);
  if (!conv) { res.status(404).json({ error: 'Conversation not found.' }); return; }
  const { senderId, senderName, senderAvatar, body, attachmentUrl, attachmentType, attachmentName, replyToId, replyToText } = req.body || {};
  const text = typeof body === 'string' ? body.trim().slice(0, 2000) : '';
  const safeAtt = isSafeHttpOrRelativeUrl(attachmentUrl);
  if (!text && !safeAtt) { res.status(400).json({ error: 'Message text or attachment required.' }); return; }

  const msg = {
    id: `dm-${crypto.randomBytes(4).toString('hex')}`,
    conversationId: conv.id,
    senderId: typeof senderId === 'string' && senderId ? senderId : 'u-local-creator',
    senderName: typeof senderName === 'string' && senderName.trim() ? senderName.trim().slice(0, 60) : 'You',
    senderAvatar: isSafeHttpOrRelativeUrl(senderAvatar) || '',
    body: text,
    attachmentUrl: safeAtt || undefined,
    attachmentType: safeAtt && ['image', 'video', 'audio', 'file'].includes(attachmentType) ? attachmentType : undefined,
    attachmentName: typeof attachmentName === 'string' ? attachmentName.slice(0, 120) : undefined,
    replyToId: typeof replyToId === 'string' ? replyToId : undefined,
    replyToText: typeof replyToText === 'string' ? replyToText.slice(0, 120) : undefined,
    reactions: {},
    readBy: [typeof senderId === 'string' && senderId ? senderId : 'u-local-creator'],
    createdAt: new Date().toISOString(),
  };

  if (!Array.isArray(store.chatMessages)) store.chatMessages = [];
  store.chatMessages.push(msg);
  if (store.chatMessages.length > 2000) store.chatMessages.shift();

  conv.lastMessageText = text || (msg.attachmentType ? `Sent ${msg.attachmentType}` : 'Attachment');
  conv.lastMessageAt = msg.createdAt;
  if (!conv.unreadBy) conv.unreadBy = {};
  for (const p of conv.participants || []) {
    if (p.id !== msg.senderId) conv.unreadBy[p.id] = (conv.unreadBy[p.id] || 0) + 1;
  }
  saveStore();
  broadcast({ type: 'dm:message', payload: msg, conversation: conv });
  res.status(201).json(msg);
});

app.post('/api/conversations/:id/read', (req, res) => {
  const conv = (store.conversations || []).find((c: any) => c.id === req.params.id);
  if (!conv) { res.status(404).json({ error: 'Conversation not found.' }); return; }
  const uid = typeof req.body?.userId === 'string' && req.body.userId ? req.body.userId : 'u-local-creator';
  if (!conv.unreadBy) conv.unreadBy = {};
  conv.unreadBy[uid] = 0;
  for (const m of store.chatMessages || []) {
    if (m.conversationId === conv.id && Array.isArray(m.readBy) && !m.readBy.includes(uid)) {
      m.readBy.push(uid);
    }
  }
  saveStore();
  broadcast({ type: 'dm:read', payload: { conversationId: conv.id, userId: uid } });
  res.json({ ok: true });
});

app.post('/api/conversations/:id/messages/:msgId/react', (req, res) => {
  const m = (store.chatMessages || []).find((x: any) => x.id === req.params.msgId && x.conversationId === req.params.id);
  if (!m) { res.status(404).json({ error: 'Message not found.' }); return; }
  const key = typeof req.body?.reaction === 'string' ? req.body.reaction.slice(0, 8) : 'heart';
  const uid = typeof req.body?.userId === 'string' && req.body.userId ? req.body.userId : 'u-local-creator';
  if (!m.reactions || typeof m.reactions !== 'object') m.reactions = {};
  if (!Array.isArray(m.reactions[key])) m.reactions[key] = [];
  if (m.reactions[key].includes(uid)) m.reactions[key] = m.reactions[key].filter((x: string) => x !== uid);
  else m.reactions[key].push(uid);
  if (m.reactions[key].length === 0) delete m.reactions[key];
  saveStore();
  broadcast({ type: 'dm:updated', payload: m });
  res.json(m);
});

app.delete('/api/conversations/:id/messages/:msgId', (req, res) => {
  store.chatMessages = (store.chatMessages || []).filter(
    (m: any) => !(m.id === req.params.msgId && m.conversationId === req.params.id)
  );
  saveStore();
  broadcast({ type: 'dm:deleted', payload: { conversationId: req.params.id, msgId: req.params.msgId } });
  res.json({ ok: true });
});

app.delete('/api/live/:id', async (req, res) => {
  const auth = await requireAuthUser(req);
  const adminCheck = await isAuthorizedAdmin(req);
  const s = store.liveStreams.find((x: { id: string }) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Stream not found.' });
    return;
  }
  // Only the original host or an authorized admin (content moderation) can delete a stream record
  const isHost = auth.ok && s.ownerId === auth.user.id;
  if (!isHost && !adminCheck.ok) {
    res.status(403).json({ error: 'Only the host can delete this live stream.' });
    return;
  }
  clearReconnectTimer(req.params.id);
  latestFrames.delete(req.params.id);
  store.liveStreams = store.liveStreams.filter((x: { id: string }) => x.id !== req.params.id);
  store.liveChatMessages = store.liveChatMessages.filter((m: { streamId: string }) => m.streamId !== req.params.id);
  saveStore();
  broadcast({ type: 'live:ended', payload: { id: req.params.id, deleted: true } });
  res.json({ ok: true });
});

app.delete('/api/live/:id/messages/:msgId', async (req, res) => {
  const auth = await requireAuthUser(req);
  const adminCheck = await isAuthorizedAdmin(req);
  const s = store.liveStreams.find((x: { id: string }) => x.id === req.params.id);
  if (!s) {
    res.status(404).json({ error: 'Stream not found.' });
    return;
  }
  const isHost = auth.ok && s.ownerId === auth.user.id;
  if (!isHost && !adminCheck.ok) {
    res.status(403).json({ error: 'Only the host or a moderator can delete chat messages.' });
    return;
  }
  const before = store.liveChatMessages.length;
  store.liveChatMessages = store.liveChatMessages.filter(
    (m: { id: string; streamId: string }) => !(m.streamId === req.params.id && m.id === req.params.msgId)
  );
  if (s.pinnedMessageId === req.params.msgId) {
    s.pinnedMessageId = null;
    broadcast({ type: 'chat:pinned', streamId: s.id, payload: { pinnedMessageId: null } });
  }
  if (store.liveChatMessages.length !== before) {
    saveStore();
    broadcast({ type: 'chat:deleted', streamId: req.params.id, payload: { id: req.params.msgId } });
  }
  res.json({ ok: true });
});

app.patch('/api/settings', (req, res) => {
  store.settings = { ...store.settings, ...(req.body || {}) };
  saveStore();
  res.json(store.settings);
});

app.get('/api/admin/status', (_req, res) => {
  res.json({
    authMode: 'email',
  });
});

app.get('/api/admin/overview', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const totalViews = store.videos.reduce((acc: number, v: { viewCount: number }) => acc + (v.viewCount || 0), 0);
  const ads = store.ads || [];
  const totalAdImpressions = ads.reduce((acc: number, a: any) => acc + (a.impressions || 0), 0);
  const totalAdClicks = ads.reduce((acc: number, a: any) => acc + (a.clicks || 0), 0);
  const totalAdSpend = Number(ads.reduce((acc: number, a: any) => acc + (a.spend || 0), 0).toFixed(2));
  const ranked = computeRankedVideos(store.videos, { mode: 'home' });

  res.json({
    adminName: auth.adminName,
    adminEmail: auth.email,
    isOwner: Boolean(auth.isOwner),
    primaryAdminEmail: PRIMARY_ADMIN_EMAIL,
    adminEmails: Array.isArray(store.adminEmails) ? store.adminEmails : [],
    stats: {
      totalUsers: store.userProfiles.length,
      activeUsers: store.userProfiles.filter((u: { accountStatus: string }) => u.accountStatus === 'active').length,
      totalVideos: store.videos.length,
      totalShorts: store.shorts.length,
      totalChannels: store.channels.length,
      totalLiveStreams: store.liveStreams.length,
      totalViews,
      totalComments: store.comments.length,
      totalSubscriptions: store.subscriptions.length,
      pendingReports: store.reports.filter((r: { status: string }) => r.status === 'pending').length,
      openFeedback: (store.feedback || []).filter((f: { status: string }) => f.status === 'open').length,
      activeAds: ads.filter((a: any) => a.status === 'active').length,
      totalAdImpressions,
      totalAdClicks,
      totalAdSpend,
    },
    users: store.userProfiles,
    channels: store.channels,
    videos: store.videos,
    shorts: store.shorts,
    liveStreams: store.liveStreams,
    reports: store.reports,
    feedback: store.feedback || [],
    ads,
    announcements: store.announcements || [],
    notifications: store.notifications || [],
    algorithmConfig: { ...DEFAULT_ALGORITHM_CONFIG, ...(store.algorithmConfig || {}) },
    scoreBreakdowns: ranked.map((r) => r.breakdown),
    moderationActions: store.moderationActions,
  });
});

app.post('/api/admin/assign-role', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok || !auth.isOwner) {
    res.status(403).json({ error: 'Only the primary administrator can assign or revoke admin access.' });
    return;
  }
  const email = String(req.body?.email || '').trim().toLowerCase();
  const grant = req.body?.grant !== false;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    res.status(400).json({ error: 'Please enter a valid email address.' });
    return;
  }
  if (email === PRIMARY_ADMIN_EMAIL && !grant) {
    res.status(400).json({ error: 'Primary administrator access cannot be revoked.' });
    return;
  }

  if (!Array.isArray(store.adminEmails)) store.adminEmails = [];
  if (grant) {
    if (email !== PRIMARY_ADMIN_EMAIL && !store.adminEmails.includes(email)) {
      store.adminEmails.push(email);
    }
  } else {
    store.adminEmails = store.adminEmails.filter((e: string) => e.toLowerCase() !== email);
  }

  const existing = store.userProfiles.find((u: { email: string }) => u.email.toLowerCase() === email);
  if (existing) {
    existing.role = grant ? 'admin' : 'creator';
    try {
      await supabaseServer
        .from('profiles')
        .update({ role: existing.role })
        .eq('email', email);
    } catch {
      // ignore if service role key not configured
    }
  }

  const logEntry = {
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType: 'user',
    targetId: email,
    action: grant ? 'assign_admin' : 'revoke_admin',
    notes: grant ? `Granted admin access to ${email}` : `Revoked admin access from ${email}`,
    createdAt: new Date().toISOString(),
  };
  store.moderationActions.unshift(logEntry);
  saveStore();
  res.json({ ok: true, adminEmails: store.adminEmails, entry: logEntry });
});

app.patch('/api/admin/algorithm', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const b = req.body || {};
  const clamp = (val: unknown, min: number, max: number, fallback: number) => {
    const n = Number(val);
    return Number.isFinite(n) ? Math.max(min, Math.min(max, n)) : fallback;
  };
  const cur = { ...DEFAULT_ALGORITHM_CONFIG, ...(store.algorithmConfig || {}) };
  store.algorithmConfig = {
    engagementWeight: clamp(b.engagementWeight, 0, 5, cur.engagementWeight),
    completionWeight: clamp(b.completionWeight, 0, 5, cur.completionWeight),
    recencyHalfLifeHours: clamp(b.recencyHalfLifeHours, 1, 720, cur.recencyHalfLifeHours),
    subscriptionBoost: clamp(b.subscriptionBoost, 1, 5, cur.subscriptionBoost),
    categoryAffinityBoost: clamp(b.categoryAffinityBoost, 1, 5, cur.categoryAffinityBoost),
    diversityPenalty: clamp(b.diversityPenalty, 0, 2, cur.diversityPenalty),
    trendingWindowHours: clamp(b.trendingWindowHours, 6, 336, cur.trendingWindowHours),
    adsEnabled: typeof b.adsEnabled === 'boolean' ? b.adsEnabled : cur.adsEnabled,
    allowGuestUploads: typeof b.allowGuestUploads === 'boolean' ? b.allowGuestUploads : cur.allowGuestUploads,
    maintenanceMode: typeof b.maintenanceMode === 'boolean' ? b.maintenanceMode : cur.maintenanceMode,
    adFrequency: Math.round(clamp(b.adFrequency, 2, 24, cur.adFrequency)),
  };
  store.moderationActions.unshift({
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType: 'algorithm',
    targetId: 'global',
    action: 'update_config',
    notes: 'Updated ranking weights and platform controls.',
    createdAt: new Date().toISOString(),
  });
  saveStore();
  res.json({ ok: true, algorithmConfig: store.algorithmConfig });
});

app.post('/api/admin/ads', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const { title, sponsorName, description, creativeUrl, clickUrl, ctaLabel, placement, targetCategory, status, budget, cpm, dailyCap } =
    req.body || {};
  if (!title || typeof title !== 'string' || !sponsorName || typeof sponsorName !== 'string') {
    res.status(400).json({ error: 'Campaign title and sponsor name are required.' });
    return;
  }
  const safeClick = isSafeHttpOrRelativeUrl(clickUrl);
  if (!safeClick) {
    res.status(400).json({ error: 'A valid http(s) or relative destination URL is required.' });
    return;
  }
  if (!Array.isArray(store.ads)) store.ads = [];
  const ad = {
    id: `ad-${crypto.randomBytes(4).toString('hex')}`,
    title: title.trim().slice(0, 100),
    sponsorName: sponsorName.trim().slice(0, 60),
    description: typeof description === 'string' ? description.trim().slice(0, 260) : '',
    creativeUrl: isSafeHttpOrRelativeUrl(creativeUrl),
    clickUrl: safeClick,
    ctaLabel: typeof ctaLabel === 'string' && ctaLabel.trim() ? ctaLabel.trim().slice(0, 28) : 'Learn more',
    placement: ['home_feed', 'watch_sidebar', 'preroll'].includes(placement) ? placement : 'home_feed',
    targetCategory: typeof targetCategory === 'string' && targetCategory ? targetCategory : 'All',
    status: ['active', 'paused', 'ended'].includes(status) ? status : 'active',
    budget: Math.max(0, Number(budget) || 0),
    cpm: Math.max(0, Number(cpm) || 0),
    impressions: 0,
    clicks: 0,
    spend: 0,
    dailyCap: Math.max(0, Math.round(Number(dailyCap) || 0)),
    createdAt: new Date().toISOString(),
  };
  store.ads.unshift(ad);
  store.moderationActions.unshift({
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType: 'ad',
    targetId: ad.id,
    action: 'create',
    notes: `${ad.sponsorName} · ${ad.title}`,
    createdAt: new Date().toISOString(),
  });
  saveStore();
  res.status(201).json(ad);
});

app.patch('/api/admin/ads/:id', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const ad = (store.ads || []).find((a: any) => a.id === req.params.id);
  if (!ad) {
    res.status(404).json({ error: 'Campaign not found.' });
    return;
  }
  const b = req.body || {};
  if (typeof b.title === 'string' && b.title.trim()) ad.title = b.title.trim().slice(0, 100);
  if (typeof b.sponsorName === 'string' && b.sponsorName.trim()) ad.sponsorName = b.sponsorName.trim().slice(0, 60);
  if (typeof b.description === 'string') ad.description = b.description.trim().slice(0, 260);
  if (typeof b.ctaLabel === 'string' && b.ctaLabel.trim()) ad.ctaLabel = b.ctaLabel.trim().slice(0, 28);
  if (b.creativeUrl !== undefined) ad.creativeUrl = isSafeHttpOrRelativeUrl(b.creativeUrl);
  if (b.clickUrl !== undefined) {
    const sc = isSafeHttpOrRelativeUrl(b.clickUrl);
    if (sc) ad.clickUrl = sc;
  }
  if (['home_feed', 'watch_sidebar', 'preroll'].includes(b.placement)) ad.placement = b.placement;
  if (typeof b.targetCategory === 'string') ad.targetCategory = b.targetCategory;
  if (['active', 'paused', 'ended'].includes(b.status)) ad.status = b.status;
  if (b.budget !== undefined) ad.budget = Math.max(0, Number(b.budget) || 0);
  if (b.cpm !== undefined) ad.cpm = Math.max(0, Number(b.cpm) || 0);
  if (b.dailyCap !== undefined) ad.dailyCap = Math.max(0, Math.round(Number(b.dailyCap) || 0));

  store.moderationActions.unshift({
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType: 'ad',
    targetId: ad.id,
    action: b.status ? `status:${b.status}` : 'update',
    notes: ad.title,
    createdAt: new Date().toISOString(),
  });
  saveStore();
  res.json(ad);
});

app.delete('/api/admin/ads/:id', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  store.ads = (store.ads || []).filter((a: any) => a.id !== req.params.id);
  store.moderationActions.unshift({
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType: 'ad',
    targetId: req.params.id,
    action: 'delete',
    notes: 'Removed ad campaign.',
    createdAt: new Date().toISOString(),
  });
  saveStore();
  res.json({ ok: true });
});

app.post('/api/admin/announcements', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const { title, message, severity } = req.body || {};
  if (!title || typeof title !== 'string' || !message || typeof message !== 'string') {
    res.status(400).json({ error: 'Title and message are required.' });
    return;
  }
  if (!Array.isArray(store.announcements)) store.announcements = [];
  const item = {
    id: `ann-${crypto.randomBytes(4).toString('hex')}`,
    title: title.trim().slice(0, 120),
    message: message.trim().slice(0, 400),
    severity: ['info', 'warning', 'maintenance'].includes(severity) ? severity : 'info',
    active: true,
    createdAt: new Date().toISOString(),
  };
  store.announcements.unshift(item);
  store.moderationActions.unshift({
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType: 'announcement',
    targetId: item.id,
    action: 'broadcast',
    notes: item.title,
    createdAt: new Date().toISOString(),
  });
  saveStore();
  res.status(201).json(item);
});

app.patch('/api/admin/announcements/:id', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const item = (store.announcements || []).find((a: any) => a.id === req.params.id);
  if (!item) {
    res.status(404).json({ error: 'Announcement not found.' });
    return;
  }
  if (typeof req.body?.active === 'boolean') item.active = req.body.active;
  saveStore();
  res.json(item);
});

app.delete('/api/admin/announcements/:id', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  store.announcements = (store.announcements || []).filter((a: any) => a.id !== req.params.id);
  saveStore();
  res.json({ ok: true });
});

app.post('/api/admin/notifications', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const { title, body, type, targetUrl } = req.body || {};
  if (!title || typeof title !== 'string' || !body || typeof body !== 'string') {
    res.status(400).json({ error: 'Notification title and message are required.' });
    return;
  }
  const allowedTypes = ['upload', 'live', 'community', 'security', 'subscription', 'comment', 'reply', 'like'];
  const notif = {
    id: `ntf-${crypto.randomBytes(4).toString('hex')}`,
    type: allowedTypes.includes(type) ? type : 'community',
    title: title.trim().slice(0, 120),
    body: body.trim().slice(0, 400),
    targetUrl: isSafeHttpOrRelativeUrl(targetUrl) || undefined,
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  store.notifications.unshift(notif);
  store.moderationActions.unshift({
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType: 'notification',
    targetId: notif.id,
    action: 'send',
    notes: notif.title,
    createdAt: new Date().toISOString(),
  });
  saveStore();
  // Push notification live over WebSocket to EVERY connected viewer
  broadcast({ type: 'notification:new', payload: notif });
  res.status(201).json(notif);
});

app.delete('/api/admin/notifications/:id', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  store.notifications = (store.notifications || []).filter((n: any) => n.id !== req.params.id);
  saveStore();
  broadcast({ type: 'notification:deleted', payload: { id: req.params.id } });
  res.json({ ok: true });
});

app.post('/api/admin/action', async (req, res) => {
  const auth = await isAuthorizedAdmin(req);
  if (!auth.ok) {
    res.status(401).json({ error: 'Administrator verification required.' });
    return;
  }
  const { targetType, targetId, action, notes, value } = req.body || {};
  if (!targetType || !targetId || !action) {
    res.status(400).json({ error: 'targetType, targetId, and action required.' });
    return;
  }

  if (targetType === 'report') {
    const r = store.reports.find((x: { id: string }) => x.id === targetId);
    if (r) r.status = action === 'dismiss' ? 'dismissed' : 'resolved';
  } else if (targetType === 'feedback') {
    if (!Array.isArray(store.feedback)) store.feedback = [];
    const fb = store.feedback.find((x: { id: string }) => x.id === targetId);
    if (fb) fb.status = 'reviewed';
  } else if (targetType === 'user') {
    const targetUser = store.userProfiles.find((x: { id: string; email: string; role: string }) => x.id === targetId);
    const isPrimaryTarget = Boolean(targetUser && targetUser.email.toLowerCase() === PRIMARY_ADMIN_EMAIL);
    if (action === 'delete') {
      if (isPrimaryTarget) {
        res.status(400).json({ error: 'Cannot delete the primary administrator.' });
        return;
      }
      store.userProfiles = store.userProfiles.filter((u: { id: string }) => u.id !== targetId);
    } else if (targetUser) {
      if (action === 'ban' || action === 'suspend' || action === 'restrict') {
        if (isPrimaryTarget) {
          res.status(400).json({ error: 'Cannot restrict the primary administrator.' });
          return;
        }
        targetUser.accountStatus = action === 'ban' ? 'banned' : action === 'suspend' ? 'suspended' : 'restricted';
      } else if (action === 'activate') {
        targetUser.accountStatus = 'active';
      } else if (action === 'role' && ['user', 'creator', 'moderator', 'admin'].includes(value)) {
        if (isPrimaryTarget && value !== 'admin') {
          res.status(400).json({ error: 'Cannot demote the primary administrator.' });
          return;
        }
        if ((value === 'admin' || targetUser.role === 'admin') && !auth.isOwner) {
          res.status(403).json({ error: 'Only the primary administrator can grant or revoke admin access.' });
          return;
        }
        targetUser.role = value;
        if (!Array.isArray(store.adminEmails)) store.adminEmails = [];
        const em = targetUser.email.toLowerCase();
        if (value === 'admin' && em !== PRIMARY_ADMIN_EMAIL && !store.adminEmails.includes(em)) {
          store.adminEmails.push(em);
        } else if (value !== 'admin' && em !== PRIMARY_ADMIN_EMAIL) {
          store.adminEmails = store.adminEmails.filter((e: string) => e.toLowerCase() !== em);
        }
        try {
          await supabaseServer
            .from('profiles')
            .update({ role: value })
            .eq('id', targetUser.id);
        } catch {
          // ignore if service role key not configured
        }
      }
    }
  } else if (targetType === 'channel') {
    const ch = store.channels.find((c: { id: string }) => c.id === targetId);
    if (ch && action === 'verify') {
      ch.verified = !ch.verified;
      store.videos.forEach((v: any) => {
        if (v.channelId === ch.id) v.channelVerified = ch.verified;
      });
    }
  } else if (targetType === 'video') {
    if (action === 'remove') {
      store.videos = store.videos.filter((v: { id: string }) => v.id !== targetId);
      store.comments = store.comments.filter((c: any) => !(c.targetType === 'video' && c.targetId === targetId));
    } else if (action === 'feature') {
      const v = store.videos.find((x: { id: string }) => x.id === targetId);
      if (v) v.isFeatured = !v.isFeatured;
    } else if (action === 'hide') {
      const v = store.videos.find((x: { id: string }) => x.id === targetId);
      if (v) v.visibility = v.visibility === 'public' ? 'unlisted' : 'public';
    }
  } else if (targetType === 'short') {
    if (action === 'remove') store.shorts = store.shorts.filter((s: { id: string }) => s.id !== targetId);
  } else if (targetType === 'live') {
    if (action === 'end') {
      const s = store.liveStreams.find((l: { id: string }) => l.id === targetId);
      if (s) s.streamStatus = 'ended';
    } else if (action === 'remove') {
      store.liveStreams = store.liveStreams.filter((l: { id: string }) => l.id !== targetId);
    }
  }

  const logEntry = {
    id: `mod-${crypto.randomBytes(4).toString('hex')}`,
    adminName: auth.adminName || 'Admin',
    targetType,
    targetId,
    action: value ? `${action}:${value}` : action,
    notes: typeof notes === 'string' ? notes.slice(0, 500) : '',
    createdAt: new Date().toISOString(),
  };
  store.moderationActions.unshift(logEntry);
  saveStore();
  res.json({ ok: true, entry: logEntry });
});

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 512 * 1024 });
const roomClients = new Map<string, Set<WebSocket>>();
const roomBroadcasters = new Map<string, WebSocket>();
const wsPeerIds = new Map<WebSocket, string>();
const wsClientIds = new Map<WebSocket, string>();
const peerSockets = new Map<string, WebSocket>();
const latestFrames = new Map<string, string>();
const roomSeenViewers = new Map<string, Set<string>>();
const reconnectTimers = new Map<string, NodeJS.Timeout>();

function clearReconnectTimer(streamId: string) {
  const t = reconnectTimers.get(streamId);
  if (t) {
    clearTimeout(t);
    reconnectTimers.delete(streamId);
  }
}

function broadcast(event: { type: string; streamId?: string; payload: unknown; conversation?: unknown }) {
  const data = JSON.stringify(event);
  if (event.streamId && roomClients.has(event.streamId)) {
    roomClients.get(event.streamId)!.forEach((client) => {
      if (client.readyState === WebSocket.OPEN) client.send(data);
    });
    return;
  }
  wss.clients.forEach((client) => {
    if (client.readyState === WebSocket.OPEN) client.send(data);
  });
}

function computeUniqueViewerCount(streamId: string): number {
  const clients = roomClients.get(streamId);
  if (!clients || clients.size === 0) return 0;
  const uniqueIds = new Set<string>();
  const bWs = roomBroadcasters.get(streamId);
  clients.forEach((ws) => {
    if (ws === bWs) return;
    const cid = wsClientIds.get(ws) || wsPeerIds.get(ws);
    if (cid) uniqueIds.add(cid);
  });
  return uniqueIds.size;
}

function broadcastGlobalPresence(streamId: string) {
  const viewerCount = computeUniqueViewerCount(streamId);
  const s = store.liveStreams.find((x: { id: string }) => x.id === streamId);
  if (s && s.streamStatus !== 'ended') {
    s.viewerCount = viewerCount;
    if (viewerCount > (s.peakViewerCount || 0)) s.peakViewerCount = viewerCount;
    const seen = roomSeenViewers.get(streamId);
    if (seen) s.totalViewers = Math.max(s.totalViewers || 0, seen.size);
  }
  broadcast({
    type: 'room:presence',
    payload: {
      streamId,
      viewerCount,
      peakViewerCount: s?.peakViewerCount || viewerCount,
      totalViewers: s?.totalViewers || viewerCount,
    },
  });
}

wss.on('connection', (ws) => {
  const peerId = `p-${crypto.randomBytes(4).toString('hex')}`;
  wsPeerIds.set(ws, peerId);
  peerSockets.set(peerId, ws);
  ws.send(JSON.stringify({ type: 'peer:id', payload: { peerId } }));

  let joinedStream: string | null = null;
  let lastChatAt = 0;
  let lastChatBody = '';
  let lastChatBodyAt = 0;
  let lastFrameAt = 0;

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === 'room:join' && typeof msg.streamId === 'string') {
        if (joinedStream && roomClients.has(joinedStream)) {
          roomClients.get(joinedStream)!.delete(ws);
          broadcastGlobalPresence(joinedStream);
        }
        const roomId: string = msg.streamId;
        const stream = store.liveStreams.find((x: { id: string }) => x.id === roomId);
        const clientId = typeof msg.clientId === 'string' && msg.clientId.trim() ? msg.clientId.trim().slice(0, 64) : peerId;
        wsClientIds.set(ws, clientId);
        joinedStream = roomId;

        if (!roomClients.has(roomId)) roomClients.set(roomId, new Set());
        roomClients.get(roomId)!.add(ws);

        // Cryptographic hostToken check prevents viewers from hijacking broadcaster slot
        const wantsBroadcaster = Boolean(msg.isBroadcaster);
        const validHost =
          wantsBroadcaster &&
          stream &&
          ((stream.hostToken && msg.hostToken === stream.hostToken) ||
            (typeof msg.userId === 'string' && stream.ownerId === msg.userId && !msg.hostToken));

        if (validHost) {
          roomBroadcasters.set(roomId, ws);
          clearReconnectTimer(roomId);
          if (stream.streamStatus === 'reconnecting' || stream.streamStatus === 'preparing') {
            stream.streamStatus = 'live';
            if (!stream.startedAt) stream.startedAt = new Date().toISOString();
            saveStore();
            const pub = sanitizePublicStream(stream);
            broadcast({ type: 'live:updated', payload: pub });
            broadcast({ type: 'room:updated', streamId: roomId, payload: pub });
          }
          // Notify broadcaster of any waiting viewers so WebRTC negotiates immediately
          const room = roomClients.get(roomId);
          if (room) {
            room.forEach((client) => {
              if (client !== ws && client.readyState === WebSocket.OPEN) {
                const vPid = wsPeerIds.get(client);
                if (vPid) {
                  ws.send(JSON.stringify({ type: 'rtc:viewer-joined', streamId: roomId, payload: { peerId: vPid } }));
                }
              }
            });
          }
        } else {
          // Track unique non-host viewer session for accurate totalViewers
          if (!roomSeenViewers.has(roomId)) roomSeenViewers.set(roomId, new Set());
          roomSeenViewers.get(roomId)!.add(clientId);

          // Send latest frame immediately so viewer isn't waiting on ICE
          const frame = latestFrames.get(roomId);
          if (frame) {
            ws.send(JSON.stringify({ type: 'live:frame', streamId: roomId, payload: { dataUrl: frame } }));
          }
          const bWs = roomBroadcasters.get(roomId);
          if (bWs && bWs !== ws && bWs.readyState === WebSocket.OPEN) {
            bWs.send(JSON.stringify({ type: 'rtc:viewer-joined', streamId: roomId, payload: { peerId } }));
          }
        }
        broadcastGlobalPresence(roomId);
      } else if (msg.type === 'dm:typing' && typeof msg.conversationId === 'string') {
        broadcast({
          type: 'dm:typing',
          payload: {
            conversationId: msg.conversationId,
            userId: typeof msg.userId === 'string' ? msg.userId : peerId,
            userName: typeof msg.userName === 'string' ? msg.userName.slice(0, 60) : 'Someone',
          },
        });
      } else if (msg.type === 'live:frame' && joinedStream && typeof msg.dataUrl === 'string') {
        // Only the authenticated broadcaster socket can push live frames
        if (roomBroadcasters.get(joinedStream) !== ws) return;
        if (Date.now() - lastFrameAt < 180) return;
        if (!msg.dataUrl.startsWith('data:image/jpeg;base64,')) return;
        if (msg.dataUrl.length > 380000) return;
        lastFrameAt = Date.now();
        latestFrames.set(joinedStream, msg.dataUrl);
        const packet = JSON.stringify({ type: 'live:frame', streamId: joinedStream, payload: { dataUrl: msg.dataUrl } });
        const room = roomClients.get(joinedStream);
        if (room) {
          room.forEach((client) => {
            if (client !== ws && client.readyState === WebSocket.OPEN) client.send(packet);
          });
        }
      } else if (
        (msg.type === 'rtc:offer' || msg.type === 'rtc:answer' || msg.type === 'rtc:ice') &&
        typeof msg.targetPeerId === 'string'
      ) {
        const target = peerSockets.get(msg.targetPeerId);
        if (target && target.readyState === WebSocket.OPEN) {
          target.send(
            JSON.stringify({
              type: msg.type,
              streamId: joinedStream || msg.streamId,
              payload: { fromPeerId: peerId, data: msg.data },
            })
          );
        }
      } else if (msg.type === 'chat:send' && joinedStream && typeof msg.body === 'string') {
        const stream = store.liveStreams.find((s: { id: string }) => s.id === joinedStream);
        if (!stream || stream.streamStatus === 'ended' || stream.streamStatus === 'cancelled') {
          ws.send(JSON.stringify({ type: 'chat:error', payload: { message: 'This live chat has ended.' } }));
          return;
        }
        if (stream.chatEnabled === false && msg.authorId !== stream.ownerId) {
          ws.send(JSON.stringify({ type: 'chat:error', payload: { message: 'Live chat is disabled by the host.' } }));
          return;
        }
        const slowMs = Math.max(800, (stream.slowModeSeconds || 0) * 1000);
        if (Date.now() - lastChatAt < slowMs) {
          ws.send(
            JSON.stringify({
              type: 'chat:error',
              payload: {
                message: stream.slowModeSeconds > 0 ? `Slow mode active (${stream.slowModeSeconds}s).` : 'Slow down — sending messages too fast.',
              },
            })
          );
          return;
        }
        const body = msg.body.trim().slice(0, 500);
        if (!body) return;
        // Prevent duplicate spam within 15 seconds
        if (body.toLowerCase() === lastChatBody.toLowerCase() && Date.now() - lastChatBodyAt < 15000) {
          ws.send(JSON.stringify({ type: 'chat:error', payload: { message: 'Duplicate message blocked (anti-spam).' } }));
          return;
        }
        const blocked = (stream.blockedWords || []).some(
          (w: string) => w && body.toLowerCase().includes(w.toLowerCase())
        );
        if (blocked) {
          ws.send(JSON.stringify({ type: 'chat:error', payload: { message: 'Message blocked by channel word filter.' } }));
          return;
        }
        lastChatAt = Date.now();
        lastChatBody = body;
        lastChatBodyAt = Date.now();
        const isHostMsg = Boolean(typeof msg.authorId === 'string' && msg.authorId === stream.ownerId);
        const entry = {
          id: `lc-${crypto.randomBytes(4).toString('hex')}`,
          streamId: joinedStream,
          authorId: typeof msg.authorId === 'string' ? msg.authorId : 'u-guest',
          authorName: typeof msg.authorName === 'string' ? msg.authorName.slice(0, 60) : 'Viewer',
          authorHandle: typeof msg.authorHandle === 'string' ? msg.authorHandle.slice(0, 40) : '',
          authorAvatar: isSafeHttpOrRelativeUrl(msg.authorAvatar) || '',
          body,
          isModerator: isHostMsg,
          isPinned: false,
          createdAt: new Date().toISOString(),
        };
        store.liveChatMessages.push(entry);
        if (store.liveChatMessages.length > 400) store.liveChatMessages.shift();
        saveStore();
        broadcast({ type: 'chat:message', streamId: joinedStream, payload: entry });
      }
    } catch {
      // Ignore malformed frame
    }
  });

  ws.on('close', () => {
    const pid = wsPeerIds.get(ws);
    if (pid) peerSockets.delete(pid);
    wsPeerIds.delete(ws);
    wsClientIds.delete(ws);

    if (joinedStream) {
      const closedRoom = joinedStream;
      if (roomBroadcasters.get(closedRoom) === ws) {
        roomBroadcasters.delete(closedRoom);
        const stream = store.liveStreams.find((x: { id: string }) => x.id === closedRoom);
        // Temporary network interruption handling: mark RECONNECTING for 30s before ending
        if (stream && stream.streamStatus === 'live' && !stream.playbackUrl) {
          stream.streamStatus = 'reconnecting';
          saveStore();
          const pub = sanitizePublicStream(stream);
          broadcast({ type: 'live:updated', payload: pub });
          broadcast({ type: 'room:updated', streamId: closedRoom, payload: pub });
          clearReconnectTimer(closedRoom);
          const timer = setTimeout(() => {
            reconnectTimers.delete(closedRoom);
            const cur = store.liveStreams.find((x: { id: string }) => x.id === closedRoom);
            if (cur && cur.streamStatus === 'reconnecting' && !roomBroadcasters.has(closedRoom)) {
              cur.streamStatus = 'ended';
              cur.endedAt = new Date().toISOString();
              cur.viewerCount = 0;
              latestFrames.delete(closedRoom);
              saveStore();
              const endPub = sanitizePublicStream(cur);
              broadcast({ type: 'live:ended', payload: endPub });
              broadcast({ type: 'room:updated', streamId: closedRoom, payload: endPub });
            }
          }, 30000);
          reconnectTimers.set(closedRoom, timer);
        }
      }
      if (roomClients.has(closedRoom)) {
        roomClients.get(closedRoom)!.delete(ws);
        broadcastGlobalPresence(closedRoom);
      }
    }
  });
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`Kinoform server listening on http://localhost:${PORT}`);
  });
}

startServer();
