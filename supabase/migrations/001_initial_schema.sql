-- ============================================================================
-- KINOFORM — Complete Production Schema Migration (Idempotent)
-- Target Project: https://hcnolpjkqcslvefyodgs.supabase.co
-- Run this migration inside Supabase Dashboard -> SQL Editor.
-- Safe to re-run: uses IF NOT EXISTS and DROP POLICY IF EXISTS guards.
-- Never deletes existing data or overwrites existing tables.
-- ============================================================================

create extension if not exists "pgcrypto";

create or replace function public.set_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = timezone('utc', now());
  return new;
end;
$$;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null,
  email text,
  avatar_url text,
  bio text default '',
  website_url text default '',
  social_links jsonb default '{}'::jsonb,
  role text not null default 'user' check (role in ('user', 'creator', 'moderator', 'admin')),
  account_status text not null default 'active' check (account_status in ('active', 'restricted', 'suspended', 'banned')),
  verified boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid()
      and role = 'admin'
      and account_status = 'active'
  );
$$;

create table if not exists public.channels (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null unique references public.profiles(id) on delete cascade,
  name text not null,
  handle text unique not null,
  description text default '',
  avatar_url text,
  banner_url text,
  featured_video_id uuid,
  trailer_video_id uuid,
  layout_config jsonb default '{"sections":["featured","videos","shorts","playlists","community"]}'::jsonb,
  subscriber_count integer not null default 0 check (subscriber_count >= 0),
  total_views bigint not null default 0 check (total_views >= 0),
  verified boolean not null default false,
  monetisation_status text not null default 'ineligible' check (monetisation_status in ('ineligible', 'pending', 'approved', 'paused')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.videos (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text default '',
  category text not null default 'Education',
  tags text[] default '{}',
  hashtags text[] default '{}',
  video_url text not null,
  hls_url text,
  thumbnail_url text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  qualities text[] default '{720p}',
  subtitles jsonb default '[]'::jsonb,
  visibility text not null default 'public' check (visibility in ('public', 'unlisted', 'private', 'draft', 'scheduled')),
  processing_status text not null default 'ready' check (processing_status in ('uploading', 'processing', 'ready', 'failed')),
  audience text not null default 'general' check (audience in ('general', 'kids', 'mature')),
  allow_downloads boolean not null default false,
  scheduled_at timestamptz,
  view_count bigint not null default 0 check (view_count >= 0),
  like_count integer not null default 0 check (like_count >= 0),
  dislike_count integer not null default 0 check (dislike_count >= 0),
  comment_count integer not null default 0 check (comment_count >= 0),
  is_featured boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_videos_visibility_created on public.videos(visibility, created_at desc);
create index if not exists idx_videos_category on public.videos(category);
create index if not exists idx_videos_channel on public.videos(channel_id);

create table if not exists public.shorts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text default '',
  hashtags text[] default '{}',
  audio_label text default 'Original audio',
  video_url text not null,
  thumbnail_url text,
  duration_seconds integer not null default 0 check (duration_seconds >= 0 and duration_seconds <= 180),
  visibility text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  view_count bigint not null default 0 check (view_count >= 0),
  like_count integer not null default 0 check (like_count >= 0),
  dislike_count integer not null default 0 check (dislike_count >= 0),
  comment_count integer not null default 0 check (comment_count >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.subscriptions (
  id uuid primary key default gen_random_uuid(),
  subscriber_id uuid not null references public.profiles(id) on delete cascade,
  channel_id uuid not null references public.channels(id) on delete cascade,
  notification_level text not null default 'personalised' check (notification_level in ('all', 'personalised', 'none')),
  created_at timestamptz not null default timezone('utc', now()),
  unique (subscriber_id, channel_id)
);

create table if not exists public.video_likes (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid references public.videos(id) on delete cascade,
  short_id uuid references public.shorts(id) on delete cascade,
  reaction text not null check (reaction in ('like', 'dislike')),
  created_at timestamptz not null default timezone('utc', now()),
  check ((video_id is not null and short_id is null) or (video_id is null and short_id is not null))
);

create unique index if not exists idx_video_likes_user_video on public.video_likes(user_id, video_id) where video_id is not null;
create unique index if not exists idx_video_likes_user_short on public.video_likes(user_id, short_id) where short_id is not null;

create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid references public.videos(id) on delete cascade,
  short_id uuid references public.shorts(id) on delete cascade,
  post_id uuid,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null check (char_length(body) between 1 and 2000),
  like_count integer not null default 0 check (like_count >= 0),
  is_pinned boolean not null default false,
  is_hearted boolean not null default false,
  is_removed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_comments_video on public.comments(video_id, created_at desc);

create table if not exists public.comment_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  comment_id uuid not null references public.comments(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, comment_id)
);

create table if not exists public.playlists (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text default '',
  visibility text not null default 'public' check (visibility in ('public', 'unlisted', 'private')),
  created_at timestamptz not null default timezone('utc', now()),
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.playlist_videos (
  id uuid primary key default gen_random_uuid(),
  playlist_id uuid not null references public.playlists(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  position integer not null default 0,
  added_at timestamptz not null default timezone('utc', now()),
  unique (playlist_id, video_id)
);

create table if not exists public.watch_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  progress_seconds integer not null default 0 check (progress_seconds >= 0),
  duration_seconds integer not null default 0 check (duration_seconds >= 0),
  watched_at timestamptz not null default timezone('utc', now()),
  unique (user_id, video_id)
);

create table if not exists public.watch_later (
  user_id uuid not null references public.profiles(id) on delete cascade,
  video_id uuid not null references public.videos(id) on delete cascade,
  added_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, video_id)
);

create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  actor_id uuid references public.profiles(id) on delete set null,
  type text not null check (type in ('subscription', 'comment', 'reply', 'like', 'upload', 'live', 'community', 'security')),
  title text not null,
  body text default '',
  target_url text default '',
  is_read boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create index if not exists idx_notifications_user on public.notifications(user_id, created_at desc);

create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  post_type text not null default 'text' check (post_type in ('text', 'image', 'poll', 'announcement')),
  content text not null,
  image_url text,
  poll_options jsonb,
  like_count integer not null default 0 check (like_count >= 0),
  comment_count integer not null default 0 check (comment_count >= 0),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.post_likes (
  user_id uuid not null references public.profiles(id) on delete cascade,
  post_id uuid not null references public.community_posts(id) on delete cascade,
  created_at timestamptz not null default timezone('utc', now()),
  primary key (user_id, post_id)
);

create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('video', 'short', 'comment', 'channel', 'message', 'post')),
  target_id text not null,
  reason text not null,
  details text default '',
  status text not null default 'pending' check (status in ('pending', 'reviewed', 'resolved', 'dismissed')),
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.live_streams (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  owner_id uuid not null references public.profiles(id) on delete cascade,
  title text not null,
  description text default '',
  thumbnail_url text,
  playback_url text,
  stream_status text not null default 'offline' check (stream_status in ('scheduled', 'live', 'ended', 'offline')),
  viewer_count integer not null default 0 check (viewer_count >= 0),
  slow_mode_seconds integer not null default 0 check (slow_mode_seconds >= 0),
  blocked_words text[] default '{}',
  started_at timestamptz,
  ended_at timestamptz,
  archive_video_id uuid references public.videos(id) on delete set null,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.live_chat_messages (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid not null references public.live_streams(id) on delete cascade,
  author_id uuid references public.profiles(id) on delete set null,
  author_name text not null,
  body text not null check (char_length(body) between 1 and 500),
  is_moderator boolean not null default false,
  is_removed boolean not null default false,
  created_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.user_settings (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  theme text not null default 'dark' check (theme in ('dark', 'light', 'system')),
  autoplay boolean not null default true,
  default_quality text not null default 'auto',
  captions_enabled boolean not null default false,
  pause_watch_history boolean not null default false,
  pause_search_history boolean not null default false,
  restricted_mode boolean not null default false,
  language text not null default 'en',
  email_notifications boolean not null default true,
  in_app_notifications boolean not null default true,
  updated_at timestamptz not null default timezone('utc', now())
);

create table if not exists public.creator_analytics (
  id uuid primary key default gen_random_uuid(),
  channel_id uuid not null references public.channels(id) on delete cascade,
  video_id uuid references public.videos(id) on delete cascade,
  metric_date date not null default current_date,
  views integer not null default 0,
  watch_minutes numeric(12,2) not null default 0,
  impressions integer not null default 0,
  clicks integer not null default 0,
  subscribers_gained integer not null default 0,
  retention_rate numeric(5,2) not null default 0,
  traffic_source text not null default 'direct',
  unique (channel_id, video_id, metric_date, traffic_source)
);

create table if not exists public.moderation_actions (
  id uuid primary key default gen_random_uuid(),
  admin_id uuid not null references public.profiles(id) on delete restrict,
  target_type text not null check (target_type in ('user', 'channel', 'video', 'short', 'comment', 'report')),
  target_id text not null,
  action text not null,
  notes text default '',
  created_at timestamptz not null default timezone('utc', now())
);

drop trigger if exists trg_profiles_updated_at on public.profiles;
create trigger trg_profiles_updated_at before update on public.profiles for each row execute function public.set_updated_at();

drop trigger if exists trg_channels_updated_at on public.channels;
create trigger trg_channels_updated_at before update on public.channels for each row execute function public.set_updated_at();

drop trigger if exists trg_videos_updated_at on public.videos;
create trigger trg_videos_updated_at before update on public.videos for each row execute function public.set_updated_at();

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  base_username text;
  display text;
begin
  base_username := lower(regexp_replace(split_part(new.email, '@', 1), '[^a-zA-Z0-9_]', '', 'g'));
  if base_username = '' then
    base_username := 'creator';
  end if;
  base_username := base_username || '_' || substr(new.id::text, 1, 6);
  display := coalesce(new.raw_user_meta_data ->> 'display_name', split_part(new.email, '@', 1));

  insert into public.profiles (id, username, display_name, email, role, verified)
  values (
    new.id,
    base_username,
    display,
    new.email,
    case when lower(coalesce(new.email, '')) = 'team.inkspace@gmail.com' then 'admin' else 'user' end,
    case when lower(coalesce(new.email, '')) = 'team.inkspace@gmail.com' then true else false end
  )
  on conflict (id) do nothing;

  insert into public.channels (owner_id, name, handle)
  values (new.id, display, '@' || base_username)
  on conflict (owner_id) do nothing;

  insert into public.user_settings (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.sync_subscriber_count()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    update public.channels set subscriber_count = subscriber_count + 1 where id = new.channel_id;
  elsif tg_op = 'DELETE' then
    update public.channels set subscriber_count = greatest(0, subscriber_count - 1) where id = old.channel_id;
  end if;
  return null;
end;
$$;

drop trigger if exists trg_sync_subscriber_count on public.subscriptions;
create trigger trg_sync_subscriber_count
  after insert or delete on public.subscriptions
  for each row execute function public.sync_subscriber_count();

alter table public.profiles enable row level security;
alter table public.channels enable row level security;
alter table public.videos enable row level security;
alter table public.shorts enable row level security;
alter table public.subscriptions enable row level security;
alter table public.video_likes enable row level security;
alter table public.comments enable row level security;
alter table public.comment_likes enable row level security;
alter table public.playlists enable row level security;
alter table public.playlist_videos enable row level security;
alter table public.watch_history enable row level security;
alter table public.watch_later enable row level security;
alter table public.notifications enable row level security;
alter table public.community_posts enable row level security;
alter table public.post_likes enable row level security;
alter table public.reports enable row level security;
alter table public.live_streams enable row level security;
alter table public.live_chat_messages enable row level security;
alter table public.user_settings enable row level security;
alter table public.creator_analytics enable row level security;
alter table public.moderation_actions enable row level security;

drop policy if exists "profiles_read" on public.profiles;
create policy "profiles_read" on public.profiles for select using (true);
drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles for update using (auth.uid() = id or public.is_admin());

drop policy if exists "channels_read" on public.channels;
create policy "channels_read" on public.channels for select using (true);
drop policy if exists "channels_write_own" on public.channels;
create policy "channels_write_own" on public.channels for all using (auth.uid() = owner_id or public.is_admin()) with check (auth.uid() = owner_id or public.is_admin());

drop policy if exists "videos_read" on public.videos;
create policy "videos_read" on public.videos for select using (visibility in ('public', 'unlisted') or owner_id = auth.uid() or public.is_admin());
drop policy if exists "videos_write_own" on public.videos;
create policy "videos_write_own" on public.videos for all using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "shorts_read" on public.shorts;
create policy "shorts_read" on public.shorts for select using (visibility in ('public', 'unlisted') or owner_id = auth.uid() or public.is_admin());
drop policy if exists "shorts_write_own" on public.shorts;
create policy "shorts_write_own" on public.shorts for all using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "subscriptions_read_own" on public.subscriptions;
create policy "subscriptions_read_own" on public.subscriptions for select using (subscriber_id = auth.uid() or public.is_admin());
drop policy if exists "subscriptions_write_own" on public.subscriptions;
create policy "subscriptions_write_own" on public.subscriptions for all using (subscriber_id = auth.uid()) with check (subscriber_id = auth.uid());

drop policy if exists "video_likes_own" on public.video_likes;
create policy "video_likes_own" on public.video_likes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "comments_read" on public.comments;
create policy "comments_read" on public.comments for select using (is_removed = false or author_id = auth.uid() or public.is_admin());
drop policy if exists "comments_insert" on public.comments;
create policy "comments_insert" on public.comments for insert with check (auth.uid() = author_id);
drop policy if exists "comments_update_own" on public.comments;
create policy "comments_update_own" on public.comments for update using (author_id = auth.uid() or public.is_admin());
drop policy if exists "comments_delete_own" on public.comments;
create policy "comments_delete_own" on public.comments for delete using (author_id = auth.uid() or public.is_admin());

drop policy if exists "comment_likes_own" on public.comment_likes;
create policy "comment_likes_own" on public.comment_likes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "playlists_read" on public.playlists;
create policy "playlists_read" on public.playlists for select using (visibility in ('public', 'unlisted') or owner_id = auth.uid() or public.is_admin());
drop policy if exists "playlists_write_own" on public.playlists;
create policy "playlists_write_own" on public.playlists for all using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "playlist_videos_read" on public.playlist_videos;
create policy "playlist_videos_read" on public.playlist_videos for select using (
  exists (select 1 from public.playlists p where p.id = playlist_id and (p.visibility in ('public', 'unlisted') or p.owner_id = auth.uid() or public.is_admin()))
);
drop policy if exists "playlist_videos_write_own" on public.playlist_videos;
create policy "playlist_videos_write_own" on public.playlist_videos for all using (
  exists (select 1 from public.playlists p where p.id = playlist_id and (p.owner_id = auth.uid() or public.is_admin()))
);

drop policy if exists "watch_history_own" on public.watch_history;
create policy "watch_history_own" on public.watch_history for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "watch_later_own" on public.watch_later;
create policy "watch_later_own" on public.watch_later for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "notifications_own" on public.notifications;
create policy "notifications_own" on public.notifications for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "community_posts_read" on public.community_posts;
create policy "community_posts_read" on public.community_posts for select using (true);
drop policy if exists "community_posts_write_own" on public.community_posts;
create policy "community_posts_write_own" on public.community_posts for all using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "post_likes_own" on public.post_likes;
create policy "post_likes_own" on public.post_likes for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "reports_insert" on public.reports;
create policy "reports_insert" on public.reports for insert with check (auth.uid() = reporter_id);
drop policy if exists "reports_admin" on public.reports;
create policy "reports_admin" on public.reports for select using (public.is_admin() or reporter_id = auth.uid());
drop policy if exists "reports_admin_update" on public.reports;
create policy "reports_admin_update" on public.reports for update using (public.is_admin());

drop policy if exists "live_streams_read" on public.live_streams;
create policy "live_streams_read" on public.live_streams for select using (true);
drop policy if exists "live_streams_write_own" on public.live_streams;
create policy "live_streams_write_own" on public.live_streams for all using (owner_id = auth.uid() or public.is_admin()) with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "live_chat_read" on public.live_chat_messages;
create policy "live_chat_read" on public.live_chat_messages for select using (is_removed = false or public.is_admin());
drop policy if exists "live_chat_insert" on public.live_chat_messages;
create policy "live_chat_insert" on public.live_chat_messages for insert with check (auth.uid() = author_id);

drop policy if exists "user_settings_own" on public.user_settings;
create policy "user_settings_own" on public.user_settings for all using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists "creator_analytics_own" on public.creator_analytics;
create policy "creator_analytics_own" on public.creator_analytics for select using (
  exists (select 1 from public.channels c where c.id = channel_id and (c.owner_id = auth.uid() or public.is_admin()))
);

drop policy if exists "moderation_actions_admin" on public.moderation_actions;
create policy "moderation_actions_admin" on public.moderation_actions for all using (public.is_admin()) with check (public.is_admin());

insert into storage.buckets (id, name, public) values
  ('avatars', 'avatars', true),
  ('banners', 'banners', true),
  ('thumbnails', 'thumbnails', true),
  ('videos', 'videos', true),
  ('community-media', 'community-media', true)
on conflict (id) do nothing;

drop policy if exists "storage_public_read" on storage.objects;
create policy "storage_public_read" on storage.objects for select
  using (bucket_id in ('avatars', 'banners', 'thumbnails', 'videos', 'community-media'));

drop policy if exists "storage_authenticated_upload" on storage.objects;
create policy "storage_authenticated_upload" on storage.objects for insert
  with check (auth.role() = 'authenticated' and bucket_id in ('avatars', 'banners', 'thumbnails', 'videos', 'community-media'));

drop policy if exists "storage_owner_delete" on storage.objects;
create policy "storage_owner_delete" on storage.objects for delete
  using (auth.uid() = owner or public.is_admin());

-- Ensure designated admin email receives admin privileges if account already exists
update public.profiles
set role = 'admin', verified = true
where lower(email) = 'team.inkspace@gmail.com';
