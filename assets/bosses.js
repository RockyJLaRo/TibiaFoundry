/*
 * The Boss Tracker's view "recent kills" (tracker/bosses/?view=kills), and the switch between its views; chances, boss pages, worlds and accuracy
 * are boss-tracker.js. Recent kills: which bosses were not killed on a world for more than a week, which in the last 7 days and which on
 * the last reported day (in this order: the first are the ones a hunter looks for), and one boss in detail (?boss=<name>&world=<world>).
 *
 * Sources: the kill statistics of the world as Tibia.com shows them now (TibiaData, one request for every race), the recorded
 * days of a race on a world (tracker API, only for rows on screen or opened, three at a time, kept for the session) and
 * src/library/bosses.json, which says which races are bosses (tools/README.md has the rule). What is counted are kills: a boss
 * that appeared and was not killed leaves no trace, so the page never says when one will come.
 *
 * The first part holds the rules as pure functions, tested in tests/unit/bosses.test.mjs.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); return; }
  root.TFBosses = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var DAY = 86400000, SORTS = ["rare", "most", "name"], GROUPS = ["none", "week", "day"];   // in the order of the page
  function norm(s) { return String(s == null ? "" : s).replace(/[ \s]+/g, " ").trim().toLowerCase(); }
  function ms(day) { return Date.parse(day + "T12:00:00Z"); }
  function dayAt(first, i) { return new Date(ms(first) + i * DAY).toISOString().slice(0, 10); }

  /** Where a boss stands by its row in the world's list: Tibia lists a race only when something happened in the last 7 days. */
  function groupOf(entry) { return entry && entry.last_day_killed > 0 ? "day" : entry && entry.last_week_killed > 0 ? "week" : "none"; }

  /**
   * The known bosses joined with a world's kill statistics. boostable: names that can be boosted now (null: use the recorded
   * marks). A boss no list has ever named is marked unlisted, unless this list names it.
   */
  function rows(known, entries, boostable) {
    var live = Object.create(null), can = null;
    (entries || []).forEach(function (e) { live[norm(e.race)] = e; });
    if (boostable) { can = Object.create(null); boostable.forEach(function (n) { can[norm(n)] = true; }); }
    return known.map(function (b) {
      var key = norm(b.name), e = live[key];
      return { name: e ? e.race : b.name, key: key, day: e ? e.last_day_killed : 0, week: e ? e.last_week_killed : 0, group: groupOf(e),
        boostable: can ? !!can[key] : !!b.boostable, unlisted: !!b.unlisted && !e };
    });
  }

  /** The page's choices from the address; anything unknown is left out. */
  function choices(query) {
    var p = query || new URLSearchParams("");
    return { q: (p.get("q") || "").trim().slice(0, 40), group: GROUPS.indexOf(p.get("group")) >= 0 ? p.get("group") : "", mine: p.get("mine") === "1", boost: p.get("boost") === "1",
      sort: SORTS.indexOf(p.get("sort")) >= 0 ? p.get("sort") : "rare" };
  }
  /** Writes the choices into an address, without the defaults; its other parameters stay. */
  function address(params, c) {
    var p = new URLSearchParams(params);
    var values = { q: c.q, group: c.group, mine: c.mine ? "1" : "", boost: c.boost ? "1" : "", sort: c.sort === "rare" ? "" : c.sort };
    Object.keys(values).forEach(function (k) { if (values[k]) p.set(k, values[k]); else p.delete(k); });
    return p.toString();
  }

  /**
   * The bosses that match, in order. "rare": fewest kills in the last 7 days first, so the ones killed by many teams every day
   * come last; "most": the other way round. Equal ones and bosses without a kill are in alphabetical order; in a search, names
   * that begin with the text come before those that contain it. A boss that was
   * never listed shows only when someone looks for its name. mine(name): whether the visitor follows it.
   */
  function pick(list, c, mine) {
    var q = norm(c.q), own = function (r) { return !!mine && mine(r.name); };
    return list.filter(function (r) {
      if (q ? r.key.indexOf(q) < 0 : r.unlisted && !(c.mine && own(r))) return false;
      return (!c.mine || own(r)) && (!c.boost || r.boostable) && (!c.group || r.group === c.group);
    }).sort(function (a, b) {
      var d = q ? (a.key.indexOf(q) > 0) - (b.key.indexOf(q) > 0) : 0;
      d = d || (c.sort === "name" ? 0 : c.sort === "most" ? b.week - a.week : a.week - b.week);
      return d || (a.key < b.key ? -1 : a.key > b.key ? 1 : 0);
    });
  }

  /** The names a typed text can mean: those that begin with it, then a word of theirs, then a part, then similar ones (similar(typed, names, n)). */
  function near(names, typed, n, similar) {
    var q = norm(typed), out = [];
    if (!q) return out;
    [function (x) { return x.indexOf(q) === 0; }, function (x) { return x.indexOf(" " + q) > 0; }, function (x) { return q.length > 2 && x.indexOf(q) > 0; }].forEach(function (fits) {
      names.forEach(function (name) { if (out.indexOf(name) < 0 && fits(norm(name))) out.push(name); });
    });
    (similar ? similar(typed, names, n) : []).forEach(function (name) { if (out.indexOf(name) < 0) out.push(name); });
    return out.slice(0, n);
  }

  /** The recorded days of the API as a first day and one count per calendar day; null: no list was recorded that day. */
  function compact(series) {
    var list = (series || []).filter(function (x) { return x && x.day; }).slice().sort(function (a, b) { return a.day < b.day ? -1 : 1; });
    if (!list.length) return { first: null, counts: [] };
    var counts = [], first = list[0].day;
    list.forEach(function (x) {
      var i = Math.round((ms(x.day) - ms(first)) / DAY);
      while (counts.length < i) counts.push(null);
      counts[i] = x.killed == null ? null : x.killed;
    });
    return { first: first, counts: counts };
  }

  /**
   * What the recorded days say: kills, the last day with one and the days since then (up to the newest recorded day), and the
   * shortest and longest time between two days with a kill. A stretch with a missing list is not used for the latter, because a
   * kill may be hidden in it, and it needs three days with a kill: one gap is no pattern.
   */
  function summary(h) {
    var c = h.counts, out = { first: h.first, newest: h.first ? dayAt(h.first, c.length - 1) : null, recorded: 0, missing: 0, kills: 0, killDays: 0, last: null, since: null, missingSince: 0, gaps: null };
    var at = [], gaps = [];
    c.forEach(function (n, i) {
      if (n == null) { out.missing++; return; }
      out.recorded++;
      if (n > 0) { out.kills += n; at.push(i); }
    });
    out.killDays = at.length;
    if (!at.length) return out;
    var last = at[at.length - 1];
    out.last = dayAt(h.first, last);
    out.since = c.length - 1 - last;
    out.missingSince = c.slice(last + 1).filter(function (n) { return n == null; }).length;
    for (var i = 1; i < at.length; i++) if (c.slice(at[i - 1], at[i]).every(function (n) { return n != null; })) gaps.push(at[i] - at[i - 1]);
    if (at.length >= 3 && gaps.length >= 2) {
      out.gaps = { min: Math.min.apply(null, gaps), max: Math.max.apply(null, gaps), n: gaps.length };
      out.gaps.over = out.since > out.gaps.max;   // the time since the last kill is longer than any before: the rhythm is over, and is told as past
    }
    return out;
  }
  /** The newest n days: [{day, killed}]; fewer when fewer are recorded. */
  function lastDays(h, n) {
    var from = Math.max(0, h.counts.length - n);
    return h.counts.slice(from).map(function (k, i) { return { day: dayAt(h.first, from + i), killed: k }; });
  }

  return { SORTS: SORTS, GROUPS: GROUPS, norm: norm, groupOf: groupOf, rows: rows, choices: choices, address: address, pick: pick, near: near, compact: compact, summary: summary, lastDays: lastDays };
});

(function () {
  "use strict";
  if (typeof window === "undefined" || !window.TF || !window.TFStats || !window.TFStats.root) return;
  var TF = window.TF, S = window.TFStats, B = window.TFBosses, D = window.TFData, FL = window.TFFollow, t = TF.t, h = S.h, root = S.root, params = S.params, num = S.num;
  var FIRST_ROWS = 12, AT_ONCE = 3, STRIP = 30, KEEP_MS = 3 * 3600000;

  /** The recorded day as the tracker names it: the one place that turns its label into a date. */
  function phone() { return !!(window.matchMedia && matchMedia("(max-width: 639.98px)").matches); }
  function dateOf(label) { return S.dateText(label); }
  function plural(key, n, more) { return t(key + "." + S.plural(n), Object.assign({ n: num(n) }, more)); }
  /** The world of the address as it is written there ("antica" means Antica), or the visitor's own. Whether it exists says worldCheck(). */
  function world() { var w = (params.get("world") || "").trim().slice(0, 30); return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : S.liveWorld(); }
  /** null when the world exists or the list of worlds cannot be read; else what to say instead: no world of this name, the near ones, all to choose from. */
  function worldCheck(w, link) {
    return D.get("worlds", []).then(function (r) {
      var names = r.data.worlds.regular_worlds.map(function (x) { return x.name; });
      if (names.indexOf(w) >= 0) return null;
      var likely = window.TFInsights.nearNames(w, names, 4);
      return h("div", { class: "notice bw-noworld", role: "alert" }, h("p", { class: "notice-title", text: t("trk.near.noWorld", { name: w }) }),
        likely.length ? [h("p", { text: t("trk.near.didYouMean") }), h("p", { class: "trk-actions" }, likely.map(function (n) { return h("a", { class: "btn btn-small", href: link(n), text: n }); }))] : null);
    }, function () { return null; });
  }
  function href(query) { return S.pageHref("bosses", query); }
  function bossHref(name, w) { return href("boss=" + S.enc(name) + (w ? "&world=" + S.enc(w) : "")); }
  function ext(address, text) {
    return h("a", { href: address, target: "_blank", rel: "noopener noreferrer" }, text, h("span", { class: "sr-only", text: " " + t("js.newTab") }));
  }

  // ---------------------------------------------------------------- the bosses the visitor follows (follow.js: only in this browser)
  function entry(name) { return { kind: "creature", name: name }; }
  function isMine(name) { return !!FL && FL.has(entry(name)); }
  function star(name) { return FL ? FL.button(entry(name), { compact: true }) : null; }

  // ---------------------------------------------------------------- data
  var libraryP = null;
  function library() {
    var file = TF.site.bosses;
    if (!libraryP) libraryP = fetch(file).then(function (r) { if (!r.ok) throw S.ApiError("server", r.status); return r.json(); }, function () { throw S.ApiError("network"); })
      .catch(function (e) { libraryP = null; throw e; });
    return libraryP;
  }
  function boostedNow() {
    return D.get("boostablebosses", []).then(function (r) {
      var b = r.data.boostable_bosses;
      return { today: b.boosted && b.boosted.name || "", names: (b.boostable_boss_list || []).map(function (x) { return x.name; }) };
    }, function () { return { today: "", names: null }; });
  }
  // The recorded days of one boss on one world: at most three requests at a time, none while the page is in the background,
  // and none after repeated failures until someone asks again. Answers are kept for the session.
  var kept = Object.create(null), queue = [], running = 0, failures = 0;
  function storeKey(name, w) { return "tf-boss:" + w + ":" + B.norm(name); }
  function stored(name, w) {
    var k = storeKey(name, w);
    if (kept[k]) return kept[k];
    try { var x = JSON.parse(sessionStorage.getItem(k) || "null"); if (x && Date.now() - x.at < KEEP_MS && Array.isArray(x.counts)) return (kept[k] = x); } catch (e) { /* no storage */ }
    return null;
  }
  function keep(name, w, series) {
    var x = B.compact(series), k = storeKey(name, w);
    x.at = Date.now();
    kept[k] = x;
    try { sessionStorage.setItem(k, JSON.stringify(x)); } catch (e) { /* full or blocked: kept in memory */ }
    return x;
  }
  function raceApi(name, w) { return S.api("killstats/creatures/" + S.enc(name) + "?period=all" + (w ? "&world=" + S.enc(w) : "")); }
  function giveUp(e) { queue.splice(0).forEach(function (q) { q.fail(e); }); }
  function pump() {
    if (failures >= 3) giveUp(S.ApiError("network"));
    while (running < AT_ONCE && queue.length && !document.hidden) {
      (function (job) {
        running++;
        raceApi(job.name, job.world).then(function (j) { failures = 0; job.done(keep(job.name, job.world, j.data.series)); }, function (e) {
          if (e.kind === "notfound") { failures = 0; job.done({ first: null, counts: [] }); } else { failures++; job.fail(e); }
        }).then(function () { running--; pump(); });
      })(queue.shift());
    }
  }
  document.addEventListener("visibilitychange", pump);

  // ---------------------------------------------------------------- parts of a row
  /** The newest recorded days as small columns: high with a kill, low without, hatched without a list; said in words as well. */
  function strip(x) {
    var days = B.lastDays(x, STRIP), known = days.filter(function (d) { return d.killed != null; }), hit = known.filter(function (d) { return d.killed > 0; });
    return h("span", { class: "bw-strip", role: "img", "aria-label": plural("boss.stripAlt", known.length, { k: num(hit.length) }) }, days.map(function (d) {
      return h("span", { class: d.killed == null ? "bw-gap" : d.killed > 0 ? "bw-hit" : "bw-miss", title: dateOf(d.day) + ": " + (d.killed == null ? t("trk.chartNoData") : plural("boss.kills", d.killed)) });
    }));
  }
  function gapText(g) {
    if (!g) return "";
    var key = g.over ? "boss.gapWas." : "boss.gap.";
    return g.max === 1 ? t(key + "daily") : g.min === g.max ? t(key + "same", { n: num(g.max) }) : t(key + "range", { min: num(g.min), max: num(g.max) });
  }
  function historyParts(x) {
    var s = B.summary(x);
    if (!s.first || !s.killDays) return [h("p", { class: "bw-line", text: s.first ? t("boss.noneSince", { date: dateOf(s.first) }) : t("boss.neverListed") }), s.first ? strip(x) : null];
    return [h("p", { class: "bw-line" }, h("strong", { text: s.since ? t("boss.lastOn", { date: dateOf(s.last) }) : t("boss.lastNewest", { date: dateOf(s.last) }) }), s.since ? " " + plural("boss.since", s.since) : ""),
      strip(x),
      h("p", { class: "bw-sub", text: plural("boss.killsSince", s.kills, { date: dateOf(s.first) }) + (s.gaps ? " · " + gapText(s.gaps) : "") }),
      s.missingSince ? h("p", { class: "bw-sub", text: plural("boss.missing", s.missingSince) }) : null];
  }
  /** A box that fills itself with the recorded days: at once from the session's store, else when it is on screen. */
  var watcher = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver(function (list) {
    list.forEach(function (e) { if (e.isIntersecting) e.target.bwLoad(); else e.target.bwDrop(); });
  }, { rootMargin: "120px 0px" });
  function historyBox(name, w) {
    var box = h("div", { class: "bw-history" }), job = null;
    function fill(x) { if (watcher) watcher.unobserve(box); S.add(S.clear(box), historyParts(x)); box.classList.remove("bw-wait"); }
    function wait() { box.classList.add("bw-wait"); S.add(S.clear(box), [h("span", { class: "sr-only", text: t("js.loading") }), h("span", { class: "skeleton", "aria-hidden": "true", style: "--w:70%" }), h("span", { class: "skeleton", "aria-hidden": "true", style: "--w:90%" })]); }
    function failed(e) {
      job = null;
      if (watcher) watcher.unobserve(box);
      box.classList.remove("bw-wait");
      S.add(S.clear(box), [h("p", { class: "bw-line", text: t(e.kind === "staticonly" ? "boss.historyOff" : "boss.historyFailed") }),
        e.kind === "staticonly" ? null : h("button", { type: "button", class: "btn btn-small", text: t("js.retry"), onclick: function () { failures = 0; wait(); box.bwLoad(); } })]);
    }
    box.bwLoad = function () { if (job) return; job = { name: name, world: w, done: fill, fail: failed }; queue.push(job); pump(); };
    box.bwDrop = function () { var i = queue.indexOf(job); if (i >= 0) { queue.splice(i, 1); job = null; } };
    var x = stored(name, w);
    if (x) fill(x); else { wait(); if (watcher) watcher.observe(box); else box.bwLoad(); }
    return box;
  }

  // ---------------------------------------------------------------- the list
  function worldField(current, onChange) {
    var sel = h("select", { class: "input", id: "bw-world", onchange: function () { onChange(sel.value); } }, h("option", { value: current, selected: true, text: current }));
    D.get("worlds", []).then(function (r) {
      var names = r.data.worlds.regular_worlds.map(function (x) { return x.name; }).sort();
      S.clear(sel);
      if (names.indexOf(current) < 0) sel.appendChild(h("option", { value: "", selected: true, disabled: true, text: "–" }));   // a world that does not exist is no choice
      names.forEach(function (n) { sel.appendChild(h("option", { value: n, selected: n === current ? true : null, text: n })); });
    }, function () { /* the current world stays */ });
    return h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "bw-world", text: t("trk.col.world") }), sel);
  }
  function limits(since) {
    return h("p", { class: "field-hint bw-limits" }, t("boss.limits") + " ", since);
  }
  function sinceText() {
    var el = h("span");
    S.api("history-status").then(function (j) {
      var k = j.data.killstats;
      if (k && k.earliest) el.textContent = t("boss.recorded", { from: dateOf(k.earliest), to: dateOf(k.latest) });
    }, function () { /* each boss still says since when it is recorded */ });
    return el;
  }

  function list() {
    var w = world(), c = B.choices(params), data = null, opened = Object.create(null), full = Object.create(null), typing = null;
    var status = h("p", { class: "trk-count", role: "status" }), out = h("div", { class: "bw-out" });
    var q = h("input", { class: "input", id: "bw-q", type: "search", value: c.q, maxlength: "40", autocomplete: "off", spellcheck: "false", oninput: function () {
      c.q = q.value.trim(); clearTimeout(typing); typing = setTimeout(apply, 150); } });
    var sort = h("select", { class: "input", id: "bw-sort", onchange: function () { c.sort = sort.value; apply(); } }, B.SORTS.map(function (k) { return h("option", { value: k, selected: c.sort === k ? true : null, text: t("boss.sort." + k) }); }));
    function toggle(key, text) {
      var b = h("button", { type: "button", class: "chip", "aria-pressed": c[key] ? "true" : "false", text: text, onclick: function () { c[key] = !c[key]; b.setAttribute("aria-pressed", c[key] ? "true" : "false"); apply(); } });
      return b;
    }
    var mineChip = FL ? toggle("mine", t("boss.mine")) : null, boostChip = toggle("boost", t("boss.boostable"));
    var groups = h("div", { class: "chips bw-groups", role: "group", "aria-label": t("boss.groupLabel") });
    S.add(S.clear(root), [window.TFBossPages.tabs("kills"),
      h("div", { class: "trk-filters" }, worldField(w, function (n) { S.rememberWorld(n); var p = new URLSearchParams(location.search); p.set("world", n); location.search = p.toString(); }),
        h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "bw-q", text: t("boss.search") }), q),
        h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: "bw-sort", text: t("js.sortByLabel") }), sort),
        h("div", { class: "chips bw-toggles", role: "group", "aria-label": t("boss.only") }, mineChip, boostChip)),
      limits(sinceText()), groups, status, out]);

    function apply() {
      history.replaceState(null, "", "?" + B.address(location.search, c) + location.hash);
      if (data) draw();
    }
    function card(r, place) {
      var id = place + ":" + r.key, more = h("div", { class: "bw-more", id: "bw-" + id.replace(/[^a-z0-9]+/g, "-") }), always = r.group === "none";
      var facts = always ? null : h("dl", { class: "bw-facts" }, h("div", null, h("dt", { text: t("boss.lastDay") }), h("dd", { text: num(r.day) })), h("div", null, h("dt", { text: t("boss.lastWeek") }), h("dd", { text: num(r.week) })));
      var btn = always ? null : h("button", { type: "button", class: "bw-open", "aria-expanded": "false", "aria-controls": more.id, onclick: function () { show(!opened[id]); } },
        h("span", { text: t("boss.history") }), h("span", { class: "sr-only", text: ": " + r.name }), S.icon("chevron-down"));
      function show(on) {
        opened[id] = on;
        btn.setAttribute("aria-expanded", on ? "true" : "false");
        S.clear(more).hidden = !on;
        if (on) more.appendChild(historyBox(r.name, w));
      }
      if (always) more.appendChild(r.unlisted ? h("p", { class: "bw-line", text: t("boss.neverListed") }) : historyBox(r.name, w)); else show(!!opened[id]);
      return h("li", { class: "bw-card" }, S.creaturePic(r.name, "lg"),
        h("div", { class: "bw-body" }, h("h3", { class: "bw-name" }, h("a", { href: bossHref(r.name, w), text: r.name })),
          B.norm(data.today) === r.key ? h("p", { class: "bw-badges" }, h("span", { class: "badge trk-badge-ok", text: t("boss.boostedToday") })) : null, facts, btn),
        star(r.name), more);
    }
    function group(key, rows, note) {
      var first = full[key] ? rows.length : FIRST_ROWS, ul = h("ul", { class: "bw-list" }), sec = h("section", { class: "data-section bw-group", "data-group": key }, h("h2", { text: t("boss.group." + key) + " (" + num(rows.length) + ")" }), note ? h("p", { class: "field-hint", text: note }) : null, ul);
      S.add(ul, rows.slice(0, first).map(function (r) { return card(r, key); }));
      if (rows.length > first) {
        var p = h("p", { class: "table-more" }, h("button", { type: "button", class: "btn btn-small", text: t("trk.table.allRows", { n: num(rows.length) }), onclick: function () {
          full[key] = true;
          S.add(ul, rows.slice(first).map(function (r) { return card(r, key); }));
          p.remove();
          var a = ul.children[first].querySelector("a"); if (a) a.focus({ preventScroll: true });
        } }));
        sec.appendChild(p);
      }
      return sec;
    }
    function mineSection() {
      if (c.q || c.mine || c.boost || c.group) return null;
      var rows = B.pick(data.rows, { q: "", group: "", mine: true, boost: false, sort: "name" }, isMine);
      return rows.length ? group("mine", rows) : null;
    }
    /** After a star was pressed. Rows stay where they are while the focus is in that part, so a wrong tap can be undone. */
    function refreshMine() {
      if (!data || c.mine) return;
      var old = out.querySelector('[data-group="mine"]'), at = document.activeElement, fresh, y;
      if (old && old.contains(at)) return;
      y = at ? at.getBoundingClientRect().top : 0;
      fresh = mineSection();
      if (old && fresh) old.replaceWith(fresh); else if (old) old.remove(); else if (fresh) out.insertBefore(fresh, out.firstChild);
      if (at && at !== document.body) scrollBy(0, at.getBoundingClientRect().top - y);   // the list grew above the star that was pressed
    }
    if (FL) FL.onChange(refreshMine);
    function drawGroups(count) {
      var had = groups.contains(document.activeElement) ? c.group : null;
      S.add(S.clear(groups), [""].concat(B.GROUPS).map(function (g) {
        return h("button", { type: "button", class: "chip", "data-key": g, "aria-pressed": c.group === g ? "true" : "false", onclick: function () { c.group = g; apply(); } }, t(g ? "boss.chip." + g : "boss.chip.all"), h("span", { class: "bw-count", text: num(count[g]) }));
      }));
      if (had != null) { var b = groups.querySelector('[data-key="' + had + '"]'); if (b) b.focus(); }
    }
    function draw() {
      var any = B.pick(data.rows, Object.assign({}, c, { group: "" }), isMine), count = { "": any.length, day: 0, week: 0, none: 0 };
      any.forEach(function (r) { count[r.group]++; });
      drawGroups(count);
      var rows = c.group ? any.filter(function (r) { return r.group === c.group; }) : any;
      status.textContent = plural("boss.found", rows.length, { world: w });
      S.clear(out);
      S.add(out, mineSection());
      B.GROUPS.forEach(function (g) {
        var part = rows.filter(function (r) { return r.group === g; });
        if (part.length) out.appendChild(group(g, part, g === "none" ? t("boss.noneNote") : null));
      });
      if (!rows.length) out.appendChild(S.empty(c.mine && !data.rows.some(function (r) { return isMine(r.name); }) ? t("boss.mineEmpty") : t("boss.nothing")));
      out.appendChild(S.about([h("p", { text: t("boss.about.which", { n: num(data.rows.filter(function (r) { return !r.unlisted; }).length), date: S.dateText(data.recorded) }) }), h("p", { text: t("boss.about.day") }), h("p", { text: t("boss.about.gap") }), FL ? h("p", { text: t("boss.about.mine") }) : null]));
      out.appendChild(S.sourceLine(null));
    }
    function load() {
      out.replaceChildren(S.loading());
      worldCheck(w, function (n) { return href("world=" + S.enc(n)); }).then(function (wrong) {
        if (wrong) { out.replaceChildren(wrong); return null; }
        return Promise.all([library(), D.get("killstatistics", [w]), boostedNow()]);
      }).then(function (a) {
        if (!a) return;
        S.rememberWorld(w);
        data = { rows: B.rows(a[0].bosses, a[1].data.killstatistics.entries, a[2].names), today: a[2].today, recorded: a[0].recorded };
        draw();
      }).catch(function (e) { out.replaceChildren(S.errorBox(e, load)); status.textContent = ""; });
    }
    load();
  }

  // ---------------------------------------------------------------- one boss
  function chart(x, label) {
    var days = B.lastDays(x, 90), known = days.filter(function (d) { return d.killed != null; });
    return S.chartBlock(t("trk.kill.chart"), S.barChart(days.map(function (d) { return { label: S.day(d.day), title: dateOf(d.day), value: d.killed, gap: d.killed == null }; }),
      { label: label + ": " + t("trk.kill.chartAlt", { n: num(known.length) }), tick: function (v) { return S.compact(Math.round(v)); }, fmt: function (v) { return num(Math.round(v)); } }),
      [S.legendItem("trk-sw-bar", t("trk.kill.legendKilled")), known.length < days.length ? S.legendItem("trk-sw-gap", t("trk.kill.legendGap")) : null],
      S.table([{ label: t("trk.col.day"), get: function (d) { return dateOf(d.day); } }, { label: t("trk.kill.col.killed"), num: true, get: function (d) { return d.killed == null ? "–" : num(d.killed); } }], days.slice().reverse(), label));
  }
  function worldSection(name, w, x) {
    var s = B.summary(x);
    if (!s.killDays) return S.section(t("boss.onWorld", { world: w }), S.empty(s.first ? t("boss.noneSince", { date: dateOf(s.first) }) : t("boss.neverListed")));
    return S.section(t("boss.onWorld", { world: w }), [S.tiles([
      [t("boss.tile.last"), dateOf(s.last), s.since ? plural("boss.since", s.since) : t("boss.tile.newest")],
      [t("boss.tile.kills"), num(s.kills), plural("boss.tile.killDays", s.recorded, { k: num(s.killDays) })],
      [t("boss.tile.gap"), s.gaps ? (s.gaps.min === s.gaps.max ? plural("boss.days", s.gaps.max) : plural("boss.dayRange", s.gaps.max, { min: num(s.gaps.min) })) : "–", t(!s.gaps ? "boss.tile.gapNone" : s.gaps.over ? "boss.tile.gapOver" : "boss.tile.gapNote")]]),
      s.missingSince ? h("p", { class: "field-hint", text: plural("boss.missing", s.missingSince) }) : null, chart(x, name + ", " + w)],
      t("boss.recorded", { from: dateOf(s.first), to: dateOf(s.newest) }));
  }
  function everywhere(name, w, j) {
    var x = B.compact(j.data.series), s = B.summary(x), latest = (j.data.worlds_latest || []).filter(function (r) { return r.week_killed > 0 || r.killed > 0; });
    var known = (j.data.series || []).filter(function (d) { return d.killed != null; }), worlds = known.length ? known[known.length - 1].worlds : null;
    var body = [];
    if (s.killDays) body.push(S.tiles([[t("boss.tile.kills"), num(s.kills), plural("boss.tile.killDays", s.recorded, { k: num(s.killDays) })], [t("boss.tile.week"), num(latest.reduce(function (n, r) { return n + r.week_killed; }, 0)), plural("boss.tile.weekWorlds", latest.length)],
      [t("boss.tile.last"), dateOf(s.last), s.since ? plural("boss.since", s.since) : t("boss.tile.newest")]]));
    body.push(latest.length ? S.sortTable([
      { key: "world", label: t("trk.col.world"), value: function (r) { return r.world; }, get: function (r) { return h("a", { href: bossHref(name, r.world), "aria-current": r.world === w ? "true" : null, text: r.world }); } },
      { key: "day", label: t("boss.col.day"), num: true, firstDir: "desc", value: function (r) { return r.killed; }, get: function (r) { return num(r.killed); } },
      { key: "week", label: t("boss.col.week"), num: true, firstDir: "desc", value: function (r) { return r.week_killed; }, get: function (r) { return num(r.week_killed); } }], latest, t("boss.byWorld", { name: name }), { key: "week", dir: "desc", first: phone() ? 6 : 15 })
      : S.empty(t("boss.noWorld")));
    if (worlds && latest.length && worlds > latest.length) body.push(h("p", { class: "field-hint", text: plural("boss.otherWorlds", worlds - latest.length) }));
    if (s.killDays) body.push(chart(x, name + ", " + t("trk.allWorlds")));
    return S.section(t("boss.everywhere"), body);
  }
  function boostedSection(name, can) {
    if (!can) return S.section(t("boss.boostTitle"), h("p", { text: t("boss.boostNever") }));
    var box = h("div", { class: "bw-boost" }, S.loading());
    S.api("boosted?kind=boss&limit=100&q=" + S.enc(name)).then(function (j) {
      var days = j.data.filter(function (r) { return B.norm(r.name) === B.norm(name); }), cov = j.meta.coverage || {};
      box.replaceChildren(days.length ? h("div", null, h("p", { text: plural("boss.boostDays", days.length, { date: S.dateText(cov.earliest) }) }), h("ul", { class: "chips" }, days.map(function (d) { return h("li", { class: "chip", text: S.dayLong(d.day) }); })),
        h("p", null, h("a", { href: S.pageHref("boosted", "kind=boss&name=" + S.enc(name)) }, t("boss.boostHistory"), " ", S.icon("arrow-right")))) : h("p", { text: cov.earliest ? t("boss.boostNone", { date: S.dateText(cov.earliest) }) : t("js.empty") }));
    }, function (e) { box.replaceChildren(S.errorBox(e, function () { box.replaceWith(boostedSection(name, can).lastChild); })); });
    return S.section(t("boss.boostTitle"), box);
  }
  /** For a name that is no boss: bosses of a similar name, and the creature of exactly this name. */
  function unknownBoss(asked, w, known) {
    var names = B.near(known.map(function (b) { return b.name; }), asked, 6, window.TFInsights.nearNames), box = h("div", { class: "bw-near" });
    S.add(box, names.length ? [h("p", { text: t("trk.near.didYouMean") }), h("p", { class: "trk-actions" }, names.map(function (n) { return h("a", { class: "btn btn-small", href: bossHref(n, w), text: n }); }))] : null);
    D.get("creatures", []).then(function (r) {
      var key = S.normName(asked), file = window.TFPictures && window.TFPictures.find("creatures", asked);
      var hit = (r.data.creatures.creature_list || []).filter(function (c) { return S.normName(c.name) === key || (file && window.TFPictures.find("creatures", c.name) === file); })[0];
      if (hit) box.insertBefore(h("p", null, t("boss.isCreature") + " ", h("a", { href: S.liveHref("creature/" + hit.race) }, hit.name, " ", S.icon("arrow-right"))), box.firstChild);
    }, function () { /* the near names are enough */ });
    return box;
  }
  /** How a boss without a chance is met: players start it, or nobody could confirm how it comes. */
  function howOther(x) {
    var c = x[3], d = Math.floor(c / 24), r = Math.round(c - 24 * d);
    return S.section(t("boss.t.how"), [h("p", { text: t("boss.t.kindText." + x[1]) }), x[2] || c || x[4] || x[5] ? h("dl", { class: "bt-dl" }, x[4] || x[5] ? h("div", null, h("dt", { text: t("boss.t.all.where") }), h("dd", { text: [x[4], x[5]].filter(Boolean).join(", ") })) : null, x[2] ? h("div", null, h("dt", { text: t("boss.t.class.label") }), h("dd", { text: t("boss.t.class." + x[2]) })) : null,
      c ? h("div", null, h("dt", { text: t("boss.t.cooldown") }), h("dd", { text: c < 1 ? plural("boss.t.minutes", Math.round(c * 60)) : [d ? plural("boss.days", d) : "", r ? plural("boss.t.hours", r) : ""].filter(Boolean).join(", ") })) : null) : null]);
  }
  /** The line under the head of a boss's page: the way back, the world, the star, its other pages. */
  function bossBar(name, w, race, wiki, boosted) {
    return h("div", { class: "bt-nav" }, h("a", { class: "bt-backlink", href: href("world=" + S.enc(w)) }, S.icon("arrow-left"), " ", t("boss.back")), worldField(w, function (n) { S.rememberWorld(n); location.href = bossHref(name, n); }), star(name),
      B.norm(boosted.today) === B.norm(name) ? h("span", { class: "badge trk-badge-ok", text: t("boss.boostedToday") }) : null,
      h("ul", { class: "bw-links" }, h("li", null, h("a", { href: S.pageHref("kills", "race=" + S.enc(race) + "&world=" + S.enc(w)) }, t("boss.killPage"))), h("li", null, ext("https://tibia.fandom.com/wiki/" + S.enc(wiki.replace(/ /g, "_")).replace(/%2C/g, ","), "TibiaWiki"))), window.TFLibraryLink ? window.TFLibraryLink("bosses", name) : null);
  }
  function trackedPage(b, w, wrong, boosted, hit) {
    document.title = b.name + " – " + document.title;
    S.add(S.clear(root), [bossBar(b.name, w.world, b.race, b.info.wiki || b.name, boosted), wrong].concat(window.TFBossPages.one(b, w, hit && hit.boostable ? boostedSection(b.name, true) : null)));
  }
  function one(asked) {
    var w = world();
    function part(make, failed) {   // each part loads and fails for itself
      var box = h("div", { class: "bw-part" }, S.loading());
      (function load() { make().then(function (node) { box.replaceChildren(node); }).catch(function (e) { box.replaceChildren(failed && e.kind === "notfound" ? failed() : S.errorBox(e, function () { box.replaceChildren(S.loading()); load(); })); }); })();
      return box;
    }
    function load() {
      S.clear(root).appendChild(S.loading());
      var soon = window.TFBossData.soon;   // whether it is boosted, and whether TibiaData knows the world, are not worth a long wait
      Promise.all([library(), soon(boostedNow(), 2500, { today: "", names: null }), soon(worldCheck(w, function (n) { return bossHref(asked, n); }), 3000, null), window.TFBossData.file("models.json").catch(function () { return null; }), window.TFBossData.load(w).catch(function () { return null; })]).then(function (a) {
        var wrong = a[2], key = B.norm(asked), hit = B.rows(a[0].bosses, [], a[1].names).filter(function (r) { return r.key === key; })[0], own = window.TFBossRules.slug(asked);
        var tracked = a[4] && a[4].bosses.filter(function (b) { return b.key === own || B.norm(b.race) === key; })[0], other = a[3] && a[3].others.filter(function (x) { return B.norm(x[0]) === key; })[0];
        if (tracked) { window.TFBossData.complete(a[4], tracked).then(function () { trackedPage(tracked, a[4], wrong, a[1], hit); }); return; }
        if (!hit && !other) { S.clear(root).append(h("p", { class: "trk-back" }, h("a", { href: href("world=" + S.enc(w)) }, S.icon("arrow-left"), " ", t("boss.back"))), S.empty(t("boss.unknown", { name: asked.slice(0, 60) })), unknownBoss(asked, w, a[0].bosses)); return; }
        hit = hit || { name: other[0], key: key, boostable: false };
        document.title = hit.name + " – " + document.title;
        window.TFBossPages.head(hit.name, other ? [t("boss.t.kind." + other[1]), other[4]].filter(Boolean).join(" · ") : "");
        var never = function () { return S.section(t("boss.onWorld", { world: w }), S.empty(t("boss.neverListed"))); };
        S.add(S.clear(root), [bossBar(hit.name, w, hit.name, hit.name, a[1]), wrong,
          other ? howOther(other) : null, limits(null),
          wrong ? null : part(function () { var x = stored(hit.name, w); return x ? Promise.resolve(worldSection(hit.name, w, x)) : raceApi(hit.name, w).then(function (j) { return worldSection(hit.name, w, keep(hit.name, w, j.data.series)); }); }, never),
          part(function () { return raceApi(hit.name).then(function (j) { return everywhere(hit.name, w, j); }); }, function () { return document.createTextNode(""); }),
          boostedSection(hit.name, hit.boostable),
          S.sourceLine(null)]);
      }).catch(function (e) { S.clear(root).appendChild(S.errorBox(e, load)); });
    }
    load();
  }

  if (S.page !== "tracker-bosses") return;
  if (!S.available()) { S.clear(root).appendChild(S.errorBox({ kind: "unconfigured" })); return; }
  var boss = (params.get("boss") || "").trim();
  var view = params.get("view");
  if (boss) one(boss);
  else if (view === "week") window.TFBossPages.week();
  else if (view === "all") window.TFBossPages.all();
  else if (view === "worlds") window.TFBossPages.worlds();
  else if (view === "accuracy") window.TFBossPages.accuracy();
  // The addresses of Boss Watch, as this page was called before, still open what they named.
  else if (view === "kills" || !view && ["group", "mine", "boost"].some(function (k) { return params.get(k); })) list();
  else window.TFBossPages.chances();
})();
