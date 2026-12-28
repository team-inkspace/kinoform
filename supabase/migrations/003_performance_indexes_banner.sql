-- Kinoform Performance Indexes, Profile Cover Column & Media Buckets (Idempotent)
-- Safe to run once in your database SQL Editor.

-- 1) Add missing banner_url column on profiles (matches cover image feature)
alter table public.profiles add column if not exists banner_url text default '';

-- 2) High-speed indexes for messages, stories, social feed, videos, shorts & notifications
create index if not exists idx_chat_messages_conv_created
  on public.chat_messages (conversation_id, created_at desc);

create index if not exists idx_chat_messages_sender
  on public.chat_messages (sender_id);

create index if not exists idx_conversations_last_msg_at
  on public.conversations (last_message_at desc);

create index if not exists idx_conversations_participants_gin
  on public.conversations using gin (participants);

create index if not exists idx_stories_owner_expires
  on public.stories (owner_id, expires_at desc);

create index if not exists idx_stories_active_expires
  on public.stories (expires_at desc);

create index if not exists idx_social_posts_owner_created
  on public.social_posts (owner_id, created_at desc);

create index if not exists idx_social_posts_hashtags_gin
  on public.social_posts using gin (hashtags);

create index if not exists idx_follows_following
  on public.follows (following_id);

create index if not exists idx_videos_channel_created
  on public.videos (channel_id, created_at desc);

create index if not exists idx_shorts_channel_created
  on public.shorts (channel_id, created_at desc);

create index if not exists idx_live_chat_stream_created
  on public.live_chat_messages (stream_id, created_at desc);

create index if not exists idx_sounds_owner_created
  on public.sounds (owner_id, created_at desc);

-- 3) Create public storage buckets for profile photos, covers, stories & uploaded media
insert into storage.buckets (id, name, public)
values
  ('avatars', 'avatars', true),
  ('banners', 'banners', true),
  ('stories', 'stories', true),
  ('media', 'media', true)
on conflict (id) do update set public = true;

-- Storage read & authenticated upload policies
drop policy if exists "public_media_read" on storage.objects;
create policy "public_media_read" on storage.objects
  for select using (bucket_id in ('avatars', 'banners', 'stories', 'media'));

drop policy if exists "auth_media_insert" on storage.objects;
create policy "auth_media_insert" on storage.objects
  for insert with check (
    bucket_id in ('avatars', 'banners', 'stories', 'media')
    and auth.uid() is not null
  );

drop policy if exists "auth_media_update_own" on storage.objects;
create policy "auth_media_update_own" on storage.objects
  for update using (
    bucket_id in ('avatars', 'banners', 'stories', 'media')
    and auth.uid() = owner
  );

drop policy if exists "auth_media_delete_own" on storage.objects;
create policy "auth_media_delete_own" on storage.objects
  for delete using (
    bucket_id in ('avatars', 'banners', 'stories', 'media')
    and auth.uid() = owner
  );

-- 4) Enable Realtime publication on live chat, stories, posts & notifications
do $$
declare
  tbl text;
begin
  foreach tbl in array array['chat_messages', 'conversations', 'stories', 'social_posts', 'notifications']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

-- 5) Update planner statistics for immediately faster queries
analyze public.profiles, public.follows, public.stories, public.social_posts,
        public.conversations, public.chat_messages, public.videos, public.shorts,
        public.comments, public.notifications, public.sounds;
