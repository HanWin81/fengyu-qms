// 計分規則（依 2027 尾牙上午團康遊戲計畫書 v9）
// 裁判只上傳各關卡的原始資料，這裡換算成各遊戲分數。儀表板、裁判頁、海報都用這一份。
(function(){
const SPRINT = [20, 9, 8, 7, 6, 5, 4, 3];      // 球球相傳 速跑 第 1～8 名
const RELAY  = [40, 35, 30, 25, 20, 15, 10, 5]; // 球球相傳 20 人接力 第 1～8 名
const BALLS  = [40, 35, 30, 25, 20, 15, 10, 5]; // 球球相傳 智取球來 第 1～8 名（球數多的名次前）
const FINGER = [100, 95, 90, 85, 80, 75, 70, 65]; // 指尖逃脫戰 第 1～8 名（人數多的名次前）
const CIRCLES = 8;                             // 指尖逃脫戰 輪數
const REFS = 8;                                // 指尖逃脫戰 裁判人數（每位裁判都要送完 8 輪）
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
// 遊戲二 拖鞋擲瓶鬼抓人：每輪基本分 30（三輪共 90）＋ 投中人數 ×10 － 被鬼抓到人數 ×10，最低 0 分
// 基本分只算已經填過的輪數，三輪都填完才是 90
function g2(d){
  const h = [0, 1, 2].map(i => num(at(d.hits, i))), ca = [0, 1, 2].map(i => num(at(d.caught, i)));
  const started = [0, 1, 2].filter(i => h[i] != null || ca[i] != null).length;
  const hs = h.reduce((a, x) => a + (x || 0), 0), cs = ca.reduce((a, x) => a + (x || 0), 0);
  const raw = started * 30 + hs * 10 - cs * 10;
  const show = a => a.map(x => x == null ? '—' : x).join('/');
  return {score: started ? Math.max(0, raw) : null, complete: h.every(x => x != null) && ca.every(x => x != null),
    detail: `基本 ${started * 30}・投中 ${show(h)}（+${hs * 10}）・被抓 ${show(ca)}（−${cs * 10}）`};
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
// 備用遊戲一 指尖逃脫戰（抓得住，也要逃得掉）：每位裁判各自輸入第一輪～第八輪每隊「抓到也成功逃脫」的人數（0～8），
// 存在 data.r[裁判姓名] = [8 輪]。所有裁判的人數加總後排名 100/95/…/65；
// 要等 8 位裁判都送完 8 輪才排名；人數一樣同名次同分
const g4rounds = (E, id) => { const d = (E[id] || {})[4]; return d && d.data && d.data.r && typeof d.data.r === 'object' ? d.data.r : null; };
function g4refs(teams, E){
  const names = new Set(); teams.forEach(t => Object.keys(g4rounds(E, t.id) || {}).forEach(n => names.add(n)));
  const done = [...names].filter(n => teams.every(t => { const a = (g4rounds(E, t.id) || {})[n]; return Array.isArray(a) && a.length === CIRCLES && a.every(x => x != null); }));
  return {all: [...names], done};
}
function g4all(teams, E){
  const R0 = g4refs(teams, E), ready = R0.done.length >= REFS;
  const rows = teams.map(t => { const r = g4rounds(E, t.id); let v = 0; if (r) Object.values(r).forEach(a => (Array.isArray(a) ? a : []).forEach(x => v += num(x) || 0)); return {id: t.id, has: !!r, v}; });
  const R = ready ? compRank(rows, (a, b) => a.v > b.v) : {};
  const out = {};
  rows.forEach(r => {
    if (!r.has) return;
    const pts = ready ? FINGER[R[r.id] - 1] : null;
    out[r.id] = {score: pts, complete: ready,
      detail: `逃脫成功 ${r.v} 人（${R0.done.length}/${REFS} 位裁判已送完 8 輪）` + (ready ? `・第${R[r.id]}名 ${pts}` : ''),
      wait: ready ? '' : '排名分等 8 位裁判都送完 8 輪'};
  });
  return out;
}

// 全部算好：{ [隊伍id]: { [遊戲id]: {score, complete, detail, wait, entry} } }
function compute(teams, entries){
  const ids = new Set(teams.map(t => t.id));
  const E = {}; entries.filter(e => ids.has(e.team_id)).forEach(e => { (E[e.team_id] = E[e.team_id] || {})[e.game_id] = e; });
  const r3 = g3all(teams, E), r4 = g4all(teams, E), out = {};
  teams.forEach(t => {
    const o = out[t.id] = {}, e = E[t.id] || {};
    if (e[1]) o[1] = g1(e[1].data);
    if (e[2]) o[2] = g2(e[2].data);
    if (r3[t.id]) o[3] = r3[t.id];
    if (r4[t.id]) o[4] = r4[t.id];
    Object.keys(o).forEach(g => { o[g].entry = e[g] || null; o[g].wait = o[g].wait || ''; });
  });
  return out;
}
window.SCORE = {compute, SPRINT, RELAY, BALLS, FINGER, CIRCLES, REFS, g4refs, fmtT};
})();
