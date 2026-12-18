-- 遊戲分數儀表板：在「新的」Supabase 專案的 SQL Editor 整段貼上執行一次。
-- ⚠️ 執行前先把下面兩組密碼改掉（裁判密碼、管理員密碼）。
-- 計分規則依「2027年尾牙上午團康遊戲計畫書 v9」：裁判只上傳各關卡的原始資料，分數由網頁依規則換算。

create extension if not exists pgcrypto with schema extensions;

-- 舊版（只存總分）的資料表，若曾建立就移除
drop table if exists public.scores cascade;

-- ── 資料表 ──────────────────────────────────────────
create table if not exists public.teams(
  id    int primary key,
  name  text not null unique
);
create table if not exists public.games(
  id      int primary key,
  label   text not null,          -- 遊戲一、備用遊戲一…
  name    text not null,          -- 反應大作戰…
  backup  boolean not null default false
);
-- 每隊每個遊戲一筆：各關卡的原始資料（剩餘人數、投中次數、時間…）
create table if not exists public.entries(
  team_id    int not null references public.teams(id),
  game_id    int not null references public.games(id),
  data       jsonb not null,
  referee    text not null,
  locked     boolean not null default false,  -- 管理員確認後鎖定
  updated_at timestamptz not null default now(),
  primary key(team_id, game_id)
);
create table if not exists public.team_referee(  -- 每隊的負責裁判：一隊只能一位裁判，一位裁判只能負責一隊
  team_id    int primary key references public.teams(id),
  referee    text not null unique,
  claimed_at timestamptz not null default now()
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
 (4,'備用遊戲一','指尖逃脫戰',true)
on conflict (id) do update set label=excluded.label,name=excluded.name,backup=excluded.backup;

-- ▼▼▼ 這裡改密碼 ▼▼▼
insert into public.app_secret(kind,hash) values
 ('referee', extensions.crypt('請改成裁判密碼',   extensions.gen_salt('bf'))),
 ('admin',   extensions.crypt('請改成管理員密碼', extensions.gen_salt('bf')))
on conflict (kind) do update set hash=excluded.hash;
-- ▲▲▲ 這裡改密碼 ▲▲▲

-- ── 權限：大家都能「看」，但只能透過下面的函式「寫」 ──
alter table public.teams        enable row level security;
alter table public.games        enable row level security;
alter table public.entries      enable row level security;
alter table public.tiebreak     enable row level security;
alter table public.team_referee enable row level security;
alter table public.app_secret   enable row level security;
drop policy if exists r on public.teams;        create policy r on public.teams        for select using (true);
drop policy if exists r on public.games;        create policy r on public.games        for select using (true);
drop policy if exists r on public.entries;      create policy r on public.entries      for select using (true);
drop policy if exists r on public.tiebreak;     create policy r on public.tiebreak     for select using (true);
drop policy if exists r on public.team_referee; create policy r on public.team_referee for select using (true);
revoke all on public.app_secret from anon, authenticated;

-- ── 函式 ────────────────────────────────────────────
create or replace function public.check_pin(p_pin text) returns text
language sql stable security definer set search_path = public, extensions as $$
  select case
    when exists(select 1 from app_secret where kind='admin'   and hash = crypt(p_pin, hash)) then 'admin'
    when exists(select 1 from app_secret where kind='referee' and hash = crypt(p_pin, hash)) then 'referee'
  end $$;

-- 小工具：值是 null 或範圍內的數字
create or replace function public._num_ok(v jsonb, lo numeric, hi numeric) returns boolean
language sql immutable as $$
  select v is null or jsonb_typeof(v)='null' or (jsonb_typeof(v)='number' and (v#>>'{}')::numeric between lo and hi) $$;
create or replace function public._int_ok(v jsonb, lo int, hi int) returns boolean
language sql immutable as $$
  select public._num_ok(v, lo, hi) and (v is null or jsonb_typeof(v)='null' or (v#>>'{}')::numeric = trunc((v#>>'{}')::numeric)) $$;
create or replace function public._bool_ok(v jsonb) returns boolean
language sql immutable as $$ select v is null or jsonb_typeof(v) in ('null','boolean') $$;

-- 檢查各遊戲上傳的資料格式與範圍
create or replace function public.check_entry(p_game int, d jsonb) returns void
language plpgsql immutable as $$
declare i int; prev int; v jsonb; k text; a jsonb;
begin
  if jsonb_typeof(d) <> 'object' or length(d::text) > 2000 then raise exception '資料格式錯誤'; end if;
  if p_game = 1 then          -- 反應大作戰：四關剩餘人數，只能越來越少
    prev := 30;
    foreach v in array array[d->'r1', d->'r2', d->'r3', d->'r4'] loop
      if not _int_ok(v, 0, 30) then raise exception '剩餘人數要在 0～30 之間'; end if;
      if v is not null and jsonb_typeof(v)='number' then
        if (v#>>'{}')::int > prev then raise exception '後面關卡的剩餘人數不能比前面多'; end if;
        prev := (v#>>'{}')::int;
      end if;
    end loop;
  elsif p_game = 2 then       -- 拖鞋擲瓶鬼抓人：三輪的投中人數、被鬼抓到的人數
    for i in 0..2 loop
      if not _int_ok(d->'hits'->i, 0, 10) then raise exception '投中人數要在 0～10 之間'; end if;
      if not _int_ok(d->'caught'->i, 0, 10) then raise exception '被抓人數要在 0～10 之間'; end if;
    end loop;
  elsif p_game = 3 then       -- 球球相傳
    if not _int_ok(d->'balls', 0, 999) or not _int_ok(d->'relayBalls', 0, 6) then raise exception '取出的球數要在 0～999 之間'; end if;
    if not _num_ok(d->'sprint', 0, 3600) then raise exception '速跑時間格式不對'; end if;
    if not _num_ok(d->'relayT', 0, 3600) then raise exception '接力時間格式不對'; end if;
  elsif p_game = 4 then       -- 指尖逃脫戰：{"r": {"裁判姓名": [第一輪～第八輪的人數]}}，每位裁判各自輸入，每輪每隊 0～8
    if jsonb_typeof(d->'r') is distinct from 'object' then raise exception '資料格式錯誤'; end if;
    for k, a in select key, value from jsonb_each(d->'r') loop
      if jsonb_typeof(a) is distinct from 'array' or jsonb_array_length(a) <> 8 then raise exception '資料格式錯誤'; end if;
      for i in 0..7 loop
        if not _int_ok(a->i, 0, 8) then raise exception '每輪每隊的人數要在 0～8 之間'; end if;
      end loop;
    end loop;
  else raise exception '找不到遊戲';
  end if;
end $$;

-- 送出一隊一個遊戲的關卡資料。別的裁判已填過不同內容且 p_force=false 時，不寫入並回傳 conflict。
create or replace function public.submit_entry(p_pin text, p_name text, p_team int, p_game int, p_data jsonb, p_force boolean default false)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r text := check_pin(p_pin); s entries%rowtype;
begin
  if r is null then raise exception '密碼錯誤'; end if;
  if coalesce(trim(p_name),'')='' then raise exception '請填寫裁判姓名'; end if;
  if not exists(select 1 from teams where id=p_team) then raise exception '找不到隊伍'; end if;
  if r <> 'admin' and not exists(select 1 from team_referee where team_id=p_team and referee=trim(p_name)) then
    raise exception '你目前不是這一隊的負責裁判，請登出後重新登入'; end if;
  perform check_entry(p_game, p_data);
  select * into s from entries where team_id=p_team and game_id=p_game for update;
  if found then
    if s.locked and r <> 'admin' then raise exception '這個遊戲的成績已由管理員確認鎖定，不能修改'; end if;
    if not p_force and s.referee <> trim(p_name) and s.data <> p_data then
      return jsonb_build_object('conflict', true, 'referee', s.referee, 'at', s.updated_at);
    end if;
  end if;
  insert into entries(team_id,game_id,data,referee,locked,updated_at)
  values(p_team,p_game,p_data,trim(p_name),false,now())
  on conflict (team_id,game_id) do update set data=excluded.data, referee=excluded.referee, updated_at=now(),
    locked = case when r='admin' then entries.locked else false end;
  delete from tiebreak where true;   -- 分數變了，之前決定的同分順序作廢
  return jsonb_build_object('ok', true);
end $$;

-- 管理員：鎖定 / 解鎖；p_team 或 p_game 為 null 時表示全部
-- 指尖逃脫戰：每位裁判各自送出某一輪（p_circle = 1～8）8 隊的人數，存在 data.r[裁判姓名][輪-1]。
-- p_counts = {"隊伍id": 人數, …}，沒填的隊伍不改。排名時把所有裁判的人數加總。
create or replace function public.submit_circle(p_pin text, p_name text, p_circle int, p_counts jsonb)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r text := check_pin(p_pin); n text := trim(coalesce(p_name,'')); t record; v jsonb; s entries%rowtype; base jsonb;
  blank jsonb := '[null,null,null,null,null,null,null,null]';
begin
  if r is null then raise exception '密碼錯誤'; end if;
  if n = '' then raise exception '請填寫裁判姓名'; end if;
  if p_circle is null or p_circle not between 1 and 8 then raise exception '請選擇第幾輪（1～8）'; end if;
  if jsonb_typeof(p_counts) is distinct from 'object' then raise exception '資料格式錯誤'; end if;
  for t in select id, name from teams order by id loop
    v := p_counts->(t.id::text);
    if v is null or jsonb_typeof(v)='null' then continue; end if;
    if not _int_ok(v, 0, 8) then raise exception '%：人數要在 0～8 之間', t.name; end if;
    select * into s from entries where team_id=t.id and game_id=4 for update;
    if found and s.locked and r <> 'admin' then raise exception '%的指尖逃脫戰已由管理員確認鎖定，不能修改', t.name; end if;
    base := case when found and jsonb_typeof(s.data->'r')='object' then s.data else '{"r":{}}'::jsonb end;
    if jsonb_typeof(base->'r'->n) is distinct from 'array' or jsonb_array_length(base->'r'->n) <> 8 then
      base := jsonb_set(base, array['r', n], blank); end if;
    base := jsonb_set(base, array['r', n, (p_circle-1)::text], v);
    insert into entries(team_id,game_id,data,referee,locked,updated_at) values(t.id, 4, base, n, false, now())
    on conflict (team_id,game_id) do update set data = excluded.data, referee = excluded.referee, updated_at = now();
  end loop;
  delete from tiebreak where true;
  return jsonb_build_object('ok', true);
end $$;

-- 裁判登入時認領負責的隊伍：這隊已由別人負責就不行；同一位裁判改選別隊時，原本的隊伍自動釋放。管理員不佔隊伍。
create or replace function public.claim_team(p_pin text, p_name text, p_team int)
returns jsonb language plpgsql security definer set search_path = public, extensions as $$
declare r text := check_pin(p_pin); n text := trim(coalesce(p_name,'')); cur text;
begin
  if r is null then raise exception '密碼錯誤'; end if;
  if n = '' then raise exception '請填寫裁判姓名'; end if;
  if not exists(select 1 from teams where id=p_team) then raise exception '找不到隊伍'; end if;
  if r = 'admin' then return jsonb_build_object('ok', true, 'role', r); end if;
  select referee into cur from team_referee where team_id=p_team for update;
  if cur is not null and cur <> n then
    raise exception '「%」已由 % 負責，請選擇其他隊伍', (select name from teams where id=p_team), cur; end if;
  delete from team_referee where referee=n and team_id<>p_team;
  insert into team_referee(team_id, referee) values(p_team, n) on conflict (team_id) do nothing;
  select referee into cur from team_referee where team_id=p_team;
  if cur is distinct from n then   -- 同時有兩位裁判搶同一隊，只有先到的成功
    raise exception '「%」已由 % 負責，請選擇其他隊伍', (select name from teams where id=p_team), cur; end if;
  return jsonb_build_object('ok', true, 'role', r);
end $$;

-- 釋放隊伍：裁判登出時釋放自己的隊伍；管理員可以解除任何一隊的裁判
create or replace function public.release_team(p_pin text, p_name text, p_team int)
returns void language plpgsql security definer set search_path = public, extensions as $$
declare r text := check_pin(p_pin);
begin
  if r is null then raise exception '密碼錯誤'; end if;
  if r = 'admin' then delete from team_referee where team_id=p_team;
  else delete from team_referee where team_id=p_team and referee=trim(coalesce(p_name,'')); end if;
end $$;

create or replace function public.admin_lock(p_pin text, p_team int, p_game int, p_locked boolean)
returns int language plpgsql security definer set search_path = public, extensions as $$
declare n int;
begin
  if check_pin(p_pin) is distinct from 'admin' then raise exception '需要管理員密碼'; end if;
  update entries set locked=p_locked
   where (p_team is null or team_id=p_team) and (p_game is null or game_id=p_game);
  get diagnostics n = row_count; return n;
end $$;

-- 管理員：清除一隊一個遊戲的資料
create or replace function public.admin_clear(p_pin text, p_team int, p_game int)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if check_pin(p_pin) is distinct from 'admin' then raise exception '需要管理員密碼'; end if;
  delete from entries where team_id=p_team and game_id=p_game;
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

-- 管理員：清空全部成績（活動前測試用）
create or replace function public.admin_reset(p_pin text)
returns void language plpgsql security definer set search_path = public, extensions as $$
begin
  if check_pin(p_pin) is distinct from 'admin' then raise exception '需要管理員密碼'; end if;
  delete from tiebreak where true;
  delete from entries where true;
  delete from team_referee where true;
end $$;

drop function if exists public.submit_score(text,text,int,int,int,boolean);
revoke execute on function public.check_pin(text) from public;
grant  execute on function public.check_pin(text),
  public.submit_entry(text,text,int,int,jsonb,boolean), public.submit_circle(text,text,int,jsonb),
  public.claim_team(text,text,int), public.release_team(text,text,int),
  public.admin_lock(text,int,int,boolean), public.admin_clear(text,int,int),
  public.admin_tiebreak(text,int[]), public.admin_reset(text) to anon, authenticated;

select 'OK' as 結果, (select count(*) from teams) as 隊伍數, (select count(*) from games) as 遊戲數;
