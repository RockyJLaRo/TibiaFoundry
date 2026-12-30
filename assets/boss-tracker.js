/*
 * The Boss Tracker's pages (tracker/bosses/): the watch list of a world for any day (the first view), the next seven days (?view=week), one boss (?boss=<name>),
 * all bosses (?view=all), the worlds (?view=worlds) and how good the chances were (?view=accuracy). The view "recent kills" is bosses.js, which also decides what is shown.
 * Data: boss-data.js. Calculations: boss-engine.js. Every number says what it is a number of: see docs/32_Boss_Tracker.md.
 */
(function () {
  "use strict";
  if (typeof window === "undefined" || !window.TFBossData || !window.TFStats.root || window.TFStats.page !== "tracker-bosses") return;
  var TF = window.TF, S = window.TFStats, E = window.TFBossEngine, R = window.TFBossRules, DATA = window.TFBossData, FL = window.TFFollow, t = TF.t, h = S.h, root = S.root, params = S.params, num = S.num;
  var ROWS = 15, ONE = new Intl.NumberFormat(S.LOCALE, { maximumFractionDigits: 1 }), PC = new Intl.NumberFormat(S.LOCALE, { style: "percent", maximumFractionDigits: 0 }), PC1 = new Intl.NumberFormat(S.LOCALE, { style: "percent", maximumFractionDigits: 1 });
  var FULL = new Intl.DateTimeFormat(S.LOCALE, { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }), WEEKDAY = new Intl.DateTimeFormat(S.LOCALE, { weekday: "short", timeZone: "UTC" });

  // ---------------------------------------------------------------- small parts
  function href(query) { return S.pageHref("bosses", query); }
  function bossHref(name, w) { return href("boss=" + S.enc(name) + (w ? "&world=" + S.enc(w) : "")); }
  function plural(key, n, more) { return t(key + "." + S.plural(n), Object.assign({ n: num(n) }, more)); }
  function utc(day) { return new Date(day * E.DAY); }
  function date(day) { return S.dateText(E.toIso(day)); }
  function shortDate(day) { return S.day(E.toIso(day)); }
  function fullDate(day) { return FULL.format(utc(day)); }
  /** A chance in whole percent: the records do not support more. Never 0 and never 100. */
  function pc(p) { return p == null ? "–" : p < 0.005 ? t("boss.t.below", { p: PC.format(0.01) }) : p > 0.995 ? t("boss.t.above", { p: PC.format(0.99) }) : PC.format(p); }
  /** The same for a narrow column. */
  function brief(p) { return p == null ? "–" : p < 0.005 ? "<" + PC.format(0.01) : p > 0.995 ? ">" + PC.format(0.99) : PC.format(p); }
  function ago(b, w) { return b.last == null ? t("boss.t.never") : b.last === w.today ? t("boss.t.today") : plural("boss.t.ago", w.today - b.last); }
  function days(a, b) { return a === b ? plural("boss.days", b) : plural("boss.dayRange", b, { min: num(a) }); }
  function sentence(s) { return s.charAt(0).toLocaleUpperCase(S.LOCALE) + s.slice(1); }
  function meter(p, level) { return h("span", { class: "bt-meter bt-" + level, "aria-hidden": "true" }, h("span", { style: "width:" + Math.max(2, Math.round(100 * p)) + "%" })); }
  /** The reason for a boss's reliability today. */
  function trustWhy(b) {
    var test = b.info.test ? b.info.test[1] : 0;
    return b.trust === 3 ? t("boss.t.trust.why.good") : b.behind > 0 ? t("boss.t.trust.why.late") : b.model.level < 3 ? test < 100 ? t("boss.t.trust.why.few", { n: num(test) }) : t("boss.t.trust.why.off") : t("boss.t.trust.why.unseen");
  }
  function trust(n, why) {
    return h("span", { class: "bt-trust", title: why || null }, h("span", { class: "bt-dots", "aria-hidden": "true" }, [1, 2, 3].map(function (i) { return h("i", { class: i <= n ? "on" : null }); })), t("boss.t.trust." + n));
  }
  function phaseText(b) { return b.phase === "early" ? t("boss.t.phase.early", { date: shortDate(b.opens) }) : b.phase === "late" && b.unseen > 0.5 ? t("boss.t.phase.missed") : b.phase ? t("boss.t.phase." + b.phase) : ""; }
  /** The usual wait in words, for a boss without a window. */
  function usual(b) { return b.win ? days(b.win[0], b.win[1]) : b.run ? t("boss.t.usual.runs", { days: days(b.model.run[0], b.model.run[1]) }) : b.model.each ? t("boss.t.usual.places", { days: days(b.model.each[0], b.model.each[1]) }) : t(b.model.m === "rate" ? "boss.t.usual.any" : b.kind === "spots" ? "boss.t.usual.spots" : b.kind === "change" ? "boss.t.usual.phases" : "boss.t.usual.mixed"); }
  function kindText(b) { return b.kind === "spots" ? plural("boss.t.kind.spots", b.info.spots || 2) : t("boss.t.kind." + b.kind); }
  function star(b) { return FL ? FL.button({ kind: "creature", name: b.name }, { compact: true }) : null; }
  function field(label, control) { return h("div", { class: "field trk-field" }, h("label", { class: "field-label", for: control.id, text: label }), control); }
  function select(id, options, value, onpick) {
    var s = h("select", { class: "input", id: id, onchange: function () { onpick(s.value); } }, options.map(function (o) { return h("option", { value: o[0], selected: o[0] === value ? true : null, text: o[1] }); }));
    return s;
  }
  /**
   * The clock: a strip from the last appearance to the end of the usual days and a little further. The usual days are filled, the mark is today. For a boss that is past
   * them, the second round is drawn as well (it may have come once and nobody met it). The words beside it say the same.
   */
  function strip(b, wide) {
    var w = b.win;
    if (!w || b.age == null) return null;
    var end = Math.max(w[1] * 1.25 + 1, Math.min(b.age + 1, w[1] * 2.5)), at = Math.min(b.age, end);
    function band(a, z, cls) { a = Math.max(0, a - 0.5); z = Math.min(end, z + 0.5); return a >= end ? null : h("i", { class: cls, style: "left:" + 100 * a / end + "%;width:" + 100 * (z - a) / end + "%" }); }
    return h("span", { class: "bt-strip" + (wide ? " is-wide" : ""), "aria-hidden": "true" }, band(w[0], w[1], "bt-band"), b.age > w[1] ? band(2 * w[0], 2 * w[1], "bt-band bt-again") : null, h("b", { class: b.phase === "open" ? "is-in" : null, style: "left:" + 100 * at / end + "%" }));
  }
  /** The clock in words: "Day 9, usually 2 to 10 days", "Day 3, runs 4 to 6 days", or only what is usual. */
  function clockWords(b) {
    var n = b.win && b.age != null ? b.age : b.phase === "running" ? b.run.day : null;
    return n == null ? usual(b) : [h("strong", { text: t("boss.t.dayN", { n: num(n) }) }), ", ", b.win ? t("boss.t.usually", { days: usual(b) }) : usual(b), b.via ? ", " + t("boss.t.via", { host: b.via.name }) : ""];
  }
  /** The chance that it comes at all, for a boss of a world change: that this runs. Shown where it is clearly more than the chance of a record. */
  function there(b) { return h("span", { class: "bt-there", title: t(b.run ? "boss.t.runsNote" : "boss.t.thereNote"), text: t(b.run ? "boss.t.runs" : "boss.t.there", { p: brief(b.comes) }) }); }
  /**
   * Columns: [{v (0..1 of the height), title, label?, cls?, back? (a second value behind it)}], with every value as text for screen readers and in the table below the chart.
   * opts: hint (what stands above the chart until a column is pointed at), top and mid (the texts of the scale). A chart of its own because barChart() knows dates and counts.
   */
  function columns(items, label, opts) {
    var tip = h("p", { class: "bt-tip", "aria-hidden": "true", text: opts && opts.hint || "" }), old = tip.textContent;
    function say(x) { tip.textContent = x ? x.title : old; }
    function height(v) { return "height:" + Math.max(v > 0 ? 1.5 : 0, Math.round(1000 * v) / 10) + "%"; }
    return h("div", { class: "bt-chart" + (items.length < 25 ? " is-few" : "") }, tip, h("div", { class: "bt-plot" }, opts && opts.top ? h("div", { class: "bt-scale", "aria-hidden": "true" }, h("span", { text: opts.top }), h("span", { text: opts.mid })) : null,
      h("div", { class: "bt-cols", role: "img", "aria-label": label, onmouseleave: function () { say(null); } }, items.map(function (x) {
        return h("span", { class: "bt-col " + (x.cls || ""), title: x.title, onmouseenter: function () { say(x); }, onclick: function () { say(x); } }, x.back ? h("span", { class: "bt-back", style: height(x.back) }) : null, h("span", { class: "bt-bar", style: height(x.v) }), x.mark ? h("span", { class: "bt-mark" }) : null);
      })), h("div", { class: "bt-axis", "aria-hidden": "true" }, items.map(function (x) { return h("span", null, x.label ? h("b", { text: x.label }) : null); }))));
  }
  /** A round upper end for a scale of chances. */
  function roof(p) { return [0.05, 0.1, 0.2, 0.3, 0.5, 0.75, 1].filter(function (x) { return p <= x; })[0] || 1; }
  function download(name, rows) {
    var url = URL.createObjectURL(new Blob(["\ufeff" + R.csv(rows)], { type: "text/csv;charset=utf-8" })), a = h("a", { href: url, download: name });
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(url); }, 10000);
  }
  /** A list as plain text for a chat: a title, one boss a line, and the address it comes from. lines and address are functions, called on the click. */
  function copyButton(title, lines, address) {
    var b = h("button", { type: "button", class: "btn btn-small", onclick: function () {
      TF.copy([title()].concat(lines(), new URL(address(), location.href).href).join("\n")).then(function () { TF.confirmCopy(b, true); }, function () { TF.confirmCopy(b, false); });
    } }, S.icon("copy"), h("span", { class: "copy-label", text: t("boss.t.copy") }));
    return b;
  }
  function textLine(b, p) { return brief(p) + "  " + b.name + (b.info.place ? " (" + b.info.place + ")" : ""); }
  function csvButton(name, rows) { return h("button", { type: "button", class: "btn btn-small", onclick: function () { download(name, rows()); } }, t("boss.t.csv")); }
  function map(at) { return window.TF.site.paths.map + "#" + at.join(",") + ":2&layers=bosses,services,ways,notes,names,ground"; }
  function ext(address, text) { return h("a", { href: address, target: "_blank", rel: "noopener noreferrer" }, text, h("span", { class: "sr-only", text: " " + t("js.newTab") })); }

  // ---------------------------------------------------------------- the frame: views, world, how new the data is
  var TABS = [["", "boss.t.tab.chances"], ["week", "boss.t.tab.week"], ["kills", "boss.t.tab.kills"], ["all", "boss.t.tab.all"], ["worlds", "boss.t.tab.worlds"], ["accuracy", "boss.t.tab.accuracy"]];
  function tabs(current) {
    var w = params.get("world") || "", nav = h("nav", { class: "bt-tabs", "aria-label": t("boss.t.tab.label") }, TABS.map(function (x) {
      var q = (x[0] ? "view=" + x[0] : "") + (w ? (x[0] ? "&" : "") + "world=" + S.enc(w) : "");
      return h("a", { href: href(q), "aria-current": x[0] === current ? "page" : null, text: t(x[1]) });
    }), window.TF.site.paths.map ? h("a", { href: window.TF.site.paths.map + "#32800,32000,7:0.5&layers=bosses,services,names,ground" }, S.icon("map-pin"), t("boss.t.tab.map")) : null);
    setTimeout(function () { var on = nav.querySelector("[aria-current]"); if (on && nav.scrollWidth > nav.clientWidth) nav.scrollLeft = on.offsetLeft - nav.offsetLeft - 48; }, 0);   // on a phone the current view may stand outside
    return nav;
  }
  function worldSelect(current, onpick) {
    var s = select("bt-world", [[current, current]], current, onpick);
    DATA.file("models.json").then(function (m) {
      S.clear(s);
      m.names.forEach(function (n) { s.appendChild(h("option", { value: n, selected: n === current ? true : null, text: n })); });
      if (m.names.indexOf(current) < 0) s.insertBefore(h("option", { value: "", selected: true, disabled: true, text: "–" }), s.firstChild);
    }, function () { /* the current world stays */ });
    return field(t("trk.col.world"), s);
  }
  function goWorld(n) { S.rememberWorld(n); var p = new URLSearchParams(location.search); p.set("world", n); location.search = p.toString(); }
  /** What the numbers are based on, in one line; a warning when the newest list is missing. */
  function basis(w) {
    var wait = w.live && w.behind === 1 && Date.now() - startOf(w.today) < 5 * 3600000, late = !wait && (w.behind > 0 || !w.live);   // every night there are some minutes between the new day and its list
    var gaps = !wait && !late && w.bosses.some(function (b) { return b.open && b.model; }) ? w.unknown.length : 0;
    if (gaps) return h("p", { class: "bt-basis is-gaps" }, h("span", { class: "bt-dot", "aria-hidden": "true" }), plural("boss.t.basis.gaps", gaps, { date: date(w.asOf) }));
    return h("p", { class: "bt-basis" + (late ? " is-late" : wait ? " is-waiting" : "") }, h("span", { class: "bt-dot", "aria-hidden": "true" }), t(late ? "boss.t.basis.late" : wait ? "boss.t.basis.wait" : "boss.t.basis.ok", { world: w.world, date: date(wait ? w.today - 1 : w.asOf) }) + " ",
      late || wait ? null : h("span", { class: "trk-muted", text: t("boss.t.basis.next", { time: clock(w.today + 1) }) }));
  }
  /** Three o'clock in Berlin on the morning of a day, as a moment. */
  function startOf(day) {
    var ms = day * E.DAY;
    while (E.dayAt(ms) < day) ms += 3600000;
    return ms;
  }
  /** Three o'clock in Berlin on the morning of a day, on the visitor's clock. */
  function clock(day, short) {
    return new Intl.DateTimeFormat(S.LOCALE, short ? { hour: "numeric", minute: "2-digit" } : { day: "numeric", month: "short", hour: "numeric", minute: "2-digit" }).format(new Date(startOf(day)));
  }
  /** Of 10 appearances, about so many are recorded. */
  function tenths(x) { return num(Math.max(1, Math.min(10, Math.round(10 * x)))); }

  // ---------------------------------------------------------------- why a boss has this chance
  function reasons(b, w) {
    var m = b.model, out = [], win = b.win, us = win ? days(win[0], win[1]) : "", also;
    if (b.today == null) return [t("boss.t.why.never", { world: w.world, date: date(w.from) })];
    if (b.run) {
      out.push(t(b.run.on >= 0.5 ? "boss.t.why.running" : "boss.t.why.resting", { p: pc(b.run.on), n: num(b.run.day), days: days(m.run[0], m.run[1]) }));
      also = R.kin(b).filter(function (x) { return x.last === b.asOf; }).map(function (x) { return x.name; });
      if (also.length) out.push(t("boss.t.why.kin", { names: S.list ? S.list(also) : also.join(", ") }));
    } else if (b.clocks) {
      out.push(t("boss.t.why.twoWays", { host: m.host.name }));
      b.clocks.forEach(function (c) { if (c.age != null) out.push(t(c.via ? "boss.t.why.hostClock" : "boss.t.why.ownClock", { host: m.host.name, n: num(c.age), usual: days(c.win[0], c.win[1]) })); });
    } else if (m.each) out.push(t("boss.t.why.places", { days: days(m.each[0], m.each[1]) }), b.known.length > 2 ? t("boss.t.why.lastDays", { days: b.known.slice(-3).reverse().map(function (d) { return num(w.today - d); }).join(", ") }) : "");
    else if (b.phase === "early") out.push(t("boss.t.why.early", { usual: us, n: num(b.age), date: date(b.opens) }));
    else if (b.phase === "stay") out.push(t("boss.t.why.stay", { usual: us, date: date(b.opens) }));
    else if (b.phase === "open") out.push(t("boss.t.why.open", { usual: us, n: num(b.age) }));
    else if (b.phase === "late") out.push(t("boss.t.why.late", { usual: us, n: num(b.age) }));
    else if (m.m === "rate") out.push(t("boss.t.why.rate", { p: pc(b.today) }));
    else if (m.m === "kernel") out.push(t(b.kind === "spots" ? "boss.t.why.kernel" : "boss.t.why.waves"));
    else if (b.kind === "change") out.push(t("boss.t.why.phases", { n: plural("boss.days", b.since), first: pc(m.h[0]) }));
    else out.push(t("boss.t.why.table", { n: num(b.since) }));
    if (b.unseen != null || b.clocks || m.each) {
      if (b.unseen >= 0.05) out.push(t(b.unseen > 0.5 ? "boss.t.why.missed" : "boss.t.why.maybe", { p: pc(b.unseen), date: date(b.last) }));
      if (b.comes - b.today >= 0.02) out.push(t("boss.t.why.comes", { comes: pc(b.comes), p: pc(b.today), world: w.world }));
    } else if (Math.abs(b.r - 1) >= 0.1) out.push(t(b.r > 1 ? "boss.t.why.more" : "boss.t.why.less", { world: w.world, p: PC.format(Math.abs(b.r - 1)) }));
    if (b.lift >= 2 && b.today >= 0.05) out.push(t("boss.t.why.lift", { n: ONE.format(b.lift) }));
    if (b.behind > 0) out.push(plural("boss.t.why.behind", b.behind));
    if (b.seen.length && b.seen[b.seen.length - 1] === b.last && b.last !== b.lastKill) out.push(t("boss.t.why.seen", { date: date(b.last) }));
    return out.filter(Boolean);
  }
  /** What became of chances like this one in the test, in one sentence. */
  function record(b) {
    var g = b.today == null ? null : E.track(b.model, b.today);
    return g && g[0] >= 0.01 ? t("boss.t.trackRecord", { said: pc(g[0]), did: PC.format(g[1]), n: num(g[2]) }) : "";
  }

  // ---------------------------------------------------------------- the first view: the watch list of a world on a day
  function chances() {
    var name = worldName(), c = R.choices(params), w = null, said, all = {}, typing = null, SAVED = "tf-boss-views";
    var body = h("div", { class: "bt-out" }), status = h("p", { class: "sr-only", role: "status" }), listBox = h("div"), aside = h("div", { class: "bt-aside" }), alertBox = h("div"), news = h("div"), headline = h("h2", { class: "bt-headline" }), summary = h("p", { class: "bt-summary" }), fresh = h("div"), pickBox = h("div");
    var presets = h("div", { class: "bt-presets", role: "group", "aria-label": t("boss.t.show.label") }), saved = h("div", { class: "bt-saved" }), saver = h("div"), note = h("div");
    var q = h("input", { class: "input", id: "bt-q", type: "search", value: c.q, maxlength: "40", autocomplete: "off", spellcheck: "false", placeholder: t("boss.t.searchHint"), oninput: function () { c.q = q.value.trim(); clearTimeout(typing); typing = setTimeout(apply, 150); } });
    var day = h("input", { class: "input", id: "bt-day", type: "date", onchange: function () { if (day.value) go(E.toDay(day.value)); } });
    var back = h("button", { type: "button", class: "btn bt-step", "aria-label": t("boss.t.day.before"), onclick: function () { go(span()[0] - 1); } }, S.icon("chevron-right")), on = h("button", { type: "button", class: "btn bt-step", "aria-label": t("boss.t.day.after"), onclick: function () { go(span()[0] + 1); } }, S.icon("chevron-right"));
    var now = h("button", { type: "button", class: "btn btn-small bt-today", text: t("boss.t.day.today"), onclick: function () { go(w.today); day.focus(); } });
    function set(key) { return function (v) { c[key] = v; apply(); }; }
    var length = field(t("boss.t.when.label"), select("bt-days", R.SPANS.map(function (k) { return [k, plural("boss.t.when.long", +k)]; }), c.days, set("days")));
    var sort = field(t("js.sortByLabel"), select("bt-sort", R.SORTS.map(function (k) { return [k, t("boss.t.sort." + k)]; }), c.sort, set("sort")));
    var FILTERS = ["set", "kind", "trust", "rhythm", "min", "last"], count = h("span", { class: "bw-count" });
    function any(list) { return [["", t("boss.t.any")]].concat(list); }
    var more = h("details", { class: "bt-more", open: c.days !== "1" || FILTERS.some(function (k) { return c[k]; }) ? true : null }, h("summary", null, t("boss.t.more"), " ", count), h("div", { class: "trk-filters" }, length,
      field(t("boss.t.set.label"), select("bt-set", any(["world", "poi", "vampire", "zao", "hive", "essence", "rookgaard"].map(function (k) { return [k, t("boss.t.set." + k)]; })), c.set, set("set"))),
      field(t("boss.t.kind.label"), select("bt-kind", any(R.PREDICTED.concat(R.DATED).map(function (k) { return [k, k === "spots" ? t("boss.t.kind.places") : t("boss.t.kind." + k)]; })), c.kind, set("kind"))),
      field(t("boss.t.min.label"), select("bt-min", any(["2", "10", "30"].map(function (k) { return [k, t("boss.t.min.from", { p: PC.format(+k / 100) })]; })), c.min, set("min"))),
      field(t("boss.t.col.last"), select("bt-last", any([["3", t("boss.t.last.within", { n: num(3) })], ["7", t("boss.t.last.within", { n: num(7) })], ["30", t("boss.t.last.within", { n: num(30) })], ["over", t("boss.t.last.over", { n: num(30) })], ["never", t("boss.t.last.never")]]), c.last, set("last"))),
      field(t("boss.t.rhythm.label"), select("bt-rhythm", any(["strong", "some", "none"].map(function (k) { return [k, t("boss.t.rhythm." + k)]; })), c.rhythm, set("rhythm"))),
      field(t("boss.t.trust.title"), select("bt-trust", any([["2", t("boss.t.trust.min2")], ["3", t("boss.t.trust.3")]]), c.trust, set("trust"))),
      h("button", { type: "button", class: "btn btn-small bt-reset", text: t("boss.t.reset"), onclick: function () { FILTERS.forEach(function (k) { c[k] = ""; more.querySelector("#bt-" + k).value = ""; }); c.days = "1"; more.querySelector("#bt-days").value = "1"; apply(); } })), saver);
    var tools = h("div", { class: "bt-tools" }, h("div", { class: "bt-toolrow" }, h("div", { class: "trk-filters" }, field(t("boss.t.find"), q), sort), presets), saved, more);
    var board = h("section", { class: "bt-board", "aria-label": t("boss.t.board") }, h("div", { class: "bt-controls" }, worldSelect(name, goWorld), h("div", { class: "field trk-field bt-dayfield" }, h("label", { class: "field-label", for: "bt-day", text: t("trk.col.day") }), h("div", { class: "bt-stepper" }, back, day, on)), now), h("div", { class: "bt-says" }, headline, summary, fresh));
    S.add(S.clear(root), [tabs(""), board, body]);

    function apply() {
      history.replaceState(null, "", "?" + R.address(location.search, c) + location.hash);
      if (w) draw();
    }
    function span() { return R.period(c, w.today, R.firstPast(w)); }
    function isPast() { return span()[0] < w.today; }
    function go(d) { c.day = d === w.today ? "" : E.toIso(d); apply(); }
    /** The chosen days in words. */
    function whenText() {
      var s = span();
      return s[0] === s[1] ? s[0] === w.today ? t("boss.t.when.today") : s[0] === w.today + 1 ? t("boss.t.when.tomorrow") : fullDate(s[0]) : t("boss.t.when.span", { from: date(s[0]), to: date(s[1]) });
    }
    /** A row: a boss with a number, with a calendar, or without either. */
    function row(b, i) {
      var level = E.level(b.chance), id = "bt-w" + b.key, cells = [], more = null, open = null, whole = span()[0] === w.today && span()[1] === w.today;
      function cell(cls, label, value) { return h("div", { class: "bt-c " + cls }, h("span", { class: "bt-l", text: label }), value); }
      if (b.model) {
        cells = [h("div", { class: "bt-c bt-chance" }, b.chance == null ? h("span", { class: "bt-none", text: t("boss.t.noNumber") }) : [h("strong", { text: brief(b.chance) }), h("span", { class: "sr-only", text: " " + t("boss.t.level." + level) }), b.lift >= 2 && b.today >= 0.05 && !isPast() ? h("span", { class: "bt-lift", title: t("boss.t.why.lift", { n: ONE.format(b.lift) }), text: ONE.format(b.lift) + "×" }) : null, meter(b.chance, level), b.comes != null && whole && b.comes - b.today >= 0.05 ? there(b) : null]),
          cell("bt-clock", t("boss.t.col.clock"), [strip(b), h("span", { class: "bt-when" }, clockWords(b)), b.phase ? h("span", { class: "bt-phase is-" + b.phase, text: phaseText(b) }) : null]),
          cell("bt-last", t("boss.t.col.last"), [h("span", { text: ago(b, w) }), b.last != null ? h("span", { class: "bt-sub", text: shortDate(b.last) }) : null]),
          cell("bt-seven", t("boss.t.col.week"), brief(b.week)), cell("bt-rely", t("boss.t.trust.title"), b.trust ? trust(b.trust, trustWhy(b)) : "–")];
        if (b.today != null) {
          more = h("div", { class: "bt-why", id: id, hidden: true });
          open = h("button", { type: "button", class: "bt-open", "aria-expanded": "false", "aria-controls": id, "aria-label": t("boss.t.why.of", { boss: b.name }), onclick: function () {
            var on = more.hidden;
            if (on && !more.firstChild) S.add(more, [h("div", { class: "bt-reason" }, reasons(b, w).map(function (x) { return h("p", { text: x }); }), record(b) ? h("p", { class: "trk-muted", text: record(b) }) : null), h("div", { class: "bt-days7" }, b.next30.slice(0, 7).map(function (p, k) { return h("span", null, h("i", { "aria-hidden": "true" }, h("i", { style: "height:" + Math.max(3, Math.round(100 * p / roof(Math.max.apply(null, b.next30.slice(0, 7))))) + "%" })), h("b", { text: pc(p) }), h("small", { text: k ? WEEKDAY.format(utc(w.today + k)) : t("boss.t.now") })); })),
              h("dl", { class: "bt-small" }, [[t("boss.t.col.last"), ago(b, w)], [t("boss.t.col.week"), pc(b.week)], [t("boss.t.trust.title"), trust(b.trust, trustWhy(b))]].map(function (x) { return h("div", null, h("dt", { text: x[0] }), h("dd", null, x[1])); })), placeMaps(b, 1), h("p", { class: "bt-more-link" }, h("a", { href: bossHref(b.name, w.world) }, t("boss.t.allAbout", { boss: b.name }), " ", S.icon("arrow-right")))]);
            more.hidden = !on; open.setAttribute("aria-expanded", String(on));
          } }, S.icon("chevron-down"));
        }
      } else {
        var next = b.date ? b.date.wait === 0 ? t("boss.t.when.today") : date(b.date.day) : b.kind === "event" ? t(b.running ? "boss.t.eventNow" : "boss.t.eventNot") : t("boss.t.turnUnknown");
        cells = [h("div", { class: "bt-c bt-chance" }, h("strong", { class: "bt-date", text: next })), cell("bt-clock", t("boss.t.kind.label"), t("boss.t.kind." + b.kind)), cell("bt-last", t("boss.t.col.last"), [h("span", { text: ago(b, w) }), b.last != null ? h("span", { class: "bt-sub", text: shortDate(b.last) }) : null])];
      }
      return h("li", { class: "bt-row" + (b.model ? "" : " is-dated") }, h("span", { class: "bt-pic" }, S.creaturePic(b.name)), h("div", { class: "bt-who" }, h("h4", { class: "bw-name" }, h("a", { href: bossHref(b.name, w.world), text: b.name })), h("p", { class: "bt-sub", text: b.info.place || "" })), cells, h("div", { class: "bt-end" }, star(b), open), more);
    }
    function heads() { return h("div", { class: "bt-heads", "aria-hidden": "true" }, [null, t("boss.search"), t("boss.t.col.chance"), t("boss.t.col.clock"), t("boss.t.col.last"), plural("boss.days", 7), t("boss.t.trust.title"), null].map(function (x) { return h("span", { text: x || "" }); })); }
    function drawPresets() {
      var had = presets.contains(document.activeElement);
      S.add(S.clear(presets), R.VIEWS.map(function (k) {
        var n = R.pick(w, Object.assign({}, c, { show: k }), DATA.mine).length;
        return !n && k !== c.show && k !== "all" && k !== "mine" ? null : h("button", { type: "button", class: "chip", "data-key": k, "aria-pressed": c.show === k ? "true" : "false", onclick: function () { c.show = k; apply(); } }, t("boss.t.show." + k), h("span", { class: "bw-count", text: num(n) }));
      }));
      if (had) { var x = presets.querySelector('[data-key="' + c.show + '"]'); if (x) x.focus(); }
    }
    /** At the top while today is shown: the few bosses whose day it is. The list below begins with those that come nearly every day. It stays whatever is searched or filtered, so nothing jumps. */
    function drawPicks(show) {
      var found = show ? R.picks(w, 99) : [], best = found.slice(0, 4);
      if (pickBox.contains(document.activeElement)) return;
      S.add(S.clear(pickBox), best.length ? h("section", { class: "bt-group bt-picks" }, h("h3", { text: t("boss.t.picks.title") }), h("p", { class: "bt-sub", text: t("boss.t.picks.note") }), h("ol", null, best.map(function (b) {
        return h("li", { class: "bt-pick" }, h("span", { class: "bt-pic" }, S.creaturePic(b.name)), h("div", { class: "bt-who" }, h("h4", { class: "bw-name" }, h("a", { href: bossHref(b.name, w.world), text: b.name })), h("p", { class: "bt-sub", text: b.info.place || "" })),
          h("div", { class: "bt-chance" }, h("strong", { text: brief(b.today) }), h("span", { class: "bt-lift", title: t("boss.t.why.lift", { n: ONE.format(b.lift) }), text: ONE.format(b.lift) + "×" })), strip(b),
          h("p", { class: "bt-when" }, b.win && b.age != null || b.run ? clockWords(b) : t("boss.t.col.last") + ": " + ago(b, w)));
      })), h("p", { class: "table-more bt-pickbar" }, found.length > 4 ? h("button", { type: "button", class: "btn btn-small", text: t("trk.table.allRows", { n: num(found.length) }), onclick: function () { c.show = "worth"; apply(); var x = presets.querySelector('[data-key="worth"]'); if (x) x.focus({ preventScroll: true }); listBox.scrollIntoView({ block: "start" }); } }) : null,
        copyButton(function () { return w.world + ", " + date(w.today) + ": " + t("boss.t.picks.title"); }, function () { return found.map(function (b) { return textLine(b, b.today); }); }, function () { return href("world=" + S.enc(w.world) + "&show=worth"); }))) : null);
    }
    function savedViews() { try { var v = JSON.parse(localStorage.getItem(SAVED) || "[]"); return Array.isArray(v) ? v.filter(function (x) { return x && typeof x.name === "string" && typeof x.query === "string"; }).slice(0, 12) : []; } catch (e) { return []; } }
    function drawSaved() {
      var list = savedViews(), query = R.address("", Object.assign({}, c, { day: "" }));
      function store(v) { try { localStorage.setItem(SAVED, JSON.stringify(v)); } catch (e) { TF.announce(t("boss.t.saved.failed")); } drawSaved(); }
      S.add(S.clear(saved), list.map(function (v) {
        return h("span", { class: "bt-savedview" }, h("a", { class: "chip", href: href((v.query ? v.query + "&" : "") + "world=" + S.enc(w.world)), text: v.name }), h("button", { type: "button", class: "bt-x", "aria-label": t("boss.t.saved.remove", { name: v.name }), onclick: function () { store(savedViews().filter(function (x) { return x.name !== v.name; })); } }, "×"));
      }));
      S.add(S.clear(saver), query && !list.some(function (v) { return v.query === query; }) ? h("form", { class: "bt-save", onsubmit: function (e) {
        e.preventDefault();
        var name = e.target.elements.name.value.trim().slice(0, 30);
        if (name) store([{ name: name, query: query }].concat(savedViews().filter(function (x) { return x.name !== name; })));
      } }, h("label", { class: "sr-only", for: "bt-viewname", text: t("boss.t.saved.name") }), h("input", { class: "input", id: "bt-viewname", name: "name", maxlength: "30", placeholder: t("boss.t.saved.name"), autocomplete: "off" }), h("button", { class: "btn btn-small", text: t("boss.t.saved.save") })) : null);
    }
    /** A list that is cut after the first rows, with a button for the rest. */
    function cut(key, list, make, cls, first) {
      var n = all[key] ? list.length : first, ol = h("ol", { class: cls }, list.slice(0, n).map(make));
      return [ol, list.length > n ? h("p", { class: "table-more" }, h("button", { type: "button", class: "btn btn-small", text: t("trk.table.allRows", { n: num(list.length) }), onclick: function () {
        all[key] = true;
        var fresh = h("ol", { class: cls }, list.map(make));
        ol.replaceWith(fresh); this.parentNode.remove();
        var a = fresh.querySelectorAll("h4 a")[n]; if (a) a.focus({ preventScroll: true });
      } })) : null];
    }
    function drawDay() {
      var s = span(), over = isPast();
      day.value = E.toIso(s[0]); day.min = E.toIso(R.firstPast(w)); day.max = E.toIso(w.today + 365);
      back.disabled = s[0] <= R.firstPast(w); on.disabled = s[0] >= w.today + 365; now.hidden = s[0] === w.today;
      tools.hidden = over;
      headline.textContent = t(over ? "boss.t.head.past" : "boss.t.head.on", { when: whenText(), world: w.world });
    }
    function draw() {
      drawDay();
      if (isPast()) {
        if (said !== undefined) { drawPast(span()[0]); return; }
        aside.hidden = true; drawPicks(false); S.clear(listBox).appendChild(S.loading());   // what was said before is loaded when someone looks back for the first time
        DATA.said(w.world).then(function (x) { said = x; if (isPast()) draw(); });
        return;
      }
      drawPresets(); drawSaved();
      var n = FILTERS.filter(function (k) { return c[k]; }).length; count.textContent = n || c.days !== "1" ? num(n + (c.days !== "1")) : "";
      var list = R.pick(w, c, DATA.mine), parts = R.groups(list), chosen = c.q || c.show !== "all" || n, number = w.bosses.filter(function (b) { return b.chance != null; });
      drawPicks(span()[0] === w.today && span()[1] === w.today);
      summary.textContent = plural("boss.t.sum.likely", number.filter(function (b) { return b.chance >= 0.1; }).length, { p: PC.format(0.1) }) + " " + (w.noticed ? t("boss.t.sum.noticed", { world: w.world, n: tenths(w.noticed) }) + (w.noticed < 0.45 && c.sort !== "comes" ? " " + t("boss.t.sum.quiet") : "") : "");
      status.textContent = plural("boss.t.found", list.length, { world: w.world, when: whenText() });
      S.add(S.clear(note), null);
      S.add(S.clear(listBox), [parts.length ? parts.map(function (g) {
        return h("section", { class: "bt-group" }, h("h3", null, t("boss.t.group." + g.key), h("span", { class: "bw-count", text: num(g.list.length) })), h("p", { class: "bt-sub", text: t("boss.t.groupNote." + g.key) }), g.key === "raid" || g.key === "change" ? heads() : null, cut(g.key, g.list, row, "bt-list", chosen ? 30 : g.key === "raid" ? ROWS : g.key === "none" ? 5 : 8));
      }) : S.empty(c.show === "mine" && !w.bosses.some(DATA.mine) ? t("boss.mineEmpty") : t("boss.nothing")),
        list.length ? h("p", { class: "trk-actions" }, copyButton(function () { return headline.textContent + (span()[0] === span()[1] ? " (" + date(span()[0]) + ")" : ""); }, function () {
          return list.filter(function (b) { return b.chance != null; }).slice(0, 20).map(function (b) { return textLine(b, b.chance); });
        }, function () { var p = new URLSearchParams(location.search); p.set("world", w.world); return "?" + p; }), csvButton("bosses-" + w.world.toLowerCase() + "-" + E.toIso(w.today) + ".csv", function () {
          return [["world", "boss", "kind", "from", "to", "chance", "next_7_days", "comes_today", "came_unseen", "last_recorded", "days_since", "window_from", "window_to", "reliability", "rhythm", "model"]].concat(list.map(function (b) {
            var s = span(), f = function (x) { return x == null ? "" : x.toFixed(3); };
            return [w.world, b.name, b.kind, E.toIso(s[0]), E.toIso(s[1]), f(b.chance), f(b.week), f(b.comes), f(b.unseen), b.last == null ? "" : E.toIso(b.last), b.since, b.win ? b.win[0] : "", b.win ? b.win[1] : "", b.trust || "", b.rhythm || "", w.version];
          }));
        })) : null]);
      aside.hidden = false;
    }
    /** A day that is over: what was said about it, and what happened. */
    function drawPast(d) {
      var rows = R.past(w, d, said), ten = rows.slice(0, 10), hits = rows.filter(function (r) { return r.hit; }), sum = rows.reduce(function (a, r) { return a + r.p; }, 0);
      aside.hidden = true; drawPicks(false);
      status.textContent = plural("boss.t.found", rows.length, { world: w.world, when: whenText() });
      summary.textContent = rows.length ? t("boss.t.back.sum", { n: num(hits.length), e: ONE.format(sum), ten: num(ten.filter(function (r) { return r.hit; }).length) }) : "";
      S.add(S.clear(note), h("p", { class: "bt-pastnote", text: t(rows.length && rows[0].own ? "boss.t.back.own" : "boss.t.back.again") }));
      function item(r) {
        return h("li", { class: "bt-then" + (r.hit ? " is-hit" : "") }, h("span", { class: "bt-pic" }, S.creaturePic(r.b.name)), h("h4", { class: "bw-name" }, h("a", { href: bossHref(r.b.name, w.world), text: r.b.name })), h("div", { class: "bt-chance" }, h("strong", { text: pc(r.p) }), meter(r.p, E.level(r.p))), h("span", { class: "bt-result" }, r.hit ? [S.icon("check"), " ", t("boss.t.recorded")] : t("boss.t.back.no")));
      }
      var rare = hits.filter(function (r) { return ten.indexOf(r) < 0; });
      S.add(S.clear(listBox), rows.length ? [h("section", { class: "bt-group" }, h("h3", { text: t("boss.t.back.list") }), cut("past", rows, item, "bt-thenlist", 10)),
        rare.length ? h("section", { class: "bt-group" }, h("h3", null, t("boss.t.back.others"), h("span", { class: "bw-count", text: num(rare.length) })), h("p", { class: "bt-sub", text: t("boss.t.back.othersNote") }), h("ol", { class: "bt-thenlist" }, rare.map(item))) : null,
        h("p", { class: "trk-actions" }, h("a", { class: "btn btn-small", href: href("view=accuracy") }, t("boss.t.tab.accuracy")), csvButton("bosses-" + w.world.toLowerCase() + "-" + E.toIso(d) + ".csv", function () { return [["world", "boss", "day", "chance", "recorded"]].concat(rows.map(function (r) { return [w.world, r.b.name, E.toIso(d), r.p.toFixed(3), r.hit ? 1 : 0]; })); }))]
        : S.empty(t("boss.t.back.none")));
    }
    function pics(list, text, name) {
      return h("ul", { class: "bt-mini" }, list.map(function (b) { return h("li", null, S.creaturePic(b.name), h("a", { href: bossHref(b.name, w.world), text: name ? name(b) : b.name }), text(b)); }));
    }
    function drawAside() {
      var number = w.bosses.filter(function (b) { return b.today != null; });
      var seen = w.bosses.filter(function (b) { return b.lastKill === w.asOf; }).sort(function (a, b) { return (a.model ? a.model.n : 1e6) - (b.model ? b.model.n : 1e6); });
      var soon = number.filter(function (b) { return b.opens != null; }).sort(function (a, b) { return a.opens - b.opens || b.win[0] - a.win[0]; }).slice(0, 6);
      var once = {}, changes = w.bosses.filter(function (b) { return b.run && b.behind <= 2 && !once[b.model.of] && (once[b.model.of] = 1); }).sort(function (a, b) { return b.run.on - a.run.on; });   // each world change once, whichever of its bosses stands for it
      var cal = w.bosses.filter(function (b) { return b.date && b.date.wait <= 7; }).sort(function (a, b) { return a.date.day - b.date.day; });
      function near(d) { return h("span", { class: "trk-muted", text: d === w.today ? t("boss.t.when.today") : d - w.today === 1 ? t("boss.t.when.tomorrow") : shortDate(d) }); }
      S.add(S.clear(aside), [
        h("section", { class: "bt-panel" }, h("h3", { text: t("boss.t.top.fresh", { date: shortDate(w.asOf) }) }), seen.length ? pics(seen.slice(0, 6), function (b) { return h("span", { class: "trk-muted", text: b.model && b.model.n < 3000 ? t("boss.t.top.rare") : "" }); }) : h("p", { class: "bt-sub", text: t("boss.t.top.freshNone") }),
          seen.length > 6 ? h("p", { class: "bt-sub" }, h("button", { type: "button", class: "linklike", onclick: function () { c.show = "recent"; c.sort = "last"; sort.querySelector("select").value = "last"; apply(); presets.scrollIntoView({ block: "center" }); }, text: plural("boss.t.top.freshMore", seen.length - 6) })) : null),
        changes.length ? h("section", { class: "bt-panel" }, h("h3", { text: t("boss.t.top.changes") }), pics(changes, function (b) { return h("span", { class: "bt-phase is-" + b.phase, title: t("boss.t.runs", { p: brief(b.run.on) }), text: (b.phase === "running" ? t("boss.t.dayN", { n: num(b.run.day) }) + ", " : "") + t("boss.t.phase." + b.phase) }); }, function (b) { return b.info.set ? t("boss.t.set." + b.info.set) : b.name; })) : null,
        h("section", { class: "bt-panel" }, h("h3", { text: t("boss.t.top.soon") }), soon.length ? pics(soon, function (b) { return near(b.opens); }) : h("p", { class: "bt-sub", text: t("boss.t.top.soonNone") })),
        cal.length ? h("section", { class: "bt-panel" }, h("h3", { text: t("boss.t.top.dates") }), pics(cal, function (b) { return near(b.date.day); })) : null, alertBox]);
    }
    function load() {
      S.clear(body).appendChild(S.loading());
      DATA.load(name).then(function (x) {
        w = x; S.rememberWorld(w.world);
        S.add(S.clear(fresh), basis(w));
        S.add(S.clear(body), [news, note, pickBox, tools, h("div", { class: "bt-layout" }, h("div", { class: "bt-main" }, status, listBox), aside),
          S.about([h("p", { text: t("boss.t.about.what") }), h("p", { text: t("boss.t.about.chance") }), h("p", { text: t("boss.t.about.unseen") }), h("p", { text: t("boss.t.about.labels") }), h("p", { text: t("boss.t.basis.day", { from: clock(w.today), to: clock(w.today + 1) }) }), h("p", { text: completeness(w) }), h("p", null, t("boss.t.about.good") + " ", h("a", { href: href("view=accuracy") }, t("boss.t.tab.accuracy")))]), source(w)]);
        drawAside(); draw(); alerts(w, alertBox, news);
        // Bosses recorded on a day neither the file, the newest list nor the archive tells: the tracker's days, a few at a time.
        var open = w.bosses.filter(function (b) { return b.open && b.model; }).slice(0, 40), left = open.length;
        (function next() { var b = open.shift(); if (b) DATA.complete(w, b).then(next); else if (left) { left = 0; S.add(S.clear(fresh), basis(w)); drawAside(); draw(); } })();
      }).catch(function (e) { headline.textContent = ""; S.clear(body).appendChild(e.kind === "notfound" ? noWorld(name) : S.errorBox(e, load)); });
    }
    if (FL) FL.onChange(function () { if (w && !isPast()) { drawPresets(); if (c.show === "mine" && !listBox.contains(document.activeElement)) draw(); } });
    load();
  }
  /** How complete a world's lists are, in one sentence. */
  function completeness(w) { return t(w.missing.length ? "boss.t.lists.gaps" : "boss.t.lists.all", { world: w.world, n: num(w.lists), from: date(w.from), worked: num(w.worked || 0), missing: num(w.missing.length) }); }
  function source(w) { return h("p", { class: "field-hint bt-source" }, t("boss.t.source", { from: date(w.from), to: date(w.asOf), model: w.version }) + " ", ext("https://tibiadata.com/", "TibiaData"), ", ", ext("https://tibiamaps.io/", "TibiaMaps"), ", ", ext("https://tibia.fandom.com/", "TibiaWiki")); }
  function worldName() { var w = (params.get("world") || "").trim().slice(0, 30); return w ? w.charAt(0).toUpperCase() + w.slice(1).toLowerCase() : S.liveWorld(); }
  function noWorld(name) {
    var box = h("div", { class: "notice bw-noworld", role: "alert" }, h("p", { class: "notice-title", text: t("trk.near.noWorld", { name: name }) }));
    DATA.file("models.json").then(function (m) {
      var near = window.TFInsights.nearNames(name, m.names, 4), p = new URLSearchParams(location.search);
      if (near.length) S.add(box, [h("p", { text: t("trk.near.didYouMean") }), h("p", { class: "trk-actions" }, near.map(function (n) { p.set("world", n); return h("a", { class: "btn btn-small", href: "?" + p, text: n }); }))]);
    }, function () { /* the world list above is enough */ });
    return box;
  }

  // ---------------------------------------------------------------- the next seven days
  function week() {
    var name = worldName(), body = h("div", { class: "bt-out" }), steady = params.get("steady") === "1";
    S.add(S.clear(root), [tabs("week"), h("section", { class: "bt-board", "aria-label": t("boss.t.board") }, h("div", { class: "bt-controls" }, worldSelect(name, goWorld)), h("h2", { class: "bt-headline", text: t("boss.t.week.title", { world: name }) }), h("p", { class: "bt-summary", text: t("boss.t.week.lead") })), body]);
    (function load() {
      S.clear(body).appendChild(S.loading());
      DATA.load(name).then(function (w) {
        S.rememberWorld(w.world);
        var list = w.bosses.filter(function (b) { return b.today != null; }), box = h("div"), pick = h("input", { type: "checkbox", id: "bt-steady", checked: steady ? true : null, onchange: function () { steady = pick.checked; draw(); } });
        list.forEach(function (b) { b.best = Math.max.apply(null, b.next30.slice(0, 7)); });
        list.sort(function (a, b) { return b.best - a.best; });
        var cal = w.bosses.filter(function (b) { return b.date && b.date.wait < 7; }).sort(function (a, b) { return a.date.day - b.date.day; });
        function cellOf(p, best) { return h("td", { class: "bt-heat" + (best ? " is-best" : ""), style: "--v:" + Math.round(45 * Math.min(1, Math.sqrt(p / 0.6))) + "%" }, h("span", { text: p < 0.005 ? "·" : String(Math.round(100 * p)) })); }
        function draw() {
          var rows = list.filter(function (b) { return steady || b.rhythm !== "none"; }), first = 20;
          function table(n) {
            return h("table", { class: "bt-weektable" }, h("caption", { class: "sr-only", text: t("boss.t.week.caption", { world: w.world }) }), h("thead", null, h("tr", null, h("th", { scope: "col", text: t("boss.search") }), [0, 1, 2, 3, 4, 5, 6].map(function (i) { return h("th", { scope: "col" }, i ? WEEKDAY.format(utc(w.today + i)) : t("boss.t.now"), h("small", { text: String(utc(w.today + i).getUTCDate()) })); }), h("th", { scope: "col", class: "bt-sum", text: t("boss.t.col.week") }))),
              h("tbody", null, rows.slice(0, n).map(function (b) { var peak = R.peak(b.next30.slice(0, 7)); return h("tr", null, h("th", { scope: "row" }, S.creaturePic(b.name), h("a", { href: bossHref(b.name, w.world), text: b.name })), b.next30.slice(0, 7).map(function (p, i) { return cellOf(p, i === peak); }), h("td", { class: "bt-sum", text: brief(b.week) })); })),
              cal.length ? h("tbody", { class: "is-cal" }, h("tr", null, h("th", { scope: "colgroup", colspan: "9", text: t("boss.t.group.dated") })), cal.map(function (b) { return h("tr", null, h("th", { scope: "row" }, S.creaturePic(b.name), h("a", { href: bossHref(b.name, w.world), text: b.name })), [0, 1, 2, 3, 4, 5, 6].map(function (i) { var on = there(b, w.today + i, w); return h("td", { class: "bt-heat" + (on ? " is-there" : "") }, on ? [S.icon("check"), h("span", { class: "sr-only", text: t("boss.t.yes") })] : h("span", { text: "·" })); }), h("td", { class: "bt-sum" })); })) : null);
          }
          var made = table(first);
          S.add(S.clear(box), [h("div", { class: "bt-scroll", tabindex: "0", role: "region", "aria-label": t("boss.t.week.caption", { world: w.world }) }, made), rows.length > first ? h("p", { class: "table-more" }, h("button", { type: "button", class: "btn btn-small", text: t("trk.table.allRows", { n: num(rows.length) }), onclick: function () { made.replaceWith(table(rows.length)); this.parentNode.remove(); } })) : null]);
        }
        draw();
        S.add(S.clear(body), [basis(w), h("p", null, h("label", { class: "bt-check" }, pick, " ", t("boss.t.week.steady"))), box, h("p", { class: "field-hint", text: t("boss.t.week.note") }), source(w)]);
      }).catch(function (e) { S.clear(body).appendChild(e.kind === "notfound" ? noWorld(name) : S.errorBox(e, load)); });
    })();
  }
  /** Whether a boss with a calendar is there on a day. */
  function there(b, day, w) {
    var x = b.kind === "monthly" ? E.monthly(b.info.dates, day) : b.kind === "event" && b.info.yearly ? E.yearly(b.info.yearly, day) : b.kind === "weekly" ? E.weekly(b.info.weekdays, day) : b.kind === "rotation" && b.date ? { day: (day - b.date.day) % 5 === 0 ? day : -1 } : null;
    return !!x && x.day === day;
  }

  // ---------------------------------------------------------------- alerts
  function noticeText(n) { return t("boss.t.alert.text." + (n.run ? "running" : n.type), { boss: n.name, world: n.world, p: n.type === "chance" || n.type === "window" ? pc(n.value) : "", date: n.type === "seen" || n.type === "calendar" ? date(n.value) : "" }); }
  /** The alerts of a world: new notices stand in `news` at the top, the settings in `box`. */
  function alerts(w, box, news) {
    var p = DATA.prefs(), fresh = DATA.check(w), open = false;
    function push(list) {
      if (!p.push || !("Notification" in window) || Notification.permission !== "granted") return;
      list.slice(0, 5).forEach(function (n) { try { new Notification(n.name, { body: noticeText(n), tag: n.id }); } catch (e) { /* the notice is on the page as well */ } });
    }
    function save() { DATA.savePrefs(p); fresh = DATA.check(w).concat(fresh); p = DATA.prefs(); draw(); }
    function check(on, text, fn) { var i = h("input", { type: "checkbox", checked: on ? true : null, onchange: function () { fn(i.checked); } }); return h("label", { class: "bt-check" }, i, " ", text); }
    function draw() {
      var log = p.log.filter(function (n) { return !n.hide && !fresh.some(function (f) { return f.id === n.id; }); }).slice(0, 10), mine = w.bosses.some(DATA.mine);
      var d = h("details", { class: "bt-alerts", open: open ? true : null, ontoggle: function () { open = d.open; } }, h("summary", null, t("boss.t.alert.title"), h("span", { class: "bw-count", text: p.on ? t("boss.t.alert.on") : t("boss.t.alert.off") })),
        h("div", { class: "bt-alertbody" }, h("p", { class: "bw-sub", text: t("boss.t.alert.lead") }), check(p.on, t("boss.t.alert.use"), function (v) { p.on = v; save(); }),
          p.on && !mine ? h("p", { class: "field-hint", text: t("boss.t.alert.follow") }) : null,
          p.on ? h("fieldset", null, h("legend", { text: t("boss.t.alert.which") }), R.TYPES.map(function (k) { return check(p.types.indexOf(k) >= 0, t("boss.t.alert.type." + k), function (v) { p.types = v ? p.types.concat([k]) : p.types.filter(function (x) { return x !== k; }); save(); }); })) : null,
          p.on ? h("div", { class: "trk-filters" }, field(t("boss.t.alert.min"), select("bt-amin", [10, 20, 30, 50].map(function (n) { return [String(n), PC.format(n / 100)]; }), String(p.min), function (v) { p.min = +v; save(); })),
            field(t("boss.t.alert.rest"), select("bt-arest", [1, 3, 7].map(function (n) { return [String(n), plural("boss.t.alert.every", n)]; }), String(p.rest), function (v) { p.rest = +v; save(); }))) : null,
          p.on && "Notification" in window ? check(p.push && Notification.permission === "granted", t("boss.t.alert.push"), function (v) {
            if (!v) { p.push = false; save(); return; }
            Notification.requestPermission().then(function (r) { p.push = r === "granted"; save(); if (!p.push) TF.announce(t("boss.t.alert.denied")); });
          }) : null,
          log.length ? [h("h3", { text: t("boss.t.alert.log") }), h("ul", { class: "bt-log" }, log.map(function (n) { return h("li", null, h("span", { class: "trk-muted", text: shortDate(n.day) + " " }), h("a", { href: bossHref(n.name, n.world), text: noticeText(n) })); })), h("button", { type: "button", class: "btn btn-small", text: t("boss.t.alert.clear"), onclick: function () { p.log.forEach(function (n) { n.hide = true; }); DATA.savePrefs(p); draw(); } })] : null));
      S.add(S.clear(news), fresh.length ? h("div", { class: "notice bt-fresh", role: "status" }, h("p", { class: "notice-title", text: plural("boss.t.alert.fresh", fresh.length) }), h("ul", null, fresh.map(function (n) { return h("li", null, h("a", { href: bossHref(n.name, n.world), text: noticeText(n) })); }))) : null);
      S.add(S.clear(box), d);
    }
    draw(); push(fresh);
    // While the page stays open, a new list can arrive: look again every half hour, never in the background.
    var timer = setInterval(function () {
      if (document.hidden || !p.on) return;
      DATA.forget(w.world);
      DATA.load(w.world).then(function (x) { if (x.asOf === w.asOf && x.today === w.today) return; w = x; var more = DATA.check(w); p = DATA.prefs(); fresh = more.concat(fresh); draw(); push(more); }, function () { /* next time */ });
    }, 30 * 60000);
    addEventListener("pagehide", function () { clearInterval(timer); });
  }

  // ---------------------------------------------------------------- one boss
  /** The next 30 days: solid the chance that it is recorded, behind it (clock model) the chance that it comes at all. */
  function forecastChart(b, w) {
    var most = Math.max.apply(null, b.next30.concat(b.comesNext || [])), top = roof(most), two = !!b.comesNext && b.comesNext.some(function (x, i) { return x - b.next30[i] >= 0.02; }), comes = t(b.run ? "boss.t.chart.runs" : "boss.t.chart.comes");
    if (most < 0.01) return S.empty(t("boss.t.chart.nextNone", { p: PC.format(0.01) }));
    var items = b.next30.map(function (p, i) { return { v: p / top, back: two ? b.comesNext[i] / top : 0, title: fullDate(w.today + i) + ": " + pc(p) + (two ? " (" + comes + ": " + pc(b.comesNext[i]) + ")" : ""), label: i % 5 === 0 ? i ? shortDate(w.today + i) : t("boss.t.now") : "", cls: "bt-" + E.level(p) }; });
    return S.chartBlock(t("boss.t.chart.next"), columns(items, t("boss.t.chart.nextAlt", { boss: b.name, p: pc(Math.max.apply(null, b.next30)) }), { hint: t("boss.t.chart.point"), top: PC.format(top), mid: PC1.format(top / 2) }), two ? [S.legendItem("bt-sw-in", t("boss.t.chart.recorded")), S.legendItem("bt-sw-back", comes)] : [],
      S.table([{ label: t("trk.col.day"), get: function (r) { return fullDate(w.today + r.i); } }, { label: t("boss.t.chart.recorded"), num: true, get: function (r) { return pc(r.p); } }, two ? { label: comes, num: true, get: function (r) { return pc(b.comesNext[r.i]); } } : null].filter(Boolean), b.next30.map(function (p, i) { return { i: i, p: p }; }), t("boss.t.chart.next")));
  }
  /** On which day after the last time it comes: the share of each day, with the usual days and today marked. For a world change: how many days it runs. For two raids: the boss's own one. */
  function waitChart(b) {
    var m = b.clocks ? b.model.own : b.model, lasts = !!b.run, ticks = m.m === "clock", w = lasts ? b.model.run : b.model.w, now = lasts ? b.phase === "running" ? b.run.day : null : b.clocks ? b.clocks[0].age : ticks ? b.age : b.since;
    var chance = lasts ? m.end : ticks ? m.s : m.h, left = 1, share = [], i, n = lasts || ticks ? chance.length : Math.min(chance.length, w ? Math.max(w[1] + 6, Math.min(now || 0, w[1] * 3) + 2) : 60), from = w && w[0] > 60 ? w[0] - 12 : 1;
    for (i = 1; i <= n; i++) { share[i] = left * chance[i - 1]; left *= 1 - chance[i - 1]; }
    while (ticks && n > w[1] + 1 || lasts && n > w[1] + 2 && share.slice(n).reduce(function (x, y) { return x + y; }, 0) < 0.03) n--;
    var top = roof(Math.max.apply(null, share.slice(from, n + 1))), step = n - from > 40 ? 10 : n - from > 14 ? 5 : 1, items = [], title = t(lasts ? "boss.t.chart.lasts" : ticks ? "boss.t.chart.returns" : "boss.t.chart.wait"), usualDays = w ? days(w[0], w[1]) : "–";
    for (i = from; i <= n; i++) items.push({ v: share[i] / top, title: plural("boss.days", i) + ": " + PC1.format(share[i]), label: i === from && from % step < step - 2 || i % step === 0 ? num(i) : "", cls: w && i >= w[0] && i <= w[1] ? "bt-in" : "bt-out2", mark: i === now });
    return S.chartBlock(title, columns(items, t("boss.t.chart.waitAlt", { boss: b.name, usual: usualDays }), { hint: t(lasts ? "boss.t.chart.lastsHint" : ticks ? "boss.t.chart.returnsHint" : "boss.t.chart.waitHint"), top: PC.format(top), mid: PC1.format(top / 2) }),
      [w ? S.legendItem("bt-sw-in", t("boss.t.chart.usual")) : null, now != null && now <= n && now >= from ? S.legendItem("bt-sw-mark", t("boss.t.chart.today")) : null],
      S.table([{ label: title, get: function (r) { return plural("boss.days", r.i); } }, { label: t("boss.t.col.share"), num: true, get: function (r) { return PC1.format(r.s); } }], items.map(function (x, k) { return { i: from + k, s: share[from + k] }; }), title));
  }
  /** What was said about each of the last 90 days from the days before it, and what happened. */
  function pastSection(b, w) {
    var box = h("div", null, S.loading());
    DATA.said(w.world).then(function (said) {
      var rows = R.pastOf(w, b, said, 90), known = rows.filter(function (r) { return r.p != null; }), hits = known.filter(function (r) { return r.hit; });
      if (!known.length) { box.replaceChildren(S.empty(t("boss.t.back.none"))); return; }
      var most = Math.max.apply(null, known.map(function (r) { return r.p; })), top = roof(most), sum = known.reduce(function (a, r) { return a + r.p; }, 0);
      box.replaceChildren(h("p", { class: "bt-answer", text: t("boss.t.past.sum", { n: num(hits.length), e: ONE.format(sum) }) }), S.chartBlock(t("boss.t.chart.past"), columns(rows.map(function (r, k) { return { v: (r.p || 0) / top, title: fullDate(r.d) + ": " + pc(r.p) + (r.hit ? ", " + t("boss.t.recorded") : ""), label: k % 15 === 0 ? shortDate(r.d) : "", cls: "bt-past" + (r.hit ? " bt-hit" : ""), mark: r.hit }; }), t("boss.t.chart.pastAlt", { boss: b.name, n: num(hits.length) }), { hint: t("boss.t.chart.point"), top: PC.format(top), mid: PC1.format(top / 2) }),
        [S.legendItem("bt-sw-past", t("boss.t.chart.said")), S.legendItem("bt-sw-mark", t("boss.t.recorded"))],
        S.table([{ label: t("trk.col.day"), get: function (r) { return date(r.d); } }, { label: t("boss.t.col.chance"), num: true, get: function (r) { return pc(r.p); } }, { label: t("boss.t.recorded"), get: function (r) { return r.hit ? t("boss.t.yes") : "–"; } }], rows.slice().reverse(), t("boss.t.chart.past"))));
    });
    return S.section(t("boss.t.past.title"), box, t("boss.t.past.note"));
  }
  function periodForm(b, w) {
    var out = h("output", { class: "bt-answer", for: "bt-a bt-b" }), a = h("input", { class: "input", type: "date", id: "bt-a", value: E.toIso(w.today), min: E.toIso(w.today), max: E.toIso(w.today + 365) }), z = h("input", { class: "input", type: "date", id: "bt-b", value: E.toIso(w.today + 6), min: E.toIso(w.today), max: E.toIso(w.today + 365) });
    function at(x) { return Math.min(w.today + 365, Math.max(w.today, x.value ? E.toDay(x.value) : w.today)); }
    function say() {
      var s = [at(a), at(z)].sort(function (x, y) { return x - y; });
      out.textContent = t(s[0] === s[1] ? "boss.t.period.one" : "boss.t.period.many", { p: pc(R.chance(b, s[0], s[1])), from: date(s[0]), to: date(s[1]) });
    }
    [a, z].forEach(function (x) { x.addEventListener("change", say); });
    say();
    return h("div", { class: "bt-period" }, h("h3", { class: "bt-h3", text: t("boss.t.period.title") }), h("div", { class: "trk-filters" }, field(t("boss.t.when.from"), a), field(t("boss.t.when.to"), z)), h("p", null, out), h("p", { class: "field-hint", text: t("boss.t.period.hint") }));
  }
  /** The calendar of a year: a column for each week, a square for each day. year: 0 for the last twelve months. */
  function calendar(b, w) {
    var box = h("div"), first = +E.toIso(w.from).slice(0, 4), last = +E.toIso(w.asOf).slice(0, 4), years = [0], y, month = new Intl.DateTimeFormat(S.LOCALE, { month: "short", timeZone: "UTC" }), seen = Object.create(null), sight = Object.create(null), gone = Object.create(null);
    b.days.forEach(function (d) { seen[d] = 1; }); b.seen.forEach(function (d) { sight[d] = 1; }); w.missing.forEach(function (d) { gone[d] = 1; });
    for (y = last; y >= first; y--) years.push(y);
    function draw(year) {
      var a = year ? E.toDay(year + "-01-01") : w.asOf - 364, z = year ? E.toDay(year + "-12-31") : w.asOf, start = a - (a + 3) % 7, cells = [], heads = [], d, n = 0, col = 0, shown = -1;
      for (d = start; d <= z; d++) {
        var in_ = d >= a && d >= w.from && d <= w.asOf, cls = !in_ ? "is-off" : seen[d] ? "is-hit" : sight[d] ? "is-sight" : gone[d] ? "is-gone" : "";
        if (in_ && seen[d]) n++;
        if ((d + 3) % 7 === 0) { col++; var m = utc(Math.max(d, a)).getUTCMonth(); if (m !== shown && d + 6 <= z) { if (heads.length === 1 && col < 4) heads.pop(); heads.push(h("span", { style: "grid-column:" + col, text: month.format(utc(Math.max(d, a))) })); shown = m; } }   // the first month may have only a week or two: no room for its name
        cells.push(h("i", { class: cls || null, title: in_ ? date(d) + ": " + t(seen[d] ? "boss.t.recorded" : sight[d] ? "boss.t.cal.sight" : gone[d] ? "boss.t.cal.gone" : "boss.t.cal.no") : null }));
      }
      var scroll = h("div", { class: "bt-scroll", tabindex: "0", role: "region", "aria-label": t("boss.t.cal.title", { world: w.world }) }, h("div", { class: "bt-cal", role: "img", "aria-label": t("boss.t.cal.alt", { boss: b.name, n: num(n), from: date(Math.max(a, w.from)), to: date(Math.min(z, w.asOf)) }) }, h("div", { class: "bt-months", "aria-hidden": "true" }, heads), h("div", { class: "bt-squares" }, cells)));
      box.replaceChildren(h("div", { class: "chips", role: "group", "aria-label": t("boss.t.cal.period") }, years.map(function (x) { return h("button", { type: "button", class: "chip", "aria-pressed": x === year ? "true" : "false", onclick: function () { draw(x); box.querySelector('[aria-pressed="true"]').focus(); }, text: x ? String(x) : t("boss.t.cal.last") }); })),
        scroll, h("p", { class: "trk-legend" }, S.legendItem("bt-sw-in", t("boss.t.recorded")), S.legendItem("bt-sw-no", t("boss.t.cal.no")), w.missing.length ? S.legendItem("bt-sw-gone", t("boss.t.cal.gone")) : null, b.seen.length ? S.legendItem("bt-sw-sight", t("boss.t.cal.sight")) : null));
      if (!year) scroll.scrollLeft = scroll.scrollWidth;
    }
    draw(0);
    setTimeout(function () { var s = box.querySelector(".bt-scroll"); if (s) s.scrollLeft = s.scrollWidth; }, 0);
    return box;
  }
  function historySection(b, w) {
    var merge = b.kind === "raid", s = E.stats(b.days, w.from, w.asOf, merge), rows;
    if (!s.count) return S.section(t("boss.t.history.title", { world: w.world }), S.empty(t("boss.t.why.never", { world: w.world, date: date(w.from) })));
    rows = E.visits(b.days, merge); rows = rows.map(function (x, i) { return { from: x[0], to: x[1], gap: i ? x[0] - rows[i - 1][0] : null }; }).reverse();
    return S.section(t("boss.t.history.title", { world: w.world }), [
      S.tiles([[t("boss.t.history.count"), num(s.count), t("boss.t.history.since", { date: date(w.from) })], [t("boss.t.history.recent"), num(s.d30) + " / " + num(s.d90) + " / " + num(s.d365), t("boss.t.history.recentNote")],
        [t("boss.t.history.between"), s.median == null ? "–" : plural("boss.days", Math.round(s.median)), s.mean == null ? "" : t("boss.t.history.betweenNote", { mean: ONE.format(s.mean), min: num(s.min), max: num(s.max) })], b.sum ? [t("boss.t.history.kills"), num(b.sum[0]), plural("boss.t.history.deaths", b.sum[1])] : null].filter(Boolean)),
      h("h3", { class: "bt-h3", text: t("boss.t.cal.title", { world: w.world }) }), calendar(b, w),
      S.sortTable([{ key: "day", phone: "main", label: t("trk.col.day"), firstDir: "desc", value: function (r) { return r.from; }, get: function (r) { return r.from === r.to ? date(r.from) : t("boss.t.when.span", { from: date(r.from), to: date(r.to) }); } }, { key: "gap", phone: "side", label: t("boss.t.col.wait"), num: true, firstDir: "desc", value: function (r) { return r.gap || 0; }, get: function (r) { return r.gap == null ? "–" : plural("boss.days", r.gap); } }], rows, t("boss.t.history.title", { world: w.world }), { key: "day", dir: "desc", first: 6 }),
      h("p", { class: "trk-actions" }, csvButton(b.key + "-" + w.world.toLowerCase() + ".csv", function () { return [["world", "boss", "day", "source"]].concat(b.days.map(function (d) { return [w.world, b.name, E.toIso(d), "Tibia.com kill statistics"]; }), b.seen.map(function (d) { return [w.world, b.name, E.toIso(d), "verified sighting"]; })); }))],
      merge ? t("boss.t.history.merged") : t("boss.t.history.each"));
  }
  function worldsSection(b, w) {
    var box = h("div", null, S.loading()), m = b.model, own = m && ["clock", "hazard", "rate"].indexOf(m.m) >= 0;   // the others need all days of the world, not only the last one
    DATA.file("overview.json").then(function (o) {
      var rows = o.worlds.map(function (n, i) {
        var x = o.bosses[b.key][i], last = n === w.world && b.lastKill ? b.lastKill : x[0], since = last ? w.today - last : null, p = own && (last || m.m === "rate") ? E.forecast(m, last ? [last] : [], Math.max(o.to, last), w.today, x[4], 1) : null, c = m && m.m === "clock" && last ? E.hidden(m, [last], Math.max(o.to, last), w.today, x[4], 1) : null;
        return { world: n, last: last || null, since: since, n: x[1], year: x[2], days: w.today - o.since[i], p: n === w.world ? b.today : p && p[0], comes: n === w.world ? b.comes : c && c.comes };
      });
      box.replaceChildren(S.sortTable([
        { key: "world", phone: "main", label: t("trk.col.world"), value: function (r) { return r.world; }, get: function (r) { return h("a", { href: bossHref(b.name, r.world), "aria-current": r.world === w.world ? "true" : null, text: r.world }); } },
        own ? { key: "p", phone: "side", label: t("boss.t.col.today"), num: true, firstDir: "desc", value: function (r) { return r.p == null ? -1 : r.p; }, get: function (r) { return pc(r.p); } } : null,
        m && m.m === "clock" ? { key: "comes", label: t("boss.t.col.comes"), num: true, firstDir: "desc", value: function (r) { return r.comes == null ? -1 : r.comes; }, get: function (r) { return pc(r.comes); } } : null,
        { key: "last", phone: "sub", label: t("boss.t.col.last"), firstDir: "desc", value: function (r) { return r.last || 0; }, get: function (r) { return r.last ? shortDate(r.last) + " (" + num(r.since) + ")" : t("boss.t.never"); } },
        { key: "year", label: t("boss.t.col.year"), num: true, firstDir: "desc", value: function (r) { return r.year; }, get: function (r) { return num(r.year); } },
        { key: "every", label: t("boss.t.col.every"), num: true, firstDir: "asc", value: function (r) { return r.n ? r.days / r.n : 1e9; }, get: function (r) { return r.n > 2 ? ONE.format(r.days / r.n) : "–"; } }].filter(Boolean), rows, t("boss.t.worlds.of", { boss: b.name }), { key: own ? "p" : "last", dir: "desc", first: S.phone() ? 6 : 10 }));
    }, function (e) { box.replaceChildren(S.errorBox(e, function () { box.replaceWith(worldsSection(b, w).lastChild); })); });
    return S.section(t("boss.t.worlds.compare"), box, t("boss.t.worlds.note"));
  }
  /** How it appears: facts read from TibiaWiki, by hand; and bosses players look for together with it. */
  function howSection(b, w) {
    var i = b.info, facts = [[t("boss.t.kind.label"), kindText(b)]], kin = w.bosses.filter(function (x) { return x !== b && (i.set ? x.info.set === i.set : i.event ? x.info.event === i.event : b.kind === "rotation" || b.kind === "monthly" ? x.kind === b.kind : i.place && x.info.place === i.place); });
    function near(x) { return b.model && b.model.host === x || x.model && x.model.host === b ? 0 : 1; }   // the boss it comes with, first
    kin.sort(function (x, y) { return near(x) - near(y); });
    if (i.class) facts.push([t("boss.t.class.label"), t("boss.t.class." + i.class)]);
    if (i.place) facts.push([t("boss.t.place"), i.at ? h("span", null, i.place + " (", h("a", { href: map(i.at[0]), text: t("boss.t.map") }), ")") : i.place]);
    if (b.kind === "raid" || b.kind === "spots") facts.push([t("boss.t.announced.label"), t(i.announced ? "boss.t.announced.yes" : "boss.t.announced.no")]);
    if (i.stay) facts.push([t("boss.t.stay"), plural("boss.t.hours", i.stay)]);
    if (i.cooldown) facts.push([t("boss.t.cooldown"), hours(i.cooldown)]);
    return S.section(t("boss.t.how"), [h("p", { text: t("boss.t.kindText." + b.kind) }), b.kind !== "event" && (i.seasons || []).length ? h("p", { text: t("boss.t.alsoEvent", { span: seasonText(i.seasons[i.seasons.length - 1]) }) }) : null, b.kind === "event" && b.date ? h("p", { text: t("boss.t.eventSame", { from: shortDate(b.date.from), to: shortDate(b.date.until) }) }) : null, h("dl", { class: "bt-dl" }, facts.map(function (f) { return h("div", null, h("dt", { text: f[0] }), h("dd", null, f[1])); })),
      kin.length ? [h("h3", { class: "bt-h3", text: t("boss.t.kin") }), h("ul", { class: "bt-kin" }, kin.slice(0, 12).map(function (x) { return h("li", null, S.creaturePic(x.name), h("a", { href: bossHref(x.name, w.world), text: x.name }), x.today != null ? h("strong", { text: pc(x.today) }) : x.date ? h("span", { class: "trk-muted", text: shortDate(x.date.day) }) : null); }))] : null], t("boss.t.howNote"));
  }
  function hours(n) { var d = Math.floor(n / 24), r = n - 24 * d; return n < 1 ? plural("boss.t.minutes", Math.round(n * 60)) : [d ? plural("boss.days", d) : "", r ? plural("boss.t.hours", Math.round(r)) : ""].filter(Boolean).join(", "); }
  function modelSection(b, w) {
    var m = b.model, x = b.info.test, wait = R.wait(w, b), list = [];
    list.push(h("p", { text: t("boss.t.model." + m.m, { host: m.host ? m.host.name : "" }) }), h("p", { text: t("boss.t.model.data", { n: num(m.n), worlds: num(w.models.worlds), from: date(w.models.from), to: date(w.models.to) }) + " " + completeness(w) }));
    if (m.m === "clock") {
      var first = tenths(m.q[0]), later = m.q[Math.min(3, m.q.length - 1)];   // a boss that is nearly always noticed has no "after several that nobody noticed"
      list.push(h("p", { text: t(later < m.q[0] - 0.05 && tenths(later) !== first ? "boss.t.model.noticed" : "boss.t.model.noticedAlike", { n: tenths(m.seen), first: first, later: tenths(later) }) }));
    }
    if (Math.abs(m.trend - 1) >= 0.05) list.push(h("p", { text: t(m.trend > 1 ? "boss.t.model.trendMore" : "boss.t.model.trendLess", { p: PC.format(Math.abs(m.trend - 1)) }) }));
    if (x) list.push(h("p", { text: t("boss.t.model.test", { n: num(x[0]), k: num(x[1]), e: num(Math.round(x[2])) }) + " " + (x[3] >= 1 ? t("boss.t.model.gain", { p: PC.format(x[3] / 100) }) : t("boss.t.model.noGain")) }));
    if (wait) list.push(h("p", { text: wait.median == null ? t("boss.t.wait.long") : t("boss.t.wait.text", { median: inDays(wait.median, w), early: inDays(wait.early, w), late: wait.late == null ? t("boss.t.wait.open") : inDays(wait.late, w) }) }));
    return S.section(t("boss.t.model.title"), [h("div", { class: "bt-prose" }, list), h("p", null, h("a", { href: href("view=accuracy") }, t("boss.t.tab.accuracy"), " ", S.icon("arrow-right")))]);
  }
  function inDays(n, w) { return n === 0 ? t("boss.t.when.today").toLowerCase() : shortDate(w.today + n); }
  function reportSection(b, w) {
    var day = h("input", { class: "input", type: "date", id: "bt-rday", value: E.toIso(w.today), max: E.toIso(w.today) }), time = h("input", { class: "input", type: "time", id: "bt-rtime" }), place = h("input", { class: "input", id: "bt-rplace", maxlength: "80" }), note = h("input", { class: "input", id: "bt-rnote", maxlength: "200" }), box = h("p", { class: "trk-actions" });
    function text() { return ["world: " + w.world, "boss: " + b.name, "day: " + day.value, "time: " + time.value, "place: " + place.value.trim(), "comment: " + note.value.trim()].join("\n"); }
    function links() {
      var title = "Boss sighting: " + b.name + ", " + w.world, cfg = TF.site.bossData;
      S.add(S.clear(box), [h("a", { class: "btn btn-small", href: "mailto:" + cfg.mail + "?subject=" + S.enc(title) + "&body=" + S.enc(text()) }, t("boss.t.report.mail")), h("a", { class: "btn btn-small", href: cfg.issues + "?title=" + S.enc(title) + "&body=" + S.enc(text()), target: "_blank", rel: "noopener noreferrer" }, t("boss.t.report.github"), h("span", { class: "sr-only", text: " " + t("js.newTab") }))]);
    }
    [day, time, place, note].forEach(function (x) { x.addEventListener("input", links); });
    links();
    return h("details", { class: "trk-about bt-report" }, h("summary", { text: t("boss.t.report.title") }), h("div", { class: "trk-about-body" }, h("p", { text: t("boss.t.report.lead") }), h("div", { class: "trk-filters" }, field(t("trk.col.day"), day), field(t("boss.t.report.time"), time), field(t("boss.t.place"), place), field(t("boss.t.report.note"), note)), box, h("p", { class: "field-hint", text: t("boss.t.report.how") })));
  }
  /** The page's own head names the boss: its picture, name, kind and place, and the way back. */
  function head(name, sub) {
    var box = document.querySelector(".calc-head"), h1 = box && box.querySelector("h1"), lead = document.querySelector(".page-head .lead"), crumb = document.querySelector('.crumbs [aria-current="page"]');
    if (!h1) return;
    if (!box.classList.contains("bt-headed")) {
      if (crumb) { crumb.removeAttribute("aria-current"); var text = crumb.textContent; S.add(S.clear(crumb), h("a", { href: href("world=" + S.enc(worldName())), text: text })); crumb.after(h("li", { "aria-current": "page", text: name })); }
      box.classList.add("bt-headed");
    }
    var pic = S.creaturePic(name, "lg"), old = box.querySelector(".page-tile, .bt-portrait");
    var img = pic && pic.querySelector("img");
    if (img) img.addEventListener("load", function () { if (img.naturalWidth <= 34) { img.style.width = 2 * img.naturalWidth + "px"; img.style.imageRendering = "pixelated"; } });   // small ones at twice their size, pixel by pixel
    if (pic) { var frame = h("span", { class: "bt-portrait" }, pic); if (old) old.replaceWith(frame); else box.insertBefore(frame, box.firstChild); }
    h1.textContent = name;
    document.querySelectorAll('.crumbs [aria-current="page"]').forEach(function (x) { x.textContent = name; });
    if (lead) lead.textContent = sub;
  }
  /** The answer in one panel: today's chance, where its clock stands, the week, the last record, how far the number can be relied on. */
  function answer(b, w) {
    if (b.today == null) return h("div", { class: "bt-verdict" }, h("div", { class: "bt-big" }, h("span", { class: "bt-l", text: t("boss.t.tile.today") }), h("strong", { text: "–" }), h("span", { text: t("boss.t.noNumber") })), h("div", { class: "bt-reason" }, reasons(b, w).map(function (x) { return h("p", { text: x }); })));
    var wait = R.wait(w, b), win = b.win;
    function fact(label, value, note) { return h("div", null, h("dt", { text: label }), h("dd", null, h("strong", null, value), note ? h("span", { class: "bt-sub", text: note }) : null)); }
    return h("div", { class: "bt-verdict" },
      h("div", { class: "bt-big" }, h("span", { class: "bt-l", text: t("boss.t.tile.today") }), h("strong", { text: brief(b.today) }), h("span", { text: t("boss.t.level." + b.level) }), meter(b.today, b.level)),
      h("div", { class: "bt-state" }, win && b.age != null || b.run ? h("div", { class: "bt-bigclock" }, h("p", null, clockWords(b), b.phase ? [" ", h("span", { class: "bt-phase is-" + b.phase, text: phaseText(b) })] : null), strip(b, true)) : null,
        h("div", { class: "bt-reason" }, reasons(b, w).map(function (x) { return h("p", { text: x }); }), record(b) ? h("p", { class: "trk-muted", text: record(b) }) : null)),
      h("dl", { class: "bt-factlist" }, fact(t("boss.t.tile.tomorrow"), pc(b.next30[1]), t("boss.t.tile.tomorrowNote")), fact(t("boss.t.tile.week"), pc(b.week), t("boss.t.tile.weekNote")), b.comes != null ? fact(t(b.run ? "boss.t.tile.runs" : "boss.t.tile.comes"), pc(b.comes), t(b.run ? "boss.t.runsNote" : "boss.t.tile.comesNote")) : null,
        fact(t("boss.t.col.last"), ago(b, w), b.last == null ? "" : date(b.last)), wait && wait.median != null ? fact(t("boss.t.tile.half"), wait.median === 0 ? t("boss.t.when.today") : date(w.today + wait.median), t("boss.t.tile.halfNote")) : null,
        fact(t("boss.t.rhythm.label"), t("boss.t.rhythm." + b.rhythm), t("boss.t.rhythm.note." + b.rhythm)), fact(t("boss.t.trust.title"), trust(b.trust), trustWhy(b))));
  }
  /** Where it appears: sections of the game's map with a cross, and the way to the whole map: the satellite map above the ground, the floor itself (from the map page's tiles) under it. */
  function placeMaps(b, most) {
    var maps = R.maps(b.info.at), many = (b.info.at || []).length > 1, base = window.TFPictures && window.TFPictures.base;
    if (!maps.length || !base) return null;
    return h("div", { class: "bt-maps" }, maps.slice(0, most).map(function (m) {
      return h("figure", { class: "bt-map" }, h("div", { class: "bt-mapbox" }, h("img", { src: base + "maps/" + m.at.join("-") + (m.at[2] > 7 ? ".webp" : ".jpg"), width: 320, height: 200, loading: "lazy", decoding: "async", alt: t("boss.t.mapAlt", { boss: b.name, place: b.info.place || "" }) }),
        m.marks.map(function (x) { return h("span", { class: "bt-spot", style: "left:" + x.x.toFixed(1) + "%;top:" + x.y.toFixed(1) + "%", "aria-hidden": "true" }, many ? h("b", { text: num(x.n) }) : null); })),
        h("figcaption", null, m.marks.map(function (x) {
          var z = x.at[2];
          return h("span", null, h("a", { href: map(x.at), text: many ? t("boss.t.mapN", { n: num(x.n) }) : t("boss.t.mapOpen") }), z === 7 ? null : " · " + plural(z > 7 ? "boss.t.floorsDown" : "boss.t.floorsUp", Math.abs(z - 7)));
        })));
    }));
  }
  function placeSection(b) {
    var maps = placeMaps(b), x = b.info;
    return maps && S.section(t("boss.t.where"), maps, [t(x.at.length > 1 ? "boss.t.whereMany" : "boss.t.whereNote"), t("boss.t.placeBy." + (x.by || "wiki")), x.near ? t("boss.t.placeBy.near") : ""].join(" ").trim());
  }
  /** The parts of a boss's page: with a number, or with a calendar. extra: a section of bosses.js (its boosted days). */
  function one(b, w, extra) {
    var top, parts = [];
    head(b.name, [t("boss.t.kind." + (b.kind === "spots" ? "places" : b.kind)), b.info.place].filter(Boolean).join(" · "));
    if (b.model) {
      top = answer(b, w);
      parts.push(placeSection(b));
      if (b.next30) parts.push(S.section(t("boss.t.coming"), [forecastChart(b, w), periodForm(b, w)], t("boss.t.comingNote")));
      parts.push(historySection(b, w));
      if (b.next30 && (b.model.m === "clock" || b.run || b.clocks || b.model.m === "hazard" && b.kind !== "change")) parts.push(S.section(t(b.run ? "boss.t.lasts" : b.clocks ? "boss.t.returnsOwn" : "boss.t.returns"), waitChart(b), t(b.run ? "boss.t.lastsNote" : b.model.m === "clock" || b.clocks && b.model.own.m === "clock" ? "boss.t.returnsNote" : "boss.t.rhythmNote")));
      if (b.next30) parts.push(pastSection(b, w));
      parts.push(worldsSection(b, w), howSection(b, w), modelSection(b, w));
    } else {
      var next = b.date ? b.date.wait === 0 ? t("boss.t.when.today") : date(b.date.day) : "–";
      top = b.kind === "event" ? S.tiles([b.date ? [t("boss.t.tile.next"), b.running ? t("boss.t.eventNow") : next, b.running ? t("boss.t.eventUntil", { date: date(b.date.until) }) : plural("boss.t.in", b.date.wait)] : null, [t("boss.t.eventLast"), (b.info.seasons || []).length ? seasonText(b.info.seasons[b.info.seasons.length - 1]) : "–", b.date ? "" : t(b.running ? "boss.t.eventNow" : "boss.t.eventNot")], [t("boss.t.col.last"), ago(b, w), b.last == null ? "" : date(b.last)]].filter(Boolean)) :
        S.tiles([[t("boss.t.tile.next"), next, b.date && b.date.wait ? plural("boss.t.in", b.date.wait) : b.date ? "" : t("boss.t.turnUnknown")], [t("boss.t.col.last"), ago(b, w), b.last == null ? "" : date(b.last)]]);
      parts.push(placeSection(b), howSection(b, w));
      if (b.kind === "event" && (b.info.seasons || []).length) parts.push(S.section(t("boss.t.seasons"), h("ul", null, b.info.seasons.slice().reverse().map(function (s) { return h("li", { text: seasonText(s) }); })), t("boss.t.seasonsNote")));
      parts.push(historySection(b, w), worldsSection(b, w));
    }
    return [basis(w), top, parts, extra, reportSection(b, w), source(w)];
  }
  function seasonText(s) { return s[0] === s[1] ? date(s[0]) : t("boss.t.when.span", { from: date(s[0]), to: date(s[1]) }); }

  // ---------------------------------------------------------------- all bosses: how each one is met
  var WAYS = { self: R.PREDICTED, dated: R.DATED, quest: ["quest"], regular: ["regular"], part: ["part"], unknown: ["unknown"] };
  function allBosses() {
    var body = h("div", { class: "bt-out" }, S.loading()), q = params.get("q") || "", way = params.get("way") || "", name = worldName();
    S.add(S.clear(root), [tabs("all"), h("h2", { class: "bt-headline", text: t("boss.t.all.title") }), h("p", { class: "bt-summary", text: t("boss.t.all.lead") }), body]);
    (function load() {
      DATA.file("models.json").then(function (m) {
        var rows = Object.keys(m.bosses).map(function (k) { var x = m.bosses[k]; return { name: x.name, kind: x.kind, cls: x.class || "", cool: x.cooldown || 0, place: x.place || "", with: "", model: x.model }; }).concat(m.others.map(function (x) { return { name: x[0], kind: x[1], cls: x[2], cool: x[3], place: x[4] || "", with: x[5] || "" }; }));
        function wayOf(r) { return Object.keys(WAYS).filter(function (k) { return WAYS[k].indexOf(r.kind) >= 0; })[0]; }
        var input = h("input", { class: "input", id: "bt-allq", type: "search", value: q, maxlength: "40", autocomplete: "off", spellcheck: "false", placeholder: t("boss.t.searchHint"), oninput: function () { q = input.value; draw(); } }), chips = h("div", { class: "chips", role: "group", "aria-label": t("boss.t.kind.label") }), count = h("p", { class: "trk-count", role: "status" }), box = h("div");
        function draw() {
          var had = chips.contains(document.activeElement), words = R.norm(q).split(" ").filter(Boolean), p = new URLSearchParams(location.search);
          if (q.trim()) p.set("q", q.trim()); else p.delete("q");
          if (way) p.set("way", way); else p.delete("way");
          history.replaceState(null, "", "?" + p);
          var hits = rows.filter(function (r) { var text = R.norm([r.name, r.place, r.with].join(" ")); return words.every(function (x) { return text.indexOf(x) >= 0; }); }), list = hits.filter(function (r) { return !way || wayOf(r) === way; });
          S.add(S.clear(chips), [""].concat(Object.keys(WAYS)).map(function (k) { var n = k ? hits.filter(function (r) { return wayOf(r) === k; }).length : hits.length; return h("button", { type: "button", class: "chip", "aria-pressed": way === k ? "true" : "false", onclick: function () { way = k; draw(); } }, t(k ? "boss.t.way." + k : "boss.t.show.all"), h("span", { class: "bw-count", text: num(n) })); }));
          if (had) chips.querySelector('[aria-pressed="true"]').focus();
          count.textContent = plural("boss.t.all.found", list.length);
          S.add(S.clear(box), [way ? h("p", { class: "bt-prose", text: t("boss.t.wayText." + way) }) : null, list.length ? S.sortTable([
            { key: "name", phone: "main", label: t("boss.search"), value: function (r) { return r.name; }, get: function (r) { return S.withPic(S.creaturePic(r.name), h("a", { href: bossHref(r.name, name), text: r.name })); } },
            { key: "kind", phone: "sub", label: t("boss.t.kind.label"), value: function (r) { return t(r.kind === "spots" ? "boss.t.kind.places" : "boss.t.kind." + r.kind); }, get: function (r) { return t(r.kind === "spots" ? "boss.t.kind.places" : "boss.t.kind." + r.kind); } },
            { key: "place", label: t("boss.t.all.where"), value: function (r) { return r.place || r.with; }, get: function (r) { return r.place || r.with ? [r.place, r.place && r.with ? h("br") : null, r.with ? h("span", { class: "bt-sub", text: r.with }) : null] : "–"; } },
            { key: "usual", label: t("boss.t.col.usual"), value: function (r) { return r.model && r.model.w ? r.model.w[0] : null; }, get: function (r) { return r.model && r.model.w ? days(r.model.w[0], r.model.w[1]) : r.model && r.model.run ? t("boss.t.usual.runs", { days: days(r.model.run[0], r.model.run[1]) }) : r.model && r.model.each ? days(r.model.each[0], r.model.each[1]) : "–"; } },
            { key: "class", label: t("boss.t.class.label"), value: function (r) { return r.cls; }, get: function (r) { return r.cls ? t("boss.t.class." + r.cls) : "–"; } },
            { key: "cool", label: t("boss.t.cooldownShort"), num: true, firstDir: "desc", value: function (r) { return r.cool; }, get: function (r) { return r.cool ? hours(r.cool) : "–"; } }].filter(function (x) { return x.key === "name" || list.some(function (r) { var v = x.value(r); return v !== "" && v != null && v !== 0; }); }), list, t("boss.t.all.title"), { key: "name", dir: "asc", first: S.phone() ? 20 : 40 }) : S.empty(t("boss.nothing"))]);
        }
        S.add(S.clear(body), [h("div", { class: "trk-filters bt-allfilter" }, field(t("boss.t.find"), input)), chips, count, box, h("p", { class: "field-hint", text: t("boss.t.howNote") })]);
        draw();
      }).catch(function (e) { S.clear(body).appendChild(S.errorBox(e, load)); });
    })();
  }

  // ---------------------------------------------------------------- the worlds
  var ODD = 3.6;   // standard deviations: with 90 worlds, chance alone reaches this about once in 35 looks
  /** The bosses that come twice a year, and the worlds where that is now. */
  function greatTable(m, o) {
    var rows = R.great(m, o, Math.max(o.to + 1, E.dayAt(Date.now())), 14);
    return rows.length ? S.sortTable([
      { key: "boss", phone: "main", label: t("boss.search"), value: function (r) { return r.name; }, get: function (r) { return S.withPic(S.creaturePic(r.name), h("a", { href: bossHref(r.name, r.world), text: r.name })); } },
      { key: "world", phone: "sub", label: t("trk.col.world"), value: function (r) { return r.world; }, get: function (r) { return r.world; } },
      { key: "from", phone: "sub", label: t("boss.t.great.window"), firstDir: "asc", value: function (r) { return r.from; }, get: function (r) { return t("boss.t.when.span", { from: shortDate(r.from), to: shortDate(r.to) }); } },
      { key: "today", label: t("boss.t.col.today"), num: true, firstDir: "desc", value: function (r) { return r.today; }, get: function (r) { return pc(r.today); } },
      { key: "week", phone: "side", label: t("boss.t.col.week"), num: true, firstDir: "desc", value: function (r) { return r.week; }, get: function (r) { return pc(r.week); } }], rows, t("boss.t.great.title"), { key: "week", dir: "desc", first: S.phone() ? 8 : 12 }) : S.empty(t("boss.t.great.none"));
  }
  function worldsView() {
    var body = h("div", { class: "bt-out" }, S.loading());
    S.add(S.clear(root), [tabs("worlds"), body]);
    (function load() {
      Promise.all([DATA.file("overview.json"), DATA.file("models.json")]).then(function (a) {
        var o = a[0], m = a[1], rec = o.recent, rows = o.worlds.map(function (n, i) { var x = rec.worlds[n] || [0, 0, 0]; return { world: n, got: x[0], exp: x[1], z: x[2], active: o.activity[n] || 1, noticed: (o.noticed || {})[n], days: o.to - o.since[i] + 1 }; });
        var odd = rows.filter(function (r) { return Math.abs(r.z) >= ODD; }).sort(function (x, y) { return x.z - y.z; }), bosses = Object.keys(rec.bosses).filter(function (k) { return Math.abs(rec.bosses[k][2]) >= ODD; });
        function state(r) { return Math.abs(r.z) < ODD ? h("span", { class: "trk-muted", text: t("boss.t.worlds.usual") }) : h("span", { class: "badge " + (r.z > 0 ? "trk-badge-ok" : "trk-badge-warn"), text: t(r.z > 0 ? "boss.t.worlds.more" : "boss.t.worlds.less") }); }
        S.add(S.clear(body), [S.section(t("boss.t.great.title"), greatTable(m, o), t("boss.t.great.note", { date: date(o.to) })),
          S.section(t("boss.t.worlds.title"), [S.tiles([[t("boss.t.worlds.tileWorlds"), num(o.worlds.length), t("boss.t.history.since", { date: date(o.from) })], [t("boss.t.worlds.tileLess"), num(odd.filter(function (r) { return r.z < 0; }).length), odd.filter(function (r) { return r.z < 0; }).slice(0, 4).map(function (r) { return r.world; }).join(", ")], [t("boss.t.worlds.tileMore"), num(odd.filter(function (r) { return r.z > 0; }).length), odd.filter(function (r) { return r.z > 0; }).slice(-4).map(function (r) { return r.world; }).join(", ")]]),
          S.sortTable([
            { key: "world", phone: "main", label: t("trk.col.world"), value: function (r) { return r.world; }, get: function (r) { return h("a", { href: href("world=" + S.enc(r.world)), text: r.world }); } },
            { key: "got", phone: "side", label: t("boss.t.worlds.got"), num: true, firstDir: "desc", value: function (r) { return r.got; }, get: function (r) { return num(r.got); } },
            { key: "exp", label: t("boss.t.worlds.exp"), num: true, firstDir: "desc", value: function (r) { return r.exp; }, get: function (r) { return num(Math.round(r.exp)); } },
            { key: "z", phone: "sub", label: t("boss.t.worlds.state"), firstDir: "asc", value: function (r) { return r.z; }, get: state },
            { key: "active", label: t("boss.t.worlds.active"), num: true, firstDir: "desc", value: function (r) { return r.active; }, get: function (r) { return PC.format(r.active); } },
            { key: "noticed", label: t("boss.t.worlds.noticed"), num: true, firstDir: "desc", value: function (r) { return r.noticed; }, get: function (r) { return r.noticed == null ? "–" : PC.format(r.noticed); } },
            { key: "days", label: t("boss.t.worlds.days"), num: true, firstDir: "asc", value: function (r) { return r.days; }, get: function (r) { return num(r.days); } }], rows, t("boss.t.worlds.title"), { key: "got", dir: "desc", first: S.phone() ? 12 : 25 })], t("boss.t.worlds.lead", { from: date(rec.from), to: date(rec.to) })),
          S.section(t("boss.t.worlds.bosses"), bosses.length ? h("ul", null, bosses.map(function (k) { var x = rec.bosses[k]; return h("li", null, h("a", { href: bossHref(m.bosses[k].name), text: m.bosses[k].name }), ": " + t(x[2] > 0 ? "boss.t.worlds.bossMore" : "boss.t.worlds.bossLess", { n: num(x[0]), e: num(Math.round(x[1])) })); })) : h("p", { text: t("boss.t.worlds.bossesNone") }), t("boss.t.worlds.bossesNote")),
          o.weekday.length ? S.section(t("boss.t.weekday"), h("ul", null, o.weekday.map(function (x) { var hi = x[2].indexOf(Math.max.apply(null, x[2])), lo = x[2].indexOf(Math.min.apply(null, x[2])), f = new Intl.DateTimeFormat(S.LOCALE, { weekday: "long", timeZone: "UTC" });
            function wd(i) { return f.format(new Date(Date.UTC(2024, 0, 1 + i))); }
            return h("li", null, h("a", { href: bossHref(m.bosses[x[0]].name), text: m.bosses[x[0]].name }), ": " + t("boss.t.weekdayText", { most: wd(hi), more: PC.format(x[2][hi] - 1), least: wd(lo), less: PC.format(1 - x[2][lo]) })); })), t("boss.t.weekdayNote")) : null,
          S.about([h("p", { text: t("boss.t.worlds.about") }), h("p", { text: t("boss.t.worlds.aboutActive") }), h("p", { text: t("boss.t.worlds.aboutNoticed") })])]);
      }).catch(function (e) { S.clear(body).appendChild(S.errorBox(e, load)); });
    })();
  }

  // ---------------------------------------------------------------- how good the chances were
  function pairs(groups, caption) {
    var said = t("boss.t.acc.said"), did = t("boss.t.acc.did");
    return S.chartBlock(caption, h("div", { class: "bt-pairs", role: "img", "aria-label": caption + ": " + groups.map(function (g) { return pc(g[0]) + " / " + pc(g[1]); }).join("; ") }, groups.map(function (g) {
      return h("div", { class: "bt-pair" }, h("span", { class: "bt-pairbars", title: said + " " + PC1.format(g[0]) + ", " + did + " " + PC1.format(g[1]) }, h("i", { class: "bt-said", style: "height:" + Math.max(1, g[0] * 100) + "%" }), h("i", { class: "bt-did", style: "height:" + Math.max(1, g[1] * 100) + "%" })), h("b", { text: brief(g[0]) }));
    })), [S.legendItem("bt-sw-said", said), S.legendItem("bt-sw-did", did)],
      S.table([{ label: said, num: true, get: function (g) { return PC1.format(g[0]); } }, { label: did, num: true, get: function (g) { return PC1.format(g[1]); } }, { label: t("boss.t.acc.cases"), num: true, get: function (g) { return num(g[2]); } }], groups, caption));
  }
  function gain(x) { return 1 - x.loss / x.lossSame; }
  function accuracyView() {
    var body = h("div", { class: "bt-out" }, S.loading());
    S.add(S.clear(root), [tabs("accuracy"), body]);
    (function load() {
      Promise.all([DATA.file("accuracy.json"), DATA.file("models.json")]).then(function (z) {
        var a = z[0], m = z[1], d = a.day, wk = a.week, by = Object.keys(a.bosses).map(function (k) { return Object.assign({ key: k, name: m.bosses[k].name, model: m.bosses[k].model.m }, a.bosses[k]); });
        function cols(first) { return [first, { key: "rec", label: t("boss.t.acc.records"), num: true, firstDir: "desc", value: function (r) { return r.records; }, get: function (r) { return num(r.records); } }, { key: "exp", label: t("boss.t.acc.expected"), num: true, firstDir: "desc", value: function (r) { return r.expected; }, get: function (r) { return num(Math.round(r.expected)); } },
          { key: "gain", phone: "side", label: t("boss.t.acc.better"), num: true, firstDir: "desc", value: gain, get: function (r) { return PC.format(gain(r)); } }]; }
        S.add(S.clear(body), [h("p", { class: "lead2", text: t("boss.t.acc.lead", { from: date(a.from), to: date(a.to) }) }),
          S.tiles([[t("boss.t.acc.tileCases"), num(d.n), t("boss.t.acc.tileCasesNote", { n: num(d.records) })], [t("boss.t.acc.tileError"), t("boss.t.acc.points", { n: ONE.format(d.calibration.error * 100) }), t("boss.t.acc.tileErrorNote")], [t("boss.t.acc.better"), PC.format(gain(d)), t("boss.t.acc.tileBetterNote")], [t("boss.t.acc.tileTop"), PC.format(a.top5.hit), t("boss.t.acc.tileTopNote", { p: PC.format(a.top5.random) })]]),
          S.section(t("boss.t.acc.day"), pairs(d.calibration.groups, t("boss.t.acc.dayChart")), t("boss.t.acc.dayNote")),
          S.section(t("boss.t.acc.week"), pairs(wk.calibration.groups, t("boss.t.acc.weekChart"))),
          S.section(t("boss.t.acc.levels"), S.table([{ label: t("boss.t.trust.title"), get: function (r) { return trust(+r[0]); } }, { label: t("boss.t.acc.tileCases"), num: true, get: function (r) { return num(r[1].n); } }, { label: t("boss.t.acc.distance"), num: true, get: function (r) { return new Intl.NumberFormat(S.LOCALE, { maximumFractionDigits: 2 }).format(100 * r[1].error); } }, { label: t("boss.t.acc.better"), num: true, get: function (r) { return PC.format(gain(r[1])); } }],
            ["3", "2", "1"].filter(function (k) { return a.levels[k] && a.levels[k].records >= 30; }).map(function (k) { return [k, a.levels[k]]; }), t("boss.t.acc.levels")), t("boss.t.acc.levelsNote")),
          S.section(t("boss.t.acc.lists"), S.table([{ label: t("boss.t.acc.fromChance"), get: function (r) { return PC.format(r[0]); } }, { label: t("boss.t.acc.came"), num: true, get: function (r) { return PC.format(r[2]); } }, { label: t("boss.t.acc.share"), num: true, get: function (r) { return PC.format(r[3]); } }, { label: t("boss.t.acc.cases"), num: true, get: function (r) { return num(r[1]); } }], a.from_chance, t("boss.t.acc.lists")), t("boss.t.acc.listsNote")),
          a.wait ? S.section(t("boss.t.acc.waits"), h("p", { class: "bt-prose", text: t("boss.t.acc.waitsText", { n: num(a.wait.n), inside: PC.format(a.wait.inside), early: PC.format(a.wait.early), late: PC.format(a.wait.late), median: ONE.format(a.wait.median) }) })) : null,
          S.section(t("boss.t.acc.bosses"), S.sortTable(cols({ key: "name", phone: "main", label: t("boss.search"), value: function (r) { return r.name; }, get: function (r) { return h("a", { href: bossHref(r.name), text: r.name }); } }).concat([{ key: "model", phone: "sub", label: t("boss.t.acc.model"), value: function (r) { return r.model; }, get: function (r) { return t("boss.t.acc.kind." + r.model); } }]), by, t("boss.t.acc.bosses"), { key: "gain", dir: "desc", first: S.phone() ? 10 : 20 }), t("boss.t.acc.bossesNote")),
          S.section(t("boss.t.acc.groups"), S.table([{ label: t("boss.t.kind.label"), get: function (r) { return r[0] === "spots" ? t("boss.t.kind.places") : t("boss.t.kind." + r[0]); } }, { label: t("boss.t.acc.records"), num: true, get: function (r) { return num(r[1].records); } }, { label: t("boss.t.acc.expected"), num: true, get: function (r) { return num(Math.round(r[1].expected)); } }, { label: t("boss.t.acc.better"), num: true, get: function (r) { return PC.format(gain(r[1])); } }], R.PREDICTED.filter(function (k) { return a.kinds[k]; }).map(function (k) { return [k, a.kinds[k]]; }), t("boss.t.acc.groups"))),
          S.section(t("boss.t.acc.months"), S.table([{ label: t("boss.t.acc.month"), get: function (r) { return new Intl.DateTimeFormat(S.LOCALE, { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(r[0] + "-15T00:00:00Z")); } }, { label: t("boss.t.acc.records"), num: true, get: function (r) { return num(r[1].records); } }, { label: t("boss.t.acc.expected"), num: true, get: function (r) { return num(Math.round(r[1].expected)); } }, { label: t("boss.t.acc.better"), num: true, get: function (r) { return PC.format(gain(r[1])); } }], Object.keys(a.months).map(function (k) { return [k, a.months[k]]; }), t("boss.t.acc.months"))),
          S.section(t("boss.t.acc.worlds"), S.sortTable(cols({ key: "name", phone: "main", label: t("trk.col.world"), value: function (r) { return r.name; }, get: function (r) { return h("a", { href: href("world=" + S.enc(r.name)), text: r.name }); } }), Object.keys(a.worlds).map(function (k) { return Object.assign({ name: k }, a.worlds[k]); }), t("boss.t.acc.worlds"), { key: "gain", dir: "desc", first: 10 })),
          S.section(t("boss.t.acc.method"), h("div", { class: "bt-prose" }, ["days", "checked", "clock", "pair", "places", "cycle", "hazard", "rate", "kernel", "world", "test", "limits"].map(function (k) { return h("p", { text: t("boss.t.method." + k) }); }))),
          S.section(t("boss.t.acc.versions"), S.table([{ label: t("boss.t.acc.version"), get: function (r) { return r[0]; } }, { label: t("trk.col.day"), get: function (r) { return S.dateText(r[1]); } }, { label: "Log loss", num: true, get: function (r) { return r[2].toFixed(4); } }, { label: "Brier", num: true, get: function (r) { return r[3].toFixed(4); } }], a.history.slice().reverse(), t("boss.t.acc.versions")), t("boss.t.acc.versionsNote"))]);
      }).catch(function (e) { S.clear(body).appendChild(S.errorBox(e, load)); });
    })();
  }

  window.TFBossPages = { tabs: tabs, chances: chances, week: week, all: allBosses, one: one, head: head, worlds: worldsView, accuracy: accuracyView, worldName: worldName, worldSelect: worldSelect, star: star, bossHref: bossHref };
})();
