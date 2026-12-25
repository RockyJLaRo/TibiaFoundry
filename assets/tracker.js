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
  var TF = window.TF, S = window.TFStats;   // stats-core.js: data source, tables, charts and the shared parts of the pages
  if (!TF || !S) return;
  var t = TF.t, SITE = TF.site || {}, LOCALE = S.LOCALE;
  var pct = S.pct, root = S.root, page = S.page, params = S.params, isStatic = S.isStatic, available = S.available, h = S.h, icon = S.icon,
    clear = S.clear, paths = S.paths, charLink = S.charLink, worldLink = S.worldLink, apiParam = S.apiParam, pageHref = S.pageHref,
    liveHref = S.liveHref, rememberedWorld = S.rememberedWorld, rememberWorld = S.rememberWorld, liveWorld = S.liveWorld, viewSwitch = S.viewSwitch,
    worldBar = S.worldBar, num = S.num, net = S.net, when = S.when, day = S.day, dayLong = S.dayLong, calDate = S.calDate, hours = S.hours,
    duration = S.duration, windowText = S.windowText, ApiError = S.ApiError, api = S.api, freshness = S.freshness, loading = S.loading,
    errorBox = S.errorBox, empty = S.empty, sourceLine = S.sourceLine, section = S.section, badge = S.badge, freshText = S.freshText, table = S.table,
    sortTable = S.sortTable, pager = S.pager, countLine = S.countLine, barChart = S.barChart, lineChart = S.lineChart, chartBlock = S.chartBlock,
    legendItem = S.legendItem, daysBetween = S.daysBetween, catName = S.catName, sourceName = S.sourceName, tag = S.tag, tiles = S.tiles,
    compact = S.compact, whenDay = S.whenDay, whenShort = S.whenShort, one = S.one, dateText = S.dateText, weekdayNames = S.weekdayNames,
    periodLabel = S.periodLabel, enc = S.enc, change = S.change, pctText = S.pctText, barList = S.barList, about = S.about, rangeNav = S.rangeNav,
    spanLabel = S.spanLabel, valueBar = S.valueBar, add = S.add, I = window.TFInsights;

  // ---------------------------------------------------------------- views
  function run(render) {
    clear(root).appendChild(loading());
    render().then(function () {
      // A link to a part of a page that was only just drawn (sorting or filtering a list further down reloads the page).
      var at = location.hash.length > 1 && document.getElementById(location.hash.slice(1));
      if (at && root.contains(at)) at.scrollIntoView();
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
            { label: t("trk.col.live"), get: currentLink },
          ], d.exact), n > 1 ? t("trk.disambiguation", { n: n }) : null));
        }
        if (d.matches.length) out.appendChild(section(t("trk.matchesTitle"), table([
          { label: t("trk.col.name"), get: function (r) { return r.name; } },
          { label: t("trk.col.status"), get: function (r) { return r.current ? t("trk.currentName") : t("trk.formerName"); } },
          { label: t("trk.col.character"), get: function (r) { return charLink(r.character); } },
          { label: t("trk.col.world"), get: function (r) { return worldLink(r.character.world); } },
          { label: t("trk.col.live"), get: currentLink },
        ], d.matches)));
        out.appendChild(sourceLine(j.meta));
      }).catch(function (e) { clear(out).appendChild(errorBox(e && e.kind ? e : ApiError("server"), function () { search(q); })); });
    }
    // A record's current name as Tibia.com shows it now (a former name may belong to someone else by now).
    function currentLink(r) { var c = r.character || {}; return c.name ? h("a", { href: liveHref("character/" + c.name), "aria-label": t("trk.col.live") + ": " + c.name }, c.name) : "–"; }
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

  function rangesFor(p, n) { return I.usefulPeriods(RANGES.map(function (x) { return x + "d"; }), p.first_seen, Date.now(), n + "d").map(function (x) { return parseInt(x, 10); }); }
  function rangeDays() { var r = parseInt(params.get("days"), 10); return RANGES.indexOf(r) >= 0 ? r : 30; }
  function rangeFromTo(n) {
    var to = new Date(), from = new Date(to.getTime() - (n - 1) * 86400000);
    return { from: from.toISOString().slice(0, 10), to: to.toISOString().slice(0, 10) };
  }

  // ---------------------------------------------------------------- character history (tracker profile and the Tibia data profile)
  var RANGES = [7, 30, 90, 365];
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
    var former = (p.names || []).map(function (a) { return a.name; }).filter(function (n, i, all) { return n !== p.name && all.indexOf(n) === i; });
    return h("div", { class: "trk-head framed" },
      h("h2", { class: "trk-name", text: p.name }),
      h("p", { class: "trk-sub" }, [p.vocation, p.level != null ? t("trk.levelN", { n: num(p.level) }) : null].filter(Boolean).join(" · "), " · ", worldLink(p.world), " ", badge(p.online_now ? "online" : p.status === "active" ? "offline" : p.status)),
      former.length ? h("p", { class: "trk-sub", text: t("trk.formerNames", { names: former.join(", ") }) }) : null,
      h("p", { class: "field-hint" }, p.online_now ? t("trk.onlineSince") + " " + windowText(p.online_now.since_at_least, p.online_now.since_at_most) : p.last_seen ? t("trk.lastSeen") + ": " + when(p.last_seen) : t("trk.neverSeenOnline"),
        " · ", t("trk.asOf") + ": ", freshText(p.as_of)));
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
  /** Total experience of a level: 50/3 (L^3 - 6L^2 + 17L - 12), as the experience calculator. */
  function levelXp(l) { return (50 * (l * l * l - 6 * l * l + 17 * l - 12)) / 3; }

  /**
   * The history sections of a profile. lv: heading level of the sections (2 on the tracker page, 3 inside the Tibia data
   * profile). Every chart has its numbers in a table; gaps are never drawn as zero; every group says whether it was
   * collected directly or derived from recorded observations.
   */
  function historySections(d, lv) {
    // lv stays the heading level for the whole profile: a later variable of the same name once made every heading below the
    // forecast an <h2395> (the character's level), unstyled and unknown to screen readers.
    var out = [], p = d.p, xp = d.xp, act = d.act, ses = d.ses;
    function sec(title, body, note, kind, id) {
      return h("section", { class: "data-section trk-section", id: id && lv === 2 ? "record-" + id : null }, h("h" + lv, { class: "trk-section-title", text: title }),
        note || kind ? h("p", { class: "field-hint" }, note, kind ? tag(kind) : null) : null, body);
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

    // How the character is doing in this period: level, XP, best day, time online, rank. What the record itself is comes last.
    var rankBy = {};
    xp.rank_history.forEach(function (x) { if (x.list === "all") rankBy[x.day] = x; });
    var ranked = days.filter(function (x) { return rankBy[x]; }), rankA = ranked.length ? rankBy[ranked[0]].rank : null, rankB = ranked.length ? rankBy[ranked[ranked.length - 1]].rank : null;
    var best = exact.reduce(function (m, x) { return x.value > 0 && (!m || x.value > m.value) ? x : m; }, null);
    var covered = actPts.filter(function (x) { return !x.gap; }), played = covered.filter(function (x) { return x.a && x.a.online_min_s > 0; });
    var levelA = known.length ? known[0] : null, levelB = known.length ? known[known.length - 1].value : p.level, levelUp = levelA ? levelB - levelA.value : 0;
    out.push(sec(t("trk.lastDays", { n: days.length }), tiles([
      [t("trk.col.level"), levelB != null ? num(levelB) : "–", levelA ? [change(levelUp, net(levelUp)), " ", t("trk.since", { from: num(levelA.value), day: day(levelA.day) })] : null],
      [t("trk.xpTitle"), exact.length ? net(total) : "–", t("trk.daysKnown", { n: exact.length, total: days.length })],
      best ? [t("trk.bestDay"), net(best.value), best.title] : null,
      [t("trk.timeOnline"), observed ? t("trk.atLeast", { v: hours(observed) }) : "–", covered.length ? t("trk.onDays", { n: num(played.length), total: num(covered.length) }) : null],
      [t("trk.sessions"), num(sessionsN), sessionsN && observed ? t("trk.avgEach", { v: duration(Math.round(observed / sessionsN)) }) : null],
      rankB != null ? [t("trk.rankNow", { world: p.world }), "#" + num(rankB), rankA !== rankB ? [change(rankA - rankB, num(Math.abs(rankA - rankB))), " ", t("trk.since", { from: "#" + num(rankA), day: day(ranked[0]) })] : t("trk.rankSame", { day: day(ranked[0]) })] : null,
    ]), null, null, "summary"));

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
      chartBlock(t("trk.xpChart"), barChart(xpPts, { label: t("trk.xpChartAlt", { n: exact.length, total: days.length }), tick: function (v) { return compact(v); }, fmt: function (v) { return net(v); } }),
        [legendItem("trk-sw-bar", t("trk.legendNet")), legendItem("trk-sw-neg", t("trk.legendNeg")), legendItem("trk-sw-gap", t("trk.legendGapXp"))],
        table([{ label: t("trk.col.day"), get: function (x) { return day(x.day); } }, { label: t("trk.col.netXp"), num: true, get: function (x) { return x.gap ? t("trk.noData") : net(x.value); } }], xpPts)),
      periods.length ? table([
        { label: t("trk.col.period"), get: function (x) { return x[0]; } },
        { label: t("trk.col.netXp"), num: true, get: function (x) { return x[1].v == null ? t("trk.noData") : net(x[1].v); } },
        { label: t("trk.col.exactDays"), num: true, get: function (x) { return num(x[1].k) + " / " + num(x[1].n); } },
      ], periods, t("trk.periodsCaption")) : null,
      h("details", { class: "trk-data" }, h("summary", { text: t(unit === "month" ? "trk.byMonth" : "trk.byWeek") }), table([
        { label: t(unit === "month" ? "trk.col.month" : "trk.col.week"), get: function (g) { return spanLabel(unit, g.key); } },
        { label: t("trk.col.netXp"), num: true, get: function (g) { return g.k ? net(g.v) : t("trk.noData"); } },
        { label: t("trk.col.exactDays"), num: true, get: function (g) { return num(g.k) + " / " + num(g.n); } },
      ], order.map(function (k) { return groups[k]; }).reverse())),
    ], t("trk.xpNote"), "derived", "xp"));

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
    ] : empty(t("trk.noLevels")), t("trk.levelNote"), "derived", "level"));

    // Level forecast (2.6.0): the latest highscore experience and the mean net XP of the exact recent days. No forecast
    // under 3 exact days; without growth the table says so instead of a date.
    var lastPt = xp.points && xp.points.length ? xp.points[xp.points.length - 1] : null;
    function rate(k) {
      var sl = xpPts.slice(-k).filter(function (x) { return !x.gap; });
      return sl.length >= 3 ? { v: sl.reduce(function (s2, x) { return s2 + x.value; }, 0) / sl.length, n: sl.length } : null;
    }
    var r7 = rate(7), r30 = days.length >= 30 ? rate(30) : null, pace = r30 || r7;
    if (lastPt && lastPt.value != null && lastPt.level != null && pace) {
      var nowLevel = lastPt.level, targets = [nowLevel + 1];
      [50, 100].forEach(function (m) { var x = Math.ceil((nowLevel + 1) / m) * m; if (targets.indexOf(x) < 0) targets.push(x); });
      var fcRows = targets.map(function (L) {
        var need = levelXp(L) - lastPt.value, dd = pace.v > 0 ? need / pace.v : null;
        return { level: L, need: need, days: dd, date: dd == null ? null : new Date(Date.now() + dd * 86400000) };
      }).filter(function (x) { return x.need > 0; });
      out.push(sec(t("trk.fc.title"), [
        tiles([
          [t("trk.fc.current"), num(nowLevel), t("trk.fc.asOf", { time: when(lastPt.last_confirmed || lastPt.at) })],
          [t("trk.fc.rate", { n: 7 }), r7 ? net(Math.round(r7.v)) : "–", r7 ? t("trk.fc.exactDays", { n: r7.n }) : t("trk.fc.tooFew")],
          r30 ? [t("trk.fc.rate", { n: 30 }), net(Math.round(r30.v)), t("trk.fc.exactDays", { n: r30.n })] : null,
        ]),
        pace.v > 0 ? table([
          { label: t("trk.col.level"), num: true, get: function (x) { return num(x.level); } },
          { label: t("trk.fc.col.needed"), num: true, get: function (x) { return num(Math.round(x.need)); } },
          { label: t("trk.fc.col.days"), num: true, get: function (x) { return one(x.days); } },
          { label: t("trk.fc.col.date"), get: function (x) { return dateText(x.date.toISOString().slice(0, 10)); } },
        ], fcRows, t("trk.fc.title")) : empty(t("trk.fc.noGrowth")),
      ], t("trk.fc.note", { n: r30 ? 30 : 7 }), "derived", "forecast"));
    }

    // Rank history (start-of-day snapshot), separate from XP.
    var rankPts = days.map(function (x) { return { title: dayLong(x), label: day(x), day: x, value: rankBy[x] ? rankBy[x].rank : null }; });
    out.push(sec(t("trk.rankTitle"), chartBlock(t("trk.rankChart"), lineChart(rankPts, { invert: true, label: t("trk.rankChartAlt"), tick: function (v) { return "#" + num(Math.round(v)); } }),
      [legendItem("trk-sw-line", t("trk.legendRank")), legendItem("trk-sw-gap", t("trk.legendGapRank"))],
      table([{ label: t("trk.col.day"), get: function (x) { return day(x.day); } }, { label: t("trk.col.rank"), num: true, get: function (x) { return x.value == null ? t("trk.noData") : "#" + num(x.value); } },
             { label: t("trk.col.xp"), num: true, get: function (x) { return rankBy[x.day] ? num(rankBy[x.day].value) : "–"; } }], rankPts)), t("trk.rankNote"), "collected", "rank"));

    // Activity per day.
    out.push(sec(t("trk.activityTitle"), chartBlock(t("trk.activityChart"), barChart(actPts, { label: t("trk.activityChartAlt"), unit2: t("trk.col.upper"), tick: function (v) { return t("trk.hShort", { n: Math.round(v * 10) / 10 }); } }),
      [legendItem("trk-sw-bar", t("trk.legendObserved")), legendItem("trk-sw-max", t("trk.legendUpper")), legendItem("trk-sw-gap", t("trk.legendGapActivity"))],
      table([{ label: t("trk.col.day"), get: function (x) { return day(x.day); } }, { label: t("trk.col.observed"), num: true, get: function (x) { return x.gap ? t("trk.noData") : hours(x.a ? x.a.online_min_s : 0); } },
             { label: t("trk.col.upper"), num: true, get: function (x) { return x.a ? hours(x.a.online_max_s) : "–"; } }, { label: t("trk.col.sessions"), num: true, get: function (x) { return x.a ? num(x.a.sessions) : "–"; } },
             { label: t("trk.col.coverage"), num: true, get: function (x) { return x.cov != null ? pct.format(x.cov) : x.a ? pct.format(x.a.roster_coverage) : "–"; } }], actPts)), t("trk.activityNote"), "collected", "online"));

    // When the character plays: hour of day and weekday, from the recorded sessions, in the visitor's time zone.
    if (!ses.unavailable) {
      var pat = sessionPatterns(ses.sessions), wn = weekdayNames();
      var tz = (Intl.DateTimeFormat().resolvedOptions().timeZone) || "";
      var st = I.streaks(actPts.map(function (x) { return { known: !x.gap, online: !!(x.a && x.a.online_min_s > 0) }; })), lens = (ses.sessions || []).map(function (s2) { return s2.observed_s; }).filter(function (v) { return v > 0; });
      var g = sessionGrid(ses.sessions), level = function (m) { return m <= 0 || !g.max ? 0 : Math.min(4, 1 + Math.floor((m / g.max) * 3.999)); };
      out.push(sec(t("trk.patternsTitle"), [tiles([
        [t("trk.habits.days"), covered.length ? num(played.length) : "–", t("trk.habits.daysOf", { n: num(covered.length) })],
        [t("trk.habits.current"), covered.length ? t("trk.habits.daysN", { n: num(st.current) }) : "–"],
        [t("trk.habits.longest"), covered.length ? t("trk.habits.daysN", { n: num(st.longest) }) : "–"],
        [t("trk.habits.avgSession"), lens.length ? duration(Math.round(lens.reduce(function (a2, b2) { return a2 + b2; }, 0) / lens.length)) : "–", lens.length ? t("trk.habits.sessionsN", { n: num(lens.length) }) : null],
        [t("trk.habits.longestSession"), lens.length ? duration(Math.max.apply(null, lens)) : "–"],
      ]), pat.n >= 5 ? h("div", { class: "trk-grid2" },
        chartBlock(t("trk.byHourChart"), barChart(pat.byHour.map(function (m, hr) { return { label: String(hr), value: m / 60 }; }), { label: t("trk.byHourAlt", { n: pat.n }), tick: function (v) { return t("trk.hShort", { n: Math.round(v * 10) / 10 }); } }),
          [legendItem("trk-sw-bar", t("trk.legendObserved"))],
          table([{ label: t("trk.col.hour"), get: function (x) { return x.label + ":00"; } }, { label: t("trk.col.observed"), num: true, get: function (x) { return hours(x.m * 60); } }],
            pat.byHour.map(function (m, hr) { return { label: String(hr), m: m }; }))),
        chartBlock(t("trk.byWeekdayChart"), barChart(pat.byDay.map(function (m, i2) { return { label: wn[i2], value: m / 60 }; }), { label: t("trk.byWeekdayAlt", { n: pat.n }), tick: function (v) { return t("trk.hShort", { n: Math.round(v * 10) / 10 }); } }),
          [legendItem("trk-sw-bar", t("trk.legendObserved"))],
          table([{ label: t("trk.col.weekday"), get: function (x) { return x.label; } }, { label: t("trk.col.observed"), num: true, get: function (x) { return hours(x.m * 60); } }],
            pat.byDay.map(function (m, i2) { return { label: wn[i2], m: m }; })))) : empty(t("trk.patternsTooFew", { n: pat.n })),
        pat.n >= 5 ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.habits.heatTitle") }), h("div", { class: "trk-heat-wrap" }, h("table", { class: "trk-heat" },
          h("caption", { text: t("trk.habits.heat", { tz: tz }) }),
          h("thead", null, h("tr", null, [h("th", { scope: "col" }, h("span", { class: "sr-only", text: t("trk.col.weekday") }))].concat(g.grid[0].map(function (_, hr) { return h("th", { scope: "col", text: String(hr) }); })))),
          h("tbody", null, g.grid.map(function (row, i2) {
            return h("tr", null, [h("th", { scope: "row", text: wn[i2] })].concat(row.map(function (m, hr) {
              var txt = wn[i2] + " " + hr + ":00 – " + hours(m * 60);
              return h("td", { class: "trk-heat-" + level(m), title: txt }, h("span", { class: "sr-only", text: hours(m * 60) }));
            })));
          }))), h("p", { class: "trk-legend" }, h("span", { class: "trk-heat-key", "aria-hidden": "true" }, [0, 1, 2, 3, 4].map(function (n2) { return h("span", { class: "trk-heat-" + n2 }); })), " ", t("trk.habits.heatKey")))) : null,
        about(h("p", { text: t("trk.habits.note", { days: Math.min(d.n, 30) }) })),
      ], pat.n >= 5 ? t("trk.patternsNote", { n: pat.n, days: Math.min(d.n, 30), tz: tz }) : null, "derived", "when"));
    }

    // Highscores: current places in every list and the recorded value history.
    if (d.hs) {
      var cur = d.hs.current || [], hist = d.hs.history || [], byCat = {}, cats = [];
      hist.forEach(function (x) { if (!byCat[x.category]) { byCat[x.category] = []; cats.push(x.category); } byCat[x.category].push(x); });
      out.push(sec(t("trk.hsTitle"), [
        cur.length ? sortTable([
          { label: t("trk.col.category"), get: function (c) { return catName(c.category); } },
          { label: t("trk.col.rank"), num: true, get: function (c) { return "#" + num(c.rank); } },
          { label: t("trk.col.value"), num: true, get: function (c) { return num(c.value); } },
          { label: t("trk.col.world"), get: function (c) { return worldLink(c.world); } },
          { label: t("trk.col.since"), more: true, get: function (c) { return when(c.since); } },
          { label: t("trk.col.asOf"), more: true, get: function (c) { return when(c.as_of); } },
        ], cur, t("trk.hsCaption"), {}) : empty(t("trk.hsNone")),
        cats.length ? h("details", { class: "trk-data trk-hs-history" }, h("summary", { text: t("trk.hsHistory") + " (" + num(hist.length) + ")" }), cats.map(function (c) {
          return h("details", { class: "trk-data" }, h("summary", { text: catName(c) + " (" + num(byCat[c].length) + ")" }), table([
            { label: t("trk.col.time"), get: function (x) { return when(x.at); } },
            { label: t("trk.col.value"), num: true, get: function (x) { return x.left_list ? t("trk.leftList") : num(x.value); } },
            { label: t("trk.col.rank"), num: true, get: function (x) { return x.rank == null ? "–" : "#" + num(x.rank); } },
            { label: t("trk.col.world"), get: function (x) { return worldLink(x.world); } },
          ], byCat[c]));
        })) : null,
        d.hs.truncated && !isStatic() ? browseLink(d.id, "highscores", t("trk.browseHighscores", { n: num(d.hsMeta && d.hsMeta.total) })) : d.hs.truncated ? h("p", { class: "field-hint", text: t("trk.hsTruncated") }) : null,
      ], t("trk.hsNote"), "collected", "highscores"));
    }

    // Guild memberships (from complete guild rosters).
    var gs = guildHistorySection(d.guilds, sec);
    if (gs) out.push(gs);

    // Deaths and houses, as profile reads recorded them (kept from the first read on).
    var ds = d.deathSum && d.deathSum.total ? d.deathSum : null;
    if (ds || d.deaths && d.deaths.length) {
      var dTotal = d.deathsMeta && d.deathsMeta.all_total != null ? d.deathsMeta.all_total : (d.deaths || []).length;
      var bandPts = ds ? ds.levels.bands.map(function (b) { return { label: num(b.from) + "–" + num(b.to), value: b.deaths }; }) : [];
      out.push(sec(t("trk.deathsTitle") + " (" + num(dTotal) + ")", [
        ds ? tiles([
          [t("trk.dsum.total"), num(ds.total), ds.first ? t("trk.fromTo", { from: when(ds.first), to: when(ds.last) }) : null],
          [t("trk.dsum.pvp"), num(ds.pvp), pct.format(ds.pvp / ds.total)],
          [t("trk.dsum.pve"), num(ds.pve), pct.format(ds.pve / ds.total)],
          [t("trk.dsum.top"), ds.killers.length ? ds.killers[0].name : "–", ds.killers.length ? t("trk.dsum.deathsN", { n: num(ds.killers[0].deaths) }) : null],
        ]) : null,
        d.deaths && d.deaths.length ? sortTable(deathCols(false), d.deaths.slice(0, 10), t("trk.deathsTitle"), { first: 5 }) : null,
        isStatic() || !d.deaths || !d.deaths.length ? null : browseLink(d.id, "deaths", t("trk.browseDeaths", { n: num(dTotal) })),
        ds ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.dsum.title") }), table([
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
          { label: t("trk.col.month"), get: function (m) { return spanLabel("month", m.month); } },
          { label: t("trk.dsum.col.deaths"), num: true, get: function (m) { return num(m.deaths); } }], ds.months.slice().reverse())),
        h("p", { class: "field-hint", text: t("trk.dsum.note", { date: ds.first_profile_read ? when(ds.first_profile_read) : "–" }) })) : null,
      ], t("trk.deathsNote"), "collected", "deaths"));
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

    // Sessions, the newest five first.
    if (ses.unavailable) out.push(sec(t("trk.sessionsTitle"), h("p", { class: "notice notice-empty", text: t("trk.sessionsApiOnly") }), null, null, "sessions"));
    else out.push(sec(t("trk.sessionsTitle"), [sortTable([
      { label: t("trk.col.login"), get: function (s) { return windowText(s.login_after, s.login_before); } },
      { label: t("trk.col.logout"), get: function (s) { return windowText(s.logout_after, s.logout_before); } },
      { label: t("trk.col.observed"), num: true, get: function (s) { return duration(s.observed_s); } },
      { label: t("trk.col.unknown"), num: true, more: true, get: function (s) { return s.unknown_s ? duration(s.unknown_s) : "–"; } },
      { label: t("trk.col.end"), more: true, get: function (s) { return t("trk.end." + s.end); } },
      { label: t("trk.col.world"), more: true, get: function (s) { return worldLink(s.world); } },
    ], ses.sessions, t("trk.sessionsTitle"), { first: 5 }), isStatic() ? null : browseLink(d.id, "sessions", t("trk.browseSessions"))], t("trk.sessionsNote"), "collected", "sessions"));

    // The record itself: names and worlds, how the character was found, when its profile was read.
    var names = table([
      { label: t("trk.col.name"), get: function (a) { return a.name; } },
      { label: t("trk.col.world"), get: function (a) { return worldLink(a.world); } },
      { label: t("trk.col.period"), get: function (a) { return a.to ? t("trk.fromTo", { from: when(a.from), to: when(a.to) }) : t("trk.sinceCurrent", { from: when(a.from) }); } },
    ], p.names, t("trk.namesTitle")), sources = p.sources || [];
    if (p.names.length > 1) out.push(sec(t("trk.namesTitle"), names, t("trk.namesNote"), "collected", "names"));

    if (p.links.length) out.push(sec(t("trk.linksTitle"), table([
      { label: t("trk.col.kind"), get: function (l) { return t("trk.kind." + l.kind); } },
      { label: t("trk.col.state"), get: function (l) { return badge(l.state); } },
      { label: t("trk.col.from"), get: function (l) { return charLink(l.from); } },
      { label: t("trk.col.to"), get: function (l) { return charLink(l.to); } },
      { label: t("trk.col.evidence"), get: function (l) { return t("trk.rule." + (l.evidence && l.evidence.rule || "unknown")); } },
    ], p.links), t("trk.linksNote"), "derived", "links"));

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
    out.push(sec(t("trk.timelineTitle"), d.tl.events.length ? [list, more] : empty(t("js.empty")), null, "collected", "timeline"));
    out.push(about([
      h("p", { text: t("trk.summaryNote") }),
      h("dl", { class: "trk-dl" },
        h("dt", { text: t("trk.firstRecorded") }), h("dd", { text: when(p.first_seen) }),
        h("dt", { text: t("trk.lastSeen") }), h("dd", { text: p.last_seen ? when(p.last_seen) : t("trk.neverSeenOnline") }),
        h("dt", { text: t("trk.profileRead") }), h("dd", { text: p.profile_checked ? when(p.profile_checked) : t("trk.notReadYet") }),
        h("dt", { text: t("trk.recordedNames") }), h("dd", { text: num(p.names.length) })),
      p.names.length > 1 ? null : names,
      sources.length ? h("p", { class: "trk-sources" }, h("span", { class: "trk-sources-label", text: t("trk.discoveredBy") }), " ",
        sources.map(function (x) { return h("span", { class: "chip trk-source" }, sourceName(x.source), h("span", { class: "muted", text: " · " + when(x.first) })); })) : null,
    ], t("trk.aboutRecord")));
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
        root.appendChild(h("nav", { class: "trk-range", "aria-label": t("trk.range") }, rangesFor(d.p, n).map(function (x) {
          return h("a", { class: "chip", href: "?id=" + encodeURIComponent(id) + "&days=" + x + apiParam(), "aria-current": x === n ? "page" : null, text: t("trk.lastDays", { n: x }) });
        })));
        var parts = historySections(d, 2);
        parts.forEach(function (s) { root.appendChild(s); });
        root.insertBefore(h("nav", { class: "profile-nav", "aria-label": t("js.profileSections") }, parts.filter(function (s) { return s.id && s.id !== "record-summary"; }).map(function (s) {
          return h("a", { class: "chip", href: "#" + s.id, text: s.querySelector("h2").textContent });
        })), parts[1] || null);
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
            h("nav", { class: "trk-range", "aria-label": t("trk.range") }, rangesFor(d.p, n).map(function (x) {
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

  function worldSelect(selected, onChange) {
    var sel = h("select", { class: "input", id: "trk-world", onchange: function () { onChange(sel.value); } }, h("option", { value: "", text: t("trk.allWorlds") }));
    api("worlds").then(function (j) {
      (Array.isArray(j.data) ? j.data : []).forEach(function (w) { if (w && w.name) sel.appendChild(h("option", { value: w.name, selected: w.name === selected ? true : null, text: w.name })); });
    }).catch(function () { /* the list stays "all worlds" */ });
    return h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-world", text: t("trk.col.world") }), sel);
  }
  function go(next, hash) {
    var p = new URLSearchParams(location.search);
    Object.keys(next).forEach(function (k) { if (next[k] == null || next[k] === "") p.delete(k); else p.set(k, next[k]); });
    if (hash) location.href = "?" + p.toString() + "#" + hash; else location.search = p.toString();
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
        var max = d.entries.length ? d.entries[0].value : 0, has = function (k) { return d.entries.some(function (e) { return e.character[k] != null && e.character[k] !== ""; }); };
        root.appendChild(h("section", { class: "data-section" }, h("h2", { class: "trk-section-title", text: t(kind === "xp" ? "trk.rank.titleXp" : "trk.rank.titleActivity") }),
          h("p", { class: "trk-range-line" }, h("strong", { text: spanLabel(period, d.key, d.computed) }), d.computed ? h("span", { text: t("trk.generated", { time: when(d.computed) }) }) : null),
          h("p", { class: "field-hint", text: t(kind === "xp" ? "trk.rank.noteXp" : "trk.rank.noteActivity") }),
          d.entries.length ? sortTable([
            { label: t("trk.col.character"), get: function (e) { return [h("span", { class: "trk-place", text: num(e.position) }), charLink(e.character)]; } },
            has("level") ? { label: t("trk.col.level"), num: true, get: function (e) { return e.character.level == null ? "–" : num(e.character.level); } } : null,
            has("vocation") ? { label: t("trk.col.vocation"), get: function (e) { return e.character.vocation; } } : null,
            { label: t("trk.col.world"), get: function (e) { return worldLink(e.character.world); } },
            { label: kind === "xp" ? t("trk.col.netXp") : t("trk.col.observed"), num: true, get: function (e) { return valueBar(e.value, max, kind === "xp" ? net(e.value) : hours(e.value)); } },
            kind === "activity" ? { label: t("trk.col.upper"), num: true, more: true, get: function (e) { return hours(e.value_max); } } : null,
            { label: t("trk.col.coverage"), num: true, more: true, get: function (e) { return pct.format(e.coverage); } },
          ].filter(Boolean), d.entries, t("trk.rankingsCaption"), { first: 25 }) : empty(t("trk.noRanking"))));
        if (d.entries.length) root.appendChild(rpg.node);
        root.appendChild(h("p", { class: "trk-cross" }, h("a", { href: liveHref("highscores/" + (world || "all") + "/experience/all/1") }, t("trk.highscoresLink"))));
        root.appendChild(about([h("p", { text: t(kind === "xp" ? "trk.eligibleXp" : "trk.eligibleActivity") }), kind === "activity" ? h("p", { text: t("trk.activityNote") }) : null, h("p", { text: t("trk.rank.coverageNote") })]));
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
  /** Time range links; ranges the recorded history cannot fill are left out until it can (insights.js). */
  function periodNav(period, href, since) { return rangeNav(I.usefulPeriods(POP_PERIODS, since, Date.now(), period), period, { href: href }); }

  /** All monitored worlds together over the period: one line with gaps, the peak and the low, and how many worlds each point covers. */
  function populationTotal(T, period, now) {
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
      now ? [t("trk.popNowTotal"), num(now.sum), t("trk.popNowWorlds", { n: now.worlds, total: now.total })] : null,
      [t("trk.popTotalAvg"), num(Math.round(T.average)), periodLabel(period)],
      [t("trk.popTotalPeak"), T.highest ? num(Math.round(T.highest.total)) : "–", T.highest ? when(T.highest.hour) : null],
      [t("trk.popTotalLow"), T.lowest ? num(Math.round(T.lowest.total)) : "–", T.lowest ? when(T.lowest.hour) : null],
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
    return h("section", { class: "data-section" }, h("h2", { class: "trk-section-title", text: t("trk.popTotalTitle") }),
      rangeLine(T.from < T.recorded_since ? T.recorded_since : T.from, T.to, null, { hour: "hourly", day: "daily", week: "weekly" }[unit]), out,
      about([h("p", { text: t("trk.popTotalNote") }), T.hours_in_period ? h("p", { text: t("trk.popCoverage") + ": " + t("trk.popCoverageNote", { n: num(T.hours_covered), all: num(T.hours_all_worlds) }) }) : null,
        partial ? h("p", { text: t("trk.popPartialNote", { n: num(partial), max: num(T.worlds_max) }) }) : null, T.recorded_since ? h("p", { text: t("trk.popRecordedSince", { date: whenDay(T.recorded_since) }) }) : null]));
  }
  function serverHour(hr) { return hr == null ? "–" : t("trk.serverHour", { h: (hr < 10 ? "0" : "") + hr }); }
  function reliabilityNote(rel, days) {
    if (rel === "good") return null;
    return h("p", { class: (rel === "limited" ? "field-hint" : "notice") + " trk-reliability", role: "note", text: t("trk.reliability." + (rel || "none"), { days: num(days || 0) }) });
  }
  function worldHref(name, extra) { return (paths().worlds || "worlds/") + "?name=" + encodeURIComponent(name) + (extra || "") + apiParam(); }

  /** Every world over the period, most useful first: which ones grew or shrank, the averages, then all figures as a table. */
  function populationOverview(pop, period) {
    var ws = pop.worlds.slice(), href = function (w) { return worldHref(w.name, "&period=" + period); };
    var withAvg = ws.filter(function (w) { return w.average != null && w.reliability !== "none"; }).sort(function (a, b) { return b.average - a.average; });
    var maxDays = ws.reduce(function (m, w) { return Math.max(m, w.days_with_data || 0); }, 0);
    var notGood = withAvg.filter(function (w) { return w.reliability !== "good"; });
    var typ = I.typicalChange(ws), mv = I.worldMovers(ws, 5);
    // The same bar length means the same change on both sides.
    var most = mv.up.concat(mv.down, mv.least).reduce(function (m, w) { return Math.max(m, Math.abs(w.change)); }, 0);
    function movers(list, title, none) {
      return h("div", null, h("h3", { text: title }), list.length ? barList(list.map(function (w) {
        return { label: h("a", { href: href(w), text: w.name }), note: t("trk.movers.from", { avg: num(Math.round(w.average)), old: num(Math.round(w.previous_average)) }), value: Math.abs(w.change), text: S.change(w.change) };
      }), { max: most, ordered: true }) : empty(none));
    }
    var out = [h("section", { class: "data-section" }, h("h2", { class: "trk-section-title", text: t("trk.movers.title") }), typ ? [
      h("p", { class: "field-hint", text: t("trk.movers.lead", { period: periodLabel(period), pct: pctText(typ.median) }) }),
      h("div", { class: "trk-grid2" }, mv.up.length || !mv.least.length ? movers(mv.up, t("trk.movers.up"), t("trk.movers.noUp")) : movers(mv.least, t("trk.movers.leastDown")),
        mv.down.length || !mv.least.length ? movers(mv.down, t("trk.movers.down"), t("trk.movers.noDown")) : movers(mv.least, t("trk.movers.leastUp")))]
      : [h("p", { class: "field-hint", text: t("trk.movers.tooShort", { period: periodLabel(period) }) }), period !== "7d" ? h("p", null, h("a", { href: "?period=7d" + apiParam(), text: t("trk.movers.try") })) : null])];
    // Average players by world, largest first; every world is in the list below the first fifteen and in the table.
    var max = withAvg.length ? withAvg[0].average : 1;
    var bars = function (list) { return barList(list.map(function (w) { return { label: h("a", { href: href(w), text: w.name }), value: w.average, text: num(Math.round(w.average)), thin: w.reliability === "insufficient" }; }), { max: max }); };
    out.push(h("section", { class: "data-section" }, h("h2", { class: "trk-section-title", text: t("trk.popTitle") }), notGood.length || !withAvg.length ? reliabilityNote(withAvg.length ? "limited" : "none", maxDays) : null,
      withAvg.length ? h("figure", { class: "trk-figure" }, h("figcaption", { class: "trk-figcap", text: t("trk.popBarsTitle", { period: periodLabel(period) }) }),
        bars(withAvg.slice(0, 15)),
        withAvg.some(function (w) { return w.reliability === "insufficient"; }) ? h("p", { class: "trk-legend" }, legendItem("trk-sw-bar", t("trk.legendAvg")), legendItem("trk-sw-thin", t("trk.legendFirstObs"))) : null,
        withAvg.length > 15 ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.popBarsAll", { n: withAvg.length }) }), bars(withAvg.slice(15))) : null) : null));
    var rel = { good: 3, limited: 2, insufficient: 1, none: 0 };
    var popSort = (function () { try { return JSON.parse(sessionStorage.getItem("trk-pop-sort") || "null"); } catch (e) { return null; } })() || { key: "average", dir: "desc" };
    var whole = function (v) { return v == null ? "–" : num(Math.round(v)); };
    out.push(h("section", { class: "data-section" }, h("h2", { class: "trk-section-title", text: t("trk.popTableTitle") }), sortTable([
      { key: "world", label: t("trk.col.world"), value: function (w) { return w.name; }, get: function (w) { return h("a", { href: href(w) }, w.name); } },
      { key: "current", label: t("trk.col.current"), num: true, firstDir: "desc", value: function (w) { return w.latest ? w.latest.online : null; }, get: function (w) { return w.latest ? num(w.latest.online) : "–"; } },
      { key: "average", label: t("trk.col.average"), num: true, firstDir: "desc", value: function (w) { return w.average; }, get: function (w) { return whole(w.average); } },
      pop.previous ? { key: "change", label: t("trk.col.changePrev"), num: true, firstDir: "desc", value: function (w) { return w.change; }, get: function (w) { return S.change(w.change); } } : null,
      { key: "highest", label: t("trk.col.highest"), num: true, firstDir: "desc", value: function (w) { return w.highest; }, get: function (w) { return num(w.highest); } },
      { key: "lowest", label: t("trk.col.lowest"), num: true, firstDir: "desc", value: function (w) { return w.lowest; }, get: function (w) { return num(w.lowest); } },
      pop.resolution === "day" ? null : { key: "peak", label: t("trk.col.peakHour"), value: function (w) { return w.peak_hour; }, get: function (w) { return serverHour(w.peak_hour); } },
      pop.resolution === "day" ? null : { key: "quiet", label: t("trk.col.quietHour"), more: true, value: function (w) { return w.quiet_hour; }, get: function (w) { return serverHour(w.quiet_hour); } },
      { key: "weekday", label: t("trk.col.weekdayAvg"), num: true, more: true, firstDir: "desc", value: function (w) { return w.weekday_average; }, get: function (w) { return whole(w.weekday_average); } },
      { key: "weekend", label: t("trk.col.weekendAvg"), num: true, more: true, firstDir: "desc", value: function (w) { return w.weekend_average; }, get: function (w) { return whole(w.weekend_average); } },
      { key: "checked", label: t("trk.col.checked"), more: true, firstDir: "desc", value: function (w) { return w.latest ? Date.parse(w.latest.at) : null; }, get: function (w) { return w.latest ? whenShort(w.latest.at) : "–"; } },
      { key: "snapshots", label: t("trk.col.snapshots"), num: true, more: true, firstDir: "desc", value: function (w) { return w.snapshots; }, get: function (w) { return num(w.snapshots); } },
      { key: "data", label: t("trk.col.data"), more: true, firstDir: "desc", value: function (w) { return rel[w.reliability]; }, get: function (w) { return badge("pop_" + w.reliability); } },
    ].filter(Boolean), ws, t("trk.popTableCaption"), { key: popSort.key, dir: popSort.dir, find: t("trk.popFind"), first: 20,
      onChange: function (k, d) { try { sessionStorage.setItem("trk-pop-sort", JSON.stringify({ key: k, dir: d })); } catch (e) { /* not kept */ } } }),
      pop.resolution === "day" ? h("p", { class: "field-hint", text: t("trk.popNoHourProfile") }) : null));
    return out;
  }

  function populationDetail(pd, period, name) {
    var s = pd.summary, out = [], prev = pd.previous, whole = function (v) { return v == null ? "–" : num(Math.round(v)); };
    out.push(periodNav(period, function (p) { return "?name=" + encodeURIComponent(name) + "&period=" + p + apiParam(); }, pd.recorded_since));
    var rn = reliabilityNote(s.reliability, s.days_with_data);
    if (rn) out.push(rn);
    var change = prev && prev.average && s.average != null && prev.reliability !== "insufficient" && s.reliability !== "insufficient" ? (s.average - prev.average) / prev.average * 100 : null;
    out.push(tiles([
      [t("trk.popLatest"), pd.latest ? num(pd.latest.online) : "–", pd.latest ? t("trk.checkedAt", { time: when(pd.latest.at) }) : null],
      [t("trk.popAverage"), whole(s.average), periodLabel(period)],
      change != null ? [t("trk.popChange"), S.change(change), t("trk.popChangeNote", { avg: whole(prev.average) })] : null,
      [t("trk.popHighest"), num(s.highest), s.highest_at ? when(s.highest_at) : null],
      [t("trk.popLowest"), num(s.lowest), s.lowest_at ? when(s.lowest_at) : null],
      [t("trk.popPeak"), serverHour(s.peak_hour), s.quiet_hour != null ? t("trk.popQuiet", { hour: serverHour(s.quiet_hour) }) : null],
      [t("trk.popWeekdayWeekend"), s.weekday_average != null || s.weekend_average != null ? whole(s.weekday_average) + " / " + whole(s.weekend_average) : "–"],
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
    out.push(chartBlock(t("trk.popHistoryChart", { period: periodLabel(period) }), lineChart(pts, { label: t("trk.popHistoryAlt", { n: num(s.snapshots) }), tick: function (v) { return num(Math.round(v)); }, fmt: whole,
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
    return h("section", { class: "data-section" }, h("h2", { class: "trk-section-title", text: t("trk.popWorldTitle") }), out,
      about([h("p", { text: t("trk.popWorldNote") }), h("p", { text: t("trk.popNote") }), pd.from ? rangeLine(pd.from, pd.to, pd.recorded_since, { snapshot: "snapshot", hour: "hourly", day: "daily", month: "monthly" }[pd.series.unit]) : null,
        h("p", { text: pd.recorded_since ? t("trk.popWorldSince", { date: when(pd.recorded_since), n: num(pd.snapshots_total) }) : t("trk.popNone") })]));
  }

  function worlds() {
    var name = params.get("name");
    if (name) return worldDetail(name);
    var period = POP_OVERVIEW.indexOf(params.get("period")) >= 0 ? params.get("period") : "7d";
    run(function () {
      var soft = function (e) { if (e.kind === "notfound") return null; throw e; };
      return Promise.all([api("worlds"), api("population?period=" + period).catch(soft), api("population/total?period=" + period).catch(soft),
        isStatic() ? null : api("world-changes?limit=50").catch(function () { return null; })]).then(function (all) {
        var j = all[0];
        clear(root);
        root.appendChild(viewSwitch("history", liveHref("worlds"), null));
        var pop = all[1] && all[1].data, T = all[2] && all[2].data;
        // The latest check of every world, summed: only checks of the last half hour count as "now".
        var fresh = pop ? pop.worlds.filter(function (w) { return w.latest && Date.now() - Date.parse(w.latest.at) < 30 * 60000; }) : [];
        var now = fresh.length ? { sum: fresh.reduce(function (s, w) { return s + w.latest.online; }, 0), worlds: num(fresh.length), total: num(pop.worlds.length) } : null;
        root.appendChild(periodNav(period, function (p) { return "?period=" + p + apiParam(); }, (T && T.recorded_since) || (pop && pop.recorded_since)));
        if (T) root.appendChild(populationTotal(T, period, now));
        if (pop) add(root, populationOverview(pop, period));
        var wc = all[3];
        if (wc && wc.meta) root.appendChild(section(t("trk.wc.title"), wc.data.length ? sortTable([
          { label: t("trk.col.world"), get: function (c) { return worldLink(c.world); } },
          { label: t("trk.col.kind"), get: function (c) { return t("trk.world.field." + c.field); } },
          { label: t("trk.col.from"), get: function (c) { return worldValue(c.field, c.old_value); } },
          { label: t("trk.col.to"), get: function (c) { return worldValue(c.field, c.new_value); } },
          { label: t("trk.col.time"), get: function (c) { return when(c.at); } }], wc.data, t("trk.wc.title"), { first: 10 })
          : empty(t("trk.wc.none", { date: wc.meta.recorded_since ? when(wc.meta.recorded_since) : "–", n: num(wc.meta.worlds) })), t("trk.wc.note")));
        root.appendChild(about([h("p", { text: t("trk.popNote") }), h("h3", { text: t("trk.monitoringTitle") }), sortTable([
          { key: "world", label: t("trk.col.world"), value: function (w) { return w.name; }, get: function (w) { return worldLink(w.name); } },
          { key: "status", label: t("trk.col.status"), value: function (w) { return w.status; }, get: function (w) { return badge(w.status === "online" ? "online" : "offline"); } },
          { key: "online", label: t("trk.col.online"), num: true, firstDir: "desc", value: function (w) { return w.online; }, get: function (w) { return num(w.online); } },
          { key: "poll", label: t("trk.col.lastPoll"), firstDir: "desc", value: function (w) { return w.last_usable_poll ? Date.parse(w.last_usable_poll) : null; }, get: function (w) { return freshText(w.last_usable_poll); } },
          { key: "polls", label: t("trk.col.pollsToday"), num: true, firstDir: "desc", value: function (w) { return w.polls_today ? w.usable_polls_today / w.polls_today : null; }, get: function (w) { return w.polls_today ? num(w.usable_polls_today) + " / " + num(w.polls_today) : "–"; } },
          { key: "coverage", label: t("trk.col.coverageYesterday"), num: true, firstDir: "desc", value: function (w) { return w.roster_coverage_yesterday; }, get: function (w) { return w.roster_coverage_yesterday == null ? "–" : pct.format(w.roster_coverage_yesterday); } },
          { key: "generation", label: t("trk.col.lastGeneration"), firstDir: "desc", value: function (w) { return w.last_highscore_generation ? Date.parse(w.last_highscore_generation) : null; }, get: function (w) { return when(w.last_highscore_generation); } },
        ], j.data, t("trk.worldsCaption"), { key: "world", dir: "asc", find: t("trk.popFind"), first: 20 })], t("trk.collectedHow")));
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
        if (all[1]) root.appendChild(populationDetail(all[1].data, period, w.name));
        // The world page's details (record, creation, BattlEye, quest titles) and every recorded change (2026-12-01).
        var dt = w.details;
        if (dt) root.appendChild(section(t("trk.world.factsTitle"), [tiles([
          [t("trk.world.record"), dt.record ? num(dt.record.players) : "–", dt.record && dt.record.at ? when(dt.record.at) : null],
          [t("trk.world.created"), calDate(dt.creation_date)],
          [t("trk.world.transfer"), dt.transfer_type || "–"],
          [t("trk.world.battleye"), dt.battleye ? (dt.battleye_date ? calDate(dt.battleye_date) : t("trk.world.yes")) : t("trk.world.no")]]),
          dt.quest_titles && dt.quest_titles.length ? h("details", { class: "trk-data" }, h("summary", { text: t("trk.world.questTitles") + " (" + num(dt.quest_titles.length) + ")" }),
            h("ul", { class: "trk-plain-list" }, dt.quest_titles.map(function (q) { return h("li", { text: q }); }))) : null]));
        if (w.history && w.history.length) root.appendChild(section(t("trk.world.changes"), sortTable([
          { label: t("trk.col.kind"), get: function (c) { return t("trk.world.field." + c.field); } },
          { label: t("trk.col.from"), get: function (c) { return worldValue(c.field, c.old_value); } },
          { label: t("trk.col.to"), get: function (c) { return worldValue(c.field, c.new_value); } },
          { label: t("trk.col.time"), get: function (c) { return when(c.at); } }], w.history, t("trk.world.changes"), { first: 5 }), t("trk.world.changesNote")));
        // How this world is read: the checks of the last 24 h (unusable ones are gaps: unknown, not zero), coverage, highscore lists.
        var pts = w.polls_24h.map(function (p) { return { label: new Intl.DateTimeFormat(LOCALE, { timeStyle: "short" }).format(new Date(p.at)), title: when(p.at), ms: Date.parse(p.at), value: p.outcome === "ok" || p.outcome === "world_offline" ? p.online : null, p: p }; });
        root.appendChild(about([
          h("h3", { text: t("trk.onlineTitle") }), chartBlock(t("trk.onlineChart"), lineChart(pts, { label: t("trk.onlineChartAlt"), tick: function (v) { return num(Math.round(v)); }, time: {} }),
          [legendItem("trk-sw-line", t("trk.legendOnline")), legendItem("trk-sw-gap", t("trk.legendGapPoll"))],
          table([{ label: t("trk.col.time"), get: function (x) { return when(x.p.at); } }, { label: t("trk.col.outcome"), get: function (x) { return t("trk.outcome." + x.p.outcome); } },
                 { label: t("trk.col.online"), num: true, get: function (x) { return x.value == null ? t("trk.noData") : num(x.value); } },
                 { label: t("trk.col.logins"), num: true, get: function (x) { return num(x.p.logins); } }, { label: t("trk.col.logouts"), num: true, get: function (x) { return num(x.p.logouts); } }], pts.slice().reverse())),
          h("h3", { text: t("trk.coverageTitle") }), h("p", { text: t("trk.coverageNote") }), table([
          { label: t("trk.col.day"), get: function (d) { return day(d.day); } },
          { label: t("trk.col.coverage"), num: true, get: function (d) { return pct.format(d.roster_coverage); } },
          { label: t("trk.col.gaps"), get: function (d) { return d.gaps.length ? d.gaps.map(function (g) { return t("trk.between", { from: when(g[0]), to: when(g[1]) }); }).join("; ") : t("trk.noGaps"); } },
          { label: t("trk.col.peak"), num: true, get: function (d) { return num(d.peak_online); } },
          { label: t("trk.col.sweeps"), num: true, get: function (d) { return num(d.complete_sweeps) + " / " + num(d.sweeps); } },
          { label: t("trk.col.boundary"), get: function (d) { return d.xp_boundary_start ? when(d.xp_boundary_start) : t("trk.noData"); } },
        ], w.daily, t("trk.coverageTitle")),
          h("h3", { text: t("trk.sweepsTitle") }), table([
          { label: t("trk.col.started"), get: function (s) { return when(s.started_at); } },
          { label: t("trk.col.list"), get: function (s) { return s.category && s.category !== "experience" ? catName(s.category) : t("trk.list." + s.vocation); } },
          { label: t("trk.col.state"), get: function (s) { return badge(s.state); } },
          { label: t("trk.col.generation"), get: function (s) { return when(s.generation_at); } },
          { label: t("trk.col.pages"), num: true, get: function (s) { return num(s.pages_ok) + " / " + num(s.total_pages); } },
          { label: t("trk.col.changes"), num: true, get: function (s) { return num(s.changes); } },
        ], w.sweeps, t("trk.sweepsTitle")),
          w.vocation_filter_coverage.length ? [h("h3", { text: t("trk.filtersTitle") }), table([
          { label: t("trk.col.time"), get: function (c) { return when(c.measured_at); } },
          { label: t("trk.col.list"), get: function (c) { return t("trk.list." + c.vocation); } },
          { label: t("trk.col.available"), get: function (c) { return c.available ? t("js.yes") : t("js.no"); } },
          { label: t("trk.col.added"), num: true, get: function (c) { return num(c.unique_added); } },
          { label: t("trk.col.note"), get: function (c) { return c.available ? "–" : t("trk.filters.restricted"); } },
        ], w.vocation_filter_coverage, t("trk.filtersTitle"))] : null], t("trk.collectedHow")));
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
    var q = params.get("q") || "", world = params.get("world") || "", state = params.get("state") || "", sort = GUILD_SORTS.indexOf(params.get("sort")) >= 0 ? params.get("sort") : "members";
    var order = params.get("order") === "asc" || params.get("order") === "desc" ? params.get("order") : ["members", "discovered", "updated"].indexOf(sort) >= 0 ? "desc" : "asc";
    var cursor = params.get("cursor");
    rememberWorld(world);
    var qp = "limit=50&sort=" + sort + "&order=" + order + (q ? "&q=" + encodeURIComponent(q) : "") + (world ? "&world=" + encodeURIComponent(world) : "") + (state ? "&state=" + state : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    run(function () {
      return Promise.all([api("guilds?" + qp), api("guild-discovery").catch(function () { return null; })]).then(function (a) {
        var j = a[0], prog = a[1] && a[1].data;
        clear(root);
        root.appendChild(viewSwitch("history", liveHref("guilds/" + liveWorld(world)), null));
        if (world) root.appendChild(worldBar(world, "guilds", false));
        root.appendChild(tabs);
        if (prog && !prog.initial.complete) root.appendChild(h("p", { class: "notice", text: t("trk.guild.progress", { p: prog.initial.percent, g: num(prog.guilds.profiled), n: num(prog.guilds.total) }) }));
        var input = h("input", { class: "input", id: "trk-guild-q", type: "search", value: q, minlength: "2", maxlength: "40", autocomplete: "off" });
        var form = h("form", { class: "trk-filters", role: "search", onsubmit: function (e) { e.preventDefault(); go({ q: input.value.trim(), cursor: null }); } },
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-guild-q", text: t("trk.guild.search") }), input),
          worldSelect(world, function (w) { go({ world: w, cursor: null }); }),
          h("button", { class: "btn btn-small", type: "submit", text: t("trk.guild.apply") }));
        root.appendChild(form);
        root.appendChild(h("div", { class: "chips", role: "group", "aria-label": t("trk.guild.stateFilter") }, ["", "active", "formation", "unavailable"].map(function (s) {
          var p2 = new URLSearchParams(location.search); if (s) p2.set("state", s); else p2.delete("state"); p2.delete("cursor");
          return h("a", { class: "chip", href: "?" + p2.toString(), "aria-current": s === state ? "page" : null, text: s ? t("trk.state." + ("guild_" + s)) : t("trk.guild.allStates") });
        })));
        root.appendChild(h("p", { class: "field-hint", text: t("trk.guild.total", { n: num(j.meta.total) }) }));
        root.appendChild(sortTable([
          { key: "name", label: t("trk.guild.col.guild"), get: function (g) { return guildLink(g); } },
          { label: t("trk.col.world"), get: function (g) { return worldLink(g.world); } },
          { label: t("trk.col.state"), get: function (g) { return guildState(g.state); } },
          { key: "founded", label: t("trk.guild.col.founded"), get: function (g) { return dateText(g.founded); } },
          { label: t("trk.guild.col.age"), get: function (g) { return ageText(g.age); } },
          { key: "members", label: t("trk.guild.col.members"), num: true, firstDir: "desc", get: function (g) { return num(g.members); } },
          { key: "discovered", more: true, label: t("trk.guild.col.discovered"), firstDir: "desc", get: function (g) { return when(g.first_discovered); } },
          { key: "updated", more: true, label: t("trk.guild.col.updated"), firstDir: "desc", get: function (g) { return when(g.profile_updated); } },
        ], j.data, t("trk.guild.caption"), { server: true, key: sort, dir: order, go: function (k, d) { go({ sort: k, order: d, cursor: null }); } }));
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
    return sec(t("trk.guild.charTitle"), body, t("trk.guild.charNote"), "collected", "guilds");
  }

  // ---------------------------------------------------------------- kill statistics history and boosted history
  var KILL_SORTS = ["killed", "players_killed", "week_killed", "week_players_killed"];
  function killsHref(extra) { return (paths().kills || "kills/") + "?" + extra + apiParam(); }
  function raceLink(race, world) { return h("a", { href: killsHref("race=" + encodeURIComponent(race) + (world ? "&world=" + encodeURIComponent(world) : "")) }, raceTitle(race)); }
  function boostedHref(kind, name) { return (paths().boosted || "boosted/") + "?kind=" + kind + (name ? "&name=" + encodeURIComponent(name) : "") + apiParam(); }
  function changeText(n) { return n == null ? "–" : net(n); }
  function killCoverage(s) {
    if (!s || !s.periods) return h("p", { text: t("trk.kill.noData") });
    return h("p", { class: "trk-coverage", text: t("trk.kill.coverage", { periods: num(s.periods), worlds: num(s.worlds_covered), from: dateText(s.earliest), to: dateText(s.latest), last: when(s.last_collection) }) });
  }
  /** "frost giants" -> "Frost giants" at the start of a line; the source writes creature names in lower case. */
  function raceTitle(race) { return race ? race.charAt(0).toLocaleUpperCase(LOCALE) + race.slice(1) : race; }

  function kills() {
    var race = params.get("race");
    if (race) { if (race.length > 60) { clear(root).appendChild(errorBox({ kind: "invalid" })); return; } killCreature(race); return; }
    var world = params.get("world") || "", date = /^\d{4}-\d{2}-\d{2}$/.test(params.get("date") || "") ? params.get("date") : "", q = params.get("q") || "";
    var sort = KILL_SORTS.indexOf(params.get("sort")) >= 0 ? params.get("sort") : "killed", order = params.get("order") === "asc" ? "asc" : "desc", cursor = params.get("cursor");
    var qp = "limit=50&sort=" + sort + "&order=" + order + (world ? "&world=" + encodeURIComponent(world) : "") + (date ? "&date=" + date : "") + (q ? "&q=" + encodeURIComponent(q) : "") + (cursor ? "&cursor=" + encodeURIComponent(cursor) : "");
    // The overview (what is hunted most, what changed) is left out while someone searches or pages through the list.
    var browsing = !!(q || cursor), scope = (world ? "&world=" + encodeURIComponent(world) : "") + (date ? "&date=" + date : ""), quiet = function () { return null; };
    run(function () {
      return Promise.all([api("killstats?" + qp), api("killstats/summary").catch(quiet),
        browsing || date ? null : api("killstats/trends?days=7" + (world ? "&world=" + encodeURIComponent(world) : "")).catch(quiet),
        browsing ? null : api("killstats?limit=10&sort=players_killed" + scope).catch(quiet),
        browsing || (sort === "killed" && order === "desc") ? null : api("killstats?limit=10&sort=killed" + scope).catch(quiet)]).then(function (a) {
        var j = a[0], s = a[1] && a[1].data, tr = a[2], danger = a[3], top = a[4] || j, per = j.meta.period;
        clear(root);
        rememberWorld(world);
        root.appendChild(viewSwitch("history", liveHref("killstatistics/" + liveWorld(world)), null));
        if (world) root.appendChild(worldBar(world, "kills", false));
        root.appendChild(h("div", { class: "trk-filters" }, worldSelect(world, function (w) { go({ world: w, cursor: null }); })));
        if (!browsing && per) {
          // All creatures together (the summary covers every world, so only without a world): the day, and the week against the week before.
          var days = s && s.days ? s.days : [], today = days.filter(function (d) { return d.day === per.day; })[0], upTo = days.filter(function (d) { return d.day <= per.day; });
          var week = I.recentChange(upTo.map(function (d) { return d.killed; }), 7), dead = I.recentChange(upTo.map(function (d) { return d.players_killed; }), 7);
          root.appendChild(h("section", { class: "data-section" }, h("h2", { class: "trk-section-title", text: t("trk.kill.dayTitle", { day: dayLong(per.day) }) }),
            !world && today ? tiles([
              [t("trk.kill.tile.all"), compact(today.killed), num(today.killed)],
              week && week.pct != null ? [t("trk.kill.tile.week"), change(week.pct), t("trk.kill.tile.weekNote")] : null,
              [t("trk.kill.tile.players"), num(today.players_killed), dead && dead.pct != null ? [change(dead.pct), " ", t("trk.kill.tile.weekNote")] : null]]) : null,
            h("div", { class: "trk-grid2" },
              h("div", null, h("h3", { text: t("trk.kill.topTitle") }), top.data.length ? barList(top.data.slice(0, 10).map(function (r) { return { label: raceLink(r.race, world), value: r.day_killed, text: num(r.day_killed) }; }), { ordered: true }) : empty(t("trk.kill.noData"))),
              danger && danger.data && danger.data.length && danger.data[0].day_players_killed > 0 ? h("div", null, h("h3", { text: t("trk.kill.dangerTitle") }),
                barList(danger.data.filter(function (r) { return r.day_players_killed > 0; }).map(function (r) { return { label: raceLink(r.race, world), value: r.day_players_killed, text: num(r.day_players_killed) }; }), { ordered: true })) : null)));
        }
        if (tr && tr.data) {
          var trCols = [{ label: t("trk.kill.col.creature"), get: function (r) { return raceLink(r.race, world); } },
            { label: t("trk.kill.col.recentAvg"), num: true, get: function (r) { return num(Math.round(r.recent_avg)); } },
            { label: t("trk.kill.col.baseAvg"), num: true, get: function (r) { return num(Math.round(r.base_avg)); } },
            { label: t("trk.kill.col.change"), num: true, get: function (r) { return net(Math.round(r.change)) + (r.change_pct != null ? " (" + pctText(r.change_pct) + ")" : ""); } }];
          var trMax = tr.data.rising.concat(tr.data.falling).reduce(function (m, r) { return Math.max(m, Math.abs(r.change)); }, 0);
          var moved = function (list, title) {
            return h("div", null, h("h3", { text: title }), list.length ? [barList(list.slice(0, 8).map(function (r) {
              return { label: raceLink(r.race, world), note: t("trk.kill.perDay", { n: num(Math.round(r.recent_avg)), old: num(Math.round(r.base_avg)) }), value: Math.abs(r.change),
                text: r.change_pct != null ? change(r.change_pct) : change(r.change, t(r.base_avg > 0 ? "trk.kill.gone" : "trk.kill.new")) };
            }), { max: trMax, ordered: true }), h("details", { class: "trk-data" }, h("summary", { text: t("trk.showData") }), table(trCols, list, title))] : empty(t("js.empty")));
          };
          root.appendChild(section(t("trk.kill.trendsTitle"), tr.meta.enough_data ? h("div", { class: "trk-grid2" }, moved(tr.data.rising, t("trk.kill.rising")), moved(tr.data.falling, t("trk.kill.falling")))
            : empty(t("trk.kill.trendsNotYet")), tr.meta.enough_data ? t("trk.kill.trendsNote", { n: 7 }) : null));
        }
        // Every creature: search, reporting day, and sorting in the column headers (the whole list, by the API).
        var input = h("input", { class: "input", id: "trk-kill-q", type: "search", value: q, maxlength: "40", autocomplete: "off" });
        var all = s && s.days ? s.days.slice().reverse().slice(0, 90) : [];
        var dateSel = isStatic() || !all.length ? null : h("select", { class: "input", id: "trk-kill-date" }, [h("option", { value: "", text: t("trk.kill.latestPeriod") })].concat(all.map(function (d) {
          return h("option", { value: d.day, selected: d.day === date ? true : null, text: dateText(d.day) + " (" + t("trk.kill.worldsN", { n: d.worlds }) + ")" }); })));
        var base = new URLSearchParams(location.search); base.delete("cursor");
        var at = "#all-creatures", page1 = "?" + base.toString() + at;
        var list = [h("form", { class: "trk-filters", role: "search", onsubmit: function (e) { e.preventDefault(); go({ q: input.value.trim(), date: dateSel ? dateSel.value : null, cursor: null }, "all-creatures"); } },
          h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-kill-q", text: t("trk.kill.search") }), input),
          dateSel ? h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "trk-kill-date", text: t("trk.kill.period") }), dateSel) : null,
          h("button", { class: "btn btn-small", type: "submit", text: t("trk.applyFilters") }),
          q || date ? h("a", { class: "btn btn-small", href: "?" + (world ? "world=" + encodeURIComponent(world) : "") + apiParam() + at, text: t("trk.clearFilters") }) : null)];
        list.push(j.data.length ? sortTable([
          { label: t("trk.kill.col.creature"), get: function (r) { return [h("span", { class: "trk-place", text: num(r.rank) }), raceLink(r.race, world)]; } },
          { key: "killed", label: t("trk.kill.col.killed"), num: true, firstDir: "desc", get: function (r) { return num(r.day_killed); } },
          { label: t("trk.kill.col.changeDay"), num: true, get: function (r) { return r.change == null ? "–" : change(r.change, net(r.change)); } },
          { key: "week_killed", label: t("trk.kill.col.weekKilled"), num: true, firstDir: "desc", get: function (r) { return num(r.week_killed); } },
          { key: "players_killed", label: t("trk.kill.col.playersKilled"), num: true, firstDir: "desc", get: function (r) { return num(r.day_players_killed); } },
          { key: "week_players_killed", label: t("trk.kill.col.weekPlayersKilled"), num: true, firstDir: "desc", get: function (r) { return num(r.week_players_killed); } },
        ], j.data, t("trk.kill.caption"), { key: sort, dir: order, server: true, go: function (k, d) { go({ sort: k, order: d, cursor: null }, "all-creatures"); } }) : empty(t(per ? "js.empty" : "trk.kill.noData")));
        list.push(h("p", { class: "trk-pager" },
          cursor ? h("a", { class: "btn btn-small", href: page1, text: t("trk.firstPage") }) : null,
          j.meta.next_cursor ? h("a", { class: "btn btn-small", href: "?" + base.toString() + (base.toString() ? "&" : "") + "cursor=" + encodeURIComponent(j.meta.next_cursor) + at, text: t("trk.nextPage") }) : null));
        var allSec = section(t("trk.kill.allTitle"), list, per ? t("trk.kill.dayLine", { day: dateText(per.day), n: num(j.meta.creatures), worlds: num(per.worlds) }) : null);
        allSec.id = "all-creatures";
        root.appendChild(allSec);
        root.appendChild(about([killCoverage(s), per ? h("p", { text: t("trk.kill.periodLine", { day: dateText(per.day), from: when(per.start), to: when(per.end), worlds: num(per.worlds), n: num(j.meta.creatures) }) }) : null,
          h("p", { text: t("trk.kill.reportedNote") + (isStatic() && world ? " " + t("trk.kill.staticWorld") : "") }), h("p", { text: t("trk.kill.dangerNote") }), h("p", { text: t("trk.kill.noVocations") })]));
        root.appendChild(sourceLine(j.meta));
      });
    });
  }

  function killCreature(race) {
    var world = params.get("world") || "", KILL_PERIODS = ["30d", "90d", "365d", "all"], asked = KILL_PERIODS.indexOf(params.get("period")) >= 0 ? params.get("period") : null, period = asked || (isStatic() ? "30d" : "90d");
    run(function () {
      return api("killstats/creatures/" + encodeURIComponent(race) + "?period=" + period + (world ? "&world=" + encodeURIComponent(world) : "")).then(function (j) {
        var d = j.data;
        clear(root);
        document.title = d.race + " – " + document.title;
        var bset = {}; d.boosted_days.forEach(function (x) { bset[x] = true; });
        root.appendChild(viewSwitch("history", liveHref("killstatistics/" + liveWorld(world)), null));
        root.appendChild(h("p", { class: "trk-back" }, h("a", { href: killsHref(world ? "world=" + encodeURIComponent(world) : "") }, icon("arrow-left"), " ", t("trk.kill.back"))));
        root.appendChild(h("div", { class: "trk-profile-head" }, h("h2", { class: "trk-section-title", text: raceTitle(d.race) }),
          h("p", { class: "field-hint", text: (world ? world : t("trk.allWorlds")) + (d.first_seen ? " · " + t("trk.kill.firstSeen", { date: dateText(d.first_seen) }) : "") })));
        var known = d.series.filter(function (x) { return x.killed != null; });
        var last = known.length ? known[known.length - 1] : null, wk = I.recentChange(d.series.slice(0, last ? d.series.indexOf(last) + 1 : 0).map(function (x) { return x.killed; }), 7);
        root.appendChild(tiles([
          [t("trk.kill.tile.latest"), last ? num(last.killed) : "–", last ? dateText(last.day) : null],
          wk ? [t("trk.kill.tile.weekAvg"), num(Math.round(wk.recent)), wk.pct == null ? null : [change(wk.pct), " ", t("trk.kill.tile.weekNote")]] : null,
          [t("trk.kill.tile.playersKilled"), last ? num(last.players_killed) : "–"],
          [t("trk.kill.tile.total"), num(d.totals.killed), t("trk.kill.tile.totalNote")],
          [t("trk.kill.tile.days"), num(known.length)],
          [t("trk.kill.tile.boosted"), num(d.boosted_days.length)],
        ]));
        // Before the first listing there is nothing to show: a default range that reaches further back is the same as all time.
        var useful = I.usefulPeriods(KILL_PERIODS, d.first_seen, Date.now(), asked), shown = useful.indexOf(period) >= 0 ? period : "all";
        var periods = rangeNav(useful, shown, { href: function (p) { var p2 = new URLSearchParams(location.search); p2.set("period", p); return "?" + p2.toString(); } });
        var pts = d.series.map(function (x) { return { label: day(x.day), value: x.killed, gap: x.killed == null, mark: !!bset[x.day] }; });
        root.appendChild(h("div", { class: "trk-filters" }, isStatic() ? null : periods, isStatic() ? null : worldSelect(world, function (w) { go({ world: w }); })));
        root.appendChild(section(t("trk.kill.historyTitle"), [
          chartBlock(t("trk.kill.chart"), barChart(pts, { label: t("trk.kill.chartAlt", { n: num(known.length) }), tick: function (v) { return compact(Math.round(v)); }, fmt: function (v) { return num(Math.round(v)); } }),
            [legendItem("trk-sw-bar", t("trk.kill.legendKilled")), " ", d.boosted_days.length ? [legendItem("trk-sw-mark", t("trk.kill.legendBoosted")), " "] : null, known.length < d.series.length ? legendItem("trk-sw-gap", t("trk.kill.legendGap")) : null],
            table([{ label: t("trk.col.day"), get: function (x) { return dateText(x.day); } },
              { label: t("trk.kill.col.killed"), num: true, get: function (x) { return x.killed == null ? "–" : num(x.killed); } },
              { label: t("trk.kill.col.playersKilled"), num: true, get: function (x) { return x.players_killed == null ? "–" : num(x.players_killed); } },
              { label: t("trk.kill.col.boosted"), get: function (x) { return bset[x.day] ? t("trk.kill.yes") : ""; } }], d.series.slice().reverse()))],
          isStatic() ? t("trk.kill.staticHistory") : t("trk.kill.historyNote")));
        if (d.boosted_effect) {
          var be = d.boosted_effect;
          root.appendChild(section(t("trk.kill.boostTitle"), h("dl", { class: "trk-dl" },
            h("dt", { text: t("trk.kill.boostOn", { n: num(be.boosted_days) }) }), h("dd", { text: num(be.avg_killed_boosted) }),
            h("dt", { text: t("trk.kill.boostOff", { n: num(be.other_days) }) }), h("dd", { text: num(be.avg_killed_other) })), t("trk.kill.boostNote")));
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
    return h("p", { class: "field-hint trk-coverage", text: t(key, { days: num(cov.days), from: dateText(cov.earliest), to: dateText(cov.latest), missing: num(cov.missing_days), start: dateText(cov.archive_start) }) });
  }

  function boosted() {
    var kind = params.get("kind") === "boss" ? "boss" : "creature", name = params.get("name");
    var tabs = h("div", { class: "chips", role: "group", "aria-label": t("trk.boost.kinds") }, ["creature", "boss"].map(function (k) {
      return h("a", { class: "chip", href: "?kind=" + k + apiParam(), "aria-current": k === kind && !name ? "page" : null, text: t("trk.boost.kind." + k) });
    }));
    if (name) { if (name.length > 60) { clear(root).appendChild(errorBox({ kind: "invalid" })); return; } boostedName(kind, name, tabs); return; }
    var month = /^\d{4}-\d{2}$/.test(params.get("month") || "") ? params.get("month") : null;
    var q = params.get("q") || "", from = params.get("from") || "", to = params.get("to") || "", order = params.get("order") === "asc" ? "asc" : "desc", cursor = params.get("cursor");
    var ssort = ["count", "last", "since", "interval", "name"].indexOf(params.get("ssort")) >= 0 ? params.get("ssort") : "since", sorder = params.get("sorder") === "asc" ? "asc" : "desc";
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
            h("p", { class: "trk-pager" }, h("a", { class: "btn btn-small", href: mLink(prevM), text: t("trk.boost.prevMonth") }), " ", h("strong", { text: monthName }), " ",
              h("a", { class: "btn btn-small", href: mLink(nextM), text: t("trk.boost.nextMonth") })),
            h("ol", { class: "trk-cal", "aria-label": monthName }, cells)], t("trk.boost.calendarNote")));
          // Frequency statistics.
          root.appendChild(section(t("trk.boost.statsTitle") + " (" + num(stats.meta.total) + ")", [
            sortTable([{ key: "name", label: t("trk.boost.col." + kind), get: function (r) { return h("a", { href: boostedHref(kind, r.name) }, r.name); } },
              { key: "count", firstDir: "desc", label: t("trk.boost.col.count"), num: true, get: function (r) { return num(r.count); } },
              { label: t("trk.boost.col.first"), get: function (r) { return dateText(r.first); } },
              { key: "last", firstDir: "desc", label: t("trk.boost.col.last"), get: function (r) { return dateText(r.last); } },
              { key: "since", firstDir: "desc", label: t("trk.boost.col.since"), num: true, get: function (r) { return num(r.days_since_last); } },
              { key: "interval", firstDir: "desc", label: t("trk.boost.col.interval"), num: true, get: function (r) { return r.avg_interval_days == null ? "–" : num(r.avg_interval_days); } }], stats.data, t("trk.boost.statsTitle"), { server: true, key: ssort, dir: sorder, first: 10, go: function (k, d) { go({ ssort: k, sorder: d }, "how-often"); } })],
            t("trk.boost.statsNote"))).id = "how-often";
          // The effect of being boosted (2.6.0): kills per reported world on the boosted day against the other recorded days.
          var eff = b[2];
          if (eff && eff.meta) {
            var compared = eff.data.filter(function (r) { return r.change != null; });
            root.appendChild(section(t("trk.boost.effectTitle"), compared.length ? [
              tiles([[t("trk.boost.effectCompared"), num(compared.length), t("trk.boost.effectDays", { n: num(eff.meta.recorded_days) })],
                     [t("trk.boost.effectMedian"), eff.meta.median_change == null ? "–" : net(eff.meta.median_change) + " %"]]),
              sortTable([{ key: "day", firstDir: "desc", value: function (r) { return r.day; }, label: t("trk.col.day"), get: function (r) { return dateText(r.day); } },
                { key: "name", value: function (r) { return r.name; }, label: t("trk.boost.col." + kind), get: function (r) { return h("a", { href: boostedHref(kind, r.name) }, r.name); } },
                { key: "on", value: function (r) { return r.per_world_boosted; }, firstDir: "desc", label: t("trk.boost.col.onDay"), num: true, get: function (r) { return r.per_world_boosted == null ? "–" : one(r.per_world_boosted); } },
                { key: "other", value: function (r) { return r.per_world_other; }, firstDir: "desc", label: t("trk.boost.col.otherDays"), num: true, get: function (r) { return r.per_world_other == null ? "–" : one(r.per_world_other); } },
                { key: "change", value: function (r) { return r.change; }, firstDir: "desc", label: t("trk.boost.col.change"), num: true, get: function (r) { return r.change == null ? "–" : net(r.change) + " %"; } }], eff.data, t("trk.boost.effectTitle"), { key: "day", dir: "desc", first: 8 }),
            ] : empty(t("trk.boost.effectNotYet", { n: num(eff.meta.recorded_days) })), t("trk.boost.effectNote")));
          }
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
          // Houses in an auction first: they are what a visitor can act on.
          var ordered = list.filter(function (x) { return x.status === "auctioned"; }).concat(list.filter(function (x) { return x.status !== "auctioned"; }));
          root.appendChild(section(t("trk.houses.allTitle"), list.length ? sortTable([
            { key: "name", value: function (x) { return x.name; }, label: t("trk.col.house"), get: function (x) { return houseLink(wn, x.house_id, x.name); } },
            { key: "town", value: function (x) { return x.town; }, label: t("trk.col.town"), get: function (x) { return x.town; } },
            { key: "size", value: function (x) { return x.size; }, firstDir: "desc", label: t("trk.col.size"), num: true, get: function (x) { return x.size == null ? "–" : num(x.size); } },
            { key: "rent", value: function (x) { return x.rent; }, label: t("trk.col.rent"), num: true, get: function (x) { return x.rent == null ? "–" : num(x.rent); } },
            { key: "status", value: function (x) { return x.status; }, label: t("trk.col.status"), get: function (x) { return x.status ? t("trk.house." + x.status) : "–"; } },
            { key: "bid", value: function (x) { return x.status === "auctioned" ? x.current_bid : null; }, firstDir: "desc", label: t("trk.col.bid"), num: true, get: function (x) { return x.status === "auctioned" ? num(x.current_bid) + (x.time_left ? " · " + x.time_left : "") : "–"; } },
            { key: "owner", value: function (x) { return x.owner ? x.owner.name : null; }, label: t("trk.col.owner"), get: function (x) { return x.owner ? (x.owner.id ? charLink({ id: x.owner.id, name: x.owner.name }) : x.owner.name) : "–"; } },
          ], ordered, t("trk.housesTitle"), { find: t("trk.houses.find"), first: 25 }) : empty(t("js.empty")), t("trk.housesListNote")));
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
