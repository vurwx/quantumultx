// QX shim for Reukix/ukix Telegram302 (Surge http-request script), app=rg (Reza).
// Fetches author script (cached 1 day in prefs) and evals with Surge globals shimmed.
// Author $done({response:{status,headers,body}}) -> QX direct response via
// script-request-header returning {status,headers,body}; $done({}) passes through.
(() => {
  const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/telegram302.js";
  globalThis.$argument = "rg";
  const realDone = $done;
  globalThis.$done = (o) => {
    o = o || {};
    if (o.response) {
      const r = o.response;
      return realDone({
        status: "HTTP/1.1 " + (r.status || 302) + " Found",
        headers: r.headers || {},
        body: r.body || "",
      });
    }
    return realDone({});
  };
  const KEY = "UKIX.Telegram302.QX.cache";
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("Telegram302 QX shim: " + e); realDone({}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
