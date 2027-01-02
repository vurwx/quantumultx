// QX shim for Reukix/ukix Bilibili CDN 优化 (Surge module, binary-body scripts).
// Fetches author script (cached 1 day in prefs) and evals with Surge globals shimmed.
// Defaults = module defaults (QX has no argument switches; edit ARG below to change).
// Phases: Map Local echo (pd-proxy tracker), request (grpc-accept-encoding identity
// + SponsorBlock prefetch), response (JSON/HTML text or gRPC/dm binary via bodyBytes).
// QX has no $utils.ungzip: gzip gRPC frames pass through unrewritten (identity header
// should prevent them). $request.id is synthesized from url+request body so the
// SponsorBlock request/response cache linking still works.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  // Map Local phase (script-echo-response)
  if (/\/x\/pd-proxy\/tracker(?:\?|$)/.test(url)) {
    return realDone({
      status: "HTTP/1.1 200 OK",
      headers: { "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
      body: '{"code":0,"message":"0","ttl":1,"data":{"trackers":[],"live_trackers":[],"stuns":[],"stun6s":[]}}',
    });
  }
  const isResponse = typeof $response !== "undefined";
  const isGrpc = /^https:\/\/(?:grpc|app)\.bili(?:bili\.com|api\.(?:net|com))(?::443)?\/bilibili\./i.test(url);
  const isBinary = isGrpc || /\/x\/v2\/dm\/(?:wbi\/)?web\/seg\.so(?:\?|$)/i.test(url);
  // Synthesize a stable request id from url + request body bytes.
  try {
    let h = 5381;
    const mix = (n) => { h = ((h << 5) + h + n) >>> 0; };
    for (let i = 0; i < url.length; i++) mix(url.charCodeAt(i));
    const rb = $request.bodyBytes ? new Uint8Array($request.bodyBytes) : null;
    if (rb) for (let i = 0; i < rb.length; i++) mix(rb[i]);
    else if (typeof $request.body === "string") for (let i = 0; i < $request.body.length; i++) mix($request.body.charCodeAt(i));
    $request.id = "qx" + h.toString(36);
  } catch (_) {}
  // Surge globals
  globalThis.$argument =
    "CDN=upos-sz-mirrorali.bilivideo.com&BackupCDN=upos-sz-mirrorcos.bilivideo.com" +
    "&RewriteBcache=false&LiveFilter=true&RemoveAd=true&FakeVip=true" +
    "&HideVipQuality=true&SponsorBlock=true&SponsorServer=bsb.prts.cc";
  globalThis.$persistentStore = {
    read: (k) => $prefs.valueForKey(k),
    write: (v, k) => { try { $prefs.setValueForKey(v === null || v === undefined ? "" : String(v), k); } catch (_) {} return true; },
  };
  globalThis.$httpClient = {
    get: (opts, cb) => {
      $task.fetch({ url: opts.url, method: "GET", headers: opts.headers || {} })
        .then((r) => cb(null, { status: r.statusCode, headers: r.headers }, r.body))
        .catch((e) => cb(String((e && e.error) || e), null, null));
    },
  };
  if (isResponse) {
    $response.status = $response.statusCode;
    if (isBinary && $response.bodyBytes) $response.body = new Uint8Array($response.bodyBytes);
    // text phase: keep $response.body string as-is
  } else if ($request.bodyBytes) {
    $request.body = new Uint8Array($request.bodyBytes);
  }
  globalThis.$done = (o) => {
    o = o || {};
    const out = {};
    if (!isResponse) {
      // request phase: force grpc-accept-encoding identity, keep body untouched
      const headers = { ...($request.headers || {}) };
      for (const k of Object.keys(headers)) if (k.toLowerCase() === "grpc-accept-encoding") delete headers[k];
      headers["grpc-accept-encoding"] = "identity";
      out.headers = headers;
      return realDone(out);
    }
    if (o.headers) out.headers = o.headers;
    if (o.status) out.status = typeof o.status === "number" ? "HTTP/1.1 " + o.status + " OK" : o.status;
    if (o.body !== undefined) {
      if (ArrayBuffer.isView(o.body)) out.bodyBytes = o.body.buffer.slice(o.body.byteOffset, o.body.byteOffset + o.body.byteLength);
      else if (o.body instanceof ArrayBuffer) out.bodyBytes = o.body;
      else out.body = o.body;
    }
    return realDone(out);
  };
  const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/Bilibili.js";
  const KEY = "UKIX.Bilibili.QX.cache";
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("Bilibili QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
