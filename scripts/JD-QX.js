// QX shim for Reukix/ukix 京东去广告 (Surge module).
// Phases: Map Local echo (searchBoxWord/stationPullService/uniformRecommend0/6
// -> {}), request header rewrite (Accept-Encoding: gzip, drop
// Available-Dictionary), response (fetches author script, cached 1 day in
// prefs, evals with Surge globals shimmed). The request-header and echo rules
// overlap on client.action, so the echo check runs first in the request phase
// and returns the direct response either way. Fetch/eval failure passes
// through untouched.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  const isResponse = typeof $response !== "undefined";
  if (!isResponse) {
    const q = url.split("#")[0].split("?")[1] || "";
    const echoIds = ["searchBoxWord", "stationPullService", "uniformRecommend0", "uniformRecommend6"];
    const hit = q.split("&").some((pair) => {
      const i = pair.indexOf("=");
      return i > 0 && pair.slice(0, i) === "functionId" && echoIds.indexOf(pair.slice(i + 1)) !== -1;
    });
    if (hit) {
      return realDone({
        status: "HTTP/1.1 200 OK",
        headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
        body: "{}",
      });
    }
    const headers = { ...(($request && $request.headers) || {}) };
    for (const k of Object.keys(headers)) {
      const lk = k.toLowerCase();
      if (lk === "available-dictionary" || lk === "accept-encoding") delete headers[k];
    }
    headers["Accept-Encoding"] = "gzip";
    return realDone({ headers });
  }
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
  const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/adblock/jd.js";
  const KEY = "UKIX.JD.QX.cache";
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("JD QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
