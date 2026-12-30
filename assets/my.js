/*
 * My Tibia (my/): what is new about the characters, guilds, worlds and creatures the visitor follows (follow.js), and what changed
 * since the last visit. The home page shows the first four entries with the same loaders (TFMy.load, TFMy.brief).
 *
 * Three parts:
 *   rules    pure functions (tests/unit/my.test.mjs): what an answer of the tracker says about an entry, what differs from the
 *            last visit, sorting, and the small rules of the home page (home.js): one week for all lists, digits, first sentences
 *   loaders  at most four requests at a time, none while the page is hidden; an entry that fails does not touch the others
 *   page     runs only where [data-my-app] is
 *
 * Kept in the browser (localStorage "tf-my"): the chosen order and two small snapshots of the followed entries (level, XP, number
 * of deaths, members ...): the one of the last visit, to compare with, and the newest one.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(require("./stats-core.js")); return; }
  root.TFMyRules = factory(root.TFRecord);
})(typeof self !== "undefined" ? self : this, function (REC) {   // stats-core.js: what the record of a character says
  "use strict";
  var DAY = 86400000, KEY = "tf-my", NEW_VISIT = 30 * 60000, SORTS = ["added", "name", "online", "xp"];
  function isNum(v) { return typeof v === "number" && isFinite(v); }
  function iso(ms) { return new Date(ms).toISOString().slice(0, 10); }
  function minus(a, b) { return isNum(a) && isNum(b) ? a - b : null; }
  /** The date n days after (before) a date "2026-12-27". */
  function addDays(day, n) { return iso(Date.parse(day + "T12:00:00Z") + n * DAY); }

  // ---------------------------------------------------------------- what the answers say; unknown stays null, never 0
  /**
   * A character: profile (characters/{id}), xp (.../xp), deaths (.../deaths?limit=1, with its meta) and lists ("current" of
   * .../highscores), the last three may be null. yesterday: the last full day; week: the last 7 full days (days: how many of them are
   * recorded); today: what came since the last server save. The same rules as on the character page and in Compare (TFRecord).
   * online: null when the world's list was not read in the last 30 minutes.
   */
  function character(profile, xp, deaths, today, now, lists) {
    var saves = REC.saves(xp), last = REC.current(xp, lists), level = isNum(profile.level) ? profile.level : last.level;
    var day = REC.lastDays(saves, "xp", 1, today), week = REC.lastDays(saves, "xp", 7, today), levels = REC.lastDays(saves, "level", 7, today), soFar = REC.todaySoFar(saves, last, today);
    if (day && day.last !== addDays(today, -1)) day = null;   // the newest list is still on its way: that would be the day before
    var on = profile.online_now, asOf = Date.parse(profile.as_of || "");
    var list = (deaths && deaths.data && deaths.data.deaths) || null, meta = (deaths && deaths.meta) || {};
    return {
      kind: "character", id: profile.id, name: profile.name, world: profile.world, vocation: profile.vocation, level: level,
      online: on ? true : isNum(asOf) && now - asOf <= 30 * 60000 ? false : null, onlineSince: on ? on.since_at_least || on.since_at_most || null : null, asOf: profile.as_of || null,
      xp: last.xp, xpAt: last.xpAt, rank: last.rank, rankAt: last.rankAt, today: soFar.xp == null ? null : { xp: soFar.xp }, yesterday: day ? { xp: day.gain } : null,
      week: week ? { xp: week.gain, days: week.days, levels: levels && levels.days === week.days ? levels.gain : null, places: saves[week.start] ? minus(saves[week.start].rank, last.rank) : null } : null,
      deaths: list ? (isNum(meta.all_total) ? meta.all_total : null) : null, deathsKnown: !!list,
      lastDeath: list && list.length ? { at: list[0].at, level: list[0].level, by: ((list[0].killers || [])[0] || {}).name || null } : null
    };
  }
  /** A guild: profile (guilds/{id}) and history (.../history?period=30d, may be null); joins and leaves of the last 7 recorded days. */
  function guild(g, history) {
    var days = ((history && history.series) || []).slice(-7), known = days.filter(function (d) { return isNum(d.joined) && isNum(d.left); });
    function sum(k) { return known.length ? known.reduce(function (n, d) { return n + d[k]; }, 0) : null; }
    var st = g.stats || {};
    return { kind: "guild", id: g.id, name: g.name, world: g.world, state: g.state, logo: g.logo_url || null, members: isNum(g.members) ? g.members : null,
      online: isNum(g.players_online) ? g.players_online : null, readAt: g.profile_updated || null, joined: sum("joined"), left: sum("left"), days: known.length,
      gained: isNum(st.gained) ? st.gained : null, lost: isNum(st.lost) ? st.lost : null };
  }
  /** A world: its entry in TibiaData's list and the recorded details (worlds/{name}, may be null); usual: insights.js usualForHour. */
  function world(live, detail, usual) {
    var rec = detail && detail.details && detail.details.record;
    return { kind: "world", name: live ? live.name : detail.name, location: (live || detail).location || null, pvp: (live || detail).pvp_type || null, status: live ? live.status : null,
      players: live && isNum(live.players_online) ? live.players_online : null, usual: usual || null, record: rec && isNum(rec.players) ? rec.players : null, recordAt: rec ? rec.at : null };
  }
  /** A creature: its recorded kills (killstats/creatures/{race}, may be null) with the days as the API labels them. */
  function creature(name, race, kills, boostedToday) {
    var known = ((kills && kills.series) || []).filter(function (d) { return isNum(d.killed); }), last = known[known.length - 1] || null, before = known.slice(-8, -1);
    var boosts = (kills && kills.boosted_days) || [];
    return { kind: "creature", name: name, id: race || null, boosted: boostedToday, killRace: kills ? kills.race : null, day: last ? last.day : null, killed: last ? last.killed : null, players: last ? last.players_killed : null,
      average: before.length >= 5 ? before.reduce(function (n, d) { return n + d.killed; }, 0) / before.length : null, lastBoost: boosts.length ? boosts[boosts.length - 1] : null };
  }
  /** A boss: creature() without the average, which says nothing about a few kills; week: Tibia's kills of the last 7 days on all worlds. */
  function boss(name, kills, canBeBoosted, boostedToday) {
    var f = creature(name, null, kills, canBeBoosted ? boostedToday : false), latest = kills ? kills.worlds_latest || [] : null;
    var hits = ((kills && kills.series) || []).filter(function (d) { return d.killed > 0; });
    f.boss = true; f.boostable = canBeBoosted; f.average = null;
    f.week = latest ? latest.reduce(function (n, w) { return n + (w.week_killed || 0); }, 0) : null;
    f.weekWorlds = latest ? latest.filter(function (w) { return w.week_killed > 0; }).length : null;
    f.lastKill = hits.length ? hits[hits.length - 1].day : null;
    return f;
  }

  // ---------------------------------------------------------------- since the last visit
  /** The few values of an entry that are kept for the next visit. */
  function snapshot(f, today) {
    if (f.kind === "character") return { n: f.name, w: f.world, l: f.level, x: f.xp, d: f.deaths };
    if (f.kind === "guild") return { n: f.name, m: f.members, g: f.gained, o: f.lost };
    if (f.kind === "world") return { r: f.record };
    return { b: f.boosted ? today : null };
  }
  /** What is different from the snapshot of the last visit: [{type, from, to} or {type, n}]; nothing without a snapshot. */
  function differences(before, f, today) {
    var out = [];
    if (f.kind === "creature") { if (f.boosted && (!before || before.b !== today)) out.push({ type: "boosted" }); return out; }
    if (!before) return out;
    function moved(type, a, b) { if (a != null && b != null && a !== b) out.push({ type: type, from: a, to: b }); }
    function more(type, a, b) { if (isNum(a) && isNum(b) && b > a) out.push({ type: type, n: b - a }); }
    if (f.kind === "character") {
      moved("renamed", before.n, f.name); moved("world", before.w, f.world); moved("level", before.l, f.level);
      if (isNum(before.x) && isNum(f.xp) && before.x !== f.xp) out.push({ type: "xp", n: f.xp - before.x });
      more("deaths", before.d, f.deaths);
    } else if (f.kind === "guild") {
      moved("renamed", before.n, f.name); more("joined", before.g, f.gained); more("left", before.o, f.lost); moved("members", before.m, f.members);
    } else moved("record", before.r, f.record);
    return out;
  }
  function visits(raw) {
    var j = null;
    try { j = JSON.parse(raw || "null"); } catch (e) { j = null; }
    function snap(s) { return s && typeof s === "object" && isNum(s.at) && s.items && typeof s.items === "object" ? { at: s.at, items: s.items } : null; }
    j = j && typeof j === "object" ? j : {};
    return { v: 1, sort: SORTS.indexOf(j.sort) >= 0 ? j.sort : "added", base: snap(j.base), last: snap(j.last) };
  }
  /** Opening the page: after 30 minutes the newest snapshot becomes the one to compare with, so a reload keeps the comparison. */
  function open(store, now) {
    if (store.last && (now - store.last.at >= NEW_VISIT || store.last.at > now)) store.base = store.last;
    return store;
  }
  /** The snapshots after loading; an entry that could not be loaded keeps its old one, one no longer followed is dropped. */
  function close(store, now, fresh, keys) {
    var items = {}, old = (store.last && store.last.items) || {};
    keys.forEach(function (k) { var s = fresh[k] || old[k]; if (s) items[k] = s; });
    store.last = { at: now, items: items };
    return store;
  }

  /** The entries in the chosen order; what an entry has no value for comes last. facts: key -> facts. */
  function sorted(entries, facts, sort, keyOf) {
    function value(x) {
      var f = facts[keyOf(x)];
      if (sort === "online") return !f ? null : f.kind === "character" ? (f.online ? 1 : 0) : f.kind === "guild" ? f.online : f.kind === "world" ? f.players : f.boosted ? 1 : 0;
      if (sort === "xp") return !f ? null : f.kind === "character" ? (f.yesterday ? f.yesterday.xp : null) : f.kind === "guild" ? minus(f.joined, f.left) : f.kind === "world" ? f.players : f.killed;
      return null;
    }
    return entries.map(function (x, i) { return { x: x, i: i, v: value(x), n: x.name.toLowerCase() }; }).sort(function (a, b) {
      if (sort === "added") return a.i - b.i;
      if (sort !== "name" && a.v !== b.v) return a.v == null ? 1 : b.v == null ? -1 : b.v - a.v;
      return a.n < b.n ? -1 : a.n > b.n ? 1 : a.i - b.i;
    }).map(function (o) { return o.x; });
  }

  // ---------------------------------------------------------------- the home page's rules
  /** The last Monday-to-Sunday week that a list ending on lastDay covers completely: {from, to, key: "2026-W51"}. */
  function fullWeek(lastDay) {
    var ms = Date.parse(lastDay + "T12:00:00Z");
    if (!isNum(ms)) return null;
    var to = ms - (new Date(ms).getUTCDay() % 7) * DAY, thursday = to - 3 * DAY, year = new Date(thursday).getUTCFullYear();
    var week = Math.floor((thursday - Date.UTC(year, 0, 1)) / DAY / 7) + 1;
    return { from: iso(to - 6 * DAY), to: iso(to), key: year + "-W" + (week < 10 ? "0" : "") + week };
  }
  /** The fewest digits after the point (from min to 3) with which different values look different: "4.02B" and "3.98B", not "4B" twice. */
  function digits(values, write, min) {
    var list = values.filter(isNum).filter(function (v, i, a) { return a.indexOf(v) === i; });
    for (var d = min || 0; d < 3; d++) {
      var seen = {}, twice = false;
      list.forEach(function (v) { var s = write(v, d); twice = twice || seen[s]; seen[s] = true; });
      if (!twice) return d;
    }
    return 3;
  }
  /** The first sentence of an article that says something (over 25 characters), at most max characters, cut between words. */
  function firstSentence(text, max) {
    var s = String(text || "").replace(/\s+/g, " ").trim(), out = "", rest = s, m;
    while ((m = /^(.*?[.!?]["')\u201d]?)(?:\s+(?=["'(\u201c]?[A-Z])|$)/.exec(rest))) {
      out += (out ? " " : "") + m[1];
      rest = rest.slice(m[0].length);
      if (out.length > 25 || !rest) break;
    }
    out = out || s;
    max = max || 160;
    return out.length <= max ? out : out.slice(0, max).replace(/\s+\S*$/, "").replace(/[\s,;:.!?-]+$/, "") + "\u2026";
  }

  return { KEY: KEY, SORTS: SORTS, NEW_VISIT: NEW_VISIT, addDays: addDays, character: character, guild: guild, world: world, creature: creature, boss: boss, snapshot: snapshot, differences: differences,
    visits: visits, open: open, close: close, sorted: sorted, fullWeek: fullWeek, digits: digits, firstSentence: firstSentence };
});

(function () {
  "use strict";
  if (typeof window === "undefined") return;   // the unit tests load the rules only
  var TF = window.TF, S = window.TFStats, API = window.TFData, I = window.TFInsights, FL = window.TFFollow, R = window.TFMyRules, F = window.TFFormulas, PICS = window.TFPictures;
  if (!TF || !S || !API || !I || !FL || !R || !F) return;
  var t = TF.t, h = S.h, num = S.num, clear = S.clear, icon = S.icon;

  // ---------------------------------------------------------------- loaders
  /** Runs at most four jobs at a time, and starts none while the page is hidden. */
  var waiting = [], running = 0;
  function next() {
    while (waiting.length && running < 4 && !document.hidden) {
      var job = waiting.shift();
      running++;
      job();
    }
  }
  function queue(fn) {
    return new Promise(function (resolve, reject) {
      waiting.push(function () { function done() { running--; next(); } fn().then(function (v) { done(); resolve(v); }, function (e) { done(); reject(e); }); });
      next();
    });
  }
  document.addEventListener("visibilitychange", next);
  function api(path) { return queue(function () { return S.api(path); }); }
  function soft(p) { return p.then(function (v) { return v; }, function () { return null; }); }
  function once(fn) { var p = null; return function () { if (!p) { p = fn(); p.then(null, function () { p = null; }); } return p; }; }
  var worldsNow = once(function () { return queue(function () { return API.get("worlds", []); }); });
  var creatureList = once(function () { return queue(function () { return API.get("creatures", []); }); });
  function nextSave(ms) { return F.FORMULAS.nextServerSave({ now: ms }).at; }
  var today = S.tibiaToday;
  var bossNow = once(function () { return queue(function () { return API.get("boostablebosses", []); }); });
  /** The names Boss Watch knows (src/library/bosses.json), asked for only when a followed creature is not in Tibia's library or in a search. */
  var bossNames = once(function () {
    return fetch(TF.site.bosses).then(function (r) { if (!r.ok) throw S.ApiError("server", r.status); return r.json(); }, function () { throw S.ApiError("network"); }).then(function (j) { return j.bosses; });
  });

  /** The tracker's id of a character or guild that was followed by its name; it is kept with the entry. */
  function idOf(x) {
    if (/^[0-9a-f-]{36}$/.test(x.id || "")) return Promise.resolve(x.id);
    var n = S.normName(x.name);
    return (x.kind === "character" ? api("search?q=" + S.enc(x.name) + "&limit=5").then(function (j) {
      var hit = (j.data.exact || []).filter(function (e) { return e.current !== false && !e.to; })[0] || (j.data.exact || [])[0];
      return hit && (hit.character ? hit.character.id : hit.id);
    }) : api("guilds?limit=5&sort=name&q=" + S.enc(x.name)).then(function (j) {
      var hit = j.data.filter(function (g) { return S.normName(g.name) === n; })[0];
      return hit && hit.id;
    })).then(function (id) {
      if (!id) throw S.ApiError("notfound", 404);
      FL.update(x, { id: id });
      return id;
    });
  }
  var LOAD = {
    character: function (x, brief) {
      return idOf(x).then(function (id) {
        var day = today();
        return Promise.all([api("characters/" + id), soft(api("characters/" + id + "/xp?from=" + R.addDays(day, -8) + "&to=" + day)), brief ? null : soft(api("characters/" + id + "/deaths?limit=1")), brief ? null : soft(api("characters/" + id + "/highscores?limit=1"))])
          .then(function (a) { return R.character(a[0].data, a[1] && a[1].data, a[2], day, Date.now(), a[3] && a[3].data.current); });
      });
    },
    guild: function (x) {
      return idOf(x).then(function (id) {
        return Promise.all([api("guilds/" + id), soft(api("guilds/" + id + "/history?period=30d"))]).then(function (a) { return R.guild(a[0].data, a[1] && a[1].data); });
      });
    },
    world: function (x, brief) {
      var path = "worlds/" + S.enc(x.name);
      return Promise.all([soft(worldsNow()), soft(api(path + "/population?period=30d")), brief ? null : soft(api(path))]).then(function (a) {
        var live = a[0] && (a[0].data.worlds.regular_worlds || []).filter(function (w) { return w.name.toLowerCase() === x.name.toLowerCase(); })[0], detail = a[2] && a[2].data;
        if (!live && !detail) throw S.ApiError(a[0] ? "notfound" : "network");
        var points = a[1] && a[1].data.series ? a[1].data.series.points : null;
        return R.world(live || null, detail, points ? I.usualForHour(points, null, a[0] && typeof a[0].dataAt === "number" ? a[0].dataAt : Date.now()) : null);
      });
    },
    creature: function (x) {
      return soft(creatureList()).then(function (r) {
        var list = r ? r.data.creatures.creature_list || [] : [], b = r && r.data.creatures.boosted;
        var hit = list.filter(function (c) { return (x.id && c.race === x.id) || FL.keyOf({ kind: "creature", name: c.name }) === FL.keyOf(x); })[0];
        if (!hit && TF.site.bosses) return soft(bossNames()).then(function (names) {
          var known = (names || []).filter(function (b) { return FL.keyOf({ kind: "creature", name: b.name }) === FL.keyOf(x); })[0];
          return known ? bossFacts(known) : other();
        });
        return other();
        function other() {
        var fromToday = r && nextSave(typeof r.dataAt === "number" ? r.dataAt : r.fetchedAt) > Date.now();   // an answer from before the last server save names yesterday's
        var boosted = !fromToday || !b || !b.name ? null : hit ? b.race === hit.race : FL.keyOf({ kind: "creature", name: b.name }) === FL.keyOf(x);
        return soft(queue(function () { return S.creatureKills(hit ? hit.name : x.name, "?period=30d"); })).then(function (j) {
          if (!hit && !j) throw S.ApiError(r ? "notfound" : "network");
          return R.creature(hit ? hit.name : x.name, hit ? hit.race : x.id, j && j.data, boosted);
        });
        }
      });
    }
  };
  function bossFacts(known) {
    return Promise.all([soft(bossNow()), soft(api("killstats/creatures/" + S.enc(known.name) + "?period=30d"))]).then(function (a) {
      var now = a[0] && a[0].data.boostable_bosses, key = S.normName(known.name), current = a[0] && nextSave(typeof a[0].dataAt === "number" ? a[0].dataAt : a[0].fetchedAt) > Date.now();
      var can = now && now.boostable_boss_list ? now.boostable_boss_list.some(function (b) { return S.normName(b.name) === key; }) : !!known.boostable;
      return R.boss(known.name, a[1] && a[1].data, can, current && now.boosted ? S.normName(now.boosted.name) === key : null);
    });
  }
  /** The Boss Tracker's chance of today on the visitor's world, for a boss it has a number for (boss-data.js); without one the entry stays as it is. */
  function withChance(f) {
    var B = window.TFBossData, w = S.liveWorld();
    if (!B || !TF.site.bossData) return Promise.resolve(f);
    return queue(function () { return B.file("models.json"); }).then(function (m) {
      var key = window.TFBossRules.slug(f.name), one = m.bosses[key] ? key : Object.keys(m.bosses).filter(function (k) { return S.normName(m.bosses[k].race || "") === S.normName(f.name); })[0];
      return one && queue(function () { return B.load(w); }).then(function (x) {
        var b = x.bosses.filter(function (y) { return y.key === one; })[0];
        f.tracked = b.name;
        if (b.today != null) f.chance = { p: b.today, world: x.world, last: b.last == null ? null : window.TFBossEngine.toIso(b.last) };
      });
    }).then(function () { return f; }, function () { return f; });
  }
  var percent = new Intl.NumberFormat(S.LOCALE, { style: "percent", maximumFractionDigits: 0 });
  function chanceText(p) { return p < 0.005 ? "<" + percent.format(0.01) : p > 0.995 ? ">" + percent.format(0.99) : percent.format(p); }
  /** Everything known about a followed entry; brief: only what the home page shows (fewer requests). */
  function load(x, brief) {
    return LOAD[x.kind](x, brief).then(function (f) { return f.kind === "creature" ? withChance(f) : f; }).then(function (f) {
      if (f.kind === "character" || f.kind === "guild") FL.update(x, { name: f.name, world: f.world, id: f.id });
      return f;
    });
  }

  // ---------------------------------------------------------------- what both pages show of an entry
  function href(x, f) {
    var id = (f && f.id) || x.id;
    if (x.kind === "character") return id ? S.pageHref("character", "id=" + S.enc(id)) : S.pageHref("hub", "q=" + S.enc(x.name));
    if (x.kind === "guild") return id ? S.pageHref("guilds", "id=" + S.enc(id)) : S.liveHref("guild/" + x.name);
    if (x.kind === "world") return S.liveHref("world/" + x.name);
    if (x.boss || (f && (f.boss || f.tracked))) return S.pageHref("bosses", "boss=" + S.enc((f && f.tracked) || x.name));
    return id ? S.liveHref("creature/" + id) : S.pageHref("kills", "race=" + S.enc(x.name.toLowerCase()));
  }
  function picture(x, f) {
    if (!PICS) return null;
    if (x.kind === "creature") return PICS.creature(x.name, "");
    if (x.kind === "guild") return f && f.logo && !/default_logo/.test(f.logo) ? PICS.external(f.logo) : PICS.item("mastermind shield", "");
    if (x.kind === "world") return PICS.item("crystal ball", "");
    return (f && PICS.vocation(f.vocation)) || PICS.item("viking helmet", "");
  }
  function big(n) { return n == null ? "–" : new Intl.NumberFormat(S.LOCALE, { notation: "compact", maximumFractionDigits: 2, signDisplay: "exceptZero" }).format(n); }
  function usualText(f) {
    var a = I.againstUsual(f.players, f.usual);
    return !a ? null : a.level === "usual" ? t("my.line.usualSame") : a.times >= 1.5 ? t("my.line.times", { times: S.one(a.times) }) : t("my.line." + a.level, { pct: S.pctText(Math.abs(a.pct)).replace(/^\+/, "") });
  }
  function onlineBadge(on) { return h("span", { class: "badge " + (on ? "badge-online" : "badge-offline"), text: t(on == null ? "my.line.onlineUnknown" : on ? "my.line.online" : "my.line.offline") }); }
  /** The two short lines of an entry on the home page: [first, second]. */
  function brief(f) {
    if (f.kind === "character") return [[t("my.line.level", { n: num(f.level) }), " ", onlineBadge(f.online)], f.yesterday ? t(f.today ? "my.line.xpBoth" : "my.line.xp", { n: big(f.yesterday.xp), today: f.today ? big(f.today.xp) : "" }) : f.today ? t("my.line.xpToday", { n: big(f.today.xp) }) : t("my.line.noXp")];
    if (f.kind === "guild") return [t("my.line.members", { n: num(f.members) }), f.joined == null ? "" : t("my.line.flow", { joined: num(f.joined), left: num(f.left) })];
    if (f.kind === "world") return [f.status === "offline" ? t("my.line.offline") : t("my.line.players", { n: num(f.players) }), usualText(f) || ""];
    if (f.chance) return [t("my.line.chance", { p: chanceText(f.chance.p), world: f.chance.world }), f.chance.last ? t("my.line.last", { date: S.day(f.chance.last) }) : ""];
    if (f.boss) return [t(f.boosted ? "my.line.boosted" : f.boostable && f.boosted === false ? "my.line.notBoosted" : "my.line.boss"), f.week == null ? "" : t("my.line.week", { n: num(f.week) })];
    return [t(f.boosted ? "my.line.boosted" : f.boosted === false ? "my.line.notBoosted" : "my.line.onlineUnknown"), f.killed == null ? "" : t("my.line.killed", { n: S.compact(f.killed), day: S.day(f.day) })];
  }
  window.TFMy = { load: load, brief: brief, href: href, picture: picture };

  // ================================================================ the page
  var app = document.querySelector("[data-my-app]");
  if (!app) return;
  function part(name) { return app.querySelector("[data-my-" + name + "]"); }
  var store = read(), facts = {}, failed = {}, fresh = {}, loading = 0, busy = [], undo = null;
  function read() { var raw = null; try { raw = localStorage.getItem(R.KEY); } catch (e) { raw = null; } return R.open(R.visits(raw), Date.now()); }
  function save() { try { localStorage.setItem(R.KEY, JSON.stringify(store)); } catch (e) { /* the next visit has nothing to compare with */ } }

  // ---------------------------------------------------------------- one card per entry: the same rows while loading and after
  function row(label, value, note) { return h("div", null, h("dt", { text: label }), h("dd", null, value, note ? h("span", { class: "my-note" }, note) : null)); }
  function wait() { return h("span", { class: "my-wait", "aria-hidden": "true" }); }
  function gain(g, key) {
    if (!g || g[key] == null) return t("my.unknown");
    return h("span", { title: S.net(g[key]) }, S.change(g[key], key === "xp" ? big(g[key]) : S.net(g[key])));
  }
  var ROWS = {
    character: function (f) {
      return [[t("my.row.level"), f && num(f.level), f && f.week && f.week.levels && f.week.days === 7 ? t("my.row.in7days", { n: S.net(f.week.levels) }) : null, true],
        [t("my.row.rank"), f && (f.rank == null ? t("my.row.noRank") : num(f.rank)), f ? [f.week && f.week.places && f.week.days === 7 ? t(f.week.places > 0 ? "my.row.up" : "my.row.down", { n: num(Math.abs(f.week.places)) }) : null, f.rankAt && f.rank != null ? t("my.row.readAt", { time: S.whenShort(f.rankAt) }) : null].filter(Boolean).join(" · ") : null, true],
        [t("my.row.xpYesterday"), f && gain(f.yesterday, "xp"), f && f.today ? t("my.row.today", { n: big(f.today.xp) }) : null, true],
        [t("my.row.xpWeek"), f && gain(f.week, "xp"), f && f.week && f.week.days < 7 ? t("trk.daysKnown", { n: num(f.week.days), total: num(7) }) : null],
        [t("my.row.lastDeath"), f && (f.lastDeath ? S.when(f.lastDeath.at) : t(f.deathsKnown ? "my.row.noDeath" : "my.unknown")),
          f && f.lastDeath ? t("my.row.deathBy", { level: num(f.lastDeath.level), killer: f.lastDeath.by || "–" }) : null]];
    },
    guild: function (f) {
      return [[t("my.row.members"), f && num(f.members)], [t("my.row.online"), f && num(f.online), f && f.readAt && f.online != null ? t("my.row.readAt", { time: S.whenShort(f.readAt) }) : null, true],
        [t("my.row.joined"), f && num(f.joined)], [t("my.row.left"), f && num(f.left)]];
    },
    world: function (f) {
      return [[t("my.row.players"), f && num(f.players), f && usualText(f), true], [t("my.row.usual"), f && (f.usual ? num(Math.round(f.usual.median)) : t("my.unknown"))],
        [t("my.row.record"), f && num(f.record), f && f.recordAt ? S.whenDay(f.recordAt) : null, true]];
    },
    creature: function (f) {
      if (f && f.chance) return [[t("my.row.chance"), chanceText(f.chance.p), t("my.row.chanceOn", { world: f.chance.world })], [t("my.row.lastRecord"), f.chance.last ? S.day(f.chance.last) : t("my.row.noKill")],
        [t("my.row.weekKills"), f.boss ? f.week == null ? t("my.unknown") : num(f.week) : f.killed == null ? t("my.unknown") : num(f.killed), f.boss && f.weekWorlds ? t("my.row.weekWorlds", { n: num(f.weekWorlds) }) : null],
        f.boostable ? [t("my.row.boosted"), t(f.boosted ? "my.row.yes" : f.boosted === false ? "my.row.no" : "my.unknown")] : null].filter(function (r) { return r && (f.boss || r[0] !== t("my.row.weekKills")); });
      if (f && f.boss) return [[t("my.row.weekKills"), f.week == null ? t("my.unknown") : num(f.week), f.weekWorlds ? t("my.row.weekWorlds", { n: num(f.weekWorlds) }) : null],
        [t("my.row.lastKill"), f.lastKill ? S.day(f.lastKill) : t(f.week == null ? "my.unknown" : "my.row.noKill")],
        f.boostable ? [t("my.row.boosted"), t(f.boosted ? "my.row.yes" : f.boosted === false ? "my.row.no" : "my.unknown")] : null].filter(Boolean);
      return [[t("my.row.boosted"), f && t(f.boosted ? "my.row.yes" : f.boosted === false ? "my.row.no" : "my.unknown"), f && !f.boosted && f.lastBoost ? t("my.row.lastBoost", { day: S.day(f.lastBoost) }) : null],
        [f && f.day ? t("my.row.killedOn", { day: S.day(f.day) }) : t("my.row.killed"), f && (f.killed == null ? t("my.unknown") : num(f.killed))],
        [t("my.row.average"), f && (f.average == null ? t("my.unknown") : num(Math.round(f.average)))]];
    }
  };
  function region(r) { var k = "js.region." + String(r || "").toLowerCase().replace(/\s+/g, ""), v = t(k); return !r ? "" : v === k ? r : v; }
  function subline(x, f) {
    if (x.kind === "world") return f ? [region(f.location), f.pvp].filter(Boolean).join(" · ") : "";
    if (x.kind === "creature") return "";
    var w = (f && f.world) || x.world;
    return [w ? h("a", { href: S.liveHref("world/" + w), text: w }) : null, f && f.vocation ? (w ? " · " : "") + f.vocation : null];
  }
  function fill(li, x) {
    var k = FL.keyOf(x), f = facts[k], bad = failed[k], gone = f && f.kind === "guild" && f.state === "unavailable";
    var body = bad ? h("div", { class: "my-failed" }, h("p", { text: t(bad.kind === "notfound" ? "my.failed.notfound" : "my.failed.text") }),
      bad.kind === "notfound" ? null : h("button", { type: "button", class: "btn btn-small", onclick: function () { delete failed[k]; fill(li, x); one(x); } }, t("js.retry")))
      : h("dl", { class: "my-facts" }, ROWS[x.kind](f || null).map(function (r) { return row(r[0], f ? r[1] : wait(), f ? r[2] : r[3] ? "\u00a0" : null); }));
    clear(li);
    li.setAttribute("aria-busy", f || bad ? "false" : "true");
    S.add(li, [h("div", { class: "my-card-head" }, picture(x, f), h("div", { class: "my-card-name" }, h("h3", null, h("a", { href: href(x, f) }, x.name)),
      h("p", null, x.kind === "character" && f ? [onlineBadge(f.online), " "] : null, x.kind === "creature" && f && f.boosted ? h("span", { class: "badge badge-online", text: t("my.line.boosted") }) : null,
        gone ? h("span", { class: "badge badge-offline", text: t("my.gone") }) : null,
        x.kind === "world" && FL.myWorld() === x.name ? [h("span", { class: "badge badge-offline", text: t("my.world.badge") }), " "] : null, subline(x, f))),
      h("button", { type: "button", class: "btn btn-small btn-quiet my-remove", "aria-label": t("my.remove", { name: x.name }), title: t("my.remove", { name: x.name }), onclick: function () { drop(x); } }, icon("x"))), body]);
  }
  function drawLists() {
    var box = part("lists"), entries = FL.list(), focus = document.activeElement && document.activeElement.closest && document.activeElement.closest("[data-key]");
    var had = focus ? focus.getAttribute("data-key") : null, link = focus && document.activeElement.tagName === "A";
    clear(box).style.minHeight = "";   // reserved before the first paint (my.html)
    FL.KINDS.forEach(function (kind) {
      var list = R.sorted(entries.filter(function (x) { return x.kind === kind; }), facts, store.sort, FL.keyOf);
      if (!list.length) return;
      box.appendChild(h("section", { class: "my-group", "data-n": String(Math.min(3, list.length)), "aria-labelledby": "my-" + kind }, h("h2", { id: "my-" + kind }, t("my.kind." + kind), " ", h("span", { class: "my-count", text: num(list.length) })),
        h("ul", { class: "my-cards" }, list.map(function (x) { var li = h("li", { class: "my-card", "data-key": FL.keyOf(x) }); fill(li, x); return li; }))));
    });
    if (had) { var again = cardOf(had); if (again) again.querySelector(link ? "a" : "button").focus({ preventScroll: true }); }
    var any = entries.length > 0;
    part("empty").hidden = any; part("since").hidden = !any; part("tools").hidden = !any;
    part("total").textContent = t("my.total", { n: num(entries.length), max: num(FL.MAX) });
    part("export").disabled = !any; part("clear").disabled = !any;
    part("kept").hidden = FL.saved();
  }
  function cardOf(k) { return Array.prototype.filter.call(app.querySelectorAll("[data-key]"), function (el) { return el.getAttribute("data-key") === k; })[0] || null; }

  // ---------------------------------------------------------------- since the last visit
  function difference(d) {
    if (d.type === "boosted") return t("my.since.boosted");
    if (d.type === "xp") return t("my.since.xp", { n: big(d.n) });
    if (d.n != null) return t("my.since." + d.type, { n: num(d.n) });
    return t("my.since." + d.type, { from: typeof d.from === "number" ? num(d.from) : d.from, to: typeof d.to === "number" ? num(d.to) : d.to });
  }
  /** One line per entry, those with news first, six at once: the block has the same height while the numbers arrive. */
  function drawSince() {
    var box = part("since-list"), base = store.base, day = today(), news = [], rest = [];
    FL.list().forEach(function (x) {
      var k = FL.keyOf(x), f = facts[k], d = f ? R.differences(base && base.items[k], f, day) : [];
      if (!base && !d.length) return;
      var text = d.length ? d.map(difference).join(", ") : f ? t("my.since.none") : failed[k] ? t(failed[k].kind === "notfound" ? "my.line.notFound" : "my.line.failed") : null;
      (d.length ? news : rest).push(h("li", { class: d.length ? null : "my-same" }, picture(x, f), h("p", null, h("a", { href: href(x, f), text: x.name }), ": ", text || wait())));
    });
    var lines = news.concat(rest);
    part("since-when").textContent = loading ? t("my.since.loading") : base ? t("my.since.when", { time: S.when(new Date(base.at).toISOString()) }) : t("my.since.first");
    clear(box);
    if (lines.length) box.appendChild(h("ul", { class: "my-news" }, lines.slice(0, 6)));
    if (lines.length > 6) box.appendChild(h("details", { class: "trk-about" }, h("summary", { text: t("my.since.more", { n: num(lines.length - 6) }) }), h("ul", { class: "my-news" }, lines.slice(6))));
    part("since").setAttribute("aria-busy", loading ? "true" : "false");
  }

  // ---------------------------------------------------------------- loading
  function one(x) {
    var k = FL.keyOf(x);
    loading++;
    busy.push(x);
    return load(x).then(function (f) { return { f: f }; }, function (e) {
      if (!e || !e.kind) { if (TF.dev) console.error(e); e = { kind: "server" }; }
      return { e: e };
    }).then(function (r) {
      loading--;
      busy.splice(busy.indexOf(x), 1);
      // A renamed character has another name in the list by now, and so another key: its snapshots move along.
      var entry = FL.list().filter(function (y) { return FL.same(x, y) || (!!r.f && !!r.f.id && y.kind === x.kind && y.id === r.f.id); })[0], key = entry ? FL.keyOf(entry) : k;
      if (key !== k) [store.base, store.last].forEach(function (s) { if (s && s.items[k]) { s.items[key] = s.items[k]; delete s.items[k]; } });
      if (r.f) { facts[key] = r.f; delete failed[key]; fresh[key] = R.snapshot(r.f, today()); } else failed[key] = r.e;
      var li = entry && (cardOf(key) || cardOf(k));
      if (li) { li.setAttribute("data-key", key); fill(li, entry); }
      drawSince();
      if (loading) return;
      R.close(store, Date.now(), fresh, FL.list().map(FL.keyOf));
      save();
      if (store.sort === "online" || store.sort === "xp") drawLists();
      part("asof").textContent = t("my.asOf", { time: S.when(new Date().toISOString()) });
    });
  }
  function loadAll() {
    facts = {}; failed = {};
    drawLists();
    var list = FL.list();
    list.forEach(one);
    drawSince();
    if (!list.length) suggest();
  }

  // ---------------------------------------------------------------- removing, with a way back
  function drop(x) {
    var before = FL.list(), li = cardOf(FL.keyOf(x)), near = li && (li.nextElementSibling || li.previousElementSibling), nearKey = near && near.getAttribute("data-key");
    FL.remove(x);
    message(t("my.removed", { name: x.name }), before);
    var to = nearKey && cardOf(nearKey);
    (to ? to.querySelector(".my-remove") : part("status").querySelector("button")).focus();
  }
  function message(text, back) {
    var box = part("status");
    undo = back || null;
    clear(box);
    S.add(box, [h("span", { text: text }), back ? h("button", { type: "button", class: "btn btn-small", onclick: function () {
      // The focus goes to what came back, not to the search field at the top.
      var list = undo, had = FL.list().map(FL.keyOf);
      message(t("my.restored"));
      if (list) FL.replace(list);
      var back = (list || []).map(FL.keyOf).filter(function (k) { return had.indexOf(k) < 0; })[0], li = back && cardOf(back);
      (li ? li.querySelector(".my-remove") : part("q")).focus();
    } }, t("my.undo")) : null]);
    box.hidden = false;
  }

  // ---------------------------------------------------------------- finding something to follow
  function option(x, note) {
    return h("li", { class: "my-option" }, picture(x), h("span", { class: "my-option-name" }, h("a", { href: href(x), text: x.name }), h("span", { class: "my-note", text: note })), FL.button(x));
  }
  function person(c) { return { kind: "character", name: c.name, world: c.world, id: c.id }; }
  function personNote(c) { return [t("my.one.character"), c.world, c.level ? t("my.line.level", { n: num(c.level) }) : null].filter(Boolean).join(" · "); }
  function find(q) {
    var box = part("results"), n = q.toLowerCase(), found = [], errors = 0;
    clear(box).appendChild(h("p", { class: "my-quiet", role: "status", text: t("js.loading") }));
    function none() { errors++; return null; }
    Promise.all([worldsNow().catch(none), creatureList().catch(none), api("search?q=" + S.enc(q) + "&limit=6").catch(none), api("guilds?limit=4&sort=members&order=desc&q=" + S.enc(q)).catch(none), soft(bossNames())]).then(function (a) {
      if (part("q").value.trim() !== q) return;
      var seen = {};
      if (a[2]) (a[2].data.exact || []).concat(a[2].data.matches || []).forEach(function (e) {
        var c = e.character || { id: e.id, name: e.c || e.name };
        if (!c.id || !c.name || seen[c.id] || Object.keys(seen).length >= 5) return;
        seen[c.id] = true;
        found.push(option(person(c), personNote(c)));
      });
      if (a[3]) a[3].data.forEach(function (g) { found.push(option({ kind: "guild", name: g.name, world: g.world, id: g.id }, [t("my.one.guild"), g.world].filter(Boolean).join(" · "))); });
      if (a[0]) (a[0].data.worlds.regular_worlds || []).filter(function (w) { return w.name.toLowerCase().indexOf(n) === 0; }).slice(0, 3).forEach(function (w) { found.push(option({ kind: "world", name: w.name }, t("my.one.world") + " · " + region(w.location))); });
      if (a[1]) (a[1].data.creatures.creature_list || []).filter(function (c) { return c.name.toLowerCase().indexOf(n) >= 0; }).slice(0, 4).forEach(function (c) { found.push(option({ kind: "creature", name: c.name, id: c.race }, t("my.one.creature"))); });
      if (a[4]) a[4].filter(function (b) { return !b.unlisted && b.name.toLowerCase().indexOf(n) >= 0; }).slice(0, 4).forEach(function (b) { found.push(option({ kind: "creature", name: b.name, boss: true }, t("my.one.boss"))); });
      clear(box);
      if (found.length) box.appendChild(h("ul", { class: "my-options" }, found));
      else if (errors < 4) box.appendChild(S.empty(t("my.add.none", { q: q })));
      if (errors) box.appendChild(h("p", { class: "notice" }, t("my.add.partly"), " ", h("button", { type: "button", class: "btn btn-small", onclick: function () { find(q); } }, t("js.retry"))));
      TF.announce(t("my.add.found", { n: num(found.length) }));
    });
  }
  /** For an empty list: the two biggest gains of the last day, the world looked at last and today's boosted creature. */
  var suggest = once(function () {
    var box = part("suggestions"), w = FL.myWorld() || (TF.site && TF.site.defaultWorld) || "Antica";
    return Promise.all([soft(api("rankings?kind=xp&period=day&limit=2")), soft(creatureList())]).then(function (a) {
      var list = ((a[0] && a[0].data.entries) || []).filter(function (e) { return e.character && e.character.name; }).slice(0, 2).map(function (e) { return option(person(e.character), t("my.suggest.gain", { n: big(e.value), world: e.character.world })); });
      list.push(option({ kind: "world", name: w }, t(FL.myWorld() ? "my.suggest.lastWorld" : "my.one.world")));
      var b = a[1] && a[1].data.creatures.boosted;
      if (b && b.name && b.race) list.push(option({ kind: "creature", name: b.name, id: b.race }, t("js.boostedCreature")));
      clear(box).appendChild(h("ul", { class: "my-options" }, list));
      box.removeAttribute("aria-busy");
    });
  });

  // ---------------------------------------------------------------- the form, the order, my world, the file
  part("form").addEventListener("submit", function (e) {
    e.preventDefault();
    var q = part("q").value.trim().replace(/\s+/g, " ");
    if (q.length < 2) { clear(part("results")).appendChild(S.empty(t("my.add.short"))); part("q").focus(); return; }
    find(q);
  });
  // The field takes guilds, worlds and creatures as well: a text that is no player's name is no mistake.
  if (window.TFNameField) window.TFNameField.attach(part("q"), { quiet: true });
  part("sort").value = store.sort;
  part("sort").addEventListener("change", function () { store.sort = part("sort").value; save(); drawLists(); });
  part("refresh").addEventListener("click", function () {
    if (loading) return;
    worldsNow = once(function () { return queue(function () { return API.get("worlds", [], { force: true }); }); });
    loadAll();
  });
  worldsNow().then(function (r) {
    var sel = part("world"), mine = FL.myWorld(), names = (r.data.worlds.regular_worlds || []).map(function (w) { return w.name; }).sort();
    names.forEach(function (n) { sel.appendChild(h("option", { value: n, text: n })); });
    sel.value = names.indexOf(mine) >= 0 ? mine : "";
    sel.disabled = false;
  }, function () { part("world").closest("label").hidden = true; });
  part("world").addEventListener("change", function () { FL.setMyWorld(part("world").value); drawLists(); TF.announce(t("my.world.saved")); });

  part("export").addEventListener("click", function () {
    var now = new Date().toISOString(), url = URL.createObjectURL(new Blob([FL.rules.exportText(FL.list(), FL.myWorld(), now)], { type: "application/json" }));
    var a = h("a", { href: url, download: "my-tibia-" + now.slice(0, 10) + ".json" });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
    message(t("my.file.exported", { n: num(FL.list().length) }));
  });
  part("import").addEventListener("click", function () { part("file").click(); });
  part("file").addEventListener("change", function () {
    var file = part("file").files[0];
    if (!file) return;
    (file.size > 200000 ? Promise.reject(new Error("too large")) : file.text()).then(function (raw) {
      var r = FL.rules.importText(raw, FL.list());
      if (!r) throw new Error("not a list");
      var before = FL.list();
      if (r.added) FL.replace(r.items);
      if (r.world && !FL.myWorld()) FL.setMyWorld(r.world);
      message(t("my.file.imported", { n: num(r.added), known: num(r.known) }) + (r.left ? " " + t("my.file.left", { n: num(r.left), max: num(FL.MAX) }) : ""), r.added ? before : null);
    }).catch(function () { message(t("my.file.bad")); }).then(function () { part("file").value = ""; });
  });
  /** Clearing asks once, in the page: the button turns into the question with two answers. */
  part("clear").addEventListener("click", function () {
    var ask = part("confirm");
    ask.hidden = false;
    ask.querySelector("button").focus();
  });
  part("clear-no").addEventListener("click", function () { part("confirm").hidden = true; part("clear").focus(); });
  part("clear-yes").addEventListener("click", function () {
    part("confirm").hidden = true;
    try { localStorage.removeItem(R.KEY); } catch (e) { /* nothing was kept */ }
    store = R.visits(null); fresh = {};
    part("sort").value = store.sort;
    FL.clear();
    message(t("my.cleared"));
    part("q").focus();
  });

  FL.onChange(function () {
    var keys = FL.list().map(FL.keyOf), missing = FL.list().filter(function (x) { var k = FL.keyOf(x); return !facts[k] && !failed[k]; });
    var shown = Array.prototype.map.call(app.querySelectorAll("[data-key]"), function (el) { return el.getAttribute("data-key"); });
    if (keys.length === shown.length && keys.every(function (k) { return shown.indexOf(k) >= 0; })) return;   // only facts of an entry were filled in
    drawLists();
    missing.filter(function (x) { return !busy.some(function (y) { return FL.same(x, y) || (!!x.added && x.added === y.added && x.kind === y.kind); }); }).forEach(one);
    drawSince();
    if (!keys.length) suggest();
  });
  // Coming back to the tab after ten minutes: the numbers are read again.
  var hiddenAt = 0;
  document.addEventListener("visibilitychange", function () {
    if (document.hidden) hiddenAt = Date.now();
    else if (hiddenAt && Date.now() - hiddenAt > 600000 && !loading) { store = read(); loadAll(); }
  });
  loadAll();
})();
