// 共用：資料讀寫與排名計算
(function(){
const C = window.GAME_CFG || {};
const G = window.G = {};
G.ready = !!(C.url && C.key);
if (G.ready) G.sb = supabase.createClient(C.url, C.key, {auth:{persistSession:false, autoRefreshToken:false}});

const err = e => { const m = (e && (e.message || e.error_description)) || String(e); return new Error(/Failed to fetch|NetworkError/i.test(m) ? '網路連線失敗，請稍後再試' : m); };
async function q(p){ const {data, error} = await p; if (error) throw err(error); return data; }

G.load = async () => {
  const [teams, games, entries, tb, claims] = await Promise.all([
    q(G.sb.from('teams').select('*').order('id')),
    q(G.sb.from('games').select('*').order('id')),
    q(G.sb.from('entries').select('*')),
    q(G.sb.from('tiebreak').select('*')),
    q(G.sb.from('team_referee').select('*'))
  ]);
  // 備用遊戲（指尖逃脫戰）不使用：裁判頁、儀表板、海報都不顯示，也不算進總分
  return {teams, games: games.filter(g => !g.backup), entries, tb, claims};
};
G.claims = async () => q(G.sb.from('team_referee').select('*'));
G.rpc = (fn, args) => q(G.sb.rpc(fn, args));
G.checkPin = pin => G.rpc('check_pin', {p_pin: pin});

// 排名：有資料的遊戲（含備用遊戲）分數全部加總，高分在前。同分且管理員未決定先後 → 並列並標記 tie。
G.rank = d => {
  const S = SCORE.compute(d.teams, d.entries);
  // 只顯示有人填過資料的遊戲；一筆都沒有時，先顯示三個正式遊戲
  const used = new Set(); Object.values(S).forEach(o => Object.keys(o).forEach(g => used.add(+g)));
  const main = used.size ? d.games.filter(g => used.has(g.id)) : d.games.filter(g => !g.backup);
  const ord = {}; d.tb.forEach(t => ord[t.team_id] = t.ord);
  const rows = d.teams.map(t => {
    const cells = {}; let total = 0, filled = 0, locked = 0;
    main.forEach(g => {
      const c = S[t.id][g.id]; if (!c) return;
      const e = c.entry || {};
      cells[g.id] = {score: c.score, complete: c.complete, detail: c.detail, wait: c.wait, locked: !!e.locked, referee: e.referee || '', updated_at: e.updated_at || ''};
      total += c.score || 0; if (c.complete) filled++; if (e.locked) locked++;
    });
    return {id: t.id, name: t.name, cells, total, filled, locked, any: Object.keys(cells).length > 0};
  });
  rows.sort((a, b) => b.total - a.total || a.id - b.id);
  const groups = []; let i = 0;
  while (i < rows.length) {
    let j = i; while (j < rows.length && rows[j].total === rows[i].total) j++;
    const g = rows.slice(i, j);
    const resolved = g.length > 1 && g.every(r => ord[r.id] != null);
    if (resolved) g.sort((a, b) => ord[a.id] - ord[b.id]);
    g.forEach((r, k) => { r.rank = resolved ? i + 1 + k : i + 1; r.tie = g.length > 1 && !resolved; r.tbDone = resolved; });
    rows.splice(i, g.length, ...g);
    if (g.length > 1) groups.push({total: g[0].total, teams: g, resolved, active: g.some(r => r.any)});
    i = j;
  }
  const need = main.length * d.teams.length;
  const nFilled = rows.reduce((a, r) => a + r.filled, 0), nLocked = rows.reduce((a, r) => a + r.locked, 0);
  return {rows, main, groups, ties: groups.filter(g => !g.resolved && g.active), need, nFilled, nLocked};
};

G.esc = s => String(s == null ? '' : s).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
G.time = t => { const d = new Date(t); return d.toLocaleTimeString('zh-TW', {hour:'2-digit', minute:'2-digit', second:'2-digit', hour12:false}); };
G.toast = (msg, bad) => {
  let el = document.getElementById('toast');
  if (!el) { el = document.createElement('div'); el.id = 'toast'; document.body.appendChild(el); }
  el.textContent = msg; el.className = 'show' + (bad ? ' bad' : '');
  clearTimeout(G._tt); G._tt = setTimeout(() => el.className = '', 2600);
};
})();
