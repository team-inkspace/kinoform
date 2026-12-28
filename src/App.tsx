import React, { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Menu,
  Search,
  Mic,
  Upload,
  Bell,
  Sun,
  Moon,
  Home,
  Film,
  Compass,
  TrendingUp,
  Users,
  UserCircle2,
  History,
  ListVideo,
  Video as VideoIcon,
  Clock,
  ThumbsUp,
  Radio,
  LayoutDashboard,
  Settings,
  Shield,
  HelpCircle,
  MessageSquarePlus,
  Music2,
  Gamepad2,
  GraduationCap,
  Cpu,
  Mic2,
  Trophy,
  Clapperboard,
  Newspaper,
  Play,
  Pencil,
  X,
  Plus,
  Trash2,
  MessageSquare,
  Sparkles,
  Crown,
  Flame,
  ChevronRight,
  ArrowRight,
  MoreVertical,
  BadgeCheck,
  Zap,
} from 'lucide-react';
import {
  NavSection,
  Channel,
  Video,
  ShortItem,
  CommentItem,
  Playlist,
  WatchHistoryEntry,
  NotificationItem,
  CommunityPost,
  LiveStream,
  LiveChatMessage,
  UserSettings,
  UserProfile,
  AnalyticsPoint,
  AnnouncementItem,
  AlgorithmConfig,
  StoryItem,
  SocialPost,
  ChatConversation,
  SoundTrack,
  FollowSuggestion,
} from './types';
import { supabase } from './lib/supabase';
import { cacheVideos, getCachedVideos } from './lib/cloudCache';
import {
  fetchUserCloudState,
  flushOfflineSyncQueue,
  pushReactionToCloud,
  pushSettingsToCloud,
  pushSubscriptionToCloud,
  pushWatchLaterToCloud,
  pushWatchProgressToCloud,
  subscribeCloudRealtime,
} from './lib/cloudSync';
import { VideoCard } from './components/VideoCard';
import { AdSlot } from './components/AdSlot';
import { WatchView } from './components/WatchView';
import { ShortsView } from './components/ShortsView';
import { ChannelView } from './components/ChannelView';
import { UploadView } from './components/UploadView';
import { LiveView } from './components/LiveView';
import { StudioView } from './components/StudioView';
import { AdminView } from './components/AdminView';
import { AuthModal } from './components/AuthModal';
import { SettingsView } from './components/SettingsView';
import { SocialFeedView } from './components/SocialFeedView';
import { MessagesView } from './components/MessagesView';
import { SoundLibrary } from './components/SoundPickerModal';
import { StoriesBar } from './components/StoriesBar';
import { FollowSuggestions } from './components/FollowSuggestions';
import { KinoformLogo } from './components/KinoformLogo';
import { formatCompact, formatDuration, formatRelativeDate, formatViews } from './lib/format';

const CATEGORIES = [
  'All',
  'Gaming',
  'Music',
  'Live',
  'Technology',
  'Education',
  'Action & Adventure',
  'Comedy',
  'Sports',
  'Recently Uploaded',
  'Watched',
  'New to you',
];

const DEFAULT_SETTINGS: UserSettings = {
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
};

export default function App() {
  const [nav, setNav] = useState<NavSection>('home');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [category, setCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [searchSort, setSearchSort] = useState<'relevance' | 'latest' | 'views'>('relevance');
  const [voiceActive, setVoiceActive] = useState(false);

  const [channels, setChannels] = useState<Channel[]>([]);
  const [videos, setVideos] = useState<Video[]>([]);
  const [shorts, setShorts] = useState<ShortItem[]>([]);
  const [comments, setComments] = useState<CommentItem[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [subscriptions, setSubscriptions] = useState<string[]>([]);
  const [watchLater, setWatchLater] = useState<string[]>([]);
  const [watchHistory, setWatchHistory] = useState<WatchHistoryEntry[]>([]);
  const [reactions, setReactions] = useState<Record<string, 'like' | 'dislike'>>({});
  const [commentLikes, setCommentLikes] = useState<string[]>([]);
  const [postLikes, setPostLikes] = useState<string[]>([]);
  const [pollVotes, setPollVotes] = useState<Record<string, string>>({});
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [communityPosts, setCommunityPosts] = useState<CommunityPost[]>([]);
  const [liveStreams, setLiveStreams] = useState<LiveStream[]>([]);
  const [liveChatMessages, setLiveChatMessages] = useState<LiveChatMessage[]>([]);
  const [analytics, setAnalytics] = useState<AnalyticsPoint[]>([]);
  const [rankedOrder, setRankedOrder] = useState<string[]>([]);
  const [announcements, setAnnouncements] = useState<AnnouncementItem[]>([]);
  const [dismissedAnnIds, setDismissedAnnIds] = useState<string[]>([]);
  const [algorithmConfig, setAlgorithmConfig] = useState<AlgorithmConfig | null>(null);
  const [stories, setStories] = useState<StoryItem[]>([]);
  const [socialPosts, setSocialPosts] = useState<SocialPost[]>([]);
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [savedSounds, setSavedSounds] = useState<SoundTrack[]>([]);
  const [following, setFollowing] = useState<string[]>([]);
  const [suggestions, setSuggestions] = useState<FollowSuggestion[]>([]);
  const [activeConvId, setActiveConvId] = useState<string | null>(null);
  const [feedAdDismissed, setFeedAdDismissed] = useState(false);
  const [settings, setSettings] = useState<UserSettings>(DEFAULT_SETTINGS);

  const [hiddenVideos, setHiddenVideos] = useState<string[]>([]);
  const [hiddenChannels, setHiddenChannels] = useState<string[]>([]);
  const [activeVideoId, setActiveVideoId] = useState<string | null>(null);
  const [activeShortId, setActiveShortId] = useState<string | null>(null);
  const [activeLiveId, setActiveLiveId] = useState<string | null>(null);
  const [activeChannelId, setActiveChannelId] = useState<string>('');
  const [miniPlayerVideo, setMiniPlayerVideo] = useState<Video | null>(null);

  const [authOpen, setAuthOpen] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [supabaseToken, setSupabaseToken] = useState<string | undefined>(undefined);
  const [notifOpen, setNotifOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [playlistModalVideo, setPlaylistModalVideo] = useState<Video | null>(null);
  const [createPlaylistOpen, setCreatePlaylistOpen] = useState(false);
  const [editingPlaylist, setEditingPlaylist] = useState<Playlist | null>(null);
  const [newPlaylistTitle, setNewPlaylistTitle] = useState('');
  const [newPlaylistDesc, setNewPlaylistDesc] = useState('');
  const [newPlaylistVisibility, setNewPlaylistVisibility] = useState<Playlist['visibility']>('public');
  const [feedbackOpen, setFeedbackOpen] = useState(false);
  const [feedbackCategory, setFeedbackCategory] = useState<'bug' | 'feature' | 'design' | 'general'>('feature');
  const [feedbackMessage, setFeedbackMessage] = useState('');
  const [reportTarget, setReportTarget] = useState<{ type: 'video' | 'comment' | 'message'; id: string } | null>(null);
  const [reportReason, setReportReason] = useState('Inappropriate or harmful content');
  const [toast, setToast] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [heroIndex, setHeroIndex] = useState(0);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    window.setTimeout(() => setToast((cur) => (cur === msg ? null : cur)), 2800);
  }, []);

  const loadState = useCallback(async () => {
    try {
      const res = await fetch('/api/state');
      if (!res.ok) return;
      const d = await res.json();
      setChannels(d.channels || []);
      setVideos(d.videos || []);
      setShorts(d.shorts || []);
      setComments(d.comments || []);
      setPlaylists(d.playlists || []);
      setSubscriptions(d.subscriptions || []);
      setWatchLater(d.watchLater || []);
      setWatchHistory(d.watchHistory || []);
      setReactions(d.reactions || {});
      setCommentLikes(d.commentLikes || []);
      setPostLikes(d.postLikes || []);
      setPollVotes(d.pollVotes || {});
      setNotifications(d.notifications || []);
      setCommunityPosts(d.communityPosts || []);
      setLiveStreams(d.liveStreams || []);
      setLiveChatMessages(d.liveChatMessages || []);
      setAnalytics(d.analyticsSeries || []);
      setRankedOrder(d.rankedOrder || []);
      setAnnouncements(d.announcements || []);
      setStories(d.stories || []);
      setSocialPosts(d.socialPosts || []);
      setConversations(d.conversations || []);
      setSavedSounds(d.sounds || []);
      setFollowing(d.following || []);
      if (d.algorithmConfig) setAlgorithmConfig(d.algorithmConfig);
      if (d.settings) setSettings(d.settings);
      if (Array.isArray(d.videos) && d.videos.length > 0) {
        cacheVideos(d.videos).catch(() => {});
      }
    } catch {
      const cached = await getCachedVideos();
      if (cached.length > 0) setVideos((prev) => (prev.length > 0 ? prev : cached));
    } finally {
      setLoading(false);
    }
  }, []);

  const loadSuggestions = useCallback(async () => {
    try {
      const qs = new URLSearchParams({
        viewerId: profile?.id || '',
        viewerHandle: profile?.username || '',
        includeFollowing: '1',
        limit: '18',
      });
      const res = await fetch(`/api/suggestions?${qs.toString()}`);
      if (!res.ok) return;
      const d = await res.json();
      setSuggestions(Array.isArray(d.suggestions) ? d.suggestions : []);
    } catch {
      // Ignore transient network errors
    }
  }, [profile?.id, profile?.username]);

  useEffect(() => {
    loadSuggestions();
  }, [loadSuggestions, following.length, channels.length, videos.length, socialPosts.length, liveStreams.length]);

  useEffect(() => {
    loadState();
    const params = new URLSearchParams(window.location.search);
    const vParam = params.get('v');
    const cParam = params.get('c');
    const sParam = params.get('s');
    const liveParam = params.get('live');
    const chatParam = params.get('chat');
    if (vParam) {
      setActiveVideoId(vParam);
      setNav('watch');
    } else if (cParam) {
      setActiveChannelId(cParam);
      setNav('channel');
    } else if (sParam) {
      setActiveShortId(sParam);
      setNav('shorts');
    } else if (liveParam) {
      setActiveLiveId(liveParam);
      setNav('live');
    } else if (chatParam) {
      const clean = chatParam.replace(/^@/, '').toLowerCase();
      fetch(`/api/users/by-username/${encodeURIComponent(clean)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then(async (u) => {
          const targetName = u?.displayName || clean;
          const targetHandle = u?.handle || `@${clean}`;
          const targetId = u?.id || `u-${clean}`;
          const res = await fetch('/api/conversations', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              type: 'direct',
              participants: [
                { id: 'u-local-creator', name: 'You', handle: '@you' },
                { id: targetId, name: targetName, handle: targetHandle, avatarUrl: u?.avatarUrl || '' },
              ],
            }),
          });
          if (res.ok) {
            const conv = await res.json();
            setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
            setActiveConvId(conv.id);
            setNav('messages');
          }
        })
        .catch(() => {});
    }
  }, [loadState]);

  // Listen to real Supabase Auth session
  const syncSupabaseUser = useCallback(async () => {
    const { data } = await supabase.auth.getSession();
    const session = data.session;
    if (session?.user) {
      setSupabaseToken(session.access_token);
      const rawMetaAvatar = ((session.user.user_metadata?.avatar_url as string) || '').trim();
      const metaAvatar = rawMetaAvatar.includes('avatar_director_1798450996288') ? '' : rawMetaAvatar;
      const metaBanner = ((session.user.user_metadata?.banner_url as string) || '').trim();
      const initialProfile: UserProfile = {
        id: session.user.id,
        email: session.user.email || '',
        username:
          ((session.user.user_metadata?.username as string) || '').trim().toLowerCase() ||
          (session.user.email || 'creator').split('@')[0].toLowerCase().replace(/[^a-z0-9_.]/g, ''),
        displayName:
          (session.user.user_metadata?.display_name as string) ||
          (session.user.email || 'Member').split('@')[0],
        avatarUrl: metaAvatar,
        bannerUrl: metaBanner,
        bio: '',
        websiteUrl: '',
        role: (session.user.email || '').toLowerCase() === 'praveen.space@gmail.com' ? 'admin' : 'creator',
        accountStatus: 'active',
        source: 'supabase',
      };
      setProfile(initialProfile);
      fetch('/api/profile/sync', {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` },
      })
        .then((r) => (r.ok ? r.json() : null))
        .then((synced) => {
          if (!synced) return;
          setProfile((prev) =>
            prev && prev.id === session.user.id
              ? {
                  ...prev,
                  displayName: synced.displayName || prev.displayName,
                  username: synced.username || prev.username,
                  avatarUrl:
                    typeof synced.avatarUrl === 'string' && !synced.avatarUrl.includes('avatar_director_1798450996288')
                      ? synced.avatarUrl
                      : prev.avatarUrl,
                  bannerUrl: typeof synced.bannerUrl === 'string' ? synced.bannerUrl : prev.bannerUrl,
                  bio: typeof synced.bio === 'string' ? synced.bio : prev.bio,
                  websiteUrl: typeof synced.websiteUrl === 'string' ? synced.websiteUrl : prev.websiteUrl,
                  role: synced.role || prev.role,
                }
              : prev
          );
        })
        .catch(() => {});

      // Pull cross-device cloud state directly from PostgreSQL for this user
      await flushOfflineSyncQueue(session.user.id).catch(() => {});
      const cloud = await fetchUserCloudState(session.user.id);
      if (cloud) {
        if (cloud.subscriptions.length > 0) setSubscriptions(cloud.subscriptions);
        if (cloud.watchLater.length > 0) setWatchLater(cloud.watchLater);
        if (cloud.watchHistory.length > 0) setWatchHistory(cloud.watchHistory);
        if (Object.keys(cloud.reactions).length > 0) setReactions(cloud.reactions);
        if (cloud.playlists.length > 0) setPlaylists(cloud.playlists);
        if (cloud.notifications.length > 0) setNotifications(cloud.notifications);
        if (cloud.settings) setSettings((prev) => ({ ...prev, ...cloud.settings }));
      }
    } else {
      setSupabaseToken(undefined);
      setProfile(null);
    }
  }, []);

  useEffect(() => {
    syncSupabaseUser();
    const { data: sub } = supabase.auth.onAuthStateChange(() => {
      syncSupabaseUser();
    });
    return () => sub.subscription.unsubscribe();
  }, [syncSupabaseUser]);

  // Scoped Realtime cross-device sync + reconnect offline queue flush
  useEffect(() => {
    const uid = profile?.id;
    const unsubscribe = subscribeCloudRealtime({
      userId: uid,
      onUserSyncNeeded: () => {
        if (!uid) return;
        fetchUserCloudState(uid).then((cloud) => {
          if (!cloud) return;
          setSubscriptions(cloud.subscriptions);
          setWatchLater(cloud.watchLater);
          setWatchHistory(cloud.watchHistory);
          setReactions(cloud.reactions);
          setPlaylists(cloud.playlists);
          if (cloud.settings) setSettings((prev) => ({ ...prev, ...cloud.settings }));
        });
      },
      onNotificationInsert: (notif) => {
        setNotifications((prev) => (prev.some((n) => n.id === notif.id) ? prev : [notif, ...prev]));
        showToast(notif.title);
      },
      onPublicFeedChange: () => {
        loadState();
      },
    });

    const handleOnline = () => {
      if (uid) {
        flushOfflineSyncQueue(uid).then((count) => {
          if (count > 0) {
            fetchUserCloudState(uid).then((cloud) => {
              if (!cloud) return;
              setSubscriptions(cloud.subscriptions);
              setWatchLater(cloud.watchLater);
              setWatchHistory(cloud.watchHistory);
              setReactions(cloud.reactions);
              if (cloud.settings) setSettings((prev) => ({ ...prev, ...cloud.settings }));
            });
          }
        });
      }
      loadState();
    };
    window.addEventListener('online', handleOnline);
    return () => {
      window.removeEventListener('online', handleOnline);
      unsubscribe();
    };
  }, [profile?.id, loadState, showToast]);

  // Real-time WebSocket listener for notifications & global live broadcasts
  useEffect(() => {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const ws = new WebSocket(`${protocol}//${window.location.host}/ws`);
    ws.onmessage = (ev) => {
      try {
        const msg = JSON.parse(ev.data);
        if (msg.type === 'notification:new' && msg.payload) {
          setNotifications((prev) =>
            prev.some((n) => n.id === msg.payload.id) ? prev : [msg.payload, ...prev]
          );
        } else if (msg.type === 'notification:deleted' && msg.payload?.id) {
          setNotifications((prev) => prev.filter((n) => n.id !== msg.payload.id));
        } else if (msg.type === 'live:started' && msg.payload) {
          setLiveStreams((prev) =>
            prev.some((s) => s.id === msg.payload.id) ? prev : [msg.payload, ...prev]
          );
          showToast(`${msg.payload.channelName} just went live`);
        } else if (msg.type === 'live:updated' && msg.payload) {
          setLiveStreams((prev) => prev.map((s) => (s.id === msg.payload.id ? msg.payload : s)));
        } else if (msg.type === 'live:ended' && msg.payload) {
          if (msg.payload.deleted) {
            setLiveStreams((prev) => prev.filter((s) => s.id !== msg.payload.id));
          } else {
            setLiveStreams((prev) =>
              prev.map((s) =>
                s.id === msg.payload.id ? { ...s, ...msg.payload, streamStatus: 'ended' } : s
              )
            );
          }
        } else if (msg.type === 'room:presence' && msg.payload?.streamId) {
          setLiveStreams((prev) =>
            prev.map((s) =>
              s.id === msg.payload.streamId ? { ...s, viewerCount: msg.payload.viewerCount } : s
            )
          );
        } else if (msg.type === 'story:new' && msg.payload) {
          setStories((prev) => (prev.some((s) => s.id === msg.payload.id) ? prev : [msg.payload, ...prev]));
        } else if (msg.type === 'story:deleted' && msg.payload?.id) {
          setStories((prev) => prev.filter((s) => s.id !== msg.payload.id));
        } else if (msg.type === 'post:new' && msg.payload) {
          setSocialPosts((prev) => (prev.some((p) => p.id === msg.payload.id) ? prev : [msg.payload, ...prev]));
        } else if (msg.type === 'post:updated' && msg.payload) {
          setSocialPosts((prev) => prev.map((p) => (p.id === msg.payload.id ? msg.payload : p)));
        } else if (msg.type === 'post:deleted' && msg.payload?.id) {
          setSocialPosts((prev) => prev.filter((p) => p.id !== msg.payload.id));
        } else if (msg.type === 'short:new' && msg.payload) {
          setShorts((prev) => (prev.some((s) => s.id === msg.payload.id) ? prev : [msg.payload, ...prev]));
        } else if (msg.type === 'dm:conversation' && msg.payload) {
          setConversations((prev) => (prev.some((c) => c.id === msg.payload.id) ? prev : [msg.payload, ...prev]));
        } else if (msg.type === 'dm:message' && msg.conversation) {
          setConversations((prev) => [msg.conversation, ...prev.filter((c) => c.id !== msg.conversation.id)]);
        }
      } catch {
        // Ignore
      }
    };
    return () => ws.close();
  }, [showToast]);

  // Apply Tailwind v4 `.dark` class cleanly
  useEffect(() => {
    const root = document.documentElement;
    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;
    const isDark = settings.theme === 'dark' || (settings.theme === 'system' && prefersDark);
    root.classList.toggle('dark', isDark);
  }, [settings.theme]);

  const updateSettings = async (patch: Partial<UserSettings>) => {
    setSettings((prev) => ({ ...prev, ...patch }));
    await fetch('/api/settings', {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    }).catch(() => {});
    if (profile?.id) pushSettingsToCloud(profile.id, patch).catch(() => {});
  };

  const openVideo = async (video: Video) => {
    setActiveVideoId(video.id);
    setMiniPlayerVideo(null);
    setNav('watch');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    const res = await fetch(`/api/videos/${video.id}/view`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setVideos((prev) =>
        prev.map((v) => (v.id === video.id ? { ...v, viewCount: data.viewCount } : v))
      );
    }
  };

  const openChannel = (channelId: string) => {
    setActiveChannelId(channelId);
    setNav('channel');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const toggleSubscribe = async (channelId: string) => {
    const res = await fetch('/api/subscriptions/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ channelId }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setSubscriptions(data.subscriptions);
      setChannels((prev) =>
        prev.map((c) => (c.id === channelId ? { ...c, subscriberCount: data.subscriberCount } : c))
      );
      if (profile?.id) pushSubscriptionToCloud(profile.id, channelId, Boolean(data.subscribed)).catch(() => {});
      showToast(data.subscribed ? 'Subscribed' : 'Unsubscribed');
    } else if (profile?.id) {
      const nextSub = !subscriptions.includes(channelId);
      setSubscriptions((prev) => (nextSub ? [...prev, channelId] : prev.filter((id) => id !== channelId)));
      pushSubscriptionToCloud(profile.id, channelId, nextSub).catch(() => {});
    }
  };

  const toggleWatchLater = async (videoId: string) => {
    const res = await fetch('/api/watch-later/toggle', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setWatchLater(data.watchLater);
      if (profile?.id) pushWatchLaterToCloud(profile.id, videoId, Boolean(data.saved)).catch(() => {});
      showToast(data.saved ? 'Saved to Watch Later' : 'Removed from Watch Later');
    } else if (profile?.id) {
      const nextSaved = !watchLater.includes(videoId);
      setWatchLater((prev) => (nextSaved ? [videoId, ...prev] : prev.filter((id) => id !== videoId)));
      pushWatchLaterToCloud(profile.id, videoId, nextSaved).catch(() => {});
    }
  };

  const handleReact = async (targetType: 'video' | 'short', targetId: string, reaction: 'like' | 'dislike') => {
    const res = await fetch('/api/reactions', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ targetType, targetId, reaction }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setReactions((prev) => {
        const next = { ...prev };
        if (data.reaction) next[`${targetType}:${targetId}`] = data.reaction;
        else delete next[`${targetType}:${targetId}`];
        return next;
      });
      if (profile?.id) pushReactionToCloud(profile.id, targetType, targetId, data.reaction || null).catch(() => {});
      if (targetType === 'video') {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === targetId
              ? { ...v, likeCount: data.likeCount ?? v.likeCount, dislikeCount: data.dislikeCount ?? v.dislikeCount }
              : v
          )
        );
      } else {
        setShorts((prev) =>
          prev.map((s) =>
            s.id === targetId
              ? { ...s, likeCount: data.likeCount ?? s.likeCount, dislikeCount: data.dislikeCount ?? s.dislikeCount }
              : s
          )
        );
      }
    } else if (profile?.id) {
      const key = `${targetType}:${targetId}`;
      const nextRx = reactions[key] === reaction ? null : reaction;
      setReactions((prev) => {
        const next = { ...prev };
        if (nextRx) next[key] = nextRx;
        else delete next[key];
        return next;
      });
      pushReactionToCloud(profile.id, targetType, targetId, nextRx).catch(() => {});
    }
  };

  const handleProgress = async (videoId: string, progressSeconds: number, durationSeconds: number) => {
    const res = await fetch('/api/history', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ videoId, progressSeconds, durationSeconds }),
    }).catch(() => null);
    if (res?.ok) {
      const data = await res.json();
      setWatchHistory(data.watchHistory || []);
    }
    if (profile?.id && !settings.pauseWatchHistory) {
      pushWatchProgressToCloud(profile.id, videoId, progressSeconds, durationSeconds).catch(() => {});
    }
  };

  const handleAddComment = async (
    targetType: 'video' | 'short',
    targetId: string,
    body: string,
    parentId?: string | null
  ) => {
    const res = await fetch('/api/comments', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        targetType,
        targetId,
        parentId,
        body,
        authorId: profile?.id || 'u-viewer',
        authorName: profile?.displayName || 'Kinoform Member',
        authorHandle: profile ? `@${profile.username}` : '@member',
        authorAvatar: profile?.avatarUrl || '',
      }),
    });
    if (res.ok) {
      const c = await res.json();
      setComments((prev) => [c, ...prev]);
    }
  };

  const handleShare = async (item: { title: string; id: string }) => {
    const shareUrl = `${window.location.origin}/?v=${item.id}`;
    try {
      await navigator.clipboard.writeText(shareUrl);
      showToast('Link copied to clipboard');
    } catch {
      showToast('Share link ready');
    }
  };

  const startVoiceSearch = () => {
    const SpeechRec =
      (window as unknown as { SpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void }; webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void } }).SpeechRecognition ||
      (window as unknown as { webkitSpeechRecognition?: new () => { lang: string; onresult: (e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void; onend: () => void; start: () => void } }).webkitSpeechRecognition;
    if (!SpeechRec) {
      showToast('Voice search is not supported in this browser.');
      return;
    }
    const rec = new SpeechRec();
    rec.lang = 'en-US';
    setVoiceActive(true);
    rec.onresult = (event) => {
      const text = event.results[0]?.[0]?.transcript || '';
      setSearchInput(text);
      setSearchQuery(text);
      setNav('search');
    };
    rec.onend = () => setVoiceActive(false);
    rec.start();
  };

  // Filtered & ranked discovery feeds
  const publicVideos = useMemo(
    () =>
      videos.filter(
        (v) =>
          v.visibility === 'public' &&
          !hiddenVideos.includes(v.id) &&
          !hiddenChannels.includes(v.channelId) &&
          (!settings.restrictedMode || v.audience !== 'mature')
      ),
    [videos, hiddenVideos, hiddenChannels, settings.restrictedMode]
  );

  const recommendedVideos = useMemo(() => {
    const watchedIds = new Set(watchHistory.map((h) => h.videoId));
    let filtered = publicVideos;
    if (category === 'Recently Uploaded') {
      return [...publicVideos].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    }
    if (category === 'Watched') {
      return publicVideos.filter((v) => watchedIds.has(v.id));
    }
    if (category === 'New to you') {
      return [...publicVideos].sort((a, b) => {
        const aw = watchedIds.has(a.id) ? 1 : 0;
        const bw = watchedIds.has(b.id) ? 1 : 0;
        return aw - bw || b.createdAt.localeCompare(a.createdAt);
      });
    }
    if (category === 'Live') {
      filtered = publicVideos.filter((v) => v.isLive);
    } else if (category !== 'All') {
      const catLower = category.toLowerCase();
      filtered = publicVideos.filter(
        (v) =>
          v.category.toLowerCase() === catLower ||
          v.tags.some((t) => t.toLowerCase().includes(catLower))
      );
    }
    if (rankedOrder.length === 0) return filtered;
    const rankIndex = new Map(rankedOrder.map((id, idx) => [id, idx]));
    return [...filtered].sort((a, b) => {
      const ia = rankIndex.has(a.id) ? rankIndex.get(a.id)! : Number.MAX_SAFE_INTEGER;
      const ib = rankIndex.has(b.id) ? rankIndex.get(b.id)! : Number.MAX_SAFE_INTEGER;
      return ia - ib;
    });
  }, [publicVideos, category, rankedOrder, watchHistory]);

  const trendingVideos = useMemo(() => {
    return [...publicVideos].sort((a, b) => {
      const vel = (v: Video) => {
        const ageHours = Math.max(0.1, (Date.now() - new Date(v.createdAt).getTime()) / 3600000);
        const windowHrs = algorithmConfig?.trendingWindowHours || 48;
        const factor = ageHours <= windowHrs ? 1.35 : 0.75;
        return ((v.viewCount + v.likeCount * 4 + v.commentCount * 6 + 1) / Math.pow(ageHours + 2, 1.2)) * factor;
      };
      return vel(b) - vel(a);
    });
  }, [publicVideos, algorithmConfig?.trendingWindowHours]);

  const heroSlides = useMemo(() => {
    const featured = publicVideos.filter((v) => v.isFeatured);
    const ordered = [...featured, ...publicVideos.filter((v) => !v.isFeatured)];
    return ordered.slice(0, 5);
  }, [publicVideos]);

  const activeHero = heroSlides.length > 0 ? heroSlides[heroIndex % heroSlides.length] : null;

  const sideSuggestions = useMemo(() => {
    const usedIds = new Set(trendingVideos.slice(0, 4).map((v) => v.id));
    const fresh = publicVideos.filter((v) => !usedIds.has(v.id));
    return (fresh.length >= 3 ? fresh : publicVideos).slice(0, 3);
  }, [publicVideos, trendingVideos]);

  const searchResults = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = publicVideos.filter((v) => {
      if (!q) return true;
      return (
        v.title.toLowerCase().includes(q) ||
        v.description.toLowerCase().includes(q) ||
        v.channelName.toLowerCase().includes(q) ||
        v.category.toLowerCase().includes(q) ||
        v.tags.some((t) => t.toLowerCase().includes(q))
      );
    });
    if (searchSort === 'latest') return [...list].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    if (searchSort === 'views') return [...list].sort((a, b) => b.viewCount - a.viewCount);
    return list;
  }, [publicVideos, searchQuery, searchSort]);

  const unreadNotifs = notifications.filter((n) => !n.isRead).length;
  const activeVideo = videos.find((v) => v.id === activeVideoId) || publicVideos[0];
  const activeChannel = channels.find((c) => c.id === activeChannelId) || channels[0];

  const exploreItems: Array<{ label: string; category?: string; nav?: NavSection; icon: React.ComponentType<{ className?: string }> }> = [
    { label: 'Music', category: 'Music', icon: Music2 },
    { label: 'Gaming', category: 'Gaming', icon: Gamepad2 },
    { label: 'Live', nav: 'live', icon: Radio },
    { label: 'Education', category: 'Education', icon: GraduationCap },
    { label: 'Technology', category: 'Technology', icon: Cpu },
    { label: 'Sports', category: 'Sports', icon: Trophy },
    { label: 'Entertainment', category: 'Entertainment', icon: Clapperboard },
    { label: 'News', category: 'News', icon: Newspaper },
  ];

  const isAdmin = Boolean(
    profile && (profile.email.toLowerCase() === 'praveen.space@gmail.com' || profile.role === 'admin')
  );

  useEffect(() => {
    if (nav === 'admin' && !isAdmin) {
      setNav('home');
    }
  }, [nav, isAdmin]);

  const navGroups: Array<{
    label?: string;
    items: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }>;
  }> = [
    {
      items: [
        { id: 'home', label: 'Home', icon: Home },
        { id: 'shorts', label: 'Shorts', icon: Zap },
        { id: 'explore', label: 'Explore', icon: Compass },
        { id: 'trending', label: 'Trending', icon: Flame },
        { id: 'subscriptions', label: 'Subscriptions', icon: Users },
        { id: 'feed', label: 'Feed & Stories', icon: Sparkles },
        { id: 'messages', label: 'Messages', icon: MessageSquare },
        { id: 'sounds', label: 'Free Sounds', icon: Mic2 },
      ],
    },
    {
      label: 'You',
      items: [
        { id: 'channel', label: 'Your Channel', icon: UserCircle2 },
        { id: 'history', label: 'History', icon: History },
        { id: 'playlists', label: 'Playlists', icon: ListVideo },
        { id: 'your-videos', label: 'Your Videos', icon: VideoIcon },
        { id: 'watch-later', label: 'Watch Later', icon: Clock },
        { id: 'liked', label: 'Liked Videos', icon: ThumbsUp },
      ],
    },
  ];

  const bottomNavItems: Array<{ id: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }> = [
    { id: 'studio', label: 'Creator Studio', icon: LayoutDashboard },
    ...(isAdmin ? [{ id: 'admin' as NavSection, label: 'Admin', icon: Shield }] : []),
    { id: 'settings', label: 'Settings', icon: Settings },
    { id: 'help', label: 'Help', icon: HelpCircle },
  ];

  const featuredHero = activeHero;

  const renderVideoGrid = (list: Video[], emptyMessage: string, showUploadCta = false) =>
    list.length === 0 ? (
      <div className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] py-20 px-6 text-center space-y-5">
        <div className="mx-auto h-12 w-12 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-subtle)] flex items-center justify-center">
          <VideoIcon className="h-5 w-5 text-[var(--text-muted)]" />
        </div>
        <div className="space-y-1.5 max-w-md mx-auto">
          <h3 className="text-base font-semibold text-[var(--text-primary)]">Your feed is clean</h3>
          <p className="text-xs text-[var(--text-muted)] leading-relaxed">{emptyMessage}</p>
        </div>
        {showUploadCta && (
          <div className="flex flex-wrap items-center justify-center gap-2.5">
            <button
              onClick={() => setNav('upload')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90"
            >
              <Upload className="h-3.5 w-3.5" /> Upload first video
            </button>
            <button
              onClick={() => setNav('live')}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-subtle)] text-xs font-semibold hover:bg-[var(--surface-hover)]"
            >
              <Radio className="h-3.5 w-3.5" /> Go live now
            </button>
          </div>
        )}
      </div>
    ) : (
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-x-5 gap-y-8">
        {list.map((v) => {
          const hist = watchHistory.find((h) => h.videoId === v.id);
          return (
            <VideoCard
              key={v.id}
              video={v}
              progressSeconds={hist?.progressSeconds}
              inWatchLater={watchLater.includes(v.id)}
              onPlay={openVideo}
              onOpenChannel={openChannel}
              onToggleWatchLater={toggleWatchLater}
              onAddToPlaylist={(vid) => setPlaylistModalVideo(vid)}
              onShare={handleShare}
              onHideVideo={(id) => {
                setHiddenVideos((prev) => [...prev, id]);
                showToast('Video hidden from feed');
              }}
              onHideChannel={(cid) => {
                setHiddenChannels((prev) => [...prev, cid]);
                showToast('Channel removed from recommendations');
              }}
            />
          );
        })}
      </div>
    );

  const toggleFollow = useCallback(
    async (targetId: string) => {
      const res = await fetch('/api/follow', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetId }),
      });
      if (res.ok) {
        const data = await res.json();
        setFollowing(data.following || []);
        showToast(data.isFollowing ? 'Following — stories unlocked' : 'Unfollowed');
      }
    },
    [showToast]
  );

  // Stories visible strictly to own account + people you follow or subscribe to
  const visibleStories = useMemo(() => {
    const myId = profile?.id || 'u-local-creator';
    const subOwnerIds = new Set(
      channels.filter((c) => subscriptions.includes(c.id)).map((c) => c.ownerId || c.id)
    );
    const subHandles = new Set(
      channels.filter((c) => subscriptions.includes(c.id)).map((c) => c.handle.toLowerCase())
    );
    return stories.filter(
      (s) =>
        s.ownerId === myId ||
        following.includes(s.ownerId) ||
        subOwnerIds.has(s.ownerId) ||
        subHandles.has((s.authorHandle || '').toLowerCase())
    );
  }, [stories, following, subscriptions, channels, profile?.id]);

  const totalUnreadChats = useMemo(() => {
    const myId = profile?.id || 'u-local-creator';
    return conversations.reduce((sum, c) => sum + (c.unreadBy?.[myId] || 0), 0);
  }, [conversations, profile?.id]);

  const openDirectChat = useCallback(
    async (name: string, handle: string, id: string, avatar?: string, initialText?: string) => {
      const myId = profile?.id || 'u-local-creator';
      const res = await fetch('/api/conversations', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          type: 'direct',
          participants: [
            { id: myId, name: profile?.displayName || 'You', handle: profile ? `@${profile.username}` : '@you', avatarUrl: profile?.avatarUrl || '' },
            { id: id || `u-${name.toLowerCase().replace(/\W+/g, '')}`, name, handle, avatarUrl: avatar || '' },
          ],
        }),
      });
      if (res.ok) {
        const conv = await res.json();
        setConversations((prev) => [conv, ...prev.filter((c) => c.id !== conv.id)]);
        if (initialText) {
          await fetch(`/api/conversations/${conv.id}/messages`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              senderId: myId,
              senderName: profile?.displayName || 'You',
              senderAvatar: profile?.avatarUrl || '',
              body: initialText,
            }),
          });
        }
        setActiveConvId(conv.id);
        setNav('messages');
      }
    },
    [profile]
  );

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip bg-[var(--surface-canvas)] text-[var(--text-primary)] flex flex-col">
      {/* Top Navigation Bar — strictly contained within viewport */}
      <header className="sticky top-0 z-40 h-16 w-full max-w-full bg-[var(--surface-sidebar)]/95 backdrop-blur-xl border-b border-[var(--border-hairline)] px-3 sm:px-4 lg:px-5 flex items-center justify-between gap-2 sm:gap-4 overflow-x-clip">
        <div className="flex items-center gap-2 sm:gap-3 shrink-0 min-w-0">
          <button
            onClick={() => {
              if (window.innerWidth < 1024) setMobileMenuOpen((o) => !o);
              else setSidebarOpen((o) => !o);
            }}
            className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-[var(--surface-hover)] transition-colors shrink-0 text-[var(--text-primary)]"
            aria-label="Toggle navigation"
          >
            <Menu className="h-[19px] w-[19px]" />
          </button>
          <button
            onClick={() => {
              setNav('home');
              setCategory('All');
            }}
            className="flex items-center shrink-0"
            aria-label="KINOFORM Home"
          >
            <KinoformLogo size="md" />
          </button>
        </div>

        {/* Centered Pill Search Bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearchQuery(searchInput);
            setNav('search');
          }}
          className="hidden sm:flex items-center flex-1 min-w-0 max-w-xl mx-2"
        >
          <div className="flex items-center w-full rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] focus-within:border-neutral-500 transition-colors overflow-hidden">
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search videos, channels and more..."
              className="flex-1 min-w-0 bg-transparent px-4 py-2 text-xs sm:text-[13px] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
            />
            <button
              type="submit"
              className="h-9 px-4 flex items-center justify-center border-l border-[var(--border-hairline)] bg-[var(--surface-subtle)] hover:bg-[var(--surface-hover)] text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
              aria-label="Search"
            >
              <Search className="h-4 w-4" />
            </button>
          </div>
          <button
            type="button"
            onClick={startVoiceSearch}
            className={`ml-2.5 h-9 w-9 flex items-center justify-center rounded-full border border-[var(--border-hairline)] shrink-0 transition-colors ${
              voiceActive
                ? 'bg-[#E50914] border-[#E50914] text-white'
                : 'bg-[var(--surface-elevated)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
            }`}
            aria-label="Voice search"
          >
            <Mic className="h-4 w-4" />
          </button>
        </form>

        {/* Actions */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0 min-w-0">
          <button
            onClick={() => setMobileSearchOpen((o) => !o)}
            className="sm:hidden h-9 w-9 flex items-center justify-center rounded-full hover:bg-[var(--surface-hover)] shrink-0"
            aria-label="Open search"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            onClick={() => setNav('upload')}
            className="inline-flex items-center gap-1.5 h-9 px-3 sm:px-3.5 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-elevated)] hover:bg-[var(--surface-hover)] text-[var(--text-primary)] text-xs font-semibold whitespace-nowrap shrink-0"
            aria-label="Create"
          >
            <Plus className="h-3.5 w-3.5" />
            <span className="hidden md:inline">Create</span>
          </button>

          <div className="relative shrink-0">
            <button
              onClick={() => setNotifOpen((o) => !o)}
              className="relative h-9 w-9 flex items-center justify-center rounded-full hover:bg-[var(--surface-hover)] transition-colors text-[var(--text-primary)]"
              aria-label="Notifications"
            >
              <Bell className="h-[18px] w-[18px]" />
              {unreadNotifs > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[17px] h-[17px] px-1 rounded-full bg-[#E50914] text-white text-[9.5px] font-bold leading-none flex items-center justify-center tabular-nums ring-2 ring-[var(--surface-sidebar)]">
                  {unreadNotifs > 9 ? '9+' : unreadNotifs}
                </span>
              )}
            </button>
            {notifOpen && (
              <>
                <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                <div className="absolute right-0 top-11 z-40 w-80 max-w-[90vw] rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] shadow-2xl overflow-hidden">
                  <div className="flex items-center justify-between gap-2 px-4 py-3 border-b border-[var(--border-hairline)] text-xs">
                    <span className="font-semibold">Notifications</span>
                    <div className="flex items-center gap-3">
                      <button
                        onClick={async () => {
                          const res = await fetch('/api/notifications/read-all', { method: 'POST' });
                          if (res.ok) {
                            const data = await res.json();
                            setNotifications(data.notifications);
                          }
                        }}
                        className="text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Mark read
                      </button>
                      <button
                        onClick={async () => {
                          const res = await fetch('/api/notifications/clear', { method: 'POST' });
                          if (res.ok) {
                            const data = await res.json();
                            setNotifications(data.notifications);
                          }
                        }}
                        className="text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                      >
                        Clear
                      </button>
                    </div>
                  </div>
                  <div className="max-h-80 overflow-y-auto divide-y divide-[var(--border-hairline)]">
                    {notifications.length === 0 ? (
                      <div className="px-4 py-6 text-center text-xs text-[var(--text-muted)]">You are all caught up.</div>
                    ) : (
                    notifications.map((n) => (
                      <button
                        key={n.id}
                        onClick={() => {
                          if (n.videoId) {
                            const found = videos.find((v) => v.id === n.videoId);
                            if (found) openVideo(found);
                          } else if (n.targetUrl === '/live') {
                            setNav('live');
                          }
                          setNotifOpen(false);
                        }}
                        className={`w-full text-left px-4 py-3 text-xs hover:bg-[var(--surface-hover)] transition-colors ${
                          !n.isRead ? 'bg-[var(--surface-subtle)]/70' : ''
                        }`}
                      >
                        <div className="font-medium text-[var(--text-primary)]">{n.title}</div>
                        <div className="text-[var(--text-secondary)] mt-0.5 line-clamp-2">{n.body}</div>
                        <div className="text-[11px] text-[var(--text-muted)] mt-1">{formatRelativeDate(n.createdAt)}</div>
                      </button>
                    )))}
                  </div>
                </div>
              </>
            )}
          </div>

          <button
            onClick={() =>
              updateSettings({ theme: settings.theme === 'dark' ? 'light' : 'dark' })
            }
            className="h-9 w-9 flex items-center justify-center rounded-full hover:bg-[var(--surface-hover)] transition-colors text-[var(--text-secondary)] hover:text-[var(--text-primary)] shrink-0"
            aria-label="Toggle theme"
          >
            {settings.theme === 'light' ? <Moon className="h-[18px] w-[18px]" /> : <Sun className="h-[18px] w-[18px]" />}
          </button>

          <button
            onClick={() => (profile ? setNav('settings') : setAuthOpen(true))}
            title={profile?.displayName || 'Sign in'}
            aria-label={profile?.displayName || 'Sign in'}
            className={`shrink-0 flex items-center justify-center transition-colors ${
              profile
                ? 'h-9 w-9 rounded-full border border-[var(--border-hairline)] bg-[var(--surface-hover)] overflow-hidden text-xs font-bold uppercase text-[var(--text-primary)] hover:border-neutral-400'
                : 'h-9 px-3.5 rounded-full bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold hover:opacity-90 whitespace-nowrap'
            }`}
          >
            {profile ? (
              profile.avatarUrl ? (
                <img
                  src={profile.avatarUrl}
                  alt={profile.displayName}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              ) : (
                profile.displayName.slice(0, 1)
              )
            ) : (
              'Sign in'
            )}
          </button>
        </div>
      </header>

      {/* Mobile expandable search bar */}
      {mobileSearchOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSearchQuery(searchInput);
            setNav('search');
            setMobileSearchOpen(false);
          }}
          className="sm:hidden sticky top-14 z-30 bg-[var(--surface-canvas)] border-b border-[var(--border-hairline)] px-3 py-2 flex items-center gap-2"
        >
          <input
            autoFocus
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search videos, creators, topics..."
            className="flex-1 rounded-lg border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-3 py-2 text-xs focus:outline-none"
          />
          <button
            type="submit"
            className="px-3 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
          >
            Go
          </button>
        </form>
      )}

      <div className="flex flex-1 min-h-0">
        {/* Desktop Collapsible Left Sidebar */}
        <aside
          className={`hidden lg:flex flex-col shrink-0 border-r border-[var(--border-hairline)] bg-[var(--surface-sidebar)] sticky top-16 h-[calc(100vh-4rem)] overflow-y-auto no-scrollbar transition-[width] duration-200 ${
            sidebarOpen ? 'w-[228px] px-3 py-3' : 'w-[68px] px-2 py-3 items-center'
          }`}
        >
          {navGroups.map((group, gi) => (
            <div
              key={gi}
              className={`${gi > 0 ? 'mt-3 pt-3 border-t border-[var(--border-hairline)]' : ''} space-y-0.5 w-full`}
            >
              {sidebarOpen && group.label && (
                <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  {group.label}
                </div>
              )}
              {group.items.map((item) => {
                const Icon = item.icon;
                const active = nav === item.id;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      setNav(item.id);
                      window.scrollTo({ top: 0 });
                    }}
                    title={item.label}
                    className={`w-full flex items-center gap-3 rounded-xl transition-colors text-[13px] ${
                      sidebarOpen ? 'px-3 py-2.5' : 'justify-center p-2.5'
                    } ${
                      active
                        ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon
                      className={`h-[17px] w-[17px] shrink-0 ${
                        active && item.id === 'shorts'
                          ? 'text-[#E50914]'
                          : active && item.id === 'trending'
                          ? 'text-[#EF4444]'
                          : ''
                      }`}
                    />
                    {sidebarOpen && (
                      <span className="flex-1 flex items-center justify-between truncate">
                        <span className="truncate">{item.label}</span>
                        {item.id === 'messages' && totalUnreadChats > 0 && (
                          <span className="px-1.5 py-0.5 rounded-full bg-[#E50914] text-white text-[9.5px] font-bold tabular-nums">
                            {totalUnreadChats}
                          </span>
                        )}
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          ))}

          {sidebarOpen && (
            <div className="mt-3 pt-3 border-t border-[var(--border-hairline)] space-y-0.5 w-full">
              <div className="px-3 pb-1.5 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                Explore More
              </div>
              {exploreItems.map((ex) => {
                const Icon = ex.icon;
                const active = ex.nav ? nav === ex.nav : nav === 'explore' && category === ex.category;
                const liveCount =
                  ex.nav === 'live' ? liveStreams.filter((s) => s.streamStatus === 'live').length : 0;
                return (
                  <button
                    key={ex.label}
                    onClick={() => {
                      if (ex.nav) setNav(ex.nav);
                      else {
                        setCategory(ex.category || 'All');
                        setNav('explore');
                      }
                      window.scrollTo({ top: 0 });
                    }}
                    className={`w-full flex items-center gap-3 rounded-xl px-3 py-2 transition-colors text-[13px] ${
                      active
                        ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] font-semibold'
                        : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                    }`}
                  >
                    <Icon className={`h-[16px] w-[16px] shrink-0 ${ex.nav === 'live' && liveCount > 0 ? 'text-[#E50914]' : ''}`} />
                    <span className="flex-1 flex items-center justify-between truncate">
                      <span className="truncate">{ex.label}</span>
                      {liveCount > 0 && (
                        <span className="inline-flex items-center gap-1 text-[10px] font-semibold tabular-nums text-[#EF4444]">
                          <span className="h-1.5 w-1.5 rounded-full bg-[#E50914] animate-pulse" />
                          {liveCount}
                        </span>
                      )}
                    </span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Bottom links: Settings, Help, Send Feedback (+ owner-only Admin) */}
          <div className="mt-auto pt-3 border-t border-[var(--border-hairline)] space-y-0.5 w-full">
            {bottomNavItems.map((item) => {
              const Icon = item.icon;
              const active = nav === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => {
                    setNav(item.id);
                    window.scrollTo({ top: 0 });
                  }}
                  title={item.label}
                  className={`w-full flex items-center gap-3 rounded-xl transition-colors text-[13px] ${
                    sidebarOpen ? 'px-3 py-2' : 'justify-center p-2.5'
                  } ${
                    active
                      ? 'bg-[var(--surface-hover)] text-[var(--text-primary)] font-semibold'
                      : 'text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Icon className="h-[16px] w-[16px] shrink-0" />
                  {sidebarOpen && <span className="truncate">{item.label}</span>}
                </button>
              );
            })}
            <button
              onClick={() => setFeedbackOpen(true)}
              title="Send Feedback"
              className={`w-full flex items-center gap-3 rounded-xl transition-colors text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)] hover:text-[var(--text-primary)] ${
                sidebarOpen ? 'px-3 py-2' : 'justify-center p-2.5'
              }`}
            >
              <MessageSquarePlus className="h-[16px] w-[16px] shrink-0" />
              {sidebarOpen && <span className="truncate">Send Feedback</span>}
            </button>
          </div>
        </aside>

        {/* Mobile Drawer */}
        {mobileMenuOpen && (
          <div className="fixed inset-0 z-50 lg:hidden flex">
            <div className="w-64 bg-[var(--surface-sidebar)] border-r border-[var(--border-hairline)] p-4 overflow-y-auto space-y-4">
              <div className="flex items-center justify-between pb-3 border-b border-[var(--border-hairline)]">
                <KinoformLogo size="sm" />
                <button onClick={() => setMobileMenuOpen(false)} aria-label="Close navigation">
                  <X className="h-4 w-4" />
                </button>
              </div>
              {navGroups.map((g, gi) => (
                <div key={gi} className="space-y-0.5">
                  {g.label && (
                    <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                      {g.label}
                    </div>
                  )}
                  {g.items.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.id}
                        onClick={() => {
                          setNav(item.id);
                          setMobileMenuOpen(false);
                        }}
                        className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] ${
                          nav === item.id ? 'bg-[var(--surface-hover)] font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                        }`}
                      >
                        <Icon className="h-4 w-4" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              ))}
              <div className="space-y-0.5 pt-2 border-t border-[var(--border-hairline)]">
                <div className="px-2.5 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-[var(--text-muted)]">
                  Explore More
                </div>
                {exploreItems.map((ex) => {
                  const Icon = ex.icon;
                  return (
                    <button
                      key={ex.label}
                      onClick={() => {
                        if (ex.nav) setNav(ex.nav);
                        else {
                          setCategory(ex.category || 'All');
                          setNav('explore');
                        }
                        setMobileMenuOpen(false);
                      }}
                      className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                    >
                      <Icon className="h-4 w-4" />
                      <span>{ex.label}</span>
                    </button>
                  );
                })}
              </div>
              <div className="space-y-0.5 pt-2 border-t border-[var(--border-hairline)]">
                {bottomNavItems.map((item) => {
                  const Icon = item.icon;
                  return (
                    <button
                      key={item.id}
                      onClick={() => {
                        setNav(item.id);
                        setMobileMenuOpen(false);
                      }}
                      className={`w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] ${
                        nav === item.id ? 'bg-[var(--surface-hover)] font-semibold text-[var(--text-primary)]' : 'text-[var(--text-secondary)]'
                      }`}
                    >
                      <Icon className="h-4 w-4" />
                      <span>{item.label}</span>
                    </button>
                  );
                })}
                <button
                  onClick={() => {
                    setMobileMenuOpen(false);
                    setFeedbackOpen(true);
                  }}
                  className="w-full flex items-center gap-3 px-2.5 py-2 rounded-xl text-[13px] text-[var(--text-secondary)] hover:bg-[var(--surface-subtle)]"
                >
                  <MessageSquarePlus className="h-4 w-4" />
                  <span>Send Feedback</span>
                </button>
              </div>
            </div>
            <div className="flex-1 bg-black/60" onClick={() => setMobileMenuOpen(false)} />
          </div>
        )}

        {/* Main Content Viewport */}
        <main className="flex-1 min-w-0 px-4 sm:px-6 lg:px-8 py-5 pb-24 lg:pb-12">
          {loading ? (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="space-y-3 animate-pulse">
                  <div className="aspect-video rounded-xl bg-[var(--surface-subtle)]" />
                  <div className="h-3 w-4/5 rounded bg-[var(--surface-subtle)]" />
                  <div className="h-3 w-1/2 rounded bg-[var(--surface-subtle)]" />
                </div>
              ))}
            </div>
          ) : (
            <>
              {(nav === 'home' || nav === 'explore') && (
                <div className="space-y-5">
                  {/* Category pill row */}
                  <div className="flex items-center gap-2 overflow-x-auto no-scrollbar pb-0.5">
                    {CATEGORIES.map((cat) => (
                      <button
                        key={cat}
                        onClick={() => {
                          if (cat === 'Live') {
                            setNav('live');
                            return;
                          }
                          setCategory(cat);
                        }}
                        className={`px-3.5 py-1.5 rounded-full text-xs whitespace-nowrap shrink-0 border transition-colors ${
                          category === cat
                            ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)] border-transparent font-semibold'
                            : 'bg-[var(--surface-elevated)] border-[var(--border-hairline)] text-[var(--text-secondary)] hover:bg-[var(--surface-hover)] hover:text-[var(--text-primary)]'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>

                  {/* Platform Announcements & Maintenance Mode */}
                  {algorithmConfig?.maintenanceMode && (
                    <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-4 py-3 text-xs flex items-center justify-between gap-3">
                      <div>
                        <span className="font-semibold">Scheduled maintenance</span> · Some uploads or background services may be temporarily paused.
                      </div>
                    </div>
                  )}
                  {announcements
                    .filter((a) => a.active && !dismissedAnnIds.includes(a.id))
                    .slice(0, 1)
                    .map((a) => (
                      <div
                        key={a.id}
                        className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-4 py-3 text-xs flex items-start justify-between gap-3"
                      >
                        <div>
                          <span className="font-semibold">{a.title}</span>
                          <span className="text-[var(--text-secondary)]"> · {a.message}</span>
                        </div>
                        <button
                          onClick={() => setDismissedAnnIds((p) => [...p, a.id])}
                          className="text-[var(--text-muted)] hover:text-[var(--text-primary)] shrink-0"
                          aria-label="Dismiss announcement"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}

                  {/* Desktop 2-Column Bento Dashboard Layout matching KINOFORM reference */}
                  {nav === 'home' ? (
                    <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_316px] 2xl:grid-cols-[minmax(0,1fr)_344px] gap-5 items-start">
                      {/* Left Main Column */}
                      <div className="space-y-6 min-w-0">
                        {/* Featured Hero Banner */}
                        {category === 'All' && (
                          <section className="relative overflow-hidden rounded-2xl border border-[var(--border-hairline)] bg-[#0E0E12] text-white min-h-[250px] sm:min-h-[285px] lg:min-h-[305px] flex items-end">
                            {featuredHero?.thumbnailUrl ? (
                              <img
                                src={featuredHero.thumbnailUrl}
                                alt={featuredHero.title}
                                referrerPolicy="no-referrer"
                                className="absolute inset-0 w-full h-full object-cover opacity-70 transition-opacity duration-500"
                              />
                            ) : (
                              <div
                                className="absolute inset-0"
                                style={{
                                  background:
                                    'radial-gradient(ellipse 65% 80% at 72% 38%, rgba(168, 85, 247, 0.28), transparent 65%), radial-gradient(ellipse 60% 70% at 88% 72%, rgba(229, 9, 20, 0.22), transparent 65%), radial-gradient(ellipse 80% 90% at 15% 20%, rgba(59, 130, 246, 0.16), transparent 60%), linear-gradient(135deg, #0D0D12 0%, #14121B 55%, #0A0A0D 100%)',
                                }}
                              />
                            )}
                            <div className="absolute inset-0 bg-gradient-to-r from-[#080808]/95 via-[#080808]/58 to-transparent" />
                            <div className="absolute inset-0 bg-gradient-to-t from-[#080808]/90 via-transparent to-[#080808]/20" />

                            {/* Top-right carousel indicators */}
                            {heroSlides.length > 1 && (
                              <div className="absolute top-4 right-5 z-10 flex items-center gap-1.5">
                                {heroSlides.map((slide, idx) => (
                                  <button
                                    key={slide.id}
                                    onClick={() => setHeroIndex(idx)}
                                    aria-label={`Show featured video ${idx + 1}`}
                                    className={`h-2 rounded-full transition-all ${
                                      idx === heroIndex % heroSlides.length
                                        ? 'w-5 bg-white'
                                        : 'w-2 bg-white/35 hover:bg-white/60'
                                    }`}
                                  />
                                ))}
                              </div>
                            )}

                            {/* Bottom-left content */}
                            <div className="relative z-10 w-full p-6 sm:p-8 flex flex-col justify-end max-w-xl space-y-3">
                              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#C084FC]">
                                <Crown className="h-3.5 w-3.5 fill-current" />
                                <span>{featuredHero ? 'Premium' : 'Featured'}</span>
                              </div>
                              <h1 className="text-2xl sm:text-[34px] font-bold tracking-[-0.03em] leading-[1.08] text-white">
                                {featuredHero ? featuredHero.title : 'The Next Chapter Begins...'}
                              </h1>
                              <p className="text-xs sm:text-sm text-neutral-300 line-clamp-2 leading-relaxed">
                                {featuredHero
                                  ? featuredHero.description
                                  : 'Stream videos, Shorts, and live broadcasts.'}
                              </p>
                              <div className="flex flex-wrap items-center gap-2.5 pt-1.5">
                                {featuredHero ? (
                                  <>
                                    <button
                                      onClick={() => openVideo(featuredHero)}
                                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#080808] text-xs font-bold hover:bg-neutral-200 transition-colors"
                                    >
                                      <Play className="h-3.5 w-3.5 fill-current" /> Play Now
                                    </button>
                                    <button
                                      onClick={() => toggleWatchLater(featuredHero.id)}
                                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 border border-white/20 text-white text-xs font-medium hover:bg-white/20 backdrop-blur-sm transition-colors"
                                    >
                                      <Clock className="h-3.5 w-3.5" />
                                      {watchLater.includes(featuredHero.id) ? 'Saved' : 'Watch Later'}
                                    </button>
                                  </>
                                ) : (
                                  <>
                                    <button
                                      onClick={() => (profile ? setNav('upload') : setAuthOpen(true))}
                                      className="inline-flex items-center gap-2 px-5 py-2.5 rounded-full bg-white text-[#080808] text-xs font-bold hover:bg-neutral-200 transition-colors"
                                    >
                                      <Upload className="h-3.5 w-3.5" /> Upload Video
                                    </button>
                                    <button
                                      onClick={() => setNav('live')}
                                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-white/10 border border-white/20 text-white text-xs font-medium hover:bg-white/20 backdrop-blur-sm transition-colors"
                                    >
                                      <Radio className="h-3.5 w-3.5 text-[#EF4444]" /> Go Live
                                    </button>
                                  </>
                                )}
                              </div>
                            </div>

                            {/* Bottom-right duration badge */}
                            {featuredHero && featuredHero.durationSeconds > 0 && (
                              <span className="absolute bottom-4 right-5 z-10 rounded-md bg-black/80 border border-white/10 px-2 py-0.5 text-[11px] font-mono text-white tabular-nums">
                                {formatDuration(featuredHero.durationSeconds)}
                              </span>
                            )}
                          </section>
                        )}

                        {/* Compact Stories Strip directly underneath Hero */}
                        {category === 'All' && (
                          <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] px-4 py-3">
                            <StoriesBar
                              stories={visibleStories}
                              profile={profile}
                              savedSounds={savedSounds}
                              onSavedSoundsChange={setSavedSounds}
                              onStoryCreated={(st) => {
                                setStories((prev) => (prev.some((s) => s.id === st.id) ? prev : [st, ...prev]));
                                showToast('Story shared');
                              }}
                              onStoryDeleted={(id) => setStories((prev) => prev.filter((s) => s.id !== id))}
                              onReplyToAuthor={(st, text) =>
                                openDirectChat(st.authorName, st.authorHandle, st.ownerId, st.authorAvatar, `Story reply: ${text}`)
                              }
                            />
                          </section>
                        )}

                        {/* Live Now Rail — real active broadcasts */}
                        {liveStreams.some((s) => s.streamStatus === 'live') && (
                          <section className="space-y-3.5">
                            <div className="flex items-center justify-between">
                              <h2 className="text-[17px] font-bold tracking-tight flex items-center gap-2">
                                <span className="h-2 w-2 rounded-full bg-[#E50914] animate-pulse" />
                                Live Now
                              </h2>
                              <button
                                onClick={() => setNav('live')}
                                className="inline-flex items-center gap-0.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                See all <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                              {liveStreams
                                .filter((s) => s.streamStatus === 'live')
                                .map((s) => (
                                  <button
                                    key={s.id}
                                    onClick={() => {
                                      setActiveLiveId(s.id);
                                      setNav('live');
                                    }}
                                    className="group text-left space-y-2"
                                  >
                                    <div className="relative aspect-video rounded-xl overflow-hidden bg-[#151515] border border-[var(--border-hairline)]">
                                      {s.thumbnailUrl ? (
                                        <img
                                          src={s.thumbnailUrl}
                                          alt={s.title}
                                          className="w-full h-full object-cover group-hover:scale-[1.03] transition-transform duration-300"
                                        />
                                      ) : (
                                        <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-[#1C1414] to-[#0E0E10] text-[#EF4444]">
                                          <Radio className="h-6 w-6 animate-pulse" />
                                        </div>
                                      )}
                                      <div className="absolute top-2 left-2 flex items-center gap-1 px-1.5 py-0.5 rounded bg-[#E50914] text-[9.5px] font-bold tracking-wider text-white">
                                        <span className="h-1.5 w-1.5 rounded-full bg-white animate-pulse" /> LIVE
                                      </div>
                                      <div className="absolute bottom-2 right-2 px-1.5 py-0.5 rounded bg-black/80 text-[10px] text-white tabular-nums">
                                        {Math.max(1, s.viewerCount || 1)} watching
                                      </div>
                                    </div>
                                    <div>
                                      <h3 className="text-[13px] font-semibold line-clamp-1 group-hover:text-white">{s.title}</h3>
                                      <p className="text-[11.5px] text-[var(--text-muted)] mt-0.5">{s.channelName}</p>
                                    </div>
                                  </button>
                                ))}
                            </div>
                          </section>
                        )}

                        {/* Trending Now (4-column row matching reference) */}
                        {category === 'All' && (
                          <section className="space-y-3.5">
                            <div className="flex items-center justify-between">
                              <h2 className="text-[17px] font-bold tracking-tight flex items-center gap-2">
                                <Flame className="h-4 w-4 text-[#EF4444] fill-[#EF4444]" />
                                Trending Now
                              </h2>
                              <button
                                onClick={() => setNav('trending')}
                                className="inline-flex items-center gap-0.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                              >
                                See all <ChevronRight className="h-3.5 w-3.5" />
                              </button>
                            </div>
                            {renderVideoGrid(
                              trendingVideos.slice(0, 4),
                              'No trending videos yet. Upload your first real video to start the feed.',
                              publicVideos.length === 0
                            )}
                          </section>
                        )}

                        {/* Recommended for you */}
                        <section className="space-y-3.5">
                          <div className="flex items-center justify-between">
                            <h2 className="text-[17px] font-bold tracking-tight flex items-center gap-2">
                              <span className="h-5 w-5 rounded-full bg-purple-500/15 text-[#A855F7] inline-flex items-center justify-center">
                                <Play className="h-2.5 w-2.5 fill-current ml-0.5" />
                              </span>
                              {category === 'All' ? 'Recommended for you' : category}
                            </h2>
                            <button
                              onClick={() => setNav('explore')}
                              className="inline-flex items-center gap-0.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              See all <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          {renderVideoGrid(
                            category === 'All' ? recommendedVideos.slice(0, 8) : recommendedVideos,
                            category === 'All'
                              ? 'No videos are available yet. Upload a real video to populate recommendations.'
                              : `No videos found in "${category}" yet.`,
                            publicVideos.length === 0
                          )}
                        </section>

                        {/* Native Home Feed Ad Slot (only renders when admin has an active campaign) */}
                        {!feedAdDismissed && (
                          <AdSlot
                            placement="home_feed"
                            category={category}
                            onDismiss={() => setFeedAdDismissed(true)}
                          />
                        )}

                        {/* Continue watching */}
                        {watchHistory.length > 0 && category === 'All' && (
                          <section className="space-y-3.5 pt-4 border-t border-[var(--border-hairline)]">
                            <h2 className="text-[17px] font-bold tracking-tight">Continue watching</h2>
                            {renderVideoGrid(
                              watchHistory
                                .map((h) => publicVideos.find((v) => v.id === h.videoId))
                                .filter(Boolean) as Video[],
                              'Start watching to resume here.'
                            )}
                          </section>
                        )}
                      </div>

                      {/* Right Side Rail: Shorts + You might also like + KINOFORM Promo Card */}
                      <aside className="space-y-5 min-w-0">
                        {/* Shorts Panel */}
                        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-3.5 space-y-3">
                          <div className="flex items-center justify-between">
                            <h2 className="text-[15px] font-bold tracking-tight flex items-center gap-1.5">
                              <span className="h-5 w-5 rounded-md bg-[#E50914] text-white inline-flex items-center justify-center">
                                <Zap className="h-3 w-3 fill-current" />
                              </span>
                              Shorts
                            </h2>
                            <button
                              onClick={() => {
                                setActiveShortId(null);
                                setNav('shorts');
                              }}
                              className="inline-flex items-center gap-0.5 text-[11.5px] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                            >
                              See all <ChevronRight className="h-3.5 w-3.5" />
                            </button>
                          </div>

                          <div className="grid grid-cols-3 gap-2">
                            {shorts.length > 0
                              ? shorts.slice(0, 3).map((s) => (
                                  <button
                                    key={s.id}
                                    onClick={() => {
                                      setActiveShortId(s.id);
                                      setNav('shorts');
                                    }}
                                    className="group relative aspect-[9/16] rounded-xl overflow-hidden bg-[#1C1C1F] border border-[var(--border-hairline)] text-left"
                                  >
                                    {s.thumbnailUrl ? (
                                      <img
                                        src={s.thumbnailUrl}
                                        alt={s.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                                      />
                                    ) : (
                                      <div className="w-full h-full bg-gradient-to-br from-[#231926] to-[#121215]" />
                                    )}
                                    <div className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/90 via-black/35 to-transparent" />
                                    <div className="absolute inset-x-1.5 bottom-1.5 flex items-center justify-between gap-1 text-[10px] font-medium text-white tabular-nums">
                                      <span className="truncate">{formatCompact(s.viewCount || 0)} views</span>
                                      <MoreVertical className="h-3 w-3 shrink-0 opacity-80" />
                                    </div>
                                  </button>
                                ))
                              : Array.from({ length: 3 }).map((_, idx) => (
                                  <button
                                    key={idx}
                                    onClick={() => (profile ? setNav('upload') : setAuthOpen(true))}
                                    className="group relative aspect-[9/16] rounded-xl overflow-hidden bg-[#1C1C1F] border border-dashed border-[var(--border-hairline)] hover:border-purple-500/50 flex flex-col items-center justify-center p-2 text-center gap-1.5 transition-colors"
                                  >
                                    <Plus className="h-4 w-4 text-[var(--text-muted)] group-hover:text-white" />
                                    <span className="text-[10px] text-[var(--text-muted)] group-hover:text-neutral-200 leading-tight">
                                      Add Short
                                    </span>
                                  </button>
                                ))}
                          </div>
                        </section>

                        {/* You might also like */}
                        <section className="rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-3.5 space-y-3">
                          <h2 className="text-[15px] font-bold tracking-tight">You might also like</h2>
                          {sideSuggestions.length > 0 ? (
                            <div className="space-y-3">
                              {sideSuggestions.map((v) => (
                                <div key={v.id} className="group flex items-start gap-2.5 min-w-0">
                                  <button
                                    onClick={() => openVideo(v)}
                                    className="relative w-[108px] aspect-video rounded-lg overflow-hidden bg-[#1C1C1F] border border-[var(--border-hairline)] shrink-0"
                                  >
                                    {v.thumbnailUrl ? (
                                      <img
                                        src={v.thumbnailUrl}
                                        alt={v.title}
                                        referrerPolicy="no-referrer"
                                        className="w-full h-full object-cover group-hover:scale-[1.04] transition-transform duration-300"
                                      />
                                    ) : (
                                      <div className="w-full h-full bg-[#1C1C20]" />
                                    )}
                                    <span className="absolute bottom-1 right-1 rounded bg-black/80 px-1 py-0.5 text-[9.5px] font-mono text-white tabular-nums">
                                      {formatDuration(v.durationSeconds)}
                                    </span>
                                  </button>
                                  <div className="min-w-0 flex-1">
                                    <button
                                      onClick={() => openVideo(v)}
                                      className="block text-left w-full"
                                    >
                                      <h3 className="text-[12px] font-semibold leading-snug line-clamp-2 text-[var(--text-primary)] group-hover:text-white">
                                        {v.title}
                                      </h3>
                                    </button>
                                    <div className="mt-1 flex items-center gap-1 text-[10.5px] text-[var(--text-secondary)]">
                                      <span className="truncate">{v.channelName}</span>
                                      {v.channelVerified && (
                                        <BadgeCheck className="h-3 w-3 shrink-0 text-[var(--text-muted)]" />
                                      )}
                                    </div>
                                    <div className="text-[10px] text-[var(--text-muted)] tabular-nums truncate">
                                      {formatViews(v.viewCount)} · {formatRelativeDate(v.createdAt)}
                                    </div>
                                  </div>
                                </div>
                              ))}
                            </div>
                          ) : (
                            <p className="text-xs text-[var(--text-muted)] leading-relaxed py-2">
                              Fresh recommendations appear here as soon as creators publish videos.
                            </p>
                          )}
                        </section>

                        {/* Algorithm-Ranked Follow & Direct Chat Suggestions */}
                        <FollowSuggestions
                          title="Suggested for you"
                          suggestions={suggestions}
                          following={following}
                          onToggleFollow={toggleFollow}
                          onMessage={(s) => openDirectChat(s.displayName, s.handle, s.id, s.avatarUrl)}
                          onOpenChannel={openChannel}
                          maxItems={5}
                        />

                        {/* KINOFORM Promo Card */}
                        <section className="kino-promo-surface rounded-2xl border border-[var(--border-hairline)] p-6 text-center space-y-3">
                          <div className="flex justify-center">
                            <KinoformLogo size="md" />
                          </div>
                          <div className="space-y-1">
                            <h3 className="text-[14px] font-bold text-white tracking-tight">
                              Create. Share. Explore.
                            </h3>
                            <p className="text-xs text-neutral-400 leading-relaxed">
                              Stream, publish, and go live everywhere.
                            </p>
                          </div>
                          <div className="pt-1">
                            <button
                              onClick={() => {
                                if (!profile) {
                                  setAuthOpen(true);
                                } else {
                                  setNav('channel');
                                }
                              }}
                              className="inline-flex items-center gap-1.5 px-5 py-2.5 rounded-full bg-white text-[#080808] text-xs font-bold hover:bg-neutral-200 transition-colors"
                            >
                              <span>{profile ? 'Open Channel' : 'Create Channel'}</span>
                              <ArrowRight className="h-3.5 w-3.5" />
                            </button>
                          </div>
                        </section>
                      </aside>
                    </div>
                  ) : (
                    /* Explore View */
                    <section className="space-y-4">
                      <div className="flex items-baseline justify-between">
                        <h2 className="text-lg font-bold tracking-tight">
                          {category === 'All' ? 'Explore catalogue' : category}
                        </h2>
                        <button
                          onClick={() => setNav('trending')}
                          className="inline-flex items-center gap-0.5 text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                        >
                          Trending <ChevronRight className="h-3.5 w-3.5" />
                        </button>
                      </div>
                      {renderVideoGrid(
                        recommendedVideos,
                        'No videos are available yet. Upload a real video to populate the catalogue.',
                        publicVideos.length === 0
                      )}
                    </section>
                  )}
                </div>
              )}

              {nav === 'trending' && (
                <div className="space-y-5">
                  <h1 className="text-2xl font-semibold tracking-tight">Trending</h1>
                  {renderVideoGrid(
                    [...publicVideos].sort((a, b) => {
                      const vel = (v: Video) => {
                        const ageHours = Math.max(0.1, (Date.now() - new Date(v.createdAt).getTime()) / 3600000);
                        const windowHrs = algorithmConfig?.trendingWindowHours || 48;
                        const factor = ageHours <= windowHrs ? 1.35 : 0.75;
                        return ((v.viewCount + v.likeCount * 4 + v.commentCount * 6 + 1) / Math.pow(ageHours + 2, 1.2)) * factor;
                      };
                      return vel(b) - vel(a);
                    }),
                    'No trending videos available yet.',
                    publicVideos.length === 0
                  )}
                </div>
              )}

              {nav === 'subscriptions' && (
                <div className="space-y-5">
                  <h1 className="text-2xl font-semibold tracking-tight">Subscriptions</h1>
                  {renderVideoGrid(
                    publicVideos.filter((v) => subscriptions.includes(v.channelId)),
                    'Subscribe to creators to build your personal feed.'
                  )}
                </div>
              )}

              {nav === 'history' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-semibold tracking-tight">Watch history</h1>
                    {watchHistory.length > 0 && (
                      <button
                        onClick={async () => {
                          await fetch('/api/history', { method: 'DELETE' });
                          setWatchHistory([]);
                        }}
                        className="text-xs text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                  {renderVideoGrid(
                    watchHistory
                      .map((h) => videos.find((v) => v.id === h.videoId))
                      .filter(Boolean) as Video[],
                    'Your viewing history is empty.'
                  )}
                </div>
              )}

              {nav === 'watch-later' && (
                <div className="space-y-5">
                  <h1 className="text-2xl font-semibold tracking-tight">Watch Later</h1>
                  {renderVideoGrid(
                    videos.filter((v) => watchLater.includes(v.id)),
                    'Save videos from the three-dot menu to watch them later.'
                  )}
                </div>
              )}

              {nav === 'liked' && (
                <div className="space-y-5">
                  <h1 className="text-2xl font-semibold tracking-tight">Liked videos</h1>
                  {renderVideoGrid(
                    videos.filter((v) => reactions[`video:${v.id}`] === 'like'),
                    'Videos you like will appear here.'
                  )}
                </div>
              )}

              {nav === 'your-videos' && (
                <div className="space-y-5">
                  <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-semibold tracking-tight">Your videos</h1>
                    <button
                      onClick={() => setNav('upload')}
                      className="px-4 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
                    >
                      Upload new
                    </button>
                  </div>
                  {renderVideoGrid(videos, 'No uploads yet.')}
                </div>
              )}

              {nav === 'playlists' && (
                <div className="space-y-6">
                  <div className="flex items-center justify-between">
                    <h1 className="text-2xl font-semibold tracking-tight">Playlists</h1>
                    <button
                      onClick={() => {
                        setEditingPlaylist(null);
                        setNewPlaylistTitle('');
                        setNewPlaylistDesc('');
                        setNewPlaylistVisibility('public');
                        setCreatePlaylistOpen(true);
                      }}
                      className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
                    >
                      <Plus className="h-3.5 w-3.5" /> New playlist
                    </button>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-5">
                    {playlists.map((pl) => {
                      const firstVideo = pl.videoIds.map((vid) => videos.find((x) => x.id === vid)).find(Boolean);
                      return (
                        <div key={pl.id} className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-3">
                          <div className="flex items-start justify-between gap-2">
                            <div className="min-w-0">
                              <div className="text-[11px] text-[var(--text-muted)] capitalize tabular-nums">
                                {pl.visibility} · {pl.videoIds.length} videos
                              </div>
                              <h3 className="text-base font-semibold mt-0.5 truncate">{pl.title}</h3>
                              {pl.description && (
                                <p className="text-xs text-[var(--text-secondary)] mt-1 line-clamp-2">{pl.description}</p>
                              )}
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              <button
                                onClick={() => {
                                  setEditingPlaylist(pl);
                                  setNewPlaylistTitle(pl.title);
                                  setNewPlaylistDesc(pl.description || '');
                                  setNewPlaylistVisibility(pl.visibility);
                                  setCreatePlaylistOpen(true);
                                }}
                                className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)]"
                                aria-label="Edit playlist"
                              >
                                <Pencil className="h-3.5 w-3.5" />
                              </button>
                              <button
                                onClick={async () => {
                                  await fetch(`/api/playlists/${pl.id}`, { method: 'DELETE' });
                                  setPlaylists((prev) => prev.filter((x) => x.id !== pl.id));
                                  showToast('Playlist deleted');
                                }}
                                className="p-1.5 rounded hover:bg-[var(--surface-hover)] text-[var(--text-muted)]"
                                aria-label="Delete playlist"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>
                          {firstVideo && (
                            <button
                              onClick={() => openVideo(firstVideo)}
                              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] text-xs font-medium hover:bg-[var(--surface-hover)]"
                            >
                              <Play className="h-3 w-3 fill-current" /> Play all
                            </button>
                          )}
                          <div className="space-y-1.5 text-xs pt-2 border-t border-[var(--border-hairline)]">
                            {pl.videoIds.map((vid) => {
                              const v = videos.find((x) => x.id === vid);
                              if (!v) return null;
                              return (
                                <div key={vid} className="flex items-center justify-between gap-2 group">
                                  <button
                                    onClick={() => openVideo(v)}
                                    className="truncate text-left text-[var(--text-secondary)] hover:text-[var(--text-primary)] hover:underline"
                                  >
                                    {v.title}
                                  </button>
                                  <button
                                    onClick={async () => {
                                      const res = await fetch(`/api/playlists/${pl.id}/videos/${vid}`, { method: 'DELETE' });
                                      if (res.ok) {
                                        const updated = await res.json();
                                        setPlaylists((prev) => prev.map((x) => (x.id === pl.id ? updated : x)));
                                      }
                                    }}
                                    className="opacity-0 group-hover:opacity-100 text-[var(--text-muted)] hover:text-[var(--text-primary)] p-0.5 shrink-0"
                                    aria-label="Remove from playlist"
                                  >
                                    <X className="h-3 w-3" />
                                  </button>
                                </div>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {nav === 'search' && (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <h1 className="text-lg font-semibold">
                      Results for “{searchQuery || 'All'}”
                    </h1>
                    <div className="flex items-center gap-2 text-xs">
                      {(['relevance', 'latest', 'views'] as const).map((s) => (
                        <button
                          key={s}
                          onClick={() => setSearchSort(s)}
                          className={`px-3 py-1.5 rounded-lg capitalize ${
                            searchSort === s ? 'bg-[var(--accent-solid)] text-[var(--accent-foreground)]' : 'bg-[var(--surface-subtle)]'
                          }`}
                        >
                          {s}
                        </button>
                      ))}
                    </div>
                  </div>
                  {renderVideoGrid(searchResults, 'No videos matched your search query.')}
                </div>
              )}

              {nav === 'watch' && !activeVideo && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] py-16 px-6 text-center space-y-4">
                  <h2 className="text-base font-semibold">No videos available</h2>
                  <p className="text-sm text-[var(--text-muted)]">Upload a video to begin watching and testing the player.</p>
                  <button
                    onClick={() => setNav('upload')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload video
                  </button>
                </div>
              )}

              {nav === 'watch' && activeVideo && (
                <WatchView
                  video={activeVideo}
                  channel={channels.find((c) => c.id === activeVideo.channelId)}
                  related={publicVideos.filter((v) => v.id !== activeVideo.id)}
                  comments={comments}
                  commentLikes={commentLikes}
                  subscribed={subscriptions.includes(activeVideo.channelId)}
                  reaction={reactions[`video:${activeVideo.id}`]}
                  inWatchLater={watchLater.includes(activeVideo.id)}
                  resumePosition={
                    watchHistory.find((h) => h.videoId === activeVideo.id)?.progressSeconds || 0
                  }
                  autoplay={settings.autoplay}
                  captionsEnabled={settings.captionsEnabled}
                  onSelectVideo={openVideo}
                  onSearchTag={(tag) => {
                    setSearchInput(tag);
                    setSearchQuery(tag);
                    setNav('search');
                  }}
                  onOpenChannel={openChannel}
                  onToggleSubscribe={toggleSubscribe}
                  onReact={(r) => handleReact('video', activeVideo.id, r)}
                  onToggleWatchLater={toggleWatchLater}
                  onAddToPlaylist={(v) => setPlaylistModalVideo(v)}
                  onShare={handleShare}
                  onProgress={(s, d) => handleProgress(activeVideo.id, s, d)}
                  onAddComment={(body, parentId) => handleAddComment('video', activeVideo.id, body, parentId)}
                  onMutateComment={async (id, patch) => {
                    const res = await fetch(`/api/comments/${id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(patch),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setComments((prev) => prev.map((c) => (c.id === id ? data.comment : c)));
                      setCommentLikes(data.commentLikes);
                    }
                  }}
                  onDeleteComment={async (id) => {
                    await fetch(`/api/comments/${id}`, { method: 'DELETE' });
                    setComments((prev) => prev.filter((c) => c.id !== id));
                  }}
                  onReport={(type, id) => setReportTarget({ type, id })}
                  onOpenMiniPlayer={() => {
                    setMiniPlayerVideo(activeVideo);
                    setNav('home');
                  }}
                  onHideVideo={(id) => setHiddenVideos((p) => [...p, id])}
                  onHideChannel={(cid) => setHiddenChannels((p) => [...p, cid])}
                />
              )}

              {nav === 'shorts' && (
                <ShortsView
                  shorts={shorts}
                  comments={comments}
                  subscriptions={subscriptions}
                  reactions={reactions}
                  initialShortId={activeShortId}
                  onReact={(id, r) => handleReact('short', id, r)}
                  onToggleSubscribe={toggleSubscribe}
                  onOpenChannel={openChannel}
                  onAddComment={(id, body) => handleAddComment('short', id, body)}
                  onDeleteComment={async (id) => {
                    await fetch(`/api/comments/${id}`, { method: 'DELETE' });
                    setComments((prev) => prev.filter((c) => c.id !== id));
                  }}
                  onReportComment={(id) => setReportTarget({ type: 'comment', id })}
                  onShare={handleShare}
                  onCreateShort={async (payload) => {
                    const res = await fetch('/api/shorts', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(payload),
                    });
                    if (res.ok) {
                      const created = await res.json();
                      setShorts((prev) => [created, ...prev]);
                      showToast('Short published');
                    }
                  }}
                />
              )}

              {nav === 'channel' && !activeChannel && (
                <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] py-16 px-6 text-center space-y-4">
                  <h2 className="text-base font-semibold">No channel yet</h2>
                  <p className="text-sm text-[var(--text-muted)]">
                    Upload your first video to automatically create your creator channel.
                  </p>
                  <button
                    onClick={() => setNav('upload')}
                    className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
                  >
                    <Upload className="h-3.5 w-3.5" /> Upload video
                  </button>
                </div>
              )}

              {nav === 'channel' && activeChannel && (
                <ChannelView
                  channel={activeChannel}
                  videos={publicVideos}
                  shorts={shorts}
                  playlists={playlists}
                  posts={communityPosts}
                  liveStreams={liveStreams}
                  subscribed={subscriptions.includes(activeChannel.id)}
                  postLikes={postLikes}
                  pollVotes={pollVotes}
                  onToggleSubscribe={toggleSubscribe}
                  onPlayVideo={openVideo}
                  onOpenShorts={(sid) => {
                    setActiveShortId(sid || null);
                    setNav('shorts');
                  }}
                  onOpenLive={() => setNav('live')}
                  onToggleWatchLater={toggleWatchLater}
                  onAddToPlaylist={(v) => setPlaylistModalVideo(v)}
                  onShare={handleShare}
                  onUpdateChannel={async (id, patch) => {
                    const res = await fetch(`/api/channels/${id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(patch),
                    });
                    if (res.ok) {
                      const updated = await res.json();
                      setChannels((prev) => prev.map((c) => (c.id === id ? updated : c)));
                      setVideos((prev) =>
                        prev.map((v) =>
                          v.channelId === id
                            ? { ...v, channelName: updated.name, channelHandle: updated.handle, channelAvatar: updated.avatarUrl }
                            : v
                        )
                      );
                      setShorts((prev) =>
                        prev.map((s) =>
                          s.channelId === id
                            ? { ...s, channelName: updated.name, channelAvatar: updated.avatarUrl }
                            : s
                        )
                      );
                      setLiveStreams((prev) =>
                        prev.map((l) =>
                          l.channelId === id
                            ? { ...l, channelName: updated.name, channelAvatar: updated.avatarUrl }
                            : l
                        )
                      );
                      setCommunityPosts((prev) =>
                        prev.map((p) =>
                          p.channelId === id
                            ? { ...p, channelName: updated.name, channelAvatar: updated.avatarUrl }
                            : p
                        )
                      );
                      if (profile && updated.ownerId === profile.id) {
                        setProfile((prev) =>
                          prev
                            ? {
                                ...prev,
                                avatarUrl: updated.avatarUrl ?? prev.avatarUrl,
                                bannerUrl: updated.bannerUrl ?? prev.bannerUrl,
                              }
                            : prev
                        );
                      }
                      showToast('Channel updated');
                    } else {
                      showToast('Could not update channel');
                    }
                  }}
                  onLikePost={async (postId) => {
                    const res = await fetch(`/api/community/${postId}/like`, { method: 'POST' });
                    if (res.ok) {
                      const data = await res.json();
                      setCommunityPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
                      setPostLikes(data.postLikes);
                    }
                  }}
                  onVotePoll={async (postId, optionId) => {
                    const res = await fetch(`/api/community/${postId}/vote`, {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({ optionId }),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setCommunityPosts((prev) => prev.map((p) => (p.id === postId ? data.post : p)));
                      setPollVotes(data.pollVotes);
                    }
                  }}
                  onCreatePost={async (payload) => {
                    const res = await fetch('/api/community', {
                      method: 'POST',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify({
                        ...payload,
                        channelName: activeChannel.name,
                        channelAvatar: activeChannel.avatarUrl,
                      }),
                    });
                    if (res.ok) {
                      const created = await res.json();
                      setCommunityPosts((prev) => [created, ...prev]);
                      showToast('Community post published');
                    }
                  }}
                  onDeletePost={async (postId) => {
                    await fetch(`/api/community/${postId}`, { method: 'DELETE' });
                    setCommunityPosts((prev) => prev.filter((p) => p.id !== postId));
                    showToast('Post deleted');
                  }}
                  onHideVideo={(id) => setHiddenVideos((p) => [...p, id])}
                  onHideChannel={(cid) => setHiddenChannels((p) => [...p, cid])}
                />
              )}

              {nav === 'feed' && (
                <SocialFeedView
                  posts={socialPosts}
                  stories={visibleStories}
                  profile={profile}
                  following={following}
                  suggestions={suggestions}
                  savedSounds={savedSounds}
                  onSavedSoundsChange={setSavedSounds}
                  onToggleFollow={toggleFollow}
                  onPostCreated={(p) => {
                    setSocialPosts((prev) => (prev.some((x) => x.id === p.id) ? prev : [p, ...prev]));
                    showToast('Post published');
                  }}
                  onPostUpdated={(p) => setSocialPosts((prev) => prev.map((x) => (x.id === p.id ? p : x)))}
                  onPostDeleted={(id) => {
                    setSocialPosts((prev) => prev.filter((x) => x.id !== id));
                    showToast('Post removed');
                  }}
                  onStoryCreated={(st) => {
                    setStories((prev) => (prev.some((s) => s.id === st.id) ? prev : [st, ...prev]));
                    showToast('Story shared');
                  }}
                  onStoryDeleted={(id) => setStories((prev) => prev.filter((s) => s.id !== id))}
                  onMessageUser={openDirectChat}
                />
              )}

              {nav === 'messages' && (
                <MessagesView
                  conversations={conversations}
                  channels={channels}
                  profile={profile}
                  suggestions={suggestions}
                  following={following}
                  onToggleFollow={toggleFollow}
                  initialConversationId={activeConvId}
                  onConversationsChange={setConversations}
                />
              )}

              {nav === 'sounds' && (
                <SoundLibrary
                  mode="page"
                  savedSounds={savedSounds}
                  onSavedSoundsChange={setSavedSounds}
                />
              )}

              {nav === 'upload' && (
                <UploadView
                  profile={profile}
                  savedSounds={savedSounds}
                  onSavedSoundsChange={setSavedSounds}
                  onCancel={() => setNav('home')}
                  onPublished={(video) => {
                    setVideos((prev) => [video, ...prev]);
                    showToast('Video published');
                    openVideo(video);
                  }}
                  onShortPublished={(s) => {
                    setShorts((prev) => (prev.some((x) => x.id === s.id) ? prev : [s, ...prev]));
                    showToast('Short published');
                    setNav('shorts');
                  }}
                />
              )}

              {nav === 'live' && (
                <LiveView
                  streams={liveStreams}
                  initialMessages={liveChatMessages}
                  profile={profile}
                  accessToken={supabaseToken}
                  following={following}
                  initialStreamId={activeLiveId}
                  onRequireAuth={() => setAuthOpen(true)}
                  onToggleFollow={toggleFollow}
                  onCreateStream={async (payload) => {
                    if (!supabaseToken) {
                      setAuthOpen(true);
                      return null;
                    }
                    const res = await fetch('/api/live', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${supabaseToken}`,
                      },
                      body: JSON.stringify(payload),
                    });
                    if (res.ok) {
                      const created: LiveStream = await res.json();
                      setLiveStreams((prev) => (prev.some((s) => s.id === created.id) ? prev : [created, ...prev]));
                      setActiveLiveId(created.id);
                      showToast(
                        payload.visibility === 'private'
                          ? 'Private live stream started'
                          : 'You are live — visible to everyone'
                      );
                      return created;
                    }
                    const err = await res.json().catch(() => ({}));
                    showToast(err.error || 'Could not start live stream');
                    return null;
                  }}
                  onUpdateStream={async (id, patch) => {
                    if (!supabaseToken) return;
                    const res = await fetch(`/api/live/${id}`, {
                      method: 'PATCH',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${supabaseToken}`,
                      },
                      body: JSON.stringify(patch),
                    });
                    if (res.ok) {
                      const updated = await res.json();
                      setLiveStreams((prev) => prev.map((s) => (s.id === id ? updated : s)));
                      showToast('Stream updated');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      showToast(err.error || 'Only the host can update this stream');
                    }
                  }}
                  onEndStream={async (id) => {
                    if (!supabaseToken) return;
                    const res = await fetch(`/api/live/${id}/end`, {
                      method: 'POST',
                      headers: { Authorization: `Bearer ${supabaseToken}` },
                    });
                    if (res.ok) {
                      const data = await res.json();
                      const updated = data.stream || { streamStatus: 'ended' };
                      setLiveStreams((prev) => prev.map((s) => (s.id === id ? { ...s, ...updated } : s)));
                      showToast('Live broadcast ended');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      showToast(err.error || 'Only the host can end this stream');
                    }
                  }}
                  onDeleteStream={async (id) => {
                    if (!supabaseToken) return;
                    const res = await fetch(`/api/live/${id}`, {
                      method: 'DELETE',
                      headers: { Authorization: `Bearer ${supabaseToken}` },
                    });
                    if (res.ok) {
                      setLiveStreams((prev) => prev.filter((s) => s.id !== id));
                      if (activeLiveId === id) setActiveLiveId(null);
                      showToast('Stream removed');
                    } else {
                      const err = await res.json().catch(() => ({}));
                      showToast(err.error || 'Only the host can remove this stream');
                    }
                  }}
                  onLikeStream={async (id) => {
                    if (!supabaseToken) {
                      setAuthOpen(true);
                      return;
                    }
                    const res = await fetch(`/api/live/${id}/like`, {
                      method: 'POST',
                      headers: { Authorization: `Bearer ${supabaseToken}` },
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setLiveStreams((prev) =>
                        prev.map((s) =>
                          s.id === id ? { ...s, likeCount: data.likeCount, likedBy: data.likedBy } : s
                        )
                      );
                    }
                  }}
                  onReportMessage={(id) => setReportTarget({ type: 'message', id })}
                  onReportStream={(id) => setReportTarget({ type: 'video', id })}
                />
              )}

              {nav === 'studio' && (
                <StudioView
                  videos={videos}
                  comments={comments}
                  analytics={analytics}
                  channel={channels[0]}
                  onGoUpload={() => setNav('upload')}
                  onUpdateVideo={async (id, patch) => {
                    const res = await fetch(`/api/videos/${id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(patch),
                    });
                    if (res.ok) {
                      const updated = await res.json();
                      setVideos((prev) => prev.map((v) => (v.id === id ? updated : v)));
                      showToast('Video updated');
                    }
                  }}
                  onDeleteVideo={async (id) => {
                    await fetch(`/api/videos/${id}`, { method: 'DELETE' });
                    setVideos((prev) => prev.filter((v) => v.id !== id));
                    showToast('Video deleted');
                  }}
                  onMutateComment={async (id, patch) => {
                    const res = await fetch(`/api/comments/${id}`, {
                      method: 'PATCH',
                      headers: { 'Content-Type': 'application/json' },
                      body: JSON.stringify(patch),
                    });
                    if (res.ok) {
                      const data = await res.json();
                      setComments((prev) => prev.map((c) => (c.id === id ? data.comment : c)));
                    }
                  }}
                  onDeleteComment={async (id) => {
                    await fetch(`/api/comments/${id}`, { method: 'DELETE' });
                    setComments((prev) => prev.filter((c) => c.id !== id));
                  }}
                />
              )}

              {nav === 'admin' && isAdmin && (
                <AdminView
                  supabaseAccessToken={supabaseToken}
                  currentUserEmail={profile?.email}
                  onRefreshState={loadState}
                />
              )}

              {nav === 'settings' && (
                <SettingsView
                  settings={settings}
                  profile={profile}
                  accessToken={supabaseToken}
                  onUpdateSettings={updateSettings}
                  onClearHistory={async () => {
                    await fetch('/api/history', { method: 'DELETE' });
                    setWatchHistory([]);
                    showToast('Watch history cleared');
                  }}
                  onOpenAuth={() => setAuthOpen(true)}
                  onSignOut={async () => {
                    await supabase.auth.signOut();
                    setProfile(null);
                    showToast('Signed out');
                  }}
                  onProfileUpdated={(updatedProfile, updatedChannel) => {
                    setProfile(updatedProfile);
                    if (updatedChannel) {
                      setChannels((prev) =>
                        prev.some((c) => c.id === updatedChannel.id)
                          ? prev.map((c) => (c.id === updatedChannel.id ? updatedChannel : c))
                          : [updatedChannel, ...prev]
                      );
                    }
                    setVideos((prev) =>
                      prev.map((v) =>
                        v.ownerId === updatedProfile.id || (updatedChannel && v.channelId === updatedChannel.id)
                          ? { ...v, channelName: updatedProfile.displayName, channelAvatar: updatedProfile.avatarUrl }
                          : v
                      )
                    );
                    setShorts((prev) =>
                      prev.map((s) =>
                        s.ownerId === updatedProfile.id || (updatedChannel && s.channelId === updatedChannel.id)
                          ? { ...s, channelName: updatedProfile.displayName, channelAvatar: updatedProfile.avatarUrl }
                          : s
                      )
                    );
                    setLiveStreams((prev) =>
                      prev.map((l) =>
                        l.ownerId === updatedProfile.id || (updatedChannel && l.channelId === updatedChannel.id)
                          ? { ...l, channelName: updatedProfile.displayName, channelAvatar: updatedProfile.avatarUrl }
                          : l
                      )
                    );
                    setComments((prev) =>
                      prev.map((c) =>
                        c.authorId === updatedProfile.id
                          ? { ...c, authorName: updatedProfile.displayName, authorAvatar: updatedProfile.avatarUrl }
                          : c
                      )
                    );
                    setStories((prev) =>
                      prev.map((st) =>
                        st.ownerId === updatedProfile.id
                          ? { ...st, authorName: updatedProfile.displayName, authorAvatar: updatedProfile.avatarUrl }
                          : st
                      )
                    );
                    setSocialPosts((prev) =>
                      prev.map((p) =>
                        p.ownerId === updatedProfile.id
                          ? { ...p, authorName: updatedProfile.displayName, authorAvatar: updatedProfile.avatarUrl }
                          : p
                      )
                    );
                    if (updatedChannel) {
                      setCommunityPosts((prev) =>
                        prev.map((p) =>
                          p.channelId === updatedChannel.id
                            ? { ...p, channelName: updatedProfile.displayName, channelAvatar: updatedProfile.avatarUrl }
                            : p
                        )
                      );
                    }
                    showToast('Profile saved');
                  }}
                />
              )}

              {nav === 'help' && (
                <div className="max-w-2xl space-y-5 text-sm">
                  <h1 className="text-2xl font-semibold tracking-tight">Help & keyboard shortcuts</h1>
                  <div className="rounded-xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] divide-y divide-[var(--border-hairline)] text-xs">
                    {[
                      ['Space / K', 'Play or pause video'],
                      ['J / L', 'Seek backward or forward 10 seconds'],
                      ['Arrow Left / Right', 'Seek backward or forward 5 seconds'],
                      ['Arrow Up / Down', 'Adjust volume'],
                      ['M', 'Mute / unmute audio'],
                      ['F', 'Enter or exit fullscreen'],
                      ['T', 'Toggle theatre mode'],
                      ['Escape', 'Close player settings menu'],
                    ].map(([k, desc]) => (
                      <div key={k} className="flex items-center justify-between px-4 py-3">
                        <span className="text-[var(--text-secondary)]">{desc}</span>
                        <kbd className="font-mono text-[11px] bg-[var(--surface-subtle)] border border-[var(--border-hairline)] rounded px-2 py-0.5">
                          {k}
                        </kbd>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Bottom Navigation (YouTube + IG + X + WhatsApp blend) */}
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 h-14 bg-[var(--surface-canvas)]/95 backdrop-blur-md border-t border-[var(--border-hairline)] grid grid-cols-5 text-[10px]">
        {[
          { id: 'home' as NavSection, label: 'Home', icon: Home },
          { id: 'feed' as NavSection, label: 'Feed', icon: Sparkles },
          { id: 'shorts' as NavSection, label: 'Shorts', icon: Film },
          { id: 'messages' as NavSection, label: 'Chat', icon: MessageSquare },
          { id: 'live' as NavSection, label: 'Live', icon: Radio },
        ].map((item) => {
          const Icon = item.icon;
          const active = nav === item.id;
          return (
            <button
              key={item.id}
              onClick={() => setNav(item.id)}
              className={`flex flex-col items-center justify-center gap-0.5 ${
                active ? 'text-[var(--text-primary)] font-semibold' : 'text-[var(--text-muted)]'
              }`}
            >
              <Icon className="h-4 w-4" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Floating Mini-Player */}
      {miniPlayerVideo && (
        <div className="fixed bottom-16 lg:bottom-5 right-4 z-50 w-72 sm:w-80 rounded-xl overflow-hidden border border-[var(--border-hairline)] bg-[#0b0b0c] shadow-2xl text-white">
          <div className="relative aspect-video bg-black">
            <video src={miniPlayerVideo.videoUrl} autoPlay controls className="w-full h-full object-contain" />
            <button
              onClick={() => setMiniPlayerVideo(null)}
              className="absolute top-2 right-2 h-7 w-7 rounded-full bg-black/75 flex items-center justify-center"
              aria-label="Close mini player"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
          <button
            onClick={() => openVideo(miniPlayerVideo)}
            className="w-full text-left px-3 py-2 text-xs truncate hover:bg-white/5"
          >
            {miniPlayerVideo.title}
          </button>
        </div>
      )}

      {/* Playlist Modal */}
      {playlistModalVideo && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Save to playlist</h3>
              <button onClick={() => setPlaylistModalVideo(null)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="space-y-2 max-h-48 overflow-y-auto">
              {playlists.map((pl) => {
                const included = pl.videoIds.includes(playlistModalVideo.id);
                return (
                  <button
                    key={pl.id}
                    onClick={async () => {
                      const method = included ? 'DELETE' : 'POST';
                      const url = included
                        ? `/api/playlists/${pl.id}/videos/${playlistModalVideo.id}`
                        : `/api/playlists/${pl.id}/videos`;
                      const res = await fetch(url, {
                        method,
                        headers: { 'Content-Type': 'application/json' },
                        body: included ? undefined : JSON.stringify({ videoId: playlistModalVideo.id }),
                      });
                      if (res.ok) {
                        const updated = await res.json();
                        setPlaylists((prev) => prev.map((x) => (x.id === pl.id ? updated : x)));
                      }
                    }}
                    className="w-full flex items-center justify-between px-3 py-2 rounded-lg border border-[var(--border-hairline)] text-xs hover:bg-[var(--surface-hover)]"
                  >
                    <span className="truncate">{pl.title}</span>
                    <span className="text-[var(--text-muted)]">{included ? 'Added' : 'Add'}</span>
                  </button>
                );
              })}
            </div>
            <form
              onSubmit={async (e) => {
                e.preventDefault();
                if (!newPlaylistTitle.trim()) return;
                const res = await fetch('/api/playlists', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: newPlaylistTitle.trim(),
                    visibility: newPlaylistVisibility,
                    videoId: playlistModalVideo.id,
                  }),
                });
                if (res.ok) {
                  const created = await res.json();
                  setPlaylists((prev) => [created, ...prev]);
                  setNewPlaylistTitle('');
                  setPlaylistModalVideo(null);
                  showToast('Playlist created');
                }
              }}
              className="space-y-2.5 pt-3 border-t border-[var(--border-hairline)]"
            >
              <input
                value={newPlaylistTitle}
                onChange={(e) => setNewPlaylistTitle(e.target.value)}
                placeholder="New playlist title"
                className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
              />
              <div className="flex items-center justify-between gap-2">
                <select
                  value={newPlaylistVisibility}
                  onChange={(e) => setNewPlaylistVisibility(e.target.value as Playlist['visibility'])}
                  className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs"
                >
                  <option value="public">Public</option>
                  <option value="unlisted">Unlisted</option>
                  <option value="private">Private</option>
                </select>
                <button
                  type="submit"
                  className="px-4 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
                >
                  Create
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4">
            <h3 className="text-sm font-semibold">Submit moderation report</h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
            >
              <option>Inappropriate or harmful content</option>
              <option>Copyright infringement</option>
              <option>Harassment or hate speech</option>
              <option>Spam or misleading metadata</option>
            </select>
            <div className="flex justify-end gap-2">
              <button onClick={() => setReportTarget(null)} className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs">
                Cancel
              </button>
              <button
                onClick={async () => {
                  await fetch('/api/reports', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({
                      targetType: reportTarget.type,
                      targetId: reportTarget.id,
                      reason: reportReason,
                    }),
                  });
                  setReportTarget(null);
                  showToast('Report submitted for review');
                }}
                className="px-4 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
              >
                Submit
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Standalone Create / Edit Playlist Modal */}
      {createPlaylistOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!newPlaylistTitle.trim()) return;
              if (editingPlaylist) {
                const res = await fetch(`/api/playlists/${editingPlaylist.id}`, {
                  method: 'PATCH',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: newPlaylistTitle.trim(),
                    description: newPlaylistDesc.trim(),
                    visibility: newPlaylistVisibility,
                  }),
                });
                if (res.ok) {
                  const updated = await res.json();
                  setPlaylists((prev) => prev.map((x) => (x.id === updated.id ? updated : x)));
                  showToast('Playlist updated');
                }
              } else {
                const res = await fetch('/api/playlists', {
                  method: 'POST',
                  headers: { 'Content-Type': 'application/json' },
                  body: JSON.stringify({
                    title: newPlaylistTitle.trim(),
                    description: newPlaylistDesc.trim(),
                    visibility: newPlaylistVisibility,
                  }),
                });
                if (res.ok) {
                  const created = await res.json();
                  setPlaylists((prev) => [created, ...prev]);
                  showToast('Playlist created');
                }
              }
              setCreatePlaylistOpen(false);
              setEditingPlaylist(null);
            }}
            className="w-full max-w-sm rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">{editingPlaylist ? 'Edit playlist' : 'New playlist'}</h3>
              <button type="button" onClick={() => setCreatePlaylistOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <input
              required
              value={newPlaylistTitle}
              onChange={(e) => setNewPlaylistTitle(e.target.value)}
              placeholder="Playlist title"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
            />
            <textarea
              rows={2}
              value={newPlaylistDesc}
              onChange={(e) => setNewPlaylistDesc(e.target.value)}
              placeholder="Optional description"
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
            />
            <div className="flex items-center justify-between gap-2">
              <select
                value={newPlaylistVisibility}
                onChange={(e) => setNewPlaylistVisibility(e.target.value as Playlist['visibility'])}
                className="rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-2.5 py-1.5 text-xs"
              >
                <option value="public">Public</option>
                <option value="unlisted">Unlisted</option>
                <option value="private">Private</option>
              </select>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
              >
                {editingPlaylist ? 'Save' : 'Create'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Send Feedback Modal */}
      {feedbackOpen && (
        <div className="fixed inset-0 z-50 bg-black/70 flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              if (!feedbackMessage.trim()) return;
              const res = await fetch('/api/feedback', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  category: feedbackCategory,
                  message: feedbackMessage.trim(),
                  authorName: profile?.displayName || 'Viewer',
                  authorEmail: profile?.email || '',
                }),
              });
              if (res.ok) {
                setFeedbackMessage('');
                setFeedbackOpen(false);
                showToast('Feedback received. Thank you.');
              }
            }}
            className="w-full max-w-md rounded-2xl border border-[var(--border-hairline)] bg-[var(--surface-elevated)] p-5 space-y-4"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold">Send feedback</h3>
              <button type="button" onClick={() => setFeedbackOpen(false)}>
                <X className="h-4 w-4" />
              </button>
            </div>
            <select
              value={feedbackCategory}
              onChange={(e) => setFeedbackCategory(e.target.value as 'bug' | 'feature' | 'design' | 'general')}
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
            >
              <option value="feature">Feature request</option>
              <option value="design">Visual design</option>
              <option value="bug">Bug report</option>
              <option value="general">General feedback</option>
            </select>
            <textarea
              required
              rows={4}
              value={feedbackMessage}
              onChange={(e) => setFeedbackMessage(e.target.value)}
              placeholder="Tell us what could be sharper or what you would like to see next..."
              className="w-full rounded-lg bg-[var(--surface-subtle)] border border-[var(--border-hairline)] px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setFeedbackOpen(false)}
                className="px-3 py-1.5 rounded-lg border border-[var(--border-hairline)] text-xs"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="px-4 py-1.5 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] text-xs font-semibold"
              >
                Send
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Auth Modal */}
      <AuthModal
        open={authOpen}
        onClose={() => setAuthOpen(false)}
        onSignedIn={() => showToast('Signed in successfully')}
      />

      {/* Subtle Toast */}
      {toast && (
        <div className="fixed bottom-18 lg:bottom-6 left-1/2 -translate-x-1/2 z-50 rounded-lg bg-[var(--accent-solid)] text-[var(--accent-foreground)] px-4 py-2 text-xs font-medium shadow-xl">
          {toast}
        </div>
      )}
    </div>
  );
}
