// QX shim for Reukix/ukix 淘宝去广告 (Surge http-response script).
// Fetches author script (cached 1 day in prefs) and evals with Surge globals shimmed.
// Author script only uses $request.url / $response.status / $response.body (text)
// and $done({}) / $done({body}). Map Local / Header Rewrite / AMDC reject are
// native QX rewrite actions in Taobao-QX.conf, not handled here.
(() => {
  const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/adblock/taobao.js";
  const realDone = $done;
  if (typeof $response !== "undefined") $response.status = $response.statusCode;
  globalThis.$done = (o) => {
    o = o || {};
    const out = {};
    if (o.headers) out.headers = o.headers;
    if (o.status) out.status = typeof o.status === "number" ? "HTTP/1.1 " + o.status + " OK" : o.status;
    if (o.body !== undefined) out.body = o.body;
    return realDone(out);
  };
  const KEY = "UKIX.Taobao.QX.cache";
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("Taobao QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
