/*
 * Compare page (tracker/compare/?kind=characters|worlds|guilds&a=&b=&c=&d=&period=7d|30d): two to four characters, worlds or
 * guilds side by side. The address holds the whole choice; its letters a-d belong to the entries (each letter has its color),
 * and their order in the address is the order of the columns, so an entry keeps its color when others are moved or removed.
 *
 * First part (window.TFCompare): pure functions without requests or elements, tested in tests/unit/compare.test.mjs - the
 * address, which record a name means, the days all entries have in common, what stands out and the sentences that say it.
 * Second part: the page itself, with the parts it shares with the other tracker pages (stats-core.js).
 *
 * Every comparison covers the same days for every entry: from the first to the last day that all of them have a record of.
 * What is not recorded is missing, never zero, and is named.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.TFCompare = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var KINDS = ["characters", "worlds", "guilds"], SLOTS = ["a", "b", "c", "d"], PERIODS = ["7d", "30d"];
  var VIEWS = { characters: [""], worlds: ["time", "hours"], guilds: ["members", "change"] };
  var DAY = 86400000;
  function isNum(v) { return typeof v === "number" && isFinite(v); }

  // ---------------------------------------------------------------- the choice and its address
  function tidy(s) { return String(s == null ? "" : s).replace(/[\u00a0\s]+/g, " ").trim().slice(0, 60); }
  function same(a, b) { return tidy(a).toLowerCase() === tidy(b).toLowerCase(); }
  function has(list, name) { return list.some(function (e) { return same(e.name, name); }); }
  /** The choice in an address: {kind, entries: [{slot, name}] in the order of the address, period, view, dropped: names given twice}. */
  function readChoice(query) {
    var kind = KINDS.indexOf(query.get("kind")) >= 0 ? query.get("kind") : "characters", entries = [], dropped = [];
    query.forEach(function (v, k) {
      var name = tidy(v);
      if (SLOTS.indexOf(k) < 0 || !name || entries.some(function (e) { return e.slot === k; })) return;
      if (has(entries, name)) dropped.push(name); else entries.push({ slot: k, name: name });
    });
    return { kind: kind, entries: entries, dropped: dropped, period: PERIODS.indexOf(query.get("period")) >= 0 ? query.get("period") : "30d",
      view: VIEWS[kind].indexOf(query.get("chart")) >= 0 ? query.get("chart") : VIEWS[kind][0] };
  }
  /** The address of a choice, without the defaults (30 days, the first chart). */
  function address(c) {
    var p = new URLSearchParams();
    p.set("kind", c.kind);
    c.entries.forEach(function (e) { p.set(e.slot, e.name); });
    if (c.period !== "30d") p.set("period", c.period);
    if (c.view && c.view !== VIEWS[c.kind][0]) p.set("chart", c.view);
    return "?" + p.toString();
  }
  function changed(c, part) { return { kind: part.kind || c.kind, entries: part.entries || c.entries, period: part.period || c.period, view: part.view || c.view, dropped: [] }; }
  /** The choice with one more name under the first free letter; null when four are chosen or the name is there already. */
  function withName(c, name) {
    name = tidy(name);
    var free = SLOTS.filter(function (s) { return !c.entries.some(function (e) { return e.slot === s; }); })[0];
    return !name || !free || has(c.entries, name) ? null : changed(c, { entries: c.entries.concat([{ slot: free, name: name }]) });
  }
  function without(c, slot) { return changed(c, { entries: c.entries.filter(function (e) { return e.slot !== slot; }) }); }
  /** The entry one place further to the front; it keeps its letter. */
  function moved(c, slot) {
    var list = c.entries.slice(), i = list.map(function (e) { return e.slot; }).indexOf(slot);
    if (i > 0) list.splice(i - 1, 0, list.splice(i, 1)[0]);
    return changed(c, { entries: list });
  }

  // ---------------------------------------------------------------- names and records
  /** Letters to change, add or leave out to get from a to b. */
  function distance(a, b) {
    var row = [], i, j;
    for (j = 0; j <= b.length; j++) row.push(j);
    for (i = 1; i <= a.length; i++) {
      var last = row[0];
      row[0] = i;
      for (j = 1; j <= b.length; j++) { var keep = row[j]; row[j] = Math.min(row[j] + 1, row[j - 1] + 1, last + (a[i - 1] === b[j - 1] ? 0 : 1)); last = keep; }
    }
    return row[b.length];
  }
  /** The names that a typed text can mean, best first: beginnings, then parts, then names with up to two wrong letters. */
  function near(names, typed, n) {
    var q = tidy(typed).toLowerCase();
    if (!q) return [];
    return names.map(function (name) {
      var x = name.toLowerCase(), at = x.indexOf(q), d = at < 0 && q.length > 3 ? distance(x, q) : 9;
      return { name: name, score: at === 0 ? 0 : at > 0 ? 1 : d <= 2 ? 1 + d : 9 };
    }).filter(function (x) { return x.score < 9; }).sort(function (a, b) { return a.score - b.score || (a.name < b.name ? -1 : 1); }).slice(0, n).map(function (x) { return x.name; });
  }
  /**
   * The character a name means in an answer of the tracker's search: who has the name now, else who had it last. several: more
   * than one record fits (the newest is taken); former: the name is an old one; near: names that begin like it.
   */
  function pickCharacter(answer, name) {
    var exact = ((answer && answer.exact) || []).filter(function (x) { return x && x.character && x.character.id; });
    var now = exact.filter(function (x) { return x.current; }), list = (now.length ? now : exact).slice().sort(function (a, b) { return String(b.from).localeCompare(String(a.from)); });
    var ids = {}, others = [];
    list.forEach(function (x) { ids[x.character.id] = true; });
    ((answer && answer.matches) || []).forEach(function (x) { var c = x && x.character; if (c && c.name && !same(c.name, name) && others.indexOf(c.name) < 0) others.push(c.name); });
    return { hit: list.length ? list[0].character : null, former: list.length > 0 && !list[0].current, several: Object.keys(ids).length > 1, near: others.slice(0, 5) };
  }
  /** The guild of exactly this name in a list, else the names that come close. */
  function pickGuild(list, name) {
    var hit = (list || []).filter(function (g) { return g && g.id && same(g.name, name); })[0] || null;
    return { hit: hit, former: false, several: false, near: hit ? [] : (list || []).map(function (g) { return g.name; }).slice(0, 5) };
  }

  // ---------------------------------------------------------------- the list of suggestions
  /** The suggestion [{name}] with exactly the typed name (capitals and spaces aside), or null: a beginning is not a choice. */
  function exact(list, typed) { return (list || []).filter(function (x) { return same(x.name, typed); })[0] || null; }
  /** The marked place in a list of n after an arrow key (by: 1 or -1); -1 is none, and both ends lead round to the other. */
  function step(active, n, by) { return !n ? -1 : active < 0 ? (by > 0 ? 0 : n - 1) : (active + by + n) % n; }

  // ---------------------------------------------------------------- days in common
  function shift(day, n) { return new Date(Date.parse(day + "T12:00:00Z") + n * DAY).toISOString().slice(0, 10); }
  function dayCount(from, to) { return Math.round((Date.parse(to + "T12:00:00Z") - Date.parse(from + "T12:00:00Z")) / DAY); }
  function daysFrom(from, to) { var out = []; for (var d = from; d <= to && out.length < 400; d = shift(d, 1)) out.push(d); return out; }
  /** Members of a guild on each day that has a complete list of them. */
  function memberDays(series) { var out = {}; (series || []).forEach(function (d) { if (isNum(d.members)) out[d.day] = d.members; }); return out; }
  /**
   * The stretch of at most n days that every record covers: {start, end, days, until (the newest day of any of them)}, or null.
   * maps: {day: value} per entry; entries with fewer than two values are left out (they cannot be compared).
   */
  function commonDays(maps, n) {
    var used = maps.filter(function (m) { return Object.keys(m).length > 1; });
    if (!used.length) return null;
    var until = used.reduce(function (x, m) { return Object.keys(m).reduce(function (a, b) { return b > a ? b : a; }, x); }, "");
    var both = daysFrom(shift(until, -n), until).filter(function (d) { return used.every(function (m) { return isNum(m[d]); }); });
    if (both.length < 2) return null;
    return { start: both[0], end: both[both.length - 1], days: dayCount(both[0], both[both.length - 1]), until: until };
  }
  /** What was gained between two days, the best single day and the days in between without a record of their own. */
  function xpGain(daily, bounds, span) {
    if (!span || !isNum(bounds[span.start]) || !isNum(bounds[span.end])) return null;
    var best = null, known = 0;
    (daily || []).forEach(function (d) {
      if (d.day < span.start || d.day >= span.end || !isNum(d.net_xp_change)) return;
      known++;
      if (d.net_xp_change > 0 && (!best || d.net_xp_change > best.value)) best = { day: d.day, value: d.net_xp_change };
    });
    return { gain: bounds[span.end] - bounds[span.start], best: best, missing: span.days - known };
  }
  /** The change since the start at each day from..to: 0 at the start, null where there is no record. */
  function since(map, start, to) { return daysFrom(start, to).map(function (d) { return isNum(map[d]) && isNum(map[start]) ? map[d] - map[start] : null; }); }
  /** Time seen online on the days from..to: {seconds, coverage: share of that time that was checked}; null without any check. */
  function onlineTime(activity, from, to) {
    var cover = {}, total = 0, seen = 0, days = daysFrom(from, to);
    ((activity && activity.coverage) || []).forEach(function (d) { if (isNum(d.roster_coverage)) cover[d.day] = d.roster_coverage; });
    ((activity && activity.days) || []).forEach(function (d) { if (d.day >= from && d.day <= to && isNum(d.online_min_s)) total += d.online_min_s; });
    days.forEach(function (d) { seen += cover[d] || 0; });
    return seen ? { seconds: total, coverage: seen / days.length } : null;
  }
  /** Kills of the newest n recorded days that every world has: {first, last, days, sums: [{killed, players}]}; null without any. */
  function killSums(lists, n) {
    var maps = lists.map(function (l) { var m = {}; (l || []).forEach(function (d) { if (isNum(d.day_killed)) m[d.period_day] = d; }); return m; });
    var used = maps.filter(function (m) { return Object.keys(m).length; });
    if (!used.length) return null;
    var days = Object.keys(used[0]).filter(function (d) { return used.every(function (m) { return m[d]; }); }).sort().slice(-n);
    if (!days.length) return null;
    return { first: days[0], last: days[days.length - 1], days: days.length, sums: maps.map(function (m) {
      if (!Object.keys(m).length) return null;
      return days.reduce(function (s, d) { return { killed: s.killed + m[d].day_killed, players: s.players + (m[d].day_players_killed || 0) }; }, { killed: 0, players: 0 });
    }) };
  }
  /** Checks or hourly averages [[iso, players], ...] as one value per hour without holes in the grid: {hour ms: average}. */
  function byHour(points) {
    var sum = {};
    (points || []).forEach(function (p) {
      if (!isNum(p[1])) return;
      var h = Math.floor(Date.parse(p[0]) / 3600000) * 3600000, s = sum[h] || (sum[h] = [0, 0]);
      s[0] += p[1]; s[1]++;
    });
    var out = {};
    Object.keys(sum).forEach(function (h) { out[h] = sum[h][0] / sum[h][1]; });
    return out;
  }
  /** The average of each calendar day of a time zone: {day: average}; a day with under 20 checked hours has none. */
  function dayAverages(hours, zone) {
    var f = new Intl.DateTimeFormat("en-CA", { timeZone: zone, year: "numeric", month: "2-digit", day: "2-digit" }), sum = {}, out = {};
    Object.keys(hours).forEach(function (h) { var d = f.format(new Date(+h)), s = sum[d] || (sum[d] = [0, 0]); s[0] += hours[h]; s[1]++; });
    Object.keys(sum).forEach(function (d) { if (sum[d][1] >= 20) out[d] = sum[d][0] / sum[d][1]; });
    return out;
  }

  // ---------------------------------------------------------------- what is better, and what cannot be judged
  function vocationBase(v) { return !v || v === "None" ? "" : String(v).split(" ").pop(); }
  /** The highscore lists that every character is in: [{category, items: [{rank, value}]}]; experience has its own rows. */
  function sharedLists(currents, order) {
    return order.filter(function (c) { return c !== "experience"; }).map(function (c) {
      return { category: c, items: currents.map(function (l) { return (l || []).filter(function (x) { return x.category === c; })[0] || null; }) };
    }).filter(function (x) { return x.items.length > 1 && x.items.every(Boolean); });
  }
  var SKILLS = ["magiclevel", "fistfighting", "clubfighting", "swordfighting", "axefighting", "distancefighting", "shielding"], UNCLEAR = ["goshnarstaint", "phosphorusrecord"];
  /** A skill says something about who is better only between characters of one vocation. */
  function judged(category, vocations) {
    if (UNCLEAR.indexOf(category) >= 0) return false;
    var base = vocations.map(vocationBase);
    return SKILLS.indexOf(category) < 0 || (!!base[0] && base.every(function (b) { return b === base[0]; }));
  }
  /** The places of the best value ("high" or "low"); none when a value is missing or all are the same. */
  function best(values, dir) {
    if (!dir || values.length < 2 || !values.every(isNum)) return [];
    var top = (dir === "low" ? Math.min : Math.max).apply(null, values), at = [];
    values.forEach(function (v, i) { if (v === top) at.push(i); });
    return at.length === values.length ? [] : at;
  }

  // ---------------------------------------------------------------- the sentences
  /** How a compares with the smaller b: {how: "same"} under 3%, {how: "pct", n} up to 50% more, else {how: "times", n}. */
  function ratio(a, b) {
    var r = a / b;
    if (r < 1.03) return { how: "same", n: 1 };
    if (r < 1.5) return { how: "pct", n: Math.round((r - 1) * 100) };
    return { how: "times", n: r < 10 ? Math.round(r * 10) / 10 : Math.round(r) };
  }
  function down(k) { return function (a, b) { return b[k] - a[k]; }; }
  function pair(key, list, k, type, args) {
    var r = ratio(list[0][k], list[1][k]), out = { key: key + "." + r.how, args: { a: list[0].name, b: list[1].name, va: [type, list[0][k]], vb: [type, list[1][k]] } };
    if (r.how === "times") out.args.times = ["times", r.n];
    if (r.how === "pct") out.args.pct = ["pct", r.n];
    Object.keys(args || {}).forEach(function (x) { out.args[x] = args[x]; });
    return out;
  }
  /**
   * The main differences as {key, args}; say() words them. An argument is a name or [format, value].
   * list: characters {name, xp, online (seconds)}, null for what is not known well enough; span: {first, last, days, min}.
   */
  function characterFindings(list, span) {
    var out = [], xs = list.filter(function (x) { return isNum(x.xp); }).sort(down("xp")), on = list.filter(function (x) { return isNum(x.online); }).sort(down("online")), leader = null;
    if (span && span.days >= span.min && xs.length > 1) {
      var dates = { from: ["date", span.first], to: ["date", span.last] };
      var a = xs[0], b = xs[1];
      if (a.xp <= 0 || (xs.length > 2 && b.xp <= 0)) out.push({ key: "xp.list", args: { from: dates.from, to: dates.to, list: ["netList", xs.map(function (x) { return [x.name, x.xp]; })] } });
      else if (xs.length > 2) out.push({ key: "xp.most", args: { a: a.name, b: b.name, va: ["compact", a.xp], vb: ["compact", b.xp], from: dates.from, to: dates.to } });
      else if (b.xp > 0) out.push(pair("xp", xs, "xp", "compact", dates));
      else out.push({ key: b.xp < 0 ? "xp.lost" : "xp.none", args: { a: a.name, b: b.name, va: ["compact", a.xp], vb: ["compact", -b.xp], from: dates.from, to: dates.to } });
      if (xs.length === 2 && a.xp > 0 && !/same$/.test(out[0].key)) leader = a.name;
    }
    if (span && on.length > 1 && on.length === list.length && on[0].online > 0) {
      if (on.length > 2) out.push({ key: "online.most", args: { a: on[0].name, va: ["hours", on[0].online], b: on[1].name, vb: ["hours", on[1].online] } });
      else {
        var gap = on[0].online - on[1].online, close = gap < Math.max(1800, on[0].online * 0.05), first = leader === on[1].name ? on[1] : on[0], other = first === on[0] ? on[1] : on[0];
        out.push({ key: "online." + (close ? "same" : !leader ? "longer" : leader === on[0].name ? "more" : "less"), args: { a: first.name, b: other.name, va: ["hours", first.online], vb: ["hours", other.online] } });
      }
    }
    return out;
  }
  /** Hours between two hours of the day, the short way round. */
  function hourGap(a, b) { var d = Math.abs(a - b); return Math.min(d, 24 - d); }
  /** list: worlds {name, average, peak}, average null when there is less than a day of data; span: {first, last}. */
  function worldFindings(list, span) {
    var out = [], ws = list.filter(function (x) { return isNum(x.average); }).sort(down("average"));
    if (ws.length < 2 || ws[0].average <= 0) return out;
    var dates = { from: ["date", span.first], to: ["date", span.last] }, low = ws[ws.length - 1];
    if (ws.length === 2 && low.average > 0) out.push(pair("world", ws, "average", "whole", dates));
    else out.push({ key: "world.most", args: { a: ws[0].name, va: ["whole", ws[0].average], b: low.name, vb: ["whole", low.average], from: dates.from, to: dates.to } });
    if (ws.length === 2 && isNum(ws[0].peak) && isNum(ws[1].peak)) {
      var g = hourGap(ws[0].peak, ws[1].peak);
      if (g !== 1) out.push({ key: g ? "peak.apart" : "peak.same", args: { a: ws[0].name, va: ["hour", ws[0].peak], b: ws[1].name, vb: ["hour", ws[1].peak] } });
    }
    return out;
  }
  /** list: guilds {name, members, change (since the first common day), level (average)}; span: {first, last, days, min}. */
  function guildFindings(list, span) {
    var out = [], gs = list.filter(function (x) { return isNum(x.members); }).sort(down("members"));
    if (gs.length < 2) return out;
    var low = gs[gs.length - 1];
    if (gs.length === 2 && low.members > 0) out.push(pair("guild", gs, "members", "num"));
    else out.push({ key: "guild.most", args: { a: gs[0].name, va: ["num", gs[0].members], b: low.name, vb: ["num", low.members] } });
    var ls = list.filter(function (x) { return isNum(x.level); }).sort(down("level"));
    if (ls.length === 2 && list.length === 2 && ls[0].level >= ls[1].level * 1.1) out.push({ key: "level", args: { a: ls[0].name, va: ["whole", ls[0].level], b: ls[1].name, vb: ["whole", ls[1].level] } });
    else if (span && span.days >= span.min && list.every(function (x) { return isNum(x.change); })) {
      var still = list.every(function (x) { return !x.change; });
      out.push({ key: still ? "size.still" : "size.list", args: { from: ["date", span.first], to: ["date", span.last], list: ["netList", list.map(function (x) { return [x.name, x.change]; })] } });
    }
    return out;
  }
  /**
   * A finding in words. t(key, vars): the texts; f: the formats {num, whole, compact, net, pct, hours, hour, date, plural}.
   * The texts are whole sentences, so every language has its own word order; only "1.9 times" needs a plural form.
   */
  function say(x, t, f) {
    var vars = {};
    Object.keys(x.args).forEach(function (k) {
      var v = x.args[k];
      vars[k] = !Array.isArray(v) ? v : v[0] === "times" ? t("cmp.times." + f.plural(v[1]), { n: v[1] }) :
        v[0] === "netList" ? v[1].map(function (p) { return p[0] + " " + f.net(p[1]); }).join(", ") : f[v[0]](v[1]);
    });
    return t("cmp.say." + x.key, vars).replace(/\.\.(?=\s|$)/g, ".");   // "1,9 Mrd." at the end of a sentence
  }

  // ---------------------------------------------------------------- who to compare with next
  function nearest(list, at, n) { return list.map(function (x, i) { return [Math.abs(at(x)), i, x]; }).sort(function (a, b) { return a[0] - b[0] || a[1] - b[1]; }).slice(0, n).map(function (x) { return x[2]; }); }
  /** Characters of the same vocation next to this one in a ranking; the first of the list when it is not in there itself. */
  function neighbours(entries, me, taken, n) {
    var own = (entries || []).filter(function (e) { return e.character.id === me.id; })[0], base = vocationBase(me.vocation);
    var list = (entries || []).filter(function (e) { return taken.indexOf(e.character.id) < 0 && (!base || vocationBase(e.character.vocation) === base); });
    return (own ? nearest(list, function (e) { return e.position - own.position; }, n) : list.slice(0, n)).map(function (e) { return e.character; });
  }
  /** Worlds like this one: the same PvP type and region first, then a similar number of players. */
  function similarWorlds(list, me, taken, n) {
    return nearest(list.filter(function (w) { return !w.retired && taken.indexOf(w.name) < 0 && isNum(w.online); }), function (w) {
      return Math.abs(Math.log((w.online + 5) / ((me.online || 0) + 5))) + (w.pvp_type === me.pvp_type ? 0 : 3) + (w.location === me.location ? 0 : 1);
    }, n);
  }
  function similarGuilds(list, me, taken, n) { return nearest(list.filter(function (g) { return taken.indexOf(g.id) < 0 && isNum(g.members); }), function (g) { return g.members - me.members; }, n); }

  // ---------------------------------------------------------------- chart geometry
  /** Heights for labels that must be at least gap apart, as close to their own heights as lo..hi allows. */
  function spread(ys, gap, lo, hi) {
    var o = ys.map(function (y, i) { return { y: Math.min(hi, Math.max(lo, y)), i: i }; }).sort(function (a, b) { return a.y - b.y || a.i - b.i; }), k;
    for (k = 1; k < o.length; k++) o[k].y = Math.max(o[k].y, o[k - 1].y + gap);
    for (k = o.length - 1; k >= 0; k--) o[k].y = Math.min(o[k].y, k === o.length - 1 ? hi : o[k + 1].y - gap);
    var out = [];
    o.forEach(function (x) { out[x.i] = x.y; });
    return out;
  }

  return { KINDS: KINDS, SLOTS: SLOTS, PERIODS: PERIODS, VIEWS: VIEWS, tidy: tidy, same: same, readChoice: readChoice, address: address, changed: changed, withName: withName, without: without,
    moved: moved, near: near, pickCharacter: pickCharacter, pickGuild: pickGuild, shift: shift, dayCount: dayCount, daysFrom: daysFrom, exact: exact, step: step, memberDays: memberDays,
    commonDays: commonDays, xpGain: xpGain, since: since, onlineTime: onlineTime, killSums: killSums, byHour: byHour, dayAverages: dayAverages, vocationBase: vocationBase,
    sharedLists: sharedLists, judged: judged, best: best, ratio: ratio, hourGap: hourGap, characterFindings: characterFindings, worldFindings: worldFindings, guildFindings: guildFindings,
    say: say, neighbours: neighbours, similarWorlds: similarWorlds, similarGuilds: similarGuilds, spread: spread };
});

// ================================================================ the page
(function () {
  "use strict";
  var win = typeof window === "undefined" ? {} : window, TF = win.TF, S = win.TFStats, C = win.TFCompare, REC = win.TFRecord;
  if (!TF || !S || !C || !S.root || S.page !== "tracker-compare") return;
  var t = TF.t, root = S.root, h = S.h, clear = S.clear, num = S.num, icon = S.icon, svgEl = S.svgEl, textW = S.textW, enc = S.enc, LOCALE = S.LOCALE;
  var DAYS = { "7d": 7, "30d": 30 }, LEAST = { "7d": 3, "30d": 7 };   // so many days in common are needed for a sentence
  var baseTitle = document.title, choice = C.readChoice(S.params), turn = 0, records = {}, idCount = 0;
  var kindIcon = { characters: "user", worlds: "globe", guilds: "flag" };

  // ---------------------------------------------------------------- formats
  function whole(v) { return v == null ? "–" : num(Math.round(v)); }
  function date(s) { return new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "long", timeZone: "UTC" }).format(new Date(s + "T12:00:00Z")); }
  function hour(x) { return x == null ? "–" : t("trk.serverHour", { h: (x < 10 ? "0" : "") + x }); }
  var FORMAT = { num: num, whole: whole, compact: S.compact, net: S.net, pct: function (n) { return S.pct.format(n / 100); }, date: date, hour: hour, plural: S.plural,
    hours: function (s) { return S.hours(Math.round(s / 3600) >= 10 ? Math.round(s / 3600) * 3600 : s); } };
  function names(list) { try { return new Intl.ListFormat(LOCALE, { type: "conjunction" }).format(list); } catch (e) { return list.join(", "); } }
  function region(r) { var k = "js.region." + String(r).toLowerCase().replace(/\s+/g, ""), v = r ? t(k) : "–"; return v === k ? r : v; }   // as in data-app.js
  function mark(slot) { return h("span", { class: "cmp-mark cmp-" + slot }, slot.toUpperCase()); }

  // ---------------------------------------------------------------- requests: at most four at a time, each address once per visit
  var running = 0, waiting = [], kept = {}, failed = 0;
  function next() { while (running < 4 && waiting.length) { running++; waiting.shift()(); } }
  function get(path) {
    if (!kept[path]) {
      kept[path] = new Promise(function (resolve, reject) {
        waiting.push(function () { S.api(path).then(resolve, reject).then(function () { running--; next(); }); });
      });
      kept[path].catch(function () { delete kept[path]; });
    }
    next();
    return kept[path];
  }
  /** Something the comparison can do without: null, and the page says that a part is missing when it was a fault. */
  function extra(promise) {
    return promise.catch(function (e) { if (["notfound", "notpublished", "staticonly", "invalid"].indexOf(e && e.kind) < 0) failed++; return null; });
  }

  // ---------------------------------------------------------------- the choice: address, focus, redraw
  function apply(c, how) {
    choice = c;
    if (how !== "back") history[how === "replace" ? "replaceState" : "pushState"](null, "", C.address(c) + S.apiParam());
    draw();
  }
  win.addEventListener("popstate", function () { choice = C.readChoice(new URLSearchParams(location.search)); draw(); });
  function focusOn(key) { var el = root.querySelector('[data-focus="' + key + '"]'); if (el) el.focus(); return !!el; }
  function link(c, props) {
    props.href = C.address(c) + S.apiParam();
    props.onclick = function (ev) { if (ev.button || ev.metaKey || ev.ctrlKey || ev.shiftKey || ev.altKey) return; ev.preventDefault(); apply(c); };
    return h.apply(null, ["a", props].concat([].slice.call(arguments, 2)));
  }

  var bar = h("div", { class: "cmp-bar" }), out = h("div", { class: "cmp-result" });
  function draw() {
    drawBar();
    drawResult();
  }

  // ---------------------------------------------------------------- choosing
  function recordKey(kind, name) { return kind + ":" + C.tidy(name).toLowerCase(); }
  /** The names a typed text can mean: [{name, meta, rec}]; characters and guilds from the tracker, worlds from the list. */
  function suggest(kind, q) {
    if (kind === "worlds") return get("worlds").then(function (j) {
      var by = {};
      j.data.forEach(function (w) { by[w.name] = w; });
      return C.near(Object.keys(by), q, 8).map(function (n) { return { name: n, meta: [region(by[n].location), by[n].pvp_type].join(" · "), rec: by[n] }; });
    });
    if (kind === "guilds") return get("guilds?limit=8&sort=members&order=desc&q=" + enc(q)).then(function (j) {
      return j.data.map(function (g) { return { name: g.name, meta: g.world + " · " + t("cmp.membersN", { n: num(g.members) }), rec: g }; });
    });
    return get("search?q=" + enc(q) + "&limit=8").then(function (j) {
      var seen = {}, list = [];
      (j.data.exact || []).concat(j.data.matches || []).forEach(function (x) {
        var c = x.character;
        if (!x.current || !c || seen[c.id]) return;
        seen[c.id] = true;
        list.push({ name: c.name, meta: [c.world, c.level ? t("trk.levelN", { n: num(c.level) }) : null, c.vocation && c.vocation !== "None" ? c.vocation : null].filter(Boolean).join(" · "), rec: c });
      });
      return list.slice(0, 8);
    });
  }
  /** The record with exactly this name, {name, rec} or null, from the same answers as resolve(). A former name is kept as typed: the result explains it. */
  function exactly(kind, q) {
    var ask = kind === "worlds" ? get("worlds").then(function (j) { var w = C.exact(j.data, q); return w && { name: w.name, rec: w }; })
      : kind === "guilds" ? get("guilds?limit=20&sort=name&q=" + enc(q)).then(function (j) { var g = C.pickGuild(j.data, q).hit; return g && { name: g.name, rec: g }; })
        : get("search?q=" + enc(q) + "&limit=20").then(function (j) { var p = C.pickCharacter(j.data, q); return p.hit && (p.former || p.several ? { name: q } : { name: p.hit.name, rec: p.hit }); });
    return ask.catch(function (e) { if (e && (e.kind === "invalid" || e.kind === "notfound")) return null; throw e; });
  }
  function choose(name, rec) {
    if (rec) records[recordKey(choice.kind, name)] = rec;
    var c = C.withName(choice, name);
    if (!c) { TF.announce && TF.announce(t("cmp.already", { name: name })); return false; }
    apply(c);
    if (!focusOn("add")) focusOn("remove-" + c.entries[c.entries.length - 1].slot);
    return true;
  }

  function chooser() {
    var kind = choice.kind, id = "cmp-add-" + (++idCount), least = kind === "worlds" ? 1 : 3, shown = [], active = -1, timer = null, asked = "", label = t("cmp.add." + kind);
    var listbox = h("ul", { class: "search-options", role: "listbox", id: id + "-list", "aria-label": t("js.searchBox.suggestions") });
    var status = h("p", { class: "search-status", hidden: true }), popup = h("div", { class: "search-popup cmp-popup", hidden: true }, status, listbox);   // what the list means comes first: on a phone its end is below the screen
    var input = h("input", { class: "input", id: id, type: "text", maxlength: "60", autocomplete: "off", autocapitalize: "words", spellcheck: "false", role: "combobox", "aria-autocomplete": "list", "aria-expanded": "false",
      "aria-controls": id + "-list", "data-focus": "add" });
    /** Marks a suggestion for Enter; -1: none is marked, and Enter takes the exact name only. */
    function setActive(i) {
      active = i >= 0 && i < shown.length ? i : -1;
      [].forEach.call(listbox.children, function (li, k) { li.setAttribute("aria-selected", k === active ? "true" : "false"); });
      if (active >= 0) { input.setAttribute("aria-activedescendant", id + "-" + active); listbox.children[active].scrollIntoView({ block: "nearest" }); } else input.removeAttribute("aria-activedescendant");
    }
    function close() { popup.hidden = true; input.setAttribute("aria-expanded", "false"); setActive(-1); }
    function open(list, text) {
      shown = list;
      clear(listbox);
      list.forEach(function (x, i) { listbox.appendChild(h("li", { class: "search-option", role: "option", id: id + "-" + i, "aria-selected": "false" }, h("span", { class: "search-option-name", text: x.name }), h("span", { class: "search-option-meta", text: x.meta }))); });
      listbox.hidden = !list.length;
      status.hidden = !text;
      status.textContent = text || "";
      popup.hidden = document.activeElement !== input || (!list.length && !text);
      input.setAttribute("aria-expanded", popup.hidden ? "false" : "true");
      setActive(-1);
      if (!popup.hidden && TF.announce) TF.announce(text || t("js.searchBox.count", { n: list.length }));
    }
    function look() {
      var q = C.tidy(input.value);
      asked = q;
      if (q.length < least) { close(); return; }
      suggest(kind, q).then(function (list) {
        if (asked !== q || !root.contains(input)) return;
        list = others(list);
        open(list, list.length ? "" : t("js.searchBox.noMatches"));
      }, function (e) { if (asked === q) open([], fault(e)); });
    }
    function others(list) { return list.filter(function (x) { return !choice.entries.some(function (e) { return C.same(e.name, x.name); }); }); }
    function fault(e) { return t({ ratelimit: "trk.errRateLimit", server: "trk.errServer" }[e && e.kind] || "trk.errNetwork"); }
    function submit() {
      var q = C.tidy(input.value);
      if (!q) { input.focus(); return; }
      clearTimeout(timer);
      if (active >= 0) { choose(shown[active].name, shown[active].rec); return; }
      // Without a marked suggestion only the exact name counts. A beginning opens the suggestions: nobody is chosen silently.
      asked = q;
      function still() { return C.same(input.value, q) && root.contains(input); }
      exactly(kind, q).then(function (hit) {
        if (!still()) return null;
        if (hit) { if (!choose(hit.name, hit.rec)) open([], t("cmp.already", { name: hit.name })); return null; }
        return suggest(kind, q).catch(function (e) { if (e && (e.kind === "invalid" || e.kind === "notfound")) return []; throw e; }).then(function (list) {
          list = others(list);
          if (still()) open(list, t(list.length ? "cmp.pick" : "cmp.none." + kind, { name: q }));
        });
      }).catch(function (e) { if (still()) open([], fault(e)); });
    }
    input.addEventListener("input", function () { clearTimeout(timer); timer = setTimeout(look, kind === "worlds" ? 0 : 300); });
    input.addEventListener("focus", function () { if (C.tidy(input.value).length >= least) look(); });
    input.addEventListener("blur", function () { setTimeout(function () { if (document.activeElement !== input) close(); }, 150); });
    input.addEventListener("keydown", function (ev) {
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") { ev.preventDefault(); if (popup.hidden) look(); else setActive(C.step(active, shown.length, ev.key === "ArrowDown" ? 1 : -1)); }
      else if (ev.key === "Escape" && !popup.hidden) { ev.preventDefault(); ev.stopPropagation(); close(); }
      else if (ev.key === "Escape") input.value = "";
    });
    popup.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
    listbox.addEventListener("click", function (ev) { var li = ev.target.closest("[role=option]"), x = li && shown[[].indexOf.call(listbox.children, li)]; if (x) choose(x.name, x.rec); });
    return h("form", { class: "cmp-add", onsubmit: function (ev) { ev.preventDefault(); submit(); } },
      h("label", { class: "field-label", for: id, text: label }),
      h("div", { class: "cmp-add-row" }, h("div", { class: "cmp-add-field" }, input, popup), h("button", { type: "submit", class: "btn" }, t("cmp.addButton"))));
  }

  function drawBar() {
    clear(bar);
    bar.appendChild(h("nav", { class: "chips cmp-kinds", "aria-label": t("cmp.kindLabel") }, C.KINDS.map(function (k) {
      var on = k === choice.kind, c = { kind: k, entries: on ? choice.entries : [], period: choice.period, view: C.VIEWS[k][0], dropped: [] };
      return link(c, { class: "chip", "aria-current": on ? "page" : null, "data-focus": "kind-" + k }, icon(kindIcon[k]), t("cmp.kind." + k));
    })));
    bar.appendChild(h("ul", { class: "cmp-chosen", "aria-label": t("cmp.chosen"), hidden: choice.entries.length ? null : true }, choice.entries.map(function (e, i) {
      return h("li", { class: "cmp-entry" }, mark(e.slot), h("span", { class: "cmp-entry-name", text: e.name }),
        i ? h("button", { type: "button", class: "icon-btn", "aria-label": t("cmp.move", { name: e.name }), title: t("cmp.move", { name: e.name }), "data-focus": "move-" + e.slot,
          onclick: function () { apply(C.moved(choice, e.slot), "replace"); if (!focusOn("move-" + e.slot)) focusOn("remove-" + e.slot); } }, icon("arrow-left")) : null,
        h("button", { type: "button", class: "icon-btn", "aria-label": t("cmp.remove", { name: e.name }), title: t("cmp.remove", { name: e.name }), "data-focus": "remove-" + e.slot,
          onclick: function () { var after = choice.entries[i + 1] || choice.entries[i - 1]; apply(C.without(choice, e.slot)); if (!(after && focusOn("remove-" + after.slot))) focusOn("add"); } }, icon("x")));
    })));
    bar.appendChild(choice.entries.length < 4 ? chooser() : h("p", { class: "field-hint", text: t("cmp.full") }));
    if (choice.entries.length > 1) bar.appendChild(h("div", { class: "cmp-tools" }, S.rangeNav(C.PERIODS, choice.period, { pick: function (p) {
      apply(C.changed(choice, { period: p }), "replace");
      var on = root.querySelector('.trk-range [aria-pressed="true"]');
      if (on) on.focus();
    } }), h("button", { type: "button", class: "btn btn-small", "data-copy": location.origin + location.pathname + C.address(choice) }, icon("link"), " ", h("span", { class: "copy-label", text: t("cmp.copy") }))));
  }

  // ---------------------------------------------------------------- nothing chosen: examples
  function examples(at) {
    out.removeAttribute("aria-busy");
    clear(out).appendChild(S.loading());
    function two(kind, path, pick) {
      return get(path).then(function (j) {
        var list = pick(j.data);
        if (list.length < 2) return null;
        list.forEach(function (x) { records[recordKey(kind, x.name)] = x; });
        var c = { kind: kind, entries: [{ slot: "a", name: list[0].name }, { slot: "b", name: list[1].name }], period: "30d", view: C.VIEWS[kind][0] };
        return h("li", null, link(c, { class: "cmp-example" }, icon(kindIcon[kind]), h("span", null, h("strong", { text: names([list[0].name, list[1].name]) }), h("span", { class: "cmp-example-note", text: t("cmp.example." + kind) }))));
      }).catch(function () { return null; });
    }
    var all = {
      characters: function () { return two("characters", "rankings?kind=xp&period=day&limit=2", function (d) { return (d.entries || []).map(function (e) { return e.character; }); }); },
      worlds: function () { return two("worlds", "worlds", function (d) { return d.filter(function (w) { return w.online != null; }).sort(function (a, b) { return b.online - a.online; }).slice(0, 2); }); },
      guilds: function () { return two("guilds", "guild-rankings?kind=largest&limit=2", function (d) { return d.map(function (x) { return x.guild; }); }); }
    };
    var order = [choice.kind].concat(C.KINDS.filter(function (k) { return k !== choice.kind; }));
    Promise.all(order.map(function (k) { return all[k](); })).then(function (cards) {
      if (at !== turn) return;
      cards = cards.filter(Boolean);
      clear(out).appendChild(cards.length ? S.section(t("cmp.examplesTitle"), h("ul", { class: "cmp-examples" }, cards), t("cmp.start." + choice.kind)) : S.empty(t("cmp.start." + choice.kind)));
    });
  }

  // ---------------------------------------------------------------- names to records
  function resolve(e) {
    var kind = choice.kind, rec = records[recordKey(kind, e.name)], done = function (p) { return { slot: e.slot, asked: e.name, name: p.hit ? p.hit.name : e.name, rec: p.hit, former: p.former, several: p.several, near: p.near }; };
    if (rec) return Promise.resolve(done({ hit: rec, near: [] }));
    if (kind === "worlds") return get("worlds").then(function (j) {
      var hit = j.data.filter(function (w) { return C.same(w.name, e.name); })[0];
      return done({ hit: hit || null, near: hit ? [] : C.near(j.data.map(function (w) { return w.name; }), e.name, 5) });
    });
    var ask = kind === "guilds" ? get("guilds?limit=20&sort=name&q=" + enc(e.name)).then(function (j) { return C.pickGuild(j.data, e.name); })
      : get("search?q=" + enc(e.name) + "&limit=20").then(function (j) { return C.pickCharacter(j.data, e.name); });
    return ask.then(done, function (x) { if (x && (x.kind === "invalid" || x.kind === "notfound")) return done({ hit: null, near: [] }); throw x; });
  }
  /** An unknown name: what that means, the names that come close and a way to take it out. */
  function unknown(e) {
    var kind = choice.kind;
    return h("div", { class: "notice cmp-unknown" }, h("p", null, mark(e.slot), " ", t("cmp.none." + kind, { name: e.asked })),
      h("div", { class: "chips" }, e.near.map(function (n) {
        return link(C.changed(choice, { entries: choice.entries.map(function (x) { return x.slot === e.slot ? { slot: x.slot, name: n } : x; }) }), { class: "chip" }, n);
      }), link(C.without(choice, e.slot), { class: "chip" }, icon("x"), t("cmp.takeOut"))));
  }

  function drawResult() {
    var at = ++turn, list = choice.entries;
    failed = 0;
    document.title = list.length ? names(list.map(function (e) { return e.name; })) + " – " + baseTitle : baseTitle;
    if (!list.length) { examples(at); return; }
    if (out.querySelector(".cmp-table")) out.setAttribute("aria-busy", "true"); else clear(out).appendChild(S.loading());   // the earlier result stays until the new one is there
    function show(nodes) {
      if (at !== turn) return;
      var on = out.contains(document.activeElement) && document.activeElement.getAttribute("data-focus");   // the button that asked for this keeps the focus
      out.removeAttribute("aria-busy");
      S.add(clear(out), nodes);
      if (on) focusOn(on);
    }
    Promise.all(list.map(resolve)).then(function (es) {
      if (at !== turn) return null;
      var notes = choice.dropped.map(function (n) { return t("cmp.twice", { name: n }); }), found = [], gone = [];
      es.forEach(function (e) {
        if (!e.rec) { gone.push(e); return; }
        var id = e.rec.id || e.rec.name, twin = found.filter(function (x) { return (x.rec.id || x.rec.name) === id; })[0];
        if (twin) { notes.push(t("cmp.sameRecord", { a: twin.asked, b: e.asked, name: e.name })); return; }
        if (e.former) notes.push(t("cmp.former", { old: e.asked, name: e.name }));
        if (e.several) notes.push(t("cmp.several", { name: e.asked }));
        found.push(e);
      });
      var head = gone.map(unknown);
      if (found.length < 2) {
        show([head, noteList(notes), found.length ? h("p", { class: "notice", text: t("cmp.onlyOne", { name: found[0].name }) }) : null, more(found, at)]);
        return null;
      }
      return LOAD[choice.kind](found).then(function (view) {
        if (at !== turn) return;
        show([head, S.section(names(found.map(function (e) { return e.name; })), [verdict(view.findings), noteList(notes.concat(view.notes)), failed ? h("p", { class: "cmp-part" }, t("cmp.partMissing"), " ", h("button", { type: "button", class: "btn btn-small", onclick: draw, text: t("js.retry") })) : null]),
          compareTable(found, view.groups), view.chart ? S.section(view.chart.heading, view.chart.node) : S.empty(t("cmp.noChart")), more(found, at),
          S.about(view.about.map(function (k) { return h("p", { text: t(k) }); })), S.sourceLine(view.meta)]);
      });
    }).catch(function (e) {
      if (!e || !e.kind) { if (TF.dev) console.error(e); e = S.ApiError("server"); }
      show(S.errorBox(e, draw));
    });
  }
  function noteList(notes) { return notes.length ? h("ul", { class: "cmp-notes" }, notes.map(function (n) { return h("li", { text: n }); })) : null; }
  function verdict(findings) {
    return h("p", { class: "cmp-verdict", text: findings.length ? findings.map(function (x) { return C.say(x, t, FORMAT); }).join(" ") : t("cmp.say.nothing") });
  }

  // ---------------------------------------------------------------- the table: one column per entry
  /** groups: [{title, rows: [{label, cells: [{text, value, note}] , judge: "high" | "low", bar}]}]. */
  function compareTable(es, groups) {
    var signs = false;
    var body = groups.filter(function (g) { return g.rows.length; }).map(function (g) {
      return h("tbody", { role: "rowgroup" }, h("tr", { class: "cmp-group", role: "row" }, h("th", { scope: "rowgroup", role: "rowheader", colspan: String(es.length + 1), text: g.title })), g.rows.map(function (r) {
        var values = r.cells.map(function (c) { return c.value == null ? null : c.value; }), top = C.best(values, r.judge), max = Math.max.apply(null, values.map(function (v) { return v || 0; }));
        if (top.length) signs = true;
        return h("tr", { role: "row" }, h("th", { scope: "row", role: "rowheader" }, r.label), r.cells.map(function (c, i) {
          var win = top.indexOf(i) >= 0, text = c.text == null || c.text === "" ? "–" : c.text;
          return h("td", { role: "cell", class: "cmp-" + es[i].slot + (win ? " cmp-win" : "") }, h("span", { class: "cmp-cell-mark", "aria-hidden": "true", text: es[i].slot.toUpperCase() }),
            h("span", { class: "cmp-value" }, text, win ? [icon("trophy"), h("span", { class: "sr-only", text: " " + t("cmp.better") })] : null),
            r.bar && c.value != null && max > 0 ? h("span", { class: "cmp-bar-track", "aria-hidden": "true" }, h("span", { class: "cmp-bar-fill", style: "width:" + (c.value > 0 ? Math.max(1, Math.round(100 * c.value / max)) : 0) + "%" })) : null,
            c.note ? h("span", { class: "cmp-note" }, c.note) : null);
        }));
      }));
    });
    var table = h("table", { class: "cmp-table cmp-of-" + es.length, role: "table" }, h("caption", { class: "sr-only", text: t("cmp.tableTitle") }),
      h("thead", { role: "rowgroup" }, h("tr", { role: "row" }, h("td", { role: "cell", class: "cmp-corner" }), es.map(function (e) {
        return h("th", { scope: "col", role: "columnheader", class: "cmp-" + e.slot }, mark(e.slot), " ", h("a", { href: hrefOf(e), text: e.name }), h("span", { class: "cmp-note", text: e.sub || "" }));
      }))), body);
    return S.section(t("cmp.tableTitle"), [h("div", { class: "table-scroll cmp-scroll" }, table), signs ? h("p", { class: "cmp-legend" }, icon("trophy"), t("cmp.signNote")) : null]);
  }
  function hrefOf(e) {
    return choice.kind === "worlds" ? S.pageHref("worlds", "name=" + enc(e.rec.name)) : S.pageHref(choice.kind === "guilds" ? "guilds" : "character", "id=" + enc(e.rec.id));
  }
  function row(label, es, cell, opts) { return { label: label, cells: es.map(cell), judge: opts && opts.judge, bar: opts && opts.bar }; }
  function spanText(first, last) { return t("cmp.span", { from: S.day(first), to: S.day(last) }); }

  // ---------------------------------------------------------------- characters
  var LOAD = {};
  LOAD.characters = function (es) {
    var today = S.tibiaToday(), range = "?from=" + C.shift(today, -31) + "&to=" + today, n = DAYS[choice.period], notes = [];
    return Promise.all(es.map(function (e) {
      var id = "characters/" + e.rec.id;
      return Promise.all([get(id + "/xp" + range), get(id + "/activity" + range), extra(get(id + "/highscores?limit=1"))]).then(function (a) {
        e.daily = a[0].data.daily || []; e.bounds = REC.values(REC.saves(a[0].data), "xp"); e.act = a[1].data; e.lists = (a[2] && a[2].data.current) || []; e.meta = a[0].meta;
        e.now = REC.current(a[0].data, a[2] && a[2].data.current);
      });
    })).then(function () {
      var span = C.commonDays(es.map(function (e) { return e.bounds; }), n), yesterday = C.shift(today, -1);
      var last = span ? C.shift(span.end, -1) : yesterday, first = span ? span.start : C.shift(yesterday, 1 - n);
      return Promise.all(es.map(function (e) { return extra(get("characters/" + e.rec.id + "/deaths?limit=1&from=" + first + "&to=" + last)); })).then(function (deaths) {
        es.forEach(function (e, i) {
          var d = deaths[i] && deaths[i].meta;
          e.sub = [e.rec.world, e.rec.vocation && e.rec.vocation !== "None" ? e.rec.vocation : null].filter(Boolean).join(" · ");
          e.xp = C.xpGain(e.daily, e.bounds, span);
          e.time = C.onlineTime(e.act, first, last);
          e.sure = !!e.time && e.time.coverage >= 0.9;   // long enough checked to compare the hours
          e.rate = e.xp && e.sure && e.time.seconds >= 7200 ? e.xp.gain / (e.time.seconds / 3600) : null;
          e.deaths = d && d.first_profile_read && d.total != null ? d.total : null;
          e.level = e.rec.level || e.now.level || null;
          if (!e.xp) notes.push(t(Object.keys(e.bounds).length > 1 ? "cmp.noCommonXp" : "cmp.noXp", { name: e.name }));
          if (e.time && !e.sure) notes.push(t("cmp.timePart", { name: e.name, pct: S.pct.format(e.time.coverage) }));
        });
        // Whose record begins last decides where the comparison begins.
        var known = es.filter(function (e) { return e.xp; });
        if (span && span.days < n && known.length > 1) {
          var late = known.filter(function (e) { return Object.keys(e.bounds).sort()[0] === span.start; }).map(function (e) { return e.name; });
          notes.push(late.length && late.length < known.length ? t("cmp.lateXp", { names: names(late), date: date(span.start) }) : t("cmp.shortSpan", { from: date(first), to: date(last) }));
        }
        var worlds = es.map(function (e) { return e.rec.world; }), oneWorld = worlds.every(function (w) { return w === worlds[0]; }), vocations = es.map(function (e) { return e.rec.vocation; });
        var active = es.every(function (e) { return e.time && e.time.seconds > 0; }), shared = C.sharedLists(es.map(function (e) { return e.lists; }), TF.site.api.highscoreCategories);
        return {
          findings: C.characterFindings(es.map(function (e) { return { name: e.name, xp: e.xp ? e.xp.gain : null, online: e.sure ? e.time.seconds : null }; }), { first: first, last: last, days: span ? span.days : n, min: LEAST[choice.period] }),
          notes: notes, meta: es[0].meta, about: ["cmp.about.xp", "cmp.about.online", "cmp.about.deaths"],
          groups: [
            { title: t("cmp.group.now"), rows: [
              row(t("trk.col.world"), es, function (e) { return { text: S.worldLink(e.rec.world) }; }),
              row(t("trk.col.vocation"), es, function (e) { return { text: S.vocation(e.rec.vocation) }; }),
              row(t("trk.col.level"), es, function (e) { return { text: num(e.level), value: e.level }; }, { judge: "high" }),
              row(t("cmp.row.xpRank"), es, function (e) { return { text: e.now.rank ? "#" + num(e.now.rank) : t("cmp.notInTop"), value: e.now.rank, note: [oneWorld ? null : e.rec.world, e.now.rankAt ? t("trk.rankRead", { time: S.whenShort(e.now.rankAt) }) : null].filter(Boolean).join(" · ") }; }, { judge: oneWorld ? "low" : null })] },
            { title: spanText(first, last), rows: [
              row(t("cmp.row.xp"), es, function (e) { return e.xp ? { text: S.net(e.xp.gain), value: e.xp.gain } : {}; }, { judge: "high", bar: true }),
              row(t("cmp.row.rate"), es, function (e) { return e.rate == null ? {} : { text: S.compact(e.rate), value: e.rate }; }, { judge: "high" }),
              row(t("trk.bestDay"), es, function (e) { return e.xp && e.xp.best ? { text: S.net(e.xp.best.value), value: e.xp.best.value, note: S.day(e.xp.best.day) } : {}; }, { judge: "high" }),
              row(t("trk.timeOnline"), es, function (e) { return e.time ? { text: FORMAT.hours(e.time.seconds), value: e.time.seconds, note: e.sure ? null : t("cmp.checked", { pct: S.pct.format(e.time.coverage) }) } : {}; }, { bar: true }),
              row(t("trk.deathsTitle"), es, function (e) { return e.deaths == null ? { note: t("trk.notReadYet") } : { text: num(e.deaths), value: e.deaths }; }, { judge: active ? "low" : null })] },
            { title: t("cmp.group.lists"), rows: shared.map(function (x) {
              return { label: S.catName(x.category), judge: C.judged(x.category, vocations) ? "high" : null, cells: x.items.map(function (i) { return { text: num(i.value), value: i.value, note: t("cmp.place", { n: num(i.rank) }) }; }) };
            }) }],
          chart: span ? xpChart(es, span) : null
        };
      });
    });
  };
  function xpChart(es, span) {
    var days = C.daysFrom(span.start, span.until);
    return figure({
      heading: t("cmp.chart.xp"), caption: t("cmp.chart.xpSince", { date: date(span.start) }), gap: t("trk.legendGapXp"),
      points: days.map(function (d, i) { return i ? { title: S.dayLong(C.shift(d, -1)), tick: S.day(C.shift(d, -1)) } : { title: t("cmp.chart.start", { date: date(d) }), tick: "" }; }),
      series: es.map(function (e) { return { slot: e.slot, name: e.name, values: e.xp ? C.since(e.bounds, span.start, span.until) : days.map(function () { return null; }) }; }),
      tick: S.compact, fmt: S.net, zero: true, column: t("trk.col.day")
    });
  }

  // ---------------------------------------------------------------- worlds
  LOAD.worlds = function (es) {
    var p = choice.period, n = DAYS[p], notes = [];
    return Promise.all([get("worlds")].concat(es.map(function (e) {
      var w = "worlds/" + enc(e.rec.name);
      return Promise.all([get(w + "/population?period=" + p), extra(get(w)), extra(get("killstats/periods?world=" + enc(e.rec.name))), extra(get("guild-rankings?kind=largest&limit=1&world=" + enc(e.rec.name)))]).then(function (a) {
        e.pop = a[0].data; e.meta = a[0].meta; e.details = (a[1] && a[1].data.details) || {}; e.kills = a[2] && a[2].data; e.guild = a[3] && a[3].data[0];
      });
    }))).then(function (all) {
      var live = {}, zone = es[0].pop.timezone || "Europe/Berlin", kills = C.killSums(es.map(function (e) { return e.kills; }), n);
      all[0].data.forEach(function (w) { live[w.name] = w; });
      es.forEach(function (e) {
        var s = e.pop.summary, prev = e.pop.previous;
        e.now = live[e.rec.name] || e.rec;
        e.fresh = e.now.last_usable_poll && Date.now() - Date.parse(e.now.last_usable_poll) < 1800000;   // older checks are not "now"
        e.sub = [region(e.now.location), e.now.pvp_type].join(" · ");
        e.good = s.average != null && ["good", "limited"].indexOf(s.reliability) >= 0;
        e.change = e.good && prev && prev.average && ["good", "limited"].indexOf(prev.reliability) >= 0 ? (s.average - prev.average) / prev.average * 100 : null;
        if (!e.good) notes.push(t("cmp.worldThin", { name: e.name }));
      });
      var ends = es.filter(function (e) { return e.pop.summary.first_hour; }), from = ends.map(function (e) { return e.pop.summary.first_hour; }).sort().pop() || es[0].pop.from, to = ends.map(function (e) { return e.pop.summary.last_hour; }).sort()[0] || es[0].pop.to;
      from = from.slice(0, 10); to = to.slice(0, 10);
      if (C.dayCount(from, to) < n - 1) notes.push(t("cmp.shortSpan", { from: date(from), to: date(to) }));
      if (es.every(function (e) { return e.change == null; })) notes.push(t("cmp.noPrevious", { n: num(n) }));
      function sum(key) { return function (x, i) { var s = kills && kills.sums[i]; return s ? { text: num(s[key]), value: s[key] } : {}; }; }
      return {
        findings: C.worldFindings(es.map(function (e) { var s = e.pop.summary; return { name: e.name, average: e.good ? s.average : null, peak: e.good ? s.peak_hour : null }; }), { first: from, last: to }),
        notes: notes, meta: es[0].meta, about: ["cmp.about.players", "cmp.about.kills"],
        groups: [
          { title: t("cmp.group.now"), rows: [
            row(t("cmp.row.online"), es, function (e) { return e.fresh && e.now.online != null ? { text: num(e.now.online), value: e.now.online } : { note: t("cmp.notNow") }; }, { bar: true }),
            row(t("js.pvpType"), es, function (e) { return { text: e.now.pvp_type }; }),
            row(t("js.location"), es, function (e) { return { text: region(e.now.location) }; }),
            row(t("trk.world.record"), es, function (e) { var r = e.details.record; return r ? { text: num(r.players), value: r.players, note: r.at ? S.whenDay(r.at) : null } : {}; }, { bar: true }),
            row(t("trk.world.created"), es, function (e) { return { text: S.calDate(e.details.creation_date) }; }),
            row(t("cmp.row.bigGuild"), es, function (e) { var g = e.guild && e.guild.guild; return g ? { text: h("a", { href: S.pageHref("guilds", "id=" + enc(g.id)), text: g.name }), note: t("cmp.membersN", { n: num(g.members) }) } : {}; })] },
          { title: spanText(from, to), rows: [
            row(t("cmp.row.average"), es, function (e) { var v = e.pop.summary.average; return { text: whole(v), value: v }; }, { bar: true }),
            es.some(function (e) { return e.change != null; }) ? row(t("cmp.row.change"), es, function (e) { return { text: e.change == null ? null : S.change(e.change) }; }) : null,
            row(t("cmp.row.peakHour"), es, function (e) { return { text: hour(e.pop.summary.peak_hour) }; }),
            row(t("cmp.row.quietHour"), es, function (e) { return { text: hour(e.pop.summary.quiet_hour) }; }),
            row(t("trk.popHighest"), es, function (e) { var s = e.pop.summary; return { text: num(s.highest), value: s.highest, note: s.highest_at ? S.whenShort(s.highest_at) : null }; }, { bar: true })].filter(Boolean) },
          { title: kills ? t("cmp.group.kills", { n: num(kills.days) }) : "", rows: kills ? [
            row(t("cmp.row.killed"), es, sum("killed"), { bar: true }),
            row(t("cmp.row.playersKilled"), es, sum("players"), { bar: true })] : [] }],
        chart: worldChart(es, zone)
      };
    });
  };
  function worldChart(es, zone) {
    var points, value, caption, gap = t("trk.legendGapPop"), column = t("trk.col.day"), byDay = choice.period === "30d";
    if (choice.view === "hours") {
      points = []; for (var i = 0; i < 24; i++) points.push({ key: i, title: hour(i), tick: i % 3 ? "" : hour(i) });
      value = function (e) { var m = {}; e.pop.summary.by_hour.forEach(function (x) { m[x.hour] = x.average; }); return m; };
      caption = t("cmp.chart.byHour"); column = t("trk.col.hour");
    } else {
      var maps = es.map(function (e) { var m = C.byHour(e.pop.series.points); return byDay ? C.dayAverages(m, zone) : m; });
      var keys = maps.reduce(function (a, m) { return a.concat(Object.keys(m)); }, []).sort(function (a, b) { return byDay ? (a < b ? -1 : a > b ? 1 : 0) : a - b; });
      points = [];
      if (keys.length && byDay) C.daysFrom(keys[0], keys[keys.length - 1]).forEach(function (d) { points.push({ key: d, title: S.dayLong(d), tick: S.day(d) }); });
      else if (keys.length) for (var ms = +keys[0]; ms <= +keys[keys.length - 1]; ms += 3600000) {
        var at = new Date(ms);
        points.push({ key: ms, title: S.when(at.toISOString()), tick: at.getHours() ? "" : new Intl.DateTimeFormat(LOCALE, { day: "numeric", month: "short" }).format(at) });
      }
      value = function (e) { return maps[es.indexOf(e)]; };
      caption = t(byDay ? "cmp.chart.byDay" : "cmp.chart.eachHour"); if (!byDay) column = t("trk.col.time");
    }
    return figure({ heading: t("cmp.chart.players"), caption: caption, gap: gap, points: points, tick: whole, fmt: whole, zero: true, column: column, views: ["time", "hours"],
      series: es.map(function (e) { var m = value(e); return { slot: e.slot, name: e.name, values: points.map(function (p) { return m[p.key] == null ? null : m[p.key]; }) }; }) });
  }

  // ---------------------------------------------------------------- guilds
  LOAD.guilds = function (es) {
    var n = DAYS[choice.period], notes = [];
    return Promise.all(es.map(function (e) {
      // The list of members as Tibia.com shows it now has the levels and who is online; the tracker has the days before.
      var live = win.TFData ? win.TFData.get("guild", [e.rec.name]).then(function (r) { return r.data && r.data.guild; }) : Promise.resolve(null);
      return Promise.all([get("guilds/" + e.rec.id + "/history?period=30d"), extra(live)]).then(function (a) {
        e.series = a[0].data.series || []; e.meta = a[0].meta; e.live = a[1]; e.days = C.memberDays(e.series);
      });
    })).then(function () {
      var span = C.commonDays(es.map(function (e) { return e.days; }), n);
      es.forEach(function (e) {
        var g = e.live, levels = ((g && g.members) || []).map(function (m) { return m.level; }).filter(function (x) { return x > 0; });
        e.size = g && g.members_total != null ? g.members_total : e.rec.members;
        e.online = g && g.players_online != null ? g.players_online : null;
        e.average = levels.length ? levels.reduce(function (a, b) { return a + b; }, 0) / levels.length : null;
        e.sub = e.rec.world;
        e.has = !!span && e.days[span.start] != null && e.days[span.end] != null;
        e.net = e.has ? e.days[span.end] - e.days[span.start] : null;
        e.sum = function (k) { return !e.has ? null : e.series.reduce(function (s, d) { return d.day > span.start && d.day <= span.end ? s + (d[k] || 0) : s; }, 0); };
        if (!e.has) notes.push(t("cmp.noRoster", { name: e.name }));
      });
      if (span && span.days < n - 1) notes.push(t("cmp.shortSpan", { from: date(span.start), to: date(span.end) }));
      function count(k) { return function (e) { var v = e.sum(k); return { text: num(v), value: v }; }; }
      return {
        findings: C.guildFindings(es.map(function (e) { return { name: e.name, members: e.size, change: e.net, level: e.average }; }), span ? { first: span.start, last: span.end, days: span.days, min: LEAST[choice.period] } : null),
        notes: notes, meta: es[0].meta, about: ["cmp.about.members", "cmp.about.levels"],
        groups: [
          { title: t("cmp.group.now"), rows: [
            row(t("trk.col.world"), es, function (e) { return { text: S.worldLink(e.rec.world) }; }),
            row(t("trk.guild.tile.members"), es, function (e) { return { text: num(e.size), value: e.size }; }, { bar: true }),
            row(t("cmp.row.membersOnline"), es, function (e) { return { text: num(e.online), value: e.online }; }, { bar: true }),
            row(t("cmp.row.averageLevel"), es, function (e) { return { text: whole(e.average), value: e.average == null ? null : Math.round(e.average) }; }, { judge: "high" }),
            row(t("cmp.row.founded"), es, function (e) { return { text: S.dateText(e.rec.founded), note: e.rec.age ? t("trk.guild.ageYmd", { y: e.rec.age.years, m: e.rec.age.months, d: e.rec.age.days }) : null }; })] },
          { title: span ? spanText(span.start, span.end) : "", rows: span ? [
            row(t("cmp.row.growth"), es, function (e) { return { text: e.net == null ? null : S.change(e.net, S.net(e.net)) }; }),
            row(t("trk.guild.joined"), es, count("joined")),
            row(t("trk.guild.left"), es, count("left"))] : [] }],
        chart: span ? guildChart(es, span) : null
      };
    });
  };
  function guildChart(es, span) {
    var days = C.daysFrom(span.start, span.until), rel = choice.view === "change";
    return figure({ heading: t("trk.guild.tile.members"), caption: rel ? t("cmp.chart.membersSince", { date: date(span.start) }) : t("trk.guild.membersChart"), gap: t("trk.guild.legendNoRoster"),
      points: days.map(function (d) { return { title: S.dayLong(d), tick: S.day(d) }; }), tick: rel ? S.net : whole, fmt: rel ? S.net : whole, zero: rel, column: t("trk.col.day"), views: ["members", "change"],
      series: es.map(function (e) { return { slot: e.slot, name: e.name, values: rel ? C.since(e.days, span.start, span.until) : days.map(function (d) { return e.days[d] == null ? null : e.days[d]; }) }; }) });
  }

  // ---------------------------------------------------------------- the chart: up to four lines on one axis
  /** spec: {heading, caption, gap, points: [{title, tick}], series: [{slot, name, values}], tick, fmt, zero, column, views}. */
  function figure(spec) {
    var known = spec.series.filter(function (s) { return s.values.some(function (v) { return v != null; }); });
    if (!known.length || spec.points.length < 2) return null;
    var holes = spec.points.some(function (p, i) { return known.every(function (s) { return s.values[i] == null; }); });
    spec.label = spec.caption + ": " + names(known.map(function (s) { return s.name; }));
    var legend = known.map(function (s) { return h("span", { class: "trk-key" }, h("span", { class: "cmp-line cmp-" + s.slot, "aria-hidden": "true" }), mark(s.slot), s.name); });
    if (holes) legend.push(S.legendItem("trk-sw-gap", spec.gap));
    var numbers = S.table([{ label: spec.column, get: function (r) { return r.p.title; } }].concat(known.map(function (s) { return { label: s.name, num: true, get: function (r) { return s.values[r.i] == null ? t("trk.noData") : spec.fmt(s.values[r.i]); } }; })),
      spec.points.map(function (p, i) { return { p: p, i: i }; }).reverse(), spec.caption);
    var views = spec.views ? h("div", { class: "chips cmp-views", role: "group", "aria-label": t("cmp.chart.views") }, spec.views.map(function (v) {
      return h("button", { type: "button", class: "chip", "aria-pressed": choice.view === v ? "true" : "false", "data-focus": "view-" + v, text: t("cmp.view." + v), onclick: function () {
        if (choice.view === v) return;
        apply(C.changed(choice, { view: v }), "replace");
      } });
    })) : null;
    spec.series = known;
    return { heading: spec.heading, node: [views, S.chartBlock(spec.caption, S.chartFrame(function (w, box, tip) { return plot(spec, w, box, tip); }), legend, numbers)] };
  }
  function plot(spec, W, box, tip) {
    tip.classList.add("cmp-tip");
    var narrow = W < 560, H = narrow ? 240 : 300, n = spec.points.length, id = "cmp-c" + (++idCount), all = [];
    spec.series.forEach(function (s) { s.values.forEach(function (v) { if (v != null) all.push(v); }); });
    var lo = Math.min.apply(null, all), hi = Math.max.apply(null, all), room = (hi - lo) * 0.06;
    if (spec.zero) { lo = Math.min(0, lo); hi = Math.max(0, hi); } else { hi += room; lo = lo >= 0 ? Math.max(0, lo - room) : lo - room; }
    var sc = S.niceScale(lo, hi, narrow ? 3 : 5, all.every(function (v) { return Math.round(v) === v; }));
    var labels = sc.ticks.map(spec.tick);
    // At the end of each line: its letter, and its name where there is room for it.
    var ends = spec.series.map(function (s) { var name = s.slot.toUpperCase() + (narrow ? "" : " " + s.name); return name.length > 24 ? name.slice(0, 23) + "…" : name; });
    var P = { l: Math.max(34, Math.max.apply(null, labels.map(textW)) + 12), r: Math.max.apply(null, ends.map(textW)) + 24, t: 14, b: 30 }, PW = W - P.l - P.r, PH = H - P.t - P.b, step = PW / Math.max(1, n - 1);
    function x(i) { return P.l + i * step; }
    function y(v) { return P.t + PH * (1 - (v - sc.lo) / ((sc.hi - sc.lo) || 1)); }
    function text(attrs, value) { var el = svgEl("text", attrs); el.textContent = value; svg.appendChild(el); }
    var svg = svgEl("svg", { viewBox: "0 0 " + W + " " + H, width: W, height: H, class: "trk-chart cmp-chart", role: "img", "aria-label": spec.label, tabindex: "0" });
    var defs = svgEl("defs");
    defs.appendChild(S.gapPattern(id)); svg.appendChild(defs);
    sc.ticks.forEach(function (v, i) {
      svg.appendChild(svgEl("line", { x1: P.l, x2: P.l + PW, y1: y(v), y2: y(v), class: v === 0 ? "trk-axis" : "trk-grid" }));
      text({ x: P.l - 8, y: y(v) + 4, class: "trk-tick", "text-anchor": "end" }, labels[i]);
    });
    // Stretches without a value for anyone are hatched; where only one line has none, that line stops and goes on later.
    for (var a = 0; a < n; a++) {
      var b = a;
      while (b < n && spec.series.every(function (s) { return s.values[b] == null; })) b++;
      if (b === a) continue;
      var xa = Math.max(P.l, x(a) - step), xb = Math.min(P.l + PW, x(b));
      svg.appendChild(svgEl("rect", { x: xa, y: P.t, width: Math.max(1, xb - xa), height: PH, fill: "url(#" + id + ")", class: "trk-gap" }));
      if (xb - xa >= 96) text({ x: (xa + xb) / 2, y: P.t + PH / 2 + 4, class: "trk-gap-label", "text-anchor": "middle" }, t("trk.chartNoData"));
      a = b;
    }
    // Axis texts: every k-th of the points that have one, so that they never touch.
    var marked = spec.points.map(function (p, i) { return i; }).filter(function (i) { return spec.points[i].tick; });
    if (marked.length) {
      var wide = Math.max.apply(null, marked.map(function (i) { return textW(spec.points[i].tick); })) + 14, apart = marked.length > 1 ? (x(marked[marked.length - 1]) - x(marked[0])) / (marked.length - 1) : PW, every = Math.max(1, Math.ceil(wide / Math.max(1, apart)));
      marked.forEach(function (i, k) { if (k % every === 0) text({ x: Math.min(W - wide / 2, Math.max(wide / 2, x(i))), y: H - 8, class: "trk-tick", "text-anchor": "middle" }, spec.points[i].tick); });
    }
    var tail = spec.series.map(function (s) { for (var i = n - 1; i >= 0; i--) if (s.values[i] != null) return i; return 0; });
    var at = C.spread(spec.series.map(function (s, k) { return y(s.values[tail[k]]); }), 16, P.t + 4, P.t + PH - 2);
    spec.series.forEach(function (s, k) {
      var d = "", pen = false, group = svgEl("g", { class: "cmp-" + s.slot });
      s.values.forEach(function (v, i) {
        if (v == null) { pen = false; return; }
        d += (pen ? " L" : " M") + x(i).toFixed(1) + " " + y(v).toFixed(1);
        if (!pen && (i === n - 1 || s.values[i + 1] == null)) group.appendChild(svgEl("circle", { cx: x(i), cy: y(v), r: 2.5, class: "cmp-dot" }));
        pen = true;
      });
      group.appendChild(svgEl("path", { d: d.trim(), class: "cmp-path" }));
      var ex = x(tail[k]), ey = y(s.values[tail[k]]), lx = P.l + PW + 16;
      group.appendChild(svgEl("path", { d: "M" + ex.toFixed(1) + " " + ey.toFixed(1) + " L" + (lx - 3) + " " + at[k].toFixed(1), class: "cmp-lead" }));
      group.appendChild(svgEl("circle", { cx: ex, cy: ey, r: 4.5, class: "cmp-dot" }));
      var name = svgEl("text", { x: lx, y: at[k] + 4, class: "cmp-end" }); name.textContent = ends[k]; group.appendChild(name);
      svg.appendChild(group);
    });
    // Pointer and arrow keys: a line across the chart and the values of all entries at that place.
    var cross = svgEl("line", { y1: P.t, y2: P.t + PH, class: "trk-cross", visibility: "hidden" }), focus = -1;
    svg.appendChild(cross);
    var rings = spec.series.map(function (s) { var g = svgEl("g", { class: "cmp-" + s.slot }), c = svgEl("circle", { r: 5.5, class: "cmp-ring", visibility: "hidden" }); g.appendChild(c); svg.appendChild(g); return c; });
    function show(i) {
      focus = i;
      cross.setAttribute("x1", x(i)); cross.setAttribute("x2", x(i)); cross.setAttribute("visibility", "visible");
      clear(tip).appendChild(h("span", { class: "trk-tip-title", text: spec.points[i].title }));
      spec.series.forEach(function (s, k) {
        var v = s.values[i];
        if (v == null) rings[k].setAttribute("visibility", "hidden");
        else { rings[k].setAttribute("cx", x(i)); rings[k].setAttribute("cy", y(v)); rings[k].setAttribute("visibility", "visible"); }
        tip.appendChild(h("span", { class: "cmp-tip-row" }, mark(s.slot), h("span", { class: "cmp-tip-name", text: s.name }), h("strong", { text: v == null ? t("trk.chartNoData") : spec.fmt(v) })));
      });
      tip.hidden = false;
      var real = box.clientWidth || W, px = x(i) / W * real, half = tip.offsetWidth / 2;
      // Beside the place, so that the lines under it stay visible; on a phone there is no room beside it, so above the chart.
      var left = narrow ? px - half : px + 12 + half * 2 <= real ? px + 12 : px - 12 - half * 2;
      tip.style.left = Math.max(0, Math.min(real - half * 2, left)) + "px";
      tip.style.top = (narrow ? -tip.offsetHeight - 4 : P.t) + "px";
    }
    function hide() { focus = -1; tip.hidden = true; [cross].concat(rings).forEach(function (el) { el.setAttribute("visibility", "hidden"); }); }
    svg.addEventListener("pointermove", function (ev) {
      var r = svg.getBoundingClientRect(), px = (ev.clientX - r.left) / r.width * W;
      if (px < P.l - 8 || px > P.l + PW + 8) hide(); else show(Math.min(n - 1, Math.max(0, Math.round((px - P.l) / step))));
    });
    svg.addEventListener("pointerdown", function (ev) { var r = svg.getBoundingClientRect(); show(Math.min(n - 1, Math.max(0, Math.round(((ev.clientX - r.left) / r.width * W - P.l) / step)))); });
    svg.addEventListener("pointerleave", hide);
    svg.addEventListener("blur", hide);
    svg.addEventListener("focus", function () { if (focus < 0) show(n - 1); });
    svg.addEventListener("keydown", function (ev) {
      var to = { ArrowLeft: Math.max(0, (focus < 0 ? n : focus) - 1), ArrowRight: Math.min(n - 1, focus + 1), Home: 0, End: n - 1 }[ev.key];
      if (to != null) { ev.preventDefault(); show(to); } else if (ev.key === "Escape") hide();
    });
    return svg;
  }

  // ---------------------------------------------------------------- "Compare with ..."
  /** Three more names that fit the first entry: the ranking's neighbours, similar worlds, guilds of a similar size. */
  function more(found, at) {
    var box = h("div", { class: "cmp-more" }), me = found[0], kind = choice.kind;
    if (!me || choice.entries.length > 3) return null;
    var taken = found.map(function (e) { return e.rec.id || e.rec.name; }), listed = true, ask;
    if (kind === "worlds") ask = get("worlds").then(function (j) { return C.similarWorlds(j.data, me.rec, taken, 3); });
    else if (kind === "guilds") ask = get("guild-rankings?kind=largest&limit=100&world=" + enc(me.rec.world)).then(function (j) { return C.similarGuilds(j.data.map(function (x) { return x.guild; }), me.rec, taken, 3); });
    else ask = me.rec.world ? get("rankings?kind=xp&period=week&limit=100&world=" + enc(me.rec.world)).then(function (j) {
      listed = j.data.entries.some(function (e) { return e.character.id === me.rec.id; });
      return C.neighbours(j.data.entries, me.rec, taken, 3);
    }) : Promise.resolve([]);
    ask.then(function (list) {
      if (at !== turn || !list.length) return;
      S.add(box, [h("h2", { class: "cmp-more-title", text: t("cmp.more.title") }), h("p", { class: "field-hint", text: listed ? t("cmp.more." + kind, { name: me.name }) : t("cmp.more.top", { world: me.rec.world }) }), h("div", { class: "chips" }, list.map(function (x) {
        records[recordKey(kind, x.name)] = x;
        var c = C.withName(choice, x.name);
        return c ? link(c, { class: "chip", "aria-label": t("cmp.more.add", { name: x.name }) }, "+ ", x.name) : null;
      }))]);
    }).catch(function () { /* a suggestion only */ });
    return box;
  }

  // ---------------------------------------------------------------- start
  clear(root);
  if (!S.available()) { root.appendChild(S.errorBox({ kind: "unconfigured" })); return; }
  S.add(root, [bar, out]);
  draw();
})();
