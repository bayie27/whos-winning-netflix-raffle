-- QR self sign-up for "Who's Winning?".
-- Run this once in the Supabase SQL editor (safe to re-run).
--
-- Both tables have row level security on and no policies, so the public
-- (anon) key cannot read or write them directly. Every access goes through
-- the functions below: phones can only join, and only the host, who holds
-- the session's secret host token, can list or remove entries.

create table if not exists public.raffle_sessions (
  code text primary key,
  host_token uuid not null default gen_random_uuid(),
  is_open boolean not null default true,
  created_at timestamptz not null default now()
);

create table if not exists public.raffle_entries (
  id uuid primary key default gen_random_uuid(),
  session_code text not null references public.raffle_sessions (code) on delete cascade,
  -- Random id kept on the phone, so re-submitting updates the same entry.
  device_id text not null check (char_length(device_id) between 16 and 64),
  name text not null check (char_length(name) between 1 and 40),
  -- Only Netflix CDN avatars may reach the projected screen.
  avatar_url text not null
    check (avatar_url ~ '^https://[a-z0-9-]+(\.[a-z0-9-]+)*\.nflxso\.net/'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_code, device_id)
);

create index if not exists raffle_entries_session_created_idx
  on public.raffle_entries (session_code, created_at);

alter table public.raffle_sessions enable row level security;
alter table public.raffle_entries enable row level security;
revoke all on public.raffle_sessions, public.raffle_entries from anon, authenticated;

-- Host: start a session. Returns {"code": "...", "hostToken": "..."}.
create or replace function public.create_raffle_session()
returns json
language plpgsql
security definer
set search_path = public
as $$
declare
  new_code text;
  new_token uuid;
begin
  loop
    new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));
    begin
      insert into raffle_sessions (code)
      values (new_code)
      returning raffle_sessions.host_token into new_token;
      return json_build_object('code', new_code, 'hostToken', new_token);
    exception when unique_violation then
      -- Code collision; try another.
    end;
  end loop;
end;
$$;

-- Phone: is this code joinable? Returns 'open', 'closed' or 'missing'.
create or replace function public.get_raffle_session_status(p_code text)
returns text
language sql
stable
security definer
set search_path = public
as $$
  select coalesce(
    (select case when s.is_open then 'open' else 'closed' end
       from raffle_sessions s
      where s.code = upper(btrim(p_code))),
    'missing'
  );
$$;

-- Phone: join, or update this device's existing entry. Returns the entry id.
create or replace function public.join_raffle(
  p_code text,
  p_device_id text,
  p_name text,
  p_avatar_url text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  session_code_value text := upper(btrim(p_code));
  clean_name text := btrim(regexp_replace(coalesce(p_name, ''), '\s+', ' ', 'g'));
  session_open boolean;
  entry_count integer;
  entry_id uuid;
begin
  select s.is_open into session_open
    from raffle_sessions s
   where s.code = session_code_value;

  if not found then
    raise exception 'session_not_found';
  end if;
  if not session_open then
    raise exception 'session_closed';
  end if;
  if char_length(clean_name) = 0 or char_length(clean_name) > 40 then
    raise exception 'invalid_name';
  end if;

  select count(*) into entry_count
    from raffle_entries e
   where e.session_code = session_code_value
     and e.device_id <> p_device_id;
  if entry_count >= 500 then
    raise exception 'session_full';
  end if;

  insert into raffle_entries (session_code, device_id, name, avatar_url)
  values (session_code_value, p_device_id, clean_name, p_avatar_url)
  on conflict (session_code, device_id) do update
    set name = excluded.name,
        avatar_url = excluded.avatar_url,
        updated_at = now()
  returning raffle_entries.id into entry_id;

  return entry_id;
end;
$$;

-- Raises unless the token belongs to the session.
create or replace function public.assert_raffle_host(p_code text, p_host_token uuid)
returns void
language plpgsql
stable
security definer
set search_path = public
as $$
begin
  if not exists (
    select 1 from raffle_sessions s
     where s.code = p_code and s.host_token = p_host_token
  ) then
    raise exception 'not_authorized';
  end if;
end;
$$;

-- Host: entries in sign-up order, as a JSON array.
create or replace function public.list_raffle_entries(p_code text, p_host_token uuid)
returns json
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  result json;
begin
  perform assert_raffle_host(p_code, p_host_token);
  select coalesce(
           json_agg(
             json_build_object('id', e.id, 'name', e.name, 'avatarUrl', e.avatar_url)
             order by e.created_at, e.id
           ),
           '[]'::json
         )
    into result
    from raffle_entries e
   where e.session_code = p_code;
  return result;
end;
$$;

-- Host: remove one entry, e.g. a prank name.
create or replace function public.remove_raffle_entry(
  p_code text,
  p_host_token uuid,
  p_entry_id uuid
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform assert_raffle_host(p_code, p_host_token);
  delete from raffle_entries e
   where e.session_code = p_code and e.id = p_entry_id;
end;
$$;

-- Host: stop accepting sign-ups for a session.
create or replace function public.close_raffle_session(p_code text, p_host_token uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  perform assert_raffle_host(p_code, p_host_token);
  update raffle_sessions s set is_open = false where s.code = p_code;
end;
$$;

revoke all on function
  public.create_raffle_session(),
  public.get_raffle_session_status(text),
  public.join_raffle(text, text, text, text),
  public.assert_raffle_host(text, uuid),
  public.list_raffle_entries(text, uuid),
  public.remove_raffle_entry(text, uuid, uuid),
  public.close_raffle_session(text, uuid)
from public, anon, authenticated;

grant execute on function
  public.create_raffle_session(),
  public.get_raffle_session_status(text),
  public.join_raffle(text, text, text, text),
  public.list_raffle_entries(text, uuid),
  public.remove_raffle_entry(text, uuid, uuid),
  public.close_raffle_session(text, uuid)
to anon, authenticated;
