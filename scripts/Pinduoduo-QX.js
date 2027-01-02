// QX shim for Reukix/ukix 拼多多去广告 (Surge module).
// Phases:
//  - request: IP/IPv6 /d-path AND rule — reject (404) only when User-Agent
//    contains com.xunmeng.pinduoduo, else pass through (QX url reject cannot
//    match UA; dropping the condition would block other apps' IP HTTPDNS).
//  - Map Local echo: 20 api.pinduoduo.com endpoints -> {}.
//  - response jq: 7 http-response-jq rules reimplemented below, dispatched
//    by API path, keeping jq semantics: a failing `try (...) catch $original`
//    stage returns the pre-stage body unchanged, a failing per-item select
//    keeps the item.
//  - response author script (m.pinduoduo.net pickup page): fetched, cached
//    1 day in prefs, evaled with Surge globals shimmed.
// Fetch/eval failure and unparseable JSON pass through untouched.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  const isResponse = typeof $response !== "undefined";
  const path = url.split("#")[0].split("?")[0]
    .replace(/^https?:\/\/[^/]+/i, "").replace(/\/$/, "").toLowerCase();

  const echoPaths = [
    "/api/aristotle/unrated_order_for_unreceived_tab",
    "/api/aristotle/query_order_list_tabs_element",
    "/api/aquarius/hungary/global/homepage",
    "/api/caterham/v3/query/order_express_group",
    "/search_hotquery",
    "/api/zaire_biz/chat/resource/get_list_data",
    "/api/caterham/v3/query/new_chat_group",
    "/api/alexa/goods/back_up",
    "/api/caterham/v3/query/personal",
    "/api/brand-olay/goods_detail/bybt_guide",
    "/api/engels/reviews/require/append",
    "/api/caterham/v3/query/my_order_group",
    "/api/caterham/v3/query/likes",
    "/api/phantom/gbdbpdv/extra",
    "/api/manufacturer/cross/shortcut/list",
    "/api/dunkirk/liveactivity/push/create/url/report",
    "/api/growth/nagato/app/index/gather",
    "/api/engels/wait/receive/review",
    "/api/buffon/nasus/recommend",
    "/api/caterham/v2/query/goods_detail_with_tags",
  ];
  if (!isResponse && echoPaths.indexOf(path) !== -1) {
    return realDone({
      status: "HTTP/1.1 200 OK",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: "{}",
    });
  }
  if (!isResponse) {
    // IP/IPv6 /d-path request phase: only Pinduoduo UA gets rejected.
    const headers = ($request && $request.headers) || {};
    let ua = "";
    for (const k of Object.keys(headers)) if (k.toLowerCase() === "user-agent") ua = String(headers[k] || "");
    if (ua.indexOf("com.xunmeng.pinduoduo") !== -1) {
      return realDone({ status: "HTTP/1.1 404 Not Found", headers: {}, body: "" });
    }
    return realDone({});
  }

  // Author script phase (m.pinduoduo.net pickup page).
  if (/^https:\/\/m\.pinduoduo\.net(?::443)?\/mdkd\/package\/?\?/i.test(url)) {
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
    const SRC = "https://raw.githubusercontent.com/Reukix/ukix/refs/heads/main/js/adblock/pinduoduo.js";
    const KEY = "UKIX.Pinduoduo.QX.cache";
    let cached = null;
    try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
    const run = (code) => { try { eval(code); } catch (e) { console.log("Pinduoduo QX shim: " + e); realDone({}); } };
    if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
    return $task.fetch({ url: SRC, method: "GET" }).then((r) => {
      if (r.statusCode === 200 && r.body) {
        try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
        run(r.body);
      } else if (cached) run(cached.code);
      else realDone({});
    }).catch(() => { if (cached) run(cached.code); else realDone({}); });
  }

  // jq phase (api.pinduoduo.com).
  if (typeof $response.body !== "string") return realDone({});
  let root;
  try { root = JSON.parse($response.body); } catch (_) { return realDone({}); }

  // jq helpers: .key on null/missing -> null, on non-object -> error.
  const jget = (o, k) => {
    if (o === null || o === undefined) return null;
    if (typeof o !== "object" || Array.isArray(o)) throw new Error("jq index");
    return o[k] === undefined ? null : o[k];
  };
  const jpath = (o, keys) => keys.reduce(jget, o);
  const isArr = (v) => Array.isArray(v);
  const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  // One jq `try (...) catch $original` stage: on error restore snapshot.
  const stage = (fn) => {
    const snap = JSON.stringify(root);
    try { fn(); } catch (_) { root = JSON.parse(snap); }
  };
  // jq delpaths([[k1,k2,...]]): missing/null intermediate is a no-op,
  // an existing non-object intermediate/parent is an error.
  const delPath = (keys) => {
    let o = root;
    for (let i = 0; i < keys.length - 1; i++) {
      if (o === null || o === undefined) return;
      if (!isObj(o)) throw new Error("jq delpaths");
      o = o[keys[i]];
    }
    if (o === null || o === undefined) return;
    if (!isObj(o)) throw new Error("jq delpaths");
    delete o[keys[keys.length - 1]];
  };
  const delStage = (keys) => stage(() => delPath(keys));

  const transforms = {
    "/api/alexa/homepage/hub": () => {
      delStage(["result", "dy_module", "irregular_banner_dy"]);
      delStage(["result", "icon_set"]);
      delStage(["result", "search_bar_hot_query"]);
      stage(() => {
        const keepTabs = (field) => {
          if (!isArr(jpath(root, ["result", field]))) return;
          root.result[field] = root.result[field].filter((item) => {
            try {
              const link = jget(item, "link");
              return link === "index.html" || link === "chat_list.html" || link === "personal.html";
            } catch (_) { return true; }
          });
        };
        keepTabs("bottom_tabs");
        keepTabs("buffer_bottom_tabs");
        if (isArr(jpath(root, ["result", "all_top_opts"]))) {
          root.result.all_top_opts = root.result.all_top_opts.map((item) => {
            if (isObj(item)) {
              delete item.selected_image;
              delete item.image;
              delete item.height;
              delete item.width;
            }
            return item;
          });
        }
      });
    },
    "/search": () => delStage(["expansion"]),
    "/api/philo/personal/hub": () => {
      delStage(["monthly_card_entrance"]);
      delStage(["personal_center_style_v2_vo"]);
      delStage(["icon_set", "icons"]);
      delStage(["icon_set", "top_personal_icons"]);
      delStage(["personal_banner"]);
    },
    "/api/oak/integration/render": () => {
      delStage(["bottom_section_list"]);
      delStage(["ui", "bottom_section"]);
      delStage(["ui", "live_section", "float_info"]);
    },
    "/api/caterham/v3/query/order_detail_group": () => delStage(["data", "goods_list"]),
    "/api/aristotle/order_list_v4": () => stage(() => {
      if (!isArr(jget(root, "orders"))) return;
      root.orders = root.orders.map((order) => {
        try {
          if (isArr(jget(order, "order_buttons"))) {
            order.order_buttons = order.order_buttons.map((btn) => {
              if (isObj(btn)) delete btn.order_growth_tip;
              return btn;
            });
          }
          return order;
        } catch (_) { return order; }
      });
    }),
  };

  let fn = transforms[path];
  if (!fn && path.indexOf("/order/") === 0) {
    // /order/ prefix rule (no $ anchor in the original pattern).
    fn = () => {
      delStage(["marketing_banner_vo"]);
      delStage(["shipping", "banner_above_recommend"]);
    };
  }
  if (!fn) return realDone({});
  fn();
  return realDone({ body: JSON.stringify(root) });
})();
