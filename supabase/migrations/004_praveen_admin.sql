-- Switch primary admin role in database to praveen.space@gmail.com (Idempotent)
update public.profiles
set role = case when lower(email) = 'praveen.space@gmail.com' then 'admin' else role end,
    verified = case when lower(email) = 'praveen.space@gmail.com' then true else verified end
where lower(email) = 'praveen.space@gmail.com';

-- Optional: remove old admin role if present
update public.profiles
set role = 'creator'
where lower(email) = 'team.inkspace@gmail.com' and role = 'admin';

create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, email, username, display_name, role, verified)
  values (
    new.id,
    new.email,
    nullif(lower(regexp_replace(coalesce(new.raw_user_meta_data->>'username', ''), '[^a-zA-Z0-9_.]', '', 'g')), ''),
    coalesce(nullif(new.raw_user_meta_data->>'display_name', ''), split_part(new.email, '@', 1)),
    case when lower(new.email) = 'praveen.space@gmail.com' then 'admin' else 'creator' end,
    case when lower(new.email) = 'praveen.space@gmail.com' then true else false end
  )
  on conflict (id) do update set
    username = coalesce(excluded.username, public.profiles.username),
    display_name = coalesce(excluded.display_name, public.profiles.display_name),
    role = case when lower(excluded.email) = 'praveen.space@gmail.com' then 'admin' else public.profiles.role end;
  return new;
end;
$$;
