/*
 * The home page's dashboard: how many people play right now and whether that is usual (TibiaData "worlds" and the recorded
 * population), what changed this week and the top lists of the last day and week (the tracker API, stats-core.js, with its
 * published fallback). What counts as a change is decided in insights.js, never here.
 *
 * Each block loads on its own and only when it is near the screen; one that fails says so and can be tried again, the others
 * stay. Blocks that need the tracker ([data-dash-tracker]) stay hidden while it is not available (TF_SITE.tracker).
 */
(function () {
  "use strict";
  var TF = window.TF, S = window.TFStats, I = window.TFInsights, API = window.TFData;
  if (!TF || !S || !I || !API) return;
  var t = TF.t, h = S.h, num = S.num, icon = S.icon, clear = S.clear, DAY = 86400000;
  function $(sel) { return document.querySelector(sel); }
  function stored(key, allowed, fallback) { try { var v = localStorage.getItem(key); return allowed.indexOf(v) >= 0 ? v : fallback; } catch (e) { return fallback; } }
  function store(key, v) { try { localStorage.setItem(key, v); } catch (e) { /* not remembered */ } }
  /** Runs fn once when el comes within a screen of the visible part (at once without IntersectionObserver). */
  function whenNear(el, fn) {
    if (!el) return;
    if (!window.IntersectionObserver) { fn(); return; }
    var io = new IntersectionObserver(function (list) { if (list.some(function (x) { return x.isIntersecting; })) { io.disconnect(); fn(); } }, { rootMargin: "600px 0px" });
    io.observe(el);
  }
  function fail(box, retry) { return function (e) { if (!e || !e.kind) { if (TF.dev) console.error(e); e = S.ApiError("server"); } clear(box).appendChild(S.errorBox(e, retry)); }; }
  function regionName(r) { var k = "js.region." + r.toLowerCase().replace(/\s+/g, ""), v = t(k); return v === k ? r : v; }
  function time(ms) { return new Intl.DateTimeFormat(S.LOCALE, { hour: "2-digit", minute: "2-digit" }).format(new Date(ms)); }
  function capital(s) { return s ? s.charAt(0).toLocaleUpperCase(S.LOCALE) + s.slice(1) : s; }
  function killsLink(race) { return S.pageHref("kills", "race=" + S.enc(race)); }
  function pct(v) { return S.pctText(Math.abs(v) >= 10 ? Math.round(v) : v); }
  /** A percentage without its sign, for sentences that already say more or fewer. */
  function share(v) { return pct(Math.abs(v)).replace(/^\+/, ""); }

  // ---------------------------------------------------------------- players online now, against the usual, and by region
  var live = null, total = null;
  function drawUsual() {
    var box = $("[data-players-usual]");
    if (!box || !live) return;
    clear(box);
    var u = total ? I.usualForHour(total.points, total.worlds_max, live.at) : null, a = I.againstUsual(live.players, u);
    if (!a) return;
    var key = a.level === "usual" || !a.pct ? "same" : a.level;
    box.appendChild(h("span", { class: "change change-" + ({ above: "up", below: "down", same: "same" })[key] }, icon(({ above: "arrow-up", below: "arrow-down", same: "minus" })[key]),
      t("dash.usual." + key, { pct: share(a.pct) })));
    box.appendChild(h("span", { class: "dash-usual-range", text: t("dash.usual.range", { from: num(Math.round(u.lo / 100) * 100), to: num(Math.round(u.hi / 100) * 100) }) }));
  }
  function loadNow() {
    var now = $("[data-players-now]"), side = $("[data-players-regions]");
    if (!now || !side) return;
    API.get("worlds", []).then(function (r) {
      var w = r.data.worlds, list = w.regular_worlds || [], ex = I.extremes(list), regions = I.regions(list);
      live = { players: w.players_online, at: typeof r.dataAt === "number" ? r.dataAt : r.fetchedAt };
      clear(now).appendChild(h("a", { class: "dash-number", href: S.liveHref("worlds") }, num(w.players_online)));
      now.appendChild(h("span", { class: "dash-number-label", text: t("dash.playersNow", { worlds: num(list.length), time: time(live.at) }) }));
      now.removeAttribute("aria-busy");
      drawUsual();
      function remember(region) { return function () { try { sessionStorage.setItem("tf-worlds-region", region); } catch (e) { /* the list opens unfiltered */ } }; }
      clear(side).appendChild(h("h3", { text: t("dash.byRegion") }));
      side.appendChild(S.barList(regions.map(function (x) {
        return { label: h("a", { href: S.liveHref("worlds"), onclick: remember(x.region), text: regionName(x.region) }), value: x.players, text: num(x.players), note: t("dash.worldsN", { n: num(x.worlds) }) };
      })));
      function row(key, world, value, note) {
        return h("div", null, h("dt", { text: t(key) }), h("dd", null, world ? h("a", { href: S.liveHref("world/" + world) }, world) : null, world ? " " : null, h("strong", { text: value }), note ? h("span", { class: "dash-fact-note", text: note }) : null));
      }
      side.appendChild(h("dl", { class: "dash-facts" }, [
        ex ? row("dash.busiest", ex.most.name, num(ex.most.players_online)) : null,
        ex && ex.least !== ex.most ? row("dash.quietest", ex.least.name, num(ex.least.players_online)) : null,
        w.record_players ? row("dash.record", null, num(w.record_players), S.whenDay(w.record_date)) : null]));
      side.removeAttribute("aria-busy");
    }).catch(function (e) {
      clear(now).hidden = true;
      side.removeAttribute("aria-busy");
      fail(side, function () { now.hidden = false; S.clear(side).appendChild(S.loading()); loadNow(); })(e);
    });
  }

  var RANGES = ["24h", "7d", "30d"], RANGE_DAYS = { "24h": 1, "7d": 7, "30d": 30 };
  function drawHistory(box) {
    var range = stored("tf-home-range", RANGES, "7d"), HOUR = 3600000, max = total.worlds_max;
    var from = Date.now() - RANGE_DAYS[range] * DAY, pts = [];
    total.points.forEach(function (p, i) {
      var ms = Date.parse(p[0]), full = !(max && p[2] < I.LIMITS.fullCheck * max);
      if (ms < from || (!full && i === total.points.length - 1)) return;   // the running hour is not complete yet
      var u = I.usualForHour(total.points, max, ms);
      pts.push({ ms: ms, at: p[0], title: S.when(p[0]), value: full ? p[1] : null, raw: p[1], worlds: p[2], band: u ? [u.lo, u.hi] : null, note: full ? null : t("trk.popPartialPoint", { n: num(p[2]), max: num(max) }) });
    });
    var known = pts.filter(function (p) { return p.value != null; }), banded = pts.some(function (p) { return p.band; });
    clear(box);
    box.appendChild(h("div", { class: "dash-chart-head" }, h("h3", { text: t("dash.chartTitle") }),
      S.rangeNav(I.usefulPeriods(RANGES, total.recorded_since, Date.now(), range), range, { pick: function (p) { store("tf-home-range", p); drawHistory(box); var b = box.querySelector("[aria-pressed=true]"); if (b) b.focus(); } })));
    if (!known.length) { box.appendChild(S.empty(t("dash.noHistory"))); return; }
    var top = known.reduce(function (a, b) { return b.value > a.value ? b : a; }), low = known.reduce(function (a, b) { return b.value < a.value ? b : a; });
    var round = function (v) { return num(Math.round(v)); };
    box.appendChild(S.lineChart(pts, { label: t("dash.chartAlt", { from: S.when(known[0].at), to: S.when(known[known.length - 1].at), low: round(low.value), high: round(top.value) }),
      tick: function (v) { return S.compact(Math.round(v)); }, fmt: round, band: t("dash.usual.legend"), time: { step: HOUR, maxGap: HOUR * 1.5 } }));
    box.appendChild(h("p", { class: "trk-legend" }, S.legendItem("trk-sw-line", t("dash.chartLine")), banded ? S.legendItem("trk-sw-band", t("dash.usual.legend")) : null,
      known.some(function (p, i) { return i && p.ms - known[i - 1].ms > HOUR * 1.5; }) ? S.legendItem("trk-sw-gap", t("trk.chartNoData")) : null));
    box.appendChild(h("details", { class: "trk-data" }, h("summary", { text: t("trk.showData") }), S.table([
      { label: t("dash.col.hour"), get: function (p) { return p.title; } },
      { label: t("dash.col.players"), num: true, get: function (p) { return p.value == null ? t("trk.chartNoData") : round(p.value); } },
      { label: t("dash.usual.legend"), num: true, get: function (p) { return p.band ? round(p.band[0]) + " – " + round(p.band[1]) : "–"; } }], pts.slice().reverse(), t("dash.chartTitle"))));
    box.appendChild(S.about([h("p", { text: t("dash.aboutPlayers", { since: S.whenDay(total.recorded_since), days: num(I.LIMITS.usualMinDays) }) }),
      h("p", null, h("a", { href: S.pageHref("worlds") }, t("dash.allHistory")))]));
  }
  function loadHistory() {
    var box = $("[data-players-history]");
    if (!box) return;
    S.api("population/total?period=30d").then(function (j) { total = j.data; drawHistory(box); drawUsual(); })
      .catch(fail(box, function () { clear(box).appendChild(S.loading()); loadHistory(); }));
  }

  // ---------------------------------------------------------------- what changed this week (rules: insights.js)
  function finding(ic, title, href, text) {
    return h("li", { class: "finding" }, icon(ic), h("div", null, h("h3", null, h("a", { href: href, text: title })), h("p", { text: text })));
  }
  function loadChanges() {
    var box = $("[data-changes]");
    if (!box) return;
    var ok = 0, lastError = null;
    function part(path) { return S.api(path).then(function (j) { ok++; return j; }, function (e) { lastError = e; return null; }); }
    Promise.all([part("population?period=7d"), part("killstats/trends?days=7"), part("killstats/summary"), S.isStatic() ? null : part("world-changes?limit=100")]).then(function (a) {
      if (!ok) throw lastError;
      var out = [], worlds = a[0] ? a[0].data.worlds : [], typ = I.typicalChange(worlds), wh = function (n) { return S.pageHref("worlds", "name=" + S.enc(n)); };
      I.recordsBroken(a[3] && a[3].data, Date.now() - 7 * DAY).slice(0, 2).forEach(function (r) {
        out.push(finding("trophy", t("dash.change.record", { world: r.world }), wh(r.world), t("dash.change.recordText", { n: num(r.to), date: S.whenDay(r.at), old: num(r.from) })));
      });
      if (a[1] && a[1].meta && a[1].meta.enough_data) {
        var all = I.killTotals(a[2] && a[2].data.days, a[1].meta);
        I.killShifts(a[1].data, all && all.pct).slice(0, 3).forEach(function (k) {
          out.push(finding(k.kind === "new" || k.kind === "up" ? "trending-up" : "trending-down", capital(t("dash.change.kill." + k.kind, { race: k.race })), killsLink(k.race),
            t("dash.change.killText." + k.kind, { n: num(Math.round(k.recent)), old: num(Math.round(k.base)), pct: k.pct == null ? "" : pct(k.pct) })));
        });
      }
      I.worldShifts(worlds).slice(0, 2).forEach(function (w) {
        out.push(finding(w.direction === "up" ? "trending-up" : "trending-down", t("dash.change.world." + w.direction, { world: w.name }), wh(w.name),
          t("dash.change.worldText", { pct: pct(w.change), typical: pct(typ.median) })));
      });
      if (typ && Math.abs(typ.median) >= 5) out.push(finding(typ.median > 0 ? "trending-up" : "trending-down", t("dash.change.typical." + (typ.median > 0 ? "up" : "down")), S.pageHref("worlds", "period=7d"),
        t("dash.change.typicalText." + (typ.median > 0 ? "up" : "down"), { pct: share(typ.median) })));
      clear(box).appendChild(out.length ? h("ul", { class: "findings" }, out.slice(0, 6)) : S.empty(t("dash.change.none")));
      var m = a[1] && a[1].meta;
      box.appendChild(S.about([h("p", { text: t("dash.aboutChanges") }),
        m && m.recent && m.base ? h("p", { text: t("dash.aboutKills", { from: S.day(m.recent[0]), to: S.day(m.recent[1]), from2: S.day(m.base[0]), to2: S.day(m.base[1]) }) }) : null]));
      box.removeAttribute("aria-busy");
    }).catch(fail(box, function () { clear(box).appendChild(S.loading()); loadChanges(); }));
  }

  // ---------------------------------------------------------------- top lists of the last day or week
  var TOP = {
    xp: { path: function (p) { return "rankings?kind=xp&period=" + p + "&limit=5"; }, all: function (p) { return S.pageHref("rankings", "kind=xp&period=" + p); },
      read: function (j, p) {
        return { when: S.spanLabel(p, j.data.key, j.data.computed), rows: j.data.entries.slice(0, 5).map(function (e) {
          return { label: S.charLink(e.character), note: e.character.world, value: e.value, text: h("span", { title: S.net(e.value) }, "+" + S.compact(e.value)) };
        }) };
      } },
    kills: { path: function (p) { return "killstats?limit=5&sort=" + (p === "week" ? "week_killed" : "killed"); }, all: function (p) { return S.pageHref("kills", p === "week" ? "sort=week_killed" : ""); },
      read: function (j, p) {
        var per = j.meta.period || {};
        return { when: p === "week" ? t("dash.fromTo", { from: S.day(per.week_from), to: S.day(per.day) }) : S.dayLong(per.day), rows: j.data.slice(0, 5).map(function (r) {
          var v = p === "week" ? r.week_killed : r.day_killed;
          return { label: h("a", { href: killsLink(r.race) }, capital(r.race)), value: v, text: h("span", { title: num(v) }, S.compact(v)) };
        }) };
      } },
    guilds: { path: function (p) { return "guild-rankings?kind=gained&days=" + (p === "week" ? 7 : 1) + "&limit=5"; }, all: function () { return S.pageHref("guilds", "view=rankings&kind=gained&days=7"); },
      read: function (j, p) {
        var n = (j.meta && j.meta.days) || 7;
        return { when: n === 1 ? t("dash.last24h") : t("trk.lastDays", { n: n }), rows: j.data.slice(0, 5).map(function (x) {
          return { label: h("a", { href: S.pageHref("guilds", "id=" + S.enc(x.guild.id)) }, x.guild.name), note: x.guild.world, value: x.value, text: "+" + num(x.value) };
        }) };
      } }
  };
  function loadTop() {
    var bar = $("[data-top-range]"), period = stored("tf-home-top", ["day", "week"], "week");
    if (!bar) return;
    clear(bar);
    ["day", "week"].forEach(function (p) {
      bar.appendChild(h("button", { type: "button", class: "chip", "aria-pressed": p === period ? "true" : "false", text: t("trk.periodName." + p), onclick: function () { store("tf-home-top", p); loadTop(); $("[data-top-range] [aria-pressed=true]").focus(); } }));
    });
    Object.keys(TOP).forEach(function (k) {
      var box = $("[data-top='" + k + "']"), def = TOP[k];
      if (!box) return;
      var token = box.topToken = {};
      clear(box).appendChild(S.loading());
      S.api(def.path(period)).then(function (j) {
        if (box.topToken !== token) return;   // the other period was chosen meanwhile
        var r = def.read(j, period);
        clear(box).appendChild(h("p", { class: "dash-when", text: r.when }));
        box.appendChild(r.rows.length ? S.barList(r.rows, { ordered: true }) : S.empty(t("dash.top.none")));
        box.appendChild(h("p", { class: "dash-more" }, h("a", { href: def.all(period) }, t("dash.top.all." + k))));
      }).catch(function (e) { if (box.topToken === token) fail(box, loadTop)(e); });
    });
  }

  whenNear($("[data-players-now]"), loadNow);
  document.querySelectorAll("[data-dash-tracker]").forEach(function (el) { el.hidden = !S.available(); });
  if (S.available()) {
    whenNear($("[data-players-history]"), loadHistory);
    whenNear($("[data-changes]"), loadChanges);
    whenNear($("[data-top-range]"), loadTop);
  } else document.documentElement.classList.add("no-tracker");
})();
