// QX shim for Reukix/ukix YouTube Music (Surge module).
// Fetches author script (cached 1 day in prefs) and evals with Surge globals shimmed.
// Phases: request (initplayback, author $done({response:{...}}) -> QX direct
// response via script-request-header returning {status,headers,body}; $done({})
// passes through), response (binary-body-mode protobuf: QX $response.bodyBytes
// -> Uint8Array as $response.body; author $done({body:Uint8Array}) -> bodyBytes).
// QX has no max-size/timeout: >4MB author script passes through itself; if QX
// gives no bodyBytes the author script also passes through unrewritten.
(() => {
  const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/YouTubeMusic.js";
  const isResponse = typeof $response !== "undefined";
  const realDone = $done;
  globalThis.$argument = "";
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
    if ($response.bodyBytes) $response.body = new Uint8Array($response.bodyBytes);
  }
  globalThis.$done = (o) => {
    o = o || {};
    if (!isResponse) {
      if (o.response) {
        const r = o.response;
        return realDone({
          status: "HTTP/1.1 " + (r.status || 200) + " OK",
          headers: r.headers || {},
          body: r.body || "",
        });
      }
      if (o.headers) return realDone({ headers: o.headers });
      return realDone({});
    }
    const out = {};
    if (o.headers) out.headers = o.headers;
    if (o.status) out.status = typeof o.status === "number" ? "HTTP/1.1 " + o.status + " OK" : o.status;
    if (o.body !== undefined) {
      if (ArrayBuffer.isView(o.body)) out.bodyBytes = o.body.buffer.slice(o.body.byteOffset, o.body.byteOffset + o.body.byteLength);
      else if (o.body instanceof ArrayBuffer) out.bodyBytes = o.body;
      else out.body = o.body;
    }
    return realDone(out);
  };
  const KEY = "UKIX.YouTubeMusic.QX.cache";
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("YouTubeMusic QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
