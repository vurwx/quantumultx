// QX shim for Reukix/ukix 美团去广告 (Surge module, Map Local only, no author script).
// All 5 Map Local rules (data-type=text data="{}" status-code=200
// header="Content-Type:application/json") -> script-echo-response returning
// the same locally; nothing is fetched.
(() => {
  $done({
    status: "HTTP/1.1 200 OK",
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body: "{}",
  });
})();
