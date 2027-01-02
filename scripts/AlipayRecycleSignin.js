// v54: 去掉猿回收（微信+支付宝），只留绿蜜蜂双端。任务名改「绿蜜蜂签到」，图标换绿蜜蜂单图 icons/lmf.png。绿蜜蜂逻辑与 v53 一致（打开小程序抓配对 token 即签，08:35 定时只用当天配对 token，今日已签定时跳过）。链接 ?v=54。
const KEY_LMF = "lmf_signin_headers";
const KEY_LMF_BASE = "lmf_signin_base";
const KEY_LMF_URL = "lmf_signin_url";
const KEY_LMF_NOTIFIED = "lmf_signin_notified_date";
const KEY_LMF_AT = "lmf_signin_at";
const KEY_LMF_REQ = "lmf_signin_req";
const VER = "v54";
function diag(url, r, j) {
  const mm = String(url).match(/^https?:\/\/([^/]+)([^?]*)/) || [];
  const host = mm[1] || "", path = mm[2] || String(url).split("?")[0];
  const msg = j && (j.msg || j.message || j.error || j.errmsg);
  const code = j && (j.code !== undefined ? j.code : (j.errno !== undefined ? j.errno : ""));
  const raw = r && r.body ? " body=" + String(r.body).replace(/\s+/g, " ").slice(0, 120) : "";
  return host + path + " HTTP" + (r ? r.statusCode : "?") + (code !== "" ? " code=" + code : "") + (msg ? " msg=" + String(msg).slice(0, 100) : "") + raw;
}
function notify(t, s, b) { $notify(t, s, b); }
function cleanH(h){const o={};for(const k in (h||{})){if(/^(:|host$|content-length$|accept-encoding$|connection$|proxy-connection$)/i.test(k))continue;o[k]=h[k];}return o;}
function withPair(base, access, user){const o={};for(const k in (base||{})){if(/^(access-token|user-token)$/i.test(k))continue;o[k]=base[k];}if(access)o["access-token"]=access;if(user)o["user-token"]=user;return o;}
function refreshAt(u, b, access){if(access&&u&&/[?&]at=[^&]*/.test(u))u=u.replace(/([?&]at=)[^&]*/,"$1"+encodeURIComponent(access));if(access&&b){if(/([?&]|^)at=[^&]*/.test(b))b=b.replace(/((?:[?&]|^)at=)[^&]*/,"$1"+encodeURIComponent(access));if(/"at"\s*:\s*"[^"]*"/.test(b))b=b.replace(/("at"\s*:\s*")[^"]*(")/,"$1"+access+"$2");}return [u,b];}
function errStr(e){try{return typeof e==="string"?e:JSON.stringify(e);}catch(_){return String(e);}}
function lmfExtra(info, user) {
  const u = (user && user.data) || {};
  const parts = [];
  if (u.amount !== undefined && u.amount !== null && u.amount !== "") parts.push("余额 " + u.amount + "元");
  if (u.integral !== undefined && u.integral !== null && u.integral !== "") parts.push("积分 " + u.integral);
  return parts.length ? " " + parts.join(" ") : "";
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
  }
  // 打开绿蜜蜂小程序即签：任意 scl 接口请求抓到配对 token 就当场签，不等手动 task、不等签到页请求
  const capAccess=$prefs.valueForKey("lmf_access_token"+S), capUser=$prefs.valueForKey("lmf_user_token"+S);
  const lastTry=Number($prefs.valueForKey("lmf_capture_try"+S)||0);
  const tokMark=(capAccess&&capUser)?String(capAccess).slice(-12)+"|"+String(capUser).slice(-12):"";
  const isAuthEp2=/\/api\/(5e05692405c63|5a60c77b79875)/.test(url);
  const badPair=$prefs.valueForKey("lmf_bad_pair"+S)===tokMark&&tokMark!=="";
  const failOnce=(code,msg)=>{if(code==="-14"||code==="-996"){$prefs.setValueForKey(tokMark,"lmf_bad_pair"+S);return;}const fk=today+"|"+tokMark+"|"+code;if($prefs.valueForKey("lmf_fail_notified"+S)===fk)return;$prefs.setValueForKey(fk,"lmf_fail_notified"+S);notify("绿蜜蜂签到",lmfLabel+"签到失败 ❌","code="+code+" "+msg);};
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
    const finishWith=(title,info)=>{$prefs.setValueForKey(openClaim,"lmf_open_notified"+S);const settle=ex=>{$prefs.setValueForKey(today,"lmf_signed_date"+S);$prefs.setValueForKey(ex,"lmf_extra"+S);$prefs.setValueForKey("","lmf_need_confirm_date"+S);$prefs.setValueForKey(VER,"lmf_open_ver"+S);const go=()=>{if(claimMine())notify("绿蜜蜂签到",title,ex.trim());$done({});};if(typeof setTimeout==="function")setTimeout(go,300+Math.random()*900);else go();};fetchM("getUserInfo").then(ru=>{let ju={};try{ju=JSON.parse(ru.body);}catch(e){}settle(lmfExtra(info,ju));},()=>settle(lmfExtra(info,null)));};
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
            else {if(iAmLast())notify("绿蜜蜂签到",lmfLabel+" ⚠️","接口回成功但回查未见今日签到，请手动确认");$done({});}
            },()=>{if(iAmLast())notify("绿蜜蜂签到",lmfLabel+" ⚠️","已发签到请求但回查失败，请手动确认");$done({});});
        }else{if(iAmLast())failOnce(String(j2.code!==undefined?j2.code:"?"),j2.msg||j2.message||"");$done({});}
      },e=>{if(iAmLast())notify("绿蜜蜂签到",lmfLabel+"请求失败 ❌",errStr(e));$done({});});
    },e=>{if(iAmLast())notify("绿蜜蜂签到",lmfLabel+"请求失败 ❌",errStr(e));$done({});});
  } else if(/hshou\.net|lvmifo\.com/.test(url)&&/\/api\//.test(url)&&!isAuthEp2&&signedToday&&(!openDone||needConfirm)){
    // 今日已签绝不 fetch：token 可能已过期，查了只会误报 -996。用存量余额积分确认一次；
    // 定时提醒过（need_confirm）或版本更新后首次打开，即使今天通知过也再确认一次，之后静默。
    $prefs.setValueForKey(openClaim,"lmf_open_notified"+S);
    $prefs.setValueForKey("","lmf_need_confirm_date"+S);
    $prefs.setValueForKey(VER,"lmf_open_ver"+S);
    console.log("绿蜜蜂签到 "+VER+" 打开触发: "+lmfLabel+"今日已签，通知一次");
    const storedExtra=$prefs.valueForKey("lmf_extra"+S)||"";
    const go=()=>{if(claimMine())notify("绿蜜蜂签到",lmfLabel+"今日已签到 👌",storedExtra.trim());$done({});};
    if(typeof setTimeout==="function")setTimeout(go,300+Math.random()*900);else go();
  } else $done({});
} else {
  console.log("绿蜜蜂签到 " + VER + " 运行中");
  const results = [];
  let pending = 2;
  function finish() {
    if (--pending > 0) return;
    const byLabel = {}; results.forEach(x => { const m = x.match(/^(绿蜜蜂\([^)]+\)|绿蜜蜂)/); const k = m ? m[1] : x; const bad = /失败|失效|⚠️/.test(x); if (!byLabel[k] || (byLabel[k].bad && !bad)) byLabel[k] = { x, bad }; });
    const order = ["绿蜜蜂(微信)","绿蜜蜂(支付宝)"]; const deduped = Object.keys(byLabel).sort((a,b)=>{const ia=order.indexOf(a),ib=order.indexOf(b);return (ia<0?99:ia)-(ib<0?99:ib);}).map(k => byLabel[k].x);
    console.log(deduped.join("；")); if (deduped.length) notify("绿蜜蜂签到", deduped.some(x => /失败|失效|⚠️/.test(x)) ? "有失败，看正文 ❌" : "完成 ✅", deduped.join("\n"));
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
}
