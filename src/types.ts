export type ThemeMode = 'dark' | 'light' | 'system';

export type NavSection =
  | 'home'
  | 'feed'
  | 'shorts'
  | 'messages'
  | 'sounds'
  | 'explore'
  | 'trending'
  | 'subscriptions'
  | 'channel'
  | 'history'
  | 'playlists'
  | 'your-videos'
  | 'watch-later'
  | 'liked'
  | 'live'
  | 'studio'
  | 'upload'
  | 'settings'
  | 'admin'
  | 'help'
  | 'watch'
  | 'search';

export interface SubtitleTrack {
  lang: string;
  label: string;
  src: string;
}

export interface Channel {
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
}

export interface Video {
  id: string;
  channelId: string;
  channelName: string;
  channelHandle: string;
  channelAvatar: string;
  channelVerified: boolean;
  ownerId: string;
  title: string;
  description: string;
  category: string;
  tags: string[];
  hashtags: string[];
  videoUrl: string;
  hlsUrl?: string;
  thumbnailUrl: string;
  durationSeconds: number;
  qualities: string[];
  subtitles: SubtitleTrack[];
  visibility: 'public' | 'unlisted' | 'private' | 'draft' | 'scheduled';
  processingStatus: 'uploading' | 'processing' | 'ready' | 'failed';
  audience: 'general' | 'kids' | 'mature';
  allowDownloads: boolean;
  viewCount: number;
  likeCount: number;
  dislikeCount: number;
  commentCount: number;
  isLive?: boolean;
  isFeatured?: boolean;
  scheduledAt?: string;
  createdAt: string;
}

export interface ShortItem {
  id: string;
  channelId: string;
  channelName: string;
  channelHandle: string;
  channelAvatar: string;
  channelVerified: boolean;
  ownerId: string;
  title: string;
  description: string;
  hashtags: string[];
  audioLabel: string;
  videoUrl: string;
  thumbnailUrl: string;
  durationSeconds: number;
  viewCount: number;
  likeCount: number;
  dislikeCount: number;
  commentCount: number;
  createdAt: string;
}

export interface CommentItem {
  id: string;
  targetType: 'video' | 'short' | 'post';
  targetId: string;
  parentId?: string | null;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  body: string;
  likeCount: number;
  isPinned: boolean;
  isHearted: boolean;
  isRemoved: boolean;
  createdAt: string;
}

export interface Playlist {
  id: string;
  ownerId: string;
  title: string;
  description: string;
  visibility: 'public' | 'unlisted' | 'private';
  videoIds: string[];
  createdAt: string;
}

export interface WatchHistoryEntry {
  videoId: string;
  progressSeconds: number;
  durationSeconds: number;
  watchedAt: string;
}

export interface NotificationItem {
  id: string;
  type: 'subscription' | 'comment' | 'reply' | 'like' | 'upload' | 'live' | 'community' | 'security';
  title: string;
  body: string;
  targetUrl?: string;
  videoId?: string;
  isRead: boolean;
  createdAt: string;
}

export interface CommunityPollOption {
  id: string;
  label: string;
  votes: number;
}

export interface CommunityPost {
  id: string;
  channelId: string;
  channelName: string;
  channelAvatar: string;
  ownerId: string;
  postType: 'text' | 'image' | 'poll' | 'announcement';
  content: string;
  imageUrl?: string;
  pollOptions?: CommunityPollOption[];
  likeCount: number;
  commentCount: number;
  createdAt: string;
}

export type LiveStreamStatus =
  | 'scheduled'
  | 'preparing'
  | 'live'
  | 'reconnecting'
  | 'ended'
  | 'cancelled'
  | 'offline';

export interface LiveStream {
  id: string;
  channelId: string;
  channelName: string;
  channelAvatar: string;
  hostHandle?: string;
  ownerId: string;
  title: string;
  description: string;
  thumbnailUrl: string;
  playbackUrl?: string;
  visibility?: 'public' | 'private';
  chatEnabled?: boolean;
  streamStatus: LiveStreamStatus;
  viewerCount: number;
  peakViewerCount?: number;
  totalViewers?: number;
  likeCount?: number;
  likedBy?: string[];
  pinnedMessageId?: string | null;
  slowModeSeconds: number;
  blockedWords: string[];
  startedAt?: string;
  endedAt?: string;
  scheduledFor?: string;
  createdAt: string;
  hostToken?: string;
}

export interface LiveChatMessage {
  id: string;
  streamId: string;
  authorId: string;
  authorName: string;
  authorHandle?: string;
  authorAvatar?: string;
  body: string;
  isModerator: boolean;
  isPinned?: boolean;
  createdAt: string;
}

export interface ReportItem {
  id: string;
  reporterId: string;
  targetType: 'video' | 'short' | 'comment' | 'channel' | 'message' | 'post';
  targetId: string;
  reason: string;
  details: string;
  status: 'pending' | 'reviewed' | 'resolved' | 'dismissed';
  createdAt: string;
}

export interface ModerationAction {
  id: string;
  adminName: string;
  targetType: string;
  targetId: string;
  action: string;
  notes: string;
  createdAt: string;
}

export interface UserSettings {
  theme: ThemeMode;
  autoplay: boolean;
  defaultQuality: string;
  captionsEnabled: boolean;
  pauseWatchHistory: boolean;
  pauseSearchHistory: boolean;
  restrictedMode: boolean;
  language: string;
  emailNotifications: boolean;
  inAppNotifications: boolean;
}

export interface UserProfile {
  id: string;
  email: string;
  username: string;
  displayName: string;
  avatarUrl: string;
  bannerUrl?: string;
  bio: string;
  websiteUrl: string;
  role: 'user' | 'creator' | 'moderator' | 'admin';
  accountStatus: 'active' | 'restricted' | 'suspended' | 'banned';
  source: 'supabase' | 'local';
}

export interface SupabaseHealthStatus {
  connected: boolean;
  projectUrl?: string;
  authReachable: boolean;
  emailAuthEnabled: boolean;
  emailAutoConfirm: boolean;
  tablesFound: string[];
  tablesMissing: string[];
  storageBuckets: string[];
  needsMigration: boolean;
  checkedAt: string;
}

export interface AnalyticsPoint {
  date: string;
  views: number;
  watchMinutes: number;
  impressions: number;
  subscribersGained: number;
}

export interface FeedbackItem {
  id: string;
  category: 'bug' | 'feature' | 'design' | 'general';
  message: string;
  authorName: string;
  authorEmail: string;
  status: 'open' | 'reviewed';
  createdAt: string;
}

export interface AlgorithmConfig {
  engagementWeight: number;
  completionWeight: number;
  recencyHalfLifeHours: number;
  subscriptionBoost: number;
  categoryAffinityBoost: number;
  diversityPenalty: number;
  trendingWindowHours: number;
  adsEnabled: boolean;
  allowGuestUploads: boolean;
  maintenanceMode: boolean;
  adFrequency: number;
}

export interface VideoScoreBreakdown {
  videoId: string;
  title: string;
  channelName: string;
  category: string;
  total: number;
  engagement: number;
  recency: number;
  completion: number;
  subscription: number;
  affinity: number;
  trending: number;
  diversityPenalty: number;
}

export type AdPlacement = 'home_feed' | 'watch_sidebar' | 'preroll';
export type AdStatus = 'active' | 'paused' | 'ended';

export interface AdCampaign {
  id: string;
  title: string;
  sponsorName: string;
  description: string;
  creativeUrl: string;
  clickUrl: string;
  ctaLabel: string;
  placement: AdPlacement;
  targetCategory: string;
  status: AdStatus;
  budget: number;
  cpm: number;
  impressions: number;
  clicks: number;
  spend: number;
  dailyCap: number;
  createdAt: string;
}

export interface AnnouncementItem {
  id: string;
  title: string;
  message: string;
  severity: 'info' | 'warning' | 'maintenance';
  active: boolean;
  createdAt: string;
}

export interface SoundTrack {
  id: string;
  title: string;
  artist: string;
  durationSeconds: number;
  previewUrl: string;
  downloadUrl?: string;
  source: 'freesound' | 'itunes' | 'wikimedia' | 'upload';
  license?: string;
  coverUrl?: string;
  tags?: string[];
  createdAt?: string;
}

export interface StoryItem {
  id: string;
  ownerId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  mediaType: 'image' | 'video' | 'text';
  mediaUrl?: string;
  caption?: string;
  textContent?: string;
  bgTone?: 'obsidian' | 'slate' | 'bone' | 'charcoal';
  filter?: string;
  sound?: SoundTrack | null;
  viewCount: number;
  viewedBy: string[];
  reactions: Record<string, number>;
  createdAt: string;
  expiresAt: string;
}

export interface SocialPostPollOption {
  id: string;
  label: string;
  votes: number;
}

export interface SocialPostReply {
  id: string;
  authorId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  body: string;
  likeCount: number;
  createdAt: string;
}

export interface SocialPost {
  id: string;
  ownerId: string;
  authorName: string;
  authorHandle: string;
  authorAvatar: string;
  verified?: boolean;
  body: string;
  mediaUrl?: string;
  mediaType?: 'image' | 'video';
  mediaFilter?: string;
  sound?: SoundTrack | null;
  hashtags: string[];
  pollOptions?: SocialPostPollOption[];
  pollVotes?: Record<string, string>;
  quotedPostId?: string;
  likeCount: number;
  likedBy: string[];
  repostCount: number;
  repostedBy: string[];
  bookmarkCount: number;
  bookmarkedBy: string[];
  replies: SocialPostReply[];
  location?: string;
  createdAt: string;
}

export interface ChatParticipant {
  id: string;
  name: string;
  handle: string;
  avatarUrl?: string;
}

export interface ChatConversation {
  id: string;
  type: 'direct' | 'group';
  name?: string;
  avatarUrl?: string;
  participants: ChatParticipant[];
  lastMessageText?: string;
  lastMessageAt?: string;
  unreadBy: Record<string, number>;
  createdAt: string;
}

export interface ChatMessage {
  id: string;
  conversationId: string;
  senderId: string;
  senderName: string;
  senderAvatar?: string;
  body: string;
  attachmentUrl?: string;
  attachmentType?: 'image' | 'video' | 'audio' | 'file';
  attachmentName?: string;
  replyToId?: string;
  replyToText?: string;
  reactions: Record<string, string[]>;
  readBy: string[];
  createdAt: string;
}

export interface FollowSuggestion {
  id: string;
  channelId?: string;
  username: string;
  displayName: string;
  handle: string;
  avatarUrl: string;
  verified: boolean;
  isLive: boolean;
  isFollowing: boolean;
  hasChat: boolean;
  videoCount: number;
  postCount: number;
  subscriberCount: number;
  score: number;
  reason: string;
}
