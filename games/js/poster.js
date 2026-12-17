// 頒獎海報：在 canvas 上畫 1920×1080
(function(){
const F = '"Noto Sans TC","Microsoft JhengHei","PingFang TC",sans-serif';
const W = 1920, H = 1080;

function rr(c, x, y, w, h, r){ c.beginPath(); c.moveTo(x + r, y); c.arcTo(x + w, y, x + w, y + h, r); c.arcTo(x + w, y + h, x, y + h, r); c.arcTo(x, y + h, x, y, r); c.arcTo(x, y, x + w, y, r); c.closePath(); }
function font(c, wt, px){ c.font = `${wt} ${px}px ${F}`; }
// 字太長就縮小到放得下
function fit(c, txt, wt, px, maxW, min){ let p = px; font(c, wt, p); while (c.measureText(txt).width > maxW && p > (min || 12)) { p -= 1; font(c, wt, p); } return p; }
function rnd(seed){ return () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; }; }
function star(c, x, y, r, col){ c.save(); c.translate(x, y); c.beginPath(); for (let i = 0; i < 10; i++) { const a = -Math.PI / 2 + i * Math.PI / 5, rad = i % 2 ? r * .45 : r; c.lineTo(Math.cos(a) * rad, Math.sin(a) * rad); } c.closePath(); c.fillStyle = col; c.fill(); c.restore(); }

function background(c){
  const g = c.createLinearGradient(0, 0, 0, H); g.addColorStop(0, '#0a2c72'); g.addColorStop(1, '#1858c4'); c.fillStyle = g; c.fillRect(0, 0, W, H);
  // 放射光
  c.save(); c.translate(610, 640);
  for (let i = 0; i < 28; i++) { c.rotate(Math.PI * 2 / 28); c.beginPath(); c.moveTo(0, 0); c.lineTo(1800, -100); c.lineTo(1800, 100); c.closePath(); c.fillStyle = i % 2 ? 'rgba(255,255,255,.045)' : 'rgba(255,255,255,0)'; c.fill(); }
  c.restore();
  const sp = c.createRadialGradient(610, 600, 0, 610, 600, 600); sp.addColorStop(0, 'rgba(255,230,140,.35)'); sp.addColorStop(1, 'rgba(255,230,140,0)'); c.fillStyle = sp; c.fillRect(0, 0, W, H);
  // 彩帶紙片
  const r = rnd(20261214), cols = ['#ffd23f', '#ff5a5f', '#43d17a', '#ffffff', '#5fd3ff', '#ff9f1c'];
  for (let i = 0; i < 170; i++) {
    const x = r() * W, y = r() * H; if (x > 1180 && y > 230) continue;
    c.save(); c.translate(x, y); c.rotate(r() * Math.PI); c.globalAlpha = .55 + r() * .4; c.fillStyle = cols[i % cols.length];
    if (i % 3) c.fillRect(-7, -3, 14, 6); else { c.beginPath(); c.arc(0, 0, 4.5, 0, 7); c.fill(); }
    c.restore();
  }
}

function title(c, t, s){
  c.textAlign = 'center'; c.textBaseline = 'alphabetic';
  const px = fit(c, t, 900, 100, 1000, 40);
  c.lineJoin = 'round';
  c.lineWidth = 18; c.strokeStyle = '#061a45'; c.strokeText(t, W / 2, 132);
  const g = c.createLinearGradient(0, 132 - px, 0, 132); g.addColorStop(0, '#fff6c4'); g.addColorStop(.5, '#ffd23f'); g.addColorStop(1, '#f29d00');
  c.fillStyle = g; c.fillText(t, W / 2, 132);
  const tw = c.measureText(t).width;
  star(c, W / 2 - tw / 2 - 60, 98, 26, '#ffd23f'); star(c, W / 2 + tw / 2 + 60, 98, 26, '#ffd23f');
  star(c, W / 2 - tw / 2 - 105, 70, 13, '#fff'); star(c, W / 2 + tw / 2 + 105, 70, 13, '#fff');
  if (s) { fit(c, s, 700, 36, 1400, 18); c.fillStyle = '#ffffff'; c.fillText(s, W / 2, 192); }
}

// 公司標誌（左上白底牌）與標語（右上）
const SLOGAN = ['豐耕肆貳', '厚積成譽'];
let LOGO = null;
function loadLogo(){
  if (!LOGO) LOGO = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => { LOGO = null; ok(null); }; i.src = 'img/logo.png'; });
  return LOGO;
}
function brand(c, img){
  if (img) {
    const w = 310, h = w * img.height / img.width, x = 36, y = 30, p = 14;
    c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 16; c.shadowOffsetY = 4;
    rr(c, x, y, w + p * 2, h + p * 2, 18); c.fillStyle = '#fff'; c.fill(); c.restore();
    c.drawImage(img, x + p, y + p, w, h);
  }
  c.save(); c.textAlign = 'right'; c.textBaseline = 'alphabetic';
  c.font = `900 54px "Noto Serif TC","Songti TC","PMingLiU",serif`; try { c.letterSpacing = '8px'; } catch (e) {}
  c.fillStyle = '#ffd23f'; c.fillRect(W - 312, 44, 5, 132);
  c.shadowColor = 'rgba(0,0,0,.45)'; c.shadowBlur = 10; c.shadowOffsetY = 3; c.fillStyle = '#ffffff';
  c.fillText(SLOGAN[0], W - 34, 98); c.fillText(SLOGAN[1], W - 34, 166);
  c.restore();
}

// 成績表圖片：目前各隊各遊戲分數、總分、排名（依名次），寬 1600
async function boardCanvas(R){
  const rows = R.rows, games = R.main, now = new Date();
  const BW = 1600, X = 40, TW = BW - 80, top = 190, hh = 104, rh = 90, BH = top + hh + rows.length * rh + 80;
  const cN = 330, cT = 170, cR = 150, gw = (TW - cN - cT - cR) / Math.max(1, games.length);
  const cv = document.createElement('canvas'); cv.width = BW; cv.height = BH; const c = cv.getContext('2d');
  const txt = rows.map(r => r.name).join('') + games.map(g => g.label + g.name).join('') + '🏆目前成績與排名隊伍名稱總分排名同分待排名進行中更新時間已完成尚未有遊戲全部完成總分＝表上各遊戲分數加總。「」的要等各隊都完成才會算出—：，、0123456789/';
  try { await Promise.all([document.fonts.load(`900 40px "Noto Sans TC"`, txt), document.fonts.load(`700 40px "Noto Sans TC"`, txt)]); } catch (e) {}
  const f = (w, px) => font(c, w, px), ft = (s, w, px, max) => fit(c, s, w, px, max, 14);
  c.fillStyle = '#eef3fb'; c.fillRect(0, 0, BW, BH);
  const g = c.createLinearGradient(0, 0, BW, 0); g.addColorStop(0, '#0d3b8a'); g.addColorStop(1, '#1f5fbf'); c.fillStyle = g; c.fillRect(0, 0, BW, 160);
  c.textBaseline = 'middle'; c.textAlign = 'left'; c.fillStyle = '#fff'; f(900, 52); c.fillText('🏆 目前成績與排名', X + 10, 62);
  const done = games.filter(gm => rows.every(r => r.cells[gm.id] && r.cells[gm.id].complete)).map(gm => gm.name);
  c.fillStyle = '#ffe27a'; f(700, 26);
  c.fillText(`更新時間 ${now.toLocaleDateString('zh-TW')} ${now.toLocaleTimeString('zh-TW', {hour12: false})}　已完成：${done.length ? done.join('、') : '尚未有遊戲全部完成'}`, X + 12, 124);
  c.save(); c.shadowColor = 'rgba(13,59,138,.12)'; c.shadowBlur = 24; c.shadowOffsetY = 6; rr(c, X, top, TW, hh + rows.length * rh, 18); c.fillStyle = '#fff'; c.fill(); c.restore();
  c.save(); rr(c, X, top, TW, hh + rows.length * rh, 18); c.clip();
  c.fillStyle = '#dbe6f5'; c.fillRect(X, top, TW, hh); c.fillStyle = '#b9cbe6'; c.fillRect(X, top + hh - 3, TW, 3);
  c.fillStyle = '#14213d'; f(900, 28); c.textAlign = 'left'; c.fillText('隊伍名稱', X + 28, top + hh / 2);
  c.textAlign = 'center';
  games.forEach((gm, i) => { const cx = X + cN + gw * i + gw / 2; c.fillStyle = '#1f5fbf'; ft(gm.label, 700, 22, gw - 16); c.fillText(gm.label, cx, top + 34); c.fillStyle = '#14213d'; ft(gm.name, 900, 28, gw - 16); c.fillText(gm.name, cx, top + 70); });
  f(900, 28); c.fillStyle = '#14213d'; c.fillText('總分', X + cN + gw * games.length + cT / 2, top + hh / 2); c.fillText('排名', X + TW - cR / 2, top + hh / 2);
  const MC = {1: ['#ffe680', '#f2b400', '#5c3d00'], 2: ['#f4f6f9', '#aeb7c4', '#2b3442'], 3: ['#f3c59a', '#c27a3e', '#4a2405']};
  rows.forEach((r, i) => {
    const y = top + hh + i * rh, cy = y + rh / 2;
    if (i % 2) { c.fillStyle = '#f6f9fd'; c.fillRect(X, y, TW, rh); }
    c.fillStyle = '#e6ecf5'; c.fillRect(X, y + rh - 1, TW, 1);
    c.textAlign = 'left'; c.fillStyle = '#14213d'; ft(r.name, 900, 32, cN - 40); c.fillText(r.name, X + 28, cy);
    c.textAlign = 'center';
    games.forEach((gm, j) => {
      const s = r.cells[gm.id], cx = X + cN + gw * j + gw / 2;
      if (!s || s.score == null) { c.fillStyle = '#c3ccd9'; f(700, 30); c.fillText('—', cx, s && s.wait ? cy - 12 : cy);
        if (s && s.wait) { c.fillStyle = '#b86e00'; f(700, 18); c.fillText('待排名', cx, cy + 20); } return; }
      c.fillStyle = s.locked ? '#0d3b8a' : '#14213d'; f(700, 34); c.fillText(s.score, cx, s.complete ? cy : cy - 12);
      if (!s.complete) { c.fillStyle = '#b86e00'; f(700, 18); c.fillText('進行中', cx, cy + 22); }
    });
    c.fillStyle = r.any ? '#0d3b8a' : '#c3ccd9'; f(900, 42); c.fillText(r.total, X + cN + gw * games.length + cT / 2, cy);
    const rx = X + TW - cR / 2, m = r.any && MC[r.rank], ry = r.tie ? cy - 9 : cy;
    c.beginPath(); c.arc(rx, ry, 27, 0, 7);
    if (m) { const mg = c.createLinearGradient(rx - 27, ry - 27, rx + 27, ry + 27); mg.addColorStop(0, m[0]); mg.addColorStop(1, m[1]); c.fillStyle = mg; } else c.fillStyle = '#e6ecf5';
    c.fill(); c.fillStyle = m ? m[2] : '#14213d'; f(900, 26); c.fillText(r.rank, rx, ry + 1);
    if (r.tie) { c.fillStyle = '#d6452f'; f(900, 16); c.fillText('同分', rx, cy + 33); }
  });
  c.restore();
  c.textAlign = 'left'; c.fillStyle = '#6b7a90'; f(700, 20);
  c.fillText('總分＝表上各遊戲分數加總。「待排名」的遊戲要等各隊都完成才會算出分數。', X + 6, BH - 40);
  return cv;
}

const MED = {
  1: {a: '#fff1a6', b: '#f2b400', d: '#8a5a00', block: ['#ffd84d', '#e09b00'], label: '冠軍'},
  2: {a: '#ffffff', b: '#aab4c3', d: '#47505e', block: ['#e3e8ef', '#9aa5b5'], label: '亞軍'},
  3: {a: '#ffd2a8', b: '#c27a3e', d: '#5c2c08', block: ['#e8a46c', '#a85f27'], label: '季軍'}
};

function medal(c, x, y, r, n){
  const m = MED[n];
  // 綬帶
  c.fillStyle = '#d6332a'; c.beginPath(); c.moveTo(x - r * .7, y - r * 1.75); c.lineTo(x - r * .15, y - r * .6); c.lineTo(x - r * .65, y - r * .45); c.lineTo(x - r * 1.15, y - r * 1.6); c.fill();
  c.fillStyle = '#1f5fbf'; c.beginPath(); c.moveTo(x + r * .7, y - r * 1.75); c.lineTo(x + r * .15, y - r * .6); c.lineTo(x + r * .65, y - r * .45); c.lineTo(x + r * 1.15, y - r * 1.6); c.fill();
  c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 18; c.shadowOffsetY = 6;
  const g = c.createRadialGradient(x - r * .35, y - r * .4, r * .1, x, y, r); g.addColorStop(0, m.a); g.addColorStop(1, m.b);
  c.beginPath(); c.arc(x, y, r, 0, 7); c.fillStyle = g; c.fill(); c.restore();
  c.beginPath(); c.arc(x, y, r * .78, 0, 7); c.lineWidth = 4; c.strokeStyle = 'rgba(255,255,255,.7)'; c.stroke();
  c.fillStyle = m.d; c.textAlign = 'center'; c.textBaseline = 'middle'; font(c, 900, r * 1.05); c.fillText(n, x, y + r * .06);
}

function crown(c, x, y, w){
  c.save(); c.translate(x, y);
  const g = c.createLinearGradient(0, -w * .5, 0, w * .2); g.addColorStop(0, '#fff1a6'); g.addColorStop(1, '#f2a900');
  c.beginPath(); c.moveTo(-w / 2, w * .2); c.lineTo(-w / 2, -w * .25); c.lineTo(-w * .25, 0); c.lineTo(0, -w * .4); c.lineTo(w * .25, 0); c.lineTo(w / 2, -w * .25); c.lineTo(w / 2, w * .2); c.closePath();
  c.fillStyle = g; c.fill(); c.lineWidth = 4; c.strokeStyle = '#8a5a00'; c.stroke();
  [[-w / 2, -w * .25], [0, -w * .4], [w / 2, -w * .25]].forEach(([a, b]) => { c.beginPath(); c.arc(a, b, w * .07, 0, 7); c.fillStyle = '#ff5a5f'; c.fill(); });
  c.restore();
}


function podium(c, rows, main){
  const base = 1010, bw = 320, spots = [{n: 2, cx: 285, h: 240}, {n: 1, cx: 625, h: 320}, {n: 3, cx: 965, h: 200}];
  // 地板陰影
  c.fillStyle = 'rgba(0,0,0,.25)'; c.beginPath(); c.ellipse(625, base + 8, 560, 26, 0, 0, 7); c.fill();
  spots.forEach(sp => {
    const r = rows[sp.n - 1]; if (!r) return;
    const m = MED[sp.n], top = base - sp.h, x = sp.cx - bw / 2;
    // 台子
    const g = c.createLinearGradient(x, 0, x + bw, 0); g.addColorStop(0, m.block[1]); g.addColorStop(.45, m.block[0]); g.addColorStop(1, m.block[1]);
    c.fillStyle = g; c.fillRect(x, top, bw, sp.h);
    c.fillStyle = 'rgba(255,255,255,.55)'; c.fillRect(x, top, bw, 10);
    c.fillStyle = 'rgba(0,0,0,.12)'; c.fillRect(x, top + 10, bw, 4);
    c.textAlign = 'center'; c.textBaseline = 'alphabetic';
    // 海報不顯示各遊戲分數，只留「冠軍／亞軍／季軍」字樣置中
    font(c, 900, sp.n === 1 ? 80 : 66); c.fillStyle = 'rgba(0,0,0,.22)'; c.textBaseline = 'middle'; c.fillText(m.label, sp.cx, top + sp.h / 2 + 4);
    // 分數
    const sy = top - 22;
    c.textBaseline = 'alphabetic'; font(c, 900, sp.n === 1 ? 84 : 68);
    c.lineWidth = 10; c.strokeStyle = '#061a45'; c.lineJoin = 'round'; c.strokeText(r.total, sp.cx - 26, sy);
    c.fillStyle = '#ffd23f'; c.fillText(r.total, sp.cx - 26, sy);
    const tw = c.measureText(r.total).width; font(c, 900, 32); c.textAlign = 'left'; c.strokeText('分', sp.cx - 26 + tw / 2 + 6, sy); c.fillStyle = '#fff'; c.fillText('分', sp.cx - 26 + tw / 2 + 6, sy);
    // 隊名牌
    const ny = sy - (sp.n === 1 ? 128 : 108), nh = sp.n === 1 ? 70 : 60;
    c.textAlign = 'center';
    const px = fit(c, r.name, 900, sp.n === 1 ? 46 : 40, bw + 30, 20), nw = Math.min(c.measureText(r.name).width + 56, bw + 70);
    c.save(); c.shadowColor = 'rgba(0,0,0,.3)'; c.shadowBlur = 12; c.shadowOffsetY = 4;
    rr(c, sp.cx - nw / 2, ny - nh / 2, nw, nh, nh / 2); c.fillStyle = '#ffffff'; c.fill(); c.restore();
    rr(c, sp.cx - nw / 2, ny - nh / 2, nw, nh, nh / 2); c.lineWidth = 5; c.strokeStyle = m.b; c.stroke();
    c.fillStyle = '#0a2c72'; c.textBaseline = 'middle'; font(c, 900, px); c.fillText(r.name, sp.cx, ny + 2);
    // 獎牌
    const mr = sp.n === 1 ? 70 : 56, my = ny - nh / 2 - mr - 22;
    medal(c, sp.cx, my, mr, sp.n);
    if (sp.n === 1) crown(c, sp.cx, my - mr * 1.75 - 48, 110);
  });
}

function others(c, rows, main){
  const rest = rows.slice(3); if (!rest.length) return;
  const x = 1215, y = 240, w = 650, h = 770;
  c.save(); c.shadowColor = 'rgba(0,0,0,.35)'; c.shadowBlur = 30; c.shadowOffsetY = 10;
  rr(c, x, y, w, h, 28); c.fillStyle = 'rgba(255,255,255,.96)'; c.fill(); c.restore();
  // 表頭
  rr(c, x, y, w, 78, 28); c.fillStyle = '#ffd23f'; c.fill(); c.fillRect(x, y + 40, w, 38);
  c.fillStyle = '#3b2a00'; font(c, 900, 36); c.textAlign = 'left'; c.textBaseline = 'middle'; c.fillText('其他名次', x + 32, y + 40);
  font(c, 700, 22); c.textAlign = 'right'; c.fillText('總分', x + w - 32, y + 42);
  const top = y + 96, rh = Math.min(128, (h - 110) / rest.length);
  rest.forEach((r, i) => {
    const cy = top + i * rh + rh / 2;
    if (i) { c.fillStyle = '#e3e9f3'; c.fillRect(x + 28, top + i * rh, w - 56, 2); }
    c.beginPath(); c.arc(x + 70, cy, Math.min(34, rh * .32), 0, 7); c.fillStyle = '#1f5fbf'; c.fill();
    c.fillStyle = '#fff'; c.textAlign = 'center'; font(c, 900, Math.min(34, rh * .32)); c.fillText(r.rank, x + 70, cy + 2);
    c.textAlign = 'left'; c.fillStyle = '#0a2c72';
    fit(c, r.name, 900, Math.min(44, rh * .38), 360, 18); c.fillText(r.name, x + 124, cy + 2);
    c.textAlign = 'right'; c.fillStyle = '#0a2c72'; font(c, 900, Math.min(54, rh * .44)); c.fillText(r.total, x + w - 66, cy + 2);
    font(c, 700, 22); c.fillStyle = '#6b7a90'; c.fillText('分', x + w - 34, cy + 6);
  });
}

window.Poster = {
  board: boardCanvas,
  async draw(cv, R, D, t, s){
    const main = R.main;
    const txt = (t || '') + (s || '') + R.rows.map(r => r.name + r.total).join('') + main.map(g => g.name).join('') + '冠軍亞軍季軍其他名次總分—｜　0123456789';
    try { await Promise.all([document.fonts.load(`900 40px "Noto Sans TC"`, txt), document.fonts.load(`700 40px "Noto Sans TC"`, txt), document.fonts.load(`900 54px "Noto Serif TC"`, SLOGAN.join(''))]); } catch (e) {}
    const img = await loadLogo();
    const c = cv.getContext('2d');
    c.clearRect(0, 0, W, H);
    background(c);
    brand(c, img);
    title(c, t || '成績揭曉', s);
    podium(c, R.rows, main);
    others(c, R.rows, main);
  }
};
})();
