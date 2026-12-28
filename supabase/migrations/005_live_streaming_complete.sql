-- Kinoform Complete Live Streaming Schema Upgrade (Idempotent)
-- Paste into Supabase Dashboard → SQL Editor and click Run.

-- 1) Expand live_streams table with statuses, visibility, chat toggle, analytics & pin support
alter table public.live_streams add column if not exists owner_id uuid references public.profiles(id) on delete cascade;
alter table public.live_streams add column if not exists visibility text not null default 'public' check (visibility in ('public', 'private'));
alter table public.live_streams add column if not exists chat_enabled boolean not null default true;
alter table public.live_streams add column if not exists peak_viewer_count int not null default 0;
alter table public.live_streams add column if not exists total_viewers int not null default 0;
alter table public.live_streams add column if not exists like_count int not null default 0;
alter table public.live_streams add column if not exists pinned_message_id uuid;
alter table public.live_streams add column if not exists scheduled_for timestamptz;
alter table public.live_streams add column if not exists ended_at timestamptz;
alter table public.live_streams add column if not exists cancelled_at timestamptz;

-- Allow full lifecycle statuses
alter table public.live_streams drop constraint if exists live_streams_stream_status_check;
alter table public.live_streams
  add constraint live_streams_stream_status_check
  check (stream_status in ('scheduled', 'preparing', 'live', 'reconnecting', 'ended', 'cancelled', 'offline'));

-- Backfill owner_id from channels when missing
update public.live_streams ls
set owner_id = c.owner_id
from public.channels c
where ls.channel_id = c.id and ls.owner_id is null;

-- 2) Expand live_chat_messages with avatars, handles & pinned flag
alter table public.live_chat_messages add column if not exists author_avatar text default '';
alter table public.live_chat_messages add column if not exists author_handle text default '';
alter table public.live_chat_messages add column if not exists is_pinned boolean not null default false;

-- 3) Deduplicated viewer session tracking
create table if not exists public.live_viewer_sessions (
  id uuid primary key default gen_random_uuid(),
  stream_id uuid not null references public.live_streams(id) on delete cascade,
  viewer_id uuid references public.profiles(id) on delete set null,
  session_key text not null,
  joined_at timestamptz not null default now(),
  last_heartbeat_at timestamptz not null default now(),
  left_at timestamptz,
  unique (stream_id, session_key)
);
create index if not exists idx_live_viewer_sessions_active
  on public.live_viewer_sessions (stream_id)
  where left_at is null;

-- 4) Live stream likes (one per user per stream)
create table if not exists public.live_stream_likes (
  stream_id uuid not null references public.live_streams(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (stream_id, user_id)
);

-- 5) Strict Row Level Security: ONLY the original host can update/end their stream
alter table public.live_streams enable row level security;
alter table public.live_viewer_sessions enable row level security;
alter table public.live_stream_likes enable row level security;

drop policy if exists "live_streams_read_public_or_owner" on public.live_streams;
create policy "live_streams_read_public_or_owner" on public.live_streams
  for select using (visibility = 'public' or owner_id = auth.uid());

drop policy if exists "live_streams_insert_own" on public.live_streams;
create policy "live_streams_insert_own" on public.live_streams
  for insert with check (auth.uid() = owner_id);

drop policy if exists "live_streams_update_host_only" on public.live_streams;
create policy "live_streams_update_host_only" on public.live_streams
  for update using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

drop policy if exists "live_streams_delete_host_only" on public.live_streams;
create policy "live_streams_delete_host_only" on public.live_streams
  for delete using (auth.uid() = owner_id);

drop policy if exists "live_likes_read" on public.live_stream_likes;
create policy "live_likes_read" on public.live_stream_likes for select using (true);

drop policy if exists "live_likes_write_own" on public.live_stream_likes;
create policy "live_likes_write_own" on public.live_stream_likes
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

drop policy if exists "live_viewer_sessions_read" on public.live_viewer_sessions;
create policy "live_viewer_sessions_read" on public.live_viewer_sessions for select using (true);

drop policy if exists "live_viewer_sessions_insert" on public.live_viewer_sessions;
create policy "live_viewer_sessions_insert" on public.live_viewer_sessions
  for insert with check (viewer_id is null or viewer_id = auth.uid());

drop policy if exists "live_viewer_sessions_update" on public.live_viewer_sessions;
create policy "live_viewer_sessions_update" on public.live_viewer_sessions
  for update using (viewer_id is null or viewer_id = auth.uid());

-- 6) Enable Realtime for live stream tables
do $$
declare
  tbl text;
begin
  foreach tbl in array array['live_streams', 'live_chat_messages', 'live_stream_likes']
  loop
    if not exists (
      select 1 from pg_publication_tables
      where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = tbl
    ) then
      execute format('alter publication supabase_realtime add table public.%I', tbl);
    end if;
  end loop;
end $$;

create index if not exists idx_live_streams_status_vis
  on public.live_streams (stream_status, visibility, created_at desc);
