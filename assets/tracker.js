/*
 * Character tracker pages (tracker/, tracker/character/?id=, tracker/directory/, tracker/rankings/, tracker/worlds/,
 * tracker/health/). Static shells: everything comes from Tibia Foundry's tracker API (TF_SITE.tracker.api, a Cloudflare
 * Worker that collects from TibiaData in the background - visitors never trigger collection). Query routing keeps every
 * view shareable. All data is written with textContent / attributes only.
 * Charts are inline SVG with the gaps (days or polls without usable data) drawn as hatched bands, never as zero, and
 * every chart has its numbers in a table next to it. XP differences are always "net XP change".
 */
(function () {
  "use strict";
  var TF = window.TF;
  if (!TF) return;
  var t = TF.t, SITE = TF.site || {}, LOCALE = TF.intl || "en-US";
  var CFG = SITE.tracker || {};
  var nf = new Intl.NumberFormat(LOCALE);
  var signed = new Intl.NumberFormat(LOCALE, { signDisplay: "exceptZero" });
  var pct = new Intl.NumberFormat(LOCALE, { style: "percent", maximumFractionDigits: 1 });
  var root = document.getElementById("tracker-app");   // the tracker pages; elsewhere only window.TFTracker is set up
  var page = document.body.getAttribute("data-page");
  var params = new URLSearchParams(location.search);

  // Data source (non-secret, registry.json "tracker"): "api" - the tracker API (the Raspberry Pi through its tunnel, a LAN
  // address, or a Cloudflare Worker) - or "static" - JSON datasets the Pi publishes to GitHub Pages. While developing on
  // this machine, ?api= or ?static= may point to a localhost address (accepted only on localhost pages).
  // "hybrid" (2026-12-01): the API (the owner's PC through a Cloudflare Tunnel) first; when it cannot be reached (the PC is
  // off: a network error or a 5xx such as Cloudflare's 530), the page switches to the published static datasets for the
  // rest of the visit and says so.
  var SOURCE = CFG.source === "static" ? "static" : CFG.source === "hybrid" ? "hybrid" : "api";
  var API = SOURCE !== "static" ? (CFG.api || "") : "";
  var STATIC = SOURCE !== "api" ? (CFG["static"] || "") : "";
  var fellBack = false;
  function isStatic() { return SOURCE === "static" || fellBack; }
  var local = /^(localhost|127\.0\.0\.1|\[::1\])$/;
  function localOverride(name) {
    var v = params.get(name);
    if (!v || !(location.protocol === "file:" || local.test(location.hostname))) return null;
    try { var u = new URL(v); return local.test(u.hostname) ? u.href.replace(/\/?$/, "/") : null; } catch (e) { return null; }
  }
  var overrideApi = localOverride("api"), overrideStatic = localOverride("static");
  // Both on localhost: hybrid (the API with the static datasets as the fallback).
  if (overrideApi && overrideStatic) { SOURCE = "hybrid"; API = overrideApi; STATIC = overrideStatic; }
  else if (overrideApi) { SOURCE = "api"; API = overrideApi; } else if (overrideStatic) { SOURCE = "static"; STATIC = overrideStatic; }
  /** The tracker can be used on this page: it is live (registry) with a source, or a localhost override is given. */
  function available() { return !!(CFG.live || overrideApi || overrideStatic) && !!(SOURCE === "api" ? API : SOURCE === "static" ? STATIC : API || STATIC); }

  // ---------------------------------------------------------------- DOM helpers (text only)
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { add(el, x); });
    else el.appendChild(typeof c === "object" ? c : document.createTextNode(String(c)));
  }
  function svgEl(tag, attrs) {
    var el = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs || {}).forEach(function (k) { el.setAttribute(k, attrs[k]); });
    return el;
  }
  function icon(name) {
    var s = svgEl("svg", { class: "ic", "aria-hidden": "true" }), u = svgEl("use", { href: "#i-" + name });
    s.appendChild(u);
    return s;
  }
  function clear(el) { while (el.firstChild) el.removeChild(el.firstChild); return el; }
  function paths() { return CFG.paths || {}; }
  function charLink(c) {
    if (!c || !c.id) return h("span", { text: "–" });
    return h("a", { href: (paths().character || "character/") + "?id=" + encodeURIComponent(c.id) + apiParam() }, c.name || c.id);
  }
  function worldLink(name) { return name ? h("a", { href: (paths().worlds || "worlds/") + "?name=" + encodeURIComponent(name) + apiParam() }, name) : "–"; }
  function apiParam() { return (overrideApi ? "&api=" + encodeURIComponent(overrideApi) : "") + (overrideStatic ? "&static=" + encodeURIComponent(overrideStatic) : ""); }
  /** A tracker page (key of TF_SITE.tracker.paths) with this query, keeping a localhost ?api= / ?static= override. */
  function pageHref(key, query) { var s = (query || "") + apiParam(); if (s.charAt(0) === "&") s = s.slice(1); return (paths()[key] || "") + (s ? "?" + s : ""); }
  /** The same subject as Tibia.com shows it now, on the Tibia data page (TibiaData): tibia/#/<path>. */
  function liveHref(path) { return (SITE.paths && SITE.paths.tibia || "") + "#/" + String(path).split("/").map(encodeURIComponent).join("/"); }
  // The world the visitor looked at last (tf-world), shared with the Tibia data views and the menus' world links.
  function rememberedWorld() { try { return localStorage.getItem("tf-world") || ""; } catch (e) { return ""; } }
  function rememberWorld(w) {
    if (!w) return;
    try { localStorage.setItem("tf-world", w); } catch (e) { /* not remembered */ }
    if (TF.worldLinks) TF.worldLinks();
  }
  function liveWorld(w) { return w || rememberedWorld() || SITE.defaultWorld || "Antica"; }
  /**
   * "Data shown: Current Data | Recorded History" on the pages whose subject both halves of Community Data show: as Tibia.com
   * shows it now (TibiaData) or as this tracker recorded it over time. current: "live" or "history". Also used by data-app.js
   * (TFTracker.viewSwitch), so both halves show the same control.
   */
  function viewSwitch(current, live, recorded) {
    function chip(kind, href, key) {
      if (current === kind) return h("span", { class: "chip", "aria-current": "page", text: t(key) });
      return href ? h("a", { class: "chip", href: href, text: t(key) }) : null;
    }
    return h("nav", { class: "view-switch", "aria-label": t("js.viewSwitch") }, h("span", { class: "view-switch-label", "aria-hidden": "true", text: t("js.viewSwitch") }),
      h("span", { class: "view-switch-options" }, chip("live", live, "js.viewCurrent"), chip("history", recorded, "js.viewHistory")));
  }
  /**
   * Everything the site has about one world, as one row of links (2026-12-10): overview, highscores, XP rankings, guilds,
   * houses, kill statistics, deaths and characters, so a world's datasets are one click apart on both halves of Community Data.
   * live: true on the Tibia data views (data-app.js) - overview, guilds, houses and kill statistics then open as Tibia.com shows
   * them now; false on the tracker pages - they open as recorded (the view switch leads to the other half). Datasets only the
   * tracker has are left out while it is not available. current: the key of the dataset shown (marked, not a link).
   * select: a world select (an element) that opens the same dataset of another world, for views without their own.
   */
  function worldBar(world, current, live, select) {
    if (!world) return null;
    var rec = available(), w = enc(world), town = SITE.defaultTown || "Thais", hist = rec && !live;
    var items = [
      ["overview", t("trk.worldNav.overview"), hist ? pageHref("worlds", "name=" + w) : liveHref("world/" + world)],
      ["highscores", t("js.toolHighscores"), liveHref("highscores/" + world + "/experience/all/1")],
      rec ? ["rankings", t("trk.worldNav.rankings"), pageHref("rankings", "world=" + w)] : null,
      ["guilds", t("js.toolGuilds"), hist ? pageHref("guilds", "world=" + w) : liveHref("guilds/" + world)],
      ["houses", t("js.toolHouses"), hist ? pageHref("houses", "world=" + w) : liveHref("houses/" + world + "/" + town)],
      ["kills", t("js.toolKills"), hist ? pageHref("kills", "world=" + w) : liveHref("killstatistics/" + world)],
      rec ? ["deaths", t("trk.worldNav.deaths"), pageHref("deaths", "world=" + w)] : null,
      rec ? ["characters", t("trk.worldNav.characters"), pageHref("directory", "world=" + w)] : null
    ].filter(Boolean);
    return h("nav", { class: "world-bar", "aria-label": t("trk.worldNav.aria", { world: world }) },
      h("span", { class: "world-bar-name" }, icon("globe"), h("span", { text: world })),
      h("ul", { class: "world-bar-links" }, items.map(function (x) {
        return h("li", null, x[0] === current ? h("span", { class: "world-bar-link", "aria-current": "page", text: x[1] }) : h("a", { class: "world-bar-link", href: x[2], text: x[1] }));
      })),
      select ? h("label", { class: "world-bar-switch" }, h("span", { class: "world-bar-switch-label", text: t("trk.worldNav.switch") }), select) : null);
  }

  // ---------------------------------------------------------------- formatting
  function num(n) { return n == null ? "–" : nf.format(n); }
  function net(n) { return n == null ? "–" : signed.format(n); }
  function when(iso) {
    if (!iso) return "–";
    var d = new Date(iso);
    return isNaN(d) ? "–" : new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short" }).format(d);
  }
  function day(s) {
    if (!s) return "–";
    var d = new Date(s + "T12:00:00Z");
    return new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", timeZone: "UTC" }).format(d);
  }
  function dayLong(s) {
    if (!s) return "";
    return new Intl.DateTimeFormat(LOCALE, { weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z"));
  }
  /** A date as Tibia.com gives it ("1997-01" or "2017-08-29"), shown like the Tibia data views show it; anything else as is. */
  function calDate(s) {
    if (/^\d{4}-\d{2}$/.test(s || "")) return new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(s + "-01T12:00:00Z"));
    if (/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z"));
    return s || "–";
  }
  function hours(sec) { return sec == null ? "–" : t("trk.hours", { n: (Math.round(sec / 360) / 10).toLocaleString(LOCALE) }); }
  function duration(sec) {
    if (sec == null) return "–";
    var m = Math.round(sec / 60), hh = Math.floor(m / 60);
    return hh ? t("trk.hm", { h: hh, m: m % 60 }) : t("trk.m", { m: m });
  }
  function windowText(a, b) {
    if (!a && !b) return t("trk.unknown");
    if (!a) return t("trk.atOrBefore", { time: when(b) });
    if (!b) return t("trk.atOrAfter", { time: when(a) });
    return t("trk.between", { from: when(a), to: when(b) });
  }

  // ---------------------------------------------------------------- API
  function ApiError(kind, status) { var e = new Error(kind); e.kind = kind; e.status = status; return e; }
  function api(path) {
    if (isStatic()) return staticApi(path);
    if (!API) return SOURCE === "hybrid" && STATIC ? fallBack(path) : Promise.reject(ApiError("unconfigured"));
    return getJson(API + path).then(envelope).catch(function (e) {
      if (SOURCE === "hybrid" && STATIC && (e.kind === "network" || e.kind === "server")) return fallBack(path);
      throw e;
    });
  }
  // Every API answer is {data, meta} with data an object or a list; anything else (a proxy's page, a broken answer) is a
  // server fault, so the hybrid source falls back to the published data and the pages show an error, never a crash.
  // (Published 1.0 files are plain lists and are read by staticFile, not here.)
  function envelope(j) {
    if (!j || typeof j !== "object" || j.data === null || typeof j.data !== "object") throw ApiError("server");
    return j;
  }
  function fallBack(path) {
    if (!fellBack) {
      fellBack = true;
      if (root && root.parentNode) root.parentNode.insertBefore(h("p", { class: "notice trk-fallback", role: "status", text: t("trk.fallbackNotice") }), root);
    }
    return staticApi(path);
  }
  function getJson(url) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 15000) : null;
    return fetch(url, { headers: { Accept: "application/json" }, credentials: "omit", signal: ctl && ctl.signal }).then(function (r) {
      if (timer) clearTimeout(timer);
      return r.json().catch(function () { return null; }).then(function (j) {
        if (r.status === 404) throw ApiError("notfound", 404);
        if (r.status === 429) throw ApiError("ratelimit", 429);
        if (r.status === 400) throw ApiError("invalid", 400);
        if (!r.ok || !j) throw ApiError("server", r.status);
        return j;
      });
    }, function () { if (timer) clearTimeout(timer); throw ApiError("network"); });
  }

  // ---------------------------------------------------------------- static datasets (same shapes as the API)
  // Layout written by tracker/local/publisher.mjs: health.json, worlds.json, worlds/<World>.json, population/overview-<period>.json,
  // population/<World>-<period>.json, rankings/<kind>-<period>[-<World>].json, search/<aa>.json, directory/<World>.json, characters/<hh>.json.
  // Publisher v2: the data root holds manifest.json (read first, at most a minute old) and every file as v1/<file>.gz,
  // fetched with its dataset's version so a page never mixes two publications and unchanged data stays cached. A data
  // address ending in /v1/ (the 1.0 layout, which has no manifest) is read as plain JSON files.
  var staticCache = {}, manifestP = null;
  function staticManifest() {
    if (/\/v1\/$/.test(STATIC)) return Promise.resolve(null);
    if (!manifestP) manifestP = fetch(STATIC + "manifest.json?t=" + Math.floor(Date.now() / 60000), { credentials: "omit" }).then(function (r) {
      if (!r.ok) return null;
      return r.json().then(function (m) { return m && m.schema === 2 && m.datasets ? m : null; }, function () { return null; });
    }, function () { manifestP = null; throw ApiError("network"); });
    return manifestP;
  }
  function getGz(url) {
    var ctl = typeof AbortController !== "undefined" ? new AbortController() : null;
    var timer = ctl ? setTimeout(function () { ctl.abort(); }, 30000) : null;
    return fetch(url, { credentials: "omit", signal: ctl && ctl.signal }).then(function (r) {
      if (r.status === 404) throw ApiError("notfound", 404);
      if (!r.ok) throw ApiError("server", r.status);
      return r.arrayBuffer();
    }, function () { throw ApiError("network"); }).then(function (buf) {
      if (timer) clearTimeout(timer);
      var b = new Uint8Array(buf);
      if (b.length > 1 && b[0] === 0x1f && b[1] === 0x8b) {
        if (typeof DecompressionStream === "undefined") throw ApiError("server");
        return new Response(new Blob([buf]).stream().pipeThrough(new DecompressionStream("gzip"))).text();
      }
      return new TextDecoder().decode(b);   // a host that already decoded it (Content-Encoding: gzip)
    }, function (e) { if (timer) clearTimeout(timer); throw e; }).then(function (text) {
      try { return JSON.parse(text); } catch (e) { throw ApiError("server"); }
    });
  }
  function staticFile(file) {
    if (!STATIC) return Promise.reject(ApiError("unconfigured"));
    if (!staticCache[file]) staticCache[file] = staticManifest().then(function (m) {
      if (!m) return getJson(STATIC + file);
      var ds = m.datasets[file.split("/")[0].replace(/\.json$/, "")];
      if (!ds) throw ApiError("notfound", 404);
      return getGz(STATIC + ((m.layout && m.layout.base) || "v1/") + file + ".gz?v=" + encodeURIComponent(ds.version));
    }).catch(function (e) { delete staticCache[file]; throw e; });
    return staticCache[file];
  }
  function normName(s) { return String(s || "").normalize("NFC").replace(/[\u00a0\s]+/g, " ").trim().toLowerCase(); }
  function searchShard(n) { var a = n[0] || "_", b = n[1] || "_"; return (/^[a-z]$/.test(a) ? a : "_") + (/^[a-z]$/.test(b) ? b : "_"); }
  function staticApi(path) {
    var parts = path.split("?"), p = parts[0], qs = new URLSearchParams(parts[1] || ""), m;
    if (p === "health" || p === "worlds") return staticFile(p + ".json");
    if (p === "population") return staticFile("population/overview-" + (qs.get("period") || "30d") + ".json");
    if (p === "population/total") return staticFile("population/total-" + (qs.get("period") || "30d") + ".json");
    if ((m = p.match(/^worlds\/([^/]+)\/population$/))) return staticFile("population/" + m[1] + "-" + (qs.get("period") || "30d") + ".json");
    if ((m = p.match(/^worlds\/(.+)$/))) return staticFile("worlds/" + m[1] + ".json");
    if (p === "rankings") {
      var w = qs.get("world");
      return staticFile("rankings/" + (qs.get("kind") || "xp") + "-" + (qs.get("period") || "day") + (w ? "-" + encodeURIComponent(w) : "") + ".json");
    }
    if (p === "search") {
      var q = qs.get("q") || "", n = normName(q), limit = parseInt(qs.get("limit"), 10) || 20;
      return staticFile("search/" + searchShard(n) + ".json").catch(function (e) { if (e.kind === "notfound") return []; throw e; }).then(function (list) {
        return { data: { query: q, exact: list.filter(function (e) { return e.n === n; }),
          matches: n.length >= 3 ? list.filter(function (e) { return e.n > n && e.n.indexOf(n) === 0; }).slice(0, limit) : [] }, meta: {} };
      });
    }
    if (p === "characters") {
      // The published directory holds one file per world: sorted and filtered here like the API does (whole world list).
      var world = qs.get("world"), offset = 0, lim = parseInt(qs.get("limit"), 10) || 50;
      try { offset = qs.get("cursor") ? JSON.parse(atob(qs.get("cursor")))[0] : 0; } catch (e) { offset = 0; }
      var pick = world ? Promise.resolve(world) : staticFile("worlds.json").then(function (j) { return j.data.length ? j.data[0].name : null; });
      return pick.then(function (wn) {
        if (!wn) return { data: [], meta: { next_cursor: null, total: 0 } };
        return staticFile("directory/" + encodeURIComponent(wn) + ".json").then(function (list) {
          var sk = qs.get("sort") || "name", desc = qs.get("dir") === "desc", voc = qs.get("vocation"), qn = normName(qs.get("q") || "");
          var val = { name: function (c) { return normName(c.name); }, world: function (c) { return c.world; }, vocation: function (c) { return c.vocation; },
            level: function (c) { return c.level; }, last_seen: function (c) { return c.last_seen ? Date.parse(c.last_seen) : null; } }[sk] || function (c) { return normName(c.name); };
          var rows = list.filter(function (c) { return (!voc || c.vocation === voc) && (!qn || normName(c.name).indexOf(qn) === 0); }).map(function (c, i) { return { c: c, i: i }; });
          rows.sort(function (a, b) {
            var x = val(a.c), y = val(b.c);
            if (x == null || y == null) return x == null && y == null ? (normName(a.c.name) < normName(b.c.name) ? -1 : 1) : x == null ? 1 : -1;
            var d = typeof x === "number" ? x - y : collator.compare(x, y);
            if (!d && sk !== "name") d = collator.compare(normName(a.c.name), normName(b.c.name));
            return (desc ? -d : d) || (a.c.id < b.c.id ? (desc ? 1 : -1) : (desc ? -1 : 1));
          });
          var out = rows.slice(offset, offset + lim).map(function (x) { return x.c; });
          return { data: out, meta: { total: rows.length, sort: sk, dir: desc ? "desc" : "asc", world: wn, next_cursor: offset + lim < rows.length ? btoa(JSON.stringify([offset + lim])) : null } };
        });
      });
    }
    if ((m = p.match(/^characters\/([0-9a-f-]{36})(?:\/(\w+))?$/))) {
      var id = m[1], sub = m[2];
      return staticFile("characters/" + id.slice(0, 2) + ".json").then(function (shard) {
        var b = shard[id];
        if (!b) throw ApiError("notpublished", 404);   // in the directory (search), but its record is served by the API only
        if (!sub) return { data: b.profile, meta: {} };
        if (sub === "sessions") return { data: { id: id, sessions: [], unavailable: true }, meta: {} };
        // Deaths and houses are left out of a bundle when there are none.
        if (sub === "deaths") return { data: { id: id, deaths: b.deaths || [] }, meta: {} };
        if (sub === "houses") return { data: b.houses || { id: id, current: [], profile: [] }, meta: {} };
        if (b[sub]) return { data: b[sub], meta: {} };
        throw ApiError("notfound", 404);
      });
    }
    // Guilds: the directory (filtered, sorted and paged here, like the API does), guild shards, rankings, progress.
    // Deaths (the latest 100 per world and overall) and every world's houses (a house's history is served by the API only).
    if (p === "deaths") {
      // The published file holds the newest deaths only (the full archive is served by the API): filtered and paged here.
      return staticFile("deaths/" + (qs.get("world") ? encodeURIComponent(qs.get("world")) : "_all") + ".json").then(function (j) {
        var lo = parseInt(qs.get("min_level"), 10), hi = parseInt(qs.get("max_level"), 10), k = normName(qs.get("killer") || ""), fr = qs.get("from"), to = qs.get("to");
        var list = j.data.filter(function (d) {
          return (!fr || d.at.slice(0, 10) >= fr) && (!to || d.at.slice(0, 10) <= to) && (isNaN(lo) || d.level >= lo) && (isNaN(hi) || d.level <= hi) &&
            (!k || (d.killers || []).concat(d.assists || []).some(function (x) { return normName(x.name).indexOf(k) >= 0; }));
        });
        if (qs.get("order") === "asc") list = list.slice().reverse();
        var off = 0, lim = parseInt(qs.get("limit"), 10) || 50;
        try { off = qs.get("cursor") ? JSON.parse(atob(qs.get("cursor")))[0] : 0; } catch (e) { off = 0; }
        var meta = {}; Object.keys(j.meta || {}).forEach(function (x) { meta[x] = j.meta[x]; });
        meta.total = list.length; meta.static_newest_only = true;
        meta.next_cursor = off + lim < list.length ? btoa(JSON.stringify([off + lim])) : null;
        return { data: list.slice(off, off + lim), meta: meta };
      });
    }
    if (p === "houses") return staticFile("houses/" + encodeURIComponent(qs.get("world") || "") + ".json");
    if ((m = p.match(/^houses\/([^/]+)\/(\d+)$/))) {
      var hid = +m[2];
      return staticFile("houses/" + m[1] + ".json").then(function (j) {
        var x = j.data.filter(function (y) { return y.house_id === hid; })[0];
        if (!x) throw ApiError("notfound", 404);
        return { data: { house_id: x.house_id, world: decodeURIComponent(m[1]), name: x.name, town: x.town, kind: x.kind, size: x.size, rent: x.rent, beds: x.beds, status: x.status,
          owner: x.owner ? x.owner.name : null, paid_until: x.paid_until, history: [] }, meta: j.meta };
      });
    }
    if (p === "guild-discovery") return staticFile("guild-discovery.json");
    if (p === "guild-rankings") {
      var gw = qs.get("world");
      return staticFile("guild-rankings/" + (qs.get("kind") || "oldest") + ".json").then(function (j) {
        return { data: j.data.filter(function (x) { return !gw || x.guild.world === gw; }), meta: j.meta };
      });
    }
    if (p === "guilds") {
      return staticFile("guilds/index.json").then(function (j) {
        var q = normName(qs.get("q") || ""), w = qs.get("world"), st = qs.get("state"), sort = qs.get("sort") || "name", lim = parseInt(qs.get("limit"), 10) || 25;
        var off = 0; try { off = qs.get("cursor") ? JSON.parse(atob(qs.get("cursor")))[0] : 0; } catch (e) { off = 0; }
        var list = j.data.filter(function (g) {
          return (!w || g.world === w) && (!st || g.state === st) && (!q || (g.names || [g.name]).some(function (n) { return normName(n).indexOf(q) === 0; }));
        });
        var key = { name: function (g) { return normName(g.name); }, founded: function (g) { return g.founded; }, age: function (g) { return g.founded; }, members: function (g) { return g.members; },
          discovered: function (g) { return g.first_discovered; }, updated: function (g) { return g.profile_updated; } }[sort] || function (g) { return normName(g.name); };
        var desc = ["members", "discovered", "updated"].indexOf(sort) >= 0 ? qs.get("order") !== "asc" : qs.get("order") === "desc";
        if (sort === "age") desc = !desc;
        list.sort(function (a, b) {
          var x = key(a), y = key(b);
          if (x == null && y != null) return 1; if (y == null && x != null) return -1;
          var c = x < y ? -1 : x > y ? 1 : 0;
          return (desc ? -c : c) || (normName(a.name) < normName(b.name) ? -1 : 1);
        });
        var page = list.slice(off, off + lim);
        return { data: page, meta: { total: list.length, next_cursor: off + lim < list.length ? btoa(JSON.stringify([off + lim])) : null } };
      });
    }
    if ((m = p.match(/^guilds\/([0-9a-f-]{36})(?:\/(\w+))?$/))) {
      var gid = m[1], gsub = m[2];
      return staticFile("guilds/" + gid.slice(0, 2) + ".json").then(function (shard) {
        var b = shard[gid];
        if (!b) throw ApiError("notfound", 404);
        if (!gsub) return { data: b.profile, meta: {} };
        if (gsub === "members") {
          var s = qs.get("status") || "current", rows = b.members[s] || [];
          return { data: rows, meta: { total: s === "former" ? b.members.former_total : rows.length, next_cursor: null } };
        }
        if (gsub === "timeline") return { data: b.timeline, meta: { next_cursor: null } };
        if (gsub === "history") return { data: b.history, meta: { static_period: "90d" } };
        throw ApiError("notfound", 404);
      });
    }
    // Kill statistics and boosted history (killstats/..., boosted/..., history-status.json). The static mirror keeps the
    // datasets small: the latest period (all worlds: every creature; each world: its 100 most killed), trends, 30 days of
    // all-world history per creature, and the complete boosted lists. Older periods and per-world history need the live API.
    if (p === "history-status") return staticFile("history-status.json");
    if (p === "killstats/summary") return staticFile("killstats/summary.json");
    if (p === "killstats/races") {
      return staticFile("killstats/races.json").then(function (j) {
        var q = normName(qs.get("q") || ""), lim = parseInt(qs.get("limit"), 10) || 25;
        return { data: j.data.filter(function (r) { return !q || normName(r.race).indexOf(q) >= 0; }).slice(0, lim), meta: {} };
      });
    }
    if (p === "killstats/trends") return staticFile("killstats/trends/" + (qs.get("world") ? encodeURIComponent(qs.get("world")) : "_all") + ".json").then(function (j) { return j[qs.get("days") || "7"] || j["7"]; });
    if (p === "killstats") {
      return staticFile("killstats/latest/" + (qs.get("world") ? encodeURIComponent(qs.get("world")) : "_all") + ".json").then(function (j) {
        if (qs.get("date") && j.meta.period && qs.get("date") !== j.meta.period.day) throw ApiError("staticonly", 404);
        var sortKey = { killed: "day_killed", players_killed: "day_players_killed", week_killed: "week_killed", week_players_killed: "week_players_killed" }[qs.get("sort") || "killed"] || "day_killed";
        var q = normName(qs.get("q") || ""), lim = parseInt(qs.get("limit"), 10) || 25, off = 0;
        try { off = qs.get("cursor") ? JSON.parse(atob(qs.get("cursor")))[0] : 0; } catch (e) { off = 0; }
        var ranked = j.data.slice().sort(function (a, b) { return (b[sortKey] - a[sortKey]) || (a.race < b.race ? -1 : 1); }).map(function (r, i) { var c = {}; Object.keys(r).forEach(function (k) { c[k] = r[k]; }); c.rank = i + 1; return c; });
        var list = q ? ranked.filter(function (r) { return normName(r.race).indexOf(q) >= 0; }) : ranked;
        if (qs.get("order") === "asc") list = list.slice().reverse();
        var meta = {}; Object.keys(j.meta).forEach(function (k) { meta[k] = j.meta[k]; });
        meta.total = list.length; meta.next_cursor = off + lim < list.length ? btoa(JSON.stringify([off + lim])) : null;
        return { data: list.slice(off, off + lim), meta: meta };
      });
    }
    if ((m = p.match(/^killstats\/creatures\/(.+)$/))) {
      var race = decodeURIComponent(m[1]), rn = normName(race);
      if (qs.get("world") || (qs.get("period") && qs.get("period") !== "30d")) return Promise.reject(ApiError("staticonly", 404));
      return staticFile("killstats/creatures/" + (/^[a-z]$/.test(rn[0] || "") ? rn[0] : "_") + ".json").then(function (shard) {
        var key = Object.keys(shard).filter(function (k) { return normName(k) === rn; })[0];
        if (!key) throw ApiError("notfound", 404);
        return shard[key];
      });
    }
    if ((m = p.match(/^boosted(?:\/(stats|creature|boss))?(?:\/(.+))?$/))) {
      var kind = m[1] === "creature" || m[1] === "boss" ? m[1] : qs.get("kind") === "boss" ? "boss" : "creature";
      return staticFile("boosted/" + kind + ".json").then(function (j) {
        var q2 = normName(qs.get("q") || ""), lim2 = parseInt(qs.get("limit"), 10) || 25, off2 = 0;
        try { off2 = qs.get("cursor") ? JSON.parse(atob(qs.get("cursor")))[0] : 0; } catch (e) { off2 = 0; }
        var page2 = function (list) { return { data: list.slice(off2, off2 + lim2), next: off2 + lim2 < list.length ? btoa(JSON.stringify([off2 + lim2])) : null }; };
        if (m[1] === "stats") {
          var ss = qs.get("sort") || "count", so = qs.get("order") || (ss === "name" ? "asc" : "desc");
          var key2 = { count: function (e) { return e.count; }, last: function (e) { return e.last; }, name: function (e) { return normName(e.name); }, interval: function (e) { return e.avg_interval_days == null ? -1 : e.avg_interval_days; }, since: function (e) { return e.days_since_last; } }[ss];
          var st = j.stats.filter(function (e) { return !q2 || normName(e.name).indexOf(q2) >= 0; }).sort(function (a, b) { var x = key2(a), y = key2(b), c = x < y ? -1 : x > y ? 1 : 0; return (so === "asc" ? c : -c) || (normName(a.name) < normName(b.name) ? -1 : 1); });
          var pg = page2(st);
          return { data: pg.data, meta: { kind: kind, total: st.length, next_cursor: pg.next, coverage: j.coverage, generated_at: j.generated_at } };
        }
        if (m[2]) {
          var nn = normName(decodeURIComponent(m[2]));
          var ap = j.data.filter(function (r) { return normName(r.name) === nn; });
          if (!ap.length) throw ApiError("notfound", 404);
          var perYear = {}; ap.forEach(function (r) { perYear[r.day.slice(0, 4)] = (perYear[r.day.slice(0, 4)] || 0) + 1; });
          return { data: { kind: kind, name: ap[ap.length - 1].name, appearances: ap, per_year: perYear, stats: j.stats.filter(function (e) { return normName(e.name) === nn; })[0] }, meta: { coverage: j.coverage } };
        }
        var from = qs.get("from"), to = qs.get("to");
        var rows = j.data.filter(function (r) { return (!from || r.day >= from) && (!to || r.day <= to) && (!q2 || normName(r.name).indexOf(q2) >= 0); });
        if (qs.get("order") !== "asc") rows = rows.slice().reverse();
        var pg2 = page2(rows);
        return { data: pg2.data, meta: { kind: kind, total: rows.length, next_cursor: pg2.next, coverage: j.coverage, generated_at: j.generated_at } };
      });
    }
    return Promise.reject(ApiError("notfound", 404));
  }

  // ---------------------------------------------------------------- freshness: a visible notice when collection has stopped
  var STALE_AFTER = 30 * 60000;
  function freshness() {
    return api("health").then(function (j) {
      var last = j && j.data && j.data.last_usable_roster_poll;
      if (!last || Date.now() - new Date(last).getTime() <= STALE_AFTER) return null;
      return h("p", { class: "notice trk-stale", role: "status", text: t("trk.staleNotice", { time: when(last) }) });
    }, function () { return null; });
  }

  // ---------------------------------------------------------------- states
  function loading() {
    var box = h("div", { class: "loading", role: "status" }, h("span", { class: "sr-only", text: t("js.loading") }));
    for (var i = 0; i < 5; i++) box.appendChild(h("div", { class: "skeleton", "aria-hidden": "true", style: "--w:" + (55 + (i * 37) % 40) + "%" }));
    return box;
  }
  function errorBox(e, retry) {
    var kind = e && e.kind || "network";
    var msg = { staticonly: "trk.errStaticOnly", unconfigured: "trk.errUnconfigured", notfound: "trk.errNotFound", notpublished: "trk.errNotPublished", invalid: "trk.errInvalid", ratelimit: "trk.errRateLimit", server: "trk.errServer", network: "trk.errNetwork" }[kind] || "trk.errNetwork";
    return h("div", { class: "notice notice-error", role: "alert" },
      h("p", { class: "notice-title", text: t(kind === "notfound" || kind === "notpublished" || kind === "staticonly" ? "trk.errNotFoundTitle" : "trk.errTitle") }),
      h("p", { text: t(msg) }),
      retry && kind !== "notfound" && kind !== "notpublished" && kind !== "invalid" && kind !== "unconfigured" && kind !== "staticonly" ? h("button", { type: "button", class: "btn btn-small", onclick: retry, text: t("js.retry") }) : null);
  }
  function empty(text) { return h("p", { class: "notice notice-empty", text: text }); }
  function sourceLine(meta) {
    return h("p", { class: "source-line" }, t("trk.sourceLine") + " ",
      h("a", { href: "https://tibiadata.com/", target: "_blank", rel: "noopener noreferrer" }, "TibiaData", h("span", { class: "sr-only", text: " " + t("js.newTab") })),
      meta && meta.generated_at ? " · " + t("trk.generated", { time: when(meta.generated_at) }) : "");
  }
  function section(title, body, note) {
    return h("section", { class: "data-section" }, h("h2", { text: title }), note ? h("p", { class: "field-hint", text: note }) : null, body);
  }
  function badge(state) {
    var cls = { verified: "trk-badge-ok", high_confidence: "trk-badge-ok", ok: "trk-badge-ok", complete: "trk-badge-ok", online: "trk-badge-ok",
      candidate: "trk-badge-warn", ambiguous: "trk-badge-warn", warning: "trk-badge-warn", running: "trk-badge-warn", incomplete: "trk-badge-warn", stale: "trk-badge-warn",
      partial: "trk-badge-warn", guild_active: "trk-badge-ok", guild_formation: "trk-badge-warn", guild_unknown: "trk-badge-warn", guild_unavailable: "trk-badge-bad", pop_good: "trk-badge-ok", pop_limited: "trk-badge-warn", pop_insufficient: "trk-badge-warn", rejected: "trk-badge-bad", degraded: "trk-badge-bad", failed: "trk-badge-bad", inconsistent: "trk-badge-bad", critical: "trk-badge-bad" }[state] || "trk-badge-muted";
    return h("span", { class: "badge " + cls, text: t("trk.state." + state) === "trk.state." + state ? state : t("trk.state." + state) });
  }

  // ---------------------------------------------------------------- freshness of one value: current, recent or stale
  // Current: within the collection's normal rhythm (roster polls every 5 minutes); recent: within 6 hours; stale: older.
  function freshState(iso, currentS, recentS) {
    if (!iso) return "unavailable";
    var age = (Date.now() - Date.parse(iso)) / 1000;
    return age <= (currentS || 900) ? "current" : age <= (recentS || 6 * 3600) ? "recent" : "stale";
  }
  function freshText(iso, currentS, recentS) {
    var st = freshState(iso, currentS, recentS);
    if (st === "unavailable") return h("span", { class: "trk-muted", text: t("trk.fresh.unavailable") });
    return h("span", { class: "trk-fresh" }, h("time", { datetime: iso, text: when(iso) }), " ",
      h("span", { class: "badge " + (st === "current" ? "trk-badge-ok" : st === "recent" ? "trk-badge-muted" : "trk-badge-warn"), text: t("trk.fresh." + st) }));
  }

  /** Table; columns: {label, get(row) -> node|text, num}. First column is a row header. Stacks into cards on phones. */
  function table(cols, rows, caption) {
    var thead = h("thead", null, h("tr", null, cols.map(function (c) { return h("th", { scope: "col", class: c.num ? "num" : null, text: c.label }); })));
    var tbody = h("tbody", null, rows.length ? rows.map(function (r) {
      return h("tr", null, cols.map(function (c, i) {
        var v = c.get(r);
        return h(i === 0 ? "th" : "td", { scope: i === 0 ? "row" : null, class: c.num ? "num" : null, "data-label": c.label }, v == null || v === "" ? "–" : v);
      }));
    }) : h("tr", null, h("td", { class: "empty-row", colspan: String(cols.length), text: t("js.empty") })));
    return h("div", { class: "table-scroll" }, h("table", { class: "data-table" }, caption ? h("caption", { class: "sr-only", text: caption }) : null, thead, tbody));
  }

  // ---------------------------------------------------------------- sortable tables (the same look and behaviour as the data pages)
  // Columns with a `key` are sortable. Two modes, one interaction:
  //   - server: { key, dir, go(key, dir) } - the list is long (the directory): the API sorts the whole matching dataset and
  //     the page reloads with the new order (shareable URL);
  //   - local:  { key, dir } with every row present (e.g. the 90 worlds) - sorted here, stable, empty values last.
  // Headers are buttons with aria-sort; phones (rows shown as cards) get the same choice as a select + direction button.
  function sortIcon(dir) { var s = icon(dir > 0 ? "arrow-up" : dir < 0 ? "arrow-down" : "arrow-up-down"); s.setAttribute("class", "ic sort-icon"); return s; }
  function announce(text) { var live = document.getElementById("live-status"); if (live) { live.textContent = ""; setTimeout(function () { live.textContent = text; }, 30); } }
  var collator = new Intl.Collator(LOCALE, { numeric: true, sensitivity: "base" });
  function sortValue(c, r) { var v = c.value ? c.value(r) : null; return v === "" || (typeof v === "number" && isNaN(v)) ? null : v; }
  function compareBy(c, dir) {
    return function (a, b) {
      var x = sortValue(c, a.r), y = sortValue(c, b.r);
      if (x == null || y == null) return x == null && y == null ? a.i - b.i : x == null ? 1 : -1;   // empty last in both directions
      var d = typeof x === "number" && typeof y === "number" ? x - y : collator.compare(String(x), String(y));
      return d ? d * dir : a.i - b.i;   // stable
    };
  }
  function sortTable(cols, rows, caption, opts) {
    var dir = opts.dir === "desc" ? -1 : 1, key = opts.key;
    var active = cols.filter(function (c) { return c.key === key; })[0];
    var list = rows;
    if (!opts.server && active) list = rows.map(function (r, i) { return { r: r, i: i }; }).sort(compareBy(active, dir)).map(function (x) { return x.r; });
    function change(c, d) {
      announce(t(d > 0 ? "js.sortedAsc" : "js.sortedDesc", { column: c.label }));
      if (opts.server) opts.go(c.key, d > 0 ? "asc" : "desc");
      else { var fresh = sortTable(cols, rows, caption, { key: c.key, dir: d > 0 ? "asc" : "desc", onChange: opts.onChange }); box.parentNode.replaceChild(fresh, box); if (opts.onChange) opts.onChange(c.key, d > 0 ? "asc" : "desc"); var b = fresh.querySelector("th.sorted .sort"); if (b) b.focus(); }
    }
    var firstDir = function (c) { return c.firstDir === "desc" ? -1 : 1; };
    var thead = h("thead", null, h("tr", null, cols.map(function (c) {
      var on = !!(c.key && c.key === key);
      var th = h("th", { scope: "col", class: (c.num ? "num " : "") + (on ? "sorted" : ""), "aria-sort": c.key ? (on ? (dir > 0 ? "ascending" : "descending") : "none") : null });
      if (!c.key) th.textContent = c.label;
      else th.appendChild(h("button", { type: "button", class: "sort", title: t("js.sortBy", { column: c.label }), onclick: function () { change(c, on ? -dir : firstDir(c)); } },
        h("span", { text: c.label }), sortIcon(on ? dir : 0)));
      return th;
    })));
    var tbody = h("tbody", null, list.length ? list.map(function (r) {
      return h("tr", null, cols.map(function (c, i) {
        var v = c.get(r);
        return h(i === 0 ? "th" : "td", { scope: i === 0 ? "row" : null, class: c.num ? "num" : null, "data-label": c.label }, v == null || v === "" ? "–" : v);
      }));
    }) : h("tr", null, h("td", { class: "empty-row", colspan: String(cols.length), text: opts.empty || t("js.empty") })));
    var sortable = cols.filter(function (c) { return c.key; });
    var sel = h("select", { class: "input", "aria-label": t("js.sortByLabel"), onchange: function () { var c = sortable[+sel.value]; change(c, firstDir(c)); } },
      sortable.map(function (c, i) { return h("option", { value: String(i), selected: c.key === key ? true : null, text: c.label }); }));
    var dirBtn = h("button", { type: "button", class: "btn btn-small", disabled: active ? null : true, onclick: function () { if (active) change(active, -dir); } },
      sortIcon(active ? dir : 0), h("span", { text: t(dir > 0 ? "js.ascending" : "js.descending") }));
    var box = h("div", { class: "trk-sorted" },
      h("div", { class: "table-sortbar" }, h("label", null, h("span", { class: "field-label", text: t("js.sortByLabel") }), sel), dirBtn),
      h("div", { class: "table-scroll" }, h("table", { class: "data-table" }, caption ? h("caption", { class: "sr-only", text: caption + (active ? " – " + t(dir > 0 ? "js.sortedAsc" : "js.sortedDesc", { column: active.label }) : "") }) : null, thead, tbody)));
    return box;
  }

  // ---------------------------------------------------------------- pages of a long list (keyset cursors)
  // The API pages with cursors (no page jumps: page 10,000 costs what page 1 costs). The cursors of the pages already
  // visited are remembered for this tab, so Previous works and the page number is known; a shared link with a cursor
  // starts a fresh trail (First instead of Previous). Sort and filters are part of every link, so they are kept.
  function trailKey(sig) { return "trk-trail:" + sig; }
  function readTrail(sig) { try { return JSON.parse(sessionStorage.getItem(trailKey(sig)) || "[]"); } catch (e) { return []; } }
  function writeTrail(sig, list) { try { sessionStorage.setItem(trailKey(sig), JSON.stringify(list.slice(-500))); } catch (e) { /* storage blocked: Previous falls back to First */ } }
  /** sig: the list's filters and order; cursor: this page's cursor (null on page 1); href(cursor): the link of a page. */
  function pager(sig, cursor, nextCursor, href, info) {
    var trail = readTrail(sig), lost = false;
    if (!cursor) trail = [];
    else {
      var at = trail.indexOf(cursor);
      if (at >= 0) trail = trail.slice(0, at + 1);
      else { trail = []; lost = true; }   // a shared link or another tab: the page's position is unknown
    }
    writeTrail(sig, trail);
    var pageNo = lost ? null : trail.length + 1;
    var pos = pageNo == null ? "" : info && info.total != null && info.size
      ? t("trk.pageOf", { page: num(pageNo), pages: num(Math.max(1, Math.ceil(info.total / info.size))) }) : t("trk.pageN", { page: num(pageNo) });
    return { page: pageNo, node: h("nav", { class: "trk-pager", "aria-label": t("trk.pagerLabel") },
      cursor ? h("a", { class: "btn btn-small", href: href(null), text: t("trk.firstPage") }) : null,
      cursor && !lost ? h("a", { class: "btn btn-small", href: href(trail.length >= 2 ? trail[trail.length - 2] : null), rel: "prev", text: t("trk.prevPage") }) : null,
      pos ? h("span", { class: "trk-pager-pos", text: pos }) : null,
      nextCursor ? h("a", { class: "btn btn-small", href: href(nextCursor), rel: "next", text: t("trk.nextPage"),
        onclick: function () { writeTrail(sig, (lost ? [] : trail).concat(lost ? [] : [nextCursor])); } }) : null) };
  }
  function countLine(total, shown, page, size, extra) {
    if (total == null) return null;
    var from = total ? (page - 1) * size + 1 : 0, to = Math.min(total, (page - 1) * size + shown);
    return h("p", { class: "trk-count", role: "status" }, t("trk.showingOf", { from: num(from), to: num(to), total: num(total) }), extra ? " · " + extra : "");
  }

  // ---------------------------------------------------------------- charts
  // One chart engine for every tracker chart (2026-12-02). The SVG is drawn at the width it is shown at (redrawn when that
  // width changes), so text is never stretched or cropped; axes use rounded steps; days or polls without usable data
  // are hatched bands, never zero; hovering or the arrow keys show the exact value of a slot.
  //   barChart(points, opts): points [{label, title?, value, value2?, gap?, mark?}] - value2: an upper bound drawn
  //     lighter behind the bar (activity); negative values go below the zero line (net XP change).
  //   lineChart(points, opts): points [{label, title?, value}] - value null: no data (the line breaks).
  //   opts: {label (text alternative), tick(v) (axis text), fmt(v)? (tooltip text, default tick), invert? (smaller
  //     values on top: ranks), unit2? (tooltip label of value2), time? (line charts of irregular readings, below)}
  //   opts.time {step?, maxGap?, utc?} (2026-12-10): the x axis is time, not one slot per point. Each point needs ms (its
  //     time); points without ms are left out. step: the usual time between readings (default: the median); maxGap: a longer
  //     stretch without readings breaks the line and is a hatched "no data" band as wide as the time it lasted (default
  //     2.5 steps); utc: axis labels in UTC (day and week averages) instead of local time. Axis labels fall on round times.
  var chartId = 0;
  var MIN_MS = 60000, HOUR_MS = 3600000, DAY_MS = 86400000;
  var TIME_STEPS = [5 * MIN_MS, 10 * MIN_MS, 15 * MIN_MS, 30 * MIN_MS, HOUR_MS, 2 * HOUR_MS, 3 * HOUR_MS, 6 * HOUR_MS, 12 * HOUR_MS,
    DAY_MS, 2 * DAY_MS, 7 * DAY_MS, 14 * DAY_MS, "1m", "3m", "6m", "12m"];
  function medianStep(points) {
    var d = [];
    for (var i = 1; i < points.length; i++) if (points[i].ms > points[i - 1].ms) d.push(points[i].ms - points[i - 1].ms);
    d.sort(function (a, b) { return a - b; });
    return d.length ? d[Math.floor(d.length / 2)] : HOUR_MS;
  }
  /** Round times between t0 and t1 for an axis room px wide: [{ms, text}]. Local time unless utc. */
  function timeTicks(t0, t1, room, utc) {
    var span = t1 - t0, count = Math.max(2, Math.floor(room / 74)), step = TIME_STEPS[TIME_STEPS.length - 1];
    for (var i = 0; i < TIME_STEPS.length; i++) {
      var s = TIME_STEPS[i], ms = typeof s === "string" ? parseInt(s, 10) * 30.44 * DAY_MS : s;
      if (span / ms <= count) { step = s; break; }
    }
    var tz = utc ? "UTC" : undefined, out = [];
    var f = function (o) { return new Intl.DateTimeFormat(LOCALE, Object.assign({ timeZone: tz }, o)); };
    var fHour = f({ hour: "numeric", minute: "2-digit" }), fDay = f({ day: "numeric", month: "short" }), fMonth = f({ month: "short" }), fMonthYear = f({ month: "short", year: "numeric" }), fYear = f({ year: "numeric" });
    var d0 = new Date(t0), part = function (d, k) { return utc ? d["getUTC" + k]() : d["get" + k](); };
    var mk = function (y, mo, da, hh) { return utc ? Date.UTC(y, mo, da, hh || 0) : new Date(y, mo, da, hh || 0).getTime(); };
    if (typeof step === "string") {
      var months = parseInt(step, 10), y = part(d0, "FullYear"), mo = part(d0, "Month");
      mo = Math.ceil((mo + (part(d0, "Date") > 1 || part(d0, "Hours") ? 1 : 0)) / months) * months;
      for (var m = mk(y, mo, 1); m <= t1; mo += months, m = mk(y, mo, 1)) {
        var dm = new Date(m), first = part(dm, "Month") === 0;
        out.push({ ms: m, text: months >= 12 ? fYear.format(dm) : first || !out.length ? fMonthYear.format(dm) : fMonth.format(dm) });
      }
      return out;
    }
    // Fixed steps: counted from midnight of the first day, so ticks land on whole hours and days; a tick at midnight shows the date.
    var base = mk(part(d0, "FullYear"), part(d0, "Month"), part(d0, "Date"));
    for (var k = base + Math.ceil((t0 - base) / step) * step; k <= t1; k += step) {
      var dk = new Date(k), midnight = part(dk, "Hours") === 0 && part(dk, "Minutes") === 0;
      if (step >= DAY_MS && !midnight) continue;   // a daylight saving change moved it: skip rather than label a non-midnight
      out.push({ ms: k, text: step >= DAY_MS || midnight ? fDay.format(dk) : fHour.format(dk) });
    }
    return out;
  }
  function niceStep(span, count) {
    var raw = span / Math.max(1, count), mag = Math.pow(10, Math.floor(Math.log(raw) / Math.LN10)), n = raw / mag;
    return (n <= 1 ? 1 : n <= 2 ? 2 : n <= 2.5 ? 2.5 : n <= 5 ? 5 : 10) * mag;
  }
  function niceScale(lo, hi, count, integers) {
    if (!(isFinite(lo) && isFinite(hi))) { lo = 0; hi = 1; }
    if (lo === hi) { var d = Math.abs(lo) * 0.05 || 1; lo -= d; hi += d; }
    var step = niceStep(hi - lo, count);
    if (integers) step = Math.max(1, Math.round(step));
    var a = Math.floor(lo / step) * step, b = Math.ceil(hi / step) * step, ticks = [];
    for (var v = a; v <= b + step / 2; v += step) ticks.push(Math.round(v * 1e6) / 1e6);
    return { lo: a, hi: b, ticks: ticks };
  }
  function textW(s) { return String(s).length * 6.4 + 2; }
  function chartFrame(kind, points, opts) {
    var box = h("div", { class: "trk-chart-box" });
    var tip = h("div", { class: "trk-tip", hidden: true });
    var current = drawChart(kind, points, opts, 640, box, tip);
    box.appendChild(current);
    box.appendChild(tip);
    if (window.ResizeObserver) {
      var lastW = 640;
      new ResizeObserver(function (entries) {
        var w = Math.round(entries[0].contentRect.width);
        if (w < 120 || Math.abs(w - lastW) < 4) return;
        lastW = w;
        var next = drawChart(kind, points, opts, w, box, tip);
        box.replaceChild(next, current);
        current = next;
      }).observe(box);
    }
    return box;
  }
  function barChart(points, opts) { return chartFrame("bar", points, opts); }
  function lineChart(points, opts) { return chartFrame("line", points, opts); }

  function drawChart(kind, points, opts, W, box, tip) {
    var tm = kind === "line" && opts.time ? opts.time : null, tStep = 0, tGap = 0;
    if (tm) {
      points = points.filter(function (p) { return p.ms != null && isFinite(p.ms); });
      tStep = tm.step || medianStep(points);
      tGap = tm.maxGap || tStep * 2.5;
    }
    var H = W < 520 ? 210 : 250, id = "trk-c" + (++chartId), n = Math.max(1, points.length);
    var fmt = opts.fmt || opts.tick, isBar = kind === "bar";
    var known = points.filter(function (p) { return isBar ? !p.gap : p.value != null; });
    var vals = [];
    known.forEach(function (p) { vals.push(p.value || 0); if (p.value2 != null) vals.push(p.value2); });
    var integers = vals.every(function (v) { return Math.round(v) === v; });
    var lo = vals.length ? Math.min.apply(null, vals) : 0, hi = vals.length ? Math.max.apply(null, vals) : 1;
    if (isBar) { lo = Math.min(0, lo); hi = Math.max(0, hi); if (hi === lo) hi = 1; }
    else { var pad = (hi - lo) * 0.08; lo -= pad; hi += pad; }
    var sc = niceScale(lo, hi, W < 520 ? 3 : 4, integers);
    if (!isBar && vals.length && Math.min.apply(null, vals) >= 0 && sc.lo < 0) { sc = niceScale(0, hi, W < 520 ? 3 : 4, integers); }
    var labels = sc.ticks.map(function (v) { return opts.tick(v); });
    var P = { l: Math.max(34, Math.max.apply(null, labels.map(textW)) + 12), r: 14, t: 14, b: 30 };
    var PW = W - P.l - P.r, PH = H - P.t - P.b, slot = PW / n, inv = !!opts.invert;
    var y = function (v) { var f = (v - sc.lo) / ((sc.hi - sc.lo) || 1); return P.t + PH * (inv ? f : 1 - f); };
    // time mode: the axis runs from half a step before the first reading to half a step after the last
    var t0 = tm && points.length ? points[0].ms - tStep / 2 : 0, t1 = tm && points.length ? points[points.length - 1].ms + tStep / 2 : 1;
    if (t1 <= t0) t1 = t0 + 1;
    var xt = function (ms) { return P.l + (ms - t0) / (t1 - t0) * PW; };
    var cx = tm ? function (i) { return xt(points[i].ms); } : function (i) { return P.l + (i + 0.5) * slot; };
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "trk-chart trk-chart-" + kind, role: "img", "aria-label": opts.label, tabindex: "0" });
    var defs = svgEl("defs");
    var pat = svgEl("pattern", { id: id + "-h", width: "8", height: "8", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    pat.appendChild(svgEl("rect", { width: "8", height: "8", class: "trk-gap-bg" }));
    pat.appendChild(svgEl("line", { x1: "0", y1: "0", x2: "0", y2: "8", class: "trk-gap-line" }));
    var grad = svgEl("linearGradient", { id: id + "-g", x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.appendChild(svgEl("stop", { offset: "0%", class: "trk-area-top" }));
    grad.appendChild(svgEl("stop", { offset: "100%", class: "trk-area-bottom" }));
    defs.appendChild(pat); defs.appendChild(grad); svg.appendChild(defs);
    // Grid and value axis.
    sc.ticks.forEach(function (v, i) {
      svg.appendChild(svgEl("line", { x1: P.l, x2: W - P.r, y1: y(v), y2: y(v), class: v === 0 && isBar ? "trk-axis" : "trk-grid" }));
      var tx = svgEl("text", { x: P.l - 8, y: y(v) + 4, class: "trk-tick", "text-anchor": "end" }); tx.textContent = labels[i]; svg.appendChild(tx);
    });
    // Gaps: one band per slot for bars (each day says it has no data), merged runs for lines; long runs say so.
    var runs = [], run = null;
    if (tm) {
      // time mode: readings without data and stretches without readings, each as wide as the time it covers
      var bands = [];
      points.forEach(function (p, i) {
        if (p.value == null) bands.push([p.ms - tStep / 2, p.ms + tStep / 2]);
        if (i && p.ms - points[i - 1].ms > tGap) bands.push([points[i - 1].ms + tStep / 2, p.ms - tStep / 2]);
      });
      bands.sort(function (a, b) { return a[0] - b[0]; });
      var merged = [];
      bands.forEach(function (b) { var last = merged[merged.length - 1]; if (last && b[0] <= last[1] + 1) last[1] = Math.max(last[1], b[1]); else merged.push(b.slice()); });
      merged.forEach(function (b) {
        var xa = Math.max(P.l, xt(b[0])), xb = Math.min(W - P.r, xt(b[1]));
        if (xb - xa < 0.5) return;
        svg.appendChild(svgEl("rect", { x: xa, y: P.t, width: xb - xa, height: PH, fill: "url(#" + id + "-h)", class: "trk-gap" }));
        if (xb - xa >= 96) { var gl = svgEl("text", { x: (xa + xb) / 2, y: P.t + PH / 2 + 4, class: "trk-gap-label", "text-anchor": "middle" }); gl.textContent = t("trk.chartNoData"); svg.appendChild(gl); }
      });
    } else points.forEach(function (p, i) {
      var g = isBar ? !!p.gap : p.value == null;
      if (g) { if (run && run.b === i - 1) run.b = i; else { run = { a: i, b: i }; runs.push(run); } }
    });
    if (tm) { /* drawn above */ } else if (isBar) points.forEach(function (p, i) { if (p.gap) svg.appendChild(svgEl("rect", { x: P.l + i * slot, y: P.t, width: Math.max(1, slot), height: PH, fill: "url(#" + id + "-h)", class: "trk-gap" })); });
    else runs.forEach(function (r) { svg.appendChild(svgEl("rect", { x: P.l + r.a * slot, y: P.t, width: (r.b - r.a + 1) * slot, height: PH, fill: "url(#" + id + "-h)", class: "trk-gap" })); });
    runs.forEach(function (r) {
      var w = (r.b - r.a + 1) * slot;
      if (w < 96) return;
      var tl = svgEl("text", { x: P.l + (r.a + (r.b - r.a + 1) / 2) * slot, y: P.t + PH / 2 + 4, class: "trk-gap-label", "text-anchor": "middle" });
      tl.textContent = t("trk.chartNoData"); svg.appendChild(tl);
    });
    if (isBar) {
      var bw = Math.max(1, Math.min(slot * 0.68, 46)), rx = Math.min(4, bw / 4), zero = y(0);
      points.forEach(function (p, i) {
        if (p.gap) return;
        var x = cx(i) - bw / 2;
        if (p.value2 != null && p.value2 > (p.value || 0)) svg.appendChild(svgEl("rect", { x: x, y: y(p.value2), width: bw, height: Math.max(0, y(p.value || 0) - y(p.value2)), rx: rx, class: "trk-bar-max" }));
        var v = p.value || 0, top = Math.min(y(v), zero), hgt = Math.max(v ? 1.5 : 0, Math.abs(y(v) - zero));
        svg.appendChild(svgEl("rect", { x: x, y: top, width: bw, height: hgt, rx: hgt > 2 * rx ? rx : 0, class: v < 0 ? "trk-bar trk-bar-neg" : "trk-bar" }));
        if (p.mark) svg.appendChild(svgEl("circle", { cx: cx(i), cy: Math.max(P.t + 4, top - 6), r: Math.max(2.5, Math.min(4.5, bw * 0.3)), class: "trk-mark" }));
      });
    } else {
      // Continuous segments: an area under each, then the line, then dots (all of them on short series, the last always).
      var segs = [], seg = null;
      points.forEach(function (p, i) {
        if (p.value == null) { seg = null; return; }
        if (seg && tm && p.ms - points[seg[seg.length - 1]].ms > tGap) seg = null;
        if (!seg) { seg = []; segs.push(seg); }
        seg.push(i);
      });
      var lone = {};
      segs.forEach(function (sg) { if (sg.length === 1) lone[sg[0]] = true; });
      var floor = inv ? P.t : P.t + PH;
      segs.forEach(function (sg) {
        var d = sg.map(function (i, k) { return (k ? "L" : "M") + cx(i).toFixed(1) + " " + y(points[i].value).toFixed(1); }).join(" ");
        if (sg.length > 1 && !inv) svg.appendChild(svgEl("path", { d: d + " L" + cx(sg[sg.length - 1]).toFixed(1) + " " + floor + " L" + cx(sg[0]).toFixed(1) + " " + floor + " Z", fill: "url(#" + id + "-g)", class: "trk-area" }));
        svg.appendChild(svgEl("path", { d: d, class: "trk-line" }));
      });
      var many = known.length > Math.max(24, PW / 14);
      points.forEach(function (p, i) {
        if (p.value == null) return;
        var lastPt = i === points.length - 1 || points.slice(i + 1).every(function (q) { return q.value == null; });
        if (!many || lastPt || lone[i]) svg.appendChild(svgEl("circle", { cx: cx(i), cy: y(p.value), r: lastPt ? 4.5 : 3, class: lastPt ? "trk-dot trk-dot-last" : "trk-dot" }));
      });
    }
    // Time axis: round times. Slot axis: as many labels as fit.
    if (tm) timeTicks(t0, t1, PW, tm.utc).forEach(function (k) {
      var x = xt(k.ms), half = textW(k.text) / 2, anchor = x - half < 2 ? "start" : x + half > W - 2 ? "end" : "middle";
      svg.appendChild(svgEl("line", { x1: x, x2: x, y1: P.t + PH, y2: P.t + PH + 4, class: "trk-grid" }));
      var tx = svgEl("text", { x: anchor === "start" ? 2 : anchor === "end" ? W - 2 : x, y: H - 9, class: "trk-tick", "text-anchor": anchor });
      tx.textContent = k.text; svg.appendChild(tx);
    });
    var widest = Math.max.apply(null, [40].concat(points.map(function (p) { return p.label ? textW(p.label) : 0; })));
    var room = Math.max(1, Math.floor(PW / (widest + 14))), step = Math.max(1, Math.ceil(n / room));
    if (!tm) points.forEach(function (p, i) {
      if (i % step || !p.label) return;
      var x = cx(i), half = textW(p.label) / 2, anchor = x - half < 2 ? "start" : x + half > W - 2 ? "end" : "middle";
      var tx = svgEl("text", { x: anchor === "start" ? Math.max(2, x - slot / 2) : anchor === "end" ? W - 2 : x, y: H - 9, class: "trk-tick", "text-anchor": anchor });
      tx.textContent = p.label; svg.appendChild(tx);
    });
    // Hover and keyboard: a crosshair on the slot and its exact value.
    var cross = svgEl("line", { x1: 0, x2: 0, y1: P.t, y2: P.t + PH, class: "trk-cross", visibility: "hidden" });
    var ring = svgEl("circle", { r: 6, class: "trk-ring", visibility: "hidden" });
    svg.appendChild(cross); svg.appendChild(ring);
    var focus = -1;
    function nearest(ms) {
      var lo = 0, hi = points.length - 1;
      while (hi - lo > 1) { var mid = (lo + hi) >> 1; if (points[mid].ms < ms) lo = mid; else hi = mid; }
      return Math.abs(points[lo].ms - ms) <= Math.abs(points[hi].ms - ms) ? lo : hi;
    }
    function show(i, at) {
      if (i < 0 || i >= points.length) return;
      focus = i;
      var p = points[i], x = cx(i), gap = isBar ? p.gap : p.value == null;
      // time mode: the pointer is in a stretch without readings - show that time, not the nearest reading
      if (tm && at != null && Math.abs(p.ms - at) > Math.max(tStep, (t1 - t0) / PW * 6) && Math.abs(p.ms - at) > tStep / 2) {
        p = { title: when(new Date(at).toISOString()), value: null }; x = xt(at); gap = true;
      }
      cross.setAttribute("x1", x); cross.setAttribute("x2", x); cross.setAttribute("visibility", "visible");
      if (!gap) { ring.setAttribute("cx", x); ring.setAttribute("cy", y(isBar ? (p.value || 0) : p.value)); ring.setAttribute("visibility", "visible"); } else ring.setAttribute("visibility", "hidden");
      clear(tip);
      tip.appendChild(h("span", { class: "trk-tip-title", text: p.title || p.label || "" }));
      tip.appendChild(h("strong", { class: "trk-tip-value", text: gap ? (p.note || t("trk.chartNoData")) : fmt(p.value || 0) }));
      if (!gap && p.value2 != null && opts.unit2) tip.appendChild(h("span", { class: "trk-tip-sub", text: opts.unit2 + ": " + fmt(p.value2) }));
      tip.hidden = false;
      var bw2 = box.clientWidth || W, px = x / W * bw2;
      tip.style.left = Math.min(Math.max(px, 70), bw2 - 70) + "px";
      tip.style.top = Math.max(0, (gap ? P.t : y(isBar ? Math.max(p.value || 0, p.value2 || 0) : p.value)) / H * (box.clientHeight || H) - 8) + "px";
    }
    function hide() { focus = -1; tip.hidden = true; cross.setAttribute("visibility", "hidden"); ring.setAttribute("visibility", "hidden"); }
    svg.addEventListener("pointermove", function (e) {
      var r = svg.getBoundingClientRect(), x = (e.clientX - r.left) / r.width * W;
      if (x < P.l || x > W - P.r) { hide(); return; }
      if (tm) { show(nearest(t0 + (x - P.l) / PW * (t1 - t0)), t0 + (x - P.l) / PW * (t1 - t0)); return; }
      show(Math.min(points.length - 1, Math.max(0, Math.floor((x - P.l) / slot))));
    });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide);
    svg.addEventListener("focus", function () { show(focus >= 0 ? focus : points.length - 1); });
    svg.addEventListener("keydown", function (e) {
      var k = e.key;
      if (k === "ArrowLeft" || k === "ArrowRight" || k === "Home" || k === "End") {
        e.preventDefault();
        show(k === "Home" ? 0 : k === "End" ? points.length - 1 : Math.min(points.length - 1, Math.max(0, (focus < 0 ? points.length - 1 : focus) + (k === "ArrowLeft" ? -1 : 1))));
      } else if (k === "Escape") hide();
    });
    return svg;
  }
  function chartBlock(title, chart, legend, tableNode) {
    return h("figure", { class: "trk-figure" },
      h("figcaption", { class: "trk-figcap", text: title }),
      h("div", { class: "trk-chart-wrap" }, chart),
      legend ? h("p", { class: "trk-legend" }, legend) : null,
      h("details", { class: "trk-data" }, h("summary", { text: t("trk.showData") }), tableNode));
  }
  function legendItem(cls, text) { return h("span", { class: "trk-key" }, h("span", { class: "trk-swatch " + cls, "aria-hidden": "true" }), text); }

  /** Every day from..to (YYYY-MM-DD). */
  function daysBetween(from, to) {
    var out = [], d = new Date(from + "T12:00:00Z"), end = new Date(to + "T12:00:00Z");
    while (d <= end && out.length < 400) { out.push(d.toISOString().slice(0, 10)); d.setUTCDate(d.getUTCDate() + 1); }
    return out;
  }

  // ---------------------------------------------------------------- views
  function run(render) {
    clear(root).appendChild(loading());
    render().then(function () {
      return freshness().then(function (note) { if (note) root.insertBefore(note, root.firstChild); });
    }).catch(function (e) {
      if (!e || !e.kind) { if (TF.dev) console.error(e); e = ApiError("server"); }   // a rendering fault, not the network
      clear(root).appendChild(errorBox(e, function () { run(render); }));
    });
  }

  // The character as Tibia.com shows it now (TibiaData, exact name), above the recorded matches of the same search.
  function liveCard(box, q) {
    if (!box || !window.TFData) return;
    clear(box).appendChild(loading());
    window.TFData.get("character", [q]).then(function (r) {
      var c = r && r.data && r.data.character && r.data.character.character;
      clear(box);
      if (!c || !c.name) { box.appendChild(empty(t("trk.liveNone", { name: q }))); return; }
      box.appendChild(h("section", { class: "trk-live framed", "aria-labelledby": "trk-live-h" },
        h("h2", { id: "trk-live-h", text: t("trk.liveTitle") }),
        h("p", null, h("strong", { text: c.name }), " · " + [c.level != null ? t("trk.levelN", { n: num(c.level) }) : null, c.vocation, c.world].filter(Boolean).join(" · ")),
        h("p", null, h("a", { class: "btn btn-small btn-primary", href: liveHref("character/" + c.name) }, t("trk.liveOpen"), " ", icon("arrow-right")))));
    }, function (e) {
      clear(box);
      var kind = e && e.kind;
      if (kind === "aborted") return;
      if (kind === "notfound" || kind === "invalid") { box.appendChild(empty(t("trk.liveNone", { name: q }))); return; }
      box.appendChild(h("div", { class: "notice notice-error", role: "alert" }, h("p", { class: "notice-title", text: t("trk.liveTitle") }),
        h("p", { text: t({ restricted: "js.errRestricted", ratelimit: "js.errRateLimit", server: "js.errServer", malformed: "js.errMalformed" }[kind] || "js.errNetwork") }),
        h("button", { type: "button", class: "btn btn-small", onclick: function () { liveCard(box, q); }, text: t("js.retry") })));
    });
  }

  function hub() {
    var form = document.getElementById("trk-search-form"), input = document.getElementById("trk-search-q"), out = document.getElementById("trk-search-results");
    var live = document.getElementById("trk-live-result");
    if (!form) return;
    function search(q) {
      liveCard(live, q);
      if (!available()) { clear(out); return; }   // not live yet: the current profile only (the notice below says why)
      clear(out).appendChild(loading());
      api("search?q=" + encodeURIComponent(q) + "&limit=20").then(function (j) {
        clear(out);
        var d = j.data;
        if (!d || !Array.isArray(d.exact)) throw ApiError("server");
        if (!Array.isArray(d.matches)) d.matches = [];   // the 1.0 static layout has exact matches only
        if (!d.exact.length && !d.matches.length) { out.appendChild(empty(t("trk.noMatches", { name: q }))); return; }
        if (d.exact.length) {
          var distinct = {};
          d.exact.forEach(function (x) { distinct[x.character.id] = 1; });
          var n = Object.keys(distinct).length;
          out.appendChild(section(t("trk.exactTitle"), table([
            { label: t("trk.col.name"), get: function (r) { return r.name; } },
            { label: t("trk.col.period"), get: function (r) { return r.current ? t("trk.sinceCurrent", { from: when(r.from) }) : t("trk.fromTo", { from: when(r.from), to: when(r.to) }); } },
            { label: t("trk.col.character"), get: function (r) { return charLink(r.character); } },
            { label: t("trk.col.world"), get: function (r) { return worldLink(r.character.world); } },
            { label: t("trk.col.level"), num: true, get: function (r) { return num(r.character.level); } },
            { label: t("js.viewCurrent"), get: currentLink },
          ], d.exact), n > 1 ? t("trk.disambiguation", { n: n }) : null));
        }
        if (d.matches.length) out.appendChild(section(t("trk.matchesTitle"), table([
          { label: t("trk.col.name"), get: function (r) { return r.name; } },
          { label: t("trk.col.status"), get: function (r) { return r.current ? t("trk.currentName") : t("trk.formerName"); } },
          { label: t("trk.col.character"), get: function (r) { return charLink(r.character); } },
          { label: t("trk.col.world"), get: function (r) { return worldLink(r.character.world); } },
          { label: t("js.viewCurrent"), get: currentLink },
        ], d.matches)));
        out.appendChild(sourceLine(j.meta));
      }).catch(function (e) { clear(out).appendChild(errorBox(e && e.kind ? e : ApiError("server"), function () { search(q); })); });
    }
    // A record's current name as Tibia.com shows it now (a former name may belong to someone else by now).
    function currentLink(r) { var c = r.character || {}; return c.name ? h("a", { href: liveHref("character/" + c.name), "aria-label": t("js.viewCurrent") + ": " + c.name }, c.name) : "–"; }
    form.addEventListener("submit", function (ev) {
      ev.preventDefault();
      var q = input.value.replace(/\s+/g, " ").trim();
      if (!q) return;
      history.replaceState(null, "", "?q=" + encodeURIComponent(q) + apiParam());
      search(q);
    });
    var q0 = (params.get("q") || "").replace(/\s+/g, " ").trim();
    if (q0) { input.value = q0; search(q0); }
    clear(root);
    api("health").then(function (j) {
      if (!j.data.status) throw ApiError("server");
      clear(root).appendChild(h("p", { class: "trk-status" }, badge(j.data.status), " ", t("trk.lastPoll", { time: when(j.data.last_usable_roster_poll) })));
    }).catch(function (e) { clear(root).appendChild(errorBox(e && e.kind ? e : ApiError("server"))); });
  }

  function rangeDays() { var r = parseInt(params.get("days"), 10); return RANGES.indexOf(r) >= 0 ? r : 30; }
  function rangeFromTo(n) {
    var to = new Date(), from = new Date(to.getTime() - (n - 1) * 86400000);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }

  // ---------------------------------------------------------------- character history (tracker profile and the Tibia data profile)
  var RANGES = [7, 30, 90, 365];
  function catName(c) { var k = "js.hs." + c, v = t(k); return v === k ? c : v; }   // the highscore category names of the Tibia data pages
  function sourceName(s) {
    if (s === "online") return t("trk.source.online");
    var m = /^highscores:(\w+)$/.exec(s || "");
    return m ? t("trk.source.highscores", { category: catName(m[1]) }) : String(s || "–");
  }
  /** "Collected" (observed directly) or "Derived" (computed from recorded observations): shown on every figure group. */
  function tag(kind) { return [h("span", { class: "sr-only", text: ", " }), h("span", { class: "trk-tag trk-tag-" + kind, text: t("trk.tag." + kind) })]; }
  function tiles(list) {
    return h("dl", { class: "trk-tiles" }, list.filter(Boolean).map(function (x) {
      return h("div", { class: "trk-tile" }, h("dt", { text: x[0] }), h("dd", null, x[1] == null || x[1] === "" ? "–" : x[1]), x[2] ? h("p", { class: "trk-tile-note", text: x[2] }) : null);
    }));
  }
  function isoWeekOf(day) {
    var d = new Date(day + "T12:00:00Z"), wd = (d.getUTCDay() + 6) % 7;
    d.setUTCDate(d.getUTCDate() - wd + 3);
    var first = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
    var w = 1 + Math.round(((d - first) / 86400000 - 3 + ((first.getUTCDay() + 6) % 7)) / 7);
    return d.getUTCFullYear() + "-W" + (w < 10 ? "0" : "") + w;
  }
  function charHref(id) { return (paths().character || "character/") + "?id=" + encodeURIComponent(id) + apiParam(); }

  /** Everything recorded about one identity for the last n days (sessions: at most 30 days), plus its highscore places. */
  function loadHistory(id, n) {
    var r = rangeFromTo(n), q = "from=" + r.from + "&to=" + r.to;
    function optional(p) { return api(p).catch(function (e) { if (e.kind === "notfound") return null; throw e; }); }
    return Promise.all([api("characters/" + id), api("characters/" + id + "/xp?" + q), api("characters/" + id + "/activity?" + q),
      api("characters/" + id + "/sessions?limit=100&from=" + rangeFromTo(Math.min(n, 30)).from), api("characters/" + id + "/timeline"),
      optional("characters/" + id + "/highscores?limit=300"), optional("characters/" + id + "/guilds"),
      optional("characters/" + id + "/deaths?limit=10"), optional("characters/" + id + "/houses"),
      isStatic() ? null : optional("characters/" + id + "/deaths/summary").catch(function () { return null; })]).then(function (a) {
      return { id: id, n: n, from: r.from, p: a[0].data, meta: a[0].meta, xp: a[1].data, act: a[2].data, ses: a[3].data, tl: a[4].data,
               tlNext: a[4].meta && a[4].meta.next_cursor, hs: a[5] && a[5].data, guilds: a[6] && a[6].data,
               deaths: a[7] && a[7].data && a[7].data.deaths, deathsMeta: a[7] && a[7].meta, sesMeta: a[3].meta, hsMeta: a[5] && a[5].meta, houses: a[8] && a[8].data, deathSum: a[9] && a[9].data };
    });
  }

  function profileHead(p) {
    return h("div", { class: "trk-head framed" },
      h("h2", { class: "trk-name", text: p.name }),
      h("p", { class: "trk-sub" }, [p.vocation, p.level != null ? t("trk.levelN", { n: num(p.level) }) : null].filter(Boolean).join(" · "), " · ", worldLink(p.world), " ", badge(p.online_now ? "online" : p.status === "active" ? "offline" : p.status)),
      h("dl", { class: "facts" },
        p.online_now ? h("div", null, h("dt", { text: t("trk.onlineSince") }), h("dd", { text: windowText(p.online_now.since_at_least, p.online_now.since_at_most) })) : null,
        h("div", null, h("dt", { text: t("trk.firstSeen") }), h("dd", { text: when(p.first_seen) })),
        h("div", null, h("dt", { text: t("trk.lastSeen") }), h("dd", { text: p.last_seen ? when(p.last_seen) : t("trk.neverSeenOnline") })),
        p.names && p.names.length > 1 ? h("div", null, h("dt", { text: t("trk.namesRecorded") }), h("dd", { text: num(p.names.length) })) : null,
        h("div", null, h("dt", { text: t("trk.profileRead") }), h("dd", { text: p.profile_checked ? when(p.profile_checked) : t("trk.notReadYet") })),
        h("div", null, h("dt", { text: t("trk.asOf") }), h("dd", null, freshText(p.as_of)))));
  }

  /** Minutes online per local hour and weekday, from the observed part of each recorded session (login seen to logout seen). */
  function sessionPatterns(list) {
    var byHour = [], byDay = [], n = 0, i;
    for (i = 0; i < 24; i++) byHour.push(0);
    for (i = 0; i < 7; i++) byDay.push(0);
    (list || []).forEach(function (s) {
      var a = Date.parse(s.login_before), b = Date.parse(s.logout_after);
      if (!(b > a)) return;
      n++;
      for (var x = a; x < b;) {
        var d = new Date(x), next = new Date(x);
        next.setMinutes(60, 0, 0);
        var end = Math.min(b, next.getTime()), mins = (end - x) / 60000;
        byHour[d.getHours()] += mins;
        byDay[(d.getDay() + 6) % 7] += mins;
        x = end;
      }
    });
    return { byHour: byHour, byDay: byDay, n: n };
  }
  /** Minutes online per local weekday and hour (7 x 24), from the same observed session parts as sessionPatterns. */
  function sessionGrid(list) {
    var grid = [], i, max = 0;
    for (i = 0; i < 7; i++) { grid.push([]); for (var k = 0; k < 24; k++) grid[i].push(0); }
    (list || []).forEach(function (s) {
      var a = Date.parse(s.login_before), b = Date.parse(s.logout_after);
      if (!(b > a)) return;
      for (var x = a; x < b;) {
        var d = new Date(x), next = new Date(x);
        next.setMinutes(60, 0, 0);
        var end = Math.min(b, next.getTime());
        grid[(d.getDay() + 6) % 7][d.getHours()] += (end - x) / 60000;
        x = end;
      }
    });
    grid.forEach(function (r) { r.forEach(function (m) { if (m > max) max = m; }); });
    return { grid: grid, max: max };
  }
  /** Days played in a row over recorded days; a day without roster coverage is unknown and ends a streak. */
  function streaks(pts) {
    var cur = 0, best = 0, run2 = 0;
    pts.forEach(function (x) {
      if (x.gap) { run2 = 0; return; }
      run2 = x.a && x.a.online_min_s > 0 ? run2 + 1 : 0;
      if (run2 > best) best = run2;
    });
    for (var i = pts.length - 1; i >= 0; i--) {
      var x = pts[i];
      if (x.gap) { if (i === pts.length - 1) continue; break; }   // today may not be covered yet
      if (x.a && x.a.online_min_s > 0) cur++; else break;
    }
    return { current: cur, longest: best };
  }
  /** Total experience of a level: 50/3 (L^3 - 6L^2 + 17L - 12), as the experience calculator. */
  function levelXp(l) { return (50 * (l * l * l - 6 * l * l + 17 * l - 12)) / 3; }
  function weekdayNames() {
    var f = new Intl.DateTimeFormat(LOCALE, { weekday: "short", timeZone: "UTC" }), out = [];
    for (var i = 0; i < 7; i++) out.push(f.format(new Date(Date.UTC(2026, 10, 23 + i))));   // 2026-11-23 is a Monday
    return out;
  }

  /**
   * The history sections of a profile. lv: heading level of the sections (2 on the tracker page, 3 inside the Tibia data
   * profile). Every chart has its numbers in a table; gaps are never drawn as zero; every group says whether it was
   * collected directly or derived from recorded observations.
   */
  function historySections(d, lv) {
    var out = [], p = d.p, xp = d.xp, act = d.act, ses = d.ses;
    function sec(title, body, note, kind) {
      return h("section", { class: "data-section trk-section" }, h("h" + lv, { class: "trk-section-title" }, title, kind ? tag(kind) : null), note ? h("p", { class: "field-hint", text: note }) : null, body);
    }
    var days = daysBetween(xp.from, xp.to);
    var byDay = {};
    xp.daily.forEach(function (x) { byDay[x.day] = x; });
    var xpPts = days.map(function (x) { var v = byDay[x]; return { title: dayLong(x), label: day(x), day: x, value: v && v.tier === "exact" ? v.net_xp_change : null, gap: !(v && v.tier === "exact") }; });
    var exact = xpPts.filter(function (x) { return !x.gap; });
    var total = exact.reduce(function (s, x) { return s + x.value; }, 0);
    var actBy = {};
    act.days.forEach(function (x) {
      var a = actBy[x.day] || { online_min_s: 0, online_max_s: 0, sessions: 0, roster_coverage: 0, level_end: null };
      a.online_min_s += x.online_min_s; a.online_max_s += x.online_max_s; a.sessions += x.sessions; a.roster_coverage = Math.max(a.roster_coverage, x.roster_coverage);
      if (x.level_end != null) a.level_end = Math.max(a.level_end || 0, x.level_end);
      actBy[x.day] = a;
    });
    var collected = {};
    (act.coverage || []).forEach(function (c) { collected[c.day] = c.roster_coverage; });
    var actPts = days.map(function (x) { var a = actBy[x]; return { title: dayLong(x), label: day(x), day: x, value: a ? a.online_min_s / 3600 : 0, value2: a ? a.online_max_s / 3600 : null, gap: !a && !collected[x], a: a, cov: collected[x] }; });
    var observed = 0, sessionsN = 0;
    actPts.forEach(function (x) { if (x.a) { observed += x.a.online_min_s; sessionsN += x.a.sessions; } });
    var levels = days.map(function (x) { return { title: dayLong(x), day: x, label: day(x), value: actBy[x] && actBy[x].level_end != null ? actBy[x].level_end : null }; });
    var known = levels.filter(function (x) { return x.value != null; });

    // Overview of the record.
    var sources = p.sources || [];
    out.push(sec(t("trk.summaryTitle"), [
      tiles([
        [t("trk.firstRecorded"), when(p.first_seen)],
        [t("trk.lastSeen"), p.online_now ? badge("online") : when(p.last_seen)],
        [t("trk.recordedNames"), num((p.names || []).length)],
        [t("trk.observedOnlineN", { n: days.length }), observed ? t("trk.atLeast", { v: hours(observed) }) : "–", t("trk.observedNote")],
        [t("trk.sessionsN", { n: days.length }), num(sessionsN)],
        [t("trk.netXpN", { n: days.length }), exact.length ? net(total) : "–", t("trk.netXpOver", { n: exact.length, total: days.length })],
        [t("trk.levelRange"), known.length ? (known[0].value === known[known.length - 1].value ? num(known[0].value) : num(known[0].value) + " → " + num(known[known.length - 1].value)) : (p.level != null ? num(p.level) : "–")],
      ]),
      sources.length ? h("p", { class: "trk-sources" }, h("span", { class: "trk-sources-label", text: t("trk.discoveredBy") }), " ",
        sources.map(function (s) { return h("span", { class: "chip trk-source" }, sourceName(s.source), h("span", { class: "muted", text: " · " + when(s.first) })); })) : null,
    ], t("trk.summaryNote"), "collected"));

    // Experience: daily net change, periods and weeks / months.
    function span(k, offset) {
      var sl = xpPts.slice(Math.max(0, xpPts.length - k - offset), xpPts.length - offset), ex = sl.filter(function (x) { return !x.gap; });
      return { v: ex.length ? ex.reduce(function (s, x) { return s + x.value; }, 0) : null, k: ex.length, n: sl.length };
    }
    var periods = [[t("trk.periodLast", { n: 7 }), span(7, 0)], [t("trk.periodPrev", { n: 7 }), span(7, 7)], [t("trk.periodLast", { n: 30 }), span(30, 0)]]
      .filter(function (x) { return x[1].n > 0 && days.length >= (x[0] === t("trk.periodLast", { n: 30 }) ? 30 : 7); });
    var groups = {}, order = [], unit = days.length > 90 ? "month" : "week";
    xpPts.forEach(function (x) {
      var k = unit === "month" ? x.day.slice(0, 7) : isoWeekOf(x.day);
      if (!groups[k]) { groups[k] = { key: k, v: 0, k: 0, n: 0 }; order.push(k); }
      groups[k].n++;
      if (!x.gap) { groups[k].v += x.value; groups[k].k++; }
    });
    out.push(sec(t("trk.xpTitle"), [
      h("p", { class: "trk-total" }, h("strong", { text: exact.length ? net(total) : "–" }), " ", t("trk.netXpOver", { n: exact.length, total: days.length })),
      chartBlock(t("trk.xpChart"), barChart(xpPts, { label: t("trk.xpChartAlt", { n: exact.length, total: days.length }), tick: function (v) { return compact(v); }, fmt: function (v) { return net(v); } }),
        [legendItem("trk-sw-bar", t("trk.legendNet")), legendItem("trk-sw-neg", t("trk.legendNeg")), legendItem("trk-sw-gap", t("trk.legendGapXp"))],
        table([{ label: t("trk.col.day"), get: function (x) { return day(x.day); } }, { label: t("trk.col.netXp"), num: true, get: function (x) { return x.gap ? t("trk.noData") : net(x.value); } }], xpPts)),
      periods.length ? table([
        { label: t("trk.col.period"), get: function (x) { return x[0]; } },
        { label: t("trk.col.netXp"), num: true, get: function (x) { return x[1].v == null ? t("trk.noData") : net(x[1].v); } },
        { label: t("trk.col.exactDays"), num: true, get: function (x) { return num(x[1].k) + " / " + num(x[1].n); } },
      ], periods, t("trk.periodsCaption")) : null,
      h("details", { class: "trk-data" }, h("summary", { text: t(unit === "month" ? "trk.byMonth" : "trk.byWeek") }), table([
        { label: t(unit === "month" ? "trk.col.month" : "trk.col.week"), get: function (g) { return g.key; } },
        { label: t("trk.col.netXp"), num: true, get: function (g) { return g.k ? net(g.v) : t("trk.noData"); } },
        { label: t("trk.col.exactDays"), num: true, get: function (g) { return num(g.k) + " / " + num(g.n); } },
      ], order.map(function (k) { return groups[k]; }).reverse())),
    ], t("trk.xpNote"), "derived"));

    // Level progression from the recorded daily levels.
    var ups = [];
    for (var i = 1; i < known.length; i++) if (known[i].value !== known[i - 1].value) ups.push({ day: known[i].day, from: known[i - 1].value, to: known[i].value });
    out.push(sec(t("trk.levelTitle"), known.length ? [
      chartBlock(t("trk.levelChart"), lineChart(levels, { label: t("trk.levelChartAlt", { n: known.length }), tick: function (v) { return num(Math.round(v)); }, fmt: function (v) { return t("trk.levelN", { n: num(v) }); } }),
        [legendItem("trk-sw-line", t("trk.legendLevel")), legendItem("trk-sw-gap", t("trk.legendGapLevel"))],
        table([{ label: t("trk.col.day"), get: function (x) { return day(x.day); } }, { label: t("trk.col.level"), num: true, get: function (x) { return x.value == null ? t("trk.noData") : num(x.value); } }], levels)),
      ups.length ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.levelChanges", { n: ups.length }) }), table([
        { label: t("trk.col.day"), get: function (u) { return day(u.day); } },
        { label: t("trk.col.change"), get: function (u) { return num(u.from) + " → " + num(u.to); } },
      ], ups.slice().reverse())) : h("p", { class: "field-hint", text: t("trk.noLevelChange") }),
    ] : empty(t("trk.noLevels")), t("trk.levelNote"), "derived"));

    // Level forecast (2.6.0): the latest highscore experience and the mean net XP of the exact recent days. No forecast
    // under 3 exact days; without growth the table says so instead of a date.
    var lastPt = xp.points && xp.points.length ? xp.points[xp.points.length - 1] : null;
    function rate(k) {
      var sl = xpPts.slice(-k).filter(function (x) { return !x.gap; });
      return sl.length >= 3 ? { v: sl.reduce(function (s2, x) { return s2 + x.value; }, 0) / sl.length, n: sl.length } : null;
    }
    var r7 = rate(7), r30 = days.length >= 30 ? rate(30) : null, pace = r30 || r7;
    if (lastPt && lastPt.value != null && lastPt.level != null && pace) {
      var lv = lastPt.level, targets = [lv + 1];
      [50, 100].forEach(function (m) { var x = Math.ceil((lv + 1) / m) * m; if (targets.indexOf(x) < 0) targets.push(x); });
      var fcRows = targets.map(function (L) {
        var need = levelXp(L) - lastPt.value, dd = pace.v > 0 ? need / pace.v : null;
        return { level: L, need: need, days: dd, date: dd == null ? null : new Date(Date.now() + dd * 86400000) };
      }).filter(function (x) { return x.need > 0; });
      out.push(sec(t("trk.fc.title"), [
        tiles([
          [t("trk.fc.current"), num(lv), t("trk.fc.asOf", { time: when(lastPt.last_confirmed || lastPt.at) })],
          [t("trk.fc.rate", { n: 7 }), r7 ? net(Math.round(r7.v)) : "–", r7 ? t("trk.fc.exactDays", { n: r7.n }) : t("trk.fc.tooFew")],
          r30 ? [t("trk.fc.rate", { n: 30 }), net(Math.round(r30.v)), t("trk.fc.exactDays", { n: r30.n })] : null,
        ]),
        pace.v > 0 ? table([
          { label: t("trk.col.level"), num: true, get: function (x) { return num(x.level); } },
          { label: t("trk.fc.col.needed"), num: true, get: function (x) { return num(Math.round(x.need)); } },
          { label: t("trk.fc.col.days"), num: true, get: function (x) { return one(x.days); } },
          { label: t("trk.fc.col.date"), get: function (x) { return dateText(x.date.toISOString().slice(0, 10)); } },
        ], fcRows, t("trk.fc.title")) : empty(t("trk.fc.noGrowth")),
      ], t("trk.fc.note", { n: r30 ? 30 : 7 }), "derived"));
    }

    // Rank history (start-of-day snapshot), separate from XP.
    var rankBy = {};
    xp.rank_history.forEach(function (x) { if (x.list === "all") rankBy[x.day] = x; });
    var rankPts = days.map(function (x) { return { title: dayLong(x), label: day(x), day: x, value: rankBy[x] ? rankBy[x].rank : null }; });
    out.push(sec(t("trk.rankTitle"), chartBlock(t("trk.rankChart"), lineChart(rankPts, { invert: true, label: t("trk.rankChartAlt"), tick: function (v) { return "#" + num(Math.round(v)); } }),
      [legendItem("trk-sw-line", t("trk.legendRank")), legendItem("trk-sw-gap", t("trk.legendGapRank"))],
      table([{ label: t("trk.col.day"), get: function (x) { return day(x.day); } }, { label: t("trk.col.rank"), num: true, get: function (x) { return x.value == null ? t("trk.noData") : "#" + num(x.value); } },
             { label: t("trk.col.xp"), num: true, get: function (x) { return rankBy[x.day] ? num(rankBy[x.day].value) : "–"; } }], rankPts)), t("trk.rankNote"), "collected"));

    // Activity per day.
    out.push(sec(t("trk.activityTitle"), chartBlock(t("trk.activityChart"), barChart(actPts, { label: t("trk.activityChartAlt"), unit2: t("trk.col.upper"), tick: function (v) { return t("trk.hShort", { n: Math.round(v * 10) / 10 }); } }),
      [legendItem("trk-sw-bar", t("trk.legendObserved")), legendItem("trk-sw-max", t("trk.legendUpper")), legendItem("trk-sw-gap", t("trk.legendGapActivity"))],
      table([{ label: t("trk.col.day"), get: function (x) { return day(x.day); } }, { label: t("trk.col.observed"), num: true, get: function (x) { return x.gap ? t("trk.noData") : hours(x.a ? x.a.online_min_s : 0); } },
             { label: t("trk.col.upper"), num: true, get: function (x) { return x.a ? hours(x.a.online_max_s) : "–"; } }, { label: t("trk.col.sessions"), num: true, get: function (x) { return x.a ? num(x.a.sessions) : "–"; } },
             { label: t("trk.col.coverage"), num: true, get: function (x) { return x.cov != null ? pct.format(x.cov) : x.a ? pct.format(x.a.roster_coverage) : "–"; } }], actPts)), t("trk.activityNote"), "collected"));

    // When the character plays: hour of day and weekday, from the recorded sessions, in the visitor's time zone.
    if (!ses.unavailable) {
      var pat = sessionPatterns(ses.sessions), wn = weekdayNames();
      var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || "";
      out.push(sec(t("trk.patternsTitle"), pat.n >= 5 ? h("div", { class: "trk-grid2" },
        chartBlock(t("trk.byHourChart"), barChart(pat.byHour.map(function (m, hr) { return { label: String(hr), value: m / 60 }; }), { label: t("trk.byHourAlt", { n: pat.n }), tick: function (v) { return t("trk.hShort", { n: Math.round(v * 10) / 10 }); } }),
          [legendItem("trk-sw-bar", t("trk.legendObserved"))],
          table([{ label: t("trk.col.hour"), get: function (x) { return x.label + ":00"; } }, { label: t("trk.col.observed"), num: true, get: function (x) { return hours(x.m * 60); } }],
            pat.byHour.map(function (m, hr) { return { label: String(hr), m: m }; }))),
        chartBlock(t("trk.byWeekdayChart"), barChart(pat.byDay.map(function (m, i2) { return { label: wn[i2], value: m / 60 }; }), { label: t("trk.byWeekdayAlt", { n: pat.n }), tick: function (v) { return t("trk.hShort", { n: Math.round(v * 10) / 10 }); } }),
          [legendItem("trk-sw-bar", t("trk.legendObserved"))],
          table([{ label: t("trk.col.weekday"), get: function (x) { return x.label; } }, { label: t("trk.col.observed"), num: true, get: function (x) { return hours(x.m * 60); } }],
            pat.byDay.map(function (m, i2) { return { label: wn[i2], m: m }; })))) : empty(t("trk.patternsTooFew", { n: pat.n })),
        pat.n >= 5 ? t("trk.patternsNote", { n: pat.n, days: Math.min(d.n, 30), tz: tz }) : null, "derived"));

      // Play habits (2.6.0): days played, streaks, session lengths and a weekday x hour map, from the same records.
      var covered = actPts.filter(function (x) { return !x.gap; }), played = covered.filter(function (x) { return x.a && x.a.online_min_s > 0; });
      var st = streaks(actPts), lens = (ses.sessions || []).map(function (s2) { return s2.observed_s; }).filter(function (v) { return v > 0; });
      var g = sessionGrid(ses.sessions), level = function (m) { return m <= 0 || !g.max ? 0 : Math.min(4, 1 + Math.floor((m / g.max) * 3.999)); };
      out.push(sec(t("trk.habits.title"), [
        tiles([
          [t("trk.habits.days"), covered.length ? num(played.length) : "–", t("trk.habits.daysOf", { n: num(covered.length) })],
          [t("trk.habits.current"), covered.length ? t("trk.habits.daysN", { n: num(st.current) }) : "–"],
          [t("trk.habits.longest"), covered.length ? t("trk.habits.daysN", { n: num(st.longest) }) : "–"],
          [t("trk.habits.avgSession"), lens.length ? duration(Math.round(lens.reduce(function (a2, b2) { return a2 + b2; }, 0) / lens.length)) : "–", lens.length ? t("trk.habits.sessionsN", { n: num(lens.length) }) : null],
          [t("trk.habits.longestSession"), lens.length ? duration(Math.max.apply(null, lens)) : "–"],
        ]),
        pat.n >= 5 ? h("div", { class: "trk-heat-wrap" }, h("table", { class: "trk-heat" },
          h("caption", { text: t("trk.habits.heat", { tz: tz }) }),
          h("thead", null, h("tr", null, [h("th", { scope: "col" }, h("span", { class: "sr-only", text: t("trk.col.weekday") }))].concat(g.grid[0].map(function (_, hr) { return h("th", { scope: "col", text: String(hr) }); })))),
          h("tbody", null, g.grid.map(function (row, i2) {
            return h("tr", null, [h("th", { scope: "row", text: wn[i2] })].concat(row.map(function (m, hr) {
              var txt = wn[i2] + " " + hr + ":00 – " + hours(m * 60);
              return h("td", { class: "trk-heat-" + level(m), title: txt }, h("span", { class: "sr-only", text: hours(m * 60) }));
            })));
          }))), h("p", { class: "trk-legend" }, h("span", { class: "trk-heat-key", "aria-hidden": "true" }, [0, 1, 2, 3, 4].map(function (n2) { return h("span", { class: "trk-heat-" + n2 }); })), " ", t("trk.habits.heatKey"))) : null,
      ], t("trk.habits.note", { days: Math.min(d.n, 30) }), "derived"));
    }

    // Sessions.
    if (ses.unavailable) out.push(sec(t("trk.sessionsTitle"), h("p", { class: "notice notice-empty", text: t("trk.sessionsApiOnly") })));
    else {
      var cols = [
        { label: t("trk.col.login"), get: function (s) { return windowText(s.login_after, s.login_before); } },
        { label: t("trk.col.logout"), get: function (s) { return windowText(s.logout_after, s.logout_before); } },
        { label: t("trk.col.observed"), num: true, get: function (s) { return duration(s.observed_s); } },
        { label: t("trk.col.unknown"), num: true, get: function (s) { return s.unknown_s ? duration(s.unknown_s) : "–"; } },
        { label: t("trk.col.end"), get: function (s) { return t("trk.end." + s.end); } },
        { label: t("trk.col.world"), get: function (s) { return worldLink(s.world); } },
      ];
      out.push(sec(t("trk.sessionsTitle"), [table(cols, ses.sessions.slice(0, 25)),
        ses.sessions.length > 25 ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.moreSessions", { n: ses.sessions.length - 25 }) }), table(cols, ses.sessions.slice(25))) : null,
        isStatic() ? null : browseLink(d.id, "sessions", t("trk.browseSessions"))],
        t("trk.sessionsNote"), "collected"));
    }

    // Highscores: current places in every list and the recorded value history.
    if (d.hs) {
      var cur = d.hs.current || [], hist = d.hs.history || [], byCat = {}, cats = [];
      hist.forEach(function (x) { if (!byCat[x.category]) { byCat[x.category] = []; cats.push(x.category); } byCat[x.category].push(x); });
      out.push(sec(t("trk.hsTitle"), [
        cur.length ? table([
          { label: t("trk.col.category"), get: function (c) { return catName(c.category); } },
          { label: t("trk.col.rank"), num: true, get: function (c) { return "#" + num(c.rank); } },
          { label: t("trk.col.value"), num: true, get: function (c) { return num(c.value); } },
          { label: t("trk.col.world"), get: function (c) { return worldLink(c.world); } },
          { label: t("trk.col.since"), get: function (c) { return when(c.since); } },
          { label: t("trk.col.asOf"), get: function (c) { return when(c.as_of); } },
        ], cur, t("trk.hsCaption")) : empty(t("trk.hsNone")),
        cats.length ? h("div", { class: "trk-hs-history" }, h("p", { class: "trk-figcap", text: t("trk.hsHistory") }), cats.map(function (c) {
          return h("details", { class: "trk-data" }, h("summary", { text: catName(c) + " (" + num(byCat[c].length) + ")" }), table([
            { label: t("trk.col.time"), get: function (x) { return when(x.at); } },
            { label: t("trk.col.value"), num: true, get: function (x) { return x.left_list ? t("trk.leftList") : num(x.value); } },
            { label: t("trk.col.rank"), num: true, get: function (x) { return x.rank == null ? "–" : "#" + num(x.rank); } },
            { label: t("trk.col.world"), get: function (x) { return worldLink(x.world); } },
          ], byCat[c]));
        })) : null,
        d.hs.truncated && !isStatic() ? browseLink(d.id, "highscores", t("trk.browseHighscores", { n: num(d.hsMeta && d.hsMeta.total) })) : d.hs.truncated ? h("p", { class: "field-hint", text: t("trk.hsTruncated") }) : null,
      ], t("trk.hsNote"), "collected"));
    }

    // Guild memberships (from complete guild rosters).
    var gs = guildHistorySection(d.guilds, sec);
    if (gs) out.push(gs);

    // Deaths and houses, as profile reads recorded them (kept from the first read on).
    if (d.deaths && d.deaths.length) {
      var dTotal = d.deathsMeta && d.deathsMeta.all_total != null ? d.deathsMeta.all_total : d.deaths.length;
      out.push(sec(t("trk.deathsTitle") + " (" + num(dTotal) + ")", [table(deathCols(false), d.deaths.slice(0, 10), t("trk.deathsTitle")),
        dTotal > Math.min(10, d.deaths.length) || !isStatic() ? (isStatic() ? null : browseLink(d.id, "deaths", t("trk.browseDeaths", { n: num(dTotal) }))) : null],
        t("trk.deathsNote"), "collected"));
    }
    var ds = d.deathSum;
    if (ds && ds.total) {
      var bandPts = ds.levels.bands.map(function (b) { return { label: num(b.from) + "–" + num(b.to), value: b.deaths }; });
      out.push(sec(t("trk.dsum.title"), [
        tiles([
          [t("trk.dsum.total"), num(ds.total), ds.first ? t("trk.fromTo", { from: when(ds.first), to: when(ds.last) }) : null],
          [t("trk.dsum.pvp"), num(ds.pvp), pct.format(ds.pvp / ds.total)],
          [t("trk.dsum.pve"), num(ds.pve), pct.format(ds.pve / ds.total)],
          [t("trk.dsum.top"), ds.killers.length ? ds.killers[0].name : "–", ds.killers.length ? t("trk.dsum.deathsN", { n: num(ds.killers[0].deaths) }) : null],
        ]),
        table([
          { label: t("trk.dsum.col.killer"), get: function (k) { return k.name; } },
          { label: t("trk.dsum.col.type"), get: function (k) { return t(k.player ? "trk.dsum.player" : "trk.dsum.creature"); } },
          { label: t("trk.dsum.col.deaths"), num: true, get: function (k) { return num(k.deaths); } },
          { label: t("trk.dsum.col.last"), get: function (k) { return when(k.last); } },
        ], ds.killers.slice(0, 10), t("trk.dsum.killers")),
        chartBlock(t("trk.dsum.levels"), barChart(bandPts, { label: t("trk.dsum.levelsAlt", { n: num(ds.total) }), tick: function (v) { return num(Math.round(v)); } }),
          [legendItem("trk-sw-bar", t("trk.dsum.col.deaths"))],
          table([{ label: t("trk.dsum.col.levels"), get: function (b) { return num(b.from) + "–" + num(b.to); } },
                 { label: t("trk.dsum.col.deaths"), num: true, get: function (b) { return num(b.deaths); } },
                 { label: t("trk.dsum.pvp"), num: true, get: function (b) { return num(b.pvp); } }], ds.levels.bands)),
        h("details", { class: "trk-data" }, h("summary", { text: t("trk.dsum.months") }), table([
          { label: t("trk.col.month"), get: function (m) { return m.month; } },
          { label: t("trk.dsum.col.deaths"), num: true, get: function (m) { return num(m.deaths); } }], ds.months.slice().reverse())),
      ], t("trk.dsum.note", { date: ds.first_profile_read ? when(ds.first_profile_read) : "–" }), "derived"));
    }
    var hc = d.houses ? (d.houses.current || []) : [], hp = d.houses ? (d.houses.profile || []) : [];
    if (hc.length || hp.length) out.push(sec(t("trk.housesTitle"), [
      hc.length ? table([
        { label: t("trk.col.house"), get: function (x) { return houseLink(x.world, x.house_id, x.name); } },
        { label: t("trk.col.town"), get: function (x) { return x.town; } },
        { label: t("trk.col.world"), get: function (x) { return worldLink(x.world); } },
        { label: t("trk.col.paidUntil"), get: function (x) { return when(x.paid_until); } }], hc, t("trk.housesTitle")) : null,
      hp.length ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.housesProfile") + " (" + num(hp.length) + ")" }), table([
        { label: t("trk.col.house"), get: function (x) { return x.name; } },
        { label: t("trk.col.town"), get: function (x) { return x.town || "–"; } },
        { label: t("trk.col.period"), get: function (x) { return t("trk.fromTo", { from: when(x.first_seen), to: when(x.last_seen) }); } }], hp)) : null,
    ], t("trk.housesNote"), "collected"));

    // Names and worlds through time.
    out.push(sec(t("trk.namesTitle"), table([
      { label: t("trk.col.name"), get: function (a) { return a.name; } },
      { label: t("trk.col.world"), get: function (a) { return worldLink(a.world); } },
      { label: t("trk.col.period"), get: function (a) { return a.to ? t("trk.fromTo", { from: when(a.from), to: when(a.to) }) : t("trk.sinceCurrent", { from: when(a.from) }); } },
    ], p.names), t("trk.namesNote"), "collected"));

    if (p.links.length) out.push(sec(t("trk.linksTitle"), table([
      { label: t("trk.col.kind"), get: function (l) { return t("trk.kind." + l.kind); } },
      { label: t("trk.col.state"), get: function (l) { return badge(l.state); } },
      { label: t("trk.col.from"), get: function (l) { return charLink(l.from); } },
      { label: t("trk.col.to"), get: function (l) { return charLink(l.to); } },
      { label: t("trk.col.evidence"), get: function (l) { return t("trk.rule." + (l.evidence && l.evidence.rule || "unknown")); } },
    ], p.links), t("trk.linksNote"), "derived"));

    // Timeline, newest first, with older pages on request (back to the first recorded event).
    var list = h("ol", { class: "trk-timeline" }), cursor = d.tlNext;
    function addEvents(events) {
      events.forEach(function (e) { list.appendChild(h("li", null, h("span", { class: "trk-when", text: when(e.at) }), " ", h("strong", { text: t("trk.event." + e.kind) }), " ", eventDetail(e))); });
    }
    addEvents(d.tl.events);
    var more = h("button", { type: "button", class: "btn btn-small", text: t("trk.olderEvents"), hidden: cursor ? null : true, onclick: function () {
      more.disabled = true;
      api("characters/" + d.id + "/timeline?cursor=" + encodeURIComponent(cursor)).then(function (j) {
        addEvents(j.data.events); cursor = j.meta && j.meta.next_cursor; more.disabled = false; more.hidden = !cursor;
      }, function () { more.disabled = false; });
    } });
    out.push(sec(t("trk.timelineTitle"), d.tl.events.length ? [list, more] : empty(t("js.empty")), null, "collected"));
    return out;
  }

  function browseLink(id, view, text) {
    // An absolute tracker link: the same sections are also shown inside the Community Data profile (another page).
    return h("p", { class: "trk-browse" }, h("a", { class: "btn btn-small", href: (paths().character || "character/") + "?id=" + encodeURIComponent(id) + "&view=" + view + apiParam() }, text, " ", icon("arrow-right")));
  }

  // ---------------------------------------------------------------- one character's complete history of one kind, in pages
  // Deaths, sessions and highscore history: every recorded row, newest first (or oldest first), filterable, paged with
  // cursors back to the first record. The page says how much exists, from when, and from which source.
  var HISTORY_VIEWS = ["deaths", "sessions", "highscores"];
  function characterHistoryView(id, view) {
    var cursor = params.get("cursor"), order = params.get("order") === "asc" ? "asc" : "desc", SIZE = 50;
    var f = { from: params.get("from") || "", to: params.get("to") || "", min_level: params.get("min_level") || "", max_level: params.get("max_level") || "",
      killer: params.get("killer") || "", category: params.get("category") || "" };
    function link(next) {
      var p = new URLSearchParams({ id: id, view: view });
      var v = { order: order === "asc" ? "asc" : "" }; Object.keys(f).forEach(function (k) { v[k] = f[k]; });
      Object.keys(next || {}).forEach(function (k) { v[k] = next[k]; });
      Object.keys(v).forEach(function (k) { if (v[k]) p.set(k, v[k]); });
      return "?" + p.toString() + apiParam();
    }
    var q = "limit=" + SIZE + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    if (view !== "highscores") q += "&order=" + order;
    ["from", "to"].forEach(function (k) { if (f[k] && /^\d{4}-\d{2}-\d{2}$/.test(f[k])) q += "&" + k + "=" + f[k]; });
    if (view === "deaths") ["min_level", "max_level", "killer"].forEach(function (k) { if (f[k]) q += "&" + k + "=" + encodeURIComponent(f[k]); });
    if (view === "highscores" && f.category) q += "&category=" + encodeURIComponent(f.category);
    run(function () {
      return Promise.all([api("characters/" + id), api("characters/" + id + "/" + view + "?" + q)]).then(function (a) {
        var p = a[0].data, j = a[1], m = j.meta || {};
        clear(root);
        document.title = p.name + " – " + t("trk.view." + view) + " – " + document.title;
        root.appendChild(h("p", { class: "trk-back" }, h("a", { href: "?id=" + encodeURIComponent(id) + apiParam() }, icon("arrow-left"), " ", t("trk.backToProfile", { name: p.name }))));
        root.appendChild(profileHead(p));
        root.appendChild(h("nav", { class: "trk-range", "aria-label": t("trk.historyKinds") }, HISTORY_VIEWS.map(function (v) {
          return h("a", { class: "chip", href: "?id=" + encodeURIComponent(id) + "&view=" + v + apiParam(), "aria-current": v === view ? "page" : null, text: t("trk.view." + v) });
        })));
        // Filters (kept in every page link).
        var inputs = {};
        function field(k, type, label, extra) {
          inputs[k] = h("input", Object.assign({ class: "input", id: "trk-f-" + k, type: type, value: f[k] }, extra || {}));
          return h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-f-" + k, text: label }), inputs[k]);
        }
        var orderSel = h("select", { class: "input", id: "trk-f-order" }, h("option", { value: "desc", selected: order === "desc" ? true : null, text: t("trk.newestFirst") }),
          h("option", { value: "asc", selected: order === "asc" ? true : null, text: t("trk.oldestFirst") }));
        var catSel = view === "highscores" ? h("select", { class: "input", id: "trk-f-category" }, h("option", { value: "", text: t("trk.allCategories") }),
          (j.data.categories || []).map(function (c) { return h("option", { value: c, selected: c === f.category ? true : null, text: catName(c) }); })) : null;
        root.appendChild(h("form", { class: "trk-filters", onsubmit: function (e) {
          e.preventDefault();
          var next = { cursor: null, order: orderSel && view !== "highscores" ? (orderSel.value === "asc" ? "asc" : "") : "" };
          Object.keys(inputs).forEach(function (k) { next[k] = inputs[k].value.trim(); });
          if (catSel) next.category = catSel.value;
          location.search = link(next).slice(1);
        } },
          view !== "highscores" ? h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-f-order", text: t("trk.order") }), orderSel) : null,
          view !== "highscores" ? field("from", "date", t("trk.fromDay")) : null,
          view !== "highscores" ? field("to", "date", t("trk.toDay")) : null,
          view === "deaths" ? field("min_level", "number", t("trk.minLevel"), { min: "1", max: "99999", inputmode: "numeric" }) : null,
          view === "deaths" ? field("max_level", "number", t("trk.maxLevel"), { min: "1", max: "99999", inputmode: "numeric" }) : null,
          view === "deaths" ? field("killer", "search", t("trk.killerFilter"), { maxlength: "40" }) : null,
          catSel ? h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-f-category", text: t("trk.col.category") }), catSel) : null,
          h("button", { type: "submit", class: "btn btn-small", text: t("trk.applyFilters") }),
          Object.keys(f).some(function (k) { return f[k]; }) || order === "asc" ? h("a", { class: "btn btn-small btn-quiet", href: "?id=" + encodeURIComponent(id) + "&view=" + view + apiParam(), text: t("trk.clearFilters") }) : null));
        // What exists: totals, the first and latest record, sources.
        var facts = [];
        if (m.total != null) facts.push([t("trk.recordsMatching"), num(m.total)]);
        if (view === "deaths") {
          facts.push([t("trk.recordsAll"), num(m.all_total)]);
          facts.push([t("trk.earliestRecorded"), m.earliest_recorded ? when(m.earliest_recorded) : "–"]);
          facts.push([t("trk.firstProfileRead"), m.first_profile_read ? when(m.first_profile_read) : t("trk.notReadYet")]);
          (m.sources || []).forEach(function (x) { facts.push([t("trk.deathSource." + x.source) === "trk.deathSource." + x.source ? x.source : t("trk.deathSource." + x.source), num(x.deaths)]); });
        } else {
          facts.push([t("trk.earliestRecorded"), m.first ? when(m.first) : "–"]);
          facts.push([t("trk.latestRecorded"), m.last ? when(m.last) : "–"]);
        }
        root.appendChild(h("dl", { class: "facts trk-facts" }, facts.map(function (x) { return h("div", null, h("dt", { text: x[0] }), h("dd", { text: x[1] })); })));
        var sig = ["hist", id, view, order, JSON.stringify(f)].join("|");
        var next = m.next_cursor || null;
        var pg = pager(sig, cursor, next, function (c) { return link({ cursor: c }); }, { total: m.total, size: SIZE });
        var rowsOf = view === "deaths" ? j.data.deaths : view === "sessions" ? j.data.sessions : j.data.history;
        root.appendChild(countLine(m.total, rowsOf.length, pg.page || 1, SIZE));
        if (view === "deaths") root.appendChild(table(deathCols(false), rowsOf, t("trk.view.deaths")));
        else if (view === "sessions") root.appendChild(table([
          { label: t("trk.col.login"), get: function (x) { return windowText(x.login_after, x.login_before); } },
          { label: t("trk.col.logout"), get: function (x) { return windowText(x.logout_after, x.logout_before); } },
          { label: t("trk.col.observed"), num: true, get: function (x) { return duration(x.observed_s); } },
          { label: t("trk.col.unknown"), num: true, get: function (x) { return x.unknown_s ? duration(x.unknown_s) : "–"; } },
          { label: t("trk.col.end"), get: function (x) { return t("trk.end." + x.end); } },
          { label: t("trk.col.world"), get: function (x) { return worldLink(x.world); } }], rowsOf, t("trk.view.sessions")));
        else root.appendChild(table([
          { label: t("trk.col.time"), get: function (x) { return when(x.at); } },
          { label: t("trk.col.category"), get: function (x) { return catName(x.category); } },
          { label: t("trk.col.value"), num: true, get: function (x) { return x.left_list ? t("trk.leftList") : num(x.value); } },
          { label: t("trk.col.rank"), num: true, get: function (x) { return x.rank == null ? "–" : "#" + num(x.rank); } },
          { label: t("trk.col.world"), get: function (x) { return worldLink(x.world); } }], rowsOf, t("trk.view.highscores")));
        root.appendChild(pg.node);
        root.appendChild(h("p", { class: "field-hint", text: t("trk.viewNote." + view) }));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function character() {
    var id = params.get("id");
    // Opened without a character (the page itself, as listed in the menu and sitemap) or by name (?name=, a shared or typed
    // address): the profile needs a character's record id, so the visitor is sent to the search or the directory.
    if (!id) {
      if (!available()) { clear(root).appendChild(errorBox({ kind: "unconfigured" })); return; }
      var name = (params.get("name") || "").replace(/\s+/g, " ").trim(), nameWorld = params.get("world") || "";
      if (name) {
        // tracker/character/?name=X[&world=W] (the Tibia profile's Recorded History link, shared addresses): the record that has
        // this name now, else the search for it (former names, other worlds, partial matches).
        clear(root).appendChild(loading());
        api("search?q=" + encodeURIComponent(name) + "&limit=20").then(function (j) {
          var hit = ((j.data && j.data.exact) || []).filter(function (x) { return x.current && x.character && (!nameWorld || x.character.world === nameWorld); })[0];
          if (hit) { location.replace(charHref(hit.character.id)); return; }
          location.replace(pageHref("hub", "q=" + encodeURIComponent(name)));
        }).catch(function () { location.replace(pageHref("hub", "q=" + encodeURIComponent(name))); });
        return;
      }
      clear(root).appendChild(h("div", { class: "notice" },
        h("p", { text: t("trk.pickCharacter") }),
        h("p", { class: "trk-actions" },
          h("a", { class: "btn btn-small", href: (paths().hub || "../") + (apiParam() ? "?" + apiParam().slice(1) : "") }, t("nav.item.trackerSearch")), " ",
          h("a", { class: "btn btn-small btn-quiet", href: (paths().directory || "../directory/") + (apiParam() ? "?" + apiParam().slice(1) : "") }, t("nav.item.trackerDirectory")))));
      return;
    }
    if (!/^[0-9a-f-]{36}$/.test(id)) { clear(root).appendChild(errorBox({ kind: "invalid" })); return; }
    if (HISTORY_VIEWS.indexOf(params.get("view")) >= 0) {
      if (isStatic()) { clear(root).appendChild(errorBox({ kind: "staticonly" })); return; }
      return characterHistoryView(id, params.get("view"));
    }
    var n = rangeDays();
    run(function () {
      return loadHistory(id, n).then(function (d) {
        clear(root);
        document.title = d.p.name + " – " + document.title;
        if (d.p.redirected) root.appendChild(h("p", { class: "notice", text: t("trk.redirected") }));
        root.appendChild(viewSwitch("history", d.p.name ? liveHref("character/" + d.p.name) : null, null));
        root.appendChild(profileHead(d.p));
        if (isStatic() && d.xp.from > d.from) root.appendChild(h("p", { class: "field-hint", text: t("trk.staticRange", { from: day(d.xp.from) }) }));
        root.appendChild(h("nav", { class: "trk-range", "aria-label": t("trk.range") }, RANGES.map(function (x) {
          return h("a", { class: "chip", href: "?id=" + encodeURIComponent(id) + "&days=" + x + apiParam(), "aria-current": x === n ? "page" : null, text: t("trk.lastDays", { n: x }) });
        })));
        historySections(d, 2).forEach(function (s) { root.appendChild(s); });
        root.appendChild(sourceLine(d.meta));
      });
    });
  }

  /**
   * The recorded history inside the Tibia data character profile (data-app.js): finds the record that holds this name on
   * this world now, then shows the same sections as the tracker profile. Returns false when the tracker is not available
   * on this page (not live), so the profile shows nothing about it.
   */
  function characterHistory(box, name, world) {
    if (!available()) return false;
    var n = 30;
    function show() {
      clear(box).appendChild(loading());
      api("search?q=" + encodeURIComponent(name) + "&limit=20").then(function (j) {
        var hit = (j.data.exact || []).filter(function (x) { return x.current && x.character && (!world || x.character.world === world); })[0];
        if (!hit) { clear(box).appendChild(empty(t("trk.notRecorded", { name: name }))); return null; }
        return loadHistory(hit.character.id, n).then(function (d) {
          clear(box);
          box.appendChild(h("div", { class: "trk-embed-head" },
            h("nav", { class: "trk-range", "aria-label": t("trk.range") }, RANGES.map(function (x) {
              return h("button", { type: "button", class: "chip", "aria-pressed": x === n ? "true" : "false", text: t("trk.lastDays", { n: x }), onclick: function () { n = x; show(); } });
            })),
            h("a", { class: "btn btn-small", href: charHref(d.id), text: t("trk.fullProfile") })));
          if (isStatic() && d.xp.from > d.from) box.appendChild(h("p", { class: "field-hint", text: t("trk.staticRange", { from: day(d.xp.from) }) }));
          historySections(d, 3).forEach(function (s) { box.appendChild(s); });
          box.appendChild(sourceLine(d.meta));
        });
      }).catch(function (e) {
        if (!e || !e.kind) { if (TF.dev) console.error(e); e = ApiError("server"); }
        clear(box).appendChild(errorBox(e, show));
      });
    }
    show();
    return true;
  }
  function eventDetail(e) {
    var d = e.data || {};
    if (e.kind === "name_change") return t("trk.detail.nameChange", { from: d.from || "?", to: d.to || "?" });
    if (e.kind === "world_transfer") return t("trk.detail.transfer", { from: d.from || "?", to: d.to || "?" });
    if (e.kind === "first_seen") return t("trk.detail.firstSeen", { name: d.name || "?", world: d.world || "?" });
    if (e.kind === "vocation_promotion") return t("trk.detail.promotion", { from: d.from || "?", to: d.to || "?" });
    return "";
  }
  function alertText(key) { return /^job_/.test(key) ? t("trk.alert.job", { job: key.slice(4) }) : t("trk.alert." + key); }
  function compact(v) { return new Intl.NumberFormat(LOCALE, { notation: "compact", maximumFractionDigits: 1 }).format(v); }

  function worldSelect(selected, onChange) {
    var sel = h("select", { class: "input", id: "trk-world", onchange: function () { onChange(sel.value); } }, h("option", { value: "", text: t("trk.allWorlds") }));
    api("worlds").then(function (j) {
      (Array.isArray(j.data) ? j.data : []).forEach(function (w) { if (w && w.name) sel.appendChild(h("option", { value: w.name, selected: w.name === selected ? true : null, text: w.name })); });
    }).catch(function () { /* the list stays "all worlds" */ });
    return h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-world", text: t("trk.col.world") }), sel);
  }
  function go(next) {
    var p = new URLSearchParams(location.search);
    Object.keys(next).forEach(function (k) { if (next[k] == null || next[k] === "") p.delete(k); else p.set(k, next[k]); });
    location.search = p.toString();
  }

  // Character directory: every tracked character, sorted on the server by any column (the whole matching dataset, not
  // one page), filtered by world, vocation and the start of the name, in pages of 50.
  var DIR_SORTS = ["name", "world", "vocation", "level", "last_seen"];
  var VOCATIONS = ["None", "Knight", "Elite Knight", "Paladin", "Royal Paladin", "Sorcerer", "Master Sorcerer", "Druid", "Elder Druid", "Monk", "Exalted Monk"];
  function directory() {
    var world = params.get("world") || "", cursor = params.get("cursor"), vocation = params.get("vocation") || "", q = (params.get("q") || "").trim();
    var stored = null; try { stored = JSON.parse(localStorage.getItem("trk-dir-sort") || "null"); } catch (e) { stored = null; }
    var sort = DIR_SORTS.indexOf(params.get("sort")) >= 0 ? params.get("sort") : stored && DIR_SORTS.indexOf(stored.sort) >= 0 ? stored.sort : "name";
    var dir = params.get("dir") === "desc" || params.get("dir") === "asc" ? params.get("dir") : stored && stored.sort === sort && stored.dir === "desc" ? "desc" : "asc";
    var SIZE = 50;
    function link(next) {
      var p = new URLSearchParams();
      var v = { world: world, vocation: vocation, q: q, sort: sort, dir: dir, cursor: null };
      Object.keys(next || {}).forEach(function (k) { v[k] = next[k]; });
      Object.keys(v).forEach(function (k) { if (v[k]) p.set(k, v[k]); });
      return "?" + p.toString() + apiParam();
    }
    run(function () {
      return api("characters?limit=" + SIZE + "&sort=" + sort + "&dir=" + dir + (world ? "&world=" + encodeURIComponent(world) : "") + (vocation ? "&vocation=" + encodeURIComponent(vocation) : "") +
        (q ? "&q=" + encodeURIComponent(q) : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "")).then(function (j) {
        clear(root);
        if (world) root.appendChild(worldBar(world, "characters", false));
        var qIn = h("input", { class: "input", id: "trk-dir-q", type: "search", value: q, maxlength: "29", autocomplete: "off", spellcheck: "false" });
        var vSel = h("select", { class: "input", id: "trk-voc", onchange: function () { location.search = link({ vocation: vSel.value }).slice(1); } },
          h("option", { value: "", text: t("trk.allVocations") }), VOCATIONS.map(function (v) { return h("option", { value: v, selected: v === vocation ? true : null, text: v }); }));
        root.appendChild(h("form", { class: "trk-filters", role: "search", onsubmit: function (e) { e.preventDefault(); location.search = link({ q: qIn.value.trim() }).slice(1); } },
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-dir-q", text: t("trk.nameStarts") }), qIn),
          worldSelect(world, function (w) { location.search = link({ world: w }).slice(1); }),
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-voc", text: t("trk.col.vocation") }), vSel),
          h("button", { type: "submit", class: "btn btn-small", text: t("trk.applyFilters") }),
          world || vocation || q ? h("a", { class: "btn btn-small btn-quiet", href: link({ world: "", vocation: "", q: "" }), text: t("trk.clearFilters") }) : null));
        var sig = ["dir", world, vocation, q, sort, dir].join("|");
        var pg = pager(sig, cursor, j.meta.next_cursor, function (c) { return link({ cursor: c }); }, { total: j.meta.total, size: SIZE });
        var cols = [
          { key: "name", label: t("trk.col.character"), get: function (c) { return charLink(c); } },
          { key: "world", label: t("trk.col.world"), get: function (c) { return worldLink(c.world); } },
          { key: "vocation", label: t("trk.col.vocation"), get: function (c) { return c.vocation || null; } },
          { key: "level", label: t("trk.col.level"), num: true, firstDir: "desc", get: function (c) { return num(c.level); } },
          { key: "last_seen", label: t("trk.col.lastSeen"), firstDir: "desc", get: function (c) { return c.last_seen ? h("time", { datetime: c.last_seen, text: when(c.last_seen) }) : t("trk.neverSeenOnline"); } },
        ];
        root.appendChild(countLine(j.meta.total, j.data.length, pg.page || 1, SIZE, pg.page == null ? null : null));
        root.appendChild(sortTable(cols, j.data, t("trk.directoryCaptionAll"), { server: true, key: sort, dir: dir, empty: t("trk.dirEmpty"),
          go: function (k, d) { try { localStorage.setItem("trk-dir-sort", JSON.stringify({ sort: k, dir: d })); } catch (e) { /* not remembered */ } location.search = link({ sort: k, dir: d, cursor: null }).slice(1); } }));
        root.appendChild(pg.node);
        root.appendChild(h("p", { class: "field-hint", text: t("trk.dirOrderNote") }));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function rankings() {
    var kind = params.get("kind") === "activity" ? "activity" : "xp";
    var period = ["day", "week", "month"].indexOf(params.get("period")) >= 0 ? params.get("period") : "day";
    var world = params.get("world") || "", cursor = params.get("cursor");
    run(function () {
      return api("rankings?kind=" + kind + "&period=" + period + "&limit=100" + (world ? "&world=" + encodeURIComponent(world) : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "")).then(function (j) {
        var d = j.data;
        var rpg = pager(["rank", kind, period, world].join("|"), cursor, j.meta.next_cursor || null, function (c) {
          return "?kind=" + kind + "&period=" + period + (world ? "&world=" + encodeURIComponent(world) : "") + (c ? "&cursor=" + encodeURIComponent(c) : "") + apiParam(); });
        clear(root);
        if (world) root.appendChild(worldBar(world, "rankings", false));
        root.appendChild(h("div", { class: "trk-filters" },
          h("div", { class: "chips", role: "group", "aria-label": t("trk.rankingKind") }, ["xp", "activity"].map(function (k) {
            return h("a", { class: "chip", href: "?kind=" + k + "&period=" + period + (world ? "&world=" + encodeURIComponent(world) : "") + apiParam(), "aria-current": k === kind ? "page" : null, text: t("trk.kindName." + k) });
          })),
          h("div", { class: "chips", role: "group", "aria-label": t("trk.period") }, ["day", "week", "month"].map(function (p) {
            return h("a", { class: "chip", href: "?kind=" + kind + "&period=" + p + (world ? "&world=" + encodeURIComponent(world) : "") + apiParam(), "aria-current": p === period ? "page" : null, text: t("trk.periodName." + p) });
          })),
          worldSelect(world, function (w) { go({ world: w }); })));
        root.appendChild(h("p", { class: "trk-ranked-by" }, h("strong", { text: t("trk.rankedBy", { value: kind === "xp" ? t("trk.col.netXp") : t("trk.col.observed") }) }),
          " · " + t("trk.periodKey", { key: d.key }) + (d.computed ? " · " + t("trk.computedAt", { time: when(d.computed) }) : "")));
        root.appendChild(h("p", { class: "field-hint", text: t(kind === "xp" ? "trk.eligibleXp" : "trk.eligibleActivity") }));
        root.appendChild(h("p", { class: "trk-cross" }, h("a", { href: liveHref("highscores/" + (world || "all") + "/experience/all/1") }, t("trk.highscoresLink"), " ", icon("arrow-right"))));
        root.appendChild(d.entries.length ? table([
          { label: t("trk.col.position"), num: true, get: function (e) { return num(e.position); } },
          { label: t("trk.col.character"), get: function (e) { return charLink(e.character); } },
          { label: t("trk.col.world"), get: function (e) { return worldLink(e.character.world); } },
          { label: kind === "xp" ? t("trk.col.netXp") : t("trk.col.observed"), num: true, get: function (e) { return kind === "xp" ? net(e.value) : hours(e.value); } },
          kind === "activity" ? { label: t("trk.col.upper"), num: true, get: function (e) { return hours(e.value_max); } } : null,
          { label: t("trk.col.coverage"), num: true, get: function (e) { return pct.format(e.coverage); } },
        ].filter(Boolean), d.entries, t("trk.rankingsCaption")) : empty(t("trk.noRanking")));
        if (d.entries.length) root.appendChild(rpg.node);
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  // ---------------------------------------------------------------- world population (one snapshot per complete Who's Online check)
  var POP_PERIODS = ["24h", "7d", "30d", "90d", "180d", "365d", "all"], POP_OVERVIEW = POP_PERIODS, POP_DETAIL = POP_PERIODS;
  function rangeLine(from, to, since, unit) {
    // The range actually shown (All Time: from the first recorded observation), and what one point stands for.
    return h("p", { class: "trk-range-line" },
      h("span", { text: t("trk.popShowing", { from: whenDay(from), to: whenDay(to) }) }),
      since ? h("span", { text: " · " + t("trk.popRecordedSince", { date: whenDay(since) }) }) : null,
      unit ? h("span", { text: " · " + t("trk.popResolution." + unit) }) : null);
  }
  function whenDay(iso) { var d = new Date(iso); return iso && !isNaN(d) ? new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium" }).format(d) : "–"; }
  function periodNav(period, href) {
    return h("nav", { class: "trk-range", "aria-label": t("trk.period") }, POP_PERIODS.map(function (p) {
      return h("a", { class: "chip", href: href(p), "aria-current": p === period ? "page" : null, text: periodLabel(p) });
    }));
  }

  /** All monitored worlds together over the period: one line with gaps, the peak and the low, and how many worlds each point covers. */
  function populationTotal(T, period) {
    var unit = T.unit, raw = T.points, pts = [];
    var step = unit === "hour" ? 3600000 : unit === "day" ? 86400000 : 7 * 86400000, prevT = null;
    var fmt = unit === "hour" ? new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", hour: "2-digit" }) : new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "2-digit", timeZone: "UTC" });
    var partial = 0;
    raw.forEach(function (r) {
      var tm = new Date(r[0]).getTime();
      if (prevT != null && tm - prevT > step * 1.5) pts.push({ label: "", value: null });
      if (T.worlds_max && r[2] < T.worlds_max) partial++;
      // A point that covers under 90% of the worlds is a partial check, not a drop in players: drawn as a gap that says so.
      var thin = T.worlds_max && r[2] < 0.9 * T.worlds_max;
      pts.push({ label: fmt.format(new Date(tm)), title: unit === "hour" ? when(r[0]) : whenDay(r[0]), value: thin ? null : r[1], raw: r[1], worlds: r[2], lo: r[3], hi: r[4], at: r[0], ms: tm,
        note: thin ? t("trk.popPartialPoint", { n: num(r[2]), max: num(T.worlds_max) }) : null });
      prevT = tm;
    });
    var out = [];
    out.push(tiles([
      [t("trk.popTotalAvg"), one(T.average), periodLabel(period)],
      [t("trk.popTotalPeak"), T.highest ? num(Math.round(T.highest.total)) : "–", T.highest ? t("trk.popHourOf", { time: when(T.highest.hour) }) : null],
      [t("trk.popTotalLow"), T.lowest ? num(Math.round(T.lowest.total)) : "–", T.lowest ? t("trk.popHourOf", { time: when(T.lowest.hour) }) : null],
      [t("trk.popCoverage"), T.hours_in_period ? pct.format(Math.min(1, T.hours_covered / T.hours_in_period)) : "–", t("trk.popCoverageNote", { n: num(T.hours_covered), all: num(T.hours_all_worlds) })],
    ]));
    var label = unit === "hour" ? t("trk.legendHourAvg") : unit === "day" ? t("trk.legendDayAvgTotal") : t("trk.legendWeekAvgTotal");
    out.push(chartBlock(t("trk.popTotalChart", { period: periodLabel(period) }),
      lineChart(pts, { label: t("trk.popTotalAlt", { n: num(raw.length) }), tick: function (v) { return compact(Math.round(v)); }, fmt: function (v) { return num(Math.round(v)); },
        time: { step: step, maxGap: step * 1.5, utc: unit !== "hour" } }),
      [legendItem("trk-sw-line", label), legendItem("trk-sw-gap", t("trk.legendGapPop"))],
      table([{ label: t("trk.col.time"), get: function (x) { return unit === "hour" ? when(x.at) : whenDay(x.at); } },
             { label: t("trk.col.online"), num: true, get: function (x) { return one(x.raw); } },
             unit === "hour" ? null : { label: t("trk.col.lowestHour"), num: true, get: function (x) { return one(x.lo); } },
             unit === "hour" ? null : { label: t("trk.col.highestHour"), num: true, get: function (x) { return one(x.hi); } },
             { label: t("trk.col.worldsCovered"), num: true, get: function (x) { return num(x.worlds); } }].filter(Boolean),
        pts.filter(function (x) { return x.at; }).reverse())));
    if (partial) out.push(h("p", { class: "field-hint", text: t("trk.popPartialNote", { n: num(partial), max: num(T.worlds_max) }) }));
    return h("section", { class: "data-section" }, h("h2", { class: "trk-section-title" }, t("trk.popTotalTitle"), tag("derived")),
      h("p", { class: "field-hint", text: t("trk.popTotalNote") }), rangeLine(T.from, T.to, T.recorded_since, { hour: "hourly", day: "daily", week: "weekly" }[unit]), out);
  }
  function periodLabel(p) { return t("trk.popPeriod." + p); }
  function whenShort(iso) { var d = new Date(iso); return isNaN(d) ? "–" : new Intl.DateTimeFormat(LOCALE, { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }).format(d); }
  function serverHour(hr) { return hr == null ? "–" : t("trk.serverHour", { h: (hr < 10 ? "0" : "") + hr }); }
  function one(v) { return v == null ? "–" : new Intl.NumberFormat(LOCALE, { maximumFractionDigits: 1 }).format(v); }
  function reliabilityNote(rel, days) {
    if (rel === "good") return null;
    return h("p", { class: "notice trk-reliability", role: "note", text: t("trk.reliability." + (rel || "none"), { days: num(days || 0) }) });
  }
  function worldHref(name, extra) { return (paths().worlds || "worlds/") + "?name=" + encodeURIComponent(name) + (extra || "") + apiParam(); }

  function populationOverview(pop, period) {
    var ws = pop.worlds.slice(), out = [];
    var withAvg = ws.filter(function (w) { return w.average != null && w.reliability !== "none"; }).sort(function (a, b) { return b.average - a.average; });
    var maxDays = ws.reduce(function (m, w) { return Math.max(m, w.days_with_data || 0); }, 0);
    var since = ws.map(function (w) { return w.recorded_since; }).filter(Boolean).sort()[0];
    var fresh = ws.filter(function (w) { return w.latest && Date.now() - new Date(w.latest.at).getTime() < 30 * 60000; });
    var nowSum = fresh.reduce(function (s, w) { return s + w.latest.online; }, 0);
    var byNow = fresh.slice().sort(function (a, b) { return b.latest.online - a.latest.online; });
    var reliable = withAvg.filter(function (w) { return w.reliability !== "insufficient"; });
    var notGood = withAvg.filter(function (w) { return w.reliability !== "good"; });
    var growing = ws.filter(function (w) { return w.change != null; }).sort(function (a, b) { return b.change - a.change; });
    out.push(h("p", { class: "field-hint", text: since ? t("trk.popSince", { date: when(since), days: num(maxDays) }) : t("trk.popNone") }));
    out.push(rangeLine(pop.from, pop.to, pop.recorded_since, pop.resolution === "day" ? "daily" : "hourly"));
    if (pop.resolution === "day") out.push(h("p", { class: "field-hint", text: t("trk.popNoHourProfile") }));
    // Announce short or patchy history whenever any world's figures rest on it (not only when some have under a day).
    if (notGood.length || !withAvg.length) out.push(reliabilityNote(withAvg.length ? "limited" : "none", maxDays));
    out.push(tiles([
      [t("trk.popNowTotal"), fresh.length ? num(nowSum) : "–", fresh.length ? t("trk.popNowWorlds", { n: fresh.length, total: ws.length }) : null],
      [t("trk.popNowBusiest"), byNow.length ? byNow[0].name + " · " + num(byNow[0].latest.online) : "–"],
      [t("trk.popNowQuietest"), byNow.length ? byNow[byNow.length - 1].name + " · " + num(byNow[byNow.length - 1].latest.online) : "–"],
      [t("trk.popAvgHighest"), reliable.length ? reliable[0].name + " · " + one(reliable[0].average) : "–", periodLabel(period)],
      [t("trk.popAvgLowest"), reliable.length ? reliable[reliable.length - 1].name + " · " + one(reliable[reliable.length - 1].average) : "–", periodLabel(period)],
      growing.length ? [t("trk.popGrowing"), growing[0].name + " · " + net(growing[0].change) + " %", t("trk.popAgainstPrev")] : null,
    ]));
    // Average population by world as bars (largest first), every world in the table below.
    var max = withAvg.length ? withAvg[0].average : 1;
    function bars(list) {
      return h("ol", { class: "trk-bars" }, list.map(function (w) {
        return h("li", null, h("a", { href: worldHref(w.name, "&period=" + period), text: w.name }),
          h("span", { class: "trk-bar-track", "aria-hidden": "true" }, h("span", { class: "trk-bar-fill" + (w.reliability === "insufficient" ? " trk-bar-thin" : ""), style: "width:" + Math.max(1, Math.round(100 * w.average / max)) + "%" })),
          h("span", { class: "trk-bar-value", text: one(w.average) }));
      }));
    }
    if (withAvg.length) out.push(h("figure", { class: "trk-figure" }, h("figcaption", { class: "trk-figcap", text: t("trk.popBarsTitle", { period: periodLabel(period) }) }),
      bars(withAvg.slice(0, 15)),
      withAvg.some(function (w) { return w.reliability === "insufficient"; }) ? h("p", { class: "trk-legend" }, legendItem("trk-sw-bar", t("trk.legendAvg")), legendItem("trk-sw-thin", t("trk.legendFirstObs"))) : null,
      withAvg.length > 15 ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.popBarsAll", { n: withAvg.length }) }), bars(withAvg.slice(15))) : null));
    var rel = { good: 3, limited: 2, insufficient: 1, none: 0 };
    var popSort = (function () { try { return JSON.parse(sessionStorage.getItem("trk-pop-sort") || "null"); } catch (e) { return null; } })() || { key: "average", dir: "desc" };
    out.push(sortTable([
      { key: "world", label: t("trk.col.world"), value: function (w) { return w.name; }, get: function (w) { return h("a", { href: worldHref(w.name, "&period=" + period) }, w.name); } },
      { key: "current", label: t("trk.col.current"), num: true, firstDir: "desc", value: function (w) { return w.latest ? w.latest.online : null; }, get: function (w) { return w.latest ? num(w.latest.online) : "–"; } },
      { key: "checked", label: t("trk.col.checked"), firstDir: "desc", value: function (w) { return w.latest ? Date.parse(w.latest.at) : null; }, get: function (w) { return w.latest ? whenShort(w.latest.at) : "–"; } },
      { key: "average", label: t("trk.col.average"), num: true, firstDir: "desc", value: function (w) { return w.average; }, get: function (w) { return one(w.average); } },
      { key: "highest", label: t("trk.col.highest"), num: true, firstDir: "desc", value: function (w) { return w.highest; }, get: function (w) { return num(w.highest); } },
      { key: "lowest", label: t("trk.col.lowest"), num: true, firstDir: "desc", value: function (w) { return w.lowest; }, get: function (w) { return num(w.lowest); } },
      pop.previous ? { key: "change", label: t("trk.col.changePrev"), num: true, firstDir: "desc", value: function (w) { return w.change; }, get: function (w) { return w.change == null ? "–" : net(w.change) + " %"; } } : null,
      pop.resolution === "day" ? null : { key: "peak", label: t("trk.col.peakHour"), value: function (w) { return w.peak_hour; }, get: function (w) { return serverHour(w.peak_hour); } },
      pop.resolution === "day" ? null : { key: "quiet", label: t("trk.col.quietHour"), value: function (w) { return w.quiet_hour; }, get: function (w) { return serverHour(w.quiet_hour); } },
      { key: "weekday", label: t("trk.col.weekdayAvg"), num: true, firstDir: "desc", value: function (w) { return w.weekday_average; }, get: function (w) { return one(w.weekday_average); } },
      { key: "weekend", label: t("trk.col.weekendAvg"), num: true, firstDir: "desc", value: function (w) { return w.weekend_average; }, get: function (w) { return one(w.weekend_average); } },
      { key: "snapshots", label: t("trk.col.snapshots"), num: true, firstDir: "desc", value: function (w) { return w.snapshots; }, get: function (w) { return num(w.snapshots); } },
      { key: "data", label: t("trk.col.data"), firstDir: "desc", value: function (w) { return rel[w.reliability]; }, get: function (w) { return badge("pop_" + w.reliability); } },
    ].filter(Boolean), ws, t("trk.popTableCaption"), { key: popSort.key, dir: popSort.dir,
      onChange: function (k, d) { try { sessionStorage.setItem("trk-pop-sort", JSON.stringify({ key: k, dir: d })); } catch (e) { /* not kept */ } } }));
    return h("section", { class: "data-section" }, h("h2", { class: "trk-section-title" }, t("trk.popTitle"), tag("derived")),
      h("p", { class: "field-hint", text: t("trk.popNote") }), out);
  }

  function populationDetail(pd, period, name) {
    var s = pd.summary, out = [], prev = pd.previous;
    out.push(periodNav(period, function (p) { return "?name=" + encodeURIComponent(name) + "&period=" + p + apiParam(); }));
    out.push(rangeLine(pd.from, pd.to, pd.recorded_since, { snapshot: "snapshot", hour: "hourly", day: "daily", month: "monthly" }[pd.series.unit]));
    out.push(h("p", { class: "field-hint", text: pd.recorded_since ? t("trk.popWorldSince", { date: when(pd.recorded_since), n: num(pd.snapshots_total) }) : t("trk.popNone") }));
    var rn = reliabilityNote(s.reliability, s.days_with_data);
    if (rn) out.push(rn);
    var change = prev && prev.average != null && s.average != null && prev.reliability !== "insufficient" && s.reliability !== "insufficient" ? (s.average - prev.average) / prev.average : null;
    out.push(tiles([
      [t("trk.popLatest"), pd.latest ? num(pd.latest.online) : "–", pd.latest ? t("trk.checkedAt", { time: when(pd.latest.at) }) : null],
      [t("trk.popAverage"), one(s.average), t("trk.popOver", { period: periodLabel(period), n: num(s.snapshots) })],
      [t("trk.popHighest"), num(s.highest), s.highest_at ? when(s.highest_at) : null],
      [t("trk.popLowest"), num(s.lowest), s.lowest_at ? when(s.lowest_at) : null],
      [t("trk.popPeak"), serverHour(s.peak_hour), s.quiet_hour != null ? t("trk.popQuiet", { hour: serverHour(s.quiet_hour) }) : null],
      [t("trk.popWeekdayWeekend"), s.weekday_average != null || s.weekend_average != null ? one(s.weekday_average) + " / " + one(s.weekend_average) : "–"],
      prev ? [t("trk.popChange"), change == null ? "–" : new Intl.NumberFormat(LOCALE, { style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 1 }).format(change),
        t("trk.popChangeNote", { avg: one(prev.average) })] : null,
    ]));
    // History: the series with gaps where no complete check exists (never drawn as zero).
    var pts = [], unit = pd.series.unit, raw = pd.series.points;
    var fmtTime = new Intl.DateTimeFormat(LOCALE, { timeStyle: "short" }), fmtDay = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short" });
    var fmtDayHour = new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", hour: "numeric" });
    var multiDay = raw.length > 1 && unit === "snapshot" && new Date(raw[raw.length - 1][0]) - new Date(raw[0][0]) > 36 * 3600000;
    if (unit === "month") {
      raw.forEach(function (r) { pts.push({ label: r[0], value: r[1], lo: r[2], hi: r[3], at: r[0], isMonth: true }); });
    } else if (unit === "day") {
      var byD = {};
      raw.forEach(function (r) { byD[r[0]] = r; });
      var first = raw.length ? raw[0][0] : null, last = raw.length ? raw[raw.length - 1][0] : null;
      (first ? daysBetween(first, last) : []).forEach(function (x) { var r = byD[x]; pts.push({ label: day(x), value: r ? r[1] : null, lo: r && r[2], hi: r && r[3], at: x, isDay: true }); });
    } else {
      var step = unit === "hour" ? 3600000 : 300000, prevT = null;
      raw.forEach(function (r) {
        var tm = new Date(r[0]).getTime();
        if (prevT != null && tm - prevT > step * 3) pts.push({ label: "", value: null });
        pts.push({ label: unit === "hour" ? fmtDay.format(new Date(tm)) : multiDay ? fmtDayHour.format(new Date(tm)) : fmtTime.format(new Date(tm)), title: when(r[0]), value: r[1], lo: r[2], hi: r[3], at: r[0], ms: tm });
        prevT = tm;
      });
    }
    out.push(chartBlock(t("trk.popHistoryChart", { period: periodLabel(period) }), lineChart(pts, { label: t("trk.popHistoryAlt", { n: num(s.snapshots) }), tick: function (v) { return num(Math.round(v)); }, fmt: one,
      time: unit === "hour" || unit === "snapshot" ? { step: unit === "hour" ? 3600000 : 300000, maxGap: (unit === "hour" ? 3600000 : 300000) * 3 } : null }),
      [legendItem("trk-sw-line", t(unit === "snapshot" ? "trk.legendSnapshot" : unit === "hour" ? "trk.legendHourAvg" : unit === "month" ? "trk.legendMonthAvg" : "trk.legendDayAvg")), legendItem("trk-sw-gap", t("trk.legendGapPop"))],
      table([{ label: t("trk.col.time"), get: function (x) { return x.at ? (x.isMonth ? x.at : x.isDay ? whenDay(x.at + "T12:00:00Z") : when(x.at)) : "–"; } },
             { label: unit === "snapshot" ? t("trk.col.online") : t("trk.col.average"), num: true, get: function (x) { return x.value == null ? t("trk.noData") : one(x.value); } },
             unit === "snapshot" ? null : { label: t("trk.col.lowest"), num: true, get: function (x) { return x.lo == null ? "–" : num(x.lo); } },
             unit === "snapshot" ? null : { label: t("trk.col.highest"), num: true, get: function (x) { return x.hi == null ? "–" : num(x.hi); } }].filter(Boolean),
        pts.filter(function (x) { return x.at; }).reverse())));
    // Typical day and week (server time), each bucket with the number of days behind it.
    var wn = weekdayNames();
    out.push(h("div", { class: "trk-grid2" },
      chartBlock(t("trk.popByHour"), barChart(s.by_hour.map(function (x) { return { label: String(x.hour), value: x.average, gap: x.average == null }; }), { label: t("trk.popByHourAlt"), tick: function (v) { return num(Math.round(v)); } }),
        [legendItem("trk-sw-bar", t("trk.legendAvg")), legendItem("trk-sw-gap", t("trk.legendGapPop"))],
        table([{ label: t("trk.col.hour"), get: function (x) { return serverHour(x.hour); } }, { label: t("trk.col.average"), num: true, get: function (x) { return x.average == null ? t("trk.noData") : one(x.average); } },
               { label: t("trk.col.daysData"), num: true, get: function (x) { return num(x.days); } }], s.by_hour)),
      chartBlock(t("trk.popByWeekday"), barChart(s.by_weekday.map(function (x) { return { label: wn[x.weekday], value: x.average, gap: x.average == null }; }), { label: t("trk.popByWeekdayAlt"), tick: function (v) { return num(Math.round(v)); } }),
        [legendItem("trk-sw-bar", t("trk.legendAvg")), legendItem("trk-sw-gap", t("trk.legendGapPop"))],
        table([{ label: t("trk.col.weekday"), get: function (x) { return wn[x.weekday]; } }, { label: t("trk.col.average"), num: true, get: function (x) { return x.average == null ? t("trk.noData") : one(x.average); } },
               { label: t("trk.col.daysData"), num: true, get: function (x) { return num(x.days); } }], s.by_weekday))));
    if (pd.monthly.length) out.push(h("details", { class: "trk-data", open: pd.monthly.length > 1 ? true : null }, h("summary", { text: t("trk.popMonthly") }), table([
      { label: t("trk.col.month"), get: function (m) { return m.month; } },
      { label: t("trk.col.average"), num: true, get: function (m) { return one(m.average); } },
      { label: t("trk.col.lowest"), num: true, get: function (m) { return num(m.lowest); } },
      { label: t("trk.col.highest"), num: true, get: function (m) { return num(m.highest); } },
      { label: t("trk.col.hoursData"), num: true, get: function (m) { return num(m.hours); } },
    ], pd.monthly.slice().reverse())));
    return h("section", { class: "data-section" }, h("h2", { class: "trk-section-title" }, t("trk.popWorldTitle"), tag("derived")),
      h("p", { class: "field-hint", text: t("trk.popWorldNote") }), out);
  }

  function worlds() {
    var name = params.get("name");
    if (name) return worldDetail(name);
    var period = POP_OVERVIEW.indexOf(params.get("period")) >= 0 ? params.get("period") : "30d";
    run(function () {
      var soft = function (e) { if (e.kind === "notfound") return null; throw e; };
      return Promise.all([api("worlds"), api("population?period=" + period).catch(soft), api("population/total?period=" + period).catch(soft),
        isStatic() ? null : api("world-changes?limit=50").catch(function () { return null; })]).then(function (all) {
        var j = all[0];
        clear(root);
        root.appendChild(viewSwitch("history", liveHref("worlds"), null));
        root.appendChild(periodNav(period, function (p) { return "?period=" + p + apiParam(); }));
        if (all[2]) root.appendChild(populationTotal(all[2].data, period));
        if (all[1]) root.appendChild(populationOverview(all[1].data, period));
        var wc = all[3];
        if (wc && wc.meta) root.appendChild(section(t("trk.wc.title"), wc.data.length ? table([
          { label: t("trk.col.time"), get: function (c) { return when(c.at); } },
          { label: t("trk.col.world"), get: function (c) { return worldLink(c.world); } },
          { label: t("trk.col.kind"), get: function (c) { return t("trk.world.field." + c.field); } },
          { label: t("trk.col.from"), get: function (c) { return worldValue(c.field, c.old_value); } },
          { label: t("trk.col.to"), get: function (c) { return worldValue(c.field, c.new_value); } }], wc.data, t("trk.wc.title"))
          : empty(t("trk.wc.none", { date: wc.meta.recorded_since ? when(wc.meta.recorded_since) : "–", n: num(wc.meta.worlds) })), t("trk.wc.note")));
        root.appendChild(h("section", { class: "data-section" }, h("h2", { class: "trk-section-title" }, t("trk.monitoringTitle"), tag("collected")), sortTable([
          { key: "world", label: t("trk.col.world"), value: function (w) { return w.name; }, get: function (w) { return worldLink(w.name); } },
          { key: "status", label: t("trk.col.status"), value: function (w) { return w.status; }, get: function (w) { return badge(w.status === "online" ? "online" : "offline"); } },
          { key: "online", label: t("trk.col.online"), num: true, firstDir: "desc", value: function (w) { return w.online; }, get: function (w) { return num(w.online); } },
          { key: "poll", label: t("trk.col.lastPoll"), firstDir: "desc", value: function (w) { return w.last_usable_poll ? Date.parse(w.last_usable_poll) : null; }, get: function (w) { return freshText(w.last_usable_poll); } },
          { key: "polls", label: t("trk.col.pollsToday"), num: true, firstDir: "desc", value: function (w) { return w.polls_today ? w.usable_polls_today / w.polls_today : null; }, get: function (w) { return w.polls_today ? num(w.usable_polls_today) + " / " + num(w.polls_today) : "–"; } },
          { key: "coverage", label: t("trk.col.coverageYesterday"), num: true, firstDir: "desc", value: function (w) { return w.roster_coverage_yesterday; }, get: function (w) { return w.roster_coverage_yesterday == null ? "–" : pct.format(w.roster_coverage_yesterday); } },
          { key: "generation", label: t("trk.col.lastGeneration"), firstDir: "desc", value: function (w) { return w.last_highscore_generation ? Date.parse(w.last_highscore_generation) : null; }, get: function (w) { return when(w.last_highscore_generation); } },
        ], j.data, t("trk.worldsCaption"), { key: "world", dir: "asc" })));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  /** A world detail value as text: the record with its time, the quest titles as a count, the rest as given. */
  function worldValue(f, v) { return v == null ? "–" : f === "record" ? num(v.players) + (v.at ? " (" + when(v.at) + ")" : "") : f === "quest_titles" ? num(v.length) : String(v); }
  function worldDetail(name) {
    var period = POP_DETAIL.indexOf(params.get("period")) >= 0 ? params.get("period") : "30d";
    run(function () {
      return Promise.all([api("worlds/" + encodeURIComponent(name)),
        api("worlds/" + encodeURIComponent(name) + "/population?period=" + period).catch(function (e) { if (e.kind === "notfound") return null; throw e; })]).then(function (all) {
        var w = all[0].data, j = all[0];
        clear(root);
        rememberWorld(w.name);
        root.appendChild(viewSwitch("history", liveHref("world/" + w.name), null));
        var switchSel = worldSelect(w.name, function (n) { location.search = n ? "?name=" + enc(n) + apiParam() : apiParam().replace(/^&/, "?"); }).querySelector("select");
        switchSel.removeAttribute("id");
        root.appendChild(worldBar(w.name, "overview", false, switchSel));
        root.appendChild(h("div", { class: "trk-head framed" }, h("h2", { class: "trk-name", text: w.name }),
          h("p", { class: "trk-sub" }, [w.location, w.pvp_type].filter(Boolean).join(" · "), " ", badge(w.status === "online" ? "online" : "offline"))));
        // The world page's details (record, creation, BattlEye, quest titles) and every recorded change (2026-12-01).
        var dt = w.details;
        if (dt) root.appendChild(tiles([
          [t("trk.world.created"), calDate(dt.creation_date)],
          [t("trk.world.record"), dt.record ? num(dt.record.players) : "–", dt.record && dt.record.at ? when(dt.record.at) : null],
          [t("trk.world.transfer"), dt.transfer_type || "–"],
          [t("trk.world.battleye"), dt.battleye ? (dt.battleye_date ? calDate(dt.battleye_date) : t("trk.world.yes")) : t("trk.world.no")]]));
        if (dt && dt.quest_titles && dt.quest_titles.length) root.appendChild(section(t("trk.world.questTitles") + " (" + num(dt.quest_titles.length) + ")", h("p", { text: dt.quest_titles.join(" · ") })));
        if (w.history && w.history.length) {
          var shown = function (f, v) { return v == null ? "–" : f === "record" ? num(v.players) + (v.at ? " (" + when(v.at) + ")" : "") : f === "quest_titles" ? num(v.length) : String(v); };
          root.appendChild(section(t("trk.world.changes"), h("details", { class: "trk-data" }, h("summary", { text: t("trk.world.changesN", { n: num(w.history.length) }) }), table([
            { label: t("trk.col.time"), get: function (c) { return when(c.at); } },
            { label: t("trk.col.kind"), get: function (c) { return t("trk.world.field." + c.field); } },
            { label: t("trk.col.from"), get: function (c) { return shown(c.field, c.old_value); } },
            { label: t("trk.col.to"), get: function (c) { return shown(c.field, c.new_value); } }], w.history)), t("trk.world.changesNote")));
        }
        if (all[1]) root.appendChild(populationDetail(all[1].data, period, w.name));
        // Online players over 24 h; unusable polls are gaps (unknown, not zero).
        var pts = w.polls_24h.map(function (p) { return { label: new Intl.DateTimeFormat(LOCALE, { timeStyle: "short" }).format(new Date(p.at)), title: when(p.at), ms: Date.parse(p.at), value: p.outcome === "ok" || p.outcome === "world_offline" ? p.online : null, p: p }; });
        root.appendChild(section(t("trk.onlineTitle"), chartBlock(t("trk.onlineChart"), lineChart(pts, { label: t("trk.onlineChartAlt"), tick: function (v) { return num(Math.round(v)); }, time: {} }),
          [legendItem("trk-sw-line", t("trk.legendOnline")), legendItem("trk-sw-gap", t("trk.legendGapPoll"))],
          table([{ label: t("trk.col.time"), get: function (x) { return when(x.p.at); } }, { label: t("trk.col.outcome"), get: function (x) { return t("trk.outcome." + x.p.outcome); } },
                 { label: t("trk.col.online"), num: true, get: function (x) { return x.value == null ? t("trk.noData") : num(x.value); } },
                 { label: t("trk.col.logins"), num: true, get: function (x) { return num(x.p.logins); } }, { label: t("trk.col.logouts"), num: true, get: function (x) { return num(x.p.logouts); } }], pts.slice().reverse()))));
        root.appendChild(section(t("trk.coverageTitle"), table([
          { label: t("trk.col.day"), get: function (d) { return day(d.day); } },
          { label: t("trk.col.coverage"), num: true, get: function (d) { return pct.format(d.roster_coverage); } },
          { label: t("trk.col.gaps"), get: function (d) { return d.gaps.length ? d.gaps.map(function (g) { return t("trk.between", { from: when(g[0]), to: when(g[1]) }); }).join("; ") : t("trk.noGaps"); } },
          { label: t("trk.col.peak"), num: true, get: function (d) { return num(d.peak_online); } },
          { label: t("trk.col.sweeps"), num: true, get: function (d) { return num(d.complete_sweeps) + " / " + num(d.sweeps); } },
          { label: t("trk.col.boundary"), get: function (d) { return d.xp_boundary_start ? when(d.xp_boundary_start) : t("trk.noData"); } },
        ], w.daily), t("trk.coverageNote")));
        root.appendChild(section(t("trk.sweepsTitle"), table([
          { label: t("trk.col.started"), get: function (s) { return when(s.started_at); } },
          { label: t("trk.col.list"), get: function (s) { return s.category && s.category !== "experience" ? catName(s.category) : t("trk.list." + s.vocation); } },
          { label: t("trk.col.state"), get: function (s) { return badge(s.state); } },
          { label: t("trk.col.generation"), get: function (s) { return when(s.generation_at); } },
          { label: t("trk.col.pages"), num: true, get: function (s) { return num(s.pages_ok) + " / " + num(s.total_pages); } },
          { label: t("trk.col.changes"), num: true, get: function (s) { return num(s.changes); } },
        ], w.sweeps)));
        if (w.vocation_filter_coverage.length) root.appendChild(section(t("trk.filtersTitle"), table([
          { label: t("trk.col.time"), get: function (c) { return when(c.measured_at); } },
          { label: t("trk.col.list"), get: function (c) { return t("trk.list." + c.vocation); } },
          { label: t("trk.col.available"), get: function (c) { return c.available ? t("js.yes") : t("js.no"); } },
          { label: t("trk.col.added"), num: true, get: function (c) { return num(c.unique_added); } },
          { label: t("trk.col.note"), get: function (c) { return c.available ? "–" : t("trk.filters.restricted"); } },
        ], w.vocation_filter_coverage)));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function health() {
    run(function () {
      return api("health").then(function (j) {
        var d = j.data;
        clear(root);
        root.appendChild(h("div", { class: "trk-head framed" }, h("h2", { class: "trk-name" }, t("trk.serviceStatus"), " ", badge(d.status)),
          h("dl", { class: "facts" },
            h("div", null, h("dt", { text: t("trk.lastPollLabel") }), h("dd", null, freshText(d.last_usable_roster_poll, 900, 3600))),
            h("div", null, h("dt", { text: t("trk.lastSweep") }), h("dd", null, freshText(d.last_complete_sweep, 3 * 3600, 12 * 3600))),
            d.characters != null ? h("div", null, h("dt", { text: t("trk.charactersTracked") }), h("dd", { text: num(d.characters) })) : null,
            d.worlds != null ? h("div", null, h("dt", { text: t("trk.worldsMonitored") }), h("dd", { text: num(d.worlds) })) : null,
            h("div", null, h("dt", { text: t("trk.vocationFilters") }), h("dd", { text: t("trk.filters." + d.vocation_filters) })))));
        root.appendChild(h("p", { class: "field-hint", text: t("trk.freshLegend") }));
        root.appendChild(section(t("trk.alertsTitle"), d.alerts.length ? table([
          { label: t("trk.col.state"), get: function (a) { return badge(a.severity); } },
          { label: t("trk.col.note"), get: function (a) { return alertText(a.alert_key); } },
          { label: t("trk.col.since"), get: function (a) { return when(a.first_at); } },
        ], d.alerts) : empty(t("trk.noAlerts"))));
        var outcome = Object.keys(d.roster_polls_today).map(function (k) { return { k: k, n: d.roster_polls_today[k] }; });
        root.appendChild(section(t("trk.pollsTitle"), table([
          { label: t("trk.col.outcome"), get: function (r) { return t("trk.outcome." + r.k); } }, { label: t("trk.col.count"), num: true, get: function (r) { return num(r.n); } },
        ], outcome), t("trk.pollsNote")));
        // Highscore lists today: experience (XP history, hourly) and the other categories (character discovery, daily).
        var lists = [["trk.listsExperience", d.sweeps_today || {}], ["trk.listsOther", d.category_sweeps_today || {}]];
        root.appendChild(section(t("trk.listsTitle"), table([
          { label: t("trk.col.list"), get: function (r) { return t(r[0]); } },
          { label: t("trk.col.complete"), num: true, get: function (r) { return num(r[1].complete || 0); } },
          { label: t("trk.col.other"), num: true, get: function (r) { var n = 0; Object.keys(r[1]).forEach(function (k) { if (k !== "complete") n += r[1][k]; }); return num(n); } },
        ], lists), t("trk.listsNote")));
        // Administrator detail (jobs, usage) is only in the private health answer; the public one leaves it out.
        if (d.jobs) root.appendChild(section(t("trk.jobsTitle"), table([
          { label: t("trk.col.job"), get: function (r) { return r.job; } }, { label: t("trk.col.lastOk"), get: function (r) { return when(r.last_ok); } },
          { label: t("trk.col.failures"), num: true, get: function (r) { return num(r.consecutive_failures); } },
        ], d.jobs)));
        var u = d.usage;
        if (u) root.appendChild(section(t("trk.usageTitle"), table([
          { label: t("trk.col.metric"), get: function (r) { return t("trk.metric." + r.k); } },
          { label: t("trk.col.monthToDate"), num: true, get: function (r) { return num(u.month_to_date[r.k]); } },
          { label: t("trk.col.projected"), num: true, get: function (r) { return u.projected_month[r.k] == null ? "–" : num(u.projected_month[r.k]); } },
          { label: t("trk.col.allowance"), num: true, get: function (r) { return u.allowance[r.k] == null ? "–" : num(u.allowance[r.k]); } },
        ], ["requests", "tibiadata_requests", "d1_rows_written", "d1_rows_read", "r2_puts"].map(function (k) { return { k: k }; })), t("trk.usageNote")));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  // ---------------------------------------------------------------- guilds (directory, profiles, rankings)
  var GUILD_SORTS = ["name", "founded", "age", "members", "discovered", "updated"];
  var GUILD_RANKINGS = ["oldest", "largest", "largest_recorded", "gained", "lost", "growth", "tenure", "tracked"];
  function guildHref(id) { return (paths().guilds || "guilds/") + "?id=" + encodeURIComponent(id) + apiParam(); }
  function guildLink(g) { return g && g.id ? h("a", { href: guildHref(g.id) }, g.name) : (g && g.name) || "–"; }
  function ageText(a) { return a ? t("trk.guild.ageYmd", { y: a.years, m: a.months, d: a.days }) : "–"; }
  function dateText(s) {
    if (!s) return "–";
    return new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z"));
  }
  function guildState(s) { return badge("guild_" + s); }
  function spanText(d) {
    if (!d) return "–";
    if (d.end && d.days_max != null) return t("trk.guild.durationBounded", { a: num(d.days_official != null ? d.days_official : d.days_observed_min), b: num(d.days_max) });
    if (d.days_official != null) return t("trk.guild.durationOfficial", { n: num(d.days_official) });
    return t("trk.guild.durationObserved", { n: num(d.days_observed_min) });
  }
  function startText(m) { return m.joined ? dateText(m.joined) : t("trk.guild.firstObserved", { date: when(m.first_seen) }); }
  function memberEventText(e) {
    var d = e.data || {}, who = e.character ? charLink(e.character) : null;
    var extra = e.kind === "rank_changed" || e.kind === "title_changed" || e.kind === "name_changed" ? " (" + (d.from || "–") + " → " + (d.to || "–") + ")"
      : e.kind === "left" && d.reason ? " (" + t("trk.guild.endReason." + d.reason) + ")" : e.effective ? " (" + t("trk.guild.sourceDate", { date: dateText(e.effective) }) + ")" : "";
    return [who, extra, e.after ? h("span", { class: "trk-when", text: " · " + windowText(e.after, e.at) }) : null];
  }

  function guilds() {
    var id = params.get("id");
    if (id) { if (!/^[0-9a-f-]{36}$/.test(id)) { clear(root).appendChild(errorBox({ kind: "invalid" })); return; } guildProfile(id); return; }
    // ?name=X[&world=W] (the Tibia guild page's Recorded History link): the recorded guild of that exact name, else the directory
    // searched for it.
    var gname = (params.get("name") || "").replace(/\s+/g, " ").trim();
    if (gname) {
      var gworld = params.get("world") || "";
      var toSearch = function () { location.replace(pageHref("guilds", "q=" + encodeURIComponent(gname) + (gworld ? "&world=" + encodeURIComponent(gworld) : ""))); };
      if (gname.length < 2 || gname.length > 40) { toSearch(); return; }
      clear(root).appendChild(loading());
      api("guilds?limit=50&sort=name&q=" + encodeURIComponent(gname) + (gworld ? "&world=" + encodeURIComponent(gworld) : "")).then(function (j) {
        var hit = (Array.isArray(j.data) ? j.data : []).filter(function (g) { return g.id && String(g.name).toLowerCase() === gname.toLowerCase() && (!gworld || g.world === gworld); })[0];
        if (hit) location.replace(guildHref(hit.id)); else toSearch();
      }).catch(toSearch);
      return;
    }
    var view = params.get("view") === "rankings" ? "rankings" : "directory";
    var tabs = h("div", { class: "chips", role: "group", "aria-label": t("trk.guild.views") }, ["directory", "rankings"].map(function (v) {
      return h("a", { class: "chip", href: "?view=" + v + apiParam(), "aria-current": v === view ? "page" : null, text: t("trk.guild.view." + v) });
    }));
    if (view === "rankings") return guildRankings(tabs);
    var q = params.get("q") || "", world = params.get("world") || "", state = params.get("state") || "", sort = GUILD_SORTS.indexOf(params.get("sort")) >= 0 ? params.get("sort") : "name";
    var cursor = params.get("cursor");
    rememberWorld(world);
    var qp = "limit=50&sort=" + sort + (q ? "&q=" + encodeURIComponent(q) : "") + (world ? "&world=" + encodeURIComponent(world) : "") + (state ? "&state=" + state : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    run(function () {
      return Promise.all([api("guilds?" + qp), api("guild-discovery").catch(function () { return null; })]).then(function (a) {
        var j = a[0], prog = a[1] && a[1].data;
        clear(root);
        root.appendChild(viewSwitch("history", liveHref("guilds/" + liveWorld(world)), null));
        if (world) root.appendChild(worldBar(world, "guilds", false));
        root.appendChild(tabs);
        if (prog && !prog.initial.complete) root.appendChild(h("p", { class: "notice", text: t("trk.guild.progress", { p: prog.initial.percent, g: num(prog.guilds.profiled), n: num(prog.guilds.total) }) }));
        var input = h("input", { class: "input", id: "trk-guild-q", type: "search", value: q, minlength: "2", maxlength: "40", autocomplete: "off" });
        var sortSel = h("select", { class: "input", id: "trk-guild-sort" }, GUILD_SORTS.map(function (s) { return h("option", { value: s, selected: s === sort ? true : null, text: t("trk.guild.sort." + s) }); }));
        var form = h("form", { class: "trk-filters", role: "search", onsubmit: function (e) { e.preventDefault(); go({ q: input.value.trim(), sort: sortSel.value, cursor: null }); } },
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-guild-q", text: t("trk.guild.search") }), input),
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-guild-sort", text: t("trk.guild.sortBy") }), sortSel),
          worldSelect(world, function (w) { go({ world: w, cursor: null }); }),
          h("button", { class: "btn btn-small", type: "submit", text: t("trk.guild.apply") }));
        root.appendChild(form);
        root.appendChild(h("div", { class: "chips", role: "group", "aria-label": t("trk.guild.stateFilter") }, ["", "active", "formation", "unavailable"].map(function (s) {
          var p2 = new URLSearchParams(location.search); if (s) p2.set("state", s); else p2.delete("state"); p2.delete("cursor");
          return h("a", { class: "chip", href: "?" + p2.toString(), "aria-current": s === state ? "page" : null, text: s ? t("trk.state." + ("guild_" + s)) : t("trk.guild.allStates") });
        })));
        root.appendChild(h("p", { class: "field-hint", text: t("trk.guild.total", { n: num(j.meta.total) }) }));
        root.appendChild(table([
          { label: t("trk.guild.col.guild"), get: function (g) { return guildLink(g); } },
          { label: t("trk.col.world"), get: function (g) { return worldLink(g.world); } },
          { label: t("trk.col.state"), get: function (g) { return guildState(g.state); } },
          { label: t("trk.guild.col.founded"), get: function (g) { return dateText(g.founded); } },
          { label: t("trk.guild.col.age"), get: function (g) { return ageText(g.age); } },
          { label: t("trk.guild.col.members"), num: true, get: function (g) { return num(g.members); } },
          { label: t("trk.guild.col.discovered"), get: function (g) { return when(g.first_discovered); } },
          { label: t("trk.guild.col.updated"), get: function (g) { return when(g.profile_updated); } },
        ], j.data, t("trk.guild.caption")));
        var base = new URLSearchParams(location.search); base.delete("cursor");
        root.appendChild(h("p", { class: "trk-pager" },
          cursor ? h("a", { class: "btn btn-small", href: "?" + base.toString(), text: t("trk.firstPage") }) : null,
          j.meta.next_cursor ? h("a", { class: "btn btn-small", href: "?" + base.toString() + (base.toString() ? "&" : "") + "cursor=" + encodeURIComponent(j.meta.next_cursor), text: t("trk.nextPage") }) : null));
        root.appendChild(h("p", { class: "field-hint", text: t("trk.guild.foundedNote") }));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function guildRankings(tabs) {
    var kind = GUILD_RANKINGS.indexOf(params.get("kind")) >= 0 ? params.get("kind") : "oldest", world = params.get("world") || "";
    var days = [7, 30, 90, 365].indexOf(parseInt(params.get("days"), 10)) >= 0 ? parseInt(params.get("days"), 10) : 30;
    var windowed = ["gained", "lost", "growth"].indexOf(kind) >= 0;
    run(function () {
      return api("guild-rankings?kind=" + kind + "&limit=100" + (world ? "&world=" + encodeURIComponent(world) : "") + (windowed ? "&days=" + days : "")).then(function (j) {
        clear(root);
        root.appendChild(viewSwitch("history", liveHref("guilds/" + liveWorld(world)), null));
        root.appendChild(tabs);
        var link = function (k, d) { return "?view=rankings&kind=" + k + (world ? "&world=" + encodeURIComponent(world) : "") + (d ? "&days=" + d : "") + apiParam(); };
        root.appendChild(h("div", { class: "trk-filters" },
          h("div", { class: "chips", role: "group", "aria-label": t("trk.rankingKind") }, GUILD_RANKINGS.map(function (k) { return h("a", { class: "chip", href: link(k, windowed ? days : 0), "aria-current": k === kind ? "page" : null, text: t("trk.guild.rank." + k) }); })),
          windowed ? h("div", { class: "chips", role: "group", "aria-label": t("trk.period") }, [7, 30, 90, 365].map(function (d) { return h("a", { class: "chip", href: link(kind, d), "aria-current": d === days ? "page" : null, text: t("trk.lastDays", { n: d }) }); })) : null,
          worldSelect(world, function (w) { go({ world: w }); })));
        root.appendChild(h("p", { class: "field-hint", text: t("trk.guild.rankNote." + kind) }));
        root.appendChild(j.data.length ? table([
          { label: t("trk.col.position"), num: true, get: function (r) { return num(r.place); } },
          { label: t("trk.guild.col.guild"), get: function (r) { return guildLink(r.guild); } },
          { label: t("trk.col.world"), get: function (r) { return worldLink(r.guild.world); } },
          kind === "tenure" ? { label: t("trk.col.character"), get: function (r) { return charLink(r.character); } } : null,
          { label: t("trk.guild.col.value"), num: kind !== "oldest" && kind !== "tenure" && kind !== "tracked", get: function (r) {
            return kind === "oldest" || kind === "tenure" ? dateText(r.value) + " · " + ageText(kind === "oldest" ? r.guild.age : null).replace(/^–$/, "") : kind === "tracked" ? when(r.value) : kind === "growth" ? net(r.value) : num(r.value); } },
        ].filter(Boolean), j.data, t("trk.guild.rank." + kind)) : empty(t("trk.noRanking")));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function guildProfile(id) {
    var hp = ["30d", "90d", "365d", "all"].indexOf(params.get("period")) >= 0 ? params.get("period") : "90d";
    run(function () {
      return Promise.all([api("guilds/" + id), api("guilds/" + id + "/members?status=current&limit=100"), api("guilds/" + id + "/members?status=former&limit=100"),
        api("guilds/" + id + "/members?status=invited&limit=100"), api("guilds/" + id + "/timeline"), api("guilds/" + id + "/history?period=" + hp),
        isStatic() ? null : api("guilds/" + id + "/flows?days=" + (hp === "all" ? "all" : hp.slice(0, -1))).catch(function () { return null; })]).then(function (a) {
        var g = a[0].data, cur = a[1], former = a[2], inv = a[3], tl = a[4], hist = a[5].data, st = g.stats, life = g.lifetime, flows = a[6] && a[6].data;
        clear(root);
        document.title = g.name + " – " + document.title;
        root.appendChild(viewSwitch("history", liveHref("guild/" + g.name), null));
        root.appendChild(h("div", { class: "trk-profile-head" }, h("h2", { class: "trk-section-title", text: g.name }), " ", guildState(g.state),
          h("p", { class: "field-hint" }, worldLink(g.world), " · ", g.founded ? t("trk.guild.foundedOn", { date: dateText(g.founded) }) : t("trk.guild.foundedUnknown"))));
        root.appendChild(tiles([
          [t("trk.guild.tile.members"), num(g.members), t("trk.guild.tile.membersNote")],
          [t("trk.guild.tile.age"), ageText(g.age)],
          [t("trk.guild.tile.recordedMax"), num(st.recorded_members.max), st.recorded_members.max_at ? when(st.recorded_members.max_at) : null],
          [t("trk.guild.tile.gained"), num(st.gained)], [t("trk.guild.tile.lost"), num(st.lost)],
          [t("trk.guild.tile.tracked"), num(life.tracked_days), t("trk.guild.trackedSince", { date: when(life.tracked_since) })],
        ]));
        var ov = [[t("trk.guild.description"), g.description || "–"], [t("trk.guild.homepage"), g.homepage ? h("a", { href: g.homepage, target: "_blank", rel: "noopener noreferrer" }, g.homepage) : "–"],
          [t("trk.guild.guildhall"), g.guildhalls.length ? g.guildhalls.map(function (x) { return x.name + (x.paid_until ? " (" + t("trk.guild.paidUntil", { date: dateText(x.paid_until) }) + ")" : ""); }).join(", ") : "–"],
          [t("trk.guild.applications"), g.open_applications == null ? "–" : t(g.open_applications ? "trk.guild.open" : "trk.guild.closed")],
          [t("trk.guild.playersOnline"), num(g.players_online)]];
        root.appendChild(section(t("trk.guild.overview"), [
          h("dl", { class: "trk-dl" }, ov.map(function (r) { return [h("dt", { text: r[0] }), h("dd", null, r[1])]; })),
          g.disband_notice ? h("p", { class: "notice", text: t("trk.guild.disbandNotice", { date: dateText(g.disband_notice.date) }) }) : null]));
        var lifeRows = [[t("trk.guild.foundedOfficial"), life.founded ? [dateText(life.founded.date)].concat(tag("collected")) : t("trk.guild.foundedUnknown")],
          [t("trk.guild.col.age"), life.age ? [ageText(life.age), " (" + t("trk.guild.daysN", { n: num(life.age.total_days) }) + ")"].concat(tag("derived")) : "–"],
          [t("trk.guild.trackedFrom"), when(life.tracked_since)], [t("trk.guild.firstActive"), when(life.first_confirmed_active)], [t("trk.guild.lastActive"), when(life.last_confirmed_active)]];
        if (life.ended) lifeRows.push([t("trk.guild.ended"), [windowText(life.ended.after, life.ended.at_or_before)].concat(tag("derived"))]);
        if (life.known_lifespan_days) lifeRows.push([t("trk.guild.lifespan"), t("trk.guild.durationBounded", { a: num(life.known_lifespan_days.min), b: num(life.known_lifespan_days.max) })]);
        root.appendChild(section(t("trk.guild.lifetimeTitle"), h("dl", { class: "trk-dl" }, lifeRows.map(function (r) { return [h("dt", { text: r[0] }), h("dd", null, r[1])]; })),
          life.ended ? t("trk.guild.endedNote") : t("trk.guild.lifetimeNote")));
        // History: members per day from complete rosters (gaps where there was none), joins and departures per day.
        var pts = hist.series.map(function (d) { return { label: day(d.day), value: d.members }; });
        var jl = hist.series.map(function (d) { return { label: day(d.day), value: d.net, gap: d.net == null }; });
        var periods = h("div", { class: "chips", role: "group", "aria-label": t("trk.period") }, ["30d", "90d", "365d", "all"].map(function (p) {
          var p2 = new URLSearchParams(location.search); p2.set("period", p);
          return h("a", { class: "chip", href: "?" + p2.toString(), "aria-current": p === hp ? "page" : null, text: t("trk.popPeriod." + p) });
        }));
        root.appendChild(section(t("trk.guild.historyTitle"), [isStatic() ? null : periods,
          chartBlock(t("trk.guild.membersChart"), lineChart(pts, { label: t("trk.guild.membersChartAlt", { n: num(pts.filter(function (x) { return x.value != null; }).length) }), tick: function (v) { return num(Math.round(v)); } }),
            [legendItem("trk-sw-line", t("trk.guild.legendMembers")), " ", legendItem("trk-sw-gap", t("trk.guild.legendNoRoster"))],
            table([{ label: t("trk.col.day"), get: function (d) { return day(d.day); } }, { label: t("trk.guild.col.members"), num: true, get: function (d) { return d.members == null ? "–" : num(d.members); } },
              { label: t("trk.guild.joined"), num: true, get: function (d) { return d.joined == null ? "–" : num(d.joined); } }, { label: t("trk.guild.left"), num: true, get: function (d) { return d.left == null ? "–" : num(d.left); } }], hist.series)),
          chartBlock(t("trk.guild.netChart"), barChart(jl, { label: t("trk.guild.netChartAlt"), tick: function (v) { return net(Math.round(v)); } }),
            [legendItem("trk-sw-bar", t("trk.guild.legendNet")), " ", legendItem("trk-sw-gap", t("trk.guild.legendNoRoster"))], h("p", { text: t("trk.guild.firstEvidence", { date: when(hist.first_evidence) }) }))],
          isStatic() ? t("trk.guild.staticHistory") : t("trk.guild.historyNote")));
        // Member movement (2.6.0): joins, departures and turnover over the roster days of the period; where members went.
        var withRoster = hist.series.filter(function (x) { return x.members != null; });
        if (withRoster.length >= 2) {
          var sum = function (k) { return hist.series.reduce(function (s2, x) { return s2 + (x[k] || 0); }, 0); };
          var joinedN = sum("joined"), leftN = sum("left"), avgM = withRoster.reduce(function (s2, x) { return s2 + x.members; }, 0) / withRoster.length;
          var flowTable = function (list, cap) {
            return table([{ label: t("trk.guild.col.guild"), get: function (x) { return guildLink(x); } }, { label: t("trk.col.world"), get: function (x) { return worldLink(x.world); } },
              { label: t("trk.guild.col.members"), num: true, get: function (x) { return num(x.members); } }], list, cap);
          };
          root.appendChild(section(t("trk.guild.moveTitle"), [
            tiles([[t("trk.guild.joined"), num(joinedN)], [t("trk.guild.left"), num(leftN)], [t("trk.guild.netChange"), net(joinedN - leftN)],
                   [t("trk.guild.turnover"), avgM > 0 ? pct.format(leftN / avgM) : "–", t("trk.guild.turnoverNote", { n: num(Math.round(avgM)) })]]),
            flows ? h("div", { class: "trk-grid2" },
              h("div", null, h("h3", { class: "trk-subtitle", text: t("trk.guild.wentTo", { n: num(flows.left.to_other_guild), total: num(flows.left.total) }) }),
                flows.left.guilds.length ? flowTable(flows.left.guilds, t("trk.guild.wentToCap")) : empty(t("trk.guild.noMoves"))),
              h("div", null, h("h3", { class: "trk-subtitle", text: t("trk.guild.cameFrom", { n: num(flows.joined.from_other_guild), total: num(flows.joined.total) }) }),
                flows.joined.guilds.length ? flowTable(flows.joined.guilds, t("trk.guild.cameFromCap")) : empty(t("trk.guild.noMoves")))) : null,
          ], t("trk.guild.moveNote")));
        }
        var memberCols = function (kind) {
          return [
            { label: t("trk.col.character"), get: function (m) { return charLink(m.character); } },
            kind !== "invited" ? { label: t("trk.guild.col.rank"), get: function (m) { return m.rank; } } : null,
            kind !== "invited" ? { label: t("trk.guild.col.nickname"), get: function (m) { return m.nickname; } } : null,
            { label: t("trk.col.level"), num: true, get: function (m) { return num(m.character.level); } },
            { label: t("trk.col.vocation"), get: function (m) { return m.character.vocation; } },
            { label: kind === "invited" ? t("trk.guild.col.invitedOn") : t("trk.guild.col.joined"), get: function (m) { return startText(m); } },
            kind === "former" ? { label: t("trk.guild.col.leftBetween"), get: function (m) { return [windowText(m.last_seen, m.absent_since), m.end_reason ? " (" + t("trk.guild.endReason." + m.end_reason) + ")" : ""]; } } : null,
            kind !== "invited" ? { label: t("trk.guild.col.duration"), get: function (m) { return spanText(m.duration); } } : null,
          ].filter(Boolean);
        };
        root.appendChild(section(t("trk.guild.currentTitle") + " (" + num(cur.meta.total) + ")", table(memberCols("current"), cur.data, t("trk.guild.currentTitle")),
          cur.meta.total > cur.data.length ? t("trk.guild.firstN", { n: num(cur.data.length) }) : t("trk.guild.durationNote")));
        root.appendChild(section(t("trk.guild.formerTitle") + " (" + num(former.meta.total) + ")", former.data.length ? table(memberCols("former"), former.data, t("trk.guild.formerTitle")) : empty(t("trk.guild.noFormer")), t("trk.guild.formerNote")));
        if (inv.data.length) root.appendChild(section(t("trk.guild.invitedTitle") + " (" + num(inv.data.length) + ")", table(memberCols("invited"), inv.data, t("trk.guild.invitedTitle")), t("trk.guild.invitedNote")));
        var list = h("ol", { class: "trk-timeline" }), tcur = tl.meta && tl.meta.next_cursor;
        function addEvents(evs) {
          evs.forEach(function (e) {
            list.appendChild(h("li", null, h("span", { class: "trk-when", text: when(e.at) }), " ", h("strong", { text: t((e.type === "guild" ? "trk.guild.gevent." : "trk.guild.mevent.") + e.kind) }), " ",
              e.type === "member" ? memberEventText(e) : e.effective ? t("trk.guild.sourceDate", { date: dateText(e.effective) }) : ""));
          });
        }
        addEvents(tl.data);
        var more = h("button", { type: "button", class: "btn btn-small", text: t("trk.olderEvents"), hidden: tcur ? null : true, onclick: function () {
          more.disabled = true;
          api("guilds/" + id + "/timeline?cursor=" + encodeURIComponent(tcur)).then(function (j) { addEvents(j.data); tcur = j.meta && j.meta.next_cursor; more.disabled = false; more.hidden = !tcur; }, function () { more.disabled = false; });
        } });
        root.appendChild(section(t("trk.guild.timelineTitle"), tl.data.length ? [list, more] : empty(t("js.empty")), t("trk.guild.timelineNote")));
        root.appendChild(sourceLine(a[0].meta));
      });
    });
  }

  /** The guild history of a character (its profile and the Tibia data profile's embed). */
  function guildHistorySection(gd, sec) {
    if (!gd) return null;
    var ms = gd.memberships, s = gd.summary;
    var body = ms.length ? [tiles([[t("trk.guild.tile.guilds"), num(s.guilds)], [t("trk.guild.tile.current"), s.current.length ? s.current.join(", ") : "–"],
      [t("trk.guild.tile.longest"), s.longest ? s.longest.guild + ": " + t(s.longest.kind === "official" ? "trk.guild.durationOfficial" : "trk.guild.durationObserved", { n: num(s.longest.days) }) : "–"]]),
      table([
        { label: t("trk.guild.col.guild"), get: function (m) { return guildLink(m.guild); } },
        { label: t("trk.col.world"), get: function (m) { return worldLink(m.guild.world); } },
        { label: t("trk.col.state"), get: function (m) { return t("trk.guild.status." + (m.kind === "invited" ? "invited" : m.status)); } },
        { label: t("trk.guild.col.rank"), get: function (m) { return m.rank; } },
        { label: t("trk.guild.col.nickname"), get: function (m) { return m.nickname; } },
        { label: t("trk.guild.col.joined"), get: function (m) { return startText(m); } },
        { label: t("trk.guild.col.leftBetween"), get: function (m) { return m.status === "former" ? windowText(m.last_seen, m.absent_since) : "–"; } },
        { label: t("trk.guild.col.duration"), get: function (m) { return m.kind === "invited" ? "–" : spanText(m.duration); } },
        { label: t("trk.guild.col.changes"), get: function (m) { return m.changes.length ? m.changes.map(function (c) { return t("trk.guild.mevent." + c.kind) + " (" + (c.from || "–") + " → " + (c.to || "–") + ")"; }).join("; ") : "–"; } },
      ], ms, t("trk.guild.charTitle"))] : empty(t("trk.guild.charNone"));
    return sec(t("trk.guild.charTitle"), body, t("trk.guild.charNote"), "collected");
  }

  // ---------------------------------------------------------------- kill statistics history and boosted history
  var KILL_SORTS = ["killed", "players_killed", "week_killed", "week_players_killed"];
  function killsHref(extra) { return (paths().kills || "kills/") + "?" + extra + apiParam(); }
  function raceLink(race, world) { return h("a", { href: killsHref("race=" + encodeURIComponent(race) + (world ? "&world=" + encodeURIComponent(world) : "")) }, race); }
  function boostedHref(kind, name) { return (paths().boosted || "boosted/") + "?kind=" + kind + (name ? "&name=" + encodeURIComponent(name) : "") + apiParam(); }
  function changeText(n) { return n == null ? "–" : net(n); }
  function killCoverage(s) {
    if (!s || !s.periods) return h("p", { class: "notice", text: t("trk.kill.noData") });
    return h("p", { class: "notice", text: t("trk.kill.coverage", { periods: num(s.periods), worlds: num(s.worlds_covered), from: dateText(s.earliest), to: dateText(s.latest), last: when(s.last_collection) }) });
  }

  function kills() {
    var race = params.get("race");
    if (race) { if (race.length > 60) { clear(root).appendChild(errorBox({ kind: "invalid" })); return; } killCreature(race); return; }
    var world = params.get("world") || "", date = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") ? params.get("date") : "", q = params.get("q") || "";
    var sort = KILL_SORTS.indexOf(params.get("sort")) >= 0 ? params.get("sort") : "killed", order = params.get("order") === "asc" ? "asc" : "desc", cursor = params.get("cursor");
    var qp = "limit=50&sort=" + sort + "&order=" + order + (world ? "&world=" + encodeURIComponent(world) : "") + (date ? "&date=" + date : "") + (q ? "&q=" + encodeURIComponent(q) : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    run(function () {
      var dq = "limit=10&sort=players_killed" + (world ? "&world=" + encodeURIComponent(world) : "") + (date ? "&date=" + date : "");
      return Promise.all([api("killstats?" + qp), api("killstats/summary").catch(function () { return null; }), api("killstats/trends?days=7" + (world ? "&world=" + encodeURIComponent(world) : "")).catch(function () { return null; }),
        sort === "players_killed" && !cursor && !q ? null : api("killstats?" + dq).catch(function () { return null; })]).then(function (a) {
        var j = a[0], s = a[1] && a[1].data, tr = a[2], danger = a[3];
        clear(root);
        rememberWorld(world);
        root.appendChild(viewSwitch("history", liveHref("killstatistics/" + liveWorld(world)), null));
        if (world) root.appendChild(worldBar(world, "kills", false));
        root.appendChild(killCoverage(s));
        var input = h("input", { class: "input", id: "trk-kill-q", type: "search", value: q, maxlength: "40", autocomplete: "off" });
        var sortSel = h("select", { class: "input", id: "trk-kill-sort" }, KILL_SORTS.map(function (k) { return h("option", { value: k, selected: k === sort ? true : null, text: t("trk.kill.sort." + k) }); }));
        var orderSel = h("select", { class: "input", id: "trk-kill-order" }, ["desc", "asc"].map(function (o) { return h("option", { value: o, selected: o === order ? true : null, text: t("trk.kill.order." + o) }); }));
        var days = s && s.days ? s.days.slice().reverse().slice(0, 90) : [];
        var dateSel = isStatic() || !days.length ? null : h("select", { class: "input", id: "trk-kill-date" }, [h("option", { value: "", text: t("trk.kill.latestPeriod") })].concat(days.map(function (d) {
          return h("option", { value: d.day, selected: d.day === date ? true : null, text: dateText(d.day) + " (" + t("trk.kill.worldsN", { n: d.worlds }) + ")" }); })));
        root.appendChild(h("form", { class: "trk-filters", role: "search", onsubmit: function (e) { e.preventDefault(); go({ q: input.value.trim(), sort: sortSel.value, order: orderSel.value, date: dateSel ? dateSel.value : null, cursor: null }); } },
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-kill-q", text: t("trk.kill.search") }), input),
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-kill-sort", text: t("trk.kill.sortBy") }), sortSel),
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-kill-order", text: t("trk.kill.orderBy") }), orderSel),
          dateSel ? h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-kill-date", text: t("trk.kill.period") }), dateSel) : null,
          worldSelect(world, function (w) { go({ world: w, cursor: null }); }),
          h("button", { class: "btn btn-small", type: "submit", text: t("trk.guild.apply") })));
        var per = j.meta.period;
        if (per) root.appendChild(h("p", { class: "field-hint", text: t("trk.kill.periodLine", { day: dateText(per.day), from: when(per.start), to: when(per.end), worlds: num(per.worlds), n: num(j.meta.creatures) }) }));
        root.appendChild(j.data.length ? table([
          { label: t("trk.col.position"), num: true, get: function (r) { return num(r.rank); } },
          { label: t("trk.kill.col.creature"), get: function (r) { return raceLink(r.race, world); } },
          { label: t("trk.kill.col.killed"), num: true, get: function (r) { return num(r.day_killed); } },
          { label: t("trk.kill.col.playersKilled"), num: true, get: function (r) { return num(r.day_players_killed); } },
          { label: t("trk.kill.col.weekKilled"), num: true, get: function (r) { return num(r.week_killed); } },
          { label: t("trk.kill.col.change"), num: true, get: function (r) { return changeText(r.change); } },
        ], j.data, t("trk.kill.caption")) : empty(t(per ? "js.empty" : "trk.kill.noData")));
        var base = new URLSearchParams(location.search); base.delete("cursor");
        root.appendChild(h("p", { class: "trk-pager" },
          cursor ? h("a", { class: "btn btn-small", href: "?" + base.toString(), text: t("trk.firstPage") }) : null,
          j.meta.next_cursor ? h("a", { class: "btn btn-small", href: "?" + base.toString() + (base.toString() ? "&" : "") + "cursor=" + encodeURIComponent(j.meta.next_cursor), text: t("trk.nextPage") }) : null));
        root.appendChild(h("p", { class: "field-hint", text: t("trk.kill.reportedNote") + (isStatic() && world ? " " + t("trk.kill.staticWorld") : "") }));
        if (danger && danger.data && danger.data.length && danger.data[0].day_players_killed > 0) {
          root.appendChild(section(t("trk.kill.dangerTitle"), table([
            { label: t("trk.kill.col.creature"), get: function (r) { return raceLink(r.race, world); } },
            { label: t("trk.kill.col.playersKilled"), num: true, get: function (r) { return num(r.day_players_killed); } },
            { label: t("trk.kill.col.weekPlayersKilled"), num: true, get: function (r) { return num(r.week_players_killed); } },
            { label: t("trk.kill.col.killed"), num: true, get: function (r) { return num(r.day_killed); } },
          ], danger.data.filter(function (r) { return r.day_players_killed > 0; }), t("trk.kill.dangerTitle")), t("trk.kill.dangerNote")));
        }
        if (tr && tr.data) {
          var trCols = [{ label: t("trk.kill.col.creature"), get: function (r) { return raceLink(r.race, world); } },
            { label: t("trk.kill.col.recentAvg"), num: true, get: function (r) { return num(r.recent_avg); } },
            { label: t("trk.kill.col.baseAvg"), num: true, get: function (r) { return num(r.base_avg); } },
            { label: t("trk.kill.col.change"), num: true, get: function (r) { return net(r.change) + (r.change_pct != null ? " (" + net(r.change_pct) + " %)" : ""); } }];
          root.appendChild(section(t("trk.kill.trendsTitle"), tr.meta.enough_data ? [
            h("h3", { class: "trk-subtitle", text: t("trk.kill.rising") }), tr.data.rising.length ? table(trCols, tr.data.rising.slice(0, 15), t("trk.kill.rising")) : empty(t("js.empty")),
            h("h3", { class: "trk-subtitle", text: t("trk.kill.falling") }), tr.data.falling.length ? table(trCols, tr.data.falling.slice(0, 15), t("trk.kill.falling")) : empty(t("js.empty"))]
            : empty(t("trk.kill.trendsNotYet")), t("trk.kill.trendsNote", { n: 7 })));
        }
        root.appendChild(h("p", { class: "field-hint", text: t("trk.kill.noVocations") }));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function killCreature(race) {
    var world = params.get("world") || "", period = ["30d", "90d", "365d", "all"].indexOf(params.get("period")) >= 0 ? params.get("period") : isStatic() ? "30d" : "90d";
    run(function () {
      return api("killstats/creatures/" + encodeURIComponent(race) + "?period=" + period + (world ? "&world=" + encodeURIComponent(world) : "")).then(function (j) {
        var d = j.data;
        clear(root);
        document.title = d.race + " – " + document.title;
        var bset = {}; d.boosted_days.forEach(function (x) { bset[x] = true; });
        root.appendChild(viewSwitch("history", liveHref("killstatistics/" + liveWorld(world)), null));
        root.appendChild(h("p", null, h("a", { href: killsHref(world ? "world=" + encodeURIComponent(world) : ""), text: "← " + t("trk.kill.back") })));
        root.appendChild(h("div", { class: "trk-profile-head" }, h("h2", { class: "trk-section-title", text: d.race }),
          h("p", { class: "field-hint", text: (world ? world : t("trk.allWorlds")) + (d.first_seen ? " · " + t("trk.kill.firstSeen", { date: dateText(d.first_seen) }) : "") })));
        var known = d.series.filter(function (x) { return x.killed != null; });
        var last = known.length ? known[known.length - 1] : null;
        root.appendChild(tiles([
          [t("trk.kill.tile.latest"), last ? num(last.killed) : "–", last ? dateText(last.day) : null],
          [t("trk.kill.tile.playersKilled"), last ? num(last.players_killed) : "–"],
          [t("trk.kill.tile.total"), num(d.totals.killed), t("trk.kill.tile.totalNote")],
          [t("trk.kill.tile.days"), num(known.length)],
          [t("trk.kill.tile.boosted"), num(d.boosted_days.length)],
        ]));
        var periods = h("div", { class: "chips", role: "group", "aria-label": t("trk.period") }, ["30d", "90d", "365d", "all"].map(function (p) {
          var p2 = new URLSearchParams(location.search); p2.set("period", p);
          return h("a", { class: "chip", href: "?" + p2.toString(), "aria-current": p === period ? "page" : null, text: t("trk.popPeriod." + p) });
        }));
        var pts = d.series.map(function (x) { return { label: day(x.day), value: x.killed, gap: x.killed == null, mark: !!bset[x.day] }; });
        root.appendChild(h("div", { class: "trk-filters" }, isStatic() ? null : periods, isStatic() ? null : worldSelect(world, function (w) { go({ world: w }); })));
        root.appendChild(section(t("trk.kill.historyTitle"), [
          chartBlock(t("trk.kill.chart"), barChart(pts, { label: t("trk.kill.chartAlt", { n: num(known.length) }), tick: function (v) { return num(Math.round(v)); } }),
            [legendItem("trk-sw-bar", t("trk.kill.legendKilled")), " ", legendItem("trk-sw-mark", t("trk.kill.legendBoosted")), " ", legendItem("trk-sw-gap", t("trk.kill.legendGap"))],
            table([{ label: t("trk.col.day"), get: function (x) { return dateText(x.day); } },
              { label: t("trk.kill.col.killed"), num: true, get: function (x) { return x.killed == null ? "–" : num(x.killed); } },
              { label: t("trk.kill.col.playersKilled"), num: true, get: function (x) { return x.players_killed == null ? "–" : num(x.players_killed); } },
              { label: t("trk.kill.col.boosted"), get: function (x) { return bset[x.day] ? t("trk.kill.yes") : ""; } }], d.series.slice().reverse()))],
          isStatic() ? t("trk.kill.staticHistory") : t("trk.kill.historyNote")));
        if (d.boosted_effect) {
          var be = d.boosted_effect;
          root.appendChild(section(t("trk.kill.boostTitle"), h("dl", { class: "trk-dl" },
            h("dt", { text: t("trk.kill.boostOn", { n: num(be.boosted_days) }) }), h("dd", null, [num(be.avg_killed_boosted)].concat(tag("derived"))),
            h("dt", { text: t("trk.kill.boostOff", { n: num(be.other_days) }) }), h("dd", null, [num(be.avg_killed_other)].concat(tag("derived")))), t("trk.kill.boostNote")));
        }
        if (d.worlds_latest.length) root.appendChild(section(t("trk.kill.worldsTitle"), table([
          { label: t("trk.col.world"), get: function (r) { return h("a", { href: killsHref("race=" + encodeURIComponent(d.race) + "&world=" + encodeURIComponent(r.world)) }, r.world); } },
          { label: t("trk.kill.col.killed"), num: true, get: function (r) { return num(r.killed); } },
          { label: t("trk.kill.col.playersKilled"), num: true, get: function (r) { return num(r.players_killed); } },
          { label: t("trk.kill.col.weekKilled"), num: true, get: function (r) { return num(r.week_killed); } }], d.worlds_latest.slice(0, 30), t("trk.kill.worldsTitle")), t("trk.kill.worldsNote")));
        root.appendChild(h("p", { class: "field-hint", text: t("trk.kill.zeroNote") }));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function boostedCoverageNote(cov, imp) {
    if (!cov || !cov.days) return h("p", { class: "notice", text: t("trk.boost.noData") });
    var status = imp && imp.status;
    var key = cov.reaches_archive_start && !cov.missing_days ? "trk.boost.complete" : cov.reaches_archive_start ? "trk.boost.completeGaps" : status === "declined" ? "trk.boost.declined" : "trk.boost.partial";
    return h("p", { class: "notice", text: t(key, { days: num(cov.days), from: dateText(cov.earliest), to: dateText(cov.latest), missing: num(cov.missing_days), start: dateText(cov.archive_start) }) });
  }

  function boosted() {
    var kind = params.get("kind") === "boss" ? "boss" : "creature", name = params.get("name");
    var tabs = h("div", { class: "chips", role: "group", "aria-label": t("trk.boost.kinds") }, ["creature", "boss"].map(function (k) {
      return h("a", { class: "chip", href: "?kind=" + k + apiParam(), "aria-current": k === kind && !name ? "page" : null, text: t("trk.boost.kind." + k) });
    }));
    if (name) { if (name.length > 60) { clear(root).appendChild(errorBox({ kind: "invalid" })); return; } boostedName(kind, name, tabs); return; }
    var month = /^\d{4}-\d{2}$/.test(params.get("month") || "") ? params.get("month") : null;
    var q = params.get("q") || "", from = params.get("from") || "", to = params.get("to") || "", order = params.get("order") === "asc" ? "asc" : "desc", cursor = params.get("cursor");
    var ssort = ["count", "last", "since", "interval", "name"].indexOf(params.get("ssort")) >= 0 ? params.get("ssort") : "count", sorder = params.get("sorder") === "asc" ? "asc" : "desc";
    var lq = "boosted?kind=" + kind + "&limit=50&order=" + order + (q ? "&q=" + encodeURIComponent(q) : "") + (/^\d{4}-\d{2}-\d{2}$/.test(from) ? "&from=" + from : "") + (/^\d{4}-\d{2}-\d{2}$/.test(to) ? "&to=" + to : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    run(function () {
      return Promise.all([api(lq), api("boosted/stats?kind=" + kind + "&limit=100&sort=" + ssort + "&order=" + sorder + (q ? "&q=" + encodeURIComponent(q) : "")), api("history-status").catch(function () { return null; })]).then(function (a) {
        var list = a[0], stats = a[1], hs = a[2] && a[2].data, cov = list.meta.coverage, imp = hs && hs.boosted && hs.boosted[kind] && hs.boosted[kind].import;
        var latest = cov.latest, m = month || (latest ? latest.slice(0, 7) : new Date().toISOString().slice(0, 7));
        var mStart = m + "-01", mEnd = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 0)).toISOString().slice(0, 10);
        return Promise.all([api("boosted?kind=" + kind + "&order=asc&limit=31&from=" + mStart + "&to=" + mEnd), api("boosted?kind=" + kind + "&order=desc&limit=14"),
          isStatic() ? null : api("boosted/effect?kind=" + kind + "&limit=30").catch(function () { return null; })]).then(function (b) {
          clear(root);
          root.appendChild(viewSwitch("history", liveHref(kind === "boss" ? "bosses" : "creatures"), null));
          root.appendChild(tabs);
          root.appendChild(boostedCoverageNote(cov, imp));
          // Recently boosted.
          root.appendChild(section(t("trk.boost.recent"), b[1].data.length ? h("ul", { class: "trk-boost-recent" }, b[1].data.map(function (r) {
            return h("li", null, h("span", { class: "trk-when", text: dateText(r.day) }), " ", h("a", { href: boostedHref(kind, r.name) }, r.name));
          })) : empty(t("trk.boost.noData"))));
          // The effect of being boosted (2.6.0): kills per reported world on the boosted day against the other recorded days.
          var eff = b[2];
          if (eff && eff.meta) {
            var compared = eff.data.filter(function (r) { return r.change != null; });
            root.appendChild(section(t("trk.boost.effectTitle"), compared.length ? [
              tiles([[t("trk.boost.effectCompared"), num(compared.length), t("trk.boost.effectDays", { n: num(eff.meta.recorded_days) })],
                     [t("trk.boost.effectMedian"), eff.meta.median_change == null ? "–" : net(eff.meta.median_change) + " %"]]),
              table([{ label: t("trk.col.day"), get: function (r) { return dateText(r.day); } },
                { label: t("trk.boost.col." + kind), get: function (r) { return h("a", { href: boostedHref(kind, r.name) }, r.name); } },
                { label: t("trk.boost.col.onDay"), num: true, get: function (r) { return r.per_world_boosted == null ? "–" : one(r.per_world_boosted); } },
                { label: t("trk.boost.col.otherDays"), num: true, get: function (r) { return r.per_world_other == null ? "–" : one(r.per_world_other); } },
                { label: t("trk.boost.col.change"), num: true, get: function (r) { return r.change == null ? "–" : net(r.change) + " %"; } }], eff.data, t("trk.boost.effectTitle")),
            ] : empty(t("trk.boost.effectNotYet", { n: num(eff.meta.recorded_days) })), t("trk.boost.effectNote")));
          }
          // Calendar of the month.
          var byDay = {}; b[0].data.forEach(function (r) { byDay[r.day] = r; });
          var prevM = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7) - 2, 1)).toISOString().slice(0, 7), nextM = new Date(Date.UTC(+m.slice(0, 4), +m.slice(5, 7), 1)).toISOString().slice(0, 7);
          var mLink = function (mm) { var p2 = new URLSearchParams(location.search); p2.set("month", mm); return "?" + p2.toString(); };
          var first = new Date(mStart + "T12:00:00Z"), lead = (first.getUTCDay() + 6) % 7, cells = [];
          for (var i = 0; i < lead; i++) cells.push(h("li", { class: "trk-cal-pad", "aria-hidden": "true" }));
          daysBetween(mStart, mEnd).forEach(function (d) {
            var r = byDay[d];
            cells.push(h("li", { class: "trk-cal-day" + (r ? "" : " trk-cal-empty") }, h("span", { class: "trk-cal-num", text: String(+d.slice(8)) }),
              r ? h("a", { href: boostedHref(kind, r.name), class: "trk-cal-name" }, r.name) : h("span", { class: "trk-cal-name", text: "–" })));
          });
          var monthName = new Intl.DateTimeFormat(LOCALE, { month: "long", year: "numeric", timeZone: "UTC" }).format(first);
          root.appendChild(section(t("trk.boost.calendar"), [
            h("p", { class: "trk-pager" }, h("a", { class: "btn btn-small", href: mLink(prevM), text: "← " + t("trk.boost.prevMonth") }), " ", h("strong", { text: monthName }), " ",
              h("a", { class: "btn btn-small", href: mLink(nextM), text: t("trk.boost.nextMonth") + " →" })),
            h("ol", { class: "trk-cal", "aria-label": monthName }, cells)], t("trk.boost.calendarNote")));
          // Chronological history with filters.
          var input = h("input", { class: "input", id: "trk-boost-q", type: "search", value: q, maxlength: "40", autocomplete: "off" });
          var fromIn = h("input", { class: "input", id: "trk-boost-from", type: "date", value: from, min: cov.earliest || null, max: cov.latest || null });
          var toIn = h("input", { class: "input", id: "trk-boost-to", type: "date", value: to, min: cov.earliest || null, max: cov.latest || null });
          var orderSel = h("select", { class: "input", id: "trk-boost-order" }, ["desc", "asc"].map(function (o) { return h("option", { value: o, selected: o === order ? true : null, text: t("trk.boost.order." + o) }); }));
          var base = new URLSearchParams(location.search); base.delete("cursor");
          root.appendChild(section(t("trk.boost.history") + " (" + num(list.meta.total) + ")", [
            h("form", { class: "trk-filters", role: "search", onsubmit: function (e) { e.preventDefault(); go({ q: input.value.trim(), from: fromIn.value, to: toIn.value, order: orderSel.value, cursor: null }); } },
              h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-boost-q", text: t("trk.boost.search." + kind) }), input),
              h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-boost-from", text: t("trk.boost.from") }), fromIn),
              h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-boost-to", text: t("trk.boost.to") }), toIn),
              h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-boost-order", text: t("trk.kill.orderBy") }), orderSel),
              h("button", { class: "btn btn-small", type: "submit", text: t("trk.guild.apply") })),
            table([{ label: t("trk.col.day"), get: function (r) { return dateText(r.day); } },
              { label: t("trk.boost.col." + kind), get: function (r) { return h("a", { href: boostedHref(kind, r.name) }, r.name); } },
              { label: t("trk.boost.col.source"), get: function (r) { return t("trk.boost.conf." + r.confidence); } }], list.data, t("trk.boost.history")),
            h("p", { class: "trk-pager" },
              cursor ? h("a", { class: "btn btn-small", href: "?" + base.toString(), text: t("trk.firstPage") }) : null,
              list.meta.next_cursor ? h("a", { class: "btn btn-small", href: "?" + base.toString() + (base.toString() ? "&" : "") + "cursor=" + encodeURIComponent(list.meta.next_cursor), text: t("trk.nextPage") }) : null)],
            t("trk.boost.historyNote")));
          // Frequency statistics.
          var sLink = function (s2, o2) { var p2 = new URLSearchParams(location.search); p2.set("ssort", s2); p2.set("sorder", o2); return "?" + p2.toString(); };
          root.appendChild(section(t("trk.boost.statsTitle") + " (" + num(stats.meta.total) + ")", [
            h("div", { class: "chips", role: "group", "aria-label": t("trk.kill.sortBy") }, [["count", "desc"], ["count", "asc"], ["since", "desc"], ["interval", "desc"], ["last", "desc"], ["name", "asc"]].map(function (x) {
              return h("a", { class: "chip", href: sLink(x[0], x[1]), "aria-current": x[0] === ssort && x[1] === sorder ? "page" : null, text: t("trk.boost.ssort." + x[0] + "_" + x[1]) });
            })),
            table([{ label: t("trk.boost.col." + kind), get: function (r) { return h("a", { href: boostedHref(kind, r.name) }, r.name); } },
              { label: t("trk.boost.col.count"), num: true, get: function (r) { return num(r.count); } },
              { label: t("trk.boost.col.first"), get: function (r) { return dateText(r.first); } },
              { label: t("trk.boost.col.last"), get: function (r) { return dateText(r.last); } },
              { label: t("trk.boost.col.since"), num: true, get: function (r) { return num(r.days_since_last); } },
              { label: t("trk.boost.col.interval"), num: true, get: function (r) { return r.avg_interval_days == null ? "–" : num(r.avg_interval_days); } }], stats.data, t("trk.boost.statsTitle"))],
            t("trk.boost.statsNote")));
          root.appendChild(sourceLine(list.meta));
        });
      });
    });
  }

  function boostedName(kind, name, tabs) {
    run(function () {
      return api("boosted/" + kind + "/" + encodeURIComponent(name)).then(function (j) {
        var d = j.data, s = d.stats || {}, cov = j.meta.coverage || {};
        clear(root);
        document.title = d.name + " – " + document.title;
        root.appendChild(tabs);
        root.appendChild(h("p", null, h("a", { href: boostedHref(kind), text: "← " + t("trk.boost.back." + kind) })));
        root.appendChild(h("div", { class: "trk-profile-head" }, h("h2", { class: "trk-section-title", text: d.name }),
          h("p", { class: "field-hint", text: t("trk.boost.kind." + kind) + (d.kill_race ? " · " : "") }, d.kill_race ? h("a", { href: killsHref("race=" + encodeURIComponent(d.kill_race)) }, t("trk.boost.killLink")) : null)));
        root.appendChild(tiles([[t("trk.boost.col.count"), num(s.count), t("trk.boost.countNote")], [t("trk.boost.col.first"), dateText(s.first)], [t("trk.boost.col.last"), dateText(s.last)],
          [t("trk.boost.col.since"), num(s.days_since_last)], [t("trk.boost.col.interval"), s.avg_interval_days == null ? "–" : num(s.avg_interval_days)]]));
        var years = Object.keys(d.per_year).sort();
        if (years.length) {
          var y0 = +years[0], y1 = +years[years.length - 1], pts = [];
          for (var y = y0; y <= y1; y++) pts.push({ label: String(y), value: d.per_year[y] || 0 });
          root.appendChild(section(t("trk.boost.perYear"), chartBlock(t("trk.boost.perYear"), barChart(pts, { label: t("trk.boost.perYearAlt", { n: num(s.count) }), tick: function (v) { return num(Math.round(v)); } }),
            [legendItem("trk-sw-bar", t("trk.boost.legendTimes"))], table([{ label: t("trk.boost.year"), get: function (p) { return p.label; } }, { label: t("trk.boost.col.count"), num: true, get: function (p) { return num(p.value); } }], pts)),
            t("trk.boost.coverageShort", { from: dateText(cov.earliest), to: dateText(cov.latest), missing: num(cov.missing_days) })));
        }
        root.appendChild(section(t("trk.boost.appearances") + " (" + num(d.appearances.length) + ")", table([
          { label: "#", num: true, get: function (r) { return num(d.appearances.indexOf(r) + 1); } },
          { label: t("trk.col.day"), get: function (r) { return dateText(r.day); } },
          { label: t("trk.boost.col.gap"), num: true, get: function (r) { var i = d.appearances.indexOf(r); return i ? num(Math.round((Date.parse(r.day) - Date.parse(d.appearances[i - 1].day)) / 86400000)) : "–"; } },
          { label: t("trk.boost.col.source"), get: function (r) { return t("trk.boost.conf." + r.confidence); } }], d.appearances, t("trk.boost.appearances")), t("trk.boost.appearancesNote")));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  // ---------------------------------------------------------------- deaths and houses (2026-12-01)
  function killersText(x) {
    var k = (x.killers || []).map(function (p) { return p.player ? t("trk.killerPlayer", { name: p.name }) : p.name; });
    return (k.join(", ") || "–") + (x.assists && x.assists.length ? " · " + t("trk.assistsN", { n: num(x.assists.length) }) : "");
  }
  function deathCols(withChar) {
    return [
      { label: t("trk.col.time"), get: function (x) { return when(x.at); } },
      withChar ? { label: t("trk.col.character"), get: function (x) { return charLink(x.character); } } : null,
      withChar ? { label: t("trk.col.world"), get: function (x) { return worldLink(x.character && x.character.world); } } : null,
      { label: t("trk.col.level"), num: true, get: function (x) { return num(x.level); } },
      { label: t("trk.col.killers"), get: function (x) { return killersText(x); } },
    ].filter(Boolean);
  }
  function houseHref(world, id) { return (paths().houses || "houses/") + "?world=" + encodeURIComponent(world) + "&id=" + encodeURIComponent(id) + apiParam(); }
  function houseLink(world, id, name) { return world && id != null ? h("a", { href: houseHref(world, id) }, name || String(id)) : (name || "–"); }

  function deathsPage() {
    var world = params.get("world") || "", cursor = params.get("cursor"), order = params.get("order") === "asc" ? "asc" : "desc", SIZE = 50;
    var f = { from: params.get("from") || "", to: params.get("to") || "", min_level: params.get("min_level") || "", max_level: params.get("max_level") || "", killer: params.get("killer") || "" };
    function link(next) {
      var p = new URLSearchParams(), v = { world: world, order: order === "asc" ? "asc" : "" };
      Object.keys(f).forEach(function (k) { v[k] = f[k]; });
      Object.keys(next || {}).forEach(function (k) { v[k] = next[k]; });
      Object.keys(v).forEach(function (k) { if (v[k]) p.set(k, v[k]); });
      return "?" + p.toString() + apiParam();
    }
    var q = "deaths?limit=" + SIZE + "&order=" + order + (world ? "&world=" + encodeURIComponent(world) : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    Object.keys(f).forEach(function (k) { if (f[k]) q += "&" + k + "=" + encodeURIComponent(f[k]); });
    run(function () {
      return api(q).then(function (j) {
        clear(root);
        if (world) root.appendChild(worldBar(world, "deaths", false));
        var m = j.meta || {}, inputs = {};
        function field(k, type, label, extra) {
          inputs[k] = h("input", Object.assign({ class: "input", id: "trk-f-" + k, type: type, value: f[k] }, extra || {}));
          return h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-f-" + k, text: label }), inputs[k]);
        }
        var orderSel = h("select", { class: "input", id: "trk-f-order" }, h("option", { value: "desc", selected: order === "desc" ? true : null, text: t("trk.newestFirst") }),
          h("option", { value: "asc", selected: order === "asc" ? true : null, text: t("trk.oldestFirst") }));
        var ws = worldSelect(world, function () { /* applied with the form */ });
        root.appendChild(h("form", { class: "trk-filters", onsubmit: function (e) {
          e.preventDefault();
          var next = { cursor: null, world: ws.querySelector("select").value, order: orderSel.value === "asc" ? "asc" : "" };
          Object.keys(inputs).forEach(function (k) { next[k] = inputs[k].value.trim(); });
          location.search = link(next).slice(1);
        } }, ws,
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-f-order", text: t("trk.order") }), orderSel),
          field("from", "date", t("trk.fromDay")), field("to", "date", t("trk.toDay")),
          field("min_level", "number", t("trk.minLevel"), { min: "1", max: "99999", inputmode: "numeric" }),
          field("max_level", "number", t("trk.maxLevel"), { min: "1", max: "99999", inputmode: "numeric" }),
          field("killer", "search", t("trk.killerFilter"), { maxlength: "40" }),
          h("button", { type: "submit", class: "btn btn-small", text: t("trk.applyFilters") }),
          world || order === "asc" || Object.keys(f).some(function (k) { return f[k]; }) ? h("a", { class: "btn btn-small btn-quiet", href: "?" + apiParam().replace(/^&/, ""), text: t("trk.clearFilters") }) : null));
        if (m.total != null) root.appendChild(h("dl", { class: "facts trk-facts" },
          h("div", null, h("dt", { text: t("trk.recordsMatching") }), h("dd", { text: num(m.total) })),
          h("div", null, h("dt", { text: t("trk.earliestRecorded") }), h("dd", { text: m.first ? when(m.first) : "–" })),
          h("div", null, h("dt", { text: t("trk.latestRecorded") }), h("dd", { text: m.last ? when(m.last) : "–" }))));
        var pg = pager(["deaths", world, order, JSON.stringify(f)].join("|"), cursor, m.next_cursor || null, function (c) { return link({ cursor: c }); }, { total: m.total, size: SIZE });
        root.appendChild(countLine(m.total, j.data.length, pg.page || 1, SIZE));
        root.appendChild(j.data.length ? table(deathCols(true), j.data, t("trk.deathsTitle")) : empty(t("trk.deathsEmpty")));
        root.appendChild(pg.node);
        root.appendChild(h("p", { class: "field-hint", text: t("trk.deathsNoteAll") }));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function housesPage() {
    var world = params.get("world") || "", id = params.get("id"), town = params.get("town") || "", status = params.get("status") || "";
    if (world && id) { houseDetail(world, id); return; }
    run(function () {
      var pick = world ? Promise.resolve(world) : api("worlds").then(function (j) {
        if (!Array.isArray(j.data) || !j.data.length) return null;
        var last = rememberedWorld();   // the world the visitor looked at last, when the tracker records it
        return j.data.some(function (w) { return w.name === last; }) ? last : j.data[0].name;
      });
      return pick.then(function (wn) {
        if (!wn) { clear(root).appendChild(empty(t("js.empty"))); return null; }
        return Promise.all([api("houses?world=" + encodeURIComponent(wn)), isStatic() ? null : api("houses/market?world=" + encodeURIComponent(wn)).catch(function () { return null; })]).then(function (both) {
          var j = both[0], mk = both[1] && both[1].data;
          clear(root);
          rememberWorld(wn);
          root.appendChild(viewSwitch("history", liveHref("houses/" + wn + "/" + (town || SITE.defaultTown || "Thais")), null));
          root.appendChild(worldBar(wn, "houses", false));
          var towns = [];
          j.data.forEach(function (x) { if (towns.indexOf(x.town) < 0) towns.push(x.town); });
          var townSel = h("select", { class: "input", id: "trk-house-town", onchange: function () { go({ world: wn, town: townSel.value }); } },
            [h("option", { value: "", text: t("trk.allTowns") })].concat(towns.map(function (x) { return h("option", { value: x, selected: x === town ? true : null, text: x }); })));
          var statusSel = h("select", { class: "input", id: "trk-house-status", onchange: function () { go({ world: wn, status: statusSel.value }); } },
            ["", "rented", "auctioned"].map(function (s) { return h("option", { value: s, selected: s === status ? true : null, text: s ? t("trk.house." + s) : t("trk.allStatuses") }); }));
          root.appendChild(h("div", { class: "trk-filters" }, worldSelect(wn, function (w) { go({ world: w, town: null }); }),
            h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-house-town", text: t("trk.col.town") }), townSel),
            h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-house-status", text: t("trk.col.status") }), statusSel)));
          var list = j.data.filter(function (x) { return (!town || x.town === town) && (!status || x.status === status); });
          var auctions = j.data.filter(function (x) { return x.status === "auctioned"; }).length;
          root.appendChild(tiles([[t("trk.houses.total"), num(j.data.length)], [t("trk.house.auctioned"), num(auctions)], [t("trk.house.rented"), num(j.data.length - auctions)]]));
          if (mk && mk.towns.length) {
            root.appendChild(section(t("trk.houses.marketTitle"), [
              tiles([[t("trk.houses.auctionsEnded"), num(mk.auctions_ended), mk.recorded_since ? t("trk.houses.since", { date: when(mk.recorded_since) }) : null],
                     [t("trk.houses.ownerChanges"), num(mk.owner_changes)], [t("trk.houses.transfers"), num(mk.transfers)]]),
              table([{ label: t("trk.col.town"), get: function (x) { return x.town; } },
                { label: t("trk.houses.total"), num: true, get: function (x) { return num(x.houses); } },
                { label: t("trk.house.auctioned"), num: true, get: function (x) { return num(x.auctioned); } },
                { label: t("trk.houses.avgRent"), num: true, get: function (x) { return num(x.avg_rent); } },
                { label: t("trk.houses.auctionsEnded"), num: true, get: function (x) { return num(x.auctions_ended); } },
                { label: t("trk.houses.medianBid"), num: true, get: function (x) { return x.median_last_bid == null ? "–" : num(x.median_last_bid); } },
                { label: t("trk.houses.perSqm"), num: true, get: function (x) { return x.median_bid_per_sqm == null ? "–" : one(x.median_bid_per_sqm); } },
                { label: t("trk.houses.maxBid"), num: true, get: function (x) { return x.max_last_bid == null ? "–" : num(x.max_last_bid); } }], mk.towns, t("trk.houses.marketTitle")),
              mk.recent_sales.length ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.houses.recentSales", { n: num(mk.recent_sales.length) }) }), table([
                { label: t("trk.col.house"), get: function (x) { return houseLink(wn, x.house_id, x.name); } },
                { label: t("trk.col.town"), get: function (x) { return x.town; } },
                { label: t("trk.col.size"), num: true, get: function (x) { return x.size == null ? "–" : num(x.size); } },
                { label: t("trk.houses.endedSeen"), get: function (x) { return when(x.ended_seen); } },
                { label: t("trk.houses.lastBid"), num: true, get: function (x) { return x.last_bid == null ? t("trk.houses.noBid") : num(x.last_bid); } }], mk.recent_sales)) : null,
            ], t("trk.houses.marketNote")));
          }
          root.appendChild(list.length ? table([
            { label: t("trk.col.house"), get: function (x) { return houseLink(wn, x.house_id, x.name); } },
            { label: t("trk.col.town"), get: function (x) { return x.town; } },
            { label: t("trk.col.size"), num: true, get: function (x) { return x.size == null ? "–" : num(x.size); } },
            { label: t("trk.col.rent"), num: true, get: function (x) { return x.rent == null ? "–" : num(x.rent); } },
            { label: t("trk.col.status"), get: function (x) { return x.status ? t("trk.house." + x.status) : "–"; } },
            { label: t("trk.col.bid"), num: true, get: function (x) { return x.status === "auctioned" ? num(x.current_bid) + (x.time_left ? " · " + x.time_left : "") : "–"; } },
            { label: t("trk.col.owner"), get: function (x) { return x.owner ? (x.owner.id ? charLink({ id: x.owner.id, name: x.owner.name }) : x.owner.name) : "–"; } },
          ], list, t("trk.housesTitle")) : empty(t("js.empty")));
          root.appendChild(h("p", { class: "field-hint", text: t("trk.housesListNote") }));
          root.appendChild(sourceLine(j.meta));
          return null;
        });
      });
    });
  }

  function houseDetail(world, id) {
    run(function () {
      var hc = params.get("cursor");
      return api("houses/" + encodeURIComponent(world) + "/" + encodeURIComponent(id) + "?limit=50" + (hc ? "&cursor=" + encodeURIComponent(hc) : "")).then(function (j) {
        var d = j.data, hm = j.meta || {};
        var hpg = pager(["house", world, id].join("|"), hc, hm.next_cursor || null, function (c) {
          return (paths().houses || "houses/") + "?world=" + encodeURIComponent(world) + "&id=" + encodeURIComponent(id) + (c ? "&cursor=" + encodeURIComponent(c) : "") + apiParam(); }, { total: hm.total, size: 50 });
        clear(root);
        document.title = d.name + " – " + document.title;
        root.appendChild(viewSwitch("history", liveHref("house/" + world + "/" + id), null));
        root.appendChild(h("p", null, h("a", { href: (paths().houses || "houses/") + "?world=" + encodeURIComponent(world) + apiParam(), text: "← " + t("trk.houses.back", { world: world }) })));
        root.appendChild(h("div", { class: "trk-head framed" }, h("h2", { class: "trk-name", text: d.name }),
          h("p", { class: "trk-sub" }, [d.town, worldLink(d.world), d.status ? t("trk.house." + d.status) : null].filter(Boolean).reduce(function (a, x, i) { if (i) a.push(" · "); a.push(x); return a; }, []))));
        root.appendChild(tiles([[t("trk.col.size"), d.size == null ? "–" : num(d.size)], [t("trk.col.rent"), d.rent == null ? "–" : num(d.rent)], [t("trk.col.beds"), d.beds == null ? "–" : num(d.beds)],
          [t("trk.col.owner"), d.owner || "–"], [t("trk.col.paidUntil"), when(d.paid_until)]]));
        root.appendChild(section(t("trk.houses.history"), d.history.length ? table([
          { label: t("trk.col.time"), get: function (e) { return when(e.at); } },
          { label: t("trk.col.kind"), get: function (e) { return t("trk.houseEvent." + e.kind); } },
          { label: t("trk.col.data"), get: function (e) { return houseEventText(e); } }], d.history) : empty(t("js.empty")), t("trk.houses.historyNote")));
        if (hm.total != null) root.appendChild(countLine(hm.total, d.history.length, hpg.page || 1, 50, hm.first ? t("trk.recordedSinceShort", { date: when(hm.first) }) : null));
        root.appendChild(hpg.node);
        root.appendChild(sourceLine(j.meta));
      });
    });
  }
  function houseEventText(e) {
    var x = e.data || {};
    if (e.kind === "owner") return x.to || t("trk.houseDetail.noOwner");
    if (e.kind === "bid") return t("trk.houseDetail.bid", { from: num(x.from), to: num(x.to) });
    if (e.kind === "auction") return t("trk.houseDetail.auction", { bid: num(x.current_bid), bidder: x.bidder || "–", end: when(x.end) });
    if (e.kind === "transfer") return t("trk.houseDetail.transfer", { name: x.receiver || "?", price: num(x.price) });
    if (e.kind === "moving") return t("trk.houseDetail.moving", { date: when(x.moving_date) });
    if (e.kind === "paid_until") return when(x.to);
    return "";
  }

  // For data-app.js (the Tibia data views): the recorded-history embed, the shared Current Data / Recorded History switch and
  // the addresses of the tracker pages that record the same subjects (with a localhost ?api= / ?static= override kept).
  function enc(x) { return encodeURIComponent(x); }
  window.TFTracker = { available: available, characterHistory: characterHistory, viewSwitch: viewSwitch, worldBar: worldBar, worldHref: function (name) { return worldHref(name, ""); },
    links: {
      search: function (q) { return pageHref("hub", q ? "q=" + enc(q) : ""); },
      character: function (name, world) { return pageHref("character", "name=" + enc(name) + (world ? "&world=" + enc(world) : "")); },
      worlds: function () { return pageHref("worlds"); },
      world: function (name) { return pageHref("worlds", "name=" + enc(name)); },
      guilds: function (world) { return pageHref("guilds", world ? "world=" + enc(world) : ""); },
      guild: function (name, world) { return pageHref("guilds", "name=" + enc(name) + (world ? "&world=" + enc(world) : "")); },
      houses: function (world, town) { return pageHref("houses", "world=" + enc(world) + (town ? "&town=" + enc(town) : "")); },
      house: function (world, id) { return pageHref("houses", "world=" + enc(world) + "&id=" + enc(id)); },
      kills: function (world) { return pageHref("kills", world ? "world=" + enc(world) : ""); },
      rankings: function () { return pageHref("rankings"); },
      boosted: function (kind) { return pageHref("boosted", kind ? "kind=" + enc(kind) : ""); }
    } };
  if (root) ({ "tracker": hub, "tracker-character": character, "tracker-directory": directory, "tracker-rankings": rankings, "tracker-worlds": worlds, "tracker-guilds": guilds, "tracker-kills": kills, "tracker-boosted": boosted, "tracker-deaths": deathsPage, "tracker-houses": housesPage, "tracker-health": health }[page] || function () {})();
})();
