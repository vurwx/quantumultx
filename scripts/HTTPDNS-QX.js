// QX conversion of Reukix/ukix HTTPDNS拦截 Map Local rules (echo-response).
// Returns each rule's original status/body. The DOMAIN/URL-REGEX REJECT rules
// live in HTTPDNS-QX.conf as url reject and never reach this script.
// Unmatched URLs pass through untouched.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  const json = (body) =>
    realDone({
      status: "HTTP/1.1 200 OK",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body,
    });
  const notFound = () =>
    realDone({ status: "HTTP/1.1 404 Not Found", headers: { "Cache-Control": "no-store" }, body: "" });
  if (/^https?:\/\/appconf\.mail\.163\.com(?::(?:80|443))?\/mailmaster\/api\/http\/urlConfig\.do(?:\?[^#]*)?$/i.test(url))
    return json("{}");
  if (/^https?:\/\/cdn\.wup\.huya\.com(?::(?:80|443))?\/monitor\/monitor\.jsp/i.test(url))
    return notFound();
  if (/^https:\/\/msglb\.91160\.com(?::443)?\/msg\/outer\/broker\/get(?:\?[^#]*)?$/i.test(url))
    return json("{}");
  if (/^https:\/\/gslbali\.ximalaya\.com(?::443)?\/linkeye-cloud\/httpdns\//i.test(url))
    return notFound();
  if (/^https:\/\/ucdc\d?-upaas\.uc\.cn(?::443)?\/api\/v\d\/dns_query\/?(?:\?[^#]*)?$/i.test(url))
    return json("{}");
  if (/^https:\/\/gw-cn\.jiaoliuqu\.com(?::443)?\/taqu-im-broadcast-srv\/v\d\/Comet\/get\/?(?:\?[^#]*)?$/i.test(url))
    return json("{}");
  return realDone({});
})();
