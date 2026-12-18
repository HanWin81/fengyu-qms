-- 遊戲二規則更新（2026-12-18）：改成記錄每輪「被鬼抓到的人數」
-- 已經執行過 01_games.sql 的專案，只要把這整段貼到 SQL Editor 執行一次。
-- 只更新資料檢查函式，不會動到密碼和已存的分數。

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

select 'OK' as 結果;
