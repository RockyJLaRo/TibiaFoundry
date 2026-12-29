/*
 * The home page: the first entries the visitor follows (my.js), today's boosted creature with its facts, how many people play right
 * now and whether that is usual (TibiaData "worlds" and the recorded population), what changed in the last 7 days, the top lists
 * of one day or one week (the tracker API, stats-core.js, with its published fallback) and the first sentence of the news. What
 * counts as a change is decided in insights.js, the rules of the lists and texts are in my.js; never here.
 *
 * Each block loads on its own and only when it is near the screen; one that fails says so and can be tried again, the others
 * stay. Blocks that need the tracker ([data-dash-tracker]) stay hidden while it is not available (TF_SITE.tracker).
 */
(function () {
  "use strict";
  var TF = window.TF, S = window.TFStats, I = window.TFInsights, API = window.TFData, FL = window.TFFollow, MY = window.TFMy, R = window.TFMyRules;
  if (!TF || !S || !I || !API || !R) return;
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
  function time(ms) { return new Intl.DateTimeFormat(S.LOCALE, { hour: "numeric", minute: "2-digit" }).format(new Date(ms)); }
  function raceName(race) { return window.TFSearch ? window.TFSearch.title(race) : race; }   // one way of writing creature names on the whole site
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
    var key = a.level === "usual" ? "same" : a.level, usual = num(Math.round(a.usual / 100) * 100);
    box.appendChild(h("span", { class: "change change-" + ({ above: "up", below: "down", same: "same" })[key] }, icon(({ above: "arrow-up", below: "arrow-down", same: "minus" })[key]),
      t(key === "above" && a.times >= 1.5 ? "dash.usual.times" : "dash.usual." + key, { pct: share(a.pct), times: S.one(a.times), n: usual })));
    box.appendChild(h("span", { class: "dash-usual-range", text: t("dash.usual.range", { days: num(u.days), from: num(Math.round(u.lo / 100) * 100), to: num(Math.round(u.hi / 100) * 100) }) }));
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
  function finding(ic, title, href, text, pic) {
    return h("li", { class: "finding" + (pic ? " has-pic" : "") }, pic || icon(ic), h("div", null, h("h3", null, h("a", { href: href, text: title })), h("p", { text: text })));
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
          out.push(finding(k.kind === "new" || k.kind === "up" ? "trending-up" : "trending-down", capital(t("dash.change.kill." + k.kind, { race: raceName(k.race) })), killsLink(k.race),
            t("dash.change.killText." + k.kind, { n: num(Math.round(k.recent)), old: num(Math.round(k.base)), pct: k.pct == null ? "" : pct(k.pct) }), S.creaturePic(k.race, "lg")));
        });
      }
      I.worldShifts(worlds).slice(0, 2).forEach(function (w) {
        out.push(finding(w.direction === "up" ? "trending-up" : "trending-down", t("dash.change.world." + w.direction, { world: w.name }), wh(w.name),
          t("dash.change.worldText", { pct: pct(w.change), typical: pct(typ.median) })));
      });
      if (typ && Math.abs(typ.median) >= 5) out.push(finding(typ.median > 0 ? "trending-up" : "trending-down", t("dash.change.typical." + (typ.median > 0 ? "up" : "down")), S.pageHref("worlds", "period=7d"),
        t("dash.change.typicalText." + (typ.median > 0 ? "up" : "down"), { pct: share(typ.median) })));
      var most = window.matchMedia && matchMedia("(max-width: 639.98px)").matches ? 4 : 6;
      clear(box).appendChild(out.length ? h("ul", { class: "findings" }, out.slice(0, most)) : S.empty(t("dash.change.none")));
      var m = a[1] && a[1].meta;
      box.appendChild(S.about([h("p", { text: t("dash.aboutChanges") }),
        m && m.recent && m.base ? h("p", { text: t("dash.aboutKills", { from: S.day(m.recent[0]), to: S.day(m.recent[1]), from2: S.day(m.base[0]), to2: S.day(m.base[1]) }) }) : null]));
      box.removeAttribute("aria-busy");
    }).catch(fail(box, function () { clear(box).appendChild(S.loading()); loadChanges(); }));
  }

  // ---------------------------------------------------------------- top lists: all three of the same day or the same week
  // The kill statistics come last and set the period: their newest day, or the last Monday-to-Sunday week they cover completely.
  // The XP ranking is asked for the same day or week. The published copy (S.isStatic) has the newest lists only; a list of
  // another period then says so itself.
  function digitsText(v, d) { return new Intl.NumberFormat(S.LOCALE, { notation: "compact", minimumFractionDigits: d, maximumFractionDigits: d }).format(v); }
  function creatureRows(list, field) {
    var top = list.filter(function (r) { return r.race !== "players" && r.race.charAt(0) !== "("; }).slice(0, 5), d = R.digits(top.map(function (r) { return r[field]; }), digitsText, 0);
    return top.map(function (r) {
      return { pic: S.creaturePic(r.race), label: h("a", { href: killsLink(r.race) }, raceName(r.race)), value: r[field], text: h("span", { title: num(r[field]) }, r[field] < 10000 ? num(r[field]) : digitsText(r[field], d)) };
    });
  }
  function killPeriod(j, week) {
    var per = j.meta.period || {};
    return !per.day ? null : week ? t("dash.fromTo", { from: S.day(per.week_from), to: S.day(per.day) }) : S.dayLong(per.day);
  }
  var TOP = {
    xp: { path: function (p) { return "rankings?kind=xp&period=" + (p.week ? "week" : "day") + "&limit=5" + (p.exact ? "&key=" + p.key : ""); },
      all: function (p) { return S.pageHref("rankings", "kind=xp&period=" + (p.week ? "week" : "day")); },
      read: function (j) {
        var list = j.data.entries.slice(0, 5), d = R.digits(list.map(function (e) { return e.value; }), digitsText, 0);
        return { key: j.data.key, when: S.spanLabel(j.data.period, j.data.key, j.data.computed), rows: list.map(function (e) {
          return { label: S.charLink(e.character), note: e.character.world, value: e.value, text: h("span", { title: S.net(e.value) }, "+" + digitsText(e.value, d)) };
        }) };
      } },
    kills: { path: function (p) { return "killstats?limit=5&sort=" + (p.week ? "week_killed" : "killed") + (p.exact && (p.week || p.dated) ? "&date=" + p.day : ""); },
      all: function (p) { return S.pageHref("kills", p.week ? "sort=week_killed" + (p.exact ? "&date=" + p.day : "") : ""); },
      read: function (j, p) { return { key: j.meta.period && j.meta.period.day === p.day ? p.key : null, when: killPeriod(j, p.week), rows: creatureRows(j.data, p.week ? "week_killed" : "day_killed") }; } },
    deadly: { path: function (p) { return "killstats?limit=10&sort=" + (p.week ? "week_players_killed" : "players_killed") + (p.exact && (p.week || p.dated) ? "&date=" + p.day : ""); },
      all: function (p) { return S.pageHref("kills", "sort=" + (p.week ? "week_players_killed" + (p.exact ? "&date=" + p.day : "") : "players_killed")); },
      read: function (j, p) { return { key: j.meta.period && j.meta.period.day === p.day ? p.key : null, when: killPeriod(j, p.week), rows: creatureRows(j.data, p.week ? "week_players_killed" : "day_players_killed") }; } }
  };
  var newest = null;   // the answer that names the newest day of the kill statistics (it is also the day's list)
  function newestKills() { if (!newest) { newest = S.api("killstats?limit=5&sort=killed"); newest.catch(function () { newest = null; }); } return newest; }
  function loadTop() {
    var bar = $("[data-top-range]"), when = $("[data-top-when]"), period = stored("tf-home-top", ["day", "week"], "day"), names = Object.keys(TOP), token = {};
    if (!bar) return;
    bar.topToken = token;
    clear(bar);
    ["day", "week"].forEach(function (p) {
      bar.appendChild(h("button", { type: "button", class: "chip", "aria-pressed": p === period ? "true" : "false", text: t("dash.topLists." + p), onclick: function () { store("tf-home-top", p); loadTop(); $("[data-top-range] [aria-pressed=true]").focus(); } }));
    });
    names.forEach(function (k) { clear($("[data-top='" + k + "']")).appendChild(h("div", { class: "dash-list-skeleton", "aria-hidden": "true" })); });
    newestKills().then(function (first) {
      if (bar.topToken !== token) return;   // the other period was chosen meanwhile
      var newestDay = first.meta.period && first.meta.period.day, day = newestDay && window.TFRecord.sharedDay(newestDay, S.tibiaToday()), week = period === "week", w = day && R.fullWeek(day);
      if (!day) throw S.ApiError("notpublished");
      var p = { week: week, day: week ? w.to : day, key: week ? w.key : day, exact: !S.isStatic(), dated: day !== newestDay };
      when.textContent = !p.exact ? "" : week ? t("dash.fullWeek", { range: S.spanLabel("week", w.key, first.meta.generated_at) }) : S.dayLong(day);
      names.forEach(function (k) {
        var box = $("[data-top='" + k + "']"), def = TOP[k];
        (k === "kills" && !week && !(p.dated && p.exact) ? Promise.resolve(first) : S.api(def.path(p))).then(function (j) {
          if (bar.topToken !== token) return;
          var r = def.read(j, p);
          clear(box);
          if (r.when && (!p.exact || (r.key !== p.key && r.rows.length))) box.appendChild(h("p", { class: "dash-when", text: r.when }));
          box.appendChild(r.rows.length ? S.barList(r.rows, { ordered: true }) : S.empty(t("dash.top.none")));
          box.appendChild(h("p", { class: "dash-more" }, h("a", { href: def.all(p) }, t("dash.top.all." + k))));
        }).catch(function (e) { if (bar.topToken === token) fail(box, loadTop)(e); });
      });
    }).catch(function (e) {
      if (bar.topToken !== token) return;
      when.textContent = "";
      names.forEach(function (k) { fail($("[data-top='" + k + "']"), loadTop)(e); });
    });
  }

  // ---------------------------------------------------------------- My Tibia: the first four followed entries (my.js)
  function drawStrip() {
    var list = $("[data-my-strip-list]"), entries = FL ? FL.list() : [];
    if (!list) return;
    document.documentElement.classList.toggle("follows", entries.length > 0);
    clear(list);
    entries.slice(0, 4).forEach(function (x) {
      var li = h("li", { "aria-busy": "true" });
      function show(f, lines) {
        clear(li);
        S.add(li, [MY.picture(x, f), h("div", null, h("a", { href: MY.href(x, f), text: x.name }), h("p", null, lines[0]), h("p", null, lines[1]))]);
      }
      show(null, ["", ""]);
      list.appendChild(li);
      MY.load(x, true).then(function (f) { show(f, MY.brief(f)); }, function (e) { show(null, [t(e && e.kind === "notfound" ? "my.line.notFound" : "my.line.failed"), ""]); })
        .then(function () { li.removeAttribute("aria-busy"); });
    });
  }

  // ---------------------------------------------------------------- Today: what the boosted creature is worth, where the boss leads
  // data-app.js fills the two cells (or hides them when nobody can tell); its answers are shared, so this asks only for the facts.
  function boostedFacts() {
    API.get("creatures", []).then(function (r) {
      var cell = $("[data-boosted=creature]"), card = cell && cell.querySelector(".boost-card"), b = r.data.creatures && r.data.creatures.boosted;
      if (!card || !b || !b.race) return null;
      var line = h("span", { class: "boost-facts" });
      card.appendChild(line);
      return API.get("creature", [b.race]).then(function (c) {
        var x = c.data.creature, el = (x.weakness || []).map(function (e) { var k = "js.element." + String(e).replace(/\W/g, ""), v = t(k); return v === k ? e : v; });
        S.add(line, [h("span", { text: t("dash.today.facts", { hp: num(x.hitpoints), xp: num(x.experience_points) }) }), el.length ? h("span", { text: t("dash.today.weak", { list: el.join(", ") }) }) : null]);
      });
    }).catch(function () { /* the name and the picture are enough */ });
    API.get("boostablebosses", []).then(function () {
      var card = $("[data-boosted=boss] .boost-card");   // its link leads to the boss in Boss Watch (data-app.js)
      if (card && /[?&]boss=/.test(card.getAttribute("href"))) card.appendChild(h("span", { class: "boost-facts" }, h("span", { text: t("dash.today.boss") })));
    }).catch(function () { /* the cell is hidden */ });
  }

  // ---------------------------------------------------------------- news: four articles with their first sentence
  function newsTeasers() {
    var list = $("[data-news-list]"), SAN = window.TFSanitize, near = false;
    if (!list || !window.MutationObserver) return;
    function read(p) {
      if (!near || p.tfRead) return;
      p.tfRead = true;
      API.get("newsarticle", [p.getAttribute("data-article")]).then(function (r) {
        var n = r.data.news;
        p.textContent = R.firstSentence(SAN && n.content_html ? SAN.text(n.content_html) : n.content, 170);
      }).catch(function () { /* the title is enough */ });
    }
    function enhance() {
      Array.prototype.forEach.call(list.querySelectorAll(".news-item"), function (li, i) {
        if (i >= 4) { li.remove(); return; }
        var a = li.querySelector(".news-title a"), m = a && /news\/(\d+)$/.exec(a.getAttribute("href") || "");
        if (!m || li.querySelector(".news-teaser")) return;
        var p = h("p", { class: "news-teaser", lang: "en", "data-article": m[1] });
        li.querySelector(".news-title").insertAdjacentElement("afterend", p);
        read(p);
      });
    }
    new MutationObserver(enhance).observe(list, { childList: true });
    enhance();
    whenNear(list, function () { near = true; Array.prototype.forEach.call(list.querySelectorAll(".news-teaser"), read); });
  }

  // ---------------------------------------------------------------- the bosses with the best chances today, on the visitor's world (boss-data.js)
  function loadBosses() {
    var box = $("[data-bosses-today]"), B = window.TFBossData, E = window.TFBossEngine, world = S.liveWorld(), percent = new Intl.NumberFormat(S.LOCALE, { style: "percent", maximumFractionDigits: 0 });
    if (!box || !B) return;
    B.load(world).then(function (w) {
      var best = window.TFBossRules.picks(w, 6), all = $("[data-bosses-all]");
      if (best.length < 3) best = best.concat(w.bosses.filter(function (b) { return b.today != null && b.last != null && best.indexOf(b) < 0; }).sort(function (a, b) { return b.today - a.today; }).slice(0, 3 - best.length));   // a day on which hardly any boss stands out
      if (all) all.href = S.pageHref("bosses", "world=" + S.enc(w.world));
      $("[data-bosses-when]").textContent = t("dash.bosses.when", { world: w.world, date: S.dateText(E.toIso(w.asOf)) });
      clear(box).appendChild(h("ol", { class: "dash-bosslist" }, best.map(function (b) {
        return h("li", null, S.creaturePic(b.name), h("span", null, h("a", { href: S.pageHref("bosses", "boss=" + S.enc(b.name) + "&world=" + S.enc(w.world)), text: b.name }), h("span", { class: "trk-bar-note", text: t("dash.bosses.last", { date: S.day(E.toIso(b.last)) }) })),
          h("span", null, h("strong", { text: b.today > 0.995 ? ">" + percent.format(0.99) : percent.format(b.today) }), b.lift >= 2 ? h("small", { text: t("dash.bosses.lift", { n: new Intl.NumberFormat(S.LOCALE, { maximumFractionDigits: 1 }).format(b.lift) }) }) : null));
      })));
      box.removeAttribute("aria-busy");
    }).catch(fail(box, function () { clear(box).appendChild(S.loading()); loadBosses(); }));
  }

  boostedFacts();
  newsTeasers();
  whenNear($("[data-players-now]"), loadNow);
  document.querySelectorAll("[data-dash-tracker]").forEach(function (el) { el.hidden = !S.available(); });
  if (S.available()) {
    drawStrip();
    // Only another list draws the strip again, not what was learned about an entry (its id, a new name).
    var shown = FL ? FL.list().map(FL.keyOf).join("|") : "";
    if (FL) FL.onChange(function () { var now = FL.list().map(FL.keyOf).join("|"); if (now !== shown) { shown = now; drawStrip(); } });
    whenNear($("[data-players-history]"), loadHistory);
    whenNear($("[data-bosses-today]"), loadBosses);
    whenNear($("[data-changes]"), loadChanges);
    whenNear($("[data-top-range]"), loadTop);
  } else document.documentElement.classList.add("no-tracker");
})();
