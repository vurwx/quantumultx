// 活力伊利签到（QX）
// 组件抓 access-token：微信打开「活力伊利」小程序随便逛逛即可，抓到会通知
// 定时任务：查状态 → 未签则签 → 复查状态/积分，只认复查结果
// 接口依据：yang7758258/ohhh_QL-Script yili_daily.js（2026-11-14 版）网关与接口表
const KEY = "yili_signin_ck_v1";
const HOST = "msmarket.msx.digitalyili.com";
const BASE = "https://" + HOST + "/gateway/api";
const TENANT = "1559474730809618433";
const APPID = "wx06af0ef532292cd3";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/144.0.0.0 Safari/537.36 MicroMessenger/7.0.20.1781(0x6700143B) NetType/WIFI MiniProgramEnv/Windows WindowsWechat/WMPF WindowsWechat(0x63090a13)";

function notify(sub, body) { $notify("活力伊利签到", sub || "", body || ""); }
function done(v) { $done(v || {}); }

function headerGet(headers, name) {
  if (!headers) return "";
  const want = name.toLowerCase();
  for (const k in headers) if (k.toLowerCase() === want) return headers[k];
  return "";
}

// ---- 抓取模式 ----
if (typeof $request !== "undefined" && $request && $request.headers) {
  const token = headerGet($request.headers, "access-token");
  if (token) {
    let old = {};
    try { old = JSON.parse($prefs.valueForKey(KEY) || "{}"); } catch (e) {}
    const ck = {
      token: token,
      tenant: headerGet($request.headers, "tenant-id") || TENANT,
      scene: headerGet($request.headers, "scene") || "1256",
      ua: headerGet($request.headers, "user-agent") || UA,
      referer: headerGet($request.headers, "referer") || ("https://servicewechat.com/" + APPID + "/928/page-frame.html"),
      ts: Date.now()
    };
    $prefs.setValueForKey(JSON.stringify(ck), KEY);
    if (old.token !== token) notify("已抓到登录态 👌", "定时任务会自动签到");
  }
  done({});
} else {
  main();
}

function parseEnvelope(text) {
  let t = String(text || "").trim();
  if (!t) return null;
  if (t.charAt(0) !== "{") {
    try {
      const dec = atob(t);
      // atob 出来是 Latin1 字节串，转回 UTF-8
      const utf8 = decodeURIComponent(escape(dec));
      if (utf8.trim().charAt(0) === "{") t = utf8.trim();
    } catch (e) {}
  }
  try { return JSON.parse(t); } catch (e) { return null; }
}

function bypassLast(p) {
  const q = p.indexOf("?");
  const path = q === -1 ? p : p.slice(0, q);
  const qs = q === -1 ? "" : p.slice(q);
  const segs = path.split("/");
  if (segs.length < 2) return p;
  const last = segs.pop();
  return segs.join("/") + "//" + last + qs;
}

async function api(ck, path, method, body) {
  const candidates = [path, bypassLast(path)];
  let lastErr = null;
  for (let i = 0; i < candidates.length; i++) {
    const req = {
      url: BASE + candidates[i],
      method: method || "GET",
      headers: {
        "access-token": ck.token,
        "tenant-id": ck.tenant || TENANT,
        "scene": ck.scene || "1256",
        "content-type": "application/json",
        "accept": "*/*",
        "user-agent": ck.ua || UA,
        "xweb_xhr": "1",
        "referer": ck.referer || ("https://servicewechat.com/" + APPID + "/928/page-frame.html"),
        "accept-language": "zh-CN,zh;q=0.9"
      }
    };
    if (body !== undefined) req.body = JSON.stringify(body);
    let resp;
    try { resp = await $task.fetch(req); } catch (e) { lastErr = { code: 0, msg: String(e && e.message || e) }; continue; }
    const status = resp.statusCode || resp.status || 0;
    const text = resp.body || "";
    if (status === 403 || /WAF拦截页面|waf\.qq\.com/.test(text)) { lastErr = { code: 403, msg: "WAF拦截" }; continue; }
    const j = parseEnvelope(text);
    if (!j) { lastErr = { code: status, msg: text.slice(0, 60) }; continue; }
    const ok = j.status === true || j.success === true;
    return { ok: ok, http: status, data: j.data, err: j.error ? { code: j.error.code, msg: j.error.msg } : null };
  }
  return { ok: false, http: lastErr ? lastErr.code : 0, data: null, err: lastErr };
}

async function main() {
  let ck = null;
  try { ck = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (e) {}
  if (!ck || !ck.token) { notify("还没抓到登录态", "微信打开活力伊利小程序逛一下"); return done(); }

  const st0 = await api(ck, "/member/sign/status", "GET");
  if (!st0.ok) {
    const code = st0.err && st0.err.code;
    if (code === 401 || st0.http === 401) notify("登录态过期", "微信打开活力伊利小程序刷新一下");
    else notify("签到失败", (st0.err ? code + " " + st0.err.msg : "状态读取失败"));
    return done();
  }

  let reward = "";
  if (!(st0.data && st0.data.signed === true)) {
    const sg = await api(ck, "/member/daily/sign?isUseNewLogic=1", "POST", {});
    if (!sg.ok) {
      notify("签到失败", sg.err ? sg.err.code + " " + sg.err.msg : "未知错误");
      return done();
    }
    const d = sg.data || {};
    const daily = d.dailySign || {}, cont = d.continuationSign || {};
    if (daily.bonusPoint) reward += "+" + daily.bonusPoint + "积分";
    if (cont.bonusPoint) reward += " 连签+" + cont.bonusPoint + "积分";
  }

  // 复查：状态 + 积分，只认复查
  const st1 = await api(ck, "/member/sign/status", "GET");
  const pt = await api(ck, "/member/point/info", "GET");
  const point = pt.ok && pt.data && pt.data.totalPoint !== undefined ? pt.data.totalPoint : null;
  const signed = st1.ok && st1.data && st1.data.signed === true;
  const days = st1.ok && st1.data ? (st1.data.signedDays || 0) : 0;
  if (signed) {
    notify("今日已签到 👌", ["连续" + days + "天", reward, point !== null ? "积分 " + point : ""].filter(Boolean).join(" "));
  } else if (reward) {
    notify("已提交待落库", reward + (point !== null ? " 积分 " + point : ""));
  } else {
    notify("签到未确认", "打开小程序看一下签到状态");
  }
  done();
}
