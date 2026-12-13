# 豐譽 AI 工程品質管理平台

工程品質與缺失管理系統。前端是網頁（之後放在 Vercel 或 Netlify），資料放在 Supabase。

## 第一階段範圍

- Email＋密碼登入（不開放自行註冊，帳號由管理者建立）
- 工地管理：新增、停用／重新啟用（只有管理者可以）
- 照片上傳、平面圖上傳、平面圖缺失標記與筆記
- 儀表板、匯出 Excel、下載照片 ZIP、下載平面圖標記 PDF
- AI 照片分析留到第二階段

## 資料庫設定（只要做一次）

Supabase 專案 fengyu-qms 裡已經有一套資料表（工程處、工地 projects、檢查 inspections、缺失 defects、照片 photos、AI 分析、改善複查、操作紀錄）。第一階段只在上面**補欄位和新表**，不刪除任何東西：

1. **補欄位、新表、匯入 23 個工地**：SQL Editor → New query → 貼上 `supabase/10_extend.sql` → Run。
2. **建立管理者帳號**：Authentication → Users → Add user → Create new user（勾選 Auto Confirm User）。
3. **設成系統管理者**：把 `supabase/11_set_admin.sql` 裡的 Email 和姓名改掉，執行。
4. **關閉自行註冊**：Authentication → Sign In / Providers → 關掉「Allow new users to sign up」。

兩份 SQL 都可以重複執行。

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
