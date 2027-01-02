// QX conversion of Reukix/ukix 米家去广告 (Surge Body Rewrite jq).
// No author script to fetch: the 3 http-response-jq rules are reimplemented
// below, dispatched by API path, keeping jq semantics:
//   if (try (.code == 0 and (.data.<field> | type) == "array") catch false)
//   then .data.<field> = [] else . end
// Condition false / unparseable JSON / unknown path passes through untouched.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  if (typeof $response === "undefined" || typeof $response.body !== "string") return realDone({});
  const path = url.split("#")[0].split("?")[0].replace(/\/$/, "");
  let field = null;
  if (/\/cgi-op\/api\/v1\/recommendation\/openingBanner$/i.test(path)) field = "list";
  else if (/\/cgi-op\/api\/v1\/recommendation\/myTab$/i.test(path)) field = "banners";
  else if (/\/cgi-op\/api\/v1\/recommendation\/mihome\/bottom\/tab$/i.test(path)) field = "list";
  if (!field) return realDone({});
  let root;
  try { root = JSON.parse($response.body); } catch (_) { return realDone({}); }
  // jq .key: on null/missing -> null, on non-object -> error (catch -> false).
  const jget = (o, k) => {
    if (o === null || o === undefined) return null;
    if (typeof o !== "object" || Array.isArray(o)) throw new Error("jq index");
    return o[k] === undefined ? null : o[k];
  };
  let hit = false;
  try { hit = jget(root, "code") === 0 && Array.isArray(jget(jget(root, "data"), field)); } catch (_) { hit = false; }
  if (!hit) return realDone({});
  root.data[field] = [];
  return realDone({ body: JSON.stringify(root) });
})();
