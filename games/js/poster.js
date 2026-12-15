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
  const px = fit(c, t, 900, 100, 1500, 40);
  c.lineJoin = 'round';
  c.lineWidth = 18; c.strokeStyle = '#061a45'; c.strokeText(t, W / 2, 132);
  const g = c.createLinearGradient(0, 132 - px, 0, 132); g.addColorStop(0, '#fff6c4'); g.addColorStop(.5, '#ffd23f'); g.addColorStop(1, '#f29d00');
  c.fillStyle = g; c.fillText(t, W / 2, 132);
  const tw = c.measureText(t).width;
  star(c, W / 2 - tw / 2 - 60, 98, 26, '#ffd23f'); star(c, W / 2 + tw / 2 + 60, 98, 26, '#ffd23f');
  star(c, W / 2 - tw / 2 - 105, 70, 13, '#fff'); star(c, W / 2 + tw / 2 + 105, 70, 13, '#fff');
  if (s) { fit(c, s, 700, 36, 1400, 18); c.fillStyle = '#ffffff'; c.fillText(s, W / 2, 192); }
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

function breakdown(r, main, sep){ return main.map(g => `${g.name} ${r.cells[g.id] && r.cells[g.id].score != null ? r.cells[g.id].score : '—'}`).join(sep); }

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
    font(c, 900, sp.n === 1 ? 64 : 54); c.fillStyle = 'rgba(0,0,0,.22)'; c.fillText(m.label, sp.cx, top + (sp.n === 1 ? 92 : 80));
    c.fillStyle = 'rgba(0,0,0,.55)';
    // 遊戲數多時（例如加上備用遊戲）自動縮小行距和字級，不超出台子
    const l0 = {1: 150, 2: 130, 3: 118}[sp.n], n = main.length, room = sp.h - l0 - 16;
    const gap = n > 1 ? Math.min(sp.n === 3 ? 28 : 34, room / (n - 1)) : 0, fs = Math.min(sp.n === 3 ? 20 : 22, gap ? gap - 4 : 22);
    main.forEach((gm, i) => { const tx = `${gm.name}  ${r.cells[gm.id] && r.cells[gm.id].score != null ? r.cells[gm.id].score : '—'}`; fit(c, tx, 700, fs, bw - 30, 11); c.fillText(tx, sp.cx, top + l0 + i * gap); });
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
    fit(c, r.name, 900, Math.min(40, rh * .34), 330, 18); c.fillText(r.name, x + 124, cy - rh * .14);
    c.fillStyle = '#6b7a90'; fit(c, breakdown(r, main, '　'), 700, Math.min(20, rh * .18), 360, 11); c.fillText(breakdown(r, main, '　'), x + 124, cy + rh * .2);
    c.textAlign = 'right'; c.fillStyle = '#0a2c72'; font(c, 900, Math.min(54, rh * .44)); c.fillText(r.total, x + w - 66, cy + 2);
    font(c, 700, 22); c.fillStyle = '#6b7a90'; c.fillText('分', x + w - 34, cy + 6);
  });
}

window.Poster = {
  async draw(cv, R, D, t, s){
    const main = R.main;
    const txt = (t || '') + (s || '') + R.rows.map(r => r.name + r.total).join('') + main.map(g => g.name).join('') + '冠軍亞軍季軍其他名次總分—｜　0123456789';
    try { await Promise.all([document.fonts.load(`900 40px "Noto Sans TC"`, txt), document.fonts.load(`700 40px "Noto Sans TC"`, txt)]); } catch (e) {}
    const c = cv.getContext('2d');
    c.clearRect(0, 0, W, H);
    background(c);
    title(c, t || '成績揭曉', s);
    podium(c, R.rows, main);
    others(c, R.rows, main);
  }
};
})();
