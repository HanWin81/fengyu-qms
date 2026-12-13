-- 豐譽 AI 工程品質管理平台：第一階段補充（配合現有資料表，只新增、不刪除）
-- 用法：Supabase 後台 → SQL Editor → New query → 貼上整份 → Run。可以重複執行。

-- ───────── 1. 工地（projects）補欄位：在建／完工、實際進度、公共／民間 ─────────
alter table public.projects add column if not exists state        text not null default '在建';
alter table public.projects add column if not exists progress     numeric(5, 2);
alter table public.projects add column if not exists project_type text;
alter table public.projects alter column started_on drop not null;   -- 舊工地不一定知道開工日

do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'projects_state_chk') then
    alter table public.projects add constraint projects_state_chk check (state in ('在建', '完工'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 'projects_progress_chk') then
    alter table public.projects add constraint projects_progress_chk check (progress between 0 and 100);
  end if;
  if not exists (select 1 from pg_constraint where conname = 'projects_type_chk') then
    alter table public.projects add constraint projects_type_chk check (project_type in ('公共工程', '民間工程'));
  end if;
end $$;
comment on column public.projects.state        is '在建／完工';
comment on column public.projects.progress     is '實際進度（%）';
comment on column public.projects.project_type is '公共工程／民間工程；空白為尚未分類';
comment on column public.projects.is_active    is 'false = 已停用（資料保留，選單不顯示，不能再上傳）';

-- ───────── 2. 缺失（defects）補欄位：現場人工判斷的缺失性質 ─────────
alter table public.defects add column if not exists manual_kind text not null default 'n';
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 'defects_manual_kind_chk') then
    alter table public.defects add constraint defects_manual_kind_chk check (manual_kind in ('n', 'c'));
  end if;
end $$;
comment on column public.defects.manual_kind is '現場人工判斷：n 一般缺失、c 共同性缺失';

-- ───────── 3. 一個缺失類別可以屬於多個工種 ─────────
create table if not exists public.category_trades (
  category_id uuid not null references public.defect_categories (id) on delete cascade,
  trade_id    uuid not null references public.trades (id) on delete cascade,
  primary key (category_id, trade_id)
);
insert into public.category_trades (category_id, trade_id)
select id, trade_id from public.defect_categories where trade_id is not null
on conflict do nothing;
alter table public.category_trades enable row level security;
drop policy if exists ct_read  on public.category_trades;
drop policy if exists ct_admin on public.category_trades;
create policy ct_read  on public.category_trades for select to authenticated using (true);
create policy ct_admin on public.category_trades for all to authenticated
  using (app_role() = 'admin') with check (app_role() = 'admin');

-- ───────── 4. 平面圖 ─────────
-- 檔案放在現有的 site-photos 空間，路徑「工地 id/plans/檔名」，沿用現有的檔案權限。
create table if not exists public.floor_plans (
  id           uuid primary key default gen_random_uuid(),
  project_id   uuid not null references public.projects (id) on delete cascade,
  kind         text not null check (kind in ('floor', 'standard')),
  floors       text[] not null check (cardinality(floors) >= 1),
  label        text not null default '',
  storage_path text not null,
  file_name    text not null default '',
  aspect       numeric not null default 0.75,
  created_by   uuid not null default auth.uid() references auth.users (id),
  created_at   timestamptz not null default now()
);
comment on table  public.floor_plans        is '平面圖：floor 為單一樓層，standard 為多個樓層共用的標準層';
comment on column public.floor_plans.floors is '樓層，例如 {3F}、{5F,6F,7F}、{B1}、{RF}';
create index if not exists floor_plans_project_idx on public.floor_plans (project_id);

-- ───────── 5. 平面圖缺失標記與筆記（一個工地一個樓層一列） ─────────
create table if not exists public.plan_marks (
  project_id uuid not null references public.projects (id) on delete cascade,
  floor      text not null,
  pins       jsonb not null default '[]',
  notes      jsonb not null default '[]',
  updated_by uuid default auth.uid() references auth.users (id),
  updated_at timestamptz not null default now(),
  primary key (project_id, floor)
);
comment on column public.plan_marks.pins  is '[{x,y,c}]：x、y 為百分比位置，c=true 為共同性缺失（紅），false 為一般缺失（藍）';
comment on column public.plan_marks.notes is '畫筆、文字、圖形筆記';

create or replace function public.plan_marks_touch() returns trigger
language plpgsql as $$
begin new.updated_at := now(); new.updated_by := coalesce(auth.uid(), new.updated_by); return new; end $$;
drop trigger if exists plan_marks_touch on public.plan_marks;
create trigger plan_marks_touch before insert or update on public.plan_marks
  for each row execute function public.plan_marks_touch();

-- 工地是否啟用（停用的工地不能再新增檢查、平面圖、標記）
create or replace function public.project_active(pid uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select coalesce((select is_active from projects where id = pid), false)
$$;

alter table public.floor_plans enable row level security;
alter table public.plan_marks  enable row level security;
drop policy if exists fp_read   on public.floor_plans;
drop policy if exists fp_insert on public.floor_plans;
drop policy if exists fp_delete on public.floor_plans;
drop policy if exists pm2_read   on public.plan_marks;
drop policy if exists pm2_insert on public.plan_marks;
drop policy if exists pm2_update on public.plan_marks;
drop policy if exists pm2_delete on public.plan_marks;
create policy fp_read   on public.floor_plans for select to authenticated using (can_access_project(project_id));
create policy fp_insert on public.floor_plans for insert to authenticated
  with check (can_access_project(project_id) and project_active(project_id) and created_by = auth.uid());
create policy fp_delete on public.floor_plans for delete to authenticated
  using (can_access_project(project_id) and (created_by = auth.uid() or is_staff()));
create policy pm2_read   on public.plan_marks for select to authenticated using (can_access_project(project_id));
create policy pm2_insert on public.plan_marks for insert to authenticated
  with check (can_access_project(project_id) and project_active(project_id));
create policy pm2_update on public.plan_marks for update to authenticated
  using (can_access_project(project_id)) with check (can_access_project(project_id) and project_active(project_id));
create policy pm2_delete on public.plan_marks for delete to authenticated using (is_staff());

-- 停用的工地不能再新增檢查紀錄（照片和缺失都要掛在檢查紀錄下，所以也一起擋住）
drop policy if exists insp_active on public.inspections;
create policy insp_active on public.inspections as restrictive for insert to authenticated
  with check (project_active(project_id));

grant select, insert, update, delete on public.category_trades, public.floor_plans, public.plan_marks to authenticated;

-- ───────── 6. 匯入 23 個工地（來源：各工地進度目前進度及追蹤事項202611.xlsx） ─────────
-- 已經有同名工地就跳過，不會覆蓋。
insert into public.projects (department_id, name, state, progress, is_active)
select d.id, v.name, v.state, v.progress, true
from (values
  ('北區工程處', '食藥署', '在建', 94.83),
  ('北區工程處', '南港BOT', '完工', null::numeric),
  ('北區工程處', '南東', '在建', 74.44),
  ('北區工程處', 'CDC', '在建', 4.56),
  ('北區工程處', '公西', '在建', 5.14),
  ('北區工程處', '新光合纖', '在建', 22.34),
  ('宜蘭工程處', '坤門', '在建', 14.22),
  ('宜蘭工程處', '太和段', '在建', 20.41),
  ('宜蘭工程處', '立行倉儲', '在建', 61.8),
  ('中區工程處', '台水(台中)', '在建', 79.01),
  ('中區工程處', '東仁(虎尾)', '在建', 61.57),
  ('中區工程處', '朴子(嘉義)', '在建', 12.8),
  ('中區工程處', '水湳', '在建', null::numeric),
  ('臺南工程處', '豐泰', '完工', null::numeric),
  ('臺南工程處', '億載', '在建', 42.41),
  ('臺南工程處', '川湖', '在建', 23.91),
  ('臺南工程處', '平實', '在建', 4.85),
  ('臺南工程處', '世聯', '在建', 39.04),
  ('高屏工程處', '前金', '在建', 91.63),
  ('高屏工程處', '佛教堂', '在建', 23.99),
  ('高屏工程處', '中油綠能', '在建', 6.08),
  ('高屏工程處', '屏科(一期)(育兒園)', '完工', null::numeric),
  ('高屏工程處', '屏科(二期)(球場國中部)', '在建', 77.64)
) as v (dept, name, state, progress)
join public.departments d on d.name = v.dept
where not exists (select 1 from public.projects p where p.name = v.name);

-- 確認結果：應該看到 5 個工程處，共 23 個工地
select d.name as 工程處, count(p.id) as 工地數
from public.departments d left join public.projects p on p.department_id = d.id
where not d.is_hq
group by d.name order by d.name;
