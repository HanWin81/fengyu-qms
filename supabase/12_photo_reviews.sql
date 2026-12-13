-- 「AI分析」頁的分析與確認結果（每張照片一列）
-- 第一階段的 AI 分析是依照同一工地、同一棟、同一缺失類別出現的樓層數做統計判斷，
-- 結果和人工修改（修正類別、缺失性質、判斷依據、人工說明／改善／預防）存在這裡。
-- 第二階段接上真正的 AI 後，AI 原始結果會寫進現有的 ai_results／defects 欄位。
-- 用法：SQL Editor → New query → 貼上整份 → Run。可以重複執行。

create table if not exists public.photo_reviews (
  photo_id   uuid primary key references public.photos (id) on delete cascade,
  project_id uuid not null references public.projects (id) on delete cascade,
  data       jsonb not null default '{}',
  updated_by uuid default auth.uid() references auth.users (id),
  updated_at timestamptz not null default now()
);
comment on table public.photo_reviews is 'AI分析頁每張照片的分析狀態與人工修改內容';

create or replace function public.photo_reviews_touch() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  new.project_id := (select project_id from photos where id = new.photo_id);
  new.updated_at := now();
  new.updated_by := coalesce(auth.uid(), new.updated_by);
  return new;
end $$;
drop trigger if exists photo_reviews_touch on public.photo_reviews;
create trigger photo_reviews_touch before insert or update on public.photo_reviews
  for each row execute function public.photo_reviews_touch();

alter table public.photo_reviews enable row level security;
drop policy if exists prv_read   on public.photo_reviews;
drop policy if exists prv_insert on public.photo_reviews;
drop policy if exists prv_update on public.photo_reviews;
create policy prv_read   on public.photo_reviews for select to authenticated using (can_access_project(project_id));
create policy prv_insert on public.photo_reviews for insert to authenticated with check (can_access_project(project_id));
create policy prv_update on public.photo_reviews for update to authenticated
  using (can_access_project(project_id)) with check (can_access_project(project_id));
grant select, insert, update on public.photo_reviews to authenticated;
