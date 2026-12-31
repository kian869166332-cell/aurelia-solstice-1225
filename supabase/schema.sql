-- AURELIA guestbook schema for Supabase.
-- Run this whole file once in Supabase Dashboard -> SQL Editor -> New query.

create extension if not exists pgcrypto;

create table if not exists public.guest_messages (
  id uuid primary key default gen_random_uuid(),
  nickname text not null default '匿名旅人',
  content text not null,
  client_token uuid not null,
  created_at timestamptz not null default now()
);

comment on table public.guest_messages is 'Public AURELIA guestbook messages. Anonymous visitors may read public columns and insert only.';

create index if not exists guest_messages_created_at_idx
  on public.guest_messages (created_at desc);

create index if not exists guest_messages_client_token_created_idx
  on public.guest_messages (client_token, created_at desc);

alter table public.guest_messages enable row level security;

revoke all on table public.guest_messages from anon, authenticated;
grant usage on schema public to anon;
grant select (id, nickname, content, created_at) on table public.guest_messages to anon;
grant insert (nickname, content, client_token) on table public.guest_messages to anon;

drop policy if exists "guest_messages_public_select" on public.guest_messages;
create policy "guest_messages_public_select"
  on public.guest_messages
  for select
  to anon
  using (true);

drop policy if exists "guest_messages_public_insert" on public.guest_messages;
create policy "guest_messages_public_insert"
  on public.guest_messages
  for insert
  to anon
  with check (
    client_token is not null
    and char_length(btrim(nickname)) between 1 and 16
    and char_length(btrim(content)) between 1 and 80
  );

create or replace function public.guest_messages_before_insert()
returns trigger
language plpgsql
security definer
set search_path = public, pg_temp
as $$
begin
  new.nickname := btrim(regexp_replace(coalesce(new.nickname, ''), '[<>[:cntrl:]]', '', 'g'));
  new.nickname := left(new.nickname, 16);
  if new.nickname = '' then
    new.nickname := '匿名旅人';
  end if;

  new.content := btrim(regexp_replace(coalesce(new.content, ''), '[<>[:cntrl:]]', ' ', 'g'));
  new.content := regexp_replace(new.content, '[[:space:]]+', ' ', 'g');
  new.content := left(new.content, 80);

  if char_length(new.content) < 1 then
    raise exception using errcode = '23514', message = 'invalid_message';
  end if;

  if concat_ws(' ', new.nickname, new.content) ~*
    '(https?://|www\.|t\.me/|[a-z0-9-]+\.(com|cn|net|org|top|xyz)([[:space:]/]|$)|加微信|加我微信|代购|刷单|博彩|赌博|色情|约炮|诈骗|贷款|返利)'
  then
    raise exception using errcode = '23514', message = 'blocked_content';
  end if;

  if new.content ~ '(.)\1{11,}' then
    raise exception using errcode = '23514', message = 'repeated_content';
  end if;

  if exists (
    select 1
    from public.guest_messages
    where client_token = new.client_token
      and created_at > now() - interval '20 seconds'
  ) then
    raise exception using errcode = 'P0001', message = 'rate_limited';
  end if;

  return new;
end;
$$;

revoke execute on function public.guest_messages_before_insert() from public, anon, authenticated;

drop trigger if exists guest_messages_before_insert_trigger on public.guest_messages;
create trigger guest_messages_before_insert_trigger
  before insert on public.guest_messages
  for each row
  execute function public.guest_messages_before_insert();

-- No update or delete grants/policies are provided to anon.
-- Manual moderation: Supabase Dashboard -> Table Editor -> guest_messages -> delete the row.
