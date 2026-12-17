# 豐譽 AI 工程品質管理平台

工程品質與缺失管理系統。前端是網頁，放在 Cloudflare Pages，資料放在 Supabase。

## 第一階段範圍

- Email＋密碼登入（不開放自行註冊，帳號由管理者建立）
- 工地管理：新增、停用／重新啟用（只有管理者可以）
- 照片上傳、平面圖上傳、平面圖缺失標記與筆記
- 儀表板、匯出 Excel、下載照片 ZIP、下載平面圖標記 PDF
- AI 照片分析留到第二階段

## 資料庫設定（只要做一次）

Supabase 專案 fengyu-qms 裡已經有一套資料表（工程處、工地 projects、檢查 inspections、缺失 defects、照片 photos、AI 分析、改善複查、操作紀錄）。第一階段只在上面**補欄位和新表**，不刪除任何東西：

1. **補欄位、新表、匯入 23 個工地**：SQL Editor → New query → 貼上 `supabase/10_extend.sql` → Run。
2. **AI分析頁結果表**：執行 `supabase/12_photo_reviews.sql`。
3. **建立管理者帳號**：Authentication → Users → Add user → Create new user（勾選 Auto Confirm User）。
4. **設成系統管理者**：把 `supabase/11_set_admin.sql` 裡的 Email 和姓名改掉，執行。
5. **關閉自行註冊**：Authentication → Sign In / Providers → 關掉「Allow new users to sign up」。

兩份 SQL 都可以重複執行。

## 網站檔案

| 檔案 | 內容 |
|---|---|
| `index.html` | 畫面（由第一階段 UI 原型改成接資料庫） |
| `js/config.js` | Supabase 網址和 publishable key（只能放 publishable key） |
| `js/db.js` | 資料存取：登入、讀取、上傳照片與平面圖、儲存標記和 AI 分析結果 |
| `js/supabase.js` | Supabase 官方 JavaScript 套件 2.120.0（固定版本，不依賴外部 CDN） |

不需要編譯，任何靜態網站主機都可以直接放。

## 部署到 Cloudflare Pages

網站放在 Cloudflare Pages，和 GitHub 連動：推到正式分支 `claude/phase1-database` 後會自動重新部署，幾分鐘後網址上就是新版。遊戲儀表板（`/games/`）跟著同一個網站一起部署。

第一次設定（已設定過就不用再做）：
1. 到 dash.cloudflare.com → Workers & Pages → 建立 → Pages → 連接到 Git → 選 `HanWin81/fengyu-qms`。
2. 正式分支（Production branch）選 `claude/phase1-database`。
3. 架構預設（Framework preset）選 **None**，建置命令留空，建置輸出目錄填 `/` → 儲存並部署。
4. 部署完成後會得到網址（`https://專案名稱.pages.dev`，或你綁定的自訂網域）。
5. 回到 Supabase：Authentication → URL Configuration，把 **Site URL** 改成這個網址，**Redirect URLs** 也加入這個網址（忘記密碼信的連結才會導回網站）。

確認有沒有上線：Cloudflare → Workers & Pages → 點這個網站 → 部署（Deployments），最新一筆應該是剛推上去的那次修改。其他分支會產生預覽網址，不影響正式網址。

## 帳號管理（目前用 Supabase 後台）

1. Authentication → Users → Add user → Create new user（勾選 Auto Confirm User）。
2. 在 SQL Editor 設定角色與單位，例如工地人員：

```sql
insert into public.profiles (id, name, role, department_id, is_active)
select u.id, '王小明', 'site', (select id from public.departments where name = '北區工程處'), true
from auth.users u where u.email = 'someone@example.com'
on conflict (id) do update set name = excluded.name, role = excluded.role, department_id = excluded.department_id, is_active = true;

-- 工地人員要加入負責的工地才看得到
insert into public.project_members (user_id, project_id)
select u.id, p.id from auth.users u, public.projects p
where u.email = 'someone@example.com' and p.name in ('南東', '食藥署')
on conflict do nothing;
```

角色：`admin` 系統管理者、`qa` 品保中心（這兩種歸屬總公司，看得到全部工地）、`site` 工地人員（歸屬工程處，只看得到被加入的工地）。

## `10_extend.sql` 補了什麼

| 項目 | 內容 |
|---|---|
| `projects` 新欄位 | `state` 在建／完工、`progress` 實際進度、`project_type` 公共／民間；`is_active=false` 當作「停用」 |
| `defects` 新欄位 | `manual_kind` 現場人工判斷的缺失性質（n 一般、c 共同性） |
| `category_trades` | 一個缺失類別可以屬於多個工種（從現有的 trade_id 帶入） |
| `floor_plans` | 平面圖（單一樓層或標準層），檔案放在現有的 `site-photos` 空間「工地 id/plans/」 |
| `plan_marks` | 每個工地每個樓層的缺失標記點和筆記 |
| 權限 | 新表沿用 `can_access_project()`；停用的工地不能再新增檢查紀錄、平面圖和標記 |

## 角色（沿用現有設計）

- `admin` 系統管理者、`qa` 品保中心：歸屬總公司，可以看全部工地。
- `site` 工地使用者：歸屬工程處，只看得到被加入（project_members）的工地。
- 工地的新增、修改、停用只有 admin 可以做。

## 安全提醒

前端只會用 **anon（publishable）key**。**service_role／secret key 絕對不要放進程式或傳給別人**，那把可以繞過所有權限。
