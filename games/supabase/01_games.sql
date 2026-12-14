-- 遊戲分數儀表板：在「新的」Supabase 專案的 SQL Editor 整段貼上執行一次。
-- ⚠️ 執行前先把下面兩組密碼改掉（裁判密碼、管理員密碼）。

create extension if not exists pgcrypto with schema extensions;

-- ── 資料表 ──────────────────────────────────────────
create table if not exists public.teams(
  id    int primary key,
  name  text not null unique
);
create table if not exists public.games(
  id      int primary key,
  label   text not null,          -- 遊戲一、備用遊戲一…
  name    text not null,          -- 反應大作戰…
  backup  boolean not null default false   -- 備用遊戲：顯示但不計分
);
create table if not exists public.scores(
  team_id    int not null references public.teams(id),
  game_id    int not null references public.games(id),
  score      int not null check (score between 0 and 9999),
  referee    text not null,
  locked     boolean not null default false,  -- 管理員確認後鎖定
  updated_at timestamptz not null default now(),
  primary key(team_id, game_id)
);
create table if not exists public.tiebreak(   -- 同分時管理員決定的先後
  team_id int primary key references public.teams(id),
  ord     int not null
);
create table if not exists public.app_secret(  -- 密碼（雜湊），任何人都讀不到
  kind text primary key check (kind in ('referee','admin')),
  hash text not null
);

insert into public.teams(id,name) values
 (1,'總公司一隊'),(2,'總公司二隊'),(3,'北工處一隊'),(4,'北工處二隊'),
 (5,'宜蘭工程處'),(6,'中區工程處'),(7,'臺南工程處'),(8,'高屏工程處')
on conflict (id) do update set name=excluded.name;

insert into public.games(id,label,name,backup) values
 (1,'遊戲一','反應大作戰',false),(2,'遊戲二','拖鞋擲瓶鬼抓人',false),(3,'遊戲三','球球相傳',false),
 (4,'備用遊戲一','指尖逃脫戰',true),(5,'備用遊戲二','齊心大挑戰',true)
on conflict (id) do update set label=excluded.label,name=excluded.name,backup=excluded.backup;

-- ▼▼▼ 這裡改密碼 ▼▼▼
insert into public.app_secret(kind,hash) values
 ('referee', extensions.crypt('請改成裁判密碼',   extensions.gen_salt('bf'))),
 ('admin',   extensions.crypt('請改成管理員密碼', extensions.gen_salt('bf')))
on conflict (kind) do update set hash=excluded.hash;
-- ▲▲▲ 這裡改密碼 ▲▲▲

-- ── 權限：大家都能「看」分數，但只能透過下面的函式「寫」 ──
alter table public.teams     enable row level security;
alter table public.games     enable row level security;
alter table public.scores    enable row level security;
alter table public.tiebreak  enable row level security;
alter table public.app_secret enable row level security;
drop policy if exists r on public.teams;    create policy r on public.teams    for select using (true);
drop policy if exists r on public.games;    create policy r on public.games    for select using (true);
drop policy if exists r on public.scores;   create policy r on public.scores   for select using (true);
drop policy if exists r on public.tiebreak; create policy r on public.tiebreak for select using (true);
revoke all on public.app_secret from anon, authenticated;

-- ── 函式 ────────────────────────────────────────────
-- 檢查密碼：回傳 'admin'、'referee' 或 null
create or replace function public.check_pin(p_pin text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select case
    when exists(select 1 from app_secret where kind='admin'   and hash = crypt(p_pin, hash)) then 'admin'
    when exists(select 1 from app_secret where kind='referee' and hash = crypt(p_pin, hash)) then 'referee'
  end $$;

-- 送出分數。別人已填過同一格且 p_force=false 時，不寫入並回傳 conflict。
create or replace function public.submit_score(p_pin text, p_name text, p_team int, p_game int, p_score int, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r text := check_pin(p_pin); s scores%rowtype;
begin
  if r is null then raise exception '密碼錯誤'; end if;
  if coalesce(trim(p_name),'')='' then raise exception '請填寫裁判姓名'; end if;
  if p_score is null or p_score < 0 or p_score > 9999 then raise exception '分數要在 0～9999 之間'; end if;
  if exists(select 1 from games where id=p_game and backup) then raise exception '備用遊戲不計分'; end if;
  if not exists(select 1 from games where id=p_game) or not exists(select 1 from teams where id=p_team) then raise exception '找不到隊伍或遊戲'; end if;
  select * into s from scores where team_id=p_team and game_id=p_game for update;
  if found then
    if s.locked and r <> 'admin' then raise exception '這一格已由管理員確認鎖定，不能修改'; end if;
    if not p_force and s.referee <> trim(p_name) and s.score <> p_score then
      return jsonb_build_object('conflict', true, 'referee', s.referee, 'score', s.score, 'at', s.updated_at);
    end if;
  end if;
  insert into scores(team_id,game_id,score,referee,locked,updated_at)
  values(p_team,p_game,p_score,trim(p_name),false,now())
  on conflict (team_id,game_id) do update set score=excluded.score, referee=excluded.referee, updated_at=now(),
    locked = case when r='admin' then scores.locked else false end;
  delete from tiebreak where true;   -- 分數變了，之前決定的同分順序作廢
  return jsonb_build_object('ok', true);
end $$;

-- 管理員：鎖定 / 解鎖一格；p_team 或 p_game 為 null 時表示全部
create or replace function public.admin_lock(p_pin text, p_team int, p_game int, p_locked boolean)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if check_pin(p_pin) is distinct from 'admin' then raise exception '需要管理員密碼'; end if;
  update scores set locked=p_locked
   where (p_team is null or team_id=p_team) and (p_game is null or game_id=p_game);
  get diagnostics n = row_count; return n;
end $$;

-- 管理員：清除一格
create or replace function public.admin_clear(p_pin text, p_team int, p_game int)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if check_pin(p_pin) is distinct from 'admin' then raise exception '需要管理員密碼'; end if;
  delete from scores where team_id=p_team and game_id=p_game;
  delete from tiebreak where true;
end $$;

-- 管理員：設定同分先後。p_order = [隊伍id, 隊伍id, …]（前面的名次較前）
create or replace function public.admin_tiebreak(p_pin text, p_order int[])
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if check_pin(p_pin) is distinct from 'admin' then raise exception '需要管理員密碼'; end if;
  delete from tiebreak where true;
  insert into tiebreak(team_id,ord) select t, i from unnest(p_order) with ordinality as u(t,i);
end $$;

-- 管理員：清空全部分數（活動前測試用）
create or replace function public.admin_reset(p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if check_pin(p_pin) is distinct from 'admin' then raise exception '需要管理員密碼'; end if;
  delete from tiebreak where true;
  delete from scores where true;
end $$;

revoke execute on function public.check_pin(text) from public;
grant  execute on function public.check_pin(text), public.submit_score(text,text,int,int,int,boolean),
  public.admin_lock(text,int,int,boolean), public.admin_clear(text,int,int),
  public.admin_tiebreak(text,int[]), public.admin_reset(text) to anon, authenticated;

select 'OK' as 結果, (select count(*) from teams) as 隊伍數, (select count(*) from games) as 遊戲數;
