// 各遊戲的輸入欄位與讀寫表單：裁判頁和儀表板（管理員編輯分數）共用
// pre：欄位 id 的前綴，同一頁有兩份表單時用來區分
const R3 = [0, 1, 2], CN = ['一', '二', '三'];
// 各遊戲的輸入欄位（依計畫書 v9）
const FORMS = {
  1: {rule: '完成神隊友回歸後依剩餘人數計分：26 人以上 100 分、10～25 人 80 分、9 人以下 60 分。',
      secs: [{h: '神隊友回歸', f: [{t: 'int', k: 'r4', lab: '剩餘人數', max: 30, unit: '人'}]}]},
  2: {rule: '每輪基本分 30 分（三輪共 90 分）。投中塑膠瓶每 1 人加 10 分；投擲者被別隊的鬼抓到每 1 人扣 10 分（連續抓到 2 人扣 20 分，依此類推）。三輪加總，最低 0 分。',
      secs: R3.map(i => ({h: `第${CN[i]}輪`, f: [{t: 'int', k: 'hits.' + i, lab: '投中塑膠瓶的人數', max: 10, unit: '人'}, {t: 'int', k: 'caught.' + i, lab: '被鬼抓到的人數', max: 10, unit: '人'}]}))},
  3: {rule: '第一關智取球來依 10 分鐘內取出的球數排名：第 1～8 名 40～5 分（每名少 5 分）。速跑依時間排名：第 1 名 20 分，第 2～8 名 9～3 分。接力依時間排名：第 1～8 名 40～5 分。成績一樣並列同名次、同分。排名分要等 8 隊都填完才會算出。',
      secs: [{h: '第一關 智取球來（10 分鐘）', f: [{t: 'int', k: 'balls', lab: '取出的球數', max: 999, unit: '顆'}]},
             {h: '第二關 速跑（5 分鐘）', f: [{t: 'time', k: 'sprint', lab: '6 顆球送完的時間', max: 3600}]},
             {h: '第二關 20 人接力（10 分鐘）', f: [{t: 'time', k: 'relayT', lab: '6 顆球傳完的時間', max: 3600}]}]},
  4: {rule: '抓得住，也要逃得掉：每隊各派 8 位，8 位不同隊的隊員圍成一圈。左手抓住左邊隊友的食指、同時右手成功逃脫，才算 1 人。<br>請先選擇<b>第幾輪</b>，再輸入這一輪<b>每一隊成功的人數（0～8）</b>，每一輪個別送出。<b>每位裁判都要各自輸入第一輪～第八輪</b>（別的裁判送過也一樣要輸入自己的）。8 位裁判都送完 8 輪後，把所有裁判的人數加總排名：第 1 名 100 分、第 2 名 95 分……第 8 名 65 分；人數一樣同名次同分。', secs: []}
};

// ── 讀寫表單 ──
const getP = (o, k) => k.split('.').reduce((a, x) => a == null ? undefined : a[x], o);
function setP(o, k, v){ const p = k.split('.'); if (p.length === 1) o[k] = v; else { o[p[0]] = o[p[0]] || [null, null, null]; o[p[0]][+p[1]] = v; } }
function fieldHtml(f, v, pre){
  const id = (pre || 'f_') + f.k.replace('.', '_');
  if (f.t === 'int') return `<div class="fld"><span class="lb">${f.lab}</span><span><input id="${id}" type="number" inputmode="numeric" min="0" max="${f.max}" value="${v == null ? '' : v}"> ${f.unit}</span></div>`;
  if (f.t === 'bool') return `<div class="fld"><span class="lb">${f.lab}</span><span class="yn" id="${id}" data-v="${v == null ? '' : v}"><button type="button" data-b="true" class="${v === true ? 'on' : ''}">${f.yes}</button><button type="button" data-b="false" class="no${v === false ? ' on' : ''}">${f.no}</button></span></div>`;
  const dnf = v === -1, m = v != null && v >= 0 ? Math.floor(v / 60) : '', s = v != null && v >= 0 ? Math.round((v - m * 60) * 10) / 10 : '';
  return `<div class="fld" style="grid-template-columns:1fr"><span class="lb">${f.lab}</span><span class="tm" id="${id}"><input type="number" inputmode="numeric" min="0" max="${Math.floor(f.max / 60)}" value="${m}" aria-label="分"> 分 <input type="number" inputmode="decimal" min="0" max="59.9" step="0.1" value="${s}" aria-label="秒"> 秒${f.dnf ? `<label><input type="checkbox"${dnf ? ' checked' : ''}> 未完成</label>` : ''}</span></div>`;
}
function readForm(gid, pre){
  const d = {}; let err = '';
  FORMS[gid].secs.forEach(sec => sec.f.forEach(f => {
    const el = document.getElementById((pre || 'f_') + f.k.replace('.', '_')); let v = null;
    if (f.t === 'int') { const s = el.value.trim(); if (s !== '') { v = Number(s); if (!Number.isInteger(v) || v < 0 || v > f.max) { err = err || `${sec.h}「${f.lab}」要在 0～${f.max} 之間`; v = null; } } }
    else if (f.t === 'bool') v = el.dataset.v === '' ? null : el.dataset.v === 'true';
    else {
      const [mi, si] = el.querySelectorAll('input[type=number]'), cb = el.querySelector('input[type=checkbox]');
      if (cb && cb.checked) v = -1;
      else if (mi.value.trim() !== '' || si.value.trim() !== '') {
        const m = Number(mi.value || 0), s = Number(si.value || 0);
        if (!(m >= 0) || !(s >= 0) || s >= 60) err = err || `${sec.h} 時間格式不對（秒要小於 60）`;
        else { v = Math.round((m * 60 + s) * 10) / 10; if (v > f.max) { err = err || `${sec.h} 時間超過 ${f.max / 60} 分鐘${f.dnf ? '，請勾「未完成」' : ''}`; v = null; } }
      }
    }
    setP(d, f.k, v);
  }));
  return {d, err};
}
