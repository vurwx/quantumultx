// v53: 猿回收账号重置为新号（加入0天/余额0/新username），旧槽位动作重放回 code=100 请求失败。改：同平台只认 capturedAt 最新槽位，旧 username 动作不再重放；code=100 明说服务端拒绝/账号已重置、打开小程序手动签一次抓新动作。链接 ?v=53。
// v52: 修凌晨打开已签、08:35 定时又拿过期 token 查出 code=-996 报错、再打开没反应。根因：定时 startLmf 只在没抓到登录态时认今日已签标记，有登录态就无条件 fetch，token 寿命约2小时必然 -996 并报有失败；打开路径当天已通知过就静默，用户看不到确认。改：①定时先认 lmf_signed_date，今日已签直接跳过该端，不 fetch、不进汇总（已签当天不再报）；②定时未签但 token 已过期/坏对/回 -996/-14/登录页，只留一句中性「打开小程序即签」不带 code、不触发有失败标题，并记 need_confirm，之后打开确认已签/签成功时通知一次；③打开路径今日已签绝不 fetch（补余额积分也不查，防过期 token 误报），未通知过或 need_confirm/版本更新后首次打开，通知一次已签带存量余额积分；④打开路径 -14/-996 静默标记坏对等登录刷出新配对再签，不先报错再成功刷屏。链接 ?v=52。
// v51: 修绿蜜蜂 code=-14 user-token不匹配+失败刷屏3次。根因三处：①login(code换token)请求本身触发打开即签，用的是登录前的旧/半套token；②access/user分开逐请求覆盖存，一边新一边旧就配错对；③模板/合并头里大小写不同的旧Access-Token/User-Token与新头并存发出，服务端可能读旧的，且打开即签没刷新URL/body里的at。改：login/token接口不触发签到、不存其token；access+user必须同请求成对出现才整对保存（单边不覆盖）；发请求前大小写不敏感删掉所有旧token头只留当前配对，at同步刷新为access-token；同一配对失败只通知一次且标记坏对不再重试，等新配对；login抓取不再每次通知刷屏。链接 ?v=51，仓库名改 quantumultx。
// v50: 修打开时已签通知重复4次。根因：已签分支写标记后异步 fetch getUserInfo 才通知/$done，打开小程序并发多条 /api/ 请求（conf 还有 header+body 双触发）都在标记生效前通过检查，各自通知。改：标记值带唯一 claim（today|随机），已签且存有余额积分时同步通知立即 $done（同永璞 v20 只发一次的模式，不再 fetch）；签成功/已签走 finishWith 时先 claim 再 fetch，通知前随机延迟后重读标记，只有 claim 仍是自己的实例才通知（并发实例互相覆盖，最后写入/最先落盘者胜，其余静默）；失败通知同样按 open_lock 归属去重；当天已通知过（旧格式 today 或 today|claim）不再通知。链接 ?v=50。
// v49: 四项不要连续天数。猿只显示余额（center data.award_balance 实测微信1.06/支付宝3.93，getsigninfo 支付宝端无 balance 字段）；绿显示余额+积分（getUserInfo data.amount=3.24 与截图账户余额一致 + data.integral=396）。打开时今日已签也通知一次（每天每端一次，带余额积分），不再静默像没自动签。脚本链接加 ?v=49 破 QX 脚本缓存。
// v48: 四项统一连续天数+积分/余额（实测字段：绿 data.sign_in_day + getUserInfo data.integral；猿 data.thisturn + data.balance元，旧通用提取漏 thisturn 且 balance<50 被过滤、sign_data 奖励表干扰天数）。已签也查状态+用户信息刷新，不再短路用空存值。绿打开小程序任意 scl 接口抓到配对 token 即签（不限 getSignInEveryDayInfo 请求），新 token 重置防抖。v47: 通知格式统一四项（猿微信/猿支付宝/绿微信/绿支付宝）：成功/已签都带能拿到的连续天数+积分，拿不到不带；已签短路复用上次存的天数积分。v46: 修微信端未抓到：分槽存取括号 bug（KEY_LMF)+S 写进无后缀键，微信槽永远空）；签到接口实际是 /api/5dca57afa379e?m=getSignInEveryDayInfo，URL 无 SignInEveryDay 字样，打开即签/模板保存触发条件改为认 m=getSignInEveryDayInfo。v45: 通知顺序 猿回收(微信)→猿回收(支付宝)→绿蜜蜂(微信)→绿蜜蜂(支付宝)。v44: 绿蜜蜂双端（支付宝/微信分开账号，按 appType/UA 分槽，打开任一端即签该端）。v43: access/user token 配对寿命2小时，只换 access 必 code=-14。去掉重放现签；打开小程序抓到配对 token 当场签到，08:35 只用当天配对 token。
// v42: 原样重放抓包请求拿新 token，不自签。v41: 签名不含 version 试一轮。v40: 抓包存请求头，version 从头里取；现签带抓包头。v39: version 依次试 2.0.0/1.0/2.0/3.0.0/1，哪个过用哪个并记住。v38: version 同时放 URL query 和请求头。v37: version 抓包没有就补 1.0.0 进签名和 body。v36: 现签失败日志带抓包键名诊断 version 在哪。v35: version 参数从抓包 URL query 也取（body 没有时），现签不再缺 version。v34: 现签 access-token 后同步 at 参数（抓包时 at 与 access-token 相同才同步，lmf_at_eq_access 标记此前存了没用）；JSON body 里的 at 也刷新；现签 token 签到回 -996 时自动用抓包 token 重试一次（抓包 token 先备份不被现签覆盖丢失）。未实测前不算修好，以明细入账为准。
// 猿回收（回收猿）+ 绿蜜蜂回收 自动签到 v29（v28 实测绿蜜蜂缺 access-token 头、猿回收授权失败：conf 只有 script-request-body 抓不到请求头，v29 conf 加 script-request-header 且 at 同步写 access-token 头。绿蜜蜂签到 m=toSign：公开脚本 lcmovie/YYB-GO-Script-i wx-script/lmf.py 实证，v27 用 m=signInEveryDay 是错的动作名；已签看 data.is_sign=="yes"；失败通知带 msg 原文+body 摘要且结果放正文不截断）
// v8 抓取已通（猿回收登录态+动作均保存），但 Gist 上是按逻辑重构的版本、与本地 v8 有实质差异导致重放全失败：
// ①猿回收 signHsy 被改成 参数串+"&key="+密钥 后 MD5 大写（本地原版：参数串+密钥直接拼、MD5 小写），且重放不刷新 timestamp 用旧值 →「授权失败」；
// ②绿蜜蜂先直签再用不存在的 m=signInEveryDayQuery 回查（本地原版先 m=getSignInEveryDayInfo 查、签后同接口回查），
//   抓取存的请求头未清 HTTP/2 伪头（:authority 等）重放时 $task.fetch 直接抛对象，catch 里 "异常 "+err →「请求异常 [object Object]」。
// v9：签名恢复本地原版；重放刷新已有 time/timestamp/ts/t 参数（保秒/毫秒位数，不新增参数）；cleanH 抓取+重放都清伪头（已存的旧头也能救）；
// 绿蜜蜂存完整 SignInEveryDay URL 作模板、只替换 m 值（保住 URL 里的 token 等参数，兼容旧版只存 origin / 存 &m= 前缀两种 KEY_LMF_BASE）；
// 猿回收动作连 method 一起存、按原 method 重放；所有错误 JSON.stringify 展开。未实测前不算修好，明早对明细验收。
const KEY_LMF = "lmf_signin_headers";
const KEY_HSY = "hsy_signin_headers";
const KEY_HSY_URL = "hsy_signin_url";
const KEY_HSY_NOTIFIED = "hsy_signin_notified_date";
const KEY_HSY_QRY = "hsy_query_url";
const KEY_LMF_BASE = "lmf_signin_base";
const KEY_LMF_URL = "lmf_signin_url";
const KEY_HSY_REQ = "hsy_signin_req";
const KEY_LMF_NOTIFIED = "lmf_signin_notified_date";
const KEY_HSY_USER = "hsy_signin_username";
const KEY_HSY_PARAMS = "hsy_signin_params";
const KEY_HSY_BODY = "hsy_signin_body";
const KEY_LMF_AT = "lmf_signin_at";
const KEY_LMF_REQ = "lmf_signin_req";
const VER = "v53";
const LMF_APP_ID="75762944";
const LMF_APP_SECRET="ZNsLuCwAnnrDuQuyvTQcGpthsmASHSeG";
const LMF_RAND="lv_mi_feng_uni_app";
function diag(url, r, j) {
  const mm = String(url).match(/^https?:\/\/([^/]+)([^?]*)/) || [];
  const host = mm[1] || "", path = mm[2] || String(url).split("?")[0];
  const msg = j && (j.msg || j.message || j.error || j.errmsg);
  const code = j && (j.code !== undefined ? j.code : (j.errno !== undefined ? j.errno : ""));
  const raw = r && r.body ? " body=" + String(r.body).replace(/\s+/g, " ").slice(0, 120) : "";
  return host + path + " HTTP" + (r ? r.statusCode : "?") + (code !== "" ? " code=" + code : "") + (msg ? " msg=" + String(msg).slice(0, 100) : "") + raw;
}
const HSY_SECRET = "eWmQ2b9R0KX5JvF3aLc";
const HSY_WX_APPKEY = "1079fb245839e765";
const HSY_WX_SECRET = "UppwYkfBlk";
function notify(t, s, b) { $notify(t, s, b); }
function cleanH(h){const o={};for(const k in (h||{})){if(/^(:|host$|content-length$|accept-encoding$|connection$|proxy-connection$)/i.test(k))continue;o[k]=h[k];}return o;}
function withPair(base, access, user){const o={};for(const k in (base||{})){if(/^(access-token|user-token)$/i.test(k))continue;o[k]=base[k];}if(access)o["access-token"]=access;if(user)o["user-token"]=user;return o;}
function refreshAt(u, b, access){if(access&&u&&/[?&]at=[^&]*/.test(u))u=u.replace(/([?&]at=)[^&]*/,"$1"+encodeURIComponent(access));if(access&&b){if(/([?&]|^)at=[^&]*/.test(b))b=b.replace(/((?:[?&]|^)at=)[^&]*/,"$1"+encodeURIComponent(access));if(/"at"\s*:\s*"[^"]*"/.test(b))b=b.replace(/("at"\s*:\s*")[^"]*(")/,"$1"+access+"$2");}return [u,b];}
function errStr(e){try{return typeof e==="string"?e:JSON.stringify(e);}catch(_){return String(e);}}
function pickBalance(obj) {
  const hits = [];
  (function walk(o, d) {
    if (!o || typeof o !== "object" || d > 4) return;
    for (const k in o) {
      const v = o[k];
      if (/point|integral|score|balance|coin|credit|amount|money|hongbao|redpacket|cash|wallet|remain|reward|jifen|fen/i.test(k) && (typeof v === "number" || /^\d+(\.\d+)?$/.test(String(v)))) {
        hits.push({k:k,v:Number(v)});
      } else if (v && typeof v === "object") walk(v, d + 1);
    }
  })(obj, 0);
  const tot=hits.filter(h=>/total|balance|available|remain/i.test(h.k)&&!/get_/i.test(h.k)); const pool=tot.length?tot:hits.filter(h=>h.v>=50&&!/get_/i.test(h.k)); if(!pool.length)return ""; pool.sort((a,b)=>b.v-a.v); return "积分 "+pool[0].v;
}

function pickDays(obj) {
  const hits = [];
  (function walk(o, d) {
    if (!o || typeof o !== "object" || d > 4) return;
    for (const k in o) {
      const v = o[k];
      if (/sign_in_day|signinday|continuous|streak|lianxu|sign.*days?|days?.*sign/i.test(k) && (typeof v === "number" || /^\d+$/.test(String(v)))) hits.push({k:k,v:Number(v)});
      else if (v && typeof v === "object") walk(v, d + 1);
    }
  })(obj, 0);
  const pool = hits.filter(h => h.v > 0 && h.v < 10000);
  if (!pool.length) return "";
  pool.sort((a,b) => (/sign_in_day/i.test(b.k)-/sign_in_day/i.test(a.k)) || (b.v-a.v));
  return "连续" + pool[0].v + "天";
}
function extraInfo() {
  let days = "", bal = "";
  for (const o of arguments) { if (!days) days = pickDays(o); if (!bal) bal = pickBalance(o); }
  const parts = [days, bal].filter(Boolean);
  return parts.length ? " " + parts.join(" ") : "";
}
function lmfExtra(info, user) {
  const u = (user && user.data) || {};
  const parts = [];
  if (u.amount !== undefined && u.amount !== null && u.amount !== "") parts.push("余额 " + u.amount + "元");
  if (u.integral !== undefined && u.integral !== null && u.integral !== "") parts.push("积分 " + u.integral);
  return parts.length ? " " + parts.join(" ") : "";
}
function hsyExtra(j, center) {
  const d = (j && j.data) || {}, c = (center && center.data) || {};
  const bal = c.award_balance !== undefined ? c.award_balance : d.balance;
  return (bal !== undefined && bal !== null && bal !== "") ? " 余额 " + bal + "元" : "";
}
function md5cycle(x, k) {
  let a = x[0], b = x[1], c = x[2], d = x[3];
  a = ff(a, b, c, d, k[0], 7, -680876936); d = ff(d, a, b, c, k[1], 12, -389564586); c = ff(c, d, a, b, k[2], 17, 606105819); b = ff(b, c, d, a, k[3], 22, -1044525330);
  a = ff(a, b, c, d, k[4], 7, -176418897); d = ff(d, a, b, c, k[5], 12, 1200080426); c = ff(c, d, a, b, k[6], 17, -1473231341); b = ff(b, c, d, a, k[7], 22, -45705983);
  a = ff(a, b, c, d, k[8], 7, 1770035416); d = ff(d, a, b, c, k[9], 12, -1958414417); c = ff(c, d, a, b, k[10], 17, -42063); b = ff(b, c, d, a, k[11], 22, -1990404162);
  a = ff(a, b, c, d, k[12], 7, 1804603682); d = ff(d, a, b, c, k[13], 12, -40341101); c = ff(c, d, a, b, k[14], 17, -1502002290); b = ff(b, c, d, a, k[15], 22, 1236535329);
  a = gg(a, b, c, d, k[1], 5, -165796510); d = gg(d, a, b, c, k[6], 9, -1069501632); c = gg(c, d, a, b, k[11], 14, 643717713); b = gg(b, c, d, a, k[0], 20, -373897302);
  a = gg(a, b, c, d, k[5], 5, -701558691); d = gg(d, a, b, c, k[10], 9, 38016083); c = gg(c, d, a, b, k[15], 14, -660478335); b = gg(b, c, d, a, k[4], 20, -405537848);
  a = gg(a, b, c, d, k[9], 5, 568446438); d = gg(d, a, b, c, k[14], 9, -1019803690); c = gg(c, d, a, b, k[3], 14, -187363961); b = gg(b, c, d, a, k[8], 20, 1163531501);
  a = gg(a, b, c, d, k[13], 5, -1444681467); d = gg(d, a, b, c, k[2], 9, -51403784); c = gg(c, d, a, b, k[7], 14, 1735328473); b = gg(b, c, d, a, k[12], 20, -1926607734);
  a = hh(a, b, c, d, k[5], 4, -378558); d = hh(d, a, b, c, k[8], 11, -2022574463); c = hh(c, d, a, b, k[11], 16, 1839030562); b = hh(b, c, d, a, k[14], 23, -35309556);
  a = hh(a, b, c, d, k[1], 4, -1530992060); d = hh(d, a, b, c, k[4], 11, 1272893353); c = hh(c, d, a, b, k[7], 16, -155497632); b = hh(b, c, d, a, k[10], 23, -1094730640);
  a = hh(a, b, c, d, k[13], 4, 681279174); d = hh(d, a, b, c, k[0], 11, -358537222); c = hh(c, d, a, b, k[3], 16, -722521979); b = hh(b, c, d, a, k[6], 23, 76029189);
  a = hh(a, b, c, d, k[9], 4, -640364487); d = hh(d, a, b, c, k[12], 11, -421815835); c = hh(c, d, a, b, k[15], 16, 530742520); b = hh(b, c, d, a, k[2], 23, -995338651);
  a = ii(a, b, c, d, k[0], 6, -198630844); d = ii(d, a, b, c, k[7], 10, 1126891415); c = ii(c, d, a, b, k[14], 15, -1416354905); b = ii(b, c, d, a, k[5], 21, -57434055);
  a = ii(a, b, c, d, k[12], 6, 1700485571); d = ii(d, a, b, c, k[3], 10, -1894986606); c = ii(c, d, a, b, k[10], 15, -1051523); b = ii(b, c, d, a, k[1], 21, -2054922799);
  a = ii(a, b, c, d, k[8], 6, 1873313359); d = ii(d, a, b, c, k[15], 10, -30611744); c = ii(c, d, a, b, k[6], 15, -1560198380); b = ii(b, c, d, a, k[13], 21, 1309151649);
  a = ii(a, b, c, d, k[4], 6, -145523070); d = ii(d, a, b, c, k[11], 10, -1120210379); c = ii(c, d, a, b, k[2], 15, 718787259); b = ii(b, c, d, a, k[9], 21, -343485551);
  x[0] = add32(a, x[0]); x[1] = add32(b, x[1]); x[2] = add32(c, x[2]); x[3] = add32(d, x[3]);
}
function cmn(q, a, b, x, s, t) { a = add32(add32(a, q), add32(x, t)); return add32((a << s) | (a >>> (32 - s)), b); }
function ff(a, b, c, d, x, s, t) { return cmn((b & c) | (~b & d), a, b, x, s, t); }
function gg(a, b, c, d, x, s, t) { return cmn((b & d) | (c & ~d), a, b, x, s, t); }
function hh(a, b, c, d, x, s, t) { return cmn(b ^ c ^ d, a, b, x, s, t); }
function ii(a, b, c, d, x, s, t) { return cmn(c ^ (b | ~d), a, b, x, s, t); }
function md51(s) {
  const txt = "";
  const n = s.length, state = [1732584193, -271733879, -1732584194, 271733878];
  let i;
  for (i = 64; i <= s.length; i += 64) md5cycle(state, md5blk(s.substring(i - 64, i)));
  s = s.substring(i - 64);
  const tail = new Array(16).fill(0);
  for (i = 0; i < s.length; i++) tail[i >> 2] |= s.charCodeAt(i) << ((i % 4) << 3);
  tail[i >> 2] |= 0x80 << ((i % 4) << 3);
  if (i > 55) { md5cycle(state, tail); tail.fill(0); }
  tail[14] = n * 8;
  md5cycle(state, tail);
  return state;
}
function md5blk(s) {
  const md5blks = [];
  for (let i = 0; i < 64; i += 4) md5blks[i >> 2] = s.charCodeAt(i) + (s.charCodeAt(i + 1) << 8) + (s.charCodeAt(i + 2) << 16) + (s.charCodeAt(i + 3) << 24);
  return md5blks;
}
function rhex(n) { const s = "0123456789abcdef"; let r = ""; for (let j = 0; j < 4; j++) r += s.charAt((n >> (j * 8 + 4)) & 0x0F) + s.charAt((n >> (j * 8)) & 0x0F); return r; }
function hex(x) { return x.map(rhex).join(""); }
function md5(s) { return hex(md51(unescape(encodeURIComponent(s)))); }
function add32(a, b) { return (a + b) & 0xFFFFFFFF; }
function signHsy(params, secret) {
  const keys = Object.keys(params).sort();
  let str = "";
  keys.forEach(k => { str += k + "=" + params[k] + "&"; });
  str = str.slice(0, -1) + (secret || HSY_SECRET);
  return md5(str);
}
function parseQuery(url) {
  const q = {};
  const s = (url.split("?")[1] || "").split("&");
  s.forEach(p => { const i = p.indexOf("="); if (i > 0) q[decodeURIComponent(p.slice(0, i))] = decodeURIComponent(p.slice(i + 1)); });
  return q;
}
function buildQuery(params) {
  return Object.keys(params).map(k => encodeURIComponent(k) + "=" + encodeURIComponent(params[k])).join("&");
}
function todayStr() {
  const t = new Date();
  return t.getFullYear() + "-" + String(t.getMonth() + 1).padStart(2, "0") + "-" + String(t.getDate()).padStart(2, "0");
}
function hasAuth(h) {
  return Object.keys(h || {}).some(k => /cookie|token|authorization/i.test(k) && String(h[k]).length > 8);
}
function mergeHeaders(oldRaw, headers) {
  let merged = {};
  try { merged = JSON.parse(oldRaw || "{}"); } catch (e) {}
  for (const k in headers) { for (const ok in merged) if (ok.toLowerCase() === k.toLowerCase() && ok !== k) delete merged[ok]; merged[k] = headers[k]; }
  return JSON.stringify(merged);
}
if (typeof $request !== "undefined" && $request && $request.url) {
  const url = $request.url;
  const headers = cleanH($request.headers || {});
  const today = todayStr();
  const lmfRef=String(headers.Referer||headers.referer||headers["User-Agent"]||headers["user-agent"]||"");
  const lmfAppType=decodeURIComponent((url.match(/[?&]appType=([^&]+)/)||[])[1]||"");
  const lmfPlat=/WX/i.test(lmfAppType)||/servicewechat|micromessenger/i.test(lmfRef)?"wx":/ALI/i.test(lmfAppType)||/alipay/i.test(lmfRef)?"ali":($prefs.valueForKey("lmf_last_plat")||"ali");
  if(lmfAppType||/servicewechat|micromessenger|alipay/i.test(lmfRef))$prefs.setValueForKey(lmfPlat,"lmf_last_plat");
  const S="_"+lmfPlat, lmfLabel=lmfPlat==="wx"?"绿蜜蜂(微信)":"绿蜜蜂(支付宝)";
  if (/hshou\.net|lvmifo\.com/.test(url)) {
    // 绿蜜蜂：打开签到页的任意请求（查询/已签状态都行）就抓登录态，不等签到动作
    const val = mergeHeaders($prefs.valueForKey(KEY_LMF+S) || "", headers);
    $prefs.setValueForKey(val, KEY_LMF+S);
    const origin = (url.match(/^https?:\/\/[^/]+/) || [])[0];
    if (origin) $prefs.setValueForKey(origin, KEY_LMF_BASE+S);
    // 存完整 SignInEveryDay URL 作模板（URL 里可能带 token/uid，只存 origin 重放会丢）
    if (/(SignInEveryDay|m=getSignInEveryDayInfo)/i.test(url)) {
      $prefs.setValueForKey(url, KEY_LMF_URL+S);
      $prefs.setValueForKey(JSON.stringify({ url, method: ($request.method || "GET").toUpperCase(), headers, body: $request.body || "" }), KEY_LMF_REQ+S);
    }
    const atBody = $request.body || ""; const atm = (url + "&" + atBody).match(/[?&]at=([^&]+)/) || atBody.match(/^at=([^&]+)/) || atBody.match(/"at"\s*:\s*"([^"]+)"/);
    if (atm) { let atVal = atm[1]; try { atVal = decodeURIComponent(atVal); } catch (e) {} $prefs.setValueForKey(atVal, KEY_LMF_AT+S); }
    if (/\/api\/5a60c77b79875/.test(url)) { $prefs.setValueForKey(JSON.stringify({url,body:$request.body||"",headers}),"lmf_token_req"+S); }
    if (/\/api\/5e05692405c63/.test(url)) { $prefs.setValueForKey(JSON.stringify({url,method:($request.method||"POST").toUpperCase(),body:$request.body||"",headers}),"lmf_login_req"+S); }
    if (atm) { let av=atm[1]; try{av=decodeURIComponent(av);}catch(e){} $prefs.setValueForKey(av===$prefs.valueForKey("lmf_access_token"+S)?"1":"0","lmf_at_eq_access"+S); $prefs.setValueForKey(av===$prefs.valueForKey("lmf_user_token"+S)?"1":"0","lmf_at_eq_user"+S); }
    const isAuthEp=/\/api\/(5e05692405c63|5a60c77b79875)/.test(url);
    let capA="",capU=""; for (const k in headers) { if (/^access-token$/i.test(k) && String(headers[k]).length > 8) capA=headers[k]; if (/^user-token$/i.test(k) && String(headers[k]).length > 8) capU=headers[k]; }
    if (!isAuthEp && capA && capU) { // 成对才整对保存，单边出现不覆盖旧半套，避免新旧配错
      if ($prefs.valueForKey("lmf_access_token"+S)!==capA || $prefs.valueForKey("lmf_user_token"+S)!==capU) $prefs.setValueForKey(String(Date.now()),"lmf_pair_at"+S);
      $prefs.setValueForKey(capA, "lmf_access_token"+S); $prefs.setValueForKey(capU, "lmf_user_token"+S);
    }
    if ((hasAuth(headers) || /(SignInEveryDay|m=getSignInEveryDayInfo)/i.test(url)) && $prefs.valueForKey(KEY_LMF_NOTIFIED+S) !== today) {
      $prefs.setValueForKey(today, KEY_LMF_NOTIFIED+S);
      // 不单独通知抓取，打开即签的结果通知随后发，避免重复刷屏
    }
  } else if (/recycle\.alipay\.com|h5api\.m\.taobao\.com|www\.52bjy\.com/.test(url)) {
    // 猿回收：任意请求抓登录态；只有像签到动作的 URL 才存为签到动作，不被打开页面的查询请求覆盖
    const val = mergeHeaders($prefs.valueForKey(KEY_HSY) || "", headers);
    $prefs.setValueForKey(val, KEY_HSY);
    const um = url.match(/[?&]username=([^&]+)/); if (um) $prefs.setValueForKey(decodeURIComponent(um[1]), KEY_HSY_USER);
    if (um && /www\.52bjy\.com\/api\/app\/hsy\.php/.test(url)) { // 只认 hsy.php 的 username，支付宝/淘宝域名的 username 参数会造出假槽位
      const uname = decodeURIComponent(um[1]);
      const ref = String(headers.Referer || headers.referer || headers["User-Agent"] || headers["user-agent"] || "");
      const appParam = (url.match(/[?&]app=([^&]+)/) || [])[1] || "";
      const plat = /hsywx/i.test(appParam) ? "微信" : appParam ? "支付宝" : /servicewechat|wechat|micromessenger/i.test(ref) ? "微信" : /alipay/i.test(ref) ? "支付宝" : "";
      let accts = {}; try { accts = JSON.parse($prefs.valueForKey("hsy_accounts") || "{}"); } catch (e) {}
      const slot = accts[uname] || {};
      slot.headers = JSON.parse(mergeHeaders(JSON.stringify(slot.headers || {}), headers));
      if (plat) slot.platform = plat;
      if (/hsy\.php/.test(url)) { const q0 = parseQuery(url); slot.params = slot.params || {};
      for (const k in q0) if (k !== "sign") slot.params[k] = q0[k];
      if (q0.method && q0.sign) { slot.urls = slot.urls || {}; slot.urls[q0.method] = url; } }
      slot.capturedAt = Date.now();
      accts[uname] = slot;
      $prefs.setValueForKey(JSON.stringify(accts), "hsy_accounts");
    }
    if (/hsy\.php/.test(url)) {
      const q = parseQuery(url); let keep = {};
      try { keep = JSON.parse($prefs.valueForKey(KEY_HSY_PARAMS) || "{}"); } catch (e) {}
      for (const k in q) if (k !== "sign") keep[k] = q[k];
      if (Object.keys(keep).length) $prefs.setValueForKey(JSON.stringify(keep), KEY_HSY_PARAMS);
    }
    const isSignUrl = /\/(sign|checkin|qiandao)/i.test(url.split("?")[0]) || (/hsy\.php/i.test(url) && /[?&](act|action|m|method)=[^&]*(sign|checkin|qiandao)/i.test(url));
    if (isSignUrl) {
      $prefs.setValueForKey(url, KEY_HSY_URL);
      $prefs.setValueForKey(JSON.stringify({ url, method: ($request.method || "GET").toUpperCase() }), KEY_HSY_REQ); if ($request.body) $prefs.setValueForKey($request.body, KEY_HSY_BODY);
    }
    const level = today + (isSignUrl || $prefs.valueForKey(KEY_HSY_URL) ? ":full" : ":login");
    const notified = $prefs.valueForKey(KEY_HSY_NOTIFIED) || "";
    if ((hasAuth(headers) || isSignUrl) && notified !== level && !(notified === today + ":full" && level === today + ":login")) {
      $prefs.setValueForKey(level, KEY_HSY_NOTIFIED);
      if (level.endsWith(":full")) {
        notify("回收签到", "已抓到猿回收登录态 ✅", "已存动作 " + (($prefs.valueForKey(KEY_HSY_URL)||"").split("?")[0]));
      } else {
        notify("回收签到", "已抓到猿回收登录态 ✅", "但还没抓到签到动作（已签状态抓不到），明早未签时打开点一次签到即可");
      }
    }
  }
  // 打开绿蜜蜂小程序即签：任意 scl 接口请求抓到配对 token 就当场签，不等手动 task、不等签到页请求
  const capAccess=$prefs.valueForKey("lmf_access_token"+S), capUser=$prefs.valueForKey("lmf_user_token"+S);
  const lastTry=Number($prefs.valueForKey("lmf_capture_try"+S)||0);
  const tokMark=(capAccess&&capUser)?String(capAccess).slice(-12)+"|"+String(capUser).slice(-12):"";
  const isAuthEp2=/\/api\/(5e05692405c63|5a60c77b79875)/.test(url);
  const badPair=$prefs.valueForKey("lmf_bad_pair"+S)===tokMark&&tokMark!=="";
  const failOnce=(code,msg)=>{if(code==="-14"||code==="-996"){$prefs.setValueForKey(tokMark,"lmf_bad_pair"+S);return;}const fk=today+"|"+tokMark+"|"+code;if($prefs.valueForKey("lmf_fail_notified"+S)===fk)return;$prefs.setValueForKey(fk,"lmf_fail_notified"+S);notify("回收签到",lmfLabel+"签到失败 ❌","code="+code+" "+msg);};
  const tokChanged=tokMark&&$prefs.valueForKey("lmf_capture_tok"+S)!==tokMark;
  const signedToday=$prefs.valueForKey("lmf_signed_date"+S)===today;
  const needSign=!signedToday;
  const needConfirm=$prefs.valueForKey("lmf_need_confirm_date"+S)===today||$prefs.valueForKey("lmf_open_ver"+S)!==VER;
  const claimId=Date.now().toString(36)+Math.random().toString(36).slice(2,8);
  const openClaim=today+"|"+claimId;
  const openPrev=String($prefs.valueForKey("lmf_open_notified"+S)||"");
  const openDone=openPrev===today||openPrev.indexOf(today+"|")===0;
  const iAmLast=()=>$prefs.valueForKey("lmf_open_lock"+S)===claimId;
  const claimMine=()=>$prefs.valueForKey("lmf_open_notified"+S)===openClaim;
  if(/hshou\.net|lvmifo\.com/.test(url)&&/\/api\//.test(url)&&!isAuthEp2&&!badPair&&capAccess&&capUser&&needSign&&(tokChanged||Date.now()-lastTry>600000)){
    $prefs.setValueForKey(claimId,"lmf_open_lock"+S);
    $prefs.setValueForKey(String(Date.now()),"lmf_capture_try"+S);
    $prefs.setValueForKey(tokMark,"lmf_capture_tok"+S);
    let hdrs={}; try{hdrs=cleanH(JSON.parse($prefs.valueForKey(KEY_LMF+S)||"{}"));}catch(e){}
    hdrs=withPair(hdrs,capAccess,capUser);
    let tpl=null; try{tpl=JSON.parse($prefs.valueForKey(KEY_LMF_REQ+S)||"null");}catch(e){}
    const baseUrl=(tpl&&tpl.url)?tpl.url:url;
    const mkUrl=m=>/[?&]m=[^&]*/.test(baseUrl)?baseUrl.replace(/([?&]m=)[^&]*/,"$1"+m):baseUrl+(baseUrl.indexOf("?")>=0?"&":"?")+"m="+m;
    const method=((tpl&&tpl.method)||"GET").toUpperCase();
    const fetchM=m=>{let b=(tpl&&tpl.body)||""; if(b&&/([?&]|^)m=[^&]*/.test(b))b=b.replace(/((?:[?&]|^)m=)[^&]*/,"$1"+m); const ub=refreshAt(mkUrl(m),b,capAccess); const o={url:ub[0],method,headers:withPair(Object.assign({},(tpl&&tpl.headers)||{},hdrs),capAccess,capUser)}; if(ub[1])o.body=ub[1]; return $task.fetch(o);};
    const finishWith=(title,info)=>{$prefs.setValueForKey(openClaim,"lmf_open_notified"+S);const settle=ex=>{$prefs.setValueForKey(today,"lmf_signed_date"+S);$prefs.setValueForKey(ex,"lmf_extra"+S);$prefs.setValueForKey("","lmf_need_confirm_date"+S);$prefs.setValueForKey(VER,"lmf_open_ver"+S);const go=()=>{if(claimMine())notify("回收签到",title,ex.trim());$done({});};if(typeof setTimeout==="function")setTimeout(go,300+Math.random()*900);else go();};fetchM("getUserInfo").then(ru=>{let ju={};try{ju=JSON.parse(ru.body);}catch(e){}settle(lmfExtra(info,ju));},()=>settle(lmfExtra(info,null)));};
    fetchM("getSignInEveryDayInfo").then(r1=>{
      let j1={}; try{j1=JSON.parse(r1.body);}catch(e){}
      const st=j1.data||{};
      if(String(st.is_sign).toLowerCase()==="yes"||st.is_sign_in_today){finishWith(lmfLabel+"今日已签到 👌",j1);return;}
      if(String(j1.code)!=="1"&&!j1.data){if(iAmLast())failOnce(String(j1.code!==undefined?j1.code:"?"),j1.msg||j1.message||"");$done({});return;}
      fetchM("toSign").then(r2=>{
        let j2={}; try{j2=JSON.parse(r2.body);}catch(e){}
        if(String(j2.code)==="1"||/已签|重复/.test(j2.msg||j2.message||"")){
          fetchM("getSignInEveryDayInfo").then(r3=>{let j3={};try{j3=JSON.parse(r3.body);}catch(e){}const st3=j3.data||{};
            if(String(st3.is_sign).toLowerCase()==="yes"||st3.is_sign_in_today){finishWith(lmfLabel+"签到成功 🎉",j3);}
            else {if(iAmLast())notify("回收签到",lmfLabel+" ⚠️","接口回成功但回查未见今日签到，请手动确认");$done({});}
            },()=>{if(iAmLast())notify("回收签到",lmfLabel+" ⚠️","已发签到请求但回查失败，请手动确认");$done({});});
        }else{if(iAmLast())failOnce(String(j2.code!==undefined?j2.code:"?"),j2.msg||j2.message||"");$done({});}
      },e=>{if(iAmLast())notify("回收签到",lmfLabel+"请求失败 ❌",errStr(e));$done({});});
    },e=>{if(iAmLast())notify("回收签到",lmfLabel+"请求失败 ❌",errStr(e));$done({});});
  } else if(/hshou\.net|lvmifo\.com/.test(url)&&/\/api\//.test(url)&&!isAuthEp2&&signedToday&&(!openDone||needConfirm)){
    // 今日已签绝不 fetch：token 可能已过期，查了只会误报 -996。用存量余额积分确认一次；
    // 定时提醒过（need_confirm）或版本更新后首次打开，即使今天通知过也再确认一次，之后静默。
    $prefs.setValueForKey(openClaim,"lmf_open_notified"+S);
    $prefs.setValueForKey("","lmf_need_confirm_date"+S);
    $prefs.setValueForKey(VER,"lmf_open_ver"+S);
    console.log("回收签到 "+VER+" 打开触发: "+lmfLabel+"今日已签，通知一次");
    const storedExtra=$prefs.valueForKey("lmf_extra"+S)||"";
    const go=()=>{if(claimMine())notify("回收签到",lmfLabel+"今日已签到 👌",storedExtra.trim());$done({});};
    if(typeof setTimeout==="function")setTimeout(go,300+Math.random()*900);else go();
  } else $done({});
} else {
  console.log("回收签到 " + VER + " 运行中");
  const results = [];
  let pending = 3;
  function finish() {
    if (--pending > 0) return;
    const byLabel = {}; results.forEach(x => { const m = x.match(/^(猿回收\([^)]+\)|绿蜜蜂\([^)]+\)|绿蜜蜂|猿回收)/); const k = m ? m[1] : x; const bad = /失败|失效|⚠️/.test(x); if (!byLabel[k] || (byLabel[k].bad && !bad)) byLabel[k] = { x, bad }; });
    const order = ["猿回收(微信)","猿回收(支付宝)","绿蜜蜂(微信)","绿蜜蜂(支付宝)"]; const deduped = Object.keys(byLabel).sort((a,b)=>{const ia=order.indexOf(a),ib=order.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib);}).map(k => byLabel[k].x);
    console.log(deduped.join("；")); if (deduped.length) notify("回收签到", deduped.some(x => /失败|失效|⚠️/.test(x)) ? "有失败，看正文 ❌" : "完成 ✅", deduped.join("\n"));
    $done();
  }
  const startLmf = (plat) => {
  const lmfRaw = $prefs.valueForKey(KEY_LMF+"_"+plat) || (plat==="ali" ? $prefs.valueForKey(KEY_LMF) : "");
  let lmfFreshNote = "";
  const S = "_"+plat, lmfLabel = plat==="wx" ? "绿蜜蜂(微信)" : "绿蜜蜂(支付宝)";

  const lmfTokMark = (() => { const a = $prefs.valueForKey("lmf_access_token"+S), u = $prefs.valueForKey("lmf_user_token"+S); return (a && u) ? String(a).slice(-12) + "|" + String(u).slice(-12) : ""; })();
  const lmfWaitOpen = () => { $prefs.setValueForKey(todayStr(), "lmf_need_confirm_date"+S); results.push(lmfLabel+"打开小程序即签"); finish(); };
  // 今日已签（凌晨打开签的）定时直接跳过：不拿过期 token 查、不进汇总、不报错
  if ($prefs.valueForKey("lmf_signed_date"+S) === todayStr()) { $prefs.setValueForKey("", "lmf_need_confirm_date"+S); finish(); }
  else if (!lmfRaw) { lmfWaitOpen(); }
  else if (lmfTokMark && $prefs.valueForKey("lmf_bad_pair"+S) === lmfTokMark) { lmfWaitOpen(); }
  else if (Number($prefs.valueForKey("lmf_pair_at"+S)||0) && Date.now()-Number($prefs.valueForKey("lmf_pair_at"+S))>7200000) { lmfWaitOpen(); }
  else {
    let headers = {};
    try { headers = cleanH(JSON.parse(lmfRaw)); } catch (e) {}
    // 拼 m 接口：优先完整模板 URL 只换 m 值；兼容旧 KEY_LMF_BASE（origin 或 &m= 前缀两种存法）
    const lmfUrl = m => {
      const tpl = $prefs.valueForKey(KEY_LMF_URL+S) || "";
      if (/(SignInEveryDay|m=getSignInEveryDayInfo)/i.test(tpl)) {
        return /[?&]m=[^&]*/.test(tpl) ? tpl.replace(/([?&]m=)[^&]*/, "$1" + m)
          : tpl + (tpl.indexOf("?") >= 0 ? "&" : "?") + "m=" + m;
      }
      const saved = $prefs.valueForKey(KEY_LMF_BASE+S) || "https://api.hshou.net";
      if (/SignInEveryDay/i.test(saved)) return saved.replace(/([?&]m=)[^&]*/, "$1" + m) + (/[?&]m=/.test(saved) ? "" : "&m=" + m);
      return saved.replace(/\/$/, "") + "/?a=SignInEveryDay&m=" + m;
    };
    let lmfTpl = null; try { lmfTpl = JSON.parse($prefs.valueForKey(KEY_LMF_REQ+S) || "null"); } catch (e) {}
    const lmfFetch = (u0, ok, err) => {
      const at = $prefs.valueForKey(KEY_LMF_AT+S);
      const mVal = (u0.match(/[?&]m=([^&]+)/) || [])[1] || "";
      let u = u0, method = "GET", body = undefined, hdrs = headers;
      if (lmfTpl && lmfTpl.url) {
        method = lmfTpl.method || "GET";
        hdrs = Object.assign({}, lmfTpl.headers || {}, headers);
        u = /[?&]m=[^&]*/.test(lmfTpl.url) ? lmfTpl.url.replace(/([?&]m=)[^&]*/, "$1" + mVal) : lmfTpl.url + (lmfTpl.url.indexOf("?") >= 0 ? "&" : "?") + "m=" + mVal;
        if (lmfTpl.body) {
          body = /([?&]|^)m=[^&]*/.test(lmfTpl.body) ? lmfTpl.body.replace(/((?:[?&]|^)m=)[^&]*/, "$1" + mVal) : lmfTpl.body;
          try { const bj = JSON.parse(body); if (bj && typeof bj === "object" && "m" in bj) { bj.m = mVal; body = JSON.stringify(bj); } } catch (e) {}
        }
      }
      const accessToken = $prefs.valueForKey("lmf_access_token"+S), userToken = $prefs.valueForKey("lmf_user_token"+S);
      hdrs = withPair(hdrs, accessToken, userToken);
      const ub2 = refreshAt(u, body, accessToken || at); u = ub2[0]; body = ub2[1];
      const opts = { url: u, method, headers: hdrs };
      if (body) opts.body = body;
      $task.fetch(opts).then(ok, e => {
        const alt = u.indexOf("api.hshou.net") >= 0 ? u.replace("api.hshou.net", "lmf.lvmifo.com")
          : u.indexOf("lmf.lvmifo.com") >= 0 ? u.replace("lmf.lvmifo.com", "api.hshou.net") : "";
        if (!alt) { err(e); return; }
        const opts2 = { url: alt, method, headers: hdrs }; if (body) opts2.body = body;
        $task.fetch(opts2).then(ok, err);
      });
    };
    const finishLmf = (label, info) => { const doneLmf = ex => { $prefs.setValueForKey(todayStr(),"lmf_signed_date"+S); $prefs.setValueForKey(ex,"lmf_extra"+S); $prefs.setValueForKey("","lmf_need_confirm_date"+S); results.push(label+ex); finish(); }; lmfFetch(lmfUrl("getUserInfo"), ru => { let ju={}; try{ju=JSON.parse(ru.body);}catch(e){} doneLmf(lmfExtra(info,ju)); }, () => doneLmf(lmfExtra(info,null))); };
    lmfFetch(lmfUrl("getSignInEveryDayInfo"), r1 => {
      let j1 = {};
      try { j1 = JSON.parse(r1.body); } catch (e) {}
      if(/<html|<!DOCTYPE/i.test(r1.body||"")){if(lmfTokMark)$prefs.setValueForKey(lmfTokMark,"lmf_bad_pair"+S);lmfWaitOpen();return;}
      const st = j1.data || {};
      if (String(j1.code) !== "1" && !j1.data) { if (String(j1.code) === "-996" || String(j1.code) === "-14") { if(lmfTokMark)$prefs.setValueForKey(lmfTokMark,"lmf_bad_pair"+S); lmfWaitOpen(); } else { results.push(lmfLabel+"查询失败 ❌ " + diag(lmfUrl("getSignInEveryDayInfo"), r1, j1) + (lmfFreshNote?" "+lmfFreshNote:"") + " 打开签到页刷新一次"); finish(); } return; }
      if (String(st.is_sign).toLowerCase() === "yes" || st.is_sign_in_today) { finishLmf(lmfLabel+"今日已签到 👌", j1); return; }
      const doSign = (isRetry) => lmfFetch(lmfUrl("toSign"), r2 => {
        let j2 = {};
        try { j2 = JSON.parse(r2.body); } catch (e) {}
        if (String(j2.code) === "1") {
          const d = j2.data || {};
          lmfFetch(lmfUrl("getSignInEveryDayInfo"), r3 => {
            let j3 = {}; try { j3 = JSON.parse(r3.body); } catch (e) {}
            const st3 = j3.data || {};
            if (String(st3.is_sign).toLowerCase() === "yes" || st3.is_sign_in_today) { finishLmf(lmfLabel+"签到成功 🎉", j3); return;
            } else results.push(lmfLabel+" ⚠️ 接口回成功但回查未见今日签到，请手动确认");
            finish();
          }, () => { results.push(lmfLabel+" ⚠️ 已发签到请求但回查失败，请手动确认"); finish(); });
          return;
        } else {
          if (/已签|重复/.test(j2.msg || j2.message || "")) { finishLmf(lmfLabel+"今日已签到 👌", j1); return; }
          if (String(j2.code) === "-996" || String(j2.code) === "-14") { if(lmfTokMark)$prefs.setValueForKey(lmfTokMark,"lmf_bad_pair"+S); lmfWaitOpen(); return; }
          results.push(lmfLabel+"签到失败 ❌ code=" + (j2.code !== undefined ? j2.code : "?") + " " + (j2.msg || j2.message || "") + (lmfFreshNote?" "+lmfFreshNote:""));
        }
        finish();
      }, e => { results.push(lmfLabel+"请求失败 ❌ " + errStr(e)); finish(); });
      doSign(false);
    }, e => { results.push(lmfLabel+"请求失败 ❌ " + errStr(e)); finish(); });
  }
  };
  startLmf("ali"); startLmf("wx");
  let hsyAccts = {}; try { hsyAccts = JSON.parse($prefs.valueForKey("hsy_accounts") || "{}"); } catch (e) {}
  const hsyAll = Object.keys(hsyAccts).map(u => ({ user: u, headers: cleanH(hsyAccts[u].headers || {}), params: hsyAccts[u].params || {}, urls: hsyAccts[u].urls || {}, platform: hsyAccts[u].platform || "", capturedAt: Number(hsyAccts[u].capturedAt || 0), label: "猿回收" + (hsyAccts[u].platform ? "(" + hsyAccts[u].platform + ")" : "") }));
  const hsyByPlat = {}; hsyAll.forEach(a => { const k = a.platform || a.label; if (!hsyByPlat[k] || a.capturedAt > hsyByPlat[k].capturedAt) hsyByPlat[k] = a; });
  const hsyList = Object.keys(hsyByPlat).map(k => hsyByPlat[k]).filter(a => a.platform);
  if (!hsyList.length && $prefs.valueForKey(KEY_HSY_USER)) {
    let lh = {}; try { lh = cleanH(JSON.parse($prefs.valueForKey(KEY_HSY) || "{}")); } catch (e) {}
    let lp = {}; try { lp = JSON.parse($prefs.valueForKey(KEY_HSY_PARAMS) || "{}"); } catch (e) {}
    hsyList.push({ user: $prefs.valueForKey(KEY_HSY_USER), headers: lh, params: lp, label: "猿回收" });
  }
  if (!hsyList.length) { results.push("猿回收未抓到 username ⚠️ 打开猿回收签到页即可抓"); finish(); }
  else {
    pending += hsyList.length - 1;
    hsyList.forEach(acct => {
      const headers = acct.headers;
      const mk = method => {
        if (acct.urls && acct.urls[method]) return acct.urls[method];
        const cp = acct.params || {}; const isWx = /微信/.test(acct.label); const params = { action: "user", app: cp.app || (isWx ? "hsywx" : "hsy"), appkey: cp.appkey || (isWx ? HSY_WX_APPKEY : "20f45751ab1cc7e0"), merchant_id: cp.merchant_id || "2", method, username: acct.user, version: cp.version || "4" };
        delete params.sign; delete params.channel;
        for (const k in params) if (/^(time|timestamp|ts|t)$/i.test(k) && /^\d+$/.test(String(params[k]))) params[k] = String(params[k]).length > 10 ? String(Date.now()) : String(Math.floor(Date.now() / 1000));
        params.sign = signHsy(params, (params.app === "hsywx" || params.appkey === HSY_WX_APPKEY) ? HSY_WX_SECRET : HSY_SECRET);
        return "https://www.52bjy.com/api/app/hsy.php?" + buildQuery(params);
      };
      const hsyOk = j => j.isSucess === true || j.is_success === true || String(j.isSucess) === "true" || String(j.is_success) === "true";
      const hsyDone = (label, jSign) => { $task.fetch({ url: mk("center"), method: "GET", headers }).then(rc => { let jc = {}; try { jc = JSON.parse(rc.body); } catch (e) {} const ex = hsyExtra(jSign, jc); $prefs.setValueForKey(ex,"hsy_extra_"+acct.label); results.push(label+ex); finish(); }, () => { const ex = hsyExtra(jSign, null); $prefs.setValueForKey(ex,"hsy_extra_"+acct.label); results.push(label+ex); finish(); }); };
      const hsyVerify = (j2, r2) => { $task.fetch({ url: mk("getsigninfo"), method: "GET", headers }).then(r3 => { let j3 = {}; try { j3 = JSON.parse(r3.body); } catch (e) {} const st3 = j3.data || {}; if (String(st3.hassign) === "1") { hsyDone(acct.label + "签到成功 🎉", j3); } else if (hsyOk(j2)) { results.push(acct.label + "⚠️ 接口回成功但回查未见今日签到 " + diag(mk("qiandao"), r2, j2)); finish(); } else { results.push(acct.label + "签到失败 ❌ " + (String(j2.code)==="100" ? "服务端拒绝（账号可能已重置），打开小程序手动签一次" : (j2.message || "") + " 原样重放=" + (acct.urls && acct.urls.qiandao ? "有" : "无"))); finish(); } }, () => { results.push(hsyOk(j2) ? acct.label + "⚠️ 已发签到请求但回查失败" : acct.label + "签到失败 ❌ " + diag(mk("qiandao"), r2, j2)); finish(); }); };
      $task.fetch({ url: mk("getsigninfo"), method: "GET", headers }).then(r => {
        let j = {}; try { j = JSON.parse(r.body); } catch (e) {}
        const st = j.data || {};
        if (String(st.hassign) === "1") { hsyDone(acct.label + "今日已签到 👌", j); return; }
        $task.fetch({ url: mk("qiandao"), method: "GET", headers }).then(r2 => {
          let j2 = {}; try { j2 = JSON.parse(r2.body); } catch (e) {}
          hsyVerify(j2, r2);
        }, e => { results.push(acct.label + "请求失败 ❌ " + errStr(e)); finish(); });
      }, e => { results.push(acct.label + "请求失败 ❌ " + errStr(e)); finish(); });
    });
  }
}
