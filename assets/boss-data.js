/*
 * The Boss Tracker's data in the browser (window.TFBossData): the files of tools/boss-tracker (assets/bosses/: models.json, one file per
 * world, overview.json, accuracy.json) brought up to today with the kill statistics Tibia.com shows now (TibiaData, one request per
 * world), and what follows from them for every boss. My Tibia uses it as well. Calculations: boss-engine.js; pages: boss-tracker.js.
 *
 * The first part holds rules as pure functions, tested in tests/unit/boss-data.test.mjs.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(require("./boss-engine.js")); return; }
  root.TFBossRules = factory(root.TFBossEngine);
})(typeof self !== "undefined" ? self : this, function (E) {
  "use strict";
  var WALKS = ["clock", "pair", "cycle", "places"];   // the models that go through the days one by one, see boss-engine.js
  var PREDICTED = ["raid", "spots", "rare", "change"], DATED = ["monthly", "weekly", "rotation", "event"], SORTS = ["chance", "comes", "low", "week", "lift", "next", "last", "long", "often", "trust", "name"];
  var VIEWS = ["all", "likely", "worth", "open", "soon", "late", "recent", "long", "mine"], SPANS = ["1", "3", "7", "14", "30"], TYPES = ["seen", "window", "chance", "calendar"], AHEAD = 365;
  function norm(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim().toLowerCase(); }
  function slug(name) { return norm(name).replace(/'/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, ""); }

  /**
   * Everything known about the bosses of a world. models, file: the published files; live: {newest: day of the list, rows: {race in lower case: {day, week}}} or null
   * when the newest list could not be read; now: ms.
   */
  function world(models, file, live, now) {
    if (live && repeated(models, file, live)) live = { newest: file.to, rows: live.rows };
    var today = E.dayAt(now), newest = live ? Math.max(live.newest, file.to) : file.to;
    if (newest >= today) today = newest + 1;   // the clock of this computer is behind the list
    var out = { world: file.world, from: file.from, fileTo: file.to, asOf: newest, today: today, behind: today - 1 - newest, live: !!live, missing: file.missing || [], lists: file.lists, worked: file.worked, noticed: file.noticed,
      activity: file.activity, modelTo: models.to, saidFrom: models.said ? models.said[0] : null, unknown: [], bosses: [] };
    for (var d = file.to + 1; d < newest; d++) out.unknown.push(d);   // the days between the file and the newest list; fill() strikes out those it is told
    Object.keys(models.bosses).forEach(function (key) {
      var info = models.bosses[key], b = { key: key, name: info.name, race: info.race || info.name, kind: info.kind, info: info, model: info.model ? E.model(info.model, models.cycles) : null,
        r: file.r[key] || 1, sum: file.sum && file.sum[key] || null, days: E.unpack(file.days[key]), seen: file.seen && file.seen[key] ? E.unpack(file.seen[key]) : [], open: false };
      if (live && live.newest > file.to) {
        var x = live.rows[norm(b.race)] || { day: 0, week: 0 }, c = E.catchUp({ days: b.days, tail: file.tail[key] }, file.to, live.newest, x);
        b.days = c.days; b.open = c.open;
      }
      out.bosses.push(b);
    });
    // Some bosses share a raid or a world change: their models read each other's days.
    var by = Object.create(null);
    out.bosses.forEach(function (b) { by[b.key] = b; b.known = daysOf(b); });
    out.bosses.forEach(function (b) { if (b.model) E.link(b.model, b.key, function (k) { return by[k]; }); });
    out.bosses.forEach(function (b) { settle(out, b); });
    turn(out);
    return out;
  }
  /** Tibia.com now and then publishes late: is the "new" list still the one the file ends with? Then every boss has the same figures for the day and for the seven days. At least three have to be on it. */
  function repeated(models, file, live) {
    var on = 0;
    return live.newest > file.to && Object.keys(models.bosses).every(function (key) {
      var info = models.bosses[key], x = live.rows[norm(info.race || info.name)] || { day: 0, week: 0 }, tail = file.tail && file.tail[key] || [0];
      if (x.day) on++;
      return x.day === tail[tail.length - 1] && x.week === tail.reduce(function (a, n) { return a + n; }, 0);
    }) && on >= 3;
  }
  /** The day an archived list describes. Its name says when it should have been read; one read before the day was over is the list of the day before. */
  function archived(day, readAt) { var at = Date.parse(readAt); return isNaN(at) ? day : Math.min(day, E.dayAt(at) - 1); }
  /** The days of the lists and of verified sightings together. */
  function daysOf(b) { return b.seen.length ? b.days.concat(b.seen).sort(function (x, y) { return x - y; }).filter(function (d, i, a) { return !i || d !== a[i - 1]; }) : b.days; }
  /** The other bosses a boss's chance depends on: those of its world change, or the one whose raid it shares. */
  function kin(b) { return !b.model ? [] : b.model.host ? [b.model.host] : (b.model.members || []).map(function (m) { return m.of; }).filter(function (x) { return x && x !== b; }); }
  /** A boss after more of its days became known, and the bosses that depend on it. */
  function again(w, b) {
    b.known = daysOf(b);
    w.bosses.forEach(function (x) { if (x !== b && kin(x).indexOf(b) >= 0) settle(w, x); });
    return settle(w, b);
  }
  /** Days since the last appearance began; null when there was none. */
  function ageOf(w, known) { var v = known.length ? E.visits(known, true).pop() : null; return v ? w.today - v[0] : null; }
  /** What follows from a boss's recorded days. Called again when more of its days become known. */
  function settle(w, b) {
    var known = b.known = daysOf(b), unsure = b.open || kin(b).some(function (x) { return x.open; });
    var last = known.length ? known[known.length - 1] : null;
    // Days nobody can tell apart. A clock works with them as they are: days on which it may have come. Where only the time since the last record counts, a later record settles it, and a boss without
    // a rhythm does not care. For the others the boss is worked out from the last day of the file.
    var m = b.model && b.model.m, open = unsure ? w.unknown.filter(function (d) { return last == null || d > last || m !== "clock" && m !== "hazard"; }) : [], aware = WALKS.indexOf(m) >= 0;
    if (b.model) b.model.gaps = aware && unsure ? w.missing.concat(w.unknown) : w.missing;
    b.asOf = !unsure || aware || m === "rate" || m === "hazard" && !open.length ? w.asOf : w.fileTo;
    b.behind = w.today - 1 - b.asOf + (aware ? open.length : 0);   // so many lists are missing for it
    b.last = last;
    b.lastKill = b.days.length ? b.days[b.days.length - 1] : null;
    b.since = last == null ? null : w.today - last;
    b.age = ageOf(w, known);                              // days since the last appearance began: what the window counts
    b.win = b.model && b.model.w || null;                 // the usual days until it comes back
    if (!b.model) return b;
    var d = E.forecast(b.model, known, b.asOf, w.today, b.r, 30);
    b.next30 = d;
    b.today = d ? d[0] : null;
    b.week = d ? E.within(b.model, known, b.asOf, w.today, w.today + 6, b.r) : null;
    b.level = E.level(b.today);
    b.phase = b.behind > 2 ? "" : E.phase(b.model, b.age);
    if (b.model.m === "pair") clocks(w, b);
    b.opens = b.phase === "early" ? w.today + b.win[0] - b.age : null;
    if (b.phase === "early" && b.age === 1 && b.today >= 0.05) b.phase = "stay";   // recorded on the last list: its visit often reaches into the next one, so today is not "too early"
    var x = d ? E.hidden(b.model, known, b.asOf, w.today, b.r, 30) : null;
    b.comes = x ? Math.max(x.comes, b.today) : null;   // the chance that it comes today, recorded or not (on the day after a record it may still be there: that counts as well)
    b.unseen = x ? x.unseen : null;      // that it already came since the last record
    b.run = x && x.day ? { on: x.comes, day: x.day, rest: x.rest } : null;   // a world change: comes is the chance that it runs
    if (b.run && b.behind <= 2) b.phase = b.run.on >= 0.5 ? "running" : "resting";
    b.comesNext = x ? x.next.map(function (p, i) { return Math.max(p, d[i]); }) : null;
    b.trust = d ? E.trust(b.model, b.unseen, b.behind) : 0;
    b.rhythm = E.rhythm(b.model);
    b.wait = null;                       // see wait()
    // How much better today is than an average day of this boss on this world. A boss that comes nearly every day is never "unusually good".
    b.lift = d && b.days.length >= 3 ? b.today / (b.days.length / (w.asOf - w.from + 1)) : null;
    return b;
  }
  /**
   * A boss with two raids has two clocks. The one that counts today is shown: an open window before one that is still to open (the sooner first) before one that is past.
   * b.clocks: both, its own first. b.via: the other boss when the clock on show is that of its raid.
   */
  function clocks(w, b) {
    var host = b.model.host, order = ["open", "early", "late", ""];
    b.clocks = [{ win: b.model.w, age: ageOf(w, b.known.filter(function (d) { return host.known.indexOf(d) < 0; })), via: null }, { win: host.model.w, age: ageOf(w, host.known), via: host }];
    b.clocks.forEach(function (c) { c.phase = c.age == null || b.behind > 2 ? "" : E.phase({ w: c.win }, c.age); });
    var first = b.clocks.slice().sort(function (x, y) { return order.indexOf(x.phase) - order.indexOf(y.phase) || (x.phase === "early" ? x.win[0] - x.age - (y.win[0] - y.age) : 0); })[0];
    b.win = first.win; b.age = first.age; b.phase = first.phase; b.via = first.via;
  }
  /** The wait for the next record (engine), worked out when it is asked for: it looks 400 days ahead. */
  function wait(w, b) { return b.today == null ? null : b.wait || (b.wait = E.wait(b.model, b.known, b.asOf, w.today, b.r)); }
  /** Bosses with a calendar: the next day of each, and whose turn it is in the Dream Courts. */
  function turn(w) {
    var five = [[], [], [], [], []];
    w.bosses.forEach(function (b) { if (b.kind === "rotation") five[b.info.turn] = five[b.info.turn].concat(b.days); });
    var at = E.rotation(five, w.asOf);
    w.bosses.forEach(function (b) {
      if (b.kind === "monthly") b.date = E.monthly(b.info.dates, w.today);
      if (b.kind === "weekly") b.date = E.weekly(b.info.weekdays, w.today);
      if (b.kind === "rotation" && at) for (var i = 0; i < 5; i++) if (at(w.today + i) === b.info.turn) b.date = { day: w.today + i, wait: i };
      if (b.kind === "event" && b.info.yearly) { b.date = E.yearly(b.info.yearly, w.today); b.running = !b.date.wait; }
      else if (b.kind === "event") b.running = !!b.days.length && (b.info.seasons || []).some(function (s) { return w.today >= s[0] && w.today <= s[1] + 1; });
    });
  }
  /**
   * Fills the days after the file from the tracker's answer for the whole world ({days: the days with a list, records: {race: [[day, killed, players], ...]}}).
   * A boss whose days in between are all known then is certain again.
   */
  function fill(w, answer) {
    var have = Object.create(null), by = Object.create(null), all;
    (answer.days || []).forEach(function (d) { have[E.toDay(d)] = true; });
    Object.keys(answer.records || {}).forEach(function (n) { by[norm(n)] = answer.records[n].map(function (x) { return E.toDay(x[0]); }); });
    w.unknown = w.unknown.filter(function (d) { return !have[d]; });
    all = !w.unknown.length;
    w.bosses.forEach(function (b) {
      (by[norm(b.race)] || []).forEach(function (x) { if (x > w.fileTo && x <= w.asOf && b.days.indexOf(x) < 0) b.days.push(x); });
      b.days.sort(function (x, y) { return x - y; });
      if (all) b.open = false;
      b.known = daysOf(b);
    });
    w.bosses.forEach(function (b) { settle(w, b); });
    turn(w);
    return w;
  }
  /**
   * The places of a boss as pictures of 160 by 100 fields around the first of them: places near each other share one. The satellite picture shows all floors above the ground at once; under it every floor has its own.
   * Returns [{at, marks: [{at, n, x, y}]}]; x and y: where the cross stands, in percent of the picture; n: the number of the place.
   */
  function maps(places) {
    var out = [];
    (places || []).forEach(function (at, i) {
      var p = out.filter(function (o) { return (o.at[2] === at[2] || Math.max(o.at[2], at[2]) < 8) && Math.abs(at[0] - o.at[0]) <= 72 && Math.abs(at[1] - o.at[1]) <= 42; })[0];
      if (!p) out.push(p = { at: at, marks: [] });
      p.marks.push({ at: at, n: i + 1, x: 50 + (at[0] - p.at[0]) / 1.6, y: 50 + (at[1] - p.at[1]) });
    });
    return out;
  }
  /** The day that stands out: at least 10 % and clearly (a seventh) above the average of the days shown; -1 when there is none. A boss with the same chance every day has no best day. */
  function peak(days) {
    var top = Math.max.apply(null, days), mean = days.reduce(function (a, p) { return a + p; }, 0) / days.length;
    return top >= 0.1 && top >= mean * 8 / 7 ? days.indexOf(top) : -1;
  }
  /** The chance that a boss is recorded at least once from day `from` to day `to`; null without a number. */
  function chance(b, from, to) { return b.model ? E.within(b.model, b.known, b.asOf, from, to, b.r) : null; }

  // ---------------------------------------------------------------- the list: choices, filters, order
  function iso(v) { return /^\d{4}-\d{2}-\d{2}$/.test(v || "") && !isNaN(Date.parse(v)) && new Date(v + "T00:00:00Z").toISOString().slice(0, 10) === v ? v : ""; }
  function choices(p) {
    function one(name, list, other) { return list.indexOf(p.get(name)) >= 0 ? p.get(name) : other; }
    return { q: (p.get("q") || "").trim().slice(0, 40), show: one("show", VIEWS, "all"), sort: one("sort", SORTS, "chance"), day: iso(p.get("day")), days: one("days", SPANS, "1"),
      set: (p.get("set") || "").replace(/[^a-z]/g, "").slice(0, 20), kind: one("kind", PREDICTED.concat(DATED), ""), trust: one("trust", ["2", "3"], ""), rhythm: one("rhythm", ["strong", "some", "none"], ""), min: one("min", ["2", "10", "30"], ""), last: one("last", ["3", "7", "30", "over", "never"], "") };
  }
  function address(search, c) {
    var p = new URLSearchParams(search);
    [["q", ""], ["show", "all"], ["sort", "chance"], ["day", ""], ["days", "1"], ["set", ""], ["kind", ""], ["trust", ""], ["rhythm", ""], ["min", ""], ["last", ""]].forEach(function (x) {
      if (c[x[0]] && c[x[0]] !== x[1]) p.set(x[0], c[x[0]]); else p.delete(x[0]);
    });
    return p.toString();
  }
  /** The first and the last chosen day: at most a year ahead, not before `first`. A past day stands alone: there is no period that is partly over. */
  function period(c, today, first) {
    var a = c.day ? E.toDay(c.day) : today;
    a = Math.min(today + AHEAD, Math.max(first == null ? today : Math.min(first, today), a));
    return [a, a < today ? a : Math.min(today + AHEAD, a + +c.days - 1)];
  }
  /** Worth a look today: at least 5 %, at least twice its average day, and a number that can be relied on. */
  function worth(b) { return b.today >= 0.05 && b.lift >= 2 && b.trust >= 2; }
  /**
   * The bosses whose day it is, best first. Neither the highest chance (a dragon that comes every other day would always lead) nor the greatest multiple (20 times nearly nothing is
   * nothing) says what is worth a walk; the chance times the doublings over its average day does.
   */
  function picks(w, n) {
    function value(b) { return b.today * Math.log(b.lift) / Math.LN2; }
    return w.bosses.filter(worth).sort(function (a, b) { return value(b) - value(a) || (a.name < b.name ? -1 : 1); }).slice(0, n);
  }
  function matches(b, c, w, mine) {
    var s = c.show, v = b.chance == null ? -1 : b.chance;
    if (c.q) {
      var text = norm([b.name, b.race, b.info.place, b.info.set, b.info.wiki].join(" "));
      if (!norm(c.q).split(" ").every(function (x) { return text.indexOf(x) >= 0; })) return false;
    }
    if (c.set && b.info.set !== c.set || c.kind && b.kind !== c.kind || c.trust && !(b.trust >= +c.trust) || c.rhythm && b.rhythm !== c.rhythm || c.min && v * 100 < +c.min) return false;
    if (c.last === "never" ? b.last != null : c.last === "over" ? b.last == null || w.today - b.last <= 30 : c.last && !(b.last != null && w.today - b.last <= +c.last)) return false;
    return s === "all" || s === "likely" && v >= 0.1 || s === "worth" && worth(b) || s === "open" && (b.phase === "open" || b.phase === "running") || s === "soon" && b.opens != null && b.opens - w.today <= 3 || s === "late" && b.phase === "late" ||
      s === "recent" && b.last != null && w.today - b.last <= 7 || s === "long" && (b.last == null || b.since > 45 && (!b.win || b.since > b.win[1])) || s === "mine" && !!mine && mine(b);
  }
  /** The bosses that match, in order. Each gets `chance`: its chance in the chosen period. Bosses without the value that sorts come last. */
  function pick(w, c, mine) {
    var span = period(c, w.today), one = span[0] === w.today && span[1] === w.today;
    w.bosses.forEach(function (b) { b.chance = !b.model ? null : one ? b.today : chance(b, span[0], span[1]); });
    var by = { chance: function (b) { return b.chance; }, comes: function (b) { return b.comes != null ? b.comes : b.today; }, low: function (b) { return b.chance == null ? null : -b.chance; }, week: function (b) { return b.week; }, lift: function (b) { return b.today >= 0.05 ? b.lift : null; }, last: function (b) { return b.last; }, long: function (b) { return b.since; },
      next: function (b) { var x = b.date ? null : wait(w, b); return b.date ? -b.date.wait : x && x.median != null ? -x.median - 0.5 : null; }, often: function (b) { return b.days.filter(function (d) { return d > w.asOf - 365; }).length; }, trust: function (b) { return b.trust || null; }, name: function () { return 0; } }[c.sort];
    return w.bosses.filter(function (b) { return matches(b, c, w, mine); }).map(function (b) { return { b: b, v: by(b) }; }).sort(function (x, y) {
      return (x.v == null) - (y.v == null) || (x.v == null ? 0 : y.v - x.v) || (x.b.name < y.b.name ? -1 : 1);
    }).map(function (x) { return x.b; });
  }

  /**
   * The bosses that come only about twice a year (their window opens after 60 days or more): the worlds where it is open, opens within `ahead` days or ended as many days ago. From the overview
   * alone, so without the lists since its last day; a chance counts what may have happened on them. Returns [{key, name, world, last, from, to, today, week}], the likeliest week first.
   */
  function great(models, overview, today, ahead) {
    var out = [];
    Object.keys(models.bosses).forEach(function (key) {
      var info = models.bosses[key], m = info.model && info.model.w && info.model.w[0] >= 60 && overview.bosses[key] ? E.model(info.model) : null;
      if (m) overview.worlds.forEach(function (name, i) {
        var x = overview.bosses[key][i], last = x[0], age = today - last;
        if (!last || age < m.w[0] - ahead || age > m.w[1] + ahead) return;
        var asOf = Math.min(today - 1, Math.max(overview.to, last)), week = E.within(m, [last], asOf, today, today + 6, x[4]);
        if (week >= 0.005 || age < m.w[0]) out.push({ key: key, name: info.name, world: name, last: last, from: last + m.w[0], to: last + m.w[1], today: E.forecast(m, [last], asOf, today, x[4], 1)[0], week: week });
      });
    });
    return out.sort(function (a, b) { return b.week - a.week || a.from - b.from || (a.world < b.world ? -1 : 1); });
  }

  /** The parts of the list: bosses that cannot be compared stand apart. Bosses without a number (never recorded here) come last. */
  function groups(list) {
    var out = { raid: [], change: [], dated: [], none: [] };
    list.forEach(function (b) { (!b.model ? out.dated : b.today == null ? out.none : b.kind === "change" ? out.change : out.raid).push(b); });
    return Object.keys(out).filter(function (k) { return out[k].length; }).map(function (k) { return { key: k, list: out[k] }; });
  }

  // ---------------------------------------------------------------- days that are over
  /** The first day that can be looked back to: the first of the test, or the first the model has not seen. */
  function firstPast(w) { return w.saidFrom != null ? w.saidFrom : w.modelTo + 1; }
  /**
   * What was said about a day that is over, and what happened. said: the file said/<World>.json (each day's chances as the model of that month gave them, from the days before
   * it), or null. Later days are worked out here with today's model, which was made before them. Returns [{b, p, hit, own}] by chance; own: false for the second way.
   */
  function past(w, day, said) {
    var i = said ? day - said.from : -1, stored = said && i >= 0 && day <= said.to, out = [];
    if (day > w.asOf || !stored && day <= w.modelTo) return out;
    w.bosses.forEach(function (b) {
      if (!b.model) return;
      var text = stored && said.p[b.key] ? said.p[b.key].substr(2 * i, 2) : "", p = null;
      if (stored) p = text && text !== "--" ? parseInt(text, 36) / 1000 : null;
      else if (!b.open) { var f = E.forecast(b.model, b.known.filter(function (d) { return d < day; }), day - 1, day, b.r, 1); p = f ? f[0] : null; }
      if (p != null) out.push({ b: b, p: p, hit: b.days.indexOf(day) >= 0, own: !!stored });
    });
    return out.sort(function (x, y) { return y.p - x.p || (x.b.name < y.b.name ? -1 : 1); });
  }
  /** One boss on each of the last n days: [{d, p, hit}]. */
  function pastOf(w, b, said, n) {
    var out = [], d;
    for (d = Math.max(w.from, w.asOf - n + 1); d <= w.asOf; d++) {
      var x = past({ asOf: w.asOf, modelTo: w.modelTo, bosses: [b] }, d, said)[0];
      out.push({ d: d, p: x ? x.p : null, hit: b.days.indexOf(d) >= 0 });
    }
    return out;
  }

  // ---------------------------------------------------------------- alerts: in this browser only
  function prefs(raw) {
    var x = {};
    try { x = JSON.parse(raw || "{}") || {}; } catch (e) { /* damaged: the defaults */ }
    var types = Array.isArray(x.types) ? x.types.filter(function (k) { return TYPES.indexOf(k) >= 0; }) : ["seen", "window", "calendar"];
    return { on: x.on === true, types: types, min: [10, 20, 30, 50].indexOf(x.min) >= 0 ? x.min : 30, rest: [1, 3, 7].indexOf(x.rest) >= 0 ? x.rest : 1, push: x.push === true,
      log: Array.isArray(x.log) ? x.log.filter(function (n) { return n && typeof n.id === "string" && typeof n.day === "number" && TYPES.indexOf(n.type) >= 0; }).slice(0, 50) : [] };
  }
  /**
   * New notices about the followed bosses of a world. Every notice has an id that belongs to its cause (this appearance, this window), so the same cause is told once,
   * and the same kind of notice about the same boss rests for `rest` days.
   */
  function notices(w, p, mine) {
    var out = [];
    if (!p.on) return out;
    w.bosses.filter(mine).forEach(function (b) {
      function add(type, cause, value, run) {
        var id = [type, w.world, b.key, cause].join(":"), rest = Math.max(p.rest, run || 0);
        if (p.types.indexOf(type) < 0 || p.log.some(function (n) { return n.id === id || n.type === type && n.key === b.key && n.world === w.world && w.today - n.day < rest; })) return;
        out.push({ id: id, type: type, key: b.key, name: b.name, world: w.world, day: w.today, value: value, run: !!run });
      }
      if (b.lastKill != null && b.lastKill >= w.today - 2) add("seen", b.lastKill, b.lastKill);
      if (b.phase === "open") add("window", b.last, b.today);
      if (b.phase === "running") add("window", w.today - b.run.day, b.today, b.model.run[1]);   // on which day a run began is not certain: one notice for as long as it usually lasts
      if (b.today != null && b.today * 100 >= p.min) add("chance", b.last + "/" + p.min, b.today);
      if (b.date && b.date.wait === 0) add("calendar", b.date.from || b.date.day, b.date.day);   // an event of four weeks is one notice
    });
    return out;
  }

  /** The records as a table of text, for a file: days, or chances. */
  function csv(rows) { return rows.map(function (r) { return r.map(function (v) { v = v == null ? "" : String(v); return /[",\n]/.test(v) ? '"' + v.replace(/"/g, '""') + '"' : /^[=+\-@]/.test(v) && isNaN(v) ? "'" + v : v; }).join(","); }).join("\r\n") + "\r\n"; }

  return { archived: archived, maps: maps, peak: peak, PREDICTED: PREDICTED, DATED: DATED, SORTS: SORTS, VIEWS: VIEWS, SPANS: SPANS, TYPES: TYPES, norm: norm, slug: slug, world: world, settle: settle, again: again, kin: kin, fill: fill, wait: wait, chance: chance, groups: groups, great: great, firstPast: firstPast, past: past, pastOf: pastOf, choices: choices, address: address, period: period, pick: pick, worth: worth, picks: picks, prefs: prefs, notices: notices, csv: csv };
});

(function () {
  "use strict";
  if (typeof window === "undefined" || !window.TF || !window.TFStats || !window.TFBossRules) return;
  var S = window.TFStats, D = window.TFData, E = window.TFBossEngine, R = window.TFBossRules, FL = window.TFFollow, files = Object.create(null), worlds = Object.create(null), KEY = "tf-boss-alerts";
  /** One published file, kept for the page. A file that is not there: kind "notfound". */
  function file(name) {
    var cfg = window.TF.site.bossData;
    if (!cfg) return Promise.reject(S.ApiError("unconfigured"));
    if (!files[name]) files[name] = fetch(cfg.base + name.split("/").map(encodeURIComponent).join("/") + "?v=" + cfg.v).then(function (r) { if (!r.ok) throw S.ApiError(r.status === 404 ? "notfound" : "server", r.status); return r.json(); },
      function () { throw S.ApiError("network"); }).catch(function (e) { delete files[name]; throw e; });
    return files[name];
  }
  /** What `promise` brings, or `other` when that takes longer than `ms`: nobody should look at an empty page for something the page can do without. */
  function soon(promise, ms, other) { return Promise.race([promise, new Promise(function (done) { setTimeout(function () { done(other); }, ms); })]); }
  /** Tibia's newest list of a world, or null: the page then says up to which day its own records go. */
  function live(name) {
    return D.get("killstatistics", [name]).then(function (r) {
      var rows = Object.create(null), at = typeof r.dataAt === "number" ? r.dataAt : r.fetchedAt;
      (r.data.killstatistics.entries || []).forEach(function (e) { rows[R.norm(e.race)] = { day: e.last_day_killed + e.last_day_players_killed, week: e.last_week_killed + e.last_week_players_killed }; });
      return Object.keys(rows).length ? { newest: E.dayAt(at - 20 * 60000) - 1, rows: rows } : null;   // Tibia.com changes the list shortly after three, not at three
    }, function () { return null; });
  }
  var ARCHIVE = "https://raw.githubusercontent.com/tibiamaps/tibia-kill-stats/main/data/", MOST = 21;
  /** The lists of the days nobody told us yet, from TibiaMaps' archive (one small file a day, named after the morning it was read). A day that cannot be read stays unknown. */
  function between(w) {
    var days = [], out = { days: [], records: {} }, d;
    for (d = w.asOf - 1; d > w.fileTo && days.length < MOST; d--) days.push(d);
    function next() {
      var day = days.shift();
      if (day == null) return Promise.resolve();
      return fetch(ARCHIVE + S.enc(w.world.toLowerCase()) + "/" + E.toIso(day + 1) + ".json").then(function (r) { if (!r.ok) throw 0; return r.json(); }).then(function (j) {
        var list = j.killstatistics.entries;
        day = R.archived(day, (j.information || {}).timestamp);
        if (!list.length || day <= w.fileTo || out.days.indexOf(E.toIso(day)) >= 0) return;
        out.days.push(E.toIso(day));
        list.forEach(function (e) { if (e.last_day_killed + e.last_day_players_killed > 0) (out.records[e.race] = out.records[e.race] || []).push([E.toIso(day), e.last_day_killed, e.last_day_players_killed]); });
      }).catch(function () { /* stays unknown */ }).then(next);
    }
    return Promise.all([next(), next(), next(), next()]).then(function () { return out; });
  }
  /** What was said on the days of the test, for looking back; null when there is no file for the world. */
  function said(name) { return file("said/" + name + ".json").catch(function () { return null; }); }
  function load(name) {
    if (!worlds[name]) worlds[name] = file("models.json").then(function (m) {
      if (m.names.indexOf(name) < 0) throw S.ApiError("notfound", 404);   // a world that does not exist is not asked for
      return Promise.all([m, file("worlds/" + name + ".json"), soon(live(name), 6000, null)]);
    }).then(function (a) { var w = R.world(a[0], a[1], a[2], Date.now()); w.version = a[0].version; w.models = a[0]; return w; })
      // The days between the file and the newest list: one request for all of them once the tracker offers it (registry.json tracker.bossDays), else TibiaMaps' list of each day.
      .then(function (w) {
        if (w.asOf - w.fileTo < 3) return w;
        return ((window.TF.site.tracker || {}).bossDays ? S.api("bosses/days?days=90&world=" + S.enc(w.world)).then(function (j) { return j.data; }, function () { return between(w); }) : between(w)).then(function (a) { return R.fill(w, a); });
      })
      .catch(function (e) { delete worlds[name]; throw e; });
    return worlds[name];
  }
  /** The days of one boss that neither the file nor the newest list tells, from the tracker (S.api() has put its days right). Resolves to the boss. */
  function complete(w, b) {
    if (!b.open || !S.available()) return Promise.resolve(b);
    return S.api("killstats/creatures/" + S.enc(b.race) + "?period=90d&world=" + S.enc(w.world)).then(function (j) {
      var have = Object.create(null), all = true;
      (j.data.series || []).forEach(function (x) { if (x.killed != null) have[E.toDay(x.day)] = x.killed + (x.players_killed || 0); });
      for (var d = w.fileTo + 1; d <= w.asOf; d++) {
        if (have[d] > 0 && b.days.indexOf(d) < 0) b.days.push(d);
        if (have[d] == null && d < w.asOf) all = false;
      }
      b.days.sort(function (x, y) { return x - y; });
      if (all) b.open = false;
      return R.again(w, b);
    }, function () { return b; });
  }
  function read() { try { return R.prefs(localStorage.getItem(KEY)); } catch (e) { return R.prefs(""); } }
  function write(p) { try { localStorage.setItem(KEY, JSON.stringify(p)); return true; } catch (e) { return false; } }
  function mine(b) { return !!FL && FL.has({ kind: "creature", name: b.name }); }
  /** New notices of a world; they are remembered at once, so a second tab or visit does not tell them again. */
  function check(w) {
    var p = read(), fresh = R.notices(w, p, mine);
    if (fresh.length) { p.log = fresh.concat(p.log).slice(0, 50); write(p); }
    return fresh;
  }
  window.TFBossData = { soon: soon, file: file, load: load, said: said, forget: function (name) { delete worlds[name]; }, complete: complete, mine: mine, prefs: read, savePrefs: write, check: check };
})();
