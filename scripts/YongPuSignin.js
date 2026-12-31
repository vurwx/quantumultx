// v21: pickStreak 取 continuous/streak 字段中的最大值，不再取第一个 day 字段（曾报 1147，页面实际 1149）。
// v20: 打开时今日已签也通知一次（每天一次），不再静默像没自动签；触发条件不满足时打 console 原因。脚本链接加 ?v=20 破 QX 脚本缓存（更新资源不刷新同 URL 脚本缓存是打开没反应的可能原因之一）。
// 永璞小岛自动签到 v19（打开小程序抓到登录态当场自动签，不用手动跑 task；失败打 console 日志供晨检。原 v14（成功/已签通知只报一句+余额，失败才带诊断。原 v13：v12 实测 fresh-auth 仍 401：登录态确已失效。v13 任意 coffee.yongpu.cn 请求都抓 Authorization 不限路径、响应 token 不再擅自拼 Bearer 按原请求头格式套用、存抓取时间新登录态优先试；打开签到页刷新一次后自动更新，之后不用手动）
// v10（重放用抓动作时那套请求头 act.headers，只用最新登录态覆盖 Authorization/token/Cookie；去掉 calendar/config 预请求避免轮换 token；刷新 body 里的时间字段）
const NAME = "永璞小岛签到";
const HDR_KEY = "yongpu_coffee_headers";
const ACT_KEY = "yongpu_coffee_action";
const NOTIFIED_KEY = "yongpu_coffee_notified_date";
const QRY_KEY = "yongpu_coffee_query";
const VER = "v21";
function diag(url, r, j) {
  const mm = String(url).match(/^https?:\/\/([^/]+)([^?]*)/) || [];
  const host = mm[1] || "", path = mm[2] || String(url).split("?")[0];
  const msg = j && (j.message || j.msg || j.error || j.errmsg);
  return host + path + " HTTP" + (r ? r.statusCode : "?") + " code=" + (j && j.code !== undefined ? j.code : "?") + (msg ? " msg=" + String(msg).slice(0, 100) : "") + (!msg && r && r.body ? " body=" + String(r.body).replace(/\s+/g, " ").slice(0, 120) : "");
}
function notify(sub, body) { $notify(NAME, sub, body || ""); }
function log(m) { try { console.log("[永璞 " + VER + "] " + m); } catch (e) {} }
function store(k, v) { if (v === undefined) return $prefs.valueForKey(k) || ""; $prefs.setValueForKey(v, k); }
function done(v) { $done(v || {}); }
function pickStreak(obj) {
  const cands = [];
  (function walk(o, d) {
    if (!o || typeof o !== "object" || d > 4) return;
    for (const k in o) {
      const v = o[k];
      if (/day|streak|continuous/i.test(k) && (typeof v === "number" || /^\d+$/.test(String(v))) && Number(v) > 30) cands.push({k:k, v:Number(v)});
      else if (v && typeof v === "object") walk(v, d + 1);
    }
  })(obj, 0);
  if (!cands.length) return "";
  const pref = cands.filter(c => /continuous|streak/i.test(c.k));
  const pool = pref.length ? pref : cands;
  pool.sort((a,b) => b.v - a.v);
  return "连续 " + pool[0].v + " 天";
}
function pickBalance(obj) {
  const hits = [];
  (function walk(o, d) {
    if (!o || typeof o !== "object" || d > 4) return;
    for (const k in o) {
      const v = o[k];
      if (!/day|streak|continuous|sign/i.test(k) && /point|integral|score|balance|coin|credit|remain|available|bean|积分/i.test(k) && (typeof v === "number" || /^\d+(\.\d+)?$/.test(String(v)))) hits.push({k:k,v:Number(v)});
      else if (v && typeof v === "object") walk(v, d + 1);
    }
  })(obj, 0);
  const tot=hits.filter(h=>/total|balance|available|remain/i.test(h.k)); const pool=(tot.length?tot:hits).filter(h=>h.v>=50); if (!pool.length) return ""; pool.sort((a,b)=>b.v-a.v); return "积分 " + pool[0].v;
}
function jwtExpired(v) {
  const t = String(v || "").replace(/^Bearer\s+/i, "");
  if (t.split(".").length !== 3) return false;
  try { const pl = JSON.parse(atob(t.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); return !!(pl.exp && pl.exp * 1000 < Date.now()); } catch (e) { return false; }
}
function todayStr() {
  const t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}
function cleanHeaders(h) {
  const out = {};
  for (const k in h) {
    if (/^(:|host$|content-length$|accept-encoding$|connection$)/i.test(k)) continue;
    out[k] = h[k];
  }
  return out;
}
if (typeof $response !== "undefined" && $response && typeof $request !== "undefined") {
  try {
    const rh = $response.headers || {};
    const hdr = JSON.parse(store(HDR_KEY) || "{}");
    let changed = false;
    for (const k in rh) {
      if (/^set-cookie$/i.test(k) && !Object.keys(hdr).some(x => /^cookie$/i.test(x))) { hdr["Cookie"] = String(rh[k]).split(";")[0]; changed = true; }
      if (/token/i.test(k)) { hdr[k] = rh[k]; changed = true; }
    }
    const bj = JSON.parse($response.body || "{}");
    if (/wxLogin/i.test($request.url||"")) {
      const paths=[]; (function wk(o,pre,d){ if(!o||typeof o!=="object"||d>4)return; for(const k in o){const v=o[k]; const path=pre?pre+"."+k:k; if(v&&typeof v==="object") wk(v,path,d+1); else paths.push(path+":"+(typeof v==="string"?"s"+v.length:typeof v));} })(bj,"",0);
      let jwtInfo=""; const at=(bj.data&&(bj.data.access_token||bj.data.accessToken))||bj.access_token||"";
      if (typeof at==="string" && at.split(".").length===3) { try{ const pl=JSON.parse(atob(at.split(".")[1].replace(/-/g,"+").replace(/_/g,"/"))); if(pl.exp&&pl.iat) jwtInfo=" JWT寿命"+Math.round((pl.exp-pl.iat)/60)+"min"; }catch(e){} }
      let reqKeys=""; try{reqKeys=" 请求键:"+Object.keys(JSON.parse($request.body||"{}")).join(",");}catch(e){reqKeys=" 请求键:"+String($request.body||"").split("&").map(x=>x.split("=")[0]).join(",");}
      const diagTxt=(($request.url||"").split("?")[0].replace(/^https?:\/\/[^/]+/,""))+" "+paths.join(",")+jwtInfo+reqKeys;
      if (store("yongpu_diag_keys")!==diagTxt) { store("yongpu_diag_keys",diagTxt); notify("登录诊断字段", diagTxt.slice(0,500)); }
    }
    store("yongpu_points", "");
    const ps0 = pickStreak(bj); if (ps0) store("yongpu_streak", ps0);
    const respUrl = $request.url || "";
    const tokenMayRotate = /wxLogin|login|auth|oauth|token|refresh|session/i.test(respUrl);
    (function walk(o, d) {
      if (!o || typeof o !== "object" || d > 4) return;
      for (const k in o) {
        if (tokenMayRotate && /^access_?token$/i.test(k) && typeof o[k] === "string" && o[k].length > 10) {
          hdr["__raw_token"] = o[k]; changed = true;
        } else if (o[k] && typeof o[k] === "object") walk(o[k], d + 1);
      }
    })(bj, 0);
    if (changed) { hdr["__captured_at"] = Date.now(); store(HDR_KEY, JSON.stringify(hdr)); }
        // 只认签到类接口：登录/鉴权类（wxLogin 等）响应里带积分字段也不能当签到动作
        const reqUrl = $request.url || "";
        const isAuthUrl = /wxLogin|login|auth|oauth|token|refresh|session/i.test(reqUrl);
        const isSignUrl = /sign|check_?in|qiandao|calendar\/(sign|check|punch)|punch|daily_?sign/i.test(reqUrl) && !/calendar\/config/i.test(reqUrl);
        const codeOk = String(bj.code) === "0" || String(bj.code) === "200";
        const hasReward = /point|integral|score|reward|积分|连续|streak|days/i.test($response.body || "") && JSON.stringify(bj.data || "").length > 10;
        if (!isAuthUrl && isSignUrl && codeOk && hasReward) {
          const prev = store(ACT_KEY);
          let prevUrl = "";
          try { prevUrl = JSON.parse(prev || "{}").url || ""; } catch (e) {}
          store(ACT_KEY, JSON.stringify({ url: reqUrl, method: $request.method, headers: cleanHeaders($request.headers || {}), body: $request.body || "", capturedAt: Date.now() }));
          store("yongpu_signed_notified_date", todayStr()); log("抓到真签到动作并标记今日已签 " + reqUrl.split("?")[0]); if (prevUrl !== reqUrl) notify("已确认真签到动作 ✅", "");
        } else if (!isAuthUrl && ($request.method || "GET").toUpperCase() !== "GET" && codeOk && /point|integral|score|reward|积分/i.test($response.body || "") && JSON.stringify(bj.data || "").length > 10) {
          // 疑似签到但 URL 不像签到接口：只报 URL 不存动作，避免再误认；截图可据此补白名单
          const diagKey = "yongpu_coffee_diag_url";
          if (store(diagKey) !== reqUrl.split("?")[0]) {
            store(diagKey, reqUrl.split("?")[0]);
            notify("疑似签到接口未认 ⚠️", reqUrl.split("?")[0]);
          }
        }
  } catch (e) {}
  done({});
} else 
if (typeof $request !== "undefined" && $request && $request.url) {
  const url = $request.url;
  const method = ($request.method || "GET").toUpperCase();
  const headers = cleanHeaders($request.headers || {});
  const body = $request.body || "";
  if (/wxLogin/i.test(url) && body) {
    let bk=[]; try{bk=Object.keys(JSON.parse(body));}catch(e){bk=Object.keys(parseQ(body));}
    function parseQ(b){const o={};b.split("&").forEach(x=>{const i=x.indexOf("=");if(i>0)o[x.slice(0,i)]=1;});return o;}
    const bt=url.split("?")[0].replace(/^https?:\/\/[^/]+/,"")+" 请求体键:"+bk.join(",");
    if (store("yongpu_diag_reqkeys")!==bt) { store("yongpu_diag_reqkeys",bt); notify("登录诊断字段", bt); }
  }
  const hasAuth = Object.keys(headers).some(k => /authorization|token|cookie/i.test(k) && String(headers[k]).length > 8);
  if (hasAuth) {
    let merged = {};
    try { merged = JSON.parse(store(HDR_KEY) || "{}"); } catch (e) {}
    for (const k in headers) { if (/^authorization$/i.test(k) && jwtExpired(headers[k])) continue; for (const ok in merged) if (ok.toLowerCase() === k.toLowerCase() && ok !== k) delete merged[ok]; merged[k] = headers[k]; }
    for (const ok in merged) if (/^authorization$/i.test(ok) && jwtExpired(merged[ok])) delete merged[ok];
    merged["__captured_at"] = Date.now(); merged["__auth_path"] = url.split("?")[0].replace(/^https?:\/\/[^/]+/,""); merged["__auth_at"] = Date.now();
    store(HDR_KEY, JSON.stringify(merged));
  }
  if (method === "GET" && /calendar|sign|check_?in|point|integral|member|user/i.test(url) && /info|status|detail|record|list|config|balance|point|integral/i.test(url)) {
    store(QRY_KEY, JSON.stringify({ url, headers }));
  }
  // 已确认动作的同路径新请求：刷新整套动作（新头新 body），不再用旧动作重放
  try {
    const prevAct = JSON.parse(store(ACT_KEY) || "{}");
    if (prevAct.url && prevAct.url.split("?")[0] === url.split("?")[0] && method !== "GET") {
      store(ACT_KEY, JSON.stringify({ url, method, headers, body: body || prevAct.body || "", capturedAt: Date.now() }));
    }
  } catch (e) {}
  const today = todayStr();
  // 打开小程序就签：抓到登录态当场重放签到动作，不用手动跑 task。
  // 同一登录态只试一次（防打开时一串请求重复签）；token 轮换后新值可再试。
  let actObj = null; try { actObj = JSON.parse(store(ACT_KEY) || "null"); } catch (e) {}
  const authVal = (() => { for (const k in headers) if (/authorization|token/i.test(k)) return String(headers[k]); return ""; })();
  const isSignReq = actObj && actObj.url && actObj.url.split("?")[0] === url.split("?")[0] && method !== "GET";
  if (hasAuth && actObj && actObj.url && !isSignReq && store("yongpu_signed_notified_date") !== today && store("yongpu_last_try_auth") !== authVal) {
    store("yongpu_last_try_auth", authVal);
    store("yongpu_auth_failed", "");
    const h = Object.assign({}, actObj.headers || {});
    for (const k in headers) if (/authorization|token|cookie/i.test(k)) h[k] = headers[k];
    for (const k in h) if (/^__/.test(k)) delete h[k];
    const opts = { url: actObj.url, method: actObj.method || "POST", headers: h };
    if (actObj.body) opts.body = actObj.body;
    log("打开小程序触发自动签到 " + actObj.url.split("?")[0]);
    $task.fetch(opts).then(r => {
      let j = {}; try { j = JSON.parse(r.body); } catch (e) {}
      const msg = j.message || j.msg || j.error || "";
      const code = j.code !== undefined ? j.code : "";
      if (/已签|重复|already/i.test(msg + String(r.body || "").slice(0, 200))) {
        store("yongpu_signed_notified_date", today); log("打开签到: 今日已签到"); notify("今日已签到 👌", store("yongpu_streak"));
      } else if (r.statusCode >= 200 && r.statusCode < 300 && (String(code) === "0" || String(code) === "200")) {
        store("yongpu_signed_notified_date", today); log("打开签到: 成功 " + diag(actObj.url, r, j)); notify("签到成功 🎉", pickStreak(j) || store("yongpu_streak"));
      } else {
        log("打开签到失败 " + diag(actObj.url, r, j));
        if (r.statusCode === 401 || r.statusCode === 403 || /登录|过期|unauthor|token/i.test(msg)) store("yongpu_auth_failed", "1");
        notify("签到失败 ❌", diag(actObj.url, r, j) + " 打开触发");
      }
      done({});
    }, e => { log("打开签到请求失败 " + String(e)); notify("签到失败 ❌", "打开触发 " + String(e)); done({}); });
  } else {
    if (hasAuth && store("yongpu_auth_failed") === "1" && store("yongpu_signed_notified_date") === today) { store("yongpu_auth_failed", ""); }
    if (hasAuth && store("yongpu_signed_notified_date") === today && store("yongpu_open_notified_date") !== today) {
      store("yongpu_open_notified_date", today); log("打开触发: 今日已签，通知一次"); notify("今日已签到 👌", store("yongpu_streak"));
    } else if (hasAuth) log("打开触发未签: act="+(actObj&&actObj.url?"有":"无")+" signed="+store("yongpu_signed_notified_date")+" last_try_same="+(store("yongpu_last_try_auth")===authVal));
    done({});
  }
} else {
  const hdrRaw = store(HDR_KEY);
  const actRaw = store(ACT_KEY);
  if (!hdrRaw) { log("task失败: 未抓到登录态"); notify("未抓到登录态 ⚠️", "请打开永璞小岛进签到页抓一次"); done(); }
  else if (!actRaw) { log("task失败: 未抓到签到动作"); notify("未抓到签到动作 ⚠️", "请手动签一次抓签到请求"); done(); }
  else {
    let headers = {}, act = {};
    try { headers = JSON.parse(hdrRaw); } catch (e) {}
    try { act = JSON.parse(actRaw); } catch (e) {}
    // v8 误存的 wxLogin 等登录类动作直接作废，不重放（重放只会 code=500）
    if (/wxLogin|login|auth|oauth|token|refresh|session/i.test(act.url || "") || !/sign|check_?in|qiandao|calendar\/(sign|check|punch)|punch|daily_?sign/i.test(act.url || "")) {
      store(ACT_KEY, "");
      notify("未抓到真签到动作 ⚠️", "旧存的是登录接口已作废，请打开永璞小岛手动签一次抓真动作");
      done();
    } else {
    // 尝试1：原样重放抓到的真请求（不刷时间戳、不混搭头）；401/登录失效才尝试2换最新 Authorization
    const attempt = (opts, label, cb) => {
      $task.fetch(opts).then(r => {
        let j = {}; try { j = JSON.parse(r.body); } catch (e) {}
        cb(r, j, label);
      }, e => { log("task请求失败 " + label + " " + String(e)); notify("请求失败 ❌", label + " " + String(e)); done(); });
    };
    const signedKey = "yongpu_signed_notified_date", failKey = "yongpu_fail_notified_date";
    if (store(signedKey) === todayStr()) { done(); return; }
    const notifySigned = (sub, body) => { log("task签到结果 " + sub); if (store(signedKey) !== todayStr()) { store(signedKey, todayStr()); notify(sub, body); } };
    const notifyFail = (sub, body) => { log("task签到失败 " + sub + " " + (body || "")); if (new Date().getHours() >= 20 && store(failKey) !== todayStr()) { store(failKey, todayStr()); notify(sub, body); } };
    const verifyThen = (headSub, r, j, label) => {
      const bal = pickBalance(j);
      const qryRaw = store(QRY_KEY);
      if (!qryRaw) { notifySigned(headSub, store("yongpu_streak")); done(); return; }
      let q = {}; try { q = JSON.parse(qryRaw); } catch (e) {}
      $task.fetch({ url: q.url, method: "GET", headers: q.headers || {} }).then(r2 => {
        let j2 = {}; try { j2 = JSON.parse(r2.body); } catch (e) {}
        const txt = JSON.stringify(j2);
        const verified = txt.indexOf(todayStr()) >= 0 && /sign|check|streak|连续|days/i.test(txt);
        if (verified) notifySigned(headSub, pickStreak(j2) || store("yongpu_streak")); else notifyFail("⚠️ 可能未真正签到", diag(act.url, r, j) + " " + label + " 日历未核对到今日，请看明细");
        done();
      }, () => { notifySigned(headSub, store("yongpu_streak")); done(); });
    };
    const handle = (r, j, label) => {
      const msg = j.message || j.msg || j.error || "";
      const code = j.code !== undefined ? j.code : "";
      const bal = pickBalance(j);
      const authFail = r.statusCode === 401 || r.statusCode === 403 || String(code) === "401" || /登录|未登录|过期|unauthor|token/i.test(msg);
      if (authFail && label !== "fresh-auth") {
        if (label === "fresh-first") { store("yongpu_auth_failed", "1"); notifyFail("签到失败 ❌", diag(act.url, r, j) + " fresh-auth仍401 " + authDiag(headers)); done(); return; }
        const h2 = Object.assign({}, act.headers || {});
        for (const k in headers) if (/token|cookie/i.test(k)) h2[k] = headers[k];
        for (const k in h2) if (/^authorization$/i.test(k)) delete h2[k];
        delete h2["__raw_token"]; delete h2["__captured_at"];
        const opts2 = { url: act.url, method: act.method || "POST", headers: h2 };
        if (act.body) opts2.body = act.body;
        attempt(opts2, "fresh-auth", handle);
        return;
      }
      const successLike = r.statusCode >= 200 && r.statusCode < 300 && (String(code) === "0" || String(code) === "200");
      if (/已签|重复|already/i.test(msg + String(r.body || "").slice(0, 200))) { notifySigned("今日已签到 👌", store("yongpu_streak")); done(); }
      else if (successLike) verifyThen("签到成功 🎉", r, j, label);
      else { if (authFail) store("yongpu_auth_failed", "1"); notifyFail("签到失败 ❌", diag(act.url, r, j) + " " + label + (authFail ? " " + authDiag(headers) : "")); done(); }
    };
    const hdrAt = Number(headers["__captured_at"] || 0), actAt = Number(act.capturedAt || 0);
    const authDiag = h => { const names = Object.keys(h || {}).filter(k => /authorization|token|cookie/i.test(k) && !/^__/.test(k)); let bk = ""; try { bk = Object.keys(JSON.parse(act.body || "{}")).join(","); } catch (e) { bk = act.body ? "non-json" : "empty"; } const age = hdrAt ? Math.round((Date.now() - hdrAt) / 60000) + "min" : "?"; return "头:" + (names.join(",") || "无") + " 抓取:" + age + "前" + (headers["__auth_path"] ? "(" + headers["__auth_path"] + ")" : "") + " body键:" + bk; };
    if (hdrAt > actAt) {
      const h1 = Object.assign({}, act.headers || {});
      for (const k in headers) if (/token|cookie/i.test(k)) h1[k] = headers[k];
      for (const k in h1) if (/^authorization$/i.test(k)) delete h1[k];
      delete h1["__raw_token"]; delete h1["__captured_at"];
      const optsF = { url: act.url, method: act.method || "POST", headers: h1 };
      if (act.body) optsF.body = act.body;
      attempt(optsF, "fresh-first", handle);
    } else {
      const opts1 = { url: act.url, method: act.method || "POST", headers: act.headers || {} };
      if (act.body) opts1.body = act.body;
      attempt(opts1, "verbatim", handle);
    }
    }
  }
}
