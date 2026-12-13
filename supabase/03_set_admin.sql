-- 把一個帳號設成管理者（admin）。
-- 用法：先在 Authentication → Users 建立帳號，再把下面的 Email 改成那個帳號，然後 Run。
update public.profiles
set role = 'admin', name = '管理者'
where id = (select id from auth.users where email = 'admin@example.com');

-- 確認結果（應該看到 role = admin）
select u.email, p.name, p.role
from public.profiles p join auth.users u on u.id = p.id
order by p.created_at;
