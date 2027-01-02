// QX shim for Reukix/ukix 小红书去广告 (Surge http-response script + jq body rewrites).
// Fetches author script (cached 1 day in prefs) and evals with Surge globals shimmed
// ($persistentStore -> $prefs; author caches live-photo/video unlock data there).
// The 4 http-response-jq rules are reimplemented locally below (QX has no jq):
//   banner_list: .data (object/array) -> {}
//   hot_list:    .data.items -> []
//   hint:        .data.hint_words -> []
//   trending:    .data.queries -> [], .data.hint_word -> {}
// Map Local tiny-gif / {} are native reject-img / reject-dict in the conf.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  // --- jq-equivalent phase (search endpoints) ---
  const jqRules = [
    [/\/api\/sns\/v1\/search\/banner_list(?:\?|$)/i, (o) => {
      if (o.data !== null && typeof o.data === "object") { o.data = {}; return true; }
      return false;
    }],
    [/\/api\/sns\/v1\/search\/hot_list(?:\?|$)/i, (o) => clearKey(o, "items", [])],
    [/\/api\/sns\/v4\/search\/hint/i, (o) => clearKey(o, "hint_words", [])],
    [/\/api\/sns\/v4\/search\/trending\/?(?:\?|$)/i, (o) => {
      const a = clearKey(o, "queries", []);
      const b = clearKey(o, "hint_word", {});
      return a || b;
    }],
  ];
  function clearKey(o, key, value) {
    // jq: if ((getpath(["data"]) // {}) | has(key)) then setpath(...) else . end,
    // wrapped in try/catch $original: non-object .data leaves body untouched.
    if (o.data !== null && typeof o.data === "object" && !Array.isArray(o.data) &&
        Object.prototype.hasOwnProperty.call(o.data, key)) {
      o.data[key] = value;
      return true;
    }
    return false;
  }
  for (const [re, fn] of jqRules) {
    if (re.test(url)) {
      try {
        const obj = JSON.parse($response.body);
        if (obj && typeof obj === "object" && fn(obj)) {
          return realDone({ body: JSON.stringify(obj) });
        }
      } catch (_) {}
      return realDone({});
    }
  }
  // --- author script phase ---
  const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/adblock/xiaohongshu.js";
  if (typeof $response !== "undefined") $response.status = $response.statusCode;
  globalThis.$persistentStore = {
    read: (k) => $prefs.valueForKey(k),
    write: (v, k) => { try { $prefs.setValueForKey(v === null || v === undefined ? "" : String(v), k); } catch (_) {} return true; },
  };
  globalThis.$done = (o) => {
    o = o || {};
    const out = {};
    if (o.headers) out.headers = o.headers;
    if (o.status) out.status = typeof o.status === "number" ? "HTTP/1.1 " + o.status + " OK" : o.status;
    if (o.body !== undefined) out.body = o.body;
    return realDone(out);
  };
  const KEY = "UKIX.Xiaohongshu.QX.cache";
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("Xiaohongshu QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
