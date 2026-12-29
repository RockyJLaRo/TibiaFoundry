/*
 * The Boss Tracker's calculations: from the days a boss was recorded on a world to the chance that it is recorded on a coming day.
 * Pure functions without texts, network or page. docs/32_Boss_Tracker.md has the method in words; tools/boss-tracker/ makes the models;
 * tools/boss-tracker/engine.py is the same calculation, and both have to give the numbers of tools/boss-tracker/golden.json
 * (tests/unit/boss-engine.test.mjs, tools/boss-tracker/tests).
 *
 * Days are whole numbers (days since 1970-01-01). A day is the day Tibia's kill statistics count: from about 03:00 to 03:00 in Berlin.
 * "Recorded" means: killed at least once, or it killed a player. A boss nobody met leaves no record.
 *
 * Models (one per boss, from the records of all worlds):
 *   clock   a raid boss of one place: it comes again some days after it came last, whether anyone met it or not. s[a-1]: the chance that it comes on the a-th
 *           day after it came last; q[m]: the chance that this is recorded in state m (none missed since the last record, 1, 2, 3, about 4-5, 6-9, 10-17, more); e: a second record on the day after a record
 *           (the same visit). The only model that can tell "it comes" from "it is recorded", and how likely it already came unseen.
 *   hazard  one spawn place that comes back a number of days after the last time: h[a-1] is the chance of a record on the a-th day after the
 *           last one when there was none since. Beyond the list the last value counts.
 *   rate    the chance is the same every day (nothing in the records depends on the time since the last one): p.
 *   cycle   a world change: it runs for some days, then rests, and all its bosses together show which it is. end[d]: the chance that day d of a run is its last; go[a]: that it
 *           starts after a days of rest; show[d], idle: the chance that a boss is recorded on day d of a run, or while it rests.
 *   pair    a boss with two raids: one it shares with another boss (host; share: how often it is recorded when the host is), and one of its own with a clock or a table.
 *   places  two places with a clock each, and alike: s[a-1]: the chance that it comes to a place on the a-th day after it came there last; q: the chance that this is recorded. The
 *           lists do not say which place it was.
 *   kernel  several independent places: every record raises the chance k days later by phi[k-1], on top of mu.
 * A world's factor r (its records against the expected ones) turns a chance p into 1-(1-p)^r; in the clock model it raises or lowers q, the less the longer a boss has been missing.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); return; }
  root.TFBossEngine = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var DAY = 86400000, HORIZON = 400, TOP = 0.985;   // TOP: no world notices everything
  var STAY = [0, 0, 0, 0, 0.5, 0.75, 0.875];   // clock model: the chance that one more missed appearance leaves the state as it is; the last state always holds
  var PULL = [1, 1, 1, 0.8, 0.7, 0.6, 0.5, 0.5];      // and how much of a world's factor counts in each state: that a boss has been missing for long says already that the world is quiet

  // ---------------------------------------------------------------- days
  function toDay(iso) { return Math.round(Date.parse(iso + "T00:00:00Z") / DAY); }
  function toIso(day) { return new Date(day * DAY).toISOString().slice(0, 10); }
  var berlin = null;
  /** The day the kill statistics count at a moment: Berlin's date three hours earlier on the clock. */
  function dayAt(ms) {
    if (!berlin) berlin = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Berlin", year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", hourCycle: "h23" });
    var p = {};
    berlin.formatToParts(new Date(ms)).forEach(function (x) { p[x.type] = x.value; });
    return toDay(p.year + "-" + p.month + "-" + p.day) - (+p.hour < 3 ? 1 : 0);
  }

  // ---------------------------------------------------------------- one day's chance
  function withFactor(p, r) { return r === 1 || r == null ? p : 1 - Math.pow(1 - p, r); }
  function hazard(m, age, r) { return withFactor(m.h[Math.min(age, m.h.length) - 1], r); }

  /**
   * The clock model. The state is pi[m][a]: m tells how many appearances since the last record nobody noticed, a days since it came last. After a record it is certain.
   * next.comes and next.unseen belong to the day that was passed: the chance that it comes, recorded or not; the chance that it had already come since the last record.
   */
  function clock(m, past, asOf, r, gaps) {
    var K = m.s.length, M = m.q.length, W = K + 1, q = m.q.map(function (x, k) { return Math.min(TOP, x * Math.pow(r, PULL[k])); }), pi = new Float64Array(M * W), cont = 1, i = past.length - 1, day, none = q.map(function () { return 0; });
    /** One day further. noticed[k]: the part of the appearances in state k that cannot have been, because there was no record. */
    function go(noticed, open, p) {
      var out = new Float64Array(M * W), total = 0, k, a;
      for (k = 0; k < M; k++) {
        var come = 0;
        for (a = 1; a <= K; a++) {
          var x = pi[k * W + a];
          if (!x) continue;
          come += x * m.s[a - 1];
          if (a < K) out[k * W + a + 1] += x * (1 - m.s[a - 1]);
        }
        var stay = k === M - 1 ? 1 : STAY[k];
        come *= 1 - noticed[k];
        out[k * W + 1] += come * stay;
        if (stay < 1) out[(k + 1) * W + 1] += come * (1 - stay);
      }
      if (open) out[1] += p;
      else {
        for (a = 0; a < out.length; a++) total += out[a];
        if (total > 0) for (a = 0; a < out.length; a++) out[a] /= total;
      }
      pi = out;
    }
    // The last record that began a visit: records on two days in a row are one visit, a third day is a new one.
    while (i > 0 && past[i - 1] === past[i] - 1) i--;
    i += Math.floor((past.length - 1 - i) / 2) * 2;
    pi[1] = 1; day = past[i] + 1;
    // The way to the last list is the same for every question about today: it is kept with the model.
    var out = gaps || m.gaps || none, key = [past[i], past.length - i, asOf, r, out.length, out[out.length - 1]].join(), at = m.at;
    if (at && at.key === key) { pi = at.pi; cont = at.cont; }
    else {
      if (i < past.length - 1) { go(q.map(function () { return 1; }), false); day++; cont = 0; }
      for (; day <= asOf; day++) { go(out.indexOf(day) >= 0 ? none : q, false); cont = 0; }
      m.at = { key: key, pi: pi, cont: cont };
    }
    function next(open) {
      var p = 0, comes = 0, sure = 0, k, a;
      for (k = 0; k < M; k++) for (a = 1; a <= K; a++) { var x = pi[k * W + a] * m.s[a - 1]; comes += x; p += x * q[k]; if (!k) sure += pi[a]; }
      next.comes = comes; next.unseen = 1 - sure;
      var chance = p + cont * m.e * (1 - p);
      go(q, open, p); cont = open ? p : 0;
      return chance;
    }
    return next;
  }

  var LOOKBACK = 200, MOST = 0.9;   // a world change: what was longer ago tells nothing about today; nothing is that certain while it rests
  /** The state of a world change nobody has looked at. */
  function steady(keep, on) {
    if (!keep.steady) {
      var n = keep.end.length + keep.go.length, x = new Float64Array(n).fill(1 / n), i;
      for (i = 0; i < 600; i++) x = on(x);
      keep.steady = x;
    }
    return keep.steady;
  }
  /**
   * The cycle of a world change, as boss m.members[m.me] shows it. The state: day d of a run (first), or a days of rest. next.comes: the chance that it runs on the day that was passed;
   * next.day, next.rest: the likeliest day of the run, or of the rest.
   */
  function cycle(m, known, asOf, gaps) {
    var D = m.end.length, R = m.go.length, me = m.me, first = Infinity, missing = gaps || [], key = [asOf, missing.length], who = m.members.map(function (w, i) {
      var days = i === me ? known : w.of ? w.of.known : w.known, n = days.length, r = w.of ? w.of.r : w.r == null ? 1 : w.r;
      while (n && days[n - 1] > asOf) n--;
      if (n) first = Math.min(first, days[0]);
      var p = w.show.map(function (s) { return Math.min(TOP, s * r); }), idle = Math.min(MOST, w.idle * r);
      for (var a = 0; a < R; a++) p.push(idle);
      key.push(n, n ? days[n - 1] : 0, r);
      return { days: days, n: n, p: p };
    });
    if (first === Infinity) return null;
    function on(x) {
      var y = new Float64Array(D + R), d, a;
      for (d = 0; d < D; d++) { y[D] += x[d] * m.end[d]; y[Math.min(D - 1, d + 1)] += x[d] * (1 - m.end[d]); }
      for (a = 0; a < R; a++) { y[0] += x[D + a] * m.go[a]; y[D + Math.min(R - 1, a + 1)] += x[D + a] * (1 - m.go[a]); }
      return y;
    }
    /** The state once it is known whether a boss was recorded. */
    function given(x, p, hit) {
      var y = new Float64Array(D + R), total = 0, i;
      for (i = 0; i < y.length; i++) total += y[i] = x[i] * (hit ? p[i] : 1 - p[i]);
      for (i = 0; i < y.length; i++) y[i] /= total;
      return y;
    }
    /** A day with a list: what all bosses showed on it, at once. */
    function seen(x, day) {
      var y = Float64Array.from(x), total = 0, i, k;
      for (k = 0; k < who.length; k++) {
        var p = who[k].p, hit = !!who[k].on[day], idle = hit ? p[D] : 1 - p[D];
        for (i = 0; i < D; i++) y[i] *= hit ? p[i] : 1 - p[i];
        for (i = D; i < D + R; i++) y[i] *= idle;
      }
      for (i = 0; i < y.length; i++) total += y[i];
      for (i = 0; i < y.length; i++) y[i] /= total;
      return y;
    }
    // The way to the last list is the same for all bosses of the world change and every question about today: it is kept with what they share.
    var x, day, keep = m.shared || m;
    key = key.join();
    if (keep.at && keep.at.key === key) x = keep.at.x;
    else {
      x = steady(keep, on);
      who.forEach(function (w) { w.on = Object.create(null); for (var i = w.n - 1; i >= 0 && w.days[i] > asOf - LOOKBACK; i--) w.on[w.days[i]] = 1; });
      for (day = Math.max(first, asOf - LOOKBACK + 1); day <= asOf; day++) x = on(missing.indexOf(day) < 0 ? seen(x, day) : x);
      keep.at = { key: key, x: x };
    }
    function next(open) {
      var p = 0, run = 0, i, best = 0, rest = D;
      for (i = 0; i < D + R; i++) { p += x[i] * who[me].p[i]; if (i < D) { run += x[i]; if (x[i] > x[best]) best = i; } else if (x[i] > x[rest]) rest = i; }
      next.comes = run; next.unseen = null; next.day = best + 1; next.rest = rest - D + 1;
      x = on(open ? x : given(x, who[me].p, false));
      return p;
    }
    return next;
  }
  /**
   * Two places with a clock each. The state: the days since it came to either, the smaller first. next.comes: the chance that it comes to one of them at least.
   * fits[n]: how well it fits what is known of a day that it came to n places.
   */
  function places(m, known, asOf, r, gaps) {
    var K = m.s.length, W = K + 1, q = Math.min(TOP, m.q * r), n = known.length, missing = gaps || [], none = [1, 1 - q, (1 - q) * (1 - q)], any = [1, 1, 1], total, x, day;
    while (n && known[n - 1] > asOf) n--;
    if (!n) return null;
    function on(x, fits) {
      var y = new Float64Array(W * W), a, b;
      total = 0;
      function add(i, j, p) { total += p; y[i <= j ? i * W + j : j * W + i] += p; }
      for (a = 1; a <= K; a++) for (b = a; b <= K; b++) {
        var v = x[a * W + b], s = m.s[a - 1], z = m.s[b - 1], i = Math.min(K, a + 1), j = Math.min(K, b + 1);
        if (!v) continue;
        add(i, j, v * (1 - s) * (1 - z) * fits[0]); add(1, j, v * s * (1 - z) * fits[1]); add(i, 1, v * (1 - s) * z * fits[1]); add(1, 1, v * s * z * fits[2]);
      }
      for (a = 0; a < y.length; a++) y[a] /= total;
      return y;
    }
    if (!m.steady) {
      x = new Float64Array(W * W);
      for (var a = 1; a <= K; a++) for (var b = a; b <= K; b++) x[a * W + b] = 2 / (K * (K + 1));
      for (var i = 0; i < 400; i++) x = on(x, any);
      m.steady = x;
    }
    var key = [asOf, n, known[n - 1], r, missing.length].join(), set = Object.create(null);
    if (m.at && m.at.key === key) x = m.at.x;
    else {
      x = m.steady;
      for (var k = n - 1; k >= 0 && known[k] > asOf - LOOKBACK; k--) set[known[k]] = 1;
      for (day = Math.max(known[0], asOf - LOOKBACK + 1); day <= asOf; day++) x = on(x, missing.indexOf(day) >= 0 ? any : set[day] ? [0, q, 1 - none[2]] : none);
      m.at = { key: key, x: x };
    }
    function next(open) {
      on(x, [1, 0, 0]); next.comes = 1 - total; next.unseen = null;
      var y = on(x, none), p = 1 - total;
      x = open ? on(x, any) : y;
      return p;
    }
    return next;
  }
  /** A boss with two raids. On a day of the host's nobody can tell whether its own raid came as well: for its own clock that is a day without a list. */
  function pair(m, known, asOf, r, gaps) {
    var host = m.host.known.filter(function (d) { return d <= asOf; }), a = walk(m.host.model, host, asOf, m.host.r, gaps), b = walk(m.own, known.filter(function (d) { return host.indexOf(d) < 0; }), asOf, r, (gaps || []).concat(host));
    if (!a && !b) return null;
    function next(open) {
      var x = a ? a.next(open) : 0, y = b ? b.next(open) : 0;
      next.comes = 1 - (1 - (a ? a.next.comes : 0)) * (1 - (b ? b.next.comes == null ? y : b.next.comes : 0)); next.unseen = null;
      return 1 - (1 - m.share * x) * (1 - y);
    }
    return next;
  }

  /**
   * A walk over the days after the last list. known: the recorded days; asOf: the last day with a list; r: the world's factor.
   * next(true) goes one day further without knowing what happens on it, next(false) under the condition that nothing was recorded on it; both
   * return the chance of a record on the day that was passed (under the conditions so far).
   */
  function walk(m, known, asOf, r, gaps) {
    if (m.m === "rate") return { next: function () { return withFactor(m.p, r); } };
    if (m.m === "kernel") {
      var K = m.phi.length, x = [], set = Object.create(null);
      known.forEach(function (d) { set[d] = 1; });
      for (var k = 0; k < K; k++) x.push(set[asOf - k] ? 1 : 0);   // x[0]: the newest day
      return { next: function (open) {
        var s = m.mu;
        for (var k = 0; k < K; k++) s += m.phi[k] * x[k];
        var p = withFactor(Math.min(0.98, Math.max(0.0005, s)), r);
        x.unshift(open ? p : 0); x.pop();
        return p;
      } };
    }
    if (m.m === "cycle" || m.m === "pair" || m.m === "places") {
      var way = m.m === "cycle" ? cycle(m, known, asOf, gaps || m.gaps) : (m.m === "pair" ? pair : places)(m, known, asOf, r == null ? 1 : r, gaps || m.gaps);
      return way && { next: way };
    }
    if (m.m === "clock") {
      var past = known.filter(function (d) { return d <= asOf; }).sort(function (a, b) { return a - b; });
      return past.length ? { next: clock(m, past, asOf, r == null ? 1 : r, gaps) } : null;
    }
    var last = -1;
    known.forEach(function (d) { if (d <= asOf && d > last) last = d; });
    if (last < 0) return null;   // never recorded here: the time since the last one is unknown
    var ages = [[asOf + 1 - last, 1]];
    return { next: function (open) {
      var p = 0, all = 0, after = [];
      ages.forEach(function (a) { var h = hazard(m, a[0], r), q = a[1] * h; p += q; all += a[1]; after.push([a[0] + 1, a[1] - q]); });
      if (open) after.push([1, p]);
      ages = after.filter(function (a) { return a[1] > 1e-9; });
      return all > 0 ? p / all : 0;
    } };
  }

  /**
   * What the model says from `today` on. known: recorded days; asOf: the last day with a list (today - 1 when all is up to date).
   * Returns null when there is nothing to start from. days[i]: the chance of a record on the i-th day from today, whatever happens before it.
   */
  function forecast(m, known, asOf, today, r, n) {
    var w = walk(m, known, asOf, r), i, days = [];
    if (!w) return null;
    for (i = asOf + 1; i < today; i++) w.next(true);
    for (i = 0; i < n; i++) days.push(w.next(true));
    return days;
  }
  /** The chance of at least one record from day `from` to day `to` (both included, not before today). */
  function within(m, known, asOf, from, to, r) {
    var w = walk(m, known, asOf, r), none = 1, i;
    if (!w) return null;
    for (i = asOf + 1; i < from; i++) w.next(true);
    for (i = from; i <= to; i++) none *= 1 - w.next(false);
    return 1 - none;
  }
  /**
   * The wait for the next record, counted from today (0: today): the day by which the chance reaches 5 %, 50 % and 95 %, and the average.
   * A value the horizon of 400 days does not reach is null.
   */
  function wait(m, known, asOf, today, r) {
    var w = walk(m, known, asOf, r), out = { early: null, median: null, late: null, mean: null }, none = 1, sum = 0, i;
    if (!w) return null;
    for (i = asOf + 1; i < today; i++) w.next(true);
    for (i = 0; i < HORIZON; i++) {
      var p = w.next(false);
      sum += i * none * p;
      none *= 1 - p;
      if (out.early == null && none <= 0.95) out.early = i;
      if (out.median == null && none <= 0.5) out.median = i;
      if (out.late == null && none <= 0.05) out.late = i;
    }
    if (none < 0.001) out.mean = sum / (1 - none);
    return out;
  }
  /**
   * What only the models with a clock know, else null. comes: the chance that it comes today, whether or not anyone records it (cycle: that the world change runs today); unseen: that it came
   * since the last record and nobody noticed (clock); day, rest: the likeliest day of the run or of the rest (cycle); next: the same as comes for each of the n days from today on.
   */
  function hidden(m, known, asOf, today, r, n) {
    var w = ["clock", "cycle", "pair", "places"].indexOf(m.m) >= 0 ? walk(m, known, asOf, r) : null, i, out;
    if (!w) return null;
    for (i = asOf + 1; i < today; i++) w.next(true);
    w.next(true);
    out = { comes: w.next.comes, unseen: w.next.unseen, day: w.next.day, rest: w.next.rest, next: [w.next.comes] };
    for (i = 1; i < (n || 1); i++) { w.next(true); out.next.push(w.next.comes); }
    return out;
  }
  /** What was said before when the chance was like this one, and how often it happened: [said, happened, cases], or null when there were too few cases. */
  function track(m, p) {
    var best = null;
    (m.track || []).forEach(function (g) { if (!best || Math.abs(g[0] - p) < Math.abs(best[0] - p)) best = g; });
    return best && Math.abs(best[0] - p) <= Math.max(0.03, 0.35 * p) ? best : null;
  }

  // ---------------------------------------------------------------- words for numbers
  var LEVELS = [["high", 0.3], ["medium", 0.1], ["low", 0.02], ["tiny", 0]];
  function level(p) {
    if (p == null || isNaN(p)) return "unknown";
    for (var i = 0; i < LEVELS.length; i++) if (p >= LEVELS[i][1]) return LEVELS[i][0];
    return "tiny";
  }
  /**
   * Where a boss with a spawn window stands: "early" (too soon after the last record), "open" (inside the usual days), "late" (past them: it
   * probably came and nobody met it, so the rhythm is lost), "" for models without a window.
   */
  function phase(m, age) { return !m.w || age == null ? "" : age < m.w[0] ? "early" : age <= m.w[1] ? "open" : "late"; }
  /**
   * How much a chance can be relied on: 3 good, 2 fair, 1 weak. m.level is the boss's own standing in the test (tools/boss-tracker/fit.py standing()): 3 when at least 100 records were
   * tested and said and happened lay close together, 1 with fewer than 30 records. Not better than fair when it more likely than not already came unseen (nobody knows where its clock
   * stands) or a list is missing; weak when more than two are. The accuracy page shows how far off the chances of each level were.
   */
  function trust(m, unseen, behind) {
    var n = m.level || 1;
    if (behind > 2) return 1;
    return n === 3 && (unseen > 0.5 || behind > 0) ? 2 : n;
  }
  /** How much the time since the last record tells about the next one: "strong", "some", "none". m.rhythm: by how much (%) the test's error was smaller than with the same chance every day. */
  function rhythm(m) { return !m ? "" : m.rhythm >= 25 ? "strong" : m.rhythm >= 5 ? "some" : "none"; }

  // ---------------------------------------------------------------- the recorded days themselves
  /** Appearances: with merge, records on two days in a row are one appearance (the statistics change at 03:00, in the middle of its stay); a third day is a new one. */
  function visits(known, merge) {
    var out = [];
    known.forEach(function (d) {
      var v = out[out.length - 1];
      if (merge && v && v[0] === v[1] && d === v[1] + 1) v[1] = d; else out.push([d, d]);
    });
    return out;
  }
  function median(list) { var s = list.slice().sort(function (a, b) { return a - b; }), n = s.length; return n ? n % 2 ? s[(n - 1) / 2] : (s[n / 2 - 1] + s[n / 2]) / 2 : null; }
  /** Numbers about the recorded days from `from` to `asOf`. */
  function stats(known, from, asOf, merge) {
    var v = visits(known.filter(function (d) { return d >= from && d <= asOf; }), merge), gaps = [], n = v.length;
    for (var i = 1; i < n; i++) gaps.push(v[i][0] - v[i - 1][0]);
    function since(days) { return v.filter(function (x) { return x[1] > asOf - days; }).length; }
    var mean = gaps.length ? gaps.reduce(function (a, b) { return a + b; }, 0) / gaps.length : null, days = asOf - from + 1;
    return { count: n, gaps: gaps, last: n ? v[n - 1][1] : null, first: n ? v[0][0] : null, d7: since(7), d30: since(30), d90: since(90), d365: since(365), days: days,
      mean: mean, median: median(gaps), min: gaps.length ? Math.min.apply(null, gaps) : null, max: gaps.length ? Math.max.apply(null, gaps) : null,
      sd: gaps.length > 1 ? Math.sqrt(gaps.reduce(function (a, g) { return a + (g - mean) * (g - mean); }, 0) / (gaps.length - 1)) : null,
      perMonth: days >= 30 ? n / days * 30.44 : null };
  }

  // ---------------------------------------------------------------- bosses with a calendar
  /** The next days from `today` on whose day of the month is in `dates`, with the days until then. */
  /** The next day from `today` on whose day of the week (1: Monday) is in `days`. */
  function weekly(days, today) {
    for (var i = 0; i < 7; i++) if (days.indexOf((today + i + 3) % 7 + 1) >= 0) return { day: today + i, wait: i };   // 1970-01-01 was a Thursday
    return null;
  }
  /** An event on the same days every year, span: [[month, day], [month, day]] (it may reach over New Year). day: today while it runs, else its next first day; from, until: that whole event. */
  function yearly(span, today) {
    function at(year, x) { return toDay(year + "-" + ("0" + x[0]).slice(-2) + "-" + ("0" + x[1]).slice(-2)); }
    for (var y = +toIso(today).slice(0, 4) - 1; ; y++) {
      var from = at(y, span[0]), until = at(span[1][0] < span[0][0] ? y + 1 : y, span[1]);
      if (today <= until) return { day: Math.max(from, today), wait: Math.max(0, from - today), from: from, until: until };
    }
  }
  function monthly(dates, today) {
    for (var i = 0; i < 62; i++) if (dates.indexOf(+toIso(today + i).slice(8)) >= 0) return { day: today + i, wait: i };
    return null;
  }
  /**
   * Dream Courts: five bosses in turn, a new one at every server save. groups: for each of the five the recorded days, in the order of the
   * turn. A record of day d belongs to the boss of d (17 hours of it) or of the day before (7 hours). Returns the place in the turn on a
   * day, or null when the last ten days do not say it clearly.
   */
  function rotation(groups, asOf) {
    var score = [0, 0, 0, 0, 0], d, s, order;
    for (d = asOf - 9; d <= asOf; d++) groups.forEach(function (days, i) {
      if (days.indexOf(d) < 0) return;
      for (s = 0; s < 5; s++) { var j = (d + s) % 5; score[s] += Math.pow(0.93, asOf - d) * (j === i ? 1 : (j + 4) % 5 === i ? 0.45 : -1); }
    });
    order = [0, 1, 2, 3, 4].sort(function (a, b) { return score[b] - score[a]; });
    if (score[order[0]] <= 2 || score[order[0]] - score[order[1]] <= 1.5) return null;
    return function (day) { return (day + order[0]) % 5; };
  }

  // ---------------------------------------------------------------- the files of tools/boss-tracker
  /** "19226 6 7 14": the first recorded day, then the days to each next one. */
  function unpack(text) {
    var at = 0;
    return text ? text.split(" ").map(function (x) { return (at += +x); }) : [];
  }
  /** The numbers of a model file are whole ten-thousandths. */
  function model(raw, cycles) {
    function f(x) { return x / 10000; }
    var m = { m: raw.m, n: raw.n || 0 };
    if (raw.w) m.w = raw.w;
    m.level = raw.level || 1; m.rhythm = raw.rhythm || 0; m.track = raw.track || []; m.trend = raw.trend || 1;
    if (raw.m === "hazard") m.h = raw.h.map(f);
    if (raw.m === "rate") m.p = f(raw.p);
    if (raw.m === "clock") { m.s = raw.s.map(f); m.q = raw.q.map(f); m.e = f(raw.e); m.seen = raw.seen; }
    if (raw.m === "places") { m.s = raw.s.map(f); m.q = f(raw.q); m.places = raw.places; m.each = raw.each; }
    if (raw.m === "pair") { m.with = raw.with; m.share = f(raw.share); m.own = model(raw.own); }
    if (raw.m === "cycle") {
      var c = cycles[raw.of];
      if (!c.shared) Object.defineProperty(c, "shared", { value: { end: c.end, go: c.go } });   // one for all bosses of the world change; not a part of the file
      m.shared = c.shared; m.of = raw.of; m.run = raw.run; m.rest = raw.rest; m.end = c.end.map(f); m.go = c.go.map(f);
      m.members = Object.keys(c.who).map(function (k) { return { key: k, show: c.who[k].show.map(f), idle: f(c.who[k].idle), known: [], r: 1 }; });
    }
    if (raw.m === "kernel") { m.phi = raw.phi.map(f); m.mu = f(raw.mu); }
    return m;
  }
  /** Ties the model of boss `key` to the other bosses it depends on. get(key): {model, known, r}, kept as it is, so that later changes count. */
  function link(m, key, get) {
    if (m.m === "pair") m.host = get(m.with);
    if (m.m === "cycle") m.members.forEach(function (w, i) { if (w.key === key) m.me = i; w.of = get(w.key) || null; });
    return m;
  }
  /**
   * Brings a world's recorded days up to the newest list of Tibia.com. boss: {days, tail} with tail[i]: the kills on the i-th of the seven days up
   * to `to`; live: {day, week}: what the newest list, of the day `newest`, says about the last day and the last seven. Returns the days that are certain and
   * how often it was recorded on days that cannot be told apart (open: true).
   */
  function catchUp(boss, to, newest, live) {
    var days = boss.days.slice(), gap = newest - to, known = 0, rest, i;
    if (gap <= 0) return { days: days, open: false };
    for (i = 0; i < 7; i++) if (to - 6 + i > newest - 7) known += boss.tail && boss.tail[i] || 0;
    rest = live.week - live.day - known;
    if (gap === 2 && rest > 0) days.push(newest - 1);
    if (live.day > 0) days.push(newest);
    return { days: days, open: gap > 7 || gap > 2 && rest > 0 };
  }

  return { DAY: DAY, toDay: toDay, toIso: toIso, dayAt: dayAt, forecast: forecast, within: within, wait: wait, hidden: hidden, track: track, rhythm: rhythm, level: level, phase: phase, trust: trust, visits: visits, stats: stats, median: median,
    monthly: monthly, yearly: yearly, weekly: weekly, rotation: rotation, unpack: unpack, model: model, link: link, catchUp: catchUp };
});
