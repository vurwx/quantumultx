// QX shim for nekosayax/bilibiliEx (Surge module).
// Map Local / Body Rewrite(jq) / request mocks implemented here;
// author response.js & settings.js fetched daily (cached in prefs) and evaled
// with Surge globals shimmed ($argument defaults, $persistentStore, $httpClient, $utils.ungzip).
(() => {
  const url = ($request && $request.url) || "";
  let pathname = "";
  try { pathname = new URL(url).pathname; } catch (_) {}
  const realDone = $done;
  const b64 = (s) => { const bin = atob(s); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); return u; };
  const echo = (headers, body) => {
    const out = { status: "HTTP/1.1 200 OK", headers };
    if (body instanceof Uint8Array) out.bodyBytes = body.buffer.slice(body.byteOffset, body.byteOffset + body.byteLength);
    else out.body = body;
    return realDone(out);
  };
  const settings = () => { try { return JSON.parse($prefs.valueForKey("BiliBiliEx.Settings") || "{}"); } catch (_) { return {}; } };
  const enabled = (k) => { const s = settings(); return !(k in s) || s[k] === true || s[k] === 1; };

  // ---- Map Local ----
  const MAP = {
    "/bilibili.app.interface.v1.Teenagers/ModeStatus": () => echo({ "content-type": "application/grpc", "grpc-status": "0" }, b64("AAAAABMKEQgCEgl0ZWVuYWdlcnMgAioA")),
    "/bilibili.app.viewunite.v1.View/PlayPause": () => echo({ "Content-Type": "application/grpc", "Content-Length": "5", "grpc-status": "0" }, new Uint8Array(5)),
    "/x/vip/ads/materials": () => echo({ "content-type": "application/json" }, '{"code":-404,"message":"-404","ttl":1,"data":null}'),
    "/x/v2/splash/list": () => echo({ "content-type": "application/json" }, '{"code":0,"message":"OK","ttl":1,"data":{"max_time":0,"min_interval":31536000,"pull_interval":31536000,"keep_ids":[],"show":[],"list":[{}],"splash_request_id":""}}'),
    "/x/v2/splash/list/": null,
    "/pgc/activity/deliver/material/receive": () => echo({ "content-type": "application/json" }, '{"code":0,"data":{"closeType":"close_win","container":[],"showTime":""},"message":"success"}'),
  };
  if (MAP[pathname]) return MAP[pathname]();
  if (/^\/twirp\/comic\.v\d\.Comic\/(Flash|ListFlash)$/.test(pathname)) return echo({ "content-type": "application/json" }, "{}");
  if (pathname === "/xlive/e-commerce-interface/v1/ecommerce-user/get_shopping_info") return echo({ "content-type": "application/json" }, "{}");

  // ---- Request mocks (echo: cannot pass through when disabled in settings) ----
  if (typeof $response === "undefined") {
    if (pathname === "/bilibili.app.viewunite.v1.View/ViewEndPage" || pathname === "/bilibili.app.interface.v1.Search/DefaultWords") {
      return echo({ "Content-Type": "application/grpc", "Content-Length": "5", "grpc-status": "0" }, new Uint8Array(5));
    }
    if (/^\/search_svr\/v\d+\/Search\/recommend_words$/.test(pathname)) return echo({ "Content-Type": "application/json" }, "{}");
    if (pathname === "/xlive/app-room/v2/index/getRoomPlayInfo") {
      if (!enabled("liveHighestQuality")) return realDone({});
      const q = url.indexOf("?");
      if (q < 0) return realDone({});
      let changed = false;
      const params = url.slice(q + 1).split("&").map((p) => {
        const eq = p.indexOf("="); const k = eq >= 0 ? p.slice(0, eq) : p;
        if (k !== "qn" || (eq >= 0 && p.slice(eq + 1) === "30000")) return p;
        changed = true; return "qn=30000";
      });
      return realDone(changed ? { url: url.slice(0, q + 1) + params.join("&") } : {});
    }
    if (!pathname.startsWith("/bilibiliEx/")) return realDone({});
    // settings page falls through to author settings.js
  }

  // ---- Body Rewrite (jq) transforms ----
  const isObj = (v) => v !== null && typeof v === "object" && !Array.isArray(v);
  const jqSplash = (o, brand) => {
    if (!isObj(o.data)) return o;
    const d = o.data;
    if ("account" in d) d.account = null;
    if ("event_list" in d) d.event_list = [];
    if ("preload" in d) d.preload = null;
    if ("show" in d) d.show = null;
    if ("max_time" in d) d.max_time = 0;
    if ("min_interval" in d) d.min_interval = 31536000;
    if ("pull_interval" in d) d.pull_interval = 31536000;
    if (brand && Array.isArray(d.list)) d.list = [];
    return o;
  };
  const jqFeed = (o) => {
    if (o.data && Array.isArray(o.data.items)) {
      o.data.items = o.data.items.filter((it) => isObj(it)
        && (typeof it.card_type !== "string" || !it.card_type.startsWith("cm_"))
        && (typeof it.card_goto !== "string" || !it.card_goto.startsWith("ad_"))
        && it.goto !== "ad" && it.is_ad !== true && it.is_ad !== 1 && it.is_ad !== "1"
        && !["vertical_ad_av", "vertical_ad_picture", "vertical_ad_live", "vertical_pgc"].includes(it.card_goto));
    }
    return o;
  };
  const JQ = [
    [/^\/x\/v2\/splash\/(show|event\/list2)$/, (o) => jqSplash(o, false)],
    [/^\/x\/v2\/splash\/brand\/list$/, (o) => jqSplash(o, true)],
    [/^\/x\/web-interface\/wbi\/index\/top\/feed\/rcmd$/, (o) => { if (o.data && Array.isArray(o.data.item)) o.data.item = o.data.item.filter((it) => !isObj(it) || it.goto !== "ad"); return o; }],
    [/^\/pgc\/page\/(bangumi|cinema\/tab)$/, (o) => {
      if (o.result && Array.isArray(o.result.modules)) o.result.modules = o.result.modules.map((m) => {
        if (isObj(m) && typeof m.style === "string" && Array.isArray(m.items)) {
          if (m.style.startsWith("banner")) m.items = m.items.filter((it) => typeof it.link === "string" && it.link.includes("play"));
          else if (m.style.startsWith("function")) m.items = m.items.filter((it) => typeof it.blink === "string" && it.blink.startsWith("bilibili"));
          else if ([241, 1283, 1284, 1441].includes(m.module_id) || m.style.startsWith("tip")) m.items = [];
        }
        return m;
      });
      return o;
    }],
    [/^\/xlive\/app-room\/v1\/index\/getInfoByRoom$/, (o) => {
      if (!isObj(o.data)) return o;
      const d = o.data;
      for (const k of ["activity_banner_info", "big_card_info", "function_card", "progress_for_widget", "shopping_info"]) if (k in d) d[k] = null;
      if (isObj(d.new_tab_info)) {
        const n = d.new_tab_info;
        if (Array.isArray(n.outer_list)) n.outer_list = n.outer_list.filter((it) => !isObj(it) || it.biz_id !== 33);
        if (Array.isArray(n.candidate_list)) n.candidate_list = n.candidate_list.filter((it) => !isObj(it) || ![33, 36, 162, 186].includes(it.biz_id));
        if (Array.isArray(n.v2_outer_list)) n.v2_outer_list = n.v2_outer_list.map((it) => { if (isObj(it) && Array.isArray(it.indices)) it.indices = it.indices.filter((x) => ![33, 36, 162, 186].includes(x)); return it; });
      }
      return o;
    }],
    [/^\/xlive\/app-room\/v1\/index\/getInfoByUser$/, (o) => {
      if (isObj(o.data)) for (const k of ["play_together_info", "play_together_info_v2", "function_card"]) if (k in o.data) o.data[k] = null;
      return o;
    }],
    [/^\/xlive\/app-interface\/v2\/room\/recList$/, (o) => {
      const explicit = (v) => v === true || v === 1 || v === "1";
      const livead = (it) => {
        if (!isObj(it)) return false;
        if (explicit(it.is_ad) || explicit(it.show_ad_icon)) return true;
        const c = it.ad_transparent_content;
        if (typeof c === "string") return /\S/.test(c);
        if (Array.isArray(c) || isObj(c)) return Object.keys(c).length > 0;
        return c === true || (typeof c === "number" && c !== 0);
      };
      if (o.data && Array.isArray(o.data.list)) o.data.list = o.data.list.filter((it) => !livead(it));
      return o;
    }],
  ];
  const isFeed = pathname === "/x/v2/feed/index" || pathname === "/x/v2/feed/index/story" || pathname === "/x/v2/feed/index/relate/story";
  if (typeof $response !== "undefined") {
    const hit = JQ.find(([re]) => re.test(pathname));
    if (hit || isFeed) {
      try {
        const text = typeof $response.body === "string" && $response.body ? $response.body : new TextDecoder().decode(new Uint8Array($response.bodyBytes));
        const obj = JSON.parse(text);
        const out = JSON.stringify(isFeed ? jqFeed(obj) : hit[1](obj));
        if (!isFeed || pathname === "/x/v2/feed/index/relate/story") return realDone({ body: out });
        $response.body = out; // feed: continue into author response.js
      } catch (e) { if (!isFeed) return realDone({}); }
    }
  }

  // ---- Surge globals ----
  globalThis.$argument = JSON.stringify({
    feedVideoOnly: 1, hideFeedVertical: 1, hideLiveBanner: 1, liveHighestQuality: 1,
    hideSearchTrending: 1, hideSearchDefaultWords: 1, hideSearchDiscover: 1,
    hideSearchGamePromo: 1, hideSearchRelated: 1, hideViewEndPage: 1, dmCommand: 1,
    followingHotTopics: 1, followingMostVisited: 1, followingMostVisitedLiveOnly: 0,
    hideCreatorCenter: 1, hideMineVip: 1, unlockPaidGarment: 1, cdnOptimize: 1, pcdnHost: 0,
  });
  globalThis.$persistentStore = {
    read: (k) => $prefs.valueForKey(k),
    write: (v, k) => { if (v === null || v === undefined) { if ($prefs.removeValueForKey) $prefs.removeValueForKey(k); else $prefs.setValueForKey("", k); } else $prefs.setValueForKey(v, k); return true; },
  };
  globalThis.$httpClient = {
    get: (opts, cb) => {
      $task.fetch({ url: opts.url, method: "GET", headers: opts.headers || {} })
        .then((r) => cb(null, { status: r.statusCode, headers: r.headers }, r.body))
        .catch((e) => cb(String((e && e.error) || e), null, null));
    },
  };
  // $utils.ungzip: gzip header parse + raw DEFLATE inflate
  globalThis.$utils = { ungzip: (input) => {
    const data = input instanceof Uint8Array ? input : new Uint8Array(input);
    let p = 0;
    if (data[0] === 0x1f && data[1] === 0x8b) {
      const flg = data[3]; p = 10;
      if (flg & 4) { const xlen = data[p] | (data[p + 1] << 8); p += 2 + xlen; }
      if (flg & 8) { while (data[p++]) {} }
      if (flg & 16) { while (data[p++]) {} }
      if (flg & 2) p += 2;
    }
    let bitPos = 0;
    const bits = (n) => { let v = 0; for (let i = 0; i < n; i++) { const byte = data[p + (bitPos >> 3)]; v |= ((byte >> (bitPos & 7)) & 1) << i; bitPos++; } return v; };
    const buildHuff = (lengths) => {
      const max = Math.max(...lengths, 0);
      const blCount = new Array(max + 1).fill(0);
      for (const l of lengths) if (l) blCount[l]++;
      const next = new Array(max + 1).fill(0); let code = 0;
      for (let i = 1; i <= max; i++) { code = (code + blCount[i - 1]) << 1; next[i] = code; }
      const map = new Map();
      lengths.forEach((l, sym) => { if (l) map.set((l << 20) | next[l]++, sym); });
      return { map, max };
    };
    const decode = (h) => { let code = 0; for (let l = 1; l <= h.max; l++) { code = (code << 1) | bits(1); const s = h.map.get((l << 20) | code); if (s !== undefined) return s; } throw new Error("bad huffman code"); };
    const LEN_BASE = [3,4,5,6,7,8,9,10,11,13,15,17,19,23,27,31,35,43,51,59,67,83,99,115,131,163,195,227,258];
    const LEN_EXT = [0,0,0,0,0,0,0,0,1,1,1,1,2,2,2,2,3,3,3,3,4,4,4,4,5,5,5,5,0];
    const DIST_BASE = [1,2,3,4,5,7,9,13,17,25,33,49,65,97,129,193,257,385,513,769,1025,1537,2049,3073,4097,6145,8193,12289,16385,24577];
    const DIST_EXT = [0,0,0,0,1,1,2,2,3,3,4,4,5,5,6,6,7,7,8,8,9,9,10,10,11,11,12,12,13,13];
    const out = [];
    for (;;) {
      const bfinal = bits(1); const btype = bits(2);
      if (btype === 0) {
        bitPos = Math.ceil(bitPos / 8) * 8;
        const len = data[p + (bitPos >> 3)] | (data[p + (bitPos >> 3) + 1] << 8); bitPos += 32;
        for (let i = 0; i < len; i++) { out.push(data[p + (bitPos >> 3)]); bitPos += 8; }
      } else {
        let litH, distH;
        if (btype === 1) {
          const lit = [...Array(144).fill(8), ...Array(112).fill(9), ...Array(24).fill(7), ...Array(8).fill(8)];
          litH = buildHuff(lit); distH = buildHuff(Array(30).fill(5));
        } else if (btype === 2) {
          const hlit = bits(5) + 257, hdist = bits(5) + 1, hclen = bits(4) + 4;
          const order = [16,17,18,0,8,7,9,6,10,5,11,4,12,3,13,2,14,1,15];
          const cl = Array(19).fill(0);
          for (let i = 0; i < hclen; i++) cl[order[i]] = bits(3);
          const clH = buildHuff(cl);
          const lengths = [];
          while (lengths.length < hlit + hdist) {
            const sym = decode(clH);
            if (sym < 16) lengths.push(sym);
            else if (sym === 16) { const prev = lengths[lengths.length - 1]; const rep = 3 + bits(2); for (let i = 0; i < rep; i++) lengths.push(prev); }
            else if (sym === 17) { const rep = 3 + bits(3); for (let i = 0; i < rep; i++) lengths.push(0); }
            else { const rep = 11 + bits(7); for (let i = 0; i < rep; i++) lengths.push(0); }
          }
          litH = buildHuff(lengths.slice(0, hlit)); distH = buildHuff(lengths.slice(hlit));
        } else throw new Error("bad btype");
        for (;;) {
          const sym = decode(litH);
          if (sym < 256) out.push(sym);
          else if (sym === 256) break;
          else {
            const li = sym - 257;
            const len = LEN_BASE[li] + bits(LEN_EXT[li]);
            const dsym = decode(distH);
            const dist = DIST_BASE[dsym] + bits(DIST_EXT[dsym]);
            for (let i = 0; i < len; i++) out.push(out[out.length - dist]);
          }
        }
      }
      if (bfinal) break;
    }
    return new Uint8Array(out);
  } };

  if (typeof $response !== "undefined") {
    $response.status = $response.statusCode;
    const ct = (($response.headers && ($response.headers["Content-Type"] || $response.headers["content-type"])) || "");
    if ($response.bodyBytes && (ct.includes("application/grpc") || typeof $response.body !== "string" || !$response.body)) {
      $response.body = ct.includes("application/grpc") ? new Uint8Array($response.bodyBytes) : new TextDecoder().decode(new Uint8Array($response.bodyBytes));
    }
  }
  globalThis.$done = (o) => {
    o = o || {};
    if (o.response) return echo(o.response.headers || {}, o.response.body === undefined ? "" : o.response.body);
    const out = {};
    if (o.url) out.url = o.url;
    if (o.headers) out.headers = o.headers;
    if (o.body !== undefined) {
      if (o.body instanceof Uint8Array) out.bodyBytes = o.body.buffer.slice(o.body.byteOffset, o.body.byteOffset + o.body.byteLength);
      else if (o.body instanceof ArrayBuffer) out.bodyBytes = o.body;
      else out.body = o.body;
    }
    return realDone(out);
  };

  const SRC = pathname.startsWith("/bilibiliEx/")
    ? "https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/scripts/surge/settings.js"
    : "https://raw.githubusercontent.com/nekosayax/bilibiliEx/main/scripts/surge/response.js";
  const KEY = "BilibiliEx.QX.cache." + SRC.split("/").pop();
  let cached = null;
  try { cached = JSON.parse($prefs.valueForKey(KEY) || "null"); } catch (_) {}
  const run = (code) => { try { eval(code); } catch (e) { console.log("BilibiliEx QX shim: " + e); realDone(typeof $response === "undefined" && pathname.startsWith("/bilibiliEx/") ? { status: "HTTP/1.1 500 OK", headers: { "Content-Type": "text/plain" }, body: "bilibiliEx shim error: " + e } : {}); } };
  if (cached && Date.now() - cached.t < 86400000) return run(cached.code);
  $task.fetch({ url: SRC, method: "GET" }).then((r) => {
    if (r.statusCode === 200 && r.body) {
      try { $prefs.setValueForKey(JSON.stringify({ t: Date.now(), code: r.body }), KEY); } catch (_) {}
      run(r.body);
    } else if (cached) run(cached.code);
    else realDone({});
  }).catch(() => { if (cached) run(cached.code); else realDone({}); });
})();
