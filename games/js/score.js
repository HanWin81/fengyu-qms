// 計分規則（依 2027 尾牙上午團康遊戲計畫書 v9）
// 裁判只上傳各關卡的原始資料，這裡換算成各遊戲分數。儀表板、裁判頁、海報都用這一份。
(function(){
const JUDGES = 8;                              // 齊心大挑戰評分裁判人數
const SPRINT = [20, 9, 8, 7, 6, 5, 4, 3];      // 球球相傳 速跑 第 1～8 名
const RELAY  = [40, 35, 30, 25, 20, 15, 10, 5]; // 球球相傳 20 人接力 第 1～8 名
const BALLS  = [40, 35, 30, 25, 20, 15, 10, 5]; // 球球相傳 智取球來 第 1～8 名（球數多的名次前）
const G5 = [{name: '數字大集合', done: 6, max: 24}, {name: '文字大集合', done: 6, max: 24}, {name: '仿生大集合', done: 8, max: 32}];
const num = v => typeof v === 'number' && isFinite(v) ? v : null;
const bool = v => typeof v === 'boolean' ? v : null;
const at = (a, i) => Array.isArray(a) ? a[i] : undefined;

// 並列名次：比自己好的隊伍數 + 1（同成績同名次，下一名跳號）
function compRank(list, better){ const r = {}; list.forEach(a => r[a.id] = 1 + list.filter(b => better(b, a)).length); return r; }

function fmtT(s){ if (s == null) return '—'; if (s === -1) return '未完成'; const m = Math.floor(s / 60), x = s - m * 60; return (m ? m + '分' : '') + (Math.round(x * 10) / 10) + '秒'; }

// 遊戲一 反應大作戰：只填神隊友回歸剩餘人數，26↑ 100、10～25 80、9↓ 60
function g1(d){
  const r = [d.r1, d.r2, d.r3, d.r4].map(num), last = r[3];
  return {score: last == null ? null : last >= 26 ? 100 : last >= 10 ? 80 : 60, complete: last != null,
    detail: last == null ? '剩餘人數未填' : `剩 ${last} 人`, wait: last == null ? '剩餘人數尚未填' : ''};
}
// 遊戲二 拖鞋擲瓶鬼抓人：三輪投中總數 ×7÷3（四捨五入，最高 70）＋ 抓到人的鬼數 ×10
function g2(d){
  const h = [0, 1, 2].map(i => num(at(d.hits, i))), gh = [0, 1, 2].map(i => bool(at(d.ghost, i)));
  const hs = h.reduce((a, x) => a + (x || 0), 0), gs = gh.filter(x => x).length;
  const any = h.some(x => x != null) || gh.some(x => x != null);
  const throwPts = Math.min(70, Math.round(hs * 7 / 3));
  return {score: any ? throwPts + gs * 10 : null, complete: h.every(x => x != null) && gh.every(x => x != null),
    detail: `投中 ${h.map(x => x == null ? '—' : x).join('/')}（${throwPts}分）・鬼 ${gh.map(x => x == null ? '—' : x ? '✓' : '✗').join('')}（${gs * 10}分）`};
}
// 遊戲三 球球相傳：智取球來、速跑、接力都依 8 隊排名給分（要等 8 隊都填完；同成績同名次同分）
function g3all(teams, E){
  const d = id => (E[id] || {})[3] ? E[id][3].data : null;
  const sp = teams.map(t => ({id: t.id, v: d(t.id) ? num(d(t.id).sprint) : null}));
  const rl = teams.map(t => ({id: t.id, t: d(t.id) ? num(d(t.id).relayT) : null}));
  const bl = teams.map(t => ({id: t.id, v: d(t.id) ? num(d(t.id).balls) : null}));
  const blReady = bl.every(x => x.v != null);
  const blR = blReady ? compRank(bl, (a, b) => a.v > b.v) : {};
  const spReady = sp.every(x => x.v != null);
  const rlReady = rl.every(x => x.t != null);
  const spKey = x => x.v === -1 ? Infinity : x.v;
  const spR = spReady ? compRank(sp, (a, b) => spKey(a) < spKey(b)) : {};
  const rlR = rlReady ? compRank(rl, (a, b) => a.t < b.t) : {};
  const out = {};
  teams.forEach(t => {
    const x = d(t.id); if (!x) return;
    const balls = num(x.balls), s1 = blReady ? BALLS[blR[t.id] - 1] : null;
    const s2 = spReady ? SPRINT[spR[t.id] - 1] : null, s3 = rlReady ? RELAY[rlR[t.id] - 1] : null;
    const any = s1 != null || s2 != null || s3 != null;
    const waitOthers = (!blReady && balls != null) || (!spReady && num(x.sprint) != null) || (!rlReady && num(x.relayT) != null);
    out[t.id] = {score: any ? (s1 || 0) + (s2 || 0) + (s3 || 0) : null, complete: s1 != null && s2 != null && s3 != null,
      detail: `取球 ${balls == null ? '—' : balls + '顆'}（${s1 == null ? '—' : '第' + blR[t.id] + '名 ' + s1}）・速跑 ${fmtT(num(x.sprint))}（${s2 == null ? '—' : '第' + spR[t.id] + '名 ' + s2}）・接力 ${fmtT(num(x.relayT))}（${s3 == null ? '—' : '第' + rlR[t.id] + '名 ' + s3}）`,
      wait: waitOthers ? '排名分等 8 隊都填完' : ''};
  });
  return out;
}
// 備用遊戲一 指尖逃脫戰：每輪 抓到＋逃脫（最高 32），三輪加總；任一輪 32 分再加 4，最高 100
function g4(d){
  const c = [0, 1, 2].map(i => num(at(d.c, i))), e = [0, 1, 2].map(i => num(at(d.e, i)));
  const rounds = [0, 1, 2].map(i => c[i] == null && e[i] == null ? null : (c[i] || 0) + (e[i] || 0));
  const any = rounds.some(x => x != null), bonus = rounds.some(x => x === 32) ? 4 : 0;
  return {score: any ? Math.min(100, rounds.reduce((a, x) => a + (x || 0), 0) + bonus) : null, complete: c.every(x => x != null) && e.every(x => x != null),
    detail: '每輪 ' + rounds.map(x => x == null ? '—' : x).join('/') + (bonus ? '・滿分加 4' : '')};
}
// 備用遊戲二 齊心大挑戰：每關 5 分鐘內完成（6/6/8 分）＋ 裁判評分平均（四捨五入）
function g5(d, js){
  const done = [0, 1, 2].map(i => bool(at(d && d.done, i)));
  let any = false, tot = 0, complete = true; const parts = [];
  G5.forEach((s, i) => {
    const sc = js.filter(j => j.stage === i + 1).map(j => j.score);
    const avg = sc.length ? Math.round(sc.reduce((a, x) => a + x, 0) / sc.length) : null;
    const p = (done[i] ? s.done : 0) + (avg || 0);
    if (done[i] != null || avg != null) any = true;
    if (done[i] == null || sc.length < JUDGES) complete = false;
    tot += p;
    parts.push(`${s.name.slice(0, 2)} ${done[i] == null ? '—' : done[i] ? '完成' : '未完成'}＋評${avg == null ? '—' : avg}（${sc.length}/${JUDGES}位）`);
  });
  return {score: any ? tot : null, complete, detail: parts.join('・'), wait: complete ? '' : '等評分或完成與否'};
}

// 全部算好：{ [隊伍id]: { [遊戲id]: {score, complete, detail, wait, entry} } }
function compute(teams, entries, judges){
  const ids = new Set(teams.map(t => t.id));
  const E = {}; entries.filter(e => ids.has(e.team_id)).forEach(e => { (E[e.team_id] = E[e.team_id] || {})[e.game_id] = e; });
  const r3 = g3all(teams, E), out = {};
  teams.forEach(t => {
    const o = out[t.id] = {}, e = E[t.id] || {};
    if (e[1]) o[1] = g1(e[1].data);
    if (e[2]) o[2] = g2(e[2].data);
    if (r3[t.id]) o[3] = r3[t.id];
    if (e[4]) o[4] = g4(e[4].data);
    const js = judges.filter(j => j.team_id === t.id);
    if (e[5] || js.length) o[5] = g5(e[5] && e[5].data, js);
    Object.keys(o).forEach(g => { o[g].entry = e[g] || null; o[g].wait = o[g].wait || ''; });
  });
  return out;
}
window.SCORE = {compute, JUDGES, G5, SPRINT, RELAY, BALLS, fmtT};
})();
