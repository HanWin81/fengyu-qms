# 遊戲分數儀表板

和品質管理平台放在同一個網站，但資料存在**另一個** Supabase 專案。

| 網址 | 用途 |
|---|---|
| `/games/` | 裁判輸入分數（手機） |
| `/games/board.html` | 即時儀表板、管理員確認、頒獎海報 |

## 設定步驟
1. 在 Supabase 新增一個專案（例如 `fengyu-games`）。
2. 打開 `games/supabase/01_games.sql`，把「請改成裁判密碼」「請改成管理員密碼」改成你要的密碼，整段貼到新專案的 SQL Editor 執行。
3. 到新專案的 Project Settings → API，把 Project URL 和 Publishable key 填進 `games/js/config.js`。

要改密碼時，只要重新執行 SQL 裡「這裡改密碼」那一段即可。

## 規則
- 裁判可以輸入所有遊戲（含備用遊戲）的分數。儀表板只顯示有分數的遊戲，總分＝這些遊戲的分數加總，高分排前面。
- 同一格已經有別的裁判填過，送出時會先提醒，確認後才會覆蓋。
- 管理員確認鎖定後，裁判就不能再改那一格。
- 同分時儀表板會出現紅色提醒，也不能產生海報。管理員決定先後後才能產生；之後只要有人改分數，決定好的順序就會自動取消。

字型：`games/font/` 是 Noto Sans TC（SIL Open Font License），用來畫海報。
