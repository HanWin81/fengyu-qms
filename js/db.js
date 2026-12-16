/* 豐譽 QMS 資料層：登入、讀取、寫入 Supabase。畫面程式只透過 window.DB 存取資料。 */
(function () {
  "use strict";
  var C = window.QMS_CONFIG;
  var sb = window.supabase.createClient(C.url, C.key, { auth: { persistSession: true, autoRefreshToken: true } });
  var BKT = C.bucket || "site-photos";
  var prof = null, DEPT = {}, DEPT_ID = {}, SITE_ID = {};
  var savedRv = {}, savedMk = {};

  function fail(r, what) { if (r.error) { var e = new Error((what ? what + "：" : "") + (r.error.message || r.error)); e.cause = r.error; throw e; } return r.data; }
  function uuid() { return crypto.randomUUID ? crypto.randomUUID() : ("" + Date.now() + Math.random()).replace(".", ""); }
  function ext(name, type) { var m = /\.([a-z0-9]{2,5})$/i.exec(name || ""); if (m) return m[1].toLowerCase(); return (type || "").indexOf("png") >= 0 ? "png" : "jpg"; }

  // 分頁讀取（Supabase 預設一次最多 1000 筆）
  async function all(table, cols, mod) {
    var out = [], from = 0, N = 1000;
    for (;;) {
      var q = sb.from(table).select(cols).range(from, from + N - 1);
      if (mod) q = mod(q);
      var d = fail(await q, "讀取 " + table);
      out = out.concat(d);
      if (d.length < N) return out;
      from += N;
    }
  }
  async function signAll(paths) {
    var map = {}, U = paths.filter(function (p, i) { return p && paths.indexOf(p) === i; });
    for (var i = 0; i < U.length; i += 500) {
      var d = fail(await sb.storage.from(BKT).createSignedUrls(U.slice(i, i + 500), 60 * 60 * 24), "取得照片連結");
      d.forEach(function (x) { if (x.signedUrl) map[x.path] = x.signedUrl; });
    }
    return map;
  }
  async function sha256(file) {
    try { var b = await crypto.subtle.digest("SHA-256", await file.arrayBuffer()); return Array.from(new Uint8Array(b)).map(function (x) { return x.toString(16).padStart(2, "0"); }).join(""); }
    catch (e) { return null; }
  }

  var DB = {
    client: sb,
    me: function () { return prof; },
    isAdmin: function () { return !!prof && prof.role === "admin"; },
    isStaff: function () { return !!prof && (prof.role === "admin" || prof.role === "qa"); },
    roleName: function (r) { return { admin: "系統管理者", qa: "品保中心", site: "工地人員" }[r] || r; },
    siteId: function (name) { return SITE_ID[name] || null; },

    session: async function () { var r = await sb.auth.getSession(); return r.data && r.data.session; },
    login: async function (email, pw) {
      var r = await sb.auth.signInWithPassword({ email: email, password: pw });
      if (r.error) {
        var m = r.error.message || "";
        throw new Error(/invalid login|invalid credentials/i.test(m) ? "Email 或密碼不正確。" : /not confirmed/i.test(m) ? "這個帳號還沒有完成 Email 驗證。" : "登入失敗：" + m);
      }
      return r.data.session;
    },
    logout: async function () { await sb.auth.signOut(); },
    resetPassword: async function (email) {
      fail(await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname }), "寄送重設密碼信");
    },
    setPassword: async function (pw) { fail(await sb.auth.updateUser({ password: pw }), "更新密碼"); },

    // 讀取登入者資料；沒有 profile 或已停用時回傳 null
    profile: async function () {
      var u = (await sb.auth.getUser()).data.user; if (!u) return null;
      var d = fail(await sb.from("profiles").select("id,name,role,department_id,is_active").eq("id", u.id).maybeSingle(), "讀取帳號");
      prof = d && d.is_active ? Object.assign({ email: u.email }, d) : null;
      return prof;
    },

    // 一次載入畫面需要的全部資料
    load: async function () {
      var R = await Promise.all([
        all("departments", "id,name,code,is_hq"),
        all("projects", "id,department_id,name,state,progress,project_type,is_active", function (q) { return q.order("created_at"); }),
        all("inspections", "id,project_id,inspection_date,building,floor"),
        all("defects", "id,inspection_id,project_id,building,floor,location,user_trade_text,user_category_text,user_description,manual_kind,created_at"),
        all("defect_photos", "defect_id,photo_id,role"),
        all("photos", "id,photo_no,inspection_id,project_id,storage_path,mime_type,uploaded_at", function (q) { return q.order("uploaded_at").order("photo_no"); }),
        all("photo_reviews", "photo_id,data"),
        all("floor_plans", "id,project_id,kind,floors,label,storage_path,file_name,aspect,created_at", function (q) { return q.order("created_at"); }),
        all("plan_marks", "project_id,floor,pins,notes"),
        all("defect_categories", "id,name,trade_id,is_active,sort_order"),
        all("trades", "id,name"),
        all("category_trades", "category_id,trade_id")
      ]);
      var deps = R[0], prj = R[1], ins = R[2], dfs = R[3], dps = R[4], phs = R[5], rvs = R[6], fps = R[7], pms = R[8], cats = R[9], trs = R[10], cts = R[11];
      DEPT = {}; DEPT_ID = {}; SITE_ID = {};
      deps.forEach(function (d) { DEPT[d.id] = d.name; DEPT_ID[d.name] = d.id; });
      var SN = {};
      var sites = prj.map(function (p) {
        SITE_ID[p.name] = p.id; SN[p.id] = p.name;
        return { id: p.id, dept: DEPT[p.department_id] || "", name: p.name,
          type: p.project_type === "公共工程" ? "公共" : p.project_type === "民間工程" ? "民間" : "",
          state: p.state === "完工" ? "完工" : "在建", prog: p.progress === null ? null : +p.progress, off: !p.is_active, projs: [] };
      });
      var INS = {}, DF = {}, DFP = {}, RV = {};
      ins.forEach(function (i) { INS[i.id] = i; });
      dfs.forEach(function (d) { DF[d.id] = d; });
      dps.forEach(function (x) { if (!DFP[x.photo_id]) DFP[x.photo_id] = x.defect_id; });
      rvs.forEach(function (r) { RV[r.photo_id] = r.data || {}; });
      var urls = await signAll(phs.map(function (p) { return p.storage_path; }).concat(fps.map(function (p) { return p.storage_path; })));
      savedRv = {};
      var photos = phs.filter(function (p) { return SN[p.project_id]; }).map(function (p) {
        var d = DF[DFP[p.id]] || {}, i = INS[p.inspection_id] || {};
        savedRv[p.id] = JSON.stringify(RV[p.id] || {});
        return { dbid: p.id, code: p.photo_no, url: urls[p.storage_path] || "", path: p.storage_path,
          name: (p.storage_path || "").split("/").pop(), site: SN[p.project_id],
          building: d.building != null ? d.building : (i.building || ""), floor: d.floor != null ? d.floor : (i.floor || ""),
          trade: d.user_trade_text || "", cat: d.user_category_text || "", kind: d.manual_kind || "n",
          loc: d.location || "", desc: d.user_description || "", date: i.inspection_date || "", defect: DFP[p.id] || "", review: RV[p.id] || {} };
      });
      var plans = fps.filter(function (p) { return SN[p.project_id]; }).map(function (p) {
        return { id: p.id, site: SN[p.project_id], kind: p.kind, floors: p.floors, label: p.label, path: p.storage_path,
          name: p.file_name, ar: +p.aspect || 0.75, url: urls[p.storage_path] || "" };
      });
      savedMk = {};
      var marks = pms.filter(function (m) { return SN[m.project_id]; }).map(function (m) {
        savedMk[m.project_id + "|" + m.floor] = JSON.stringify({ p: m.pins || [], n: m.notes || [] });
        return { site: SN[m.project_id], floor: m.floor, pins: m.pins || [], notes: m.notes || [] };
      });
      var TN = {}; trs.forEach(function (t) { TN[t.id] = t.name; });
      var CT = {}; cts.forEach(function (x) { (CT[x.category_id] = CT[x.category_id] || []).push(TN[x.trade_id]); });
      var TR = {}; trs.forEach(function (t) { TR[t.name] = []; });
      var XC = [];
      cats.filter(function (c) { return c.is_active !== false; }).sort(function (a, b) { return (a.sort_order || 0) - (b.sort_order || 0); }).forEach(function (c) {
        var L = (CT[c.id] || (c.trade_id ? [TN[c.trade_id]] : [])).filter(Boolean);
        if (!L.length) XC.push(c.name);
        L.forEach(function (t) { (TR[t] = TR[t] || []); if (TR[t].indexOf(c.name) < 0) TR[t].push(c.name); });
      });
      return { sites: sites, photos: photos, plans: plans, marks: marks, trades: TR, extraCats: XC };
    },

    // ───── 工地 ─────
    addSite: async function (s) {
      var row = { department_id: DEPT_ID[s.dept], name: s.name, state: s.state, progress: s.prog, is_active: true,
        project_type: s.type === "公共" ? "公共工程" : s.type === "民間" ? "民間工程" : null };
      if (!row.department_id) throw new Error("找不到工程處「" + s.dept + "」");
      var d = fail(await sb.from("projects").insert(row).select("id").single(), "新增工地");
      SITE_ID[s.name] = d.id; return d.id;
    },
    updateSite: async function (name, patch) {
      var id = SITE_ID[name]; if (!id) throw new Error("找不到工地「" + name + "」");
      var row = {};
      if ("state" in patch) row.state = patch.state;
      if ("off" in patch) row.is_active = !patch.off;
      if ("name" in patch) row.name = patch.name;
      if ("dept" in patch) { row.department_id = DEPT_ID[patch.dept]; if (!row.department_id) throw new Error("找不到工程處「" + patch.dept + "」"); }
      if ("type" in patch) row.project_type = patch.type === "公共" ? "公共工程" : patch.type === "民間" ? "民間工程" : null;
      if ("prog" in patch) row.progress = patch.prog;
      fail(await sb.from("projects").update(row).eq("id", id).select("id").single(), "更新工地");
      if (patch.name && patch.name !== name) { SITE_ID[patch.name] = id; delete SITE_ID[name]; }
    },

    // ───── 缺失照片：建立檢查紀錄 → 缺失 → 上傳每張照片並連到缺失 ─────
    uploadDefect: async function (o, onProgress) {
      var pid = SITE_ID[o.site]; if (!pid) throw new Error("找不到工地「" + o.site + "」");
      var ins = fail(await sb.from("inspections").insert({ project_id: pid, inspection_date: o.date, building: o.building || null, floor: o.floor || null })
        .select("id").single(), "建立檢查紀錄");
      var df = fail(await sb.from("defects").insert({ inspection_id: ins.id, project_id: pid, building: o.building || null, floor: o.floor || null,
        location: o.loc || null, user_trade_text: o.trade || null, user_category_text: o.cat || null, user_description: o.desc || null,
        manual_kind: o.kind === "c" ? "c" : "n" }).select("id,defect_no").single(), "建立缺失");
      var out = [], y = (o.date || "").slice(0, 4) || String(new Date().getFullYear());
      for (var i = 0; i < o.files.length; i++) {
        var f = o.files[i], path = pid + "/" + y + "/" + uuid() + "." + ext(f.name, f.type);
        if (onProgress) onProgress(i + 1, o.files.length);
        fail(await sb.storage.from(BKT).upload(path, f, { contentType: f.type || "image/jpeg", upsert: false }), "上傳照片「" + f.name + "」");
        var ph = fail(await sb.from("photos").insert({ inspection_id: ins.id, project_id: pid, storage_path: path, mime_type: f.type || null,
          size_bytes: f.size, sha256: await sha256(f), taken_at: f.lastModified ? new Date(f.lastModified).toISOString() : null })
          .select("id,photo_no").single(), "建立照片紀錄");
        fail(await sb.from("defect_photos").insert({ defect_id: df.id, photo_id: ph.id }), "連結照片與缺失");
        savedRv[ph.id] = "{}";
        out.push({ dbid: ph.id, code: ph.photo_no, path: path });
      }
      return { defectNo: df.defect_no, photos: out };
    },

    // ───── AI分析頁：只把有變更的照片寫回 ─────
    saveReviews: async function (items) {
      var rows = [];
      items.forEach(function (it) { var j = JSON.stringify(it.data); if (savedRv[it.dbid] !== j) rows.push({ photo_id: it.dbid, project_id: SITE_ID[it.site], data: it.data, _j: j }); });
      if (!rows.length) return 0;
      fail(await sb.from("photo_reviews").upsert(rows.map(function (r) { return { photo_id: r.photo_id, project_id: r.project_id, data: r.data }; }), { onConflict: "photo_id" }), "儲存 AI 分析結果");
      rows.forEach(function (r) { savedRv[r.photo_id] = r._j; });
      return rows.length;
    },

    // ───── 平面圖 ─────
    addPlan: async function (o) {
      var pid = SITE_ID[o.site]; if (!pid) throw new Error("找不到工地「" + o.site + "」");
      var blob = await (await fetch(o.url)).blob();
      var path = pid + "/plans/" + uuid() + "." + (blob.type.indexOf("png") >= 0 ? "png" : blob.type.indexOf("webp") >= 0 ? "webp" : "jpg");
      fail(await sb.storage.from(BKT).upload(path, blob, { contentType: blob.type || "image/png" }), "上傳平面圖");
      var d = fail(await sb.from("floor_plans").insert({ project_id: pid, kind: o.kind, floors: o.floors, label: o.label || "", storage_path: path,
        file_name: o.name || "", aspect: o.ar || 0.75 }).select("id").single(), "建立平面圖紀錄");
      return { id: d.id, path: path };
    },
    deletePlan: async function (id, path) {
      fail(await sb.from("floor_plans").delete().eq("id", id).select("id").single(), "刪除平面圖");
      if (path) await sb.storage.from(BKT).remove([path]);   // 檔案刪不掉（例如別人上傳的）也不影響
    },

    // ───── 平面圖標記與筆記：floors = { "3F": {pins:[], notes:[]}, ... } ─────
    saveMarks: async function (site, floors) {
      var pid = SITE_ID[site]; if (!pid) throw new Error("找不到工地「" + site + "」");
      var rows = [];
      Object.keys(floors).forEach(function (f) {
        var v = floors[f], j = JSON.stringify({ p: v.pins || [], n: v.notes || [] }), k = pid + "|" + f;
        if (savedMk[k] === j || (!savedMk[k] && j === '{"p":[],"n":[]}')) return;
        rows.push({ project_id: pid, floor: f, pins: v.pins || [], notes: v.notes || [], _k: k, _j: j });
      });
      if (!rows.length) return 0;
      fail(await sb.from("plan_marks").upsert(rows.map(function (r) { return { project_id: r.project_id, floor: r.floor, pins: r.pins, notes: r.notes }; }), { onConflict: "project_id,floor" }), "儲存平面圖標記");
      rows.forEach(function (r) { savedMk[r._k] = r._j; });
      return rows.length;
    },
    markFloors: function (site) {   // 資料庫裡這個工地有紀錄的樓層（用來把清空的樓層也寫回）
      var pid = SITE_ID[site], L = [];
      Object.keys(savedMk).forEach(function (k) { var p = k.split("|"); if (p[0] === pid) L.push(p.slice(1).join("|")); });
      return L;
    }
  };
  window.DB = DB;
})();
