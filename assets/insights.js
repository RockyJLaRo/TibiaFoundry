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
    usualGap: 10,           // percent away from the usual value before it is called more or fewer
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
   * What is normal at the hour of nowMs: {median, lo, hi, days} over the last 28 days, lo..hi holding the middle half of them (a few
   * unusual days, such as an event week, do not widen it).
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
    return { median: median(vals), lo: quantile(vals, 0.25), hi: quantile(vals, 0.75), days: vals.length };
  }
  /** {level: "above" | "below" | "usual", pct, times, usual}: the value against the usual one (the median), as a percentage and as a
   *  multiple ("2.5 times the usual 5,700"). Above and below only outside the normal spread and at least 10% from the usual value. */
  function againstUsual(value, usual) {
    if (!isNum(value) || !usual || !(usual.median > 0)) return null;
    var pct = Math.round((value - usual.median) / usual.median * 100), far = Math.abs(pct) >= LIMITS.usualGap;
    return { level: far && value > usual.hi ? "above" : far && value < usual.lo ? "below" : "usual", pct: pct, times: round1(value / usual.median), usual: usual.median };
  }
  /** The latest check of every world added up: {sum, worlds, total, complete}. Only checks of the last 30 minutes count as now, and
   *  a sum that covers under 90% of the worlds is not the number of players online (complete: false). */
  function playersNow(worlds, nowMs) {
    var all = (worlds || []).filter(function (w) { return w && !w.retired; });
    var on = all.filter(function (w) { return w.latest && isNum(w.latest.online) && nowMs - Date.parse(w.latest.at) < 30 * 60000; });
    return { sum: on.reduce(function (s, w) { return s + w.latest.online; }, 0), worlds: on.length, total: all.length, complete: all.length > 0 && on.length >= LIMITS.fullCheck * all.length };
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

  /**
   * The auctions of a list of houses (rows with is: houseState()) as far as they are known now. A town's list counts as fresh when it is live or
   * under a day old. An old list can only say which of its auctions still run, never that there are no others: {towns, fresh, oldest (the
   * oldest reading), running, open (without a bid, fresh lists only)}. running is the whole number only when fresh === towns.
   */
  function auctionCount(rows, now) {
    var towns = {}, out = { towns: 0, fresh: 0, oldest: null, running: 0, open: 0 };
    (rows || []).forEach(function (x) {
      var at = Date.parse(x.as_of || ""), fresh = !!x.live || (isNum(at) && now - at <= DAY);
      towns[x.town] = towns[x.town] !== false && fresh;
      if (isNum(at) && (out.oldest == null || at < out.oldest)) out.oldest = at;
      if (x.is && x.is.state === "running") out.running++;
      if (fresh && x.is && x.is.state === "open") out.open++;
    });
    Object.keys(towns).forEach(function (k) { out.towns++; if (towns[k]) out.fresh++; });
    return out;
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

  /** The last day with a value, when it is at most three days before the end of the list; else -1. */
  function lastKnown(values) {
    for (var i = values.length - 1; i >= 0 && i >= values.length - 4; i--) if (isNum(values[i])) return i;
    return -1;
  }
  /** Daily standings (level, members), oldest first: what the last n days added against the n days before, {recent, base, diff, last}
   *  (last: the index of the newest recorded day, where the period ends). A missing day is replaced by the day before it only; null
   *  when one of the three standings is not known. */
  function gainAgainstBefore(values, n) {
    var L = values ? lastKnown(values) : -1, at = function (i) { return i < 0 ? null : isNum(values[i]) ? values[i] : i > 0 && isNum(values[i - 1]) ? values[i - 1] : null; };
    if (L < 0) return null;
    var a = values[L], b = at(L - n), c = at(L - 2 * n);
    return b == null || c == null ? null : { recent: a - b, base: b - c, diff: a - 2 * b + c, last: L };
  }
  /** Daily amounts (XP, kills), oldest first: the average day of the last n days against the n days before, {recent, base, diff, pct,
   *  last}; null when either period has fewer than 5 of 7 days recorded. */
  function averageAgainstBefore(values, n) {
    var L = values ? lastKnown(values) : -1, c = L < 0 ? null : recentChange(values.slice(0, L + 1), n);
    return c ? { recent: c.recent, base: c.base, diff: round1(c.recent - c.base), pct: c.pct, last: L } : null;
  }
  /** Hourly points [[iso hour, value], ...]: the average of the last n days against the n days before, like averageAgainstBefore; null
   *  when either period has under 5 of 7 of its hours. */
  function hoursAgainstBefore(points, n) {
    var list = (points || []).filter(function (p) { return isNum(p[1]); });
    if (!list.length) return null;
    var end = Date.parse(list[list.length - 1][0]) + HOUR, span = n * DAY;
    function avg(from, to) {
      var v = list.filter(function (p) { var ms = Date.parse(p[0]); return ms >= from && ms < to; }).map(function (p) { return p[1]; });
      return v.length >= n * 24 * 5 / 7 ? v.reduce(function (a, b) { return a + b; }, 0) / v.length : null;
    }
    var recent = avg(end - span, end), base = avg(end - 2 * span, end - span);
    return recent == null || base == null ? null : { recent: round1(recent), base: round1(base), diff: round1(recent - base), pct: base ? round1((recent - base) / base * 100) : null };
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

  // ---------------------------------------------------------------- house auctions
  var UNITS = { minute: 60000, hour: HOUR, day: DAY };
  /** "3 days" -> {ms, unit}; null for anything else. Tibia.com rounds down: "3 days" is three days and up to one more. */
  function timeLeftMs(text) {
    var m = /^\s*(\d+)\s+(day|hour|minute)s?\b/i.exec(text || "");
    return m ? { ms: +m[1] * UNITS[m[2].toLowerCase()], unit: UNITS[m[2].toLowerCase()] } : null;
  }
  /**
   * When an auction ends, from what a list said when it was read (asOf, timeLeft). Auctions end at a server save, so it is the first
   * one after the time that was certainly left (nextSave(ms) -> ms; two minutes of slack for the clocks). Without one in reach: the
   * latest moment the text allows. null when the list named no time.
   */
  function auctionEnd(asOf, timeLeft, nextSave) {
    var at = Date.parse(asOf || ""), left = timeLeftMs(timeLeft);
    if (!isNum(at) || !left) return null;
    var least = at + left.ms, save = nextSave ? nextSave(least - 2 * 60000) : null;
    return isNum(save) && save <= least + left.unit ? save : least + left.unit;
  }
  /**
   * What is known about a house now: {state, end}. "rented", "free", "running" (an auction whose end is ahead), "open" (up for auction
   * without a bid, so without an end), "ended" (the auction was over before now, and no list was read since) or "unknown".
   */
  function houseState(x, nowMs, nextSave) {
    if (!x || !x.status) return { state: "unknown", end: null };
    if (x.status !== "auctioned") return { state: x.status, end: null };
    var end = auctionEnd(x.as_of, x.time_left, nextSave);
    if (end == null) return { state: x.finished ? "ended" : x.current_bid > 0 ? "running" : "open", end: null };
    return { state: x.finished || end <= nowMs ? "ended" : "running", end: end };
  }
  /** TibiaData's list of a town as rows like the recorded ones; readAt: when it was read from Tibia.com (ISO). */
  function liveHouses(answer, town, readAt) {
    function rows(list, kind) {
      return (list || []).filter(function (x) { return x && x.house_id != null; }).map(function (x) {
        var a = x.auctioned && x.auction || {};
        return { house_id: x.house_id, name: x.name, town: town, kind: kind, size: isNum(x.size) ? x.size : null, rent: isNum(x.rent) ? x.rent : null,
          status: x.auctioned ? "auctioned" : x.rented ? "rented" : "free", current_bid: x.auctioned && isNum(a.current_bid) ? a.current_bid : null,
          time_left: a.time_left || null, finished: !!a.finished, owner: null, as_of: readAt, live: true };
      });
    }
    return rows(answer && answer.house_list, "house").concat(rows(answer && answer.guildhall_list, "guildhall"));
  }
  /** Recorded rows with the towns that were read live replaced: live = {town: rows}. Who rents a house is only in the record, so it is
   *  kept for a house that both show as rented. */
  function mergeHouses(recorded, live) {
    var owners = {}, out = (recorded || []).filter(function (x) {
      if (!live[x.town]) return true;
      if (x.status === "rented" && x.owner) owners[x.house_id] = x.owner;
      return false;
    });
    Object.keys(live).forEach(function (town) {
      live[town].forEach(function (x) { out.push(x.status === "rented" && owners[x.house_id] ? Object.assign({}, x, { owner: owners[x.house_id] }) : x); });
    });
    return out.sort(function (a, b) { return a.town < b.town ? -1 : a.town > b.town ? 1 : 0; });
  }
  /** When each town's list was read: [{town, at (the oldest reading of its houses), live, houses}], in the order of the rows. */
  function townReadings(rows) {
    var by = {}, out = [];
    (rows || []).forEach(function (x) {
      var r = by[x.town];
      if (!r) { r = by[x.town] = { town: x.town, at: x.as_of || null, live: !!x.live, houses: 0 }; out.push(r); }
      r.houses++;
      if (x.as_of && (!r.at || Date.parse(x.as_of) < Date.parse(r.at))) r.at = x.as_of;
    });
    return out;
  }
  /** Gold per square meter, whole from 10 on; null without a bid or a size. */
  function perSqm(bid, size) { var v = bid > 0 && size > 0 ? bid / size : null; return v == null ? null : v >= 10 ? Math.round(v) : round1(v); }
  /** Running auctions, the first to end first, then the highest bid: rows with end and per_sqm. */
  function runningAuctions(rows, nowMs, nextSave) {
    return (rows || []).map(function (x) { var s = houseState(x, nowMs, nextSave); return s.state === "running" ? Object.assign({}, x, { end: s.end, per_sqm: perSqm(x.current_bid, x.size) }) : null; })
      .filter(Boolean).sort(function (a, b) { return (a.end || Infinity) - (b.end || Infinity) || (b.current_bid || 0) - (a.current_bid || 0) || (a.name < b.name ? -1 : 1); });
  }

  // ---------------------------------------------------------------- deaths
  /** A list of recorded deaths in short: {n, pvp (a player took part), pve, from, to, highest (the death at the highest level), top
   *  (the creature named in most of them, each death once; null when none is named twice): {name, deaths}}. */
  function deathSummary(list) {
    var out = { n: 0, pvp: 0, pve: 0, from: null, to: null, highest: null, top: null }, by = {};
    (list || []).forEach(function (d) {
      if (!d) return;
      out.n++;
      if (d.by_player) out.pvp++; else out.pve++;
      if (!out.from || d.at < out.from) out.from = d.at;
      if (!out.to || d.at > out.to) out.to = d.at;
      if (isNum(d.level) && (!out.highest || d.level > out.highest.level)) out.highest = d;
      var seen = {};
      (d.killers || []).forEach(function (k) {
        var key = k && !k.player && k.name ? String(k.name).toLowerCase() : null;
        if (!key || seen[key]) return;
        seen[key] = 1;
        (by[key] = by[key] || { name: k.name, deaths: 0 }).deaths++;
      });
    });
    Object.keys(by).sort().forEach(function (k) { if (by[k].deaths > 1 && (!out.top || by[k].deaths > out.top.deaths)) out.top = by[k]; });
    return out;
  }

  // ---------------------------------------------------------------- the neighbours of a highscore place
  /** The pages of size rows that hold the places rank - k to rank + k. */
  function pagesAround(rank, k, size) {
    var a = Math.max(1, Math.ceil((rank - k) / size)), b = Math.max(a, Math.ceil((rank + k) / size)), out = [];
    for (var i = a; i <= b; i++) out.push(i);
    return out;
  }
  /** The row of a name with k rows above and below it, each with gap = its value minus the character's; null when it is not listed. */
  function neighbours(list, name, k) {
    var key = String(name || "").toLowerCase(), at = -1;
    (list || []).forEach(function (x, i) { if (at < 0 && x && String(x.name).toLowerCase() === key) at = i; });
    if (at < 0) return null;
    var mine = list[at].value;
    return list.slice(Math.max(0, at - k), at + k + 1).map(function (x) { return Object.assign({}, x, { me: x === list[at], gap: x.value - mine }); });
  }

  // ---------------------------------------------------------------- names that were probably meant
  /** Edits between two words: a letter added, left out, changed, or two neighbours swapped. */
  function distance(a, b) {
    var d = [], i, j;
    for (i = 0; i <= a.length; i++) d.push([i]);
    for (j = 1; j <= b.length; j++) d[0][j] = j;
    for (i = 1; i <= a.length; i++) for (j = 1; j <= b.length; j++) {
      d[i][j] = Math.min(d[i - 1][j] + 1, d[i][j - 1] + 1, d[i - 1][j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
    }
    return d[a.length][b.length];
  }
  /** The names of a list closest to what was typed, best first, at most n: the same letters in another case, names that begin with it,
   *  or names a few letters apart (a third of its length). */
  function nearNames(typed, list, n) {
    var q = String(typed || "").trim().toLowerCase();
    if (!q) return [];
    return (list || []).map(function (name) {
      var x = String(name).toLowerCase();
      return { name: name, d: x === q ? 0 : q.length > 1 && x.indexOf(q) === 0 ? 1 : distance(q, x) };
    }).filter(function (x) { return x.d <= Math.max(1, Math.floor(q.length / 3)); }).sort(function (a, b) { return a.d - b.d || (a.name < b.name ? -1 : 1); })
      .slice(0, n).map(function (x) { return x.name; });
  }

  // ---------------------------------------------------------------- where a creature is hunted
  /** The region a time zone lies in or is nearest to, or "" (any) when the zone says nothing. */
  function regionOf(zone) {
    zone = String(zone || "");
    if (/^(Europe|Africa|Arctic)\/|^Atlantic\/(Azores|Canary|Faroe|Madeira|Reykjavik)|^Asia\/(Jerusalem|Beirut|Istanbul|Nicosia|Amman|Tbilisi|Yerevan|Baku)/.test(zone)) return "europe";
    if (/^(Australia|Pacific\/(Auckland|Chatham|Fiji|Guam|Noumea|Port_Moresby))/.test(zone)) return "oceania";
    if (/^America\/(Sao_Paulo|Bahia|Fortaleza|Recife|Belem|Maceio|Manaus|Cuiaba|Campo_Grande|Porto_Velho|Rio_Branco|Boa_Vista|Araguaina|Santarem|Noronha|Argentina|Buenos_Aires|Santiago|Punta_Arenas|Montevideo|Asuncion|La_Paz|Lima|Bogota|Caracas|Guayaquil|Guyana|Paramaribo|Cayenne)/.test(zone)) return "southamerica";
    return /^America\/|^Pacific\/Honolulu/.test(zone) ? "northamerica" : "";
  }
  /** Worlds with fewer players than this on average say little: a single team changes the number. */
  var HUNT_MIN_PLAYERS = 20;
  /** Under one kill a day for each world in the list: nothing to compare. */
  function tooRare(latest) { return !latest || !latest.length || latest.reduce(function (n, r) { return n + (r.week_killed || 0); }, 0) / 7 < latest.length; }
  /**
   * Kills a day for every 100 players online, by world, the most first: [{world, region, players (average), perDay, per100}]. latest: the
   * newest list by world [{world, week_killed}] (Tibia's kills of 7 days), worlds: [{name, location, average, retired}] of the same week.
   * A world that is not in the list is left out, not counted as zero; missing names those. rare: less than one kill per world and day.
   */
  function huntedByWorld(latest, worlds) {
    var by = {}, sum = 0, missing = [], rows = [];
    (latest || []).forEach(function (r) { if (isNum(r.week_killed)) { by[r.world] = r.week_killed; sum += r.week_killed; } });
    var used = (worlds || []).filter(function (w) { return !w.retired && isNum(w.average) && w.average >= HUNT_MIN_PLAYERS; });
    used.forEach(function (w) {
      if (by[w.name] == null) { missing.push({ world: w.name, region: w.location }); return; }
      rows.push({ world: w.name, region: w.location, players: w.average, perDay: by[w.name] / 7, per100: by[w.name] / 7 / w.average * 100 });
    });
    rows.sort(function (a, b) { return b.per100 - a.per100 || (a.world < b.world ? -1 : 1); });
    return { rows: rows, missing: missing, rare: !used.length || sum / 7 < used.length };
  }

  // ---------------------------------------------------------------- many requests in small steps
  /**
   * worker(item) -> promise for every item, at most `width` at a time. opts: {ready() -> promise (asked before each start: waits while
   * the page is hidden), step(item, error, value) after each}. Returns {done, cancel()}: done resolves to true when all were worked
   * through and to false after cancel(); after it nothing new is started and no more steps are reported.
   */
  function inSteps(items, width, worker, opts) {
    var next = 0, stopped = false, finish, done = new Promise(function (resolve) { finish = resolve; }), o = opts || {}, left = items.length;
    function run() {
      if (stopped || next >= items.length) return;
      var item = items[next++];
      Promise.resolve(o.ready ? o.ready() : null).then(function () { if (!stopped) return worker(item); }).then(function (v) { end(item, null, v); }, function (e) { end(item, e); });
    }
    function end(item, error, value) {
      if (stopped) return;
      if (o.step) o.step(item, error, value);
      if (--left === 0) finish(true); else run();
    }
    if (!items.length) finish(true);
    for (var i = 0; i < Math.min(width, items.length); i++) run();
    return { done: done, cancel: function () { stopped = true; finish(false); } };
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

  return { LIMITS: LIMITS, median: median, quantile: quantile, regions: regions, extremes: extremes, usualForHour: usualForHour, againstUsual: againstUsual, playersNow: playersNow,
    typicalChange: typicalChange, worldShifts: worldShifts, worldMovers: worldMovers, killTotals: killTotals, killShifts: killShifts, recentChange: recentChange, vocations: vocations, streaks: streaks,
    gainAgainstBefore: gainAgainstBefore, averageAgainstBefore: averageAgainstBefore, hoursAgainstBefore: hoursAgainstBefore,
    auctionEnd: auctionEnd, houseState: houseState, liveHouses: liveHouses, mergeHouses: mergeHouses, townReadings: townReadings, perSqm: perSqm, runningAuctions: runningAuctions,
    deathSummary: deathSummary, pagesAround: pagesAround, neighbours: neighbours, nearNames: nearNames, inSteps: inSteps, auctionCount: auctionCount, regionOf: regionOf, huntedByWorld: huntedByWorld, tooRare: tooRare,
    recordsBroken: recordsBroken, periodSpan: periodSpan, usefulPeriods: usefulPeriods };
});
