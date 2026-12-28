-- ============================================================================
-- KINOFORM — Cloud Sync, Storage Buckets, Performance Indexes & Realtime
-- Safe, idempotent migration. Preserves all existing tables and data.
-- Run inside your database SQL Editor.
-- ============================================================================

-- 1) Ensure all required media storage buckets exist
insert into storage.buckets (id, name, public)
values
  ('videos', 'videos', true),
  ('shorts', 'shorts', true),
  ('thumbnails', 'thumbnails', true),
  ('avatars', 'avatars', true),
  ('banners', 'banners', true),
  ('community-media', 'community-media', true)
on conflict (id) do nothing;

-- Public read only for media buckets (private video metadata stays protected by table RLS)
drop policy if exists "kf_media_read" on storage.objects;
create policy "kf_media_read" on storage.objects
  for select using (
    bucket_id in ('videos', 'shorts', 'thumbnails', 'avatars', 'banners', 'community-media')
  );

-- Only authenticated users can upload into media buckets
drop policy if exists "kf_media_insert" on storage.objects;
create policy "kf_media_insert" on storage.objects
  for insert with check (
    auth.role() = 'authenticated'
    and bucket_id in ('videos', 'shorts', 'thumbnails', 'avatars', 'banners', 'community-media')
  );

-- Only the file owner (or admin) can update or delete their files
drop policy if exists "kf_media_update_own" on storage.objects;
create policy "kf_media_update_own" on storage.objects
  for update using (
    bucket_id in ('videos', 'shorts', 'thumbnails', 'avatars', 'banners', 'community-media')
    and (auth.uid() = owner or public.is_admin())
  );

drop policy if exists "kf_media_delete_own" on storage.objects;
create policy "kf_media_delete_own" on storage.objects
  for delete using (
    bucket_id in ('videos', 'shorts', 'thumbnails', 'avatars', 'banners', 'community-media')
    and (auth.uid() = owner or public.is_admin())
  );

-- 2) Cross-device sync & pagination indexes (non-destructive, IF NOT EXISTS)
create index if not exists idx_videos_owner_created on public.videos (owner_id, created_at desc);
create index if not exists idx_shorts_visibility_created on public.shorts (visibility, created_at desc);
create index if not exists idx_subscriptions_sub_created on public.subscriptions (subscriber_id, created_at desc);
create index if not exists idx_video_likes_user_created on public.video_likes (user_id, created_at desc);
create index if not exists idx_playlists_owner_updated on public.playlists (owner_id, updated_at desc);
create index if not exists idx_watch_history_user_watched on public.watch_history (user_id, watched_at desc);
create index if not exists idx_watch_later_user_added on public.watch_later (user_id, added_at desc);
create index if not exists idx_creator_analytics_ch_date on public.creator_analytics (channel_id, metric_date desc);

-- 3) Verify updated_at triggers on syncable tables
drop trigger if exists trg_playlists_updated_at on public.playlists;
create trigger trg_playlists_updated_at
  before update on public.playlists
  for each row execute function public.set_updated_at();

drop trigger if exists trg_user_settings_updated_at on public.user_settings;
create trigger trg_user_settings_updated_at
  before update on public.user_settings
  for each row execute function public.set_updated_at();

-- 4) Enable Realtime publication on core synced tables (filtered client-side + RLS enforced)
do $$
declare
  tbl text;
begin
  foreach tbl in array array[
    'videos',
    'shorts',
    'comments',
    'notifications',
    'subscriptions',
    'video_likes',
    'watch_later',
    'watch_history',
    'playlists',
    'user_settings',
    'community_posts',
    'live_chat_messages'
  ]
  loop
    if exists (
      select 1 from information_schema.tables
      where table_schema = 'public' and table_name = tbl
    ) and not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- 5) Refresh planner statistics
analyze public.profiles, public.channels, public.videos, public.shorts,
        public.subscriptions, public.video_likes, public.playlists,
        public.watch_history, public.watch_later, public.notifications,
        public.user_settings, public.comments;
