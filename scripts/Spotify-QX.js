// QX shim for Reukix/ukix Spotify (Surge binary-body scripts).
// Fetches author script (cached 1 day in prefs) and evals with Surge globals shimmed.
(() => {
  const url = $request.url || "";
  // Map Local phase (script-echo-response)
  if (/\/gabo-receiver-service/.test(url)) {
    return $done({ status: "HTTP/1.1 200 OK", headers: { "Cache-Control": "no-cache", "Content-Length": "0" }, body: "" });
  }
  if (/\/ads\/v\d+\/ads\/?(\?|$)/.test(url)) {
    return $done({ status: "HTTP/1.1 200 OK", headers: { "Content-Type": "application/json", "Cache-Control": "no-store" }, body: '{"pod":{}}' });
  }
  // Header rewrite phase: delete if-none-match
  if (typeof $response === "undefined") {
    const headers = { ...($request.headers || {}) };
    for (const k of Object.keys(headers)) if (k.toLowerCase() === "if-none-match") delete headers[k];
    return $done({ headers });
  }
  const SRC = /\/casita\/v1\/home\//.test(url)
    ? "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/Spotify-home.js"
    : /\/browsita\//.test(url)
    ? "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/Spotify-search.js"
    : "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/Spotify-lyrics.js";
  // Surge globals
  globalThis.$argument = "Lyrics=true&Translate=true&TargetLanguage=zh-CN";
  globalThis.$persistentStore = {
    read: (k) => $prefs.valueForKey(k),
    write: (v, k) => $prefs.setValueForKey(v, k),
  };
  globalThis.$httpClient = {
    get: (opts, cb) => {
      $task.fetch({ url: opts.url, method: "GET", headers: opts.headers || {} })
        .then((r) => cb(null, { status: r.statusCode, headers: r.headers }, r.body))
        .catch((e) => cb(String(e && e.error || e), null, null));
    },
  };
  $response.status = $response.statusCode;
  if ($response.bodyBytes) $response.body = new Uint8Array($response.bodyBytes);
  const realDone = $done;
  globalThis.$done = (o) => {
    o = o || {};
    const out = {};
    if (o.headers) out.headers = o.headers;
    if (o.status) out.status = typeof o.status === "number" ? `HTTP/1.1 ${o.status} OK` : o.status;
    if (o.body !== undefined) {
      if (ArrayBuffer.isView(o.body)) out.bodyBytes = o.body.buffer.slice(o.body.byteOffset, o.body.byteOffset + o.body.byteLength);
      else if (o.body instanceof ArrayBuffer) out.bodyBytes = o.body;
      else out.body = o.body;
    }
    realDone(out);
  };
  const KEY = "UKIX.Spotify.QX.cache." + SRC.split("/").pop();
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("Spotify QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
