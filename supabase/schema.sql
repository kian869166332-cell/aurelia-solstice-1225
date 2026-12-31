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

create or replace function public.guest_messages_contains_profanity(input text)
returns boolean
language plpgsql
immutable
set search_path = public, pg_temp
as $$
declare
  leet_normalized text;
  collapsed text;
  compact text;
begin
  leet_normalized := translate(lower(coalesce(input, '')), '0134578@$!', 'oieastbasi');
  collapsed := regexp_replace(leet_normalized, '([a-z])\1+', '\1', 'g');
  compact := regexp_replace(collapsed, '[^a-z0-9一-龥]', '', 'g');

  if collapsed ~*
    '(^|[^a-z])(fuck|fucking|fucked|fucker|motherfucker|motherfucking|shit|shitty|bullshit|bitch|bitches|bastard|asshole|dickhead|cunt|slut|whore|porn|porno|pussy|dildo|nigger|nigga|faggot|retard|retarded|rapist|molest|pedophile|blowjob|handjob|jizz|twat|wank|prick|ass|cock|dick|cum|rape|hell|damn)([^a-z]|$)'
  then
    return true;
  end if;

  if collapsed ~* '(^|[^a-z])(cnm|nmsl|mlgb|wcnm|rnm|nmb|tmd|tnnd|sb|jb)([^a-z]|$)' then
    return true;
  end if;

  if compact ~ '(fuck|shit|bitch|cunt|whore|asshole|bastard|motherfuck)' then
    return true;
  end if;

  if compact ~
    '(操你妈|操你媽|操你|肏你|我操|卧槽|臥槽|草泥马|草泥馬|草你妈|草你媽|艹你|傻逼|傻屄|沙比|煞笔|煞筆|脑残|腦殘|智障|白痴|白癡|废物|廢物|垃圾东西|贱人|賤人|贱货|賤貨|骚货|騷貨|骚逼|騷逼|烂货|爛貨|烂人|爛人|人渣|败类|敗類|婊子|妓女|嫖娼|卖淫|賣淫|强奸|強姦|轮奸|輪姦|迷奸|迷姦|色情|黄片|黃片|黄图|黃圖|裸聊|裸照|做爱|做愛|性交|口交|肛交|鸡巴|雞巴|屌毛|滚蛋|滾蛋|王八蛋|混蛋|杂种|雜種|狗东西|狗東西|狗儿子|狗兒子|狗崽子|狗日的|狗杂种|狗雜種|狗逼|狗b|狗娘养的|狗娘養的|猪狗不如|豬狗不如|畜生|去死|死全家|全家死|不得好死|断子绝孙|斷子絕孫|他妈的|他媽的|你妈的|你媽的|妈的|媽的|妈逼|媽逼|你妈死了|你媽死了)'
  then
    return true;
  end if;

  return compact ~ '(傻[比b屄逼]|傻b)';
end;
$$;

revoke execute on function public.guest_messages_contains_profanity(text) from public, anon, authenticated;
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
  if public.guest_messages_contains_profanity(concat_ws(' ', new.nickname, new.content)) then
    raise exception using errcode = '23514', message = 'profanity_blocked';
  end if;

  if concat_ws(' ', new.nickname, new.content) ~*
    '(https?://|www\.|t\.me/|[a-z0-9-]+\.(com|cn|net|org|top|xyz)([[:space:]/]|$)|加微信|加我微信|加[vV微]|代购|刷单|博彩|赌博|色情|约炮|诈骗|贷款|返利|微商|低价出售|买.{0,8}找我|找我买)'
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


