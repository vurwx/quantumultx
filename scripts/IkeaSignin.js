// 宜家家居自动签到 v13
// v13 修两件事（2026-12-30 截图：积分报 6000、实际可用 1281；activity HTTP401）：
//  1) 积分不再通用乱抓：旧 pickBalance 扫任意 *.ikea.cn 响应里带 point/total/available 的最大数
//     并存 ikea_points 兜底，商品/活动字段（如 6000）就被当积分。v13 删 pickBalance、清旧
//     ikea_points，只认积分接口 GET /customer-bff/point/benefit/summary 的 data.availablePoints
//     （公开实现 WillpowerJin/ql-scripts ikea/daily.py get_points 实证）；查不到就不报积分，绝不猜。
//  2) 401 是 idToken 过期（公开实现：idToken 7 天、refreshToken 30 天轮换）：旧版没抓
//     refreshToken、没续期，且 token 只在 activity 请求时才更新。v13 抓登录/刷新响应里的
//     idToken+refreshToken 成对保存、任意 bff 请求都可更新更新的 token；任务开始 token 过期/
//     剩 <48h 或接口回 401 时调 /customer-bff/v1.0/customer/account/refresh-token 续期一次并重试，
//     轮换后的新对子整对存回。没抓到 refreshToken 时明说打开小程序刷新，不再刷 diag 字段串。
//  附带：请求头大小写不敏感删旧 Authorization 只留当前 token（防新旧双头）；抓取/模板/已签
//  通知分开去重，不再互相顶掉反复弹；同一天成功/已签只通知一次。
// v11（公开实现实证：encryptData、XOR 密钥 JWT partyUId、明文 activityId/eventType/gameplayId）
// v6：存真实 activity/participants/events URL，签后回查 lastSignInDate=今天才报成功。
const KEY = "ikea_signin_token";
const KEY_REFRESH = "ikea_signin_refresh_token";
const KEY_HDR = "ikea_signin_headers";
const KEY_ACT = "ikea_signin_activity_url";
const KEY_PART = "ikea_signin_participants_url";
const KEY_EVENT = "ikea_signin_events_url";
const KEY_NOTIFIED = "ikea_signin_notified";
const KEY_NOTIFIED_CAP = "ikea_signin_notified_capture";
const KEY_NOTIFIED_DONE = "ikea_signin_notified_done";
const KEY_EVENT_REQ = "ikea_signin_events_req";
const KEY_EVENT_PENDING = "ikea_signin_events_pending";
const VER = "v13";
const APP_KID = "3384ead695302a228ab14e5251251dde";
const WEB_KID = "f69204cf6d4cda842df32f779f94b818";
// 清掉旧版乱抓存下的假积分，永不再用
try { $prefs.setValueForKey("", "ikea_points"); } catch (e) {}
function diag(url, r, j) {
  const mm = String(url).match(/^https?:\/\/([^/]+)([^?]*)/) || [];
  const host = mm[1] || "", path = mm[2] || String(url).split("?")[0];
  const keys = j && typeof j === "object" ? Object.keys(j).join(",") : "";
  const msg = (j && (j.message || j.error || j.msg)) || "";
  return host + path + " HTTP" + (r ? r.statusCode : "?") + " keys=" + keys + (j && j.code !== undefined ? " code=" + j.code : "") + (msg ? " msg=" + String(msg).slice(0, 100) : "");
}
function ikeaEncrypt(payload, key) { const str = JSON.stringify(payload); let o = ""; for (let i = 0; i < str.length; i++) o += String.fromCharCode(str.charCodeAt(i) ^ key.charCodeAt(i % key.length)); return btoa(o); }
function ikeaDecrypt(b64, key) { const raw = atob(b64); let o = ""; for (let i = 0; i < raw.length; i++) o += String.fromCharCode(raw.charCodeAt(i) ^ key.charCodeAt(i % key.length)); return o; }
function b64Json(s) {
  try {
    let p = String(s).replace(/-/g, "+").replace(/_/g, "/");
    while (p.length % 4) p += "=";
    return JSON.parse(atob(p));
  } catch (e) { return {}; }
}
function jwtPayload(t) { return t && t.split(".")[1] ? b64Json(t.split(".")[1]) : {}; }
function jwtHeader(t) { return t && t.split(".")[0] ? b64Json(t.split(".")[0]) : {}; }
function jwtExp(t) { return Number(jwtPayload(t).exp || 0); }
function jwtIat(t) { return Number(jwtPayload(t).iat || 0); }
function isJwt(t) { return typeof t === "string" && /^eyJ[^.]+\.[^.]+\./.test(t) && t.length > 20; }
function partyUidOf(token) { const p = jwtPayload(token); const keys = ["partyUId", "partyUID", "party_uid", "partyUid", "user_id", "sub"]; for (let i = 0; i < keys.length; i++) if (p[keys[i]]) return String(p[keys[i]]); return ""; }
function notify(t, s, b) { $notify(t, s, b); }
function todayStr() {
  const t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}
function parseQuery(url) {
  const q = {};
  (String(url).split("?")[1] || "").split("&").forEach(p => {
    const i = p.indexOf("=");
    if (i > 0) q[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1));
  });
  return q;
}
function rootOf(url) {
  const path = String(url).split("?")[0];
  const m = path.match(/^(https?:\/\/[^/]+(?:\/[^/]+)*?\/v\d+(?:\.\d+)?)\//);
  if (m) return m[1];
  const i = path.indexOf("/activity");
  return i > 0 ? path.slice(0, i) : path.replace(/\/[^/]*$/, "");
}
function originOf(url) {
  const m = String(url || "").match(/^(https?:\/\/[^/]+)/);
  return m ? m[1] : "https://bff.app.ikea.cn";
}
function isSignName(url) { return /sign/i.test(parseQuery(url).name || ""); }
// 大小写不敏感删旧 Authorization/伪头，只留当前 token 一个
function cleanHeaders(h, token) {
  const out = {};
  for (const k in (h || {})) {
    if (/^(:|host$|content-length$|accept-encoding$|connection$|authorization$)/i.test(k)) continue;
    out[k] = h[k];
  }
  if (token) out["Authorization"] = "Bearer " + token;
  return out;
}
// 新 token 是否该覆盖旧的：过期旧的必换；未过期只换 exp 更晚的；有效 App token 不被 Web token 顶掉
function tokenBetter(nw, old) {
  if (!isJwt(nw)) return false;
  if (!isJwt(old)) return true;
  if (nw === old) return false;
  const now = Date.now() / 1000;
  const oldValidApp = jwtHeader(old).kid === APP_KID && jwtExp(old) > now;
  if (oldValidApp && jwtHeader(nw).kid === WEB_KID) return false;
  if (jwtExp(old) <= now && jwtExp(nw) > now) return true;
  return jwtExp(nw) > jwtExp(old);
}
function refreshBetter(nw, old) {
  if (!isJwt(nw)) return false;
  if (!isJwt(old)) return true;
  if (nw === old) return false;
  return jwtIat(nw) > jwtIat(old) || jwtExp(nw) > jwtExp(old);
}
// idToken+refreshToken 成对保存（同响应来的才一起存，partyUId 对不上不存 refresh）
function savePair(idToken, refreshToken) {
  let changed = false;
  const oldTok = $prefs.valueForKey(KEY) || "";
  const oldRef = $prefs.valueForKey(KEY_REFRESH) || "";
  if (isJwt(idToken) && tokenBetter(idToken, oldTok)) { $prefs.setValueForKey(idToken, KEY); changed = true; }
  if (isJwt(refreshToken) && refreshBetter(refreshToken, oldRef)) {
    const uidRef = partyUidOf(refreshToken);
    const uidTok = partyUidOf(isJwt(idToken) ? idToken : oldTok);
    if (!uidRef || !uidTok || uidRef === uidTok) { $prefs.setValueForKey(refreshToken, KEY_REFRESH); changed = true; }
  }
  return changed;
}
function findTokens(obj, depth) {
  const out = {};
  if (!obj || typeof obj !== "object" || depth > 4) return out;
  for (const k in obj) {
    const v = obj[k];
    if (typeof v === "string" && isJwt(v)) {
      if (/^idToken$/i.test(k) || /^accessToken$/i.test(k)) out.idToken = out.idToken || v;
      else if (/^refreshToken$/i.test(k)) out.refreshToken = v;
    } else if (v && typeof v === "object") {
      const sub = findTokens(v, depth + 1);
      if (sub.idToken && !out.idToken) out.idToken = sub.idToken;
      if (sub.refreshToken && !out.refreshToken) out.refreshToken = sub.refreshToken;
    }
  }
  return out;
}

if (typeof $response !== "undefined" && $response && typeof $request !== "undefined" && $request.url) {
  const url = $request.url;
  const isBff = /\/\/bff\.app\.ikea\.cn\//.test(url);
  if (isBff) {
    // 登录/刷新响应里的 idToken+refreshToken 成对抓；其它响应绝不抓积分数字
    try {
      const toks = findTokens(JSON.parse($response.body || "{}"), 0);
      if (toks.idToken || toks.refreshToken) savePair(toks.idToken, toks.refreshToken);
    } catch (e) {}
  }
  if (/\/activity\/events$/.test(url.split("?")[0])) {
    let j = {}; try { j = JSON.parse($response.body || "{}"); } catch (e) {}
    if (($request.method || "GET").toUpperCase() !== "GET" && $request.body) {
      const tpl = { url: url, method: $request.method, headers: cleanHeaders($request.headers || {}, ""), body: $request.body };
      const oldTplStr = $prefs.valueForKey(KEY_EVENT_REQ) || "";
      let oldTpl = null; try { oldTpl = JSON.parse(oldTplStr || "null"); } catch (e) {}
      const isNewTpl = !oldTpl || oldTpl.url !== tpl.url || oldTpl.body !== tpl.body;
      $prefs.setValueForKey(JSON.stringify(tpl), KEY_EVENT_REQ);
      // 模板没变（每天手动签都会走到这）不重复弹；新模板才报一次
      if (isNewTpl && ["0", "200", "5147"].indexOf(String(j.code)) >= 0) {
        notify("宜家家居签到", "已确认真签到动作 ✅", url.split("?")[0]);
      }
    }
  }
  $done({});
} else if (typeof $request !== "undefined" && $request && $request.url) {
  const url = $request.url;
  const path = url.split("?")[0];
  const h = $request.headers || {};
  let auth = "";
  for (const k in h) if (/^authorization$/i.test(k)) auth = h[k];
  const token = String(auth || "").replace(/^Bearer\s+/i, "");
  const isBff = /\/\/bff\.app\.ikea\.cn\//.test(url);

  if (/\/activity$/.test(path)) {
    const old = $prefs.valueForKey(KEY_ACT) || "";
    if (!old || isSignName(url) || !isSignName(old)) $prefs.setValueForKey(url, KEY_ACT);
  }
  const signFirst = (key, u) => { const old = $prefs.valueForKey(key) || ""; if (!old || isSignName(u) || !isSignName(old)) $prefs.setValueForKey(u, key); };
  if (/\/activity\/participants$/.test(path)) signFirst(KEY_PART, url);
  if (/\/activity\/events$/.test(path)) {
    signFirst(KEY_EVENT, url);
    if (($request.method || "GET").toUpperCase() !== "GET" && $request.body) {
      const tplStr = JSON.stringify({ url, method: $request.method, headers: cleanHeaders(h, ""), body: $request.body });
      $prefs.setValueForKey(tplStr, KEY_EVENT_PENDING);
      $prefs.setValueForKey(tplStr, KEY_EVENT_REQ);
    }
  }
  // 刷新请求体里的 refreshToken 也抓（小程序/App 自动续期时会发）
  if (isBff && /\/refresh-token$/.test(path) && $request.body) {
    try {
      const bj = JSON.parse($request.body);
      if (bj && bj.refreshToken) savePair("", bj.refreshToken);
    } catch (e) {}
  }

  // 任意 bff 请求都可更新登录态（打开积分商城/我的页即可，不必非进签到页）；
  // 只存更新的 token，headers 存无 Authorization 版，任务时现拼当前 token
  if (isBff && isJwt(token)) {
    const oldTok = $prefs.valueForKey(KEY) || "";
    if (token === oldTok || tokenBetter(token, oldTok)) {
      $prefs.setValueForKey(JSON.stringify(cleanHeaders(h, "")), KEY_HDR);
      if (token !== oldTok) $prefs.setValueForKey(token, KEY);
    }
  }

  const hasAct = !!($prefs.valueForKey(KEY_ACT) || $prefs.valueForKey(KEY_PART));
  const hasTok = !!$prefs.valueForKey(KEY);
  if (hasTok) {
    const level = todayStr() + (hasAct ? ":full" : ":token");
    const notified = $prefs.valueForKey(KEY_NOTIFIED_CAP) || "";
    // 兼容旧版共用 key：今天已报过 full 就不因升级再弹
    const oldNotified = $prefs.valueForKey(KEY_NOTIFIED) || "";
    const alreadyFull = notified === todayStr() + ":full" || oldNotified === todayStr() + ":full";
    if (notified !== level && !(alreadyFull && level === todayStr() + ":token") && !(alreadyFull && level === todayStr() + ":full" && notified === "")) {
      $prefs.setValueForKey(level, KEY_NOTIFIED_CAP);
      const hasRef = !!$prefs.valueForKey(KEY_REFRESH);
      if (hasAct) notify("宜家家居签到", "已抓到登录态+活动请求 ✅", hasRef ? "含自动续期，定时自动签" : ($prefs.valueForKey(KEY_EVENT_REQ) ? "含真签到模板，定时自动签" : "尚无真签到模板，未签时手动签一次抓模板"));
      else notify("宜家家居签到", "已抓到登录态 ✅", "但还没抓到活动请求，请进宜家签到页停留几秒/下拉刷新");
    } else if (notified !== level) {
      $prefs.setValueForKey(level, KEY_NOTIFIED_CAP);
    }
  }
  $done({});
} else {
  let token = $prefs.valueForKey(KEY) || "";
  let refreshTok = $prefs.valueForKey(KEY_REFRESH) || "";
  const actUrl0 = $prefs.valueForKey(KEY_ACT) || "";
  const partUrl = $prefs.valueForKey(KEY_PART) || "";
  const eventUrl = $prefs.valueForKey(KEY_EVENT) || "";
  const origin = originOf(actUrl0 || partUrl || eventUrl);
  const zip = parseQuery(actUrl0 || partUrl).zipCode || "400052";
  // 没抓到活动 URL 时用公开实现实证的活动名接口，不再猜 sign_in_年份
  const actUrl = actUrl0 || (origin + "/customer-bff/v3.0/activity?name=FAMILY_MEMBER_DAILY_SIGN_IN&zipCode=" + zip);
  const root = rootOf(actUrl);
  const partOf = actId => root + "/activity/participants?activityId=" + actId + "&zipCode=" + zip;
  let savedHdr = {}; try { savedHdr = JSON.parse($prefs.valueForKey(KEY_HDR) || "{}"); } catch (e) {}
  let refreshed = false;

  const buildHeaders = () => {
    const headers = cleanHeaders(savedHdr, token);
    headers["Content-Type"] = "application/json";
    headers["Accept"] = "application/json, text/plain, */*";
    if (!headers["Origin"] && !headers["origin"]) headers["Origin"] = "https://res.app.ikea.cn";
    if (!headers["Referer"] && !headers["referer"]) headers["Referer"] = "https://res.app.ikea.cn/";
    if (!headers["User-Agent"] && !headers["user-agent"]) headers["User-Agent"] = "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 MicroMessenger/8.0.49";
    return headers;
  };
  const fail = msg => { console.log("[宜家 " + VER + "] " + msg); notify("宜家家居签到", "签到失败 ❌", msg); $done(); };
  const failExpired = () => {
    console.log("[宜家 " + VER + "] token expired, refresh=" + (refreshTok ? "present-but-failed" : "missing"));
    notify("宜家家居签到", "登录态过期 ⚠️", "打开宜家小程序任意页刷新后手动签一次保护连签");
    $done();
  };
  const doneNotify = (sub, body) => {
    const dk = todayStr() + ":" + VER + ":done";
    if ($prefs.valueForKey(KEY_NOTIFIED_DONE) === dk) { $done(); return; }
    $prefs.setValueForKey(dk, KEY_NOTIFIED_DONE);
    notify("宜家家居签到", sub, body);
    $done();
  };

  // 续期：公开实现同接口同构造；kid 分 App/Web 头，未知 kid（小程序）沿用抓到的 Source/X-Client，没有才用 App 头
  const doRefresh = cb => {
    if (!refreshTok || refreshed) { cb(false); return; }
    if (jwtExp(refreshTok) && jwtExp(refreshTok) <= Date.now() / 1000) { cb(false); return; }
    refreshed = true;
    const kid = jwtHeader(refreshTok).kid || "";
    let rh;
    if (kid === WEB_KID) {
      rh = { "Source": "NEW_WEB", "X-Client-Platform": "PcWeb", "X-Client-Channel": "WEB", "Origin": "https://www.ikea.cn", "Referer": "https://www.ikea.cn/", "Accept": "application/json, text/plain, */*", "Content-Type": "application/json" };
    } else {
      rh = cleanHeaders(savedHdr, "");
      delete rh["Content-Type"]; delete rh["content-type"];
      if (!rh["Source"] && !rh["source"]) rh["Source"] = "SHOPPABLE_APP";
      if (!rh["X-Client-Platform"]) rh["X-Client-Platform"] = "iOS";
      if (!rh["X-Client-Version"]) rh["X-Client-Version"] = "5.20.0";
      if (!rh["Origin"] && !rh["origin"]) rh["Origin"] = "https://res.app.ikea.cn";
      if (!rh["Referer"] && !rh["referer"]) rh["Referer"] = "https://res.app.ikea.cn/";
      rh["Accept"] = "application/json, text/plain, */*";
      rh["Content-Type"] = "application/json";
    }
    if (!rh["User-Agent"] && !rh["user-agent"]) rh["User-Agent"] = "Mozilla/5.0 (Linux; Android 14; Mobile) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Mobile Safari/537.36";
    $task.fetch({ url: origin + "/customer-bff/v1.0/customer/account/refresh-token", method: "POST", headers: rh, body: JSON.stringify({ refreshToken: refreshTok }) }).then(r => {
      let j = {}; try { j = JSON.parse(r.body); } catch (e) {}
      const d = j.data || {};
      const newId = d.idToken || d.accessToken || "";
      const newRef = d.refreshToken || "";
      if (r.statusCode === 200 && ["0", "200"].indexOf(String(j.code)) >= 0 && isJwt(newId)) {
        token = newId;
        if (isJwt(newRef)) refreshTok = newRef;
        // 轮换整对存回（绕过 tokenBetter：服务端刚发的就是最新）
        $prefs.setValueForKey(token, KEY);
        if (isJwt(newRef)) $prefs.setValueForKey(refreshTok, KEY_REFRESH);
        console.log("[宜家 " + VER + "] refresh ok");
        cb(true);
      } else {
        console.log("[宜家 " + VER + "] refresh fail " + diag(origin + "/customer-bff/v1.0/customer/account/refresh-token", r, j));
        cb(false);
      }
    }, e => { console.log("[宜家 " + VER + "] refresh error " + e); cb(false); });
  };

  // 只认可用积分接口 availablePoints；失败/无字段返回 null，通知就不带积分
  const getPoints = (retried, cb) => {
    const url = origin + "/customer-bff/point/benefit/summary";
    $task.fetch({ url, method: "GET", headers: buildHeaders() }).then(r => {
      if (r.statusCode === 401 && !retried) { doRefresh(ok => ok ? getPoints(true, cb) : cb(null)); return; }
      let j = {}; try { j = JSON.parse(r.body); } catch (e) {}
      const v = j && j.data ? j.data.availablePoints : null;
      cb(typeof v === "number" || /^\d+(\.\d+)?$/.test(String(v)) ? Number(v) : null);
    }, () => cb(null));
  };
  const finishSigned = (sub, days) => {
    getPoints(false, pts => {
      doneNotify(sub, "连续 " + (days || "?") + " 天" + (pts !== null ? " 积分 " + pts : ""));
    });
  };

  const signWith = (actId, gid, retried) => {
    $task.fetch({ url: partOf(actId), method: "GET", headers: buildHeaders() }).then(r2 => {
      if (r2.statusCode === 401 && !retried) { doRefresh(ok => ok ? signWith(actId, gid, true) : failExpired()); return; }
      if (r2.statusCode === 401) { failExpired(); return; }
      let props = {};
      try { props = ((JSON.parse(r2.body).data || {}).properties) || {}; } catch (e) {}
      if (props.lastSignInDate === todayStr()) { finishSigned("今日已签到 👌", props.consecutiveDays); return; }
      if (!gid) { fail("未取到签到玩法信息，请打开宜家签到页刷新一次"); return; }
      let tpl = null; try { tpl = JSON.parse($prefs.valueForKey(KEY_EVENT_REQ) || "null"); } catch (e) {}
      let evUrl = eventUrl || (root + "/activity/events"), body = "", tplNote = "no-template";
      const puid = partyUidOf(token);
      if (!puid) { failExpired(); return; }
      const payload = { activityId: isNaN(Number(actId)) ? actId : Number(actId), eventType: "DAILY_SIGN_IN", gameplayId: isNaN(Number(gid)) ? gid : Number(gid) };
      if (tpl && tpl.body) {
        evUrl = tpl.url || evUrl;
        body = tpl.body; tplNote = "template-verbatim";
        try {
          const bj = JSON.parse(tpl.body);
          const encField = bj.encryptData ? "encryptData" : (bj.encryptedBody ? "encryptedBody" : "");
          if (encField) {
            const dec = JSON.parse(ikeaDecrypt(bj[encField], puid));
            if (dec && (dec.activityId || dec.gameplayId)) {
              bj[encField] = ikeaEncrypt(payload, puid);
              body = JSON.stringify(bj); tplNote = "template-" + encField + "-refreshed";
            }
          }
        } catch (e) {}
      } else {
        body = JSON.stringify({ encryptData: ikeaEncrypt(payload, puid) });
        tplNote = "constructed-encryptData";
      }
      const evHeaders = cleanHeaders(tpl && tpl.headers ? tpl.headers : savedHdr, token);
      evHeaders["Content-Type"] = "application/json";
      evHeaders["Accept"] = "application/json, text/plain, */*";
      $task.fetch({ url: evUrl, method: "POST", headers: evHeaders, body }).then(r3 => {
        let j = {};
        try { j = JSON.parse(r3.body); } catch (e) {}
        if ((r3.statusCode === 401 || String(j.code) === "401" || String(j.code) === "10001") && !retried) {
          doRefresh(ok => ok ? signWith(actId, gid, true) : failExpired());
          return;
        }
        if (r3.statusCode === 401 || String(j.code) === "401" || String(j.code) === "10001") { failExpired(); return; }
        const ok = String(j.code) === "0" || String(j.code) === "200";
        const already = String(j.code) === "5147";
        if (!ok && !already) { fail(diag(evUrl, r3, j) + " " + tplNote + " " + VER); return; }
        $task.fetch({ url: partOf(actId), method: "GET", headers: buildHeaders() }).then(r4 => {
          let p2 = {};
          try { p2 = ((JSON.parse(r4.body).data || {}).properties) || {}; } catch (e) {}
          if (p2.lastSignInDate === todayStr()) {
            finishSigned(ok ? "签到成功 🎉" : "今日已签到 👌", p2.consecutiveDays || props.consecutiveDays);
          } else {
            notify("宜家家居签到", "⚠️ 接口回成功但回查未见今日签到", "连续 " + (p2.consecutiveDays || "?") + " 天，请手动确认");
            $done();
          }
        }, () => { notify("宜家家居签到", "⚠️ 已发签到请求但回查失败", "请手动确认"); $done(); });
      }, e => fail("请求失败 " + e));
    }, e => fail("请求失败 " + e));
  };

  const flow = retried => {
    $task.fetch({ url: actUrl, method: "GET", headers: buildHeaders() }).then(r1 => {
      if (r1.statusCode === 401 && !retried) { doRefresh(ok => ok ? flow(true) : failExpired()); return; }
      if (r1.statusCode === 401) { failExpired(); return; }
      if (/no Route matched/i.test(r1.body || "")) {
        if (actUrl0) $prefs.setValueForKey("", KEY_ACT);
        fail("存的活动路由已失效（no Route），已清掉，请打开宜家签到页重抓一次");
        return;
      }
      let d = {}, j1 = {};
      try { j1 = JSON.parse(r1.body); d = j1.data || {}; } catch (e) {}
      const games = d.gameplayList || d.gameplays || d.playList || [];
      let gid = null;
      const exact = games.filter(g => String(g.gameplayType || g.type || "") === "DAILY_SIGN_IN")[0];
      if (exact) gid = exact.id || exact.gameplayId;
      if (!gid) games.forEach(g => { if (!gid && /sign|daily|check/i.test(String(g.type || g.gameplayType || "") + " " + String(g.name || g.gameplayName || ""))) gid = g.id || g.gameplayId; });
      if (!gid && games.length === 1) gid = games[0].id || games[0].gameplayId;
      if (!d.id || !gid) {
        // 只有 participants 时用其 activityId 查状态（已签能报，未签缺玩法 ID 会提示补抓）
        const partActId = parseQuery(partUrl).activityId;
        if (partActId && !actUrl0) { signWith(partActId, null, retried); return; }
        fail(diag(actUrl, r1, j1) + " actId=" + (d.id || "?") + " games=" + games.length + " " + VER);
        return;
      }
      signWith(d.id, gid, retried);
    }, e => fail("请求失败 " + e));
  };

  // 开始：没 token / 过期 / 剩 <48h 先续期；续不了且已过期就明说，不拿死 token 去撞 401
  const now = Date.now() / 1000;
  const exp = jwtExp(token);
  if (!token && !refreshTok) {
    notify("宜家家居签到", "未抓到登录态 ⚠️", "请打开宜家小程序进签到页抓一次");
    $done();
  } else if ((!token || (exp && exp - now < 48 * 3600)) && refreshTok) {
    doRefresh(ok => {
      if (ok) flow(false);
      else if (token && exp > now) flow(false);
      else failExpired();
    });
  } else if (token && exp && exp <= now) {
    failExpired();
  } else {
    flow(false);
  }
}
