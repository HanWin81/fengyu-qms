# 豐譽 AI 工程品質管理平台

工程品質與缺失管理系統。前端是網頁（之後放在 Vercel 或 Netlify），資料放在 Supabase。

## 第一階段範圍

- Email＋密碼登入（不開放自行註冊，帳號由管理者建立）
- 工地管理：新增、停用／重新啟用（只有管理者可以）
- 照片上傳、平面圖上傳、平面圖缺失標記與筆記
- 儀表板、匯出 Excel、下載照片 ZIP、下載平面圖標記 PDF
- AI 照片分析留到第二階段

## 資料庫設定（只要做一次）

在 Supabase 後台（專案 fengyu-qms）依序做：

1. **建立資料表**：左側 SQL Editor → New query → 貼上 `supabase/01_schema.sql` 全部內容 → Run。
2. **匯入 23 個工地和缺失類別**：同樣方式執行 `supabase/02_seed.sql`。
3. **關閉自行註冊**：Authentication → Sign In / Providers → 關掉「Allow new users to sign up」。
4. **建立管理者帳號**：Authentication → Users → Add user → Create new user，填 Email 和密碼，勾選 Auto Confirm User。
5. **設成管理者**：把 `supabase/03_set_admin.sql` 裡的 Email 換成上一步的帳號，執行。

兩份 SQL 都可以重複執行，不會重複新增資料。

## 資料表

| 資料表 | 內容 |
|---|---|
| `profiles` | 使用者姓名、角色（admin 管理者／manager 主管／inspector 現場人員）、工程處 |
| `sites` | 工地：工程處、名稱、公共／民間、在建／完工、實際進度、是否停用 |
| `defect_categories` | 缺失類別和所屬工種（一個類別可屬於多個工種） |
| `plans` | 平面圖：各樓層或標準層（多個樓層共用一張） |
| `plan_marks` | 每個工地每個樓層的缺失標記點和筆記 |
| `photos` | 缺失照片和現場填寫內容，照片編號 PH-YYYYMMDD-NNNN 自動產生；AI 欄位第二階段使用 |

檔案（照片、平面圖）放在 Storage 的 `photos`、`plans` 兩個私人空間，登入後才能看。

## 權限

- 沒登入：什麼都看不到。
- 登入的人：可以看全部資料，上傳照片、平面圖、標記和筆記。停用的工地不能再上傳。
- 管理者：另外可以新增、修改、停用工地，刪除任何人的資料，修改帳號角色。

## 安全提醒

前端只會用 **anon（publishable）key**。**service_role／secret key 絕對不要放進程式或傳給別人**，那把可以繞過所有權限。
