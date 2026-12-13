-- 把一個帳號設成系統管理者（admin，歸屬總公司）。
-- 用法：先在 Authentication → Users → Add user 建立帳號，
--       再把下面兩處的內容改掉（Email、姓名），然後 Run。可以重複執行。
insert into public.profiles (id, name, role, department_id, is_active)
select u.id, '管理者', 'admin', (select id from public.departments where is_hq limit 1), true
from auth.users u
where u.email = 'admin@example.com'
on conflict (id) do update
  set role = 'admin', department_id = excluded.department_id, is_active = true;

-- 確認結果：應該看到這個 Email，角色 admin，單位 總公司
select u.email, p.name as 姓名, p.role as 角色, d.name as 單位
from public.profiles p
join auth.users u on u.id = p.id
left join public.departments d on d.id = p.department_id
order by p.created_at;
