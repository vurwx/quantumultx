// QX conversion of Reukix/ukix 闲鱼去广告 (Surge Body Rewrite jq + Map Local).
// No author script to fetch: the 16 http-response-jq rules are reimplemented
// below, dispatched by mtop API name in the URL path, keeping jq semantics:
// a failing stage returns the pre-stage body unchanged, a failing per-item
// select keeps the item. The 7 Map Local rules echo their original JSON.
// Unknown API / unparseable JSON passes through untouched.
(() => {
  const url = ($request && $request.url) || "";
  const realDone = $done;
  const m = url.match(/\/gw\/(mtop\.[^\/]+)\//i);
  const api = m ? m[1].toLowerCase() : "";
  const echoBodies = {
    "mtop.taobao.idlecommerce.splash.ads": '{"data":{"adMap":{},"dspList":[]},"ret":["SUCCESS::调用成功"]}',
    "mtop.taobao.idlecommerce.splash.async.ads": '{"data":{"adMap":{},"dspList":[]},"ret":["SUCCESS::调用成功"]}',
    "mtop.taobao.idle.user.strategy.list": '{"data":{"strategies":[]},"ret":["SUCCESS::调用成功"]}',
    "mtop.taobao.idle.item.recommend.list": '{"data":{},"ret":["SUCCESS::调用成功"]}',
    "mtop.taobao.idle.local.near.by.corner.info": '{"data":{},"ret":["SUCCESS::调用成功"]}',
    "mtop.taobao.idle.item.buy.feeds": '{"data":{"sections":[],"nextPage":"false","feedsCount":"0"},"ret":["SUCCESS::调用成功"]}',
    "mtop.taobao.idlemtopsearch.search.shade": '{"data":{},"ret":["SUCCESS::调用成功"]}',
    "mtop.taobao.idle.playboy.recommend": '{"data":{},"ret":["SUCCESS::调用成功"]}',
  };
  if (Object.prototype.hasOwnProperty.call(echoBodies, api)) {
    return realDone({
      status: "HTTP/1.1 200 OK",
      headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
      body: echoBodies[api],
    });
  }
  if (typeof $response === "undefined" || typeof $response.body !== "string") return realDone({});
  let root;
  try { root = JSON.parse($response.body); } catch (_) { return realDone({}); }
  if (!root || typeof root !== "object") return realDone({});

  // jq helpers: .key on null -> null, on object -> value or null,
  // on array/string/number/bool -> error (throws here).
  const jget = (o, k) => {
    if (o === null || o === undefined) return null;
    if (typeof o !== "object" || Array.isArray(o)) throw new Error("jq index");
    return o[k] === undefined ? null : o[k];
  };
  const jpath = (o, keys) => keys.reduce(jget, o);
  const isArr = (v) => Array.isArray(v);
  // map(select(f)): f returns keep-bool; throws propagate to the stage.
  const filter = (arr, f) => {
    if (!isArr(arr)) throw new Error("jq map non-array");
    return arr.filter(f);
  };
  // map(. as $item | try (select(f)) catch $item)
  const filterKeepOnError = (arr, f) => {
    if (!isArr(arr)) throw new Error("jq map non-array");
    return arr.filter((item) => { try { return !!f(item); } catch (_) { return true; } });
  };
  // One jq `try (...) catch $original` stage: on error restore snapshot.
  const stage = (fn) => {
    const snap = JSON.stringify(root);
    try { fn(); } catch (_) { root = JSON.parse(snap); }
  };
  const del = (keys) => {
    let o = root;
    for (let i = 0; i < keys.length - 1; i++) {
      if (!o || typeof o !== "object" || Array.isArray(o)) return;
      o = o[keys[i]];
    }
    if (o && typeof o === "object" && !Array.isArray(o)) delete o[keys[keys.length - 1]];
  };
  const cardType = (item) => jpath(item, ["data", "clickParam", "args", "cardType"]);
  const templateName = (item) => jpath(item, ["template", "name"]);

  const transforms = {
    // home.nextfresh: keep kingkongDo top list; sections keep commodity/tag cards, drop banners/ads
    "mtop.taobao.idlehome.home.nextfresh": () => {
      stage(() => {
        if (isArr(jpath(root, ["data", "homeTopList"])))
          root.data.homeTopList = filterKeepOnError(root.data.homeTopList, (i) => jget(i, "sectionType") === "kingkongDo");
      });
      stage(() => {
        if (isArr(jpath(root, ["data", "sections"])))
          root.data.sections = filterKeepOnError(root.data.sections, (i) => {
            const ct = cardType(i);
            if (ct === "homeMultiBanner" || ct === "mamaAD") return false;
            const name = templateName(i);
            return typeof name === "string" &&
              (name === "idlefish_home_new_commodity_card" || name.indexOf("fish_home_tags_item_card") !== -1);
          });
      });
    },
    "mtop.taobao.idlehome.widget.refresh.get": () => stage(() => {
      root.data.homeTopList = filter(root.data.homeTopList, (i) => jget(i, "sectionType") === "kingkongDo");
    }),
    "mtop.taobao.idle.home.whale.modulet": () => stage(() => {
      root.data.container.sections = filter(root.data.container.sections, (i) => templateName(i) === "fish_home_miniapp");
    }),
    "mtop.taobao.idle.fun.follow.feed.list": () => stage(() => {
      root.data.sections = filter(root.data.sections, (i) => jget(i, "cardType") === 2001);
    }),
    "mtop.taobao.idlehome.home.community": () => stage(() => {
      root.data.feedsList = filter(root.data.feedsList, (i) => {
        const name = templateName(i);
        return name === "idlefish_home_new_commodity_card" || name === "idlefish_home_new_content_card";
      });
    }),
    "mtop.taobao.idlehome.home.newitem.page": () => stage(() => {
      root.data.sections = filter(root.data.sections, (i) => {
        const ct = cardType(i);
        return ct !== "banner" && ct !== "mamaAD";
      });
    }),
    "mtop.taobao.idle.local.flow.plat.section": () => stage(() => {
      root.data.data.components = filter(root.data.data.components, (i) => {
        const d = jget(i, "data");
        if (!d || typeof d !== "object" || Array.isArray(d)) return false;
        const t = jget(d, "template");
        if (!t || typeof t !== "object" || Array.isArray(t)) return false;
        const name = jget(t, "name");
        return typeof name === "string" && name.indexOf("fish_city_kingkong") !== -1;
      });
    }),
    "mtop.taobao.idle.local.home.top": () => stage(() => {
      root.data.data.components = filter(root.data.data.components, (i) => jget(i, "key") === "fish_home_second_stage_top_cardV3");
    }),
    "mtop.taobao.idle.local.home": () => stage(() => {
      root.data.sections = filter(root.data.sections, (i) =>
        jpath(i, ["template", "cardEnum"]) !== "ads" && jget(i, "cardType") === "common");
    }),
    // user.page.my.adapter: keep my_fyN_(header|user_info|trade|tools) sections,
    // trim entry2025 tools to a fixed id set/order re-chunked by 5, drop data.ability
    "mtop.idle.user.page.my.adapter": () => stage(() => {
      if (isArr(jpath(root, ["data", "container", "sections"]))) {
        const order = [5, 39, 6, 30, 29, 2, 32, 3, 1];
        let sections = filterKeepOnError(root.data.container.sections, (i) => {
          // jq: ((.template.name? // "") | test(...)) — ? suppresses index
          // errors, // only replaces null/false.
          let name;
          try { name = templateName(i); } catch (_) { name = null; }
          if (name === null || name === false) name = "";
          if (typeof name !== "string") throw new Error("jq test non-string");
          return /^my_fy[0-9]+_(header|user_info|trade|tools)$/.test(name);
        });
        sections = sections.map((item) => {
          try {
            if (jget(item, "sectionBizCode") === "entry2025" &&
                isArr(jpath(item, ["item", "tool", "exContent", "tools"]))) {
              const flat = [];
              for (const row of item.item.tool.exContent.tools) {
                if (!isArr(row)) throw new Error("jq iterate non-array");
                for (const tool of row) {
                  const id = jpath(tool, ["exContent", "id"]);
                  if (order.indexOf(id) !== -1) flat.push(tool);
                }
              }
              flat.sort((a, b) => order.indexOf(jpath(a, ["exContent", "id"])) - order.indexOf(jpath(b, ["exContent", "id"])));
              const chunks = [];
              for (let i = 0; i < flat.length; i += 5) chunks.push(flat.slice(i, i + 5));
              item.item.tool.exContent.tools = chunks;
            }
            return item;
          } catch (_) { return item; }
        });
        root.data.container.sections = sections;
      }
      del(["data", "ability"]);
    }),
    // home.circle.list: strip circle/head images, keep main/market/IDLE_CIRCLE heads
    "mtop.taobao.idlehome.home.circle.list": () => {
      const stripCircle = (keys) => stage(() => {
        if (!isArr(jpath(root, keys))) return;
        const parent = keys.slice(0, -1).reduce((o, k) => o[k], root);
        parent[keys[keys.length - 1]] = parent[keys[keys.length - 1]].map((item) => {
          try {
            const info = jget(item, "showInfo");
            if (info && typeof info === "object" && !Array.isArray(info)) {
              delete info.titleImage;
              delete info.atmosphereImageUrl;
            }
            return item;
          } catch (_) { return item; }
        });
      });
      const stripHead = (keys) => stage(() => {
        if (!isArr(jpath(root, keys))) return;
        const parent = keys.slice(0, -1).reduce((o, k) => o[k], root);
        parent[keys[keys.length - 1]] = filterKeepOnError(parent[keys[keys.length - 1]], (item) => {
          const biz = jget(item, "bizCode");
          if (biz !== "main" && biz !== "market" && biz !== "IDLE_CIRCLE") return false;
          const info = jget(item, "showInfo");
          if (info && typeof info === "object" && !Array.isArray(info)) delete info.rightTagImage;
          return true;
        });
      });
      stripCircle(["data", "circleList"]);
      stripCircle(["data", "next", "circleList"]);
      stripHead(["data", "headList"]);
      stripHead(["data", "next", "headList"]);
    },
    "mtop.taobao.idlehome.magic.home.page.list": () => stage(() => del(["data", "topList"])),
    "mtop.taobao.idlemtopsearch.search": () => {
      stage(() => {
        root.data.resultList = filter(root.data.resultList, (i) =>
          jpath(i, ["data", "item", "main", "exContent", "dislikeFeedback", "clickParam", "args", "bizType"]) !== "ad");
      });
      stage(() => del(["data", "resultPrefixBar"]));
    },
    "mtop.taobao.idlemtopsearch.search.discover": () => stage(() => {
      root.data.resultList = filter(root.data.resultList, (i) => jget(i, "type") !== "MarketHotSpot");
    }),
    "mtop.taobao.idlemtopsearch.item.search.activate": () => stage(() => {
      if (!isArr(root.data.cardList)) throw new Error("jq map non-array");
      root.data.cardList = root.data.cardList.map((i) => {
        if (!i || typeof i !== "object" || Array.isArray(i)) throw new Error("jq has non-object");
        if (Object.prototype.hasOwnProperty.call(i, "cardData")) {
          const cd = i.cardData;
          if (!cd || typeof cd !== "object" || Array.isArray(cd)) throw new Error("jq has non-object");
          if (Object.prototype.hasOwnProperty.call(cd, "hotwords")) delete cd.hotwords;
        }
        return i;
      });
    }),
    "mtop.taobao.idle.trade.full.info": () => stage(() => {
      root.data.components = filter(root.data.components, (i) => {
        const r = jget(i, "render");
        return r === "orderStatusVO" || r === "addressInfoVO" || r === "orderInfoVO";
      });
    }),
  };

  const fn = transforms[api];
  if (!fn) return realDone({});
  fn();
  return realDone({ body: JSON.stringify(root) });
})();
