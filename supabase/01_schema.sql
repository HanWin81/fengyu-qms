-- 豐譽 AI 工程品質管理平台：資料表結構（第一階段）
-- 用法：Supabase 後台 → SQL Editor → 貼上整份 → Run。可以重複執行。

-- ───────── 使用者資料 ─────────
create table if not exists public.profiles (
  id         uuid primary key references auth.users (id) on delete cascade,
  name       text not null default '',
  role       text not null default 'inspector' check (role in ('admin', 'manager', 'inspector')),
  dept       text,
  created_at timestamptz not null default now()
);
comment on table public.profiles is '使用者：admin 管理者（可管理工地、帳號）、manager 主管、inspector 現場人員';

-- 新帳號建立時自動產生 profile
create or replace function public.handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, name)
  values (new.id, coalesce(new.raw_user_meta_data ->> 'name', split_part(new.email, '@', 1)))
  on conflict (id) do nothing;
  return new;
end $$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

create or replace function public.is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from public.profiles where id = auth.uid() and role = 'admin')
$$;

-- ───────── 工地 ─────────
create table if not exists public.sites (
  id         bigint generated always as identity primary key,
  dept       text not null check (dept in ('北區工程處', '宜蘭工程處', '中區工程處', '臺南工程處', '高屏工程處')),
  name       text not null unique,
  type       text check (type in ('公共工程', '民間工程')),
  state      text not null default '在建' check (state in ('在建', '完工')),
  progress   numeric(5, 2) check (progress between 0 and 100),
  active     boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on column public.sites.type   is '公共工程／民間工程；null 為尚未分類';
comment on column public.sites.active is 'false = 已停用（資料保留，選單不顯示）';

-- ───────── 工種與缺失類別 ─────────
create table if not exists public.defect_categories (
  name   text primary key,
  trades text[] not null default '{}'
);
comment on table public.defect_categories is '缺失類別；一個類別可以屬於多個工種';

-- ───────── 平面圖 ─────────
create table if not exists public.plans (
  id           bigint generated always as identity primary key,
  site_id      bigint not null references public.sites (id) on delete cascade,
  kind         text not null check (kind in ('floor', 'standard')),
  floors       int[] not null check (cardinality(floors) >= 1),
  label        text not null default '',
  storage_path text not null,
  file_name    text not null default '',
  aspect       numeric not null default 0.75,
  created_by   uuid references auth.users (id) default auth.uid(),
  created_at   timestamptz not null default now()
);
comment on column public.plans.floors is '樓層代碼：1F=1、B1=-1、RF=1000、R2F=1002；標準層可包含多個樓層';
create index if not exists plans_site_idx on public.plans (site_id);

-- ───────── 平面圖缺失標記與筆記（一個工地一個樓層一列） ─────────
create table if not exists public.plan_marks (
  site_id    bigint not null references public.sites (id) on delete cascade,
  floor      int not null,
  pins       jsonb not null default '[]',
  notes      jsonb not null default '[]',
  updated_by uuid references auth.users (id) default auth.uid(),
  updated_at timestamptz not null default now(),
  primary key (site_id, floor)
);
comment on column public.plan_marks.pins  is '[{x,y,c}]：x、y 為百分比位置，c=true 為共同性缺失（紅），false 為一般缺失（藍）';
comment on column public.plan_marks.notes is '畫筆、文字、圖形筆記（與原型相同格式）';

-- ───────── 缺失照片 ─────────
create table if not exists public.photo_counters (
  day date primary key,
  n   int not null
);

create table if not exists public.photos (
  id             uuid primary key default gen_random_uuid(),
  code           text unique,
  site_id        bigint not null references public.sites (id) on delete cascade,
  building       text not null default '',
  floor          int,
  location       text not null default '',
  trade          text not null default '',
  category       text not null default '',
  description    text not null default '',
  manual_kind    text not null default 'n' check (manual_kind in ('n', 'c')),
  inspected_on   date not null default current_date,
  storage_path   text not null,
  file_name      text not null default '',
  -- AI 分析（第二階段使用）
  status         text not null default 'pending' check (status in ('pending', 'analyzed', 'confirmed', 'rejected')),
  ai_category    text,
  ai_confidence  numeric(4, 3),
  ai_kind        text check (ai_kind in ('n', 'c')),
  final_category text,
  final_kind     text check (final_kind in ('n', 'c')),
  basis_manual   text,
  manual_desc    text,
  manual_fix     text,
  manual_prevent text,
  uploaded_by    uuid references auth.users (id) default auth.uid(),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);
comment on column public.photos.code        is '照片編號，例如 PH-20261208-0001（自動產生）';
comment on column public.photos.manual_kind is '現場人工判斷：n 一般缺失、c 共同性缺失';
create index if not exists photos_site_idx on public.photos (site_id, building, floor);

-- 自動產生照片編號 PH-YYYYMMDD-NNNN（每天從 0001 開始）
create or replace function public.photo_code() returns trigger
language plpgsql security definer set search_path = public as $$
declare d date := (now() at time zone 'Asia/Taipei')::date; k int;
begin
  if new.code is null then
    insert into public.photo_counters as c (day, n) values (d, 1)
      on conflict (day) do update set n = c.n + 1
      returning n into k;
    new.code := 'PH-' || to_char(d, 'YYYYMMDD') || '-' || lpad(k::text, 4, '0');
  end if;
  return new;
end $$;
drop trigger if exists photos_code on public.photos;
create trigger photos_code before insert on public.photos
  for each row execute function public.photo_code();

create or replace function public.touch() returns trigger language plpgsql as $$
begin new.updated_at := now(); return new; end $$;
drop trigger if exists sites_touch on public.sites;
create trigger sites_touch before update on public.sites for each row execute function public.touch();
drop trigger if exists photos_touch on public.photos;
create trigger photos_touch before update on public.photos for each row execute function public.touch();
drop trigger if exists marks_touch on public.plan_marks;
create trigger marks_touch before update on public.plan_marks for each row execute function public.touch();

-- ───────── 權限（Row Level Security） ─────────
-- 規則：登入的人都可以看全部資料、上傳照片、平面圖和標記；
--       工地的新增、停用、修改，以及刪除資料，只有 admin 可以做；
--       沒登入的人什麼都看不到。
alter table public.profiles          enable row level security;
alter table public.sites             enable row level security;
alter table public.defect_categories enable row level security;
alter table public.plans             enable row level security;
alter table public.plan_marks        enable row level security;
alter table public.photos            enable row level security;
alter table public.photo_counters    enable row level security;

do $$
declare t text;
begin
  -- 先清掉舊的規則，讓這份檔案可以重複執行
  for t in select policyname || ' on public.' || tablename from pg_policies
           where schemaname = 'public' and policyname like 'qms_%' loop
    execute 'drop policy ' || t;
  end loop;
end $$;

create policy qms_profiles_read  on public.profiles for select to authenticated using (true);
create policy qms_profiles_self  on public.profiles for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (public.is_admin() or (id = auth.uid() and role = (select p.role from public.profiles p where p.id = auth.uid())));

create policy qms_sites_read     on public.sites for select to authenticated using (true);
create policy qms_sites_insert   on public.sites for insert to authenticated with check (public.is_admin());
create policy qms_sites_update   on public.sites for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy qms_sites_delete   on public.sites for delete to authenticated using (public.is_admin());

create policy qms_cats_read      on public.defect_categories for select to authenticated using (true);
create policy qms_cats_insert    on public.defect_categories for insert to authenticated with check (true);
create policy qms_cats_update    on public.defect_categories for update to authenticated using (true) with check (true);

create policy qms_plans_read     on public.plans for select to authenticated using (true);
create policy qms_plans_insert   on public.plans for insert to authenticated
  with check (exists (select 1 from public.sites s where s.id = site_id and s.active));
create policy qms_plans_delete   on public.plans for delete to authenticated using (created_by = auth.uid() or public.is_admin());

create policy qms_marks_read     on public.plan_marks for select to authenticated using (true);
create policy qms_marks_insert   on public.plan_marks for insert to authenticated
  with check (exists (select 1 from public.sites s where s.id = site_id and s.active));
create policy qms_marks_update   on public.plan_marks for update to authenticated
  using (true) with check (exists (select 1 from public.sites s where s.id = site_id and s.active));

create policy qms_photos_read    on public.photos for select to authenticated using (true);
create policy qms_photos_insert  on public.photos for insert to authenticated
  with check (exists (select 1 from public.sites s where s.id = site_id and s.active));
create policy qms_photos_update  on public.photos for update to authenticated using (true) with check (true);
create policy qms_photos_delete  on public.photos for delete to authenticated using (uploaded_by = auth.uid() or public.is_admin());
-- photo_counters 只由觸發程序使用，不開放直接讀寫

-- ───────── 檔案儲存空間（照片、平面圖） ─────────
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('photos', 'photos', false, 20971520, array['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']),
       ('plans',  'plans',  false, 20971520, array['image/jpeg', 'image/png', 'image/webp'])
on conflict (id) do nothing;

do $$
declare t text;
begin
  for t in select policyname from pg_policies
           where schemaname = 'storage' and tablename = 'objects' and policyname like 'qms_%' loop
    execute 'drop policy ' || quote_ident(t) || ' on storage.objects';
  end loop;
end $$;

create policy qms_files_read   on storage.objects for select to authenticated using (bucket_id in ('photos', 'plans'));
create policy qms_files_insert on storage.objects for insert to authenticated with check (bucket_id in ('photos', 'plans'));
create policy qms_files_delete on storage.objects for delete to authenticated
  using (bucket_id in ('photos', 'plans') and (owner = auth.uid() or public.is_admin()));
