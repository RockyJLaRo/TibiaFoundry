/*
 * What the record of one character says (window.TFRecord): pure functions, tested in tests/unit/character-record.test.mjs. The
 * character page, Compare, My Tibia and the home page all take their numbers from here, so a number means the same everywhere:
 *   a day          a Tibia day, from one server save to the next, named by the date it begins on
 *   last n days    the last n FULL days, up to the last server save; the running day is a value of its own ("today so far")
 *   rank           the XP highscore list as it was read last, with the time of that reading
 *   last seen      the later of the profile's last_seen and the end of the newest session (last_seen can lag behind)
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); return; }
  root.TFRecord = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var DAY = 86400000;
  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function minus(a, b) { return isNum(a) && isNum(b) ? a - b : null; }
  function noon(day) { return Date.parse(day + "T12:00:00Z"); }
  function shift(day, n) { return new Date(noon(day) + n * DAY).toISOString().slice(0, 10); }
  function dayCount(from, to) { return Math.round((noon(to) - noon(from)) / DAY); }
  /** The Tibia day that is running, by the time of the next server save. */
  function tibiaDay(nextSave) { return new Date(nextSave - DAY).toISOString().slice(0, 10); }

  /**
   * XP, level and rank at each server save: {day: {xp, level, rank}}, the save that begins the day. xp: characters/{id}/xp; activity
   * (characters/{id}/activity, may be null) gives the level of characters outside the highscores. A list that was not read within
   * about three hours of the save says nothing about it.
   */
  function saves(xp, activity) {
    var out = {};
    function at(day) { return out[day] || (out[day] = { xp: null, level: null, rank: null }); }
    ((xp && xp.daily) || []).forEach(function (d) {
      if (d.tier && d.tier !== "exact") return;
      if (isNum(d.start)) at(d.day).xp = d.start;
      if (isNum(d.end)) at(shift(d.day, 1)).xp = d.end;
    });
    ((xp && xp.rank_history) || []).forEach(function (r) {
      if (r.list != null && r.list !== "all") return;
      var ms = Date.parse(r.snapshot || ""), near = !isNum(ms) || Math.abs(ms - Date.parse(r.day + "T08:30:00Z")) <= 3.5 * 3600000;
      if (!near) return;
      var s = at(r.day);
      if (s.xp == null && isNum(r.value)) s.xp = r.value;
      if (isNum(r.level)) s.level = r.level;
      if (isNum(r.rank)) s.rank = r.rank;
    });
    ((activity && activity.days) || []).forEach(function (d) {
      if (!isNum(d.level_end)) return;
      var s = at(shift(d.day, 1));
      if (s.level == null || (s.fromActivity && d.level_end > s.level)) { s.level = d.level_end; s.fromActivity = true; }
    });
    return out;
  }
  /** One value of every save that has it: {day: value}. */
  function values(s, key) { var out = {}; Object.keys(s).forEach(function (d) { if (isNum(s[d][key])) out[d] = s[d][key]; }); return out; }

  /** The save a period ends at: the one that began today, or the one before while the newest list is still on its way. */
  function endOf(map, today) { return isNum(map[today]) ? today : isNum(map[shift(today, -1)]) ? shift(today, -1) : null; }
  /**
   * What one value ("xp" or "level") did in the last n full days: {start, end (the saves), last (the last full day), days (fewer than n
   * when the record begins later), gain}; null when the last two saves are not recorded.
   */
  function lastDays(s, key, n, today) {
    var map = values(s, key), end = endOf(map, today), start = end && shift(end, -n);
    if (!end) return null;
    while (start < end && !isNum(map[start])) start = shift(start, 1);
    return start >= end ? null : { start: start, end: end, last: shift(end, -1), days: dayCount(start, end), gain: map[end] - map[start] };
  }
  /** The last n full days against the n before them: {recent, base, diff, pct, last}; null unless both are recorded from save to save. */
  function against(s, key, n, today) {
    var a = lastDays(s, key, n, today), before = a && values(s, key)[shift(a.start, -n)];
    if (!a || a.days < n || !isNum(before)) return null;
    var base = values(s, key)[a.start] - before;
    return { recent: a.gain, base: base, diff: a.gain - base, pct: base > 0 ? Math.round((a.gain - base) / base * 1000) / 10 : null, last: a.last };
  }

  /**
   * The newest reading: {xp, xpAt, level, rank, rankAt}. lists: "current" of characters/{id}/highscores, the lists as they were read
   * last; without them the newest place that was written down with a value. A character that has left the list has no rank.
   */
  function current(xp, lists) {
    var out = { xp: null, xpAt: null, level: null, rank: null, rankAt: null };
    function newer(at, than) { return !than || Date.parse(at) > Date.parse(than); }
    function take(value, seen, level, rank, ranked) {
      if (isNum(value) && newer(seen, out.xpAt)) { out.xp = value; out.xpAt = seen; if (isNum(level)) out.level = level; }
      if (!lists && isNum(rank) && newer(ranked, out.rankAt)) { out.rank = rank; out.rankAt = ranked; }
    }
    // A place is written down with a new value (at); the value can be confirmed later (last_confirmed) while the place has changed.
    ((xp && xp.points) || []).forEach(function (p) { take(p.value, p.last_confirmed || p.at, p.level, p.rank, p.at); });
    ((xp && xp.rank_history) || []).forEach(function (r) { if (r.list == null || r.list === "all") take(r.value, r.snapshot, r.level, r.rank, r.snapshot); });
    (lists || []).forEach(function (l) {
      if (l.category !== "experience") return;
      if (isNum(l.value)) { out.xp = l.value; out.xpAt = l.as_of || out.xpAt; }
      if (isNum(l.level)) out.level = l.level;
      if (isNum(l.rank)) { out.rank = l.rank; out.rankAt = l.as_of || null; }
    });
    return out;
  }
  /** What was gained since the last server save, {xp, levels}: today so far. Each null when one end is unknown. */
  function todaySoFar(s, now, today) { var a = s[today] || {}; return { xp: minus(now.xp, a.xp), levels: minus(now.level, a.level) }; }

  /** When the character was seen last: the profile's own time or the end of its newest session, whichever is later. */
  function lastSeen(profile, sessions) {
    return (sessions || []).map(function (x) { return x.logout_after; }).concat([profile && profile.last_seen]).filter(function (x) { return isNum(Date.parse(x || "")); })
      .sort(function (a, b) { return Date.parse(b) - Date.parse(a); })[0] || null;
  }

  /**
   * The tracker's API names the day of a kill statistics list one day too early: it takes the last whole Tibia day before the reading, but
   * Tibia.com publishes at about 03:00 (Berlin) what happened since 03:00 the day before (23 of 25 boosted creatures had their most kills on
   * the label before their day). by: registry.json tracker.killDayOffset, 0 once the API says the right day. The path is asked with the
   * API's own label, and every day in the answer is moved; the days of a boosted creature are right as they are.
   */
  var KILLS = /^(killstats([/?]|$)|history-status)/, ISO = /^\d{4}-\d{2}-\d{2}$/;
  function killPath(path, by) { return by ? path.replace(/([?&](?:date|from|to)=)(\d{4}-\d{2}-\d{2})/g, function (_, k, d) { return k + shift(d, -by); }) : path; }
  function killDays(j, by) {
    function move(x, key) {
      if (typeof x === "string") return ISO.test(x) ? shift(x, by) : x;
      if (!x || typeof x !== "object" || key === "boosted_days") return x;
      if (Array.isArray(x)) return x.map(function (v) { return move(v); });
      var out = {};
      Object.keys(x).forEach(function (k) { out[k] = move(x[k], k); });
      return out;
    }
    if (!by || !j || !j.data) return j;
    var whole = !(j.data.killstats && typeof j.data.killstats === "object"), out = Object.assign({}, j, whole ? { data: move(j.data), meta: move(j.meta) } : { data: Object.assign({}, j.data, { killstats: move(j.data.killstats) }) });
    if (out.data.boosted_effect && Array.isArray(out.data.series)) out.data.boosted_effect = effect(out.data.series, out.data.boosted_days || []);
    return out;
  }
  /**
   * The day a list of kills and a list of experience can share: a kill list is published at about 03:00, while the Tibia day of the same
   * date runs until the server save. Until then the day before is the newest that both know.
   */
  function sharedDay(killDay, running) { return killDay < running ? killDay : shift(running, -1); }
  /** Average kills on boosted and on other days, from the days as they are named now. */
  function effect(series, boosted) {
    var known = series.filter(function (d) { return isNum(d.killed); }), on = known.filter(function (d) { return boosted.indexOf(d.day) >= 0; }), off = known.filter(function (d) { return boosted.indexOf(d.day) < 0; });
    function avg(list) { return Math.round(list.reduce(function (a, d) { return a + d.killed; }, 0) / list.length * 10) / 10; }
    return on.length && off.length ? { calculated: true, boosted_days: on.length, other_days: off.length, avg_killed_boosted: avg(on), avg_killed_other: avg(off) } : null;
  }

  /**
   * The answer with the boost of its newest day: the API looks boosts up only until its own, too early name of that day (killDays), so the
   * creature boosted today had its most kills unmarked. rows: the boosted list; same(a, b): whether two names mean one creature.
   */
  function newestBoost(j, rows, same) {
    var d = j.data, last = d && Array.isArray(d.series) && d.series.length ? d.series[d.series.length - 1].day : null, days = (d && d.boosted_days) || [];
    if (!last || days.indexOf(last) >= 0 || !(rows || []).some(function (r) { return r.day === last && same(r.name, d.race); })) return j;
    days = days.concat(last);
    return Object.assign({}, j, { data: Object.assign({}, d, { boosted_days: days, boosted_effect: effect(d.series, days) }) });
  }

  return { sharedDay: sharedDay, KILLS: KILLS, killPath: killPath, killDays: killDays, newestBoost: newestBoost, shift: shift, dayCount: dayCount, tibiaDay: tibiaDay, saves: saves, values: values, lastDays: lastDays, against: against, current: current, todaySoFar: todaySoFar, lastSeen: lastSeen };
});

/*
 * What every page with Tibia statistics shares (window.TFStats): the tracker data source with its fallback, number and date
 * formats, tables, paging, the chart engine and the small parts of a statistics page (figures, change indicators, bar
 * lists, time ranges, "about these numbers"). Used by tracker.js (the recorded pages), home.js (the dashboard) and
 * data-app.js (the live views). It draws nothing by itself.
 *
 * All data is written with textContent / attributes only. Charts are inline SVG: days or checks without usable data are
 * hatched bands, never zero, and every chart has its numbers in a table next to it.
 */
(function () {
  "use strict";
  if (typeof window === "undefined") return;   // the unit tests load the rules only
  var TF = window.TF;
  if (!TF) return;
  var t = TF.t, SITE = TF.site || {}, LOCALE = TF.intl || "en-US";
  var CFG = SITE.tracker || {};
  /** The formatter for these options, made once: making one takes a hundred times as long as using it, and a table can have a thousand dates. */
  var formatters = Object.create(null);
  function kept(kind, o) { var key = kind + JSON.stringify(o); return formatters[key] || (formatters[key] = new Intl[kind](LOCALE, o)); }
  function dates(o) { return kept("DateTimeFormat", o); }
  function numbers(o) { return kept("NumberFormat", o); }
  var nf = new Intl.NumberFormat(LOCALE);
  var signed = numbers({ signDisplay: "exceptZero" });
  var pct = numbers({ style: "percent", maximumFractionDigits: 1 });
  var signedPct = numbers({ style: "percent", signDisplay: "exceptZero", maximumFractionDigits: 1 });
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
    return isNaN(d) ? "–" : dates({ dateStyle: "medium", timeStyle: "short" }).format(d);
  }
  function day(s) {
    if (!s) return "–";
    var d = new Date(s + "T12:00:00Z");
    return dates({ day: "numeric", month: "short", timeZone: "UTC" }).format(d);
  }
  function dayLong(s) {
    if (!s) return "";
    return dates({ weekday: "short", day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z"));
  }
  /** A date as Tibia.com gives it ("1997-01" or "2017-08-29"), shown like the Tibia data views show it; anything else as is. */
  function calDate(s) {
    if (/^\d{4}-\d{2}$/.test(s || "")) return dates({ year: "numeric", month: "long", timeZone: "UTC" }).format(new Date(s + "-01T12:00:00Z"));
    if (/^\d{4}-\d{2}-\d{2}$/.test(s || "")) return dates({ dateStyle: "medium", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z"));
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
    // "Dec 26, 2026, 6:20 – 8:20 PM": what both ends share is written once.
    var x = new Date(a), y = new Date(b), f = dates({ dateStyle: "medium", timeStyle: "short" });
    return f.formatRange && x <= y ? f.formatRange(x, y) : t("trk.between", { from: when(a), to: when(b) });
  }

  // ---------------------------------------------------------------- API
  function ApiError(kind, status) { var e = new Error(kind); e.kind = kind; e.status = status; return e; }
  function api(path) {
    var by = CFG.killDayOffset || 0;
    if (!by || !window.TFRecord.KILLS.test(path)) return ask(path);
    return ask(window.TFRecord.killPath(path, by)).then(function (j) { return window.TFRecord.killDays(j, by); });
  }
  /** The recorded kills of a creature by its name in the library, a plural. The kill statistics write a few in the singular ("Black Knight"): an unknown name is asked for once more like that. */
  function creatureKills(name, query) {
    var many = String(name).toLowerCase(), one = window.TFFollow ? window.TFFollow.rules.singular(many) : many;
    function kills(x) { return api("killstats/creatures/" + encodeURIComponent(x) + query); }
    return kills(many).catch(function (e) { if (e.kind !== "notfound" || one === many) throw e; return kills(one); }).then(withNewestBoost);
  }
  function withNewestBoost(j) {
    if (!CFG.killDayOffset) return j;
    var one = window.TFFollow ? window.TFFollow.rules.singular : String, P = window.TFPictures;
    function same(a, b) { var f = P && P.find("creatures", a); return one(normName(a)) === one(normName(b)) || !!f && f === P.find("creatures", b); }
    return api("boosted?kind=creature&order=desc&limit=14").then(function (b) { return window.TFRecord.newestBoost(j, b.data, same); }, function () { return j; });
  }
  function ask(path) {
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
      meta && meta.generated_at ? " · " + t("trk.loadedAt", { time: when(meta.generated_at) }) : "");   // when the answer was made, not how old the data in it is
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

  // On phones a table row is a card with one line per value, or, when a column names its place there (phone: ...), two or three short
  // lines (is-lines): "main" (the start of the first line), "side" (its end), "sub" (a value of the second line), "label" (the same with the
  // column's name in front), "full" (a line of its own) and "hide". A column without a place: the first is main, the others label.
  function linesClass(cols) { return cols.some(function (c) { return c.phone; }) ? "data-table is-lines" : "data-table"; }
  function linePlace(c, i, lines, v) { return lines ? "p-" + (c.phone || (i ? "label" : "main")) + (v == null || v === "" || v === "–" ? " p-none" : "") : ""; }
  /** Table; columns: {label, get(row) -> node|text, num, phone}. First column is a row header. Stacks into cards or lines on phones. */
  function table(cols, rows, caption) {
    var css = linesClass(cols), lines = css !== "data-table";
    var thead = h("thead", null, h("tr", null, cols.map(function (c) { return h("th", { scope: "col", class: [c.num ? "num" : "", c.rank ? "col-rank" : ""].filter(Boolean).join(" ") || null, text: c.label }); })));
    var tbody = h("tbody", null, rows.length ? rows.map(function (r) {
      return h("tr", null, cols.map(function (c, i) {
        var v = c.get(r);
        return h(i === 0 ? "th" : "td", { scope: i === 0 ? "row" : null, class: [c.num ? "num" : "", c.rank ? "col-rank" : "", linePlace(c, i, lines, v)].filter(Boolean).join(" ") || null, "data-label": c.label }, v == null || v === "" ? "–" : v);
      }));
    }) : h("tr", null, h("td", { class: "empty-row", colspan: String(cols.length), text: t("js.empty") })));
    return h("div", { class: "table-scroll" }, h("table", { class: css }, caption ? h("caption", { class: "sr-only", text: caption }) : null, thead, tbody));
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
  // Long or wide tables stay short at first (2026-12-24), with everything one click away: opts.find (label) adds a search in the
  // first column, opts.first (n) shows n rows and a "show all" button, columns with more: true wait behind "all columns".
  // What was opened stays open while sorting (opts.state).
  function phone() { return !!(window.matchMedia && matchMedia("(max-width: 639.98px)").matches); }
  function sortTable(cols, rows, caption, opts) {
    var dir = opts.dir === "desc" ? -1 : 1, key = opts.key, st = opts.state || { q: "", all: false, more: false };
    var active = cols.filter(function (c) { return c.key === key; })[0];
    var list = rows;
    if (!opts.server && active) list = rows.map(function (r, i) { return { r: r, i: i }; }).sort(compareBy(active, dir)).map(function (x) { return x.r; });
    function change(c, d) {
      announce(t(d > 0 ? "js.sortedAsc" : "js.sortedDesc", { column: c.label }));
      if (opts.server) { opts.go(c.key, d > 0 ? "asc" : "desc"); return; }
      var fresh = sortTable(cols, rows, caption, Object.assign({}, opts, { key: c.key, dir: d > 0 ? "asc" : "desc", state: st }));
      box.parentNode.replaceChild(fresh, box);
      if (opts.onChange) opts.onChange(c.key, d > 0 ? "asc" : "desc");
      var b = fresh.querySelector("th.sorted button"); if (b) b.focus();
    }
    var css = linesClass(cols), lines = css !== "data-table";
    var firstDir = function (c) { return c.firstDir === "desc" ? -1 : 1; };
    var cls = function (c, extra) { return [c.num ? "num" : "", c.rank ? "col-rank" : "", c.more ? "col-more" : "", extra || ""].filter(Boolean).join(" ") || null; };
    var thead = h("thead", null, h("tr", null, cols.map(function (c) {
      var on = !!(c.key && c.key === key);
      var th = h("th", { scope: "col", class: cls(c, on ? "sorted" : ""), "aria-sort": c.key ? (on ? (dir > 0 ? "ascending" : "descending") : "none") : null });
      if (!c.key) th.textContent = c.label;
      else th.appendChild(h("button", { type: "button", class: "sort", title: t("js.sortBy", { column: c.label }), onclick: function () { change(c, on ? -dir : firstDir(c)); } },
        h("span", { text: c.label }), sortIcon(on ? dir : 0)));
      return th;
    })));
    var trs = list.map(function (r) {
      return h("tr", null, cols.map(function (c, i) {
        var v = c.get(r);
        return h(i === 0 ? "th" : "td", { scope: i === 0 ? "row" : null, class: cls(c, linePlace(c, i, lines, v)), "data-label": c.label }, v == null || v === "" ? "–" : v);
      }));
    });
    var none = h("tr", null, h("td", { class: "empty-row", colspan: String(cols.length), text: opts.empty || t("js.empty") }));
    var tbody = h("tbody", null, trs);
    var sortable = cols.filter(function (c) { return c.key; });
    var sel = h("select", { class: "input", "aria-label": t("js.sortByLabel"), onchange: function () { var c = sortable[+sel.value]; change(c, firstDir(c)); } },
      sortable.map(function (c, i) { return h("option", { value: String(i), selected: c.key === key ? true : null, text: c.label }); }));
    var dirBtn = h("button", { type: "button", class: "btn btn-small", disabled: active ? null : true, onclick: function () { if (active) change(active, -dir); } },
      sortIcon(active ? dir : 0), h("span", { text: t(dir > 0 ? "js.ascending" : "js.descending") }));
    // On a phone a long page of a list opens with its first 20 rows (15 when every row is a card of several lines).
    var firstN = Math.min(opts.first || Infinity, phone() ? (lines ? 20 : 15) : Infinity);
    var hasMore = cols.some(function (c) { return c.more; }), long = list.length > firstN + (opts.first ? 0 : 10);
    var find = opts.find ? h("input", { class: "input", type: "search", placeholder: opts.find, "aria-label": opts.find, value: st.q, maxlength: "40", autocomplete: "off", oninput: function () { st.q = find.value; show(true); } }) : null;
    var colBtn = hasMore ? h("button", { type: "button", class: "btn btn-small", onclick: function () { st.more = !st.more; show(); } }) : null;
    var rowBtn = long ? h("button", { type: "button", class: "btn btn-small", onclick: function () { st.all = !st.all; show(); } }) : null;
    function show(typed) {
      var q = normName(st.q || ""), n = 0;
      trs.forEach(function (tr, i) {
        var hit = !q || normName(tr.firstChild.textContent).indexOf(q) >= 0;
        if (hit) n++;
        tr.hidden = !hit || !!(long && !st.all && !q && i >= firstN);
      });
      if (!n) tbody.appendChild(none); else if (none.parentNode) tbody.removeChild(none);
      box.classList.toggle("show-more-cols", !!st.more);
      if (colBtn) { colBtn.textContent = t(st.more ? "trk.table.mainCols" : "trk.table.allCols"); colBtn.setAttribute("aria-pressed", st.more ? "true" : "false"); }
      if (rowBtn) { rowBtn.hidden = !!q; rowBtn.textContent = st.all ? t("trk.table.fewerRows") : t("trk.table.allRows", { n: num(list.length) }); }
      if (typed) announce(t("trk.table.found", { n: num(n) }));
    }
    var box = h("div", { class: "trk-sorted" },
      find || colBtn ? h("div", { class: "table-extras" }, find, colBtn) : null,
      sortable.length ? h("div", { class: "table-sortbar" }, h("label", null, h("span", { class: "field-label", text: t("js.sortByLabel") }), sel), dirBtn) : null,
      h("div", { class: "table-scroll" }, h("table", { class: css }, caption ? h("caption", { class: "sr-only", text: caption + (active ? " – " + t(dir > 0 ? "js.sortedAsc" : "js.sortedDesc", { column: active.label }) : "") }) : null, thead, tbody)),
      rowBtn ? h("p", { class: "table-more" }, rowBtn) : null);
    show();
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

  /** The Tibia day that is running ("2026-12-27"): a day begins at the server save. */
  function tibiaToday() { return window.TFRecord.tibiaDay(window.TFFormulas.FORMULAS.nextServerSave({ now: Date.now() }).at); }

  // ---------------------------------------------------------------- charts
  // One chart engine for every tracker chart (2026-12-02). The SVG is drawn at the width it is shown at (redrawn when that
  // width changes), so text is never stretched or cropped; axes use rounded steps; days or polls without usable data
  // are hatched bands, never zero; hovering or the arrow keys show the exact value of a slot.
  //   barChart(points, opts): points [{label, title?, value, value2?, gap?, mark?}] - value2: an upper bound drawn
  //     lighter behind the bar (activity); negative values go below the zero line (net XP change).
  //   lineChart(points, opts): points [{label, title?, value}] - value null: no data (the line breaks).
  //     points may carry band [low, high] (what is usual there), drawn softly behind the line and named by opts.band.
  //   opts: {label (text alternative), tick(v) (axis text), fmt(v)? (tooltip text, default tick), invert? (smaller
  //     values on top: ranks), unit2? (tooltip label of value2), time? (line charts of irregular readings, below)}
  //   opts.time {step?, maxGap?, utc?} (2026-12-10): the x axis is time, not one slot per point. Each point needs ms (its
  //     time); points without ms are left out. step: the usual time between readings (default: the median); maxGap: a longer
  //     stretch without readings breaks the line and is a hatched "no data" band as wide as the time it lasted (default
  //     2.5 steps); utc: axis labels in UTC (day and week averages) instead of local time. Axis labels fall on round times.
  var chartId = 0;
  var MIN_MS = 60000, HOUR_MS = 3600000, DAY_MS = 86400000;
  var TIME_STEPS = [5 * MIN_MS, 10 * MIN_MS, 15 * MIN_MS, 30 * MIN_MS, HOUR_MS, 2 * HOUR_MS, 3 * HOUR_MS, 6 * HOUR_MS, 12 * HOUR_MS,
    DAY_MS, 2 * DAY_MS, 3 * DAY_MS, 7 * DAY_MS, 14 * DAY_MS, "1m", "3m", "6m", "12m"];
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
    var f = function (o) { return dates(Object.assign({ timeZone: tz }, o)); };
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
  /** The box of a chart, drawn again when its width changes. draw(width, box, tip) gives the SVG; compare.js draws its own in it. */
  function chartFrame(draw) {
    var box = h("div", { class: "trk-chart-box" });
    var tip = h("div", { class: "trk-tip", hidden: true });
    var current = draw(640, box, tip);
    box.appendChild(current);
    box.appendChild(tip);
    if (window.ResizeObserver) {
      var lastW = 640;
      new ResizeObserver(function (entries) {
        var w = Math.round(entries[0].contentRect.width);
        if (w < 120 || Math.abs(w - lastW) < 4) return;
        lastW = w;
        var next = draw(w, box, tip);
        box.replaceChild(next, current);
        current = next;
      }).observe(box);
    }
    return box;
  }
  function barChart(points, opts) { return chartFrame(function (w, box, tip) { return drawChart("bar", points, opts, w, box, tip); }); }
  function lineChart(points, opts) { return chartFrame(function (w, box, tip) { return drawChart("line", points, opts, w, box, tip); }); }
  /** The hatching of a stretch without data, for the defs of a chart. */
  function gapPattern(id) {
    var pat = svgEl("pattern", { id: id, width: "8", height: "8", patternUnits: "userSpaceOnUse", patternTransform: "rotate(45)" });
    pat.appendChild(svgEl("rect", { width: "8", height: "8", class: "trk-gap-bg" }));
    pat.appendChild(svgEl("line", { x1: "0", y1: "0", x2: "0", y2: "8", class: "trk-gap-line" }));
    return pat;
  }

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
    known.forEach(function (p) { vals.push(p.value || 0); if (p.value2 != null) vals.push(p.value2); if (p.band) vals.push(p.band[0], p.band[1]); });
    var integers = vals.every(function (v) { return Math.round(v) === v; });
    var lo = vals.length ? Math.min.apply(null, vals) : 0, hi = vals.length ? Math.max.apply(null, vals) : 1;
    if (isBar) { lo = Math.min(0, lo); hi = Math.max(0, hi); if (hi === lo) hi = 1; }
    else { var pad = (hi - lo) * 0.08; lo -= pad; hi += pad; }
    var sc = niceScale(lo, hi, W < 520 ? 3 : 4, integers);
    if (!isBar && vals.length && Math.min.apply(null, vals) >= 0 && sc.lo < 0) { sc = niceScale(0, hi, W < 520 ? 3 : 4, integers); }
    var labels = sc.ticks.map(function (v) { return opts.tick(v); });
    var P = { l: Math.max(34, Math.max.apply(null, labels.map(textW)) + 12), r: 14, t: 20, b: 30 };
    var PW = W - P.l - P.r, PH = H - P.t - P.b, slot = PW / n, inv = !!opts.invert;
    var y = function (v) { var f = (v - sc.lo) / ((sc.hi - sc.lo) || 1); return P.t + PH * (inv ? f : 1 - f); };
    // time mode: the axis runs from half a step before the first reading to half a step after the last
    var t0 = tm && points.length ? points[0].ms - tStep / 2 : 0, t1 = tm && points.length ? points[points.length - 1].ms + tStep / 2 : 1;
    if (t1 <= t0) t1 = t0 + 1;
    var xt = function (ms) { return P.l + (ms - t0) / (t1 - t0) * PW; };
    var cx = tm ? function (i) { return xt(points[i].ms); } : function (i) { return P.l + (i + 0.5) * slot; };
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "trk-chart trk-chart-" + kind, role: "img", "aria-label": opts.label, tabindex: "0" });
    var defs = svgEl("defs");
    var grad = svgEl("linearGradient", { id: id + "-g", x1: "0", y1: "0", x2: "0", y2: "1" });
    grad.appendChild(svgEl("stop", { offset: "0%", class: "trk-area-top" }));
    grad.appendChild(svgEl("stop", { offset: "100%", class: "trk-area-bottom" }));
    defs.appendChild(gapPattern(id + "-h")); defs.appendChild(grad); svg.appendChild(defs);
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
      // What is usual at each point (opts.band names it): a soft band behind the line, only where the baseline exists.
      var strip = [], drawStrip = function () {
        if (strip.length > 1) svg.appendChild(svgEl("path", { class: "trk-band", d: "M" + strip.map(function (i) { return cx(i).toFixed(1) + " " + y(points[i].band[1]).toFixed(1); }).join(" L") + " L" +
          strip.slice().reverse().map(function (i) { return cx(i).toFixed(1) + " " + y(points[i].band[0]).toFixed(1); }).join(" L") + " Z" }));
        strip = [];
      };
      points.forEach(function (p, i) {
        if (!p.band || (strip.length && tm && p.ms - points[strip[strip.length - 1]].ms > tGap)) drawStrip();
        if (p.band) strip.push(i);
      });
      drawStrip();
      var floor = inv ? P.t : P.t + PH;
      segs.forEach(function (sg) {
        var d = sg.map(function (i, k) { return (k ? "L" : "M") + cx(i).toFixed(1) + " " + y(points[i].value).toFixed(1); }).join(" ");
        if (sg.length > 1 && !inv && !opts.band) svg.appendChild(svgEl("path", { d: d + " L" + cx(sg[sg.length - 1]).toFixed(1) + " " + floor + " L" + cx(sg[0]).toFixed(1) + " " + floor + " Z", fill: "url(#" + id + "-g)", class: "trk-area" }));
        svg.appendChild(svgEl("path", { d: d, class: "trk-line" }));
      });
      var many = known.length > Math.max(24, PW / 14);
      points.forEach(function (p, i) {
        if (p.value == null) return;
        var lastPt = i === points.length - 1 || points.slice(i + 1).every(function (q) { return q.value == null; });
        if (!many || lastPt || lone[i]) svg.appendChild(svgEl("circle", { cx: cx(i), cy: y(p.value), r: lastPt ? 4.5 : 3, class: lastPt ? "trk-dot trk-dot-last" : "trk-dot" }));
      });
    }
    // The highest value (the best rank) carries its number, so a chart says something before anyone points at it.
    var peak = -1, flat = true;
    points.forEach(function (p, i) {
      if (isBar ? p.gap || !(p.value > 0) : p.value == null) return;
      if (peak >= 0 && p.value !== points[peak].value) flat = false;
      if (peak < 0 || (inv ? p.value < points[peak].value : p.value > points[peak].value)) peak = i;
    });
    if (known.length >= 5 && !flat) {
      var pk = points[peak], word = fmt(pk.value), hw = textW(word) / 2, px = cx(peak);
      var side = px - hw < P.l ? "start" : px + hw > W - 2 ? "end" : "middle";
      var pt = svgEl("text", { x: side === "start" ? P.l + 2 : side === "end" ? W - 2 : px, y: Math.max(11, y(Math.max(pk.value, isBar && pk.value2 || pk.value)) - (pk.mark ? 14 : 8)), class: "trk-peak", "text-anchor": side });
      pt.textContent = word; svg.appendChild(pt);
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
      if (p.band && opts.band) tip.appendChild(h("span", { class: "trk-tip-sub", text: opts.band + ": " + fmt(p.band[0]) + " – " + fmt(p.band[1]) }));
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

  // ---------------------------------------------------------------- shared small parts
  function catName(c) { var k = "js.hs." + c, v = t(k); return v === k ? c : v; }   // the highscore category names of the Tibia data pages
  function sourceName(s) {
    if (s === "online" || s === "guild_member" || s === "tibiadata_profile" || s === "name_list") return t("trk.source." + s);
    var m = /^highscores:(\w+)$/.exec(s || "");
    return m ? t("trk.source.highscores", { category: catName(m[1]) }) : String(s || "–");
  }
  /** "Recorded" (observed directly) or "Calculated" (from recorded observations): shown with the note of every figure group. */
  function tag(kind) { return [h("span", { class: "sr-only", text: ", " }), h("span", { class: "trk-tag trk-tag-" + kind, text: t("trk.tag." + kind) })]; }
  function tiles(list) {
    return h("dl", { class: "trk-tiles" }, list.filter(Boolean).map(function (x) {
      return h("div", { class: "trk-tile" }, h("dt", { text: x[0] }), h("dd", null, x[1] == null || x[1] === "" ? "–" : x[1]), x[2] ? h("dd", { class: "trk-tile-note" }, x[2]) : null);
    }));
  }
  /** The game picture of a creature (pictures.js), and a label with it in front. size: "" (lists), "lg" or "xl". */
  function creaturePic(name, size) { return window.TFPictures ? window.TFPictures.creature(name, size) : null; }
  function withPic(pic, label) { return pic ? h("span", { class: "with-pic" }, pic, label) : label; }
  /** Words TibiaData gives in English only ("regular", "Premium Account", "since release") in the page's language; anything else as it is. */
  function apiValue(v) {
    if (v == null || v === "") return "–";
    var k = "js.api." + String(v).toLowerCase().replace(/[^a-z0-9]+/g, "_"), x = t(k);
    return x === k ? String(v) : x;
  }
  /** What is left of an auction ("3 days", "5 hours") in the page's language. */
  function timeLeft(s) {
    var m = /^(\d+)\s+(day|hour|minute)s?$/.exec(String(s || "").trim());
    try { return m ? numbers({ style: "unit", unit: m[2], unitDisplay: "long" }).format(+m[1]) : apiValue(s); } catch (e) { return apiValue(s); }
  }
  /** A vocation with the weapon that stands for it. */
  function vocation(name) { return name === "None" ? t("js.noVocation") : name ? withPic(window.TFPictures ? window.TFPictures.vocation(name) : null, name) : "–"; }
  /** The plural form of a count in the page's language: keys like "trk.assistsN.one". */
  function plural(n) { return window.Intl && Intl.PluralRules ? kept("PluralRules", {}).select(n) : n === 1 ? "one" : "other"; }
  function compact(v) { return numbers({ notation: "compact", maximumFractionDigits: 1 }).format(v); }
  function whenDay(iso) { var d = new Date(iso); return iso && !isNaN(d) ? dates({ dateStyle: "medium" }).format(d) : "–"; }
  function whenShort(iso) { var d = new Date(iso); return isNaN(d) ? "–" : dates({ month: "short", day: "numeric", hour: "numeric", minute: "2-digit" }).format(d); }
  function clock(iso) { var d = new Date(iso); return isNaN(d) ? "–" : dates({ hour: "numeric", minute: "2-digit" }).format(d); }
  /** A moment known to lie between two checks: the middle of a window of at most 20 minutes ("Dec 26, 6:20 PM"), else both ends. sameDay: the
   *  moment before it in the same line; only the clock time is shown when both fall on one day. */
  function aboutTime(a, b, sameDay) {
    var x = Date.parse(a || ""), y = Date.parse(b || "");
    if (!isFinite(x) || !isFinite(y) || y - x > 20 * 60000) return windowText(a, b);
    var mid = new Date((x + y) / 2);
    return sameDay && new Date(sameDay).toDateString() === mid.toDateString() ? clock(mid) : whenShort(mid);
  }
  function one(v) { return v == null ? "–" : numbers({ maximumFractionDigits: 1 }).format(v); }
  function dateText(s) {
    if (!s) return "–";
    return dates({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z"));
  }
  function weekdayNames() {
    var f = dates({ weekday: "short", timeZone: "UTC" }), out = [];
    for (var i = 0; i < 7; i++) out.push(f.format(new Date(Date.UTC(2026, 10, 23 + i))));   // 2026-11-23 is a Monday
    return out;
  }
  function periodLabel(p) { return t("trk.popPeriod." + p); }
  function enc(x) { return encodeURIComponent(x); }

  /**
   * A change against an earlier period: arrow, signed text and (for screen readers) the word, so the colour is never the only
   * sign. value: the number that decides the direction; text: what is shown (default: the value as a percentage).
   */
  function change(value, text) {
    if (value == null) return h("span", { class: "trk-muted", text: "–" });
    var dir = value > 0 ? "up" : value < 0 ? "down" : "same";
    return h("span", { class: "change change-" + dir }, icon(dir === "up" ? "arrow-up" : dir === "down" ? "arrow-down" : "minus"),
      h("span", { class: "sr-only", text: t("trk.change." + dir) + " " }), text == null ? pctText(value) : text);
  }
  /** A signed percentage of a value given in percent (12.3 -> "+12.3%"). */
  function pctText(v) { return v == null ? "–" : signedPct.format(v / 100); }
  /**
   * A ranking as bars: [{label (text or link), value, text, note?, thin?, pic?}], longest first, each with its value as text.
   * opts: {max?, ordered? (numbers in front)}.
   */
  function barList(items, opts) {
    var max = (opts && opts.max) || items.reduce(function (m, x) { return Math.max(m, x.value || 0); }, 0) || 1;
    return h("ol", { class: "trk-bars" + (opts && opts.ordered ? " trk-bars-ranked" : opts && opts.stacked ? " trk-bars-stacked" : "") }, items.map(function (x) {
      return h("li", { class: x.pic ? "has-pic" : null }, x.pic, h("span", { class: "trk-bar-name" }, x.label, x.note ? h("span", { class: "trk-bar-note", text: x.note }) : null),
        h("span", { class: "trk-bar-track", "aria-hidden": "true" }, h("span", { class: "trk-bar-fill" + (x.thin ? " trk-bar-thin" : ""), style: "width:" + Math.max(1, Math.round(100 * (x.value || 0) / max)) + "%" })),
        h("span", { class: "trk-bar-value" }, x.text));
    }));
  }
  /** A value in a table cell with a thin bar under it (its share of max). */
  function valueBar(value, max, text) {
    return h("span", { class: "trk-vbar" }, h("span", { text: text }), h("span", { class: "trk-vbar-track", "aria-hidden": "true" }, h("span", { class: "trk-vbar-fill", style: "width:" + Math.max(1, Math.round(100 * Math.max(0, value || 0) / (max || 1))) + "%" })));
  }
  /** Methods, coverage and other background of a figure, one click away: a closed <details> under the numbers. */
  function about(body, title) { return h("details", { class: "trk-about" }, h("summary", { text: title || t("trk.about") }), h("div", { class: "trk-about-body" }, body)); }
  /** Time range links or buttons: list of keys, the current one, and href(key) or pick(key). */
  function rangeNav(list, current, how) {
    return h("nav", { class: "trk-range", "aria-label": t("trk.period") }, list.map(function (p) {
      return how.href ? h("a", { class: "chip", href: how.href(p), "aria-current": p === current ? "page" : null, text: periodLabel(p) })
        : h("button", { type: "button", class: "chip", "aria-pressed": p === current ? "true" : "false", text: periodLabel(p), onclick: function () { how.pick(p); } });
    }));
  }
  /** "21 – 27 Dec 2026" for a ranking period, or "21 – 23 Dec 2026, week still running". */
  function spanLabel(type, key, computedAt) {
    var s = window.TFInsights ? window.TFInsights.periodSpan(type, key, computedAt) : null;
    if (!s) return key || "–";
    if (s.from === s.to) return dayLong(s.from);
    var end = s.last || s.to, f = dates({ day: "numeric", month: "short", year: "numeric", timeZone: "UTC" }), a = new Date(s.from + "T12:00:00Z"), b = new Date(end + "T12:00:00Z");
    var text = s.from === end ? f.format(a) : f.formatRange ? f.formatRange(a, b) : f.format(a) + " – " + f.format(b);
    return s.complete ? text : t("trk.stillRunning." + (type === "month" ? "month" : "week"), { range: text });
  }

  window.TFStats = {
    LOCALE: LOCALE, about: about, aboutTime: aboutTime, clock: clock, phone: phone, add: add, api: api, apiValue: apiValue, ApiError: ApiError, apiParam: apiParam, available: available, badge: badge, barChart: barChart,
    barList: barList, calDate: calDate, catName: catName, change: change, charLink: charLink, chartBlock: chartBlock, chartFrame: chartFrame, clear: clear, compact: compact,
    countLine: countLine, creatureKills: creatureKills, withNewestBoost: withNewestBoost, creaturePic: creaturePic, dateText: dateText, day: day, dayLong: dayLong, daysBetween: daysBetween, duration: duration, empty: empty, enc: enc,
    errorBox: errorBox, freshness: freshness, freshText: freshText, gapPattern: gapPattern, h: h, hours: hours, icon: icon, isStatic: isStatic, legendItem: legendItem,
    lineChart: lineChart, liveHref: liveHref, liveWorld: liveWorld, loading: loading, net: net, niceScale: niceScale, normName: normName, num: num, one: one, page: page,
    pageHref: pageHref, pager: pager, params: params, paths: paths, pct: pct, pctText: pctText, periodLabel: periodLabel, plural: plural, rangeNav: rangeNav,
    tibiaToday: tibiaToday, rememberedWorld: rememberedWorld, rememberWorld: rememberWorld, root: root, section: section, signed: signed, sortTable: sortTable,
    sourceLine: sourceLine, sourceName: sourceName, spanLabel: spanLabel, svgEl: svgEl, table: table, tag: tag, textW: textW, tiles: tiles, timeLeft: timeLeft, valueBar: valueBar, viewSwitch: viewSwitch,
    vocation: vocation, weekdayNames: weekdayNames, when: when, whenDay: whenDay, whenShort: whenShort, windowText: windowText, withPic: withPic, worldBar: worldBar, worldLink: worldLink
  };
})();
