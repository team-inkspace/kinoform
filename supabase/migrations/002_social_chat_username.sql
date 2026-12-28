-- Kinoform Social, Stories, Chat, Sounds & @Username Schema (Idempotent)
-- Paste this single query into Supabase SQL Editor and click Run.

-- 1) Ensure profiles table has unique lowercase username + display_name
alter table public.profiles add column if not exists username text;
alter table public.profiles add column if not exists display_name text;
create unique index if not exists profiles_username_lower_uidx
  on public.profiles (lower(username))
  where username is not null and username <> '';

-- Sync @username from Auth signup metadata into public.profiles
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, username, display_name, role)
  values (
    new.id,
    new.email,
    nullif(lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', ''), '[^a-zA-Z0-9_.]', '', 'g')), ''),
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1)),
    case when lower(new.email) = 'team.inkspace@gmail.com' then 'admin' else 'creator' end
  )
  on conflict (id) do update set
    username = coalesce(excluded.username, public.profiles.username),
    display_name = coalesce(excluded.display_name, public.profiles.display_name);
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2) Follows table (controls Stories visibility & Feed following)
create table if not exists public.follows (
  follower_id uuid not null,
  following_id uuid not null,
  created_at timestamptz not null default now(),
  primary key (follower_id, following_id)
);

-- 3) Saved Sounds table (for Shorts, Stories & Video Editor)
create table if not exists public.sounds (
  id text primary key,
  owner_id uuid,
  title text not null,
  artist text default 'Independent',
  duration_seconds int default 0,
  preview_url text not null,
  download_url text,
  source text default 'upload',
  license text default 'Creator uploaded',
  cover_url text,
  tags text[] default '{}',
  created_at timestamptz not null default now()
);

-- 4) Stories table (24-hour auto-expiring, visible to followers/subscribers & author)
create table if not exists public.stories (
  id text primary key,
  owner_id uuid not null,
  author_name text not null,
  author_handle text not null,
  author_avatar text default '',
  media_type text not null check (media_type in ('image', 'video', 'text')),
  media_url text,
  caption text default '',
  text_content text default '',
  bg_tone text default 'obsidian',
  filter text default 'none',
  sound jsonb,
  view_count int not null default 0,
  viewed_by text[] default '{}',
  reactions jsonb default '{}'::jsonb,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '24 hours')
);
create index if not exists stories_expires_idx on public.stories (expires_at desc);

-- 5) Social Posts table (threads, photos, videos, polls, reposts & quotes)
create table if not exists public.social_posts (
  id text primary key,
  owner_id uuid not null,
  author_name text not null,
  author_handle text not null,
  author_avatar text default '',
  verified boolean not null default false,
  body text default '',
  media_url text,
  media_type text check (media_type in ('image', 'video')),
  media_filter text default 'none',
  sound jsonb,
  hashtags text[] default '{}',
  poll_options jsonb,
  poll_votes jsonb default '{}'::jsonb,
  quoted_post_id text,
  like_count int not null default 0,
  liked_by text[] default '{}',
  repost_count int not null default 0,
  reposted_by text[] default '{}',
  bookmark_count int not null default 0,
  bookmarked_by text[] default '{}',
  replies jsonb default '[]'::jsonb,
  location text,
  created_at timestamptz not null default now()
);
create index if not exists social_posts_created_idx on public.social_posts (created_at desc);

-- 6) Direct & Group Conversations (no calling tables)
create table if not exists public.conversations (
  id text primary key,
  type text not null check (type in ('direct', 'group')) default 'direct',
  name text,
  avatar_url text,
  participants jsonb not null default '[]'::jsonb,
  last_message_text text default '',
  last_message_at timestamptz default now(),
  unread_by jsonb default '{}'::jsonb,
  created_at timestamptz not null default now()
);

create table if not exists public.chat_messages (
  id text primary key,
  conversation_id text not null references public.conversations(id) on delete cascade,
  sender_id text not null,
  sender_name text not null,
  sender_avatar text default '',
  body text default '',
  attachment_url text,
  attachment_type text check (attachment_type in ('image', 'video', 'audio', 'file')),
  attachment_name text,
  reply_to_id text,
  reply_to_text text,
  reactions jsonb default '{}'::jsonb,
  read_by text[] default '{}',
  created_at timestamptz not null default now()
);
create index if not exists chat_messages_conv_idx on public.chat_messages (conversation_id, created_at asc);

-- 7) Row Level Security policies
alter table public.follows enable row level security;
alter table public.sounds enable row level security;
alter table public.stories enable row level security;
alter table public.social_posts enable row level security;
alter table public.conversations enable row level security;
alter table public.chat_messages enable row level security;

drop policy if exists "follows_read" on public.follows;
create policy "follows_read" on public.follows for select using (true);
drop policy if exists "follows_write_own" on public.follows;
create policy "follows_write_own" on public.follows for all using (auth.uid() = follower_id) with check (auth.uid() = follower_id);

drop policy if exists "sounds_read" on public.sounds;
create policy "sounds_read" on public.sounds for select using (true);
drop policy if exists "sounds_write_auth" on public.sounds;
create policy "sounds_write_auth" on public.sounds for insert with check (auth.uid() is not null);
drop policy if exists "sounds_delete_own" on public.sounds;
create policy "sounds_delete_own" on public.sounds for delete using (auth.uid() = owner_id);

-- Stories visible only to author, followers, or subscribers (non-expired)
drop policy if exists "stories_read_following" on public.stories;
create policy "stories_read_following" on public.stories for select using (
  expires_at > now() and (
    auth.uid() = owner_id
    or exists (select 1 from public.follows f where f.follower_id = auth.uid() and f.following_id = stories.owner_id)
  )
);
drop policy if exists "stories_insert_own" on public.stories;
create policy "stories_insert_own" on public.stories for insert with check (auth.uid() = owner_id);
drop policy if exists "stories_delete_own" on public.stories;
create policy "stories_delete_own" on public.stories for delete using (auth.uid() = owner_id);

drop policy if exists "posts_read_all" on public.social_posts;
create policy "posts_read_all" on public.social_posts for select using (true);
drop policy if exists "posts_insert_own" on public.social_posts;
create policy "posts_insert_own" on public.social_posts for insert with check (auth.uid() = owner_id);
drop policy if exists "posts_delete_own" on public.social_posts;
create policy "posts_delete_own" on public.social_posts for delete using (auth.uid() = owner_id);

drop policy if exists "conversations_auth" on public.conversations;
create policy "conversations_auth" on public.conversations for all using (auth.uid() is not null) with check (auth.uid() is not null);

drop policy if exists "chat_messages_auth" on public.chat_messages;
create policy "chat_messages_auth" on public.chat_messages for all using (auth.uid() is not null) with check (auth.uid() is not null);
