// QX shim for Reukix/ukix 懂球帝去广告 (Surge http-response script, requires-body).
// Phases: Map Local echo (4 endpoints, returns the module's original JSON) and
// response (fetches author script, cached 1 day in prefs, evals with Surge
// globals shimmed). Author $done({body/headers/status}) or
// $done({response:{status,headers,body}}) -> QX response replacement;
// $done({}) passes through. Fetch/eval failure passes through untouched.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  // Map Local phase (script-echo-response)
  const echo = (body) =>
    realDone({
      status: "HTTP/1.1 200 OK",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body,
    });
  if (/^https:\/\/go-biz\.dongdianqiu\.com(?::443)?\/custom\/appLoading(?:\?|$)/i.test(url))
    return echo('{"code":0,"message":"success","data":{"image":null}}');
  if (/^https:\/\/api\.dongdianqiu\.com(?::443)?\/wallet\/banner\/match_expert(?:\?|$)/i.test(url))
    return echo('{"code":0,"message":"success","data":{"banner":null}}');
  if (/^https:\/\/api\.dongdianqiu\.com(?::443)?\/v3\/group\/prematch\/guessList\/?(?:\?|$)/i.test(url))
    return echo('{"code":0,"message":"","data":{"list":[],"total":0,"filter_tags":[]}}');
  if (/^https:\/\/cc\.xiaohongdan\.com(?::443)?\/h5\/ec\/kline\/api\//i.test(url))
    return echo('{"code":0,"message":"","data":null}');
  // Response phase only; anything else passes through.
  if (typeof $response === "undefined") return realDone({});
  // Surge globals
  globalThis.$argument = "";
  globalThis.$persistentStore = {
    read: (k) => $prefs.valueForKey(k),
    write: (v, k) => { try { $prefs.setValueForKey(v === null || v === undefined ? "" : String(v), k); } catch (_) {} return true; },
  };
  const http = (method) => (opts, cb) => {
    if (typeof opts === "string") opts = { url: opts };
    $task.fetch({ url: opts.url, method, headers: opts.headers || {}, body: opts.body })
      .then((r) => cb(null, { status: r.statusCode, headers: r.headers }, r.body))
      .catch((e) => cb(String((e && e.error) || e), null, null));
  };
  globalThis.$httpClient = { get: http("GET"), post: http("POST") };
  globalThis.$notification = {
    post: (title, subtitle, body) => { try { $notify(title || "", subtitle || "", body || ""); } catch (_) {} },
  };
  $response.status = $response.statusCode;
  globalThis.$done = (o) => {
    o = o || {};
    const r = o.response || o;
    const out = {};
    if (r.headers) out.headers = r.headers;
    if (r.status) out.status = typeof r.status === "number" ? "HTTP/1.1 " + r.status + " OK" : r.status;
    if (r.body !== undefined) {
      if (ArrayBuffer.isView(r.body)) out.bodyBytes = r.body.buffer.slice(r.body.byteOffset, r.body.byteOffset + r.body.byteLength);
      else if (r.body instanceof ArrayBuffer) out.bodyBytes = r.body;
      else out.body = r.body;
    }
    return realDone(out);
  };
  const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/adblock/dongqiudi.js";
  const KEY = "UKIX.Dongqiudi.QX.cache";
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("Dongqiudi QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
