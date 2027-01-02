// QX shim for Reukix/ukix Sofascore去广告 (Surge module, Map Local only,
// no author script). Both Map Local rules (data-type=text status-code=200
// header="Content-Type:application/json") -> script-echo-response returning
// the original JSON locally; nothing is fetched.
(() => {
  const url = ($request && $request.url) || "";
  const body = /\/api\/v\d\/trending\/grid\/tiles\//i.test(url) ? '{"tiles":[]}' : "{}";
  $done({
    status: "HTTP/1.1 200 OK",
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
    body,
  });
})();
