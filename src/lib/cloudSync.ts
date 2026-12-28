import { supabase } from './supabase';
import {
  NotificationItem,
  Playlist,
  UserSettings,
  WatchHistoryEntry,
} from '../types';
import {
  cacheUserSync,
  enqueuePendingAction,
  getPendingActions,
  PendingSyncAction,
  removePendingAction,
} from './cloudCache';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const isUuid = (val?: string | null) => Boolean(val && UUID_RE.test(val));

export interface CloudUserSnapshot {
  subscriptions: string[];
  watchLater: string[];
  watchHistory: WatchHistoryEntry[];
  reactions: Record<string, 'like' | 'dislike'>;
  playlists: Playlist[];
  notifications: NotificationItem[];
  settings: Partial<UserSettings> | null;
}

/**
 * Fetches this exact authenticated user's cross-device cloud state
 * directly from PostgreSQL (enforced by Row Level Security).
 */
export async function fetchUserCloudState(userId: string): Promise<CloudUserSnapshot | null> {
  if (!isUuid(userId)) return null;
  try {
    const [subsRes, wlRes, histRes, likesRes, plRes, plvRes, notifRes, setRes] = await Promise.all([
      supabase.from('subscriptions').select('channel_id').eq('subscriber_id', userId).limit(200),
      supabase.from('watch_later').select('video_id, added_at').eq('user_id', userId).order('added_at', { ascending: false }).limit(200),
      supabase.from('watch_history').select('video_id, progress_seconds, duration_seconds, watched_at').eq('user_id', userId).order('watched_at', { ascending: false }).limit(100),
      supabase.from('video_likes').select('video_id, short_id, reaction').eq('user_id', userId).limit(500),
      supabase.from('playlists').select('id, owner_id, title, description, visibility, created_at').eq('owner_id', userId).order('updated_at', { ascending: false }).limit(50),
      supabase.from('playlist_videos').select('playlist_id, video_id, position').order('position', { ascending: true }).limit(500),
      supabase.from('notifications').select('id, type, title, body, target_url, is_read, created_at').eq('user_id', userId).order('created_at', { ascending: false }).limit(50),
      supabase.from('user_settings').select('theme, autoplay, default_quality, captions_enabled, pause_watch_history, pause_search_history, restricted_mode, language, email_notifications, in_app_notifications').eq('user_id', userId).maybeSingle(),
    ]);

    const subscriptions = (subsRes.data || []).map((r: any) => String(r.channel_id));
    const watchLater = (wlRes.data || []).map((r: any) => String(r.video_id));
    const watchHistory: WatchHistoryEntry[] = (histRes.data || []).map((r: any) => ({
      videoId: String(r.video_id),
      progressSeconds: Number(r.progress_seconds) || 0,
      durationSeconds: Number(r.duration_seconds) || 0,
      watchedAt: String(r.watched_at),
    }));

    const reactions: Record<string, 'like' | 'dislike'> = {};
    for (const r of likesRes.data || []) {
      if (r.video_id) reactions[`video:${r.video_id}`] = r.reaction;
      else if (r.short_id) reactions[`short:${r.short_id}`] = r.reaction;
    }

    const videosByPlaylist = new Map<string, string[]>();
    for (const row of plvRes.data || []) {
      const pid = String(row.playlist_id);
      if (!videosByPlaylist.has(pid)) videosByPlaylist.set(pid, []);
      videosByPlaylist.get(pid)!.push(String(row.video_id));
    }

    const playlists: Playlist[] = (plRes.data || []).map((p: any) => ({
      id: String(p.id),
      ownerId: String(p.owner_id),
      title: String(p.title),
      description: String(p.description || ''),
      visibility: (p.visibility || 'public') as Playlist['visibility'],
      videoIds: videosByPlaylist.get(String(p.id)) || [],
      createdAt: String(p.created_at),
    }));

    const notifications: NotificationItem[] = (notifRes.data || []).map((n: any) => ({
      id: String(n.id),
      type: n.type,
      title: String(n.title),
      body: String(n.body || ''),
      targetUrl: n.target_url || undefined,
      isRead: Boolean(n.is_read),
      createdAt: String(n.created_at),
    }));

    const settings: Partial<UserSettings> | null = setRes.data
      ? {
          theme: setRes.data.theme,
          autoplay: Boolean(setRes.data.autoplay),
          defaultQuality: setRes.data.default_quality,
          captionsEnabled: Boolean(setRes.data.captions_enabled),
          pauseWatchHistory: Boolean(setRes.data.pause_watch_history),
          pauseSearchHistory: Boolean(setRes.data.pause_search_history),
          restrictedMode: Boolean(setRes.data.restricted_mode),
          language: setRes.data.language || 'en',
          emailNotifications: Boolean(setRes.data.email_notifications),
          inAppNotifications: Boolean(setRes.data.in_app_notifications),
        }
      : null;

    await cacheUserSync({
      userId,
      subscriptions,
      watchLater,
      watchHistory,
      reactions,
      updatedAt: Date.now(),
    });

    return { subscriptions, watchLater, watchHistory, reactions, playlists, notifications, settings };
  } catch {
    return null;
  }
}

export async function pushWatchLaterToCloud(userId: string, videoId: string, saved: boolean): Promise<void> {
  if (!isUuid(userId) || !isUuid(videoId)) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await enqueuePendingAction({
      dedupKey: `wl:${userId}:${videoId}`,
      kind: 'watch_later',
      userId,
      payload: { videoId, saved },
      createdAt: Date.now(),
    });
    return;
  }
  if (saved) {
    await supabase.from('watch_later').upsert({ user_id: userId, video_id: videoId }, { onConflict: 'user_id,video_id' });
  } else {
    await supabase.from('watch_later').delete().eq('user_id', userId).eq('video_id', videoId);
  }
}

export async function pushReactionToCloud(
  userId: string,
  targetType: 'video' | 'short',
  targetId: string,
  reaction: 'like' | 'dislike' | null
): Promise<void> {
  if (!isUuid(userId) || !isUuid(targetId)) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await enqueuePendingAction({
      dedupKey: `rx:${userId}:${targetType}:${targetId}`,
      kind: 'reaction',
      userId,
      payload: { targetType, targetId, reaction },
      createdAt: Date.now(),
    });
    return;
  }
  const col = targetType === 'short' ? 'short_id' : 'video_id';
  if (!reaction) {
    await supabase.from('video_likes').delete().eq('user_id', userId).eq(col, targetId);
    return;
  }
  const { error } = await supabase
    .from('video_likes')
    .upsert(
      targetType === 'short'
        ? { user_id: userId, short_id: targetId, video_id: null, reaction }
        : { user_id: userId, video_id: targetId, short_id: null, reaction },
      { onConflict: targetType === 'short' ? 'user_id,short_id' : 'user_id,video_id' }
    );
  if (error) {
    // Fallback for partial unique index upsert compatibility
    await supabase.from('video_likes').delete().eq('user_id', userId).eq(col, targetId);
    await supabase
      .from('video_likes')
      .insert(
        targetType === 'short'
          ? { user_id: userId, short_id: targetId, reaction }
          : { user_id: userId, video_id: targetId, reaction }
      );
  }
}

export async function pushSubscriptionToCloud(userId: string, channelId: string, subscribed: boolean): Promise<void> {
  if (!isUuid(userId) || !isUuid(channelId)) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await enqueuePendingAction({
      dedupKey: `sub:${userId}:${channelId}`,
      kind: 'subscribe',
      userId,
      payload: { channelId, subscribed },
      createdAt: Date.now(),
    });
    return;
  }
  if (subscribed) {
    await supabase
      .from('subscriptions')
      .upsert({ subscriber_id: userId, channel_id: channelId }, { onConflict: 'subscriber_id,channel_id' });
  } else {
    await supabase.from('subscriptions').delete().eq('subscriber_id', userId).eq('channel_id', channelId);
  }
}

export async function pushWatchProgressToCloud(
  userId: string,
  videoId: string,
  progressSeconds: number,
  durationSeconds: number
): Promise<void> {
  if (!isUuid(userId) || !isUuid(videoId)) return;
  const payload = {
    videoId,
    progressSeconds: Math.max(0, Math.round(progressSeconds)),
    durationSeconds: Math.max(0, Math.round(durationSeconds)),
  };
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await enqueuePendingAction({
      dedupKey: `hist:${userId}:${videoId}`,
      kind: 'watch_progress',
      userId,
      payload,
      createdAt: Date.now(),
    });
    return;
  }
  await supabase.from('watch_history').upsert(
    {
      user_id: userId,
      video_id: videoId,
      progress_seconds: payload.progressSeconds,
      duration_seconds: payload.durationSeconds,
      watched_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,video_id' }
  );
}

export async function pushSettingsToCloud(userId: string, patch: Partial<UserSettings>): Promise<void> {
  if (!isUuid(userId)) return;
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    await enqueuePendingAction({
      dedupKey: `settings:${userId}`,
      kind: 'settings',
      userId,
      payload: patch as Record<string, unknown>,
      createdAt: Date.now(),
    });
    return;
  }
  const dbPatch: Record<string, unknown> = { user_id: userId };
  if (patch.theme !== undefined) dbPatch.theme = patch.theme;
  if (patch.autoplay !== undefined) dbPatch.autoplay = patch.autoplay;
  if (patch.defaultQuality !== undefined) dbPatch.default_quality = patch.defaultQuality;
  if (patch.captionsEnabled !== undefined) dbPatch.captions_enabled = patch.captionsEnabled;
  if (patch.pauseWatchHistory !== undefined) dbPatch.pause_watch_history = patch.pauseWatchHistory;
  if (patch.pauseSearchHistory !== undefined) dbPatch.pause_search_history = patch.pauseSearchHistory;
  if (patch.restrictedMode !== undefined) dbPatch.restricted_mode = patch.restrictedMode;
  if (patch.language !== undefined) dbPatch.language = patch.language;
  if (patch.emailNotifications !== undefined) dbPatch.email_notifications = patch.emailNotifications;
  if (patch.inAppNotifications !== undefined) dbPatch.in_app_notifications = patch.inAppNotifications;
  await supabase.from('user_settings').upsert(dbPatch, { onConflict: 'user_id' });
}

export async function markNotificationsReadInCloud(userId: string): Promise<void> {
  if (!isUuid(userId)) return;
  await supabase.from('notifications').update({ is_read: true }).eq('user_id', userId).eq('is_read', false);
}

/**
 * Safely flushes deduplicated offline mutations once the device reconnects.
 */
export async function flushOfflineSyncQueue(userId: string): Promise<number> {
  if (!isUuid(userId) || (typeof navigator !== 'undefined' && !navigator.onLine)) return 0;
  const actions: PendingSyncAction[] = await getPendingActions(userId);
  let synced = 0;
  for (const a of actions) {
    try {
      if (a.kind === 'watch_later') {
        await pushWatchLaterToCloud(userId, String(a.payload.videoId), Boolean(a.payload.saved));
      } else if (a.kind === 'reaction') {
        await pushReactionToCloud(
          userId,
          a.payload.targetType === 'short' ? 'short' : 'video',
          String(a.payload.targetId),
          (a.payload.reaction as 'like' | 'dislike' | null) ?? null
        );
      } else if (a.kind === 'subscribe') {
        await pushSubscriptionToCloud(userId, String(a.payload.channelId), Boolean(a.payload.subscribed));
      } else if (a.kind === 'watch_progress') {
        await pushWatchProgressToCloud(
          userId,
          String(a.payload.videoId),
          Number(a.payload.progressSeconds) || 0,
          Number(a.payload.durationSeconds) || 0
        );
      } else if (a.kind === 'settings') {
        await pushSettingsToCloud(userId, a.payload as Partial<UserSettings>);
      }
      await removePendingAction(a.dedupKey);
      synced += 1;
    } catch {
      // Keep item in queue for next reconnect
    }
  }
  return synced;
}

/**
 * Scoped Realtime subscriptions — listens strictly to this user's own synced rows
 * plus public feed events so phones and laptops stay synchronized live.
 */
export function subscribeCloudRealtime(opts: {
  userId?: string;
  onUserSyncNeeded: () => void;
  onNotificationInsert: (notif: NotificationItem) => void;
  onPublicFeedChange: () => void;
}): () => void {
  const channels: ReturnType<typeof supabase.channel>[] = [];

  if (opts.userId && isUuid(opts.userId)) {
    const userCh = supabase
      .channel(`kf-user-${opts.userId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'notifications', filter: `user_id=eq.${opts.userId}` },
        (payload) => {
          const n = payload.new as any;
          if (!n?.id) return;
          opts.onNotificationInsert({
            id: String(n.id),
            type: n.type,
            title: String(n.title),
            body: String(n.body || ''),
            targetUrl: n.target_url || undefined,
            isRead: Boolean(n.is_read),
            createdAt: String(n.created_at),
          });
        }
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'video_likes', filter: `user_id=eq.${opts.userId}` },
        () => opts.onUserSyncNeeded()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'watch_later', filter: `user_id=eq.${opts.userId}` },
        () => opts.onUserSyncNeeded()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'subscriptions', filter: `subscriber_id=eq.${opts.userId}` },
        () => opts.onUserSyncNeeded()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'user_settings', filter: `user_id=eq.${opts.userId}` },
        () => opts.onUserSyncNeeded()
      )
      .on(
        'postgres_changes',
        { event: '*', schema: 'public', table: 'playlists', filter: `owner_id=eq.${opts.userId}` },
        () => opts.onUserSyncNeeded()
      )
      .subscribe();
    channels.push(userCh);
  }

  const publicCh = supabase
    .channel('kf-public-feed')
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'videos', filter: 'visibility=eq.public' },
      () => opts.onPublicFeedChange()
    )
    .on(
      'postgres_changes',
      { event: 'INSERT', schema: 'public', table: 'comments' },
      () => opts.onPublicFeedChange()
    )
    .subscribe();
  channels.push(publicCh);

  return () => {
    for (const ch of channels) {
      supabase.removeChannel(ch);
    }
  };
}
