/*
 * The comparisons behind the home page and the statistics pages: which region, world, creature or period stands out, and
 * whether the recorded data is enough to say so. Pure functions without any request or text; the pages word the results.
 *
 * Rules every comparison follows:
 *   - a missing value is missing, never zero, and a comparison without enough data is null or left out;
 *   - a change is measured against what is normal for the same data: the same hour on earlier days (usualForHour), or what
 *     the typical world or creature did in the same days (worldShifts, killShifts), so a holiday week that lifts every
 *     world is not reported 90 times;
 *   - small numbers are left out, because a world with 10 players doubles easily.
 *
 * Works in the browser (window.TFInsights) and in Node for the unit tests (module.exports).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TFInsights = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var HOUR = 3600000, DAY = 86400000;
  var LIMITS = {
    usualDays: 28,          // how far back "usual" looks
    usualMinDays: 7,        // days with this hour needed before anything is called usual
    fullCheck: 0.9,         // share of the worlds an hour must cover to count
    minAverage: 50,         // players a world needs on average before its percentage means something
    minWorlds: 20,          // worlds needed to know what the typical world did
    shiftZ: 3.5,            // distance from the typical world, in robust standard deviations
    shiftGap: 10,           // ... and at least this many percentage points
    minKills: 10000,        // kills a day (one of the two weeks) before a creature's change is listed
    killGap: 25             // percentage points beyond the change of all kills together
  };

  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function round1(v) { return Math.round(v * 10) / 10; }
  /** The value a share q (0..1) of the list lies below; linear between two values. */
  function quantile(list, q) {
    var s = list.filter(isNum).sort(function (a, b) { return a - b; });
    if (!s.length) return null;
    var p = (s.length - 1) * q, i = Math.floor(p);
    return i + 1 < s.length ? s[i] + (s[i + 1] - s[i]) * (p - i) : s[i];
  }
  function median(list) { return quantile(list, 0.5); }

  // ---------------------------------------------------------------- worlds right now (TibiaData "worlds")
  /** Players per region: [{region, players, worlds, share, busiest}], largest first. */
  function regions(worlds) {
    var by = {}, total = 0;
    (worlds || []).forEach(function (w) {
      if (!w || !w.location) return;
      var r = by[w.location] || (by[w.location] = { region: w.location, players: 0, worlds: 0, share: 0, busiest: null, top: 0 });
      var n = isNum(w.players_online) ? w.players_online : 0;
      r.worlds++; r.players += n; total += n;
      if (n > r.top) { r.top = n; r.busiest = w.name; }
    });
    return Object.keys(by).map(function (k) {
      var r = by[k];
      return { region: r.region, players: r.players, worlds: r.worlds, share: total ? r.players / total : 0, busiest: r.busiest };
    }).sort(function (a, b) { return b.players - a.players || (a.region < b.region ? -1 : 1); });
  }

  /** The most and least populated world that is online: {most, least}; null when none is. */
  function extremes(worlds) {
    var on = (worlds || []).filter(function (w) { return w && w.status !== "offline" && isNum(w.players_online); })
      .sort(function (a, b) { return b.players_online - a.players_online || (a.name < b.name ? -1 : 1); });
    return on.length ? { most: on[0], least: on[on.length - 1] } : null;
  }

  // ---------------------------------------------------------------- now against the same hour of earlier days
  /**
   * What is normal at the hour of nowMs: {median, lo, hi, days} over the last 28 days, lo..hi holding the middle 80% of them.
   * points: [[iso hour, players, worlds covered], ...]; an hour that covers under 90% of worldsMax is a partial check and is
   * left out. null with fewer than 7 such days.
   */
  function usualForHour(points, worldsMax, nowMs) {
    var hour = Math.floor(nowMs / HOUR) * HOUR, vals = [];
    (points || []).forEach(function (p) {
      var ms = Date.parse(p[0]), age = hour - ms;
      if (!isNum(p[1]) || !(age > 0) || age > LIMITS.usualDays * DAY || age % DAY !== 0) return;
      if (worldsMax && isNum(p[2]) && p[2] < LIMITS.fullCheck * worldsMax) return;
      vals.push(p[1]);
    });
    if (vals.length < LIMITS.usualMinDays) return null;
    return { median: median(vals), lo: quantile(vals, 0.1), hi: quantile(vals, 0.9), days: vals.length };
  }
  /** {level: "above" | "below" | "usual", pct}: above and below only outside the normal spread. */
  function againstUsual(value, usual) {
    if (!isNum(value) || !usual || !(usual.median > 0)) return null;
    return { level: value > usual.hi ? "above" : value < usual.lo ? "below" : "usual", pct: Math.round((value - usual.median) / usual.median * 100) };
  }

  // ---------------------------------------------------------------- worlds against the period before (tracker "population")
  function comparable(worlds, minAverage) {
    var min = minAverage == null ? LIMITS.minAverage : minAverage;
    return (worlds || []).filter(function (w) {
      return w && isNum(w.change) && isNum(w.average) && w.average >= min && w.reliability !== "insufficient" && w.reliability !== "none";
    });
  }
  /** What the typical world did: {median, spread, worlds}; null with fewer than 20 comparable worlds. */
  function typicalChange(worlds) {
    var v = comparable(worlds).map(function (w) { return w.change; });
    if (v.length < LIMITS.minWorlds) return null;
    var m = median(v);
    return { median: round1(m), spread: 1.4826 * median(v.map(function (x) { return Math.abs(x - m); })), worlds: v.length };
  }
  /** Worlds whose change is out of line with the typical world's: [{name, change, average, previous, direction, gap}]. */
  function worldShifts(worlds) {
    var typ = typicalChange(worlds);
    if (!typ) return [];
    return comparable(worlds).map(function (w) {
      return { name: w.name, change: w.change, average: w.average, previous: w.previous_average, direction: w.change > typ.median ? "up" : "down", gap: round1(w.change - typ.median) };
    }).filter(function (x) { return Math.abs(x.gap) >= Math.max(LIMITS.shiftGap, LIMITS.shiftZ * typ.spread); })
      .sort(function (a, b) { return Math.abs(b.gap) - Math.abs(a.gap); });
  }
  /** The n largest rises and falls (a ranking, not a finding): {up: [...], down: [...], least: [...]}. When every world moved the
   *  same way, one side is empty and least holds the n worlds that moved the least (those not already listed). */
  function worldMovers(worlds, n) {
    var list = comparable(worlds).slice().sort(function (a, b) { return b.change - a.change || (a.name < b.name ? -1 : 1); });
    var up = list.filter(function (w) { return w.change > 0; }).slice(0, n), down = list.filter(function (w) { return w.change < 0; }).reverse().slice(0, n);
    var side = up.length ? up : down, least = up.length && down.length ? [] : (up.length ? list.slice().reverse() : list).filter(function (w) { return side.indexOf(w) < 0; }).slice(0, n);
    return { up: up, down: down, least: least };
  }

  // ---------------------------------------------------------------- kill statistics, week against week (tracker "killstats")
  /** Kills of all creatures together, average per reported day of the two windows [from, to] of a trends answer: {recent, base, pct}. */
  function killTotals(days, windows) {
    function avg(w) {
      var v = (days || []).filter(function (d) { return w && d.day >= w[0] && d.day <= w[1] && isNum(d.killed); }).map(function (d) { return d.killed; });
      return v.length ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null;
    }
    var a = windows ? avg(windows.recent) : null, b = windows ? avg(windows.base) : null;
    return a == null || !b ? null : { recent: Math.round(a), base: Math.round(b), pct: round1((a - b) / b * 100) };
  }
  /**
   * Creatures whose kills changed far more than all kills together (overallPct): [{race, kind, recent, base, pct}] with kind
   * "new" (none the week before), "up", "gone" (none this week) or "down"; rises first.
   */
  function killShifts(trends, overallPct) {
    var all = isNum(overallPct) ? overallPct : 0;
    function pick(list, up) {
      return (list || []).filter(function (r) { return r && Math.max(r.recent_avg, r.base_avg) >= LIMITS.minKills; }).map(function (r) {
        var pct = r.base_avg > 0 ? round1((r.recent_avg - r.base_avg) / r.base_avg * 100) : null;
        return { race: r.race, kind: r.base_avg > 0 ? (r.recent_avg > 0 ? (up ? "up" : "down") : "gone") : "new", recent: r.recent_avg, base: r.base_avg, pct: pct };
      }).filter(function (x) { return x.pct == null || (up ? x.pct - all >= LIMITS.killGap : all - x.pct >= LIMITS.killGap); })
        .sort(function (a, b) {
          var whole = (b.kind === "new" || b.kind === "gone") - (a.kind === "new" || a.kind === "gone");
          return whole || Math.abs(b.recent - b.base) - Math.abs(a.recent - a.base) || (a.race < b.race ? -1 : 1);
        });
    }
    return trends ? pick(trends.rising, true).concat(pick(trends.falling, false)) : [];
  }

  /** Daily values (null: not recorded), oldest first: the average of the last n days against the n days before, {recent, base, pct};
   *  null when either window has fewer than 5 of 7 days recorded. pct is null when the base is 0. */
  function recentChange(values, n) {
    if (!values || values.length < 2 * n) return null;
    function avg(list) { var v = list.filter(isNum); return v.length >= n * 5 / 7 ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null; }
    var recent = avg(values.slice(-n)), base = avg(values.slice(-2 * n, -n));
    return recent == null || base == null ? null : { recent: round1(recent), base: round1(base), pct: base ? round1((recent - base) / base * 100) : null };
  }

  /** Players of an online list by vocation (promoted or not): [{key: "knights", players}], largest first; "none" without a vocation. */
  function vocations(players) {
    var by = {};
    (players || []).forEach(function (p) {
      var m = /(knight|paladin|sorcerer|druid|monk)/i.exec(p && p.vocation || ""), k = m ? m[1].toLowerCase() + "s" : "none";
      by[k] = (by[k] || 0) + 1;
    });
    return Object.keys(by).map(function (k) { return { key: k, players: by[k] }; }).sort(function (a, b) { return b.players - a.players || (a.key < b.key ? -1 : 1); });
  }
  /** Days online in a row over [{known, online}] (oldest first). An unrecorded day ends a streak, except the last two: today is
   *  still running, and just after midnight UTC the Tibia day before it is not collected either. */
  function streaks(days) {
    var run = 0, longest = 0, current = 0, i = days.length - 1;
    days.forEach(function (x) { run = x.known && x.online ? run + 1 : 0; if (run > longest) longest = run; });
    while (i >= 0 && i >= days.length - 2 && !days[i].known) i--;
    for (; i >= 0 && days[i].known && days[i].online; i--) current++;
    return { current: current, longest: longest };
  }

  // ---------------------------------------------------------------- confirmed changes on the world pages (tracker "world-changes")
  /** New all-time player records since sinceMs, one entry per world: {world, from (the record before), to, at}; newest first. */
  function recordsBroken(changes, sinceMs) {
    var by = {}, out = [];
    (changes || []).forEach(function (c) {
      if (!c || c.field !== "record" || c.initial || !c.old_value || !c.new_value || !(Date.parse(c.at) >= sinceMs)) return;
      if (!isNum(c.old_value.players) || !isNum(c.new_value.players)) return;
      var x = by[c.world];
      if (!x) { x = by[c.world] = { world: c.world, from: c.old_value.players, to: c.new_value.players, at: c.at }; out.push(x); return; }
      x.from = Math.min(x.from, c.old_value.players);
      if (c.new_value.players > x.to) { x.to = c.new_value.players; x.at = c.at; }
    });
    return out.sort(function (a, b) { return a.at < b.at ? 1 : -1; });
  }

  // ---------------------------------------------------------------- periods
  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  /**
   * The Tibia days a ranking period covers: {from, to, complete, last?}. key: "2026-12-23", "2026-W52" (ISO week) or "2026-12".
   * computedAt: when the ranking was made; a period that was still running then is not complete, and last is its newest whole
   * day (a Tibia day ends at server save, 10:00 Berlin time).
   */
  function periodSpan(type, key, computedAt) {
    var from, to, m;
    if (type === "day" && /^\d{4}-\d{2}-\d{2}$/.test(key || "")) from = to = Date.parse(key + "T00:00:00Z");
    else if (type === "week" && (m = /^(\d{4})-W(\d{2})$/.exec(key || ""))) {
      var jan4 = Date.UTC(+m[1], 0, 4), monday = jan4 - ((new Date(jan4).getUTCDay() + 6) % 7) * DAY;
      from = monday + (+m[2] - 1) * 7 * DAY; to = from + 6 * DAY;
    } else if (type === "month" && (m = /^(\d{4})-(\d{2})$/.exec(key || ""))) { from = Date.UTC(+m[1], +m[2] - 1, 1); to = Date.UTC(+m[1], +m[2], 0); }
    if (!isNum(from) || !isNum(to)) return null;
    var out = { from: iso(from), to: iso(to), complete: false }, made = Date.parse(computedAt || "");
    if (isNum(made)) {
      var last = iso(Math.floor((made - 8 * HOUR) / DAY) * DAY - DAY);   // server save is 08:00 or 09:00 UTC
      out.complete = last >= out.to;
      if (!out.complete && last >= out.from) out.last = last;
    }
    return out;
  }

  var PERIOD_DAYS = { "24h": 1, "7d": 7, "30d": 30, "90d": 90, "180d": 180, "365d": 365 };
  /** The time range presets worth offering: those shorter than the record, "all" (without one in the list, the shortest preset
   *  that covers the record), and the one that is chosen. */
  function usefulPeriods(list, recordedSince, nowMs, chosen) {
    var since = Date.parse(recordedSince || "");
    if (!isNum(since)) return list.slice();
    var days = (nowMs - since) / DAY;
    var whole = list.indexOf("all") < 0 ? list.filter(function (p) { return PERIOD_DAYS[p] >= days; })[0] : null;
    return list.filter(function (p) { return p === chosen || p === whole || !PERIOD_DAYS[p] || PERIOD_DAYS[p] < days; });
  }

  return { LIMITS: LIMITS, median: median, quantile: quantile, regions: regions, extremes: extremes, usualForHour: usualForHour, againstUsual: againstUsual,
    typicalChange: typicalChange, worldShifts: worldShifts, worldMovers: worldMovers, killTotals: killTotals, killShifts: killShifts, recentChange: recentChange, vocations: vocations, streaks: streaks,
    recordsBroken: recordsBroken, periodSpan: periodSpan, usefulPeriods: usefulPeriods };
});
