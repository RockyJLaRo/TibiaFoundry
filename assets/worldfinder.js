/*
 * World Finder (world-finder/): four questions (region, PvP type, hours, crowded or quiet) and the worlds that fit, the best
 * three with reasons. The answers are in the address (?region=europe&pvp=open&hours=18-24&crowd=busy&level=200).
 *
 * Sources: the recorded population of the last 30 days (tracker API: one overview of every world, and the average of each hour
 * for the worlds that come first), Tibia's list of worlds (BattlEye, transfers, Premium) and, when a level is given, who is
 * online on the three suggested worlds right now. Ping is unknown: only the region a world stands in is named.
 *
 * The first part holds the rules as pure functions, tested in tests/unit/worldfinder.test.mjs.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); return; }
  root.TFWorldFinder = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var REGIONS = ["europe", "northamerica", "southamerica", "oceania"], PVP = { optional: "Optional PvP", open: "Open PvP", "retro-open": "Retro Open PvP", hardcore: "Hardcore PvP", "retro-hardcore": "Retro Hardcore PvP" };
  var CROWDS = ["busy", "middle", "quiet"], EXTRAS = ["battleye", "transfer", "free"], EVENING = [18, 24];
  var QUIET_MIN = 20;   // "quiet" lists worlds with fewer players than this at the chosen hours after the others: hardly anyone to trade or hunt with

  function regionKey(location) { return String(location || "").toLowerCase().replace(/[^a-z]/g, ""); }

  /** The answers from the address; unknown ones take the defaults. hours: [from, to) in the visitor's time, null: any time. */
  function choices(query, region) {
    var p = query || new URLSearchParams(""), h = /^(\d{1,2})-(\d{1,2})$/.exec(p.get("hours") || ""), level = parseInt(p.get("level"), 10), r = p.get("region");
    var out = { region: r === "any" ? "" : REGIONS.indexOf(r) >= 0 ? r : region || "", pvp: Object.prototype.hasOwnProperty.call(PVP, p.get("pvp") || "") ? p.get("pvp") : "",
      hours: p.get("hours") === "any" ? null : h && +h[1] < 24 && +h[2] >= 1 && +h[2] <= 24 && +h[1] !== +h[2] ? [+h[1], +h[2]] : EVENING.slice(),
      crowd: CROWDS.indexOf(p.get("crowd")) >= 0 ? p.get("crowd") : "busy", level: level >= 8 && level <= 5000 ? level : null };
    EXTRAS.forEach(function (k) { out[k] = p.get(k) === "1"; });
    return out;
  }
  /** Writes the answers into an address. Region and hours are always named: their defaults depend on who opens it. */
  function address(params, c) {
    var p = new URLSearchParams(params);
    var v = { region: c.region || "any", pvp: c.pvp, hours: c.hours ? c.hours.join("-") : "any", crowd: c.crowd, level: c.level || "" };
    EXTRAS.forEach(function (k) { v[k] = c[k] ? "1" : ""; });
    Object.keys(v).forEach(function (k) { if (v[k]) p.set(k, v[k]); else p.delete(k); });
    return p.toString();
  }

  /** How many minutes the server's clock (Europe/Berlin) is ahead of a clock that is offset minutes ahead of UTC, at a moment. */
  function serverAhead(date, offset) {
    var p = {};
    new Intl.DateTimeFormat("en-US", { timeZone: "Europe/Berlin", hourCycle: "h23", year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric" }).formatToParts(date).forEach(function (x) { p[x.type] = +x.value; });
    return Math.round((Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute) - Math.floor(date.getTime() / 60000) * 60000) / 60000) - offset;
  }
  function mod24(n) { return ((n % 24) + 24) % 24; }
  /** The server hour that begins with (or, in a half-hour zone, contains the beginning of) an hour of the visitor. */
  function toServer(hour, ahead) { return mod24(Math.floor(hour + ahead / 60)); }
  function toLocal(hour, ahead) { return mod24(Math.ceil(hour - ahead / 60)); }
  /** The visitor's hours from..to (to is not included, midnight can lie between); null: all 24. */
  function hourList(hours) {
    var out = [], from = hours ? hours[0] : 0, n = hours ? mod24(hours[1] - hours[0]) || 24 : 24;
    for (var i = 0; i < n; i++) out.push(mod24(from + i));
    return out;
  }
  /** The recorded average of each of the visitor's 24 hours; null: that hour has no data. */
  function localDay(byHour, ahead) {
    var at = {};
    (byHour || []).forEach(function (x) { at[x.hour] = x.average; });
    return hourList(null).map(function (hr) { var v = at[toServer(hr, ahead)]; return v == null ? null : v; });
  }
  /** Players online on average over the chosen hours; null when fewer than half of them have data. */
  function atHours(day, hours) {
    var want = hourList(hours), known = want.map(function (i) { return day[i]; }).filter(function (v) { return v != null; });
    return known.length * 2 < want.length || !known.length ? null : known.reduce(function (a, b) { return a + b; }, 0) / known.length;
  }

  function fits(w, c) {
    return (!c.region || regionKey(w.location) === c.region) && (!c.pvp || w.pvp === PVP[c.pvp]) && (!c.battleye || w.battleye === "release") &&
      (!c.transfer || w.transfer === "regular") && (!c.free || w.premium === false);
  }
  function median(list) {
    var a = list.slice().sort(function (x, y) { return x - y; }), m = a.length >> 1;
    return !a.length ? 0 : a.length % 2 ? a[m] : (a[m - 1] + a[m]) / 2;
  }
  /**
   * The order of the worlds. There are no points and no weights:
   *   1. only worlds that meet every answer take part;
   *   2. each is measured by one number, the players online on average at the chosen hours (any time: over the whole day);
   *   3. busy: the most first; quiet: the fewest first, with worlds under QUIET_MIN after the others; middle: the nearest to
   *      the middle world of the list (the median) first. Equal ones are in alphabetical order.
   * worlds: [{name, location, pvp, average, atHours?, battleye, transfer, premium}]. A world whose hours are not loaded has no
   * atHours; it follows those that have one, ordered by its whole-day average in the same way. A world without any average is
   * last. Returns copies with place, value (the number used) and exact (false: ordered by the whole-day average instead).
   */
  function rank(worlds, c) {
    var list = worlds.filter(function (w) { return fits(w, c); }).map(function (w) {
      var exact = !c.hours || w.atHours != null;
      return Object.assign({}, w, { value: c.hours && w.atHours != null ? w.atHours : w.average, exact: exact });
    });
    function order(part) {
      var mid = median(part.filter(function (w) { return w.value != null; }).map(function (w) { return w.value; }));
      function key(w) { return c.crowd === "busy" ? -w.value : c.crowd === "middle" ? Math.abs(w.value - mid) : (w.value < QUIET_MIN ? 1e6 - w.value : w.value); }
      return part.sort(function (a, b) {
        if (a.value == null || b.value == null) return a.value === b.value ? (a.name < b.name ? -1 : 1) : a.value == null ? 1 : -1;
        return key(a) - key(b) || (a.name < b.name ? -1 : 1);
      });
    }
    var out = order(list.filter(function (w) { return w.exact; })).concat(order(list.filter(function (w) { return !w.exact; })));
    out.forEach(function (w, i) { w.place = i + 1; });
    return out;
  }
  /** What could be left out to find more worlds: [{key, n}], the answer with the most worlds first. */
  function relax(worlds, c) {
    var now = worlds.filter(function (w) { return fits(w, c); }).length;
    return ["region", "pvp"].concat(EXTRAS).filter(function (k) { return c[k]; }).map(function (k) {
      var d = Object.assign({}, c); d[k] = k === "region" || k === "pvp" ? "" : false;
      return { key: k, n: worlds.filter(function (w) { return fits(w, d); }).length };
    }).filter(function (x) { return x.n > now; }).sort(function (a, b) { return b.n - a.n; });
  }
  /** Who of the players online can share experience with a level: {n, of, min, max, vocations: {knights: 3, ...}}. */
  function sharing(players, range) {
    var out = { n: 0, of: (players || []).length, min: range.min, max: range.max, vocations: { knights: 0, paladins: 0, sorcerers: 0, druids: 0, monks: 0 } };
    (players || []).forEach(function (p) {
      if (!(p.level >= range.min && p.level <= range.max)) return;
      out.n++;
      var m = /knight|paladin|sorcerer|druid|monk/.exec(String(p.vocation || "").toLowerCase());
      if (m) out.vocations[m[0] + "s"]++;
    });
    return out;
  }
  /** The recorded time covers days between 20 December and 6 January, when more people play than usual. */
  function overHolidays(from, to) {
    for (var d = Date.parse(from); d <= Date.parse(to); d += 86400000) {
      var x = new Date(d), m = x.getUTCMonth(), n = x.getUTCDate();
      if ((m === 11 && n >= 20) || (m === 0 && n <= 6)) return true;
    }
    return false;
  }

  return { REGIONS: REGIONS, PVP: PVP, CROWDS: CROWDS, EXTRAS: EXTRAS, QUIET_MIN: QUIET_MIN, regionKey: regionKey, choices: choices, address: address, serverAhead: serverAhead,
    toServer: toServer, toLocal: toLocal, hourList: hourList, localDay: localDay, atHours: atHours, fits: fits, rank: rank, relax: relax, sharing: sharing, overHolidays: overHolidays };
});

(function () {
  "use strict";
  if (typeof window === "undefined" || !window.TF || !window.TFStats || !window.TFStats.root) return;
  var TF = window.TF, S = window.TFStats, W = window.TFWorldFinder, D = window.TFData, F = window.TFFormulas, t = TF.t, h = S.h, root = S.root, num = S.num;
  if (S.page !== "world-finder") return;
  if (!S.available()) { S.clear(root).appendChild(S.errorBox({ kind: "unconfigured" })); return; }
  var PERIOD = "30d", FIRST = 8, AT_ONCE = 4, KEEP_MS = 3 * 3600000;
  var PARTS = { morning: [6, 12], afternoon: [12, 18], evening: [18, 24], night: [0, 6] };
  var zone = ""; try { zone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch (e) { /* unknown */ }
  var now = new Date(), ahead = W.serverAhead(now, -now.getTimezoneOffset());
  var c = W.choices(S.params, window.TFInsights.regionOf(zone)), data = null, turn = 0, limit = FIRST, table = { q: "", all: false, more: false };

  function hourText(hr) { return new Intl.DateTimeFormat(S.LOCALE, { hour: "numeric", minute: "2-digit", timeZone: "UTC" }).format(new Date(Date.UTC(2026, 0, 1, hr % 24))); }
  function span(hours) { return t("finder.span", { from: hourText(hours[0]), to: hourText(hours[1]) }); }
  function plural(key, n, more) { return t(key + "." + S.plural(n), Object.assign({ n: num(n) }, more)); }
  function phone() { return !!(window.matchMedia && matchMedia("(max-width: 639.98px)").matches); }
  function sameHours(a, b) { return !!a && !!b && a[0] === b[0] && a[1] === b[1]; }
  function regionName(location) { var k = "js.region." + W.regionKey(location), v = t(k); return v === k ? location : v; }

  // ---------------------------------------------------------------- the questions
  /** One answer of several, as buttons; the pressed one is marked. options: [[key, text, note?]]. */
  function question(id, title, options, get, set, hint) {
    var chips = h("div", { class: "chips" }, options.map(function (o) {
      return h("button", { type: "button", class: "chip", "data-key": o[0], onclick: function () { set(o[0]); paint(); changed(); } }, h("span", { text: o[1] }), o[2] ? h("span", { class: "wf-note", text: o[2] }) : null);
    }));
    function paint() { var on = get(); chips.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-key") === on ? "true" : "false"); }); }
    paint();
    var box = h("div", { class: "wf-q", role: "group", "aria-labelledby": "wf-" + id }, h("h2", { id: "wf-" + id, text: title }), chips, hint ? h("p", { class: "field-hint", text: hint }) : null);
    box.repaint = paint;
    return box;
  }
  var own = !!c.hours && !Object.keys(PARTS).some(function (k) { return sameHours(PARTS[k], c.hours); }), boxes = {};
  function hourSelect(id, label, value, onPick, last) {
    var sel = h("select", { class: "input", id: id, onchange: function () { onPick(+sel.value); } });
    for (var i = last ? 1 : 0; i < (last ? 25 : 24); i++) sel.appendChild(h("option", { value: String(i), selected: i === value ? true : null, text: hourText(i) }));
    return h("div", { class: "field" }, h("label", { class: "field-label", for: id, text: label }), sel);
  }
  function drawOwnHours() {
    var box = S.clear(boxes.own);
    box.hidden = !own;
    if (own) S.add(box, [hourSelect("wf-from", t("finder.from"), c.hours[0], function (v) { c.hours[0] = v; if (v === c.hours[1] % 24) c.hours[1] = v % 24 + 1; drawOwnHours(); changed(); }),
      hourSelect("wf-to", t("finder.to"), c.hours[1], function (v) { c.hours[1] = v; if (v % 24 === c.hours[0]) c.hours[0] = (v + 23) % 24; drawOwnHours(); changed(); }, true)]);
  }
  function check(key) {
    var i = h("input", { type: "checkbox", checked: c[key] ? true : null, onchange: function () { c[key] = i.checked; changed(); } });
    boxes[key] = i;
    return h("label", { class: "wf-check" }, i, h("span", { text: t("finder.extra." + key) }));
  }
  function questions() {
    boxes.region = question("region", t("finder.q.region"), [["", t("finder.any")]].concat(W.REGIONS.map(function (r) { return [r, t("js.region." + r)]; })), function () { return c.region; }, function (v) { c.region = v; }, t("finder.ping"));
    boxes.pvp = question("pvp", t("finder.q.pvp"), [["", t("finder.any")]].concat(Object.keys(W.PVP).map(function (k) { return [k, W.PVP[k]]; })), function () { return c.pvp; }, function (v) { c.pvp = v; });
    boxes.hours = question("hours", t("finder.q.hours"), [["", t("finder.anyTime")]].concat(Object.keys(PARTS).map(function (k) { return [k, t("finder.part." + k), span(PARTS[k])]; })).concat([["own", t("finder.part.own")]]),
      function () { return own ? "own" : !c.hours ? "" : Object.keys(PARTS).filter(function (k) { return sameHours(PARTS[k], c.hours); })[0]; },
      function (v) { own = v === "own"; c.hours = own ? (c.hours || PARTS.evening).slice() : v ? PARTS[v].slice() : null; drawOwnHours(); }, zone ? t("finder.zone", { zone: zone.replace(/_/g, " ") }) : t("finder.yourTime"));
    boxes.own = h("div", { class: "wf-own" });
    boxes.hours.insertBefore(boxes.own, boxes.hours.lastChild);
    boxes.crowd = question("crowd", t("finder.q.crowd"), W.CROWDS.map(function (k) { return [k, t("finder.crowd." + k)]; }), function () { return c.crowd; }, function (v) { c.crowd = v; });
    var level = h("input", { class: "input", id: "wf-level", type: "number", min: "8", max: "5000", step: "1", inputmode: "numeric", value: c.level || null, autocomplete: "off" }), wait = null;
    level.addEventListener("input", function () { clearTimeout(wait); wait = setTimeout(function () { var v = parseInt(level.value, 10); v = v >= 8 && v <= 5000 ? v : null; if (v !== c.level) { c.level = v; changed(); } }, 400); });
    var more = h("details", { class: "trk-about wf-more" }, h("summary", { text: t("finder.more") }), h("div", { class: "trk-about-body" },
      h("div", { class: "field" }, h("label", { class: "field-label", for: "wf-level", text: t("finder.level") }), level, h("p", { class: "field-hint", text: t("finder.levelHint") })),
      W.EXTRAS.map(check)));
    more.open = !!(c.level || W.EXTRAS.some(function (k) { return c[k]; }));
    drawOwnHours();
    return h("div", { class: "wf-questions" }, boxes.region, boxes.pvp, boxes.hours, boxes.crowd, more);
  }

  // ---------------------------------------------------------------- data
  function load() {
    return Promise.all([S.api("population?period=" + PERIOD), D.get("worlds", []).catch(function () { return null; })]).then(function (a) {
      var live = Object.create(null), p = a[0].data;
      if (a[1]) a[1].data.worlds.regular_worlds.forEach(function (w) { live[w.name] = w; });
      data = { from: p.recorded_since && p.recorded_since > p.from ? p.recorded_since : p.from, to: p.to, meta: a[0].meta, extras: !!a[1], worlds: p.worlds.filter(function (w) { return !w.retired; }).map(function (w) {
        var x = live[w.name] || {};
        return { name: w.name, location: w.location, pvp: w.pvp_type, average: w.average, online: w.latest ? w.latest.online : null, peak: w.peak_hour, low: w.quiet_hour, weekday: w.weekday_average, weekend: w.weekend_average,
          battleye: x.battleye_protected ? x.battleye_date || "yes" : null, transfer: x.transfer_type || null, premium: x.premium_only == null ? null : x.premium_only, type: x.game_world_type || null };
      }) };
    });
  }
  var days = Object.create(null);
  /** The average of each hour of one world (24 numbers in the server's time), kept for the session. */
  function hoursOf(name) {
    var k = "tf-hours:" + PERIOD + ":" + name;
    if (days[k]) return days[k];
    var x = null;
    try { x = JSON.parse(sessionStorage.getItem(k) || "null"); } catch (e) { /* no storage */ }
    if (x && Date.now() - x.at < KEEP_MS) return (days[k] = Promise.resolve(x.hours));
    days[k] = S.api("worlds/" + S.enc(name) + "/population?period=" + PERIOD).then(function (j) {
      var hours = j.data.summary.by_hour.map(function (e) { return { hour: e.hour, average: e.average }; });
      try { sessionStorage.setItem(k, JSON.stringify({ at: Date.now(), hours: hours })); } catch (e) { /* kept in memory */ }
      return hours;
    }).catch(function (e) { delete days[k]; throw e; });
    return days[k];
  }
  /** Loads the hours of these worlds, a few at a time; a world that fails keeps its whole-day average. Stops when a newer question was asked. */
  function loadHours(list, mine) {
    var next = 0;
    function one() {
      if (mine !== turn || next >= list.length) return Promise.resolve();
      var w = list[next++];
      return hoursOf(w.name).then(function (hours) { w.day = W.localDay(hours, ahead); }, function () { w.failed = true; /* ordered by its whole-day average; not asked again on this visit */ }).then(one);
    }
    var lanes = [];
    for (var i = 0; i < AT_ONCE; i++) lanes.push(one());
    return Promise.all(lanes);
  }

  // ---------------------------------------------------------------- the answer
  var status = h("p", { class: "trk-count", role: "status" }), out = h("div", { class: "wf-out" });

  /** Players online by hour of the visitor's day, the chosen hours marked (colour and a line under them). */
  function dayChart(w) {
    if (!w.day || !w.day.some(function (v) { return v != null; })) return null;
    var max = Math.max.apply(null, w.day.map(function (v) { return v || 0; })) || 1, chosen = c.hours ? W.hourList(c.hours) : [];
    var top = w.day.indexOf(max), low = w.day.reduce(function (m, v, i) { return v != null && (m < 0 || v < w.day[m]) ? i : m; }, -1);
    return h("div", { class: "wf-day" }, h("div", { class: "wf-bars", role: "img", "aria-label": t("finder.dayAlt", { max: num(Math.round(max)), maxHour: hourText(top), min: num(Math.round(w.day[low])), minHour: hourText(low) }) }, w.day.map(function (v, i) {
      return h("span", { class: chosen.indexOf(i) >= 0 ? "wf-on" : null, title: hourText(i) + ": " + (v == null ? t("trk.chartNoData") : num(Math.round(v))) }, h("span", { style: "height:" + (v == null ? 0 : Math.max(2, Math.round(100 * v / max))) + "%" }));
    })), h("div", { class: "wf-axis", "aria-hidden": "true" }, [0, 6, 12, 18].map(function (i) { return h("span", { text: hourText(i) }); })));
  }
  function reasons(w) {
    var list = [], n = w.value == null ? null : Math.round(w.value);
    if (n != null) list.push(h("li", null, h("strong", { text: !c.hours ? plural("finder.why.day", n) : w.exact ? plural("finder.why.hours", n, { span: span(c.hours) }) : plural("finder.why.dayOnly", n) })));
    if (w.peak != null && w.low != null) list.push(h("li", { text: t("finder.why.peak", { peak: hourText(W.toLocal(w.peak, ahead)), low: hourText(W.toLocal(w.low, ahead)) }) }));
    var diff = w.weekday > 0 && w.weekend != null ? w.weekend / w.weekday - 1 : null;
    if (diff != null && Math.abs(diff) >= 0.1) list.push(h("li", { text: t(diff > 0 ? "finder.why.weekendMore" : "finder.why.weekendLess", { pct: S.pct.format(Math.round(Math.abs(diff) * 100) / 100) }) }));
    var facts = [];
    if (w.battleye) facts.push(w.battleye === "release" ? t("finder.why.battleyeRelease") : /^\d{4}/.test(w.battleye) ? t("finder.why.battleye", { date: S.calDate(w.battleye) }) : null);
    if (w.transfer) facts.push(t("finder.why.transfer", { type: S.apiValue(w.transfer) }));
    if (w.premium) facts.push(t("finder.why.premium"));
    if (facts.filter(Boolean).length) list.push(h("li", { text: facts.filter(Boolean).join(" ") }));
    if (c.level) list.push(levelReason(w));
    return h("ul", { class: "wf-why" }, list);
  }
  /** Who can share experience with the visitor's level right now (one request to TibiaData per suggested world). */
  function levelReason(w) {
    var li = h("li", { class: "wf-level" }, h("span", { class: "skeleton", "aria-hidden": "true", style: "--w:85%" }), h("span", { class: "sr-only", text: t("js.loading") })), level = c.level;
    D.get("world", [w.name]).then(function (r) {
      var s = W.sharing(r.data.world.online_players, F.FORMULAS.shareRange({ level: level }));
      S.add(S.clear(li), [plural("finder.why.share", s.of, { k: num(s.n), level: num(level), min: num(s.min), max: num(s.max) }),
        s.n ? " " + Object.keys(s.vocations).filter(function (v) { return s.vocations[v]; }).map(function (v) { return t("js.voc." + v) + " " + num(s.vocations[v]); }).join(", ") + "." : ""]);
    }, function () { li.textContent = t("finder.why.shareFailed"); });
    return li;
  }
  function card(w) {
    return h("li", { class: "wf-card" }, h("div", { class: "wf-head" }, h("span", { class: "wf-place", "aria-hidden": "true", text: num(w.place) }),
      h("div", null, h("h3", null, S.worldLink(w.name)), h("p", { class: "wf-facts", text: regionName(w.location) + " · " + w.pvp + (w.type === "experimental" ? " · " + S.apiValue(w.type) : "") }))),
      reasons(w), dayChart(w),
      h("p", { class: "wf-links" }, h("a", { href: S.liveHref("world/" + w.name) }, t("finder.now")), h("a", { href: S.pageHref("worlds", "name=" + S.enc(w.name)) }, t("finder.history"))));
  }
  /** Fewer than three worlds: which answer to drop. */
  function relaxed(n) {
    var ways = W.relax(data.worlds, c);
    return n >= 3 || !ways.length ? null : h("div", { class: "notice" }, h("p", { text: t(n ? "finder.few" : "finder.none") }), h("div", { class: "chips" }, ways.slice(0, 3).map(function (x) {
      return h("button", { type: "button", class: "btn btn-small", onclick: function () {
        c[x.key] = x.key === "region" || x.key === "pvp" ? "" : false;
        if (boxes[x.key].repaint) boxes[x.key].repaint(); else boxes[x.key].checked = false;
        changed();
        status.setAttribute("tabindex", "-1"); status.focus();   // the button is gone
      } }, plural("finder.drop." + x.key, x.n));
    })));
  }
  function ranked(list) {
    var open = list.filter(function (w) { return !w.exact; }).length, more = list.some(function (w) { return !w.exact && !w.failed; });
    var cols = [
      { key: "world", label: t("trk.col.world"), value: function (w) { return w.name; }, get: function (w) { return S.worldLink(w.name); } },
      { key: "place", label: t("finder.col.place"), num: true, value: function (w) { return w.place; }, get: function (w) { return num(w.place); } },
      c.region ? null : { key: "region", label: t("js.location"), value: function (w) { return regionName(w.location); }, get: function (w) { return regionName(w.location); } },
      c.pvp ? null : { key: "pvp", label: t("js.pvpType"), value: function (w) { return w.pvp; }, get: function (w) { return w.pvp; } },
      c.hours ? { key: "hours", label: t("finder.col.hours"), num: true, firstDir: "desc", value: function (w) { return w.atHours; }, get: function (w) { return w.atHours == null ? "–" : num(Math.round(w.atHours)); } } : null,
      { key: "average", label: t("finder.col.average"), num: true, firstDir: "desc", value: function (w) { return w.average; }, get: function (w) { return w.average == null ? "–" : num(Math.round(w.average)); } },
      { key: "online", label: t("finder.col.online"), num: true, firstDir: "desc", value: function (w) { return w.online; }, get: function (w) { return num(w.online); } },
      { key: "peak", label: t("finder.col.peak"), num: true, more: true, value: function (w) { return w.peak == null ? null : W.toLocal(w.peak, ahead); }, get: function (w) { return w.peak == null ? "–" : hourText(W.toLocal(w.peak, ahead)); } },
      { key: "battleye", label: "BattlEye", more: true, value: function (w) { return w.battleye; }, get: function (w) { return !w.battleye ? "–" : w.battleye === "yes" ? "" : w.battleye === "release" ? S.apiValue("release") : S.calDate(w.battleye); } },
      { key: "transfer", label: t("js.transfer"), more: true, value: function (w) { return w.transfer; }, get: function (w) { return S.apiValue(w.transfer); } }
    ].filter(Boolean);
    var how = t("finder.order." + c.crowd, { min: num(W.QUIET_MIN) });
    return S.section(t("finder.allTitle") + " (" + num(list.length) + ")", [S.sortTable(cols, list, t("finder.caption"), { key: "place", dir: "asc", first: phone() ? 6 : 15, state: table }),
      open ? h("div", { class: "wf-rest" }, h("p", { class: "field-hint", text: plural("finder.rest", open) }), !more ? null : h("button", { type: "button", class: "btn btn-small", text: t("finder.loadRest"), onclick: function () { limit = Infinity; draw(); status.setAttribute("tabindex", "-1"); status.focus(); } })) : null],
      t("finder.order.intro") + " " + t(c.hours ? "finder.order.hours" : "finder.order.day") + " " + how);
  }
  function measured() {
    return data.worlds.map(function (w) { return Object.assign({}, w, { atHours: c.hours && w.day ? W.atHours(w.day, c.hours) : null }); });
  }
  function draw() {
    var mine = ++turn, first = W.rank(data.worlds, c), need = c.hours ? first.slice(0, limit) : first.slice(0, 3);
    var missing = need.map(function (x) { return data.worlds.filter(function (w) { return w.name === x.name; })[0]; }).filter(function (w) { return !w.day && !w.failed; });
    function show() {
      var list = W.rank(measured(), c);
      status.textContent = plural("finder.match", list.length);
      S.clear(out);
      S.add(out, [relaxed(list.length), list.length ? h("ol", { class: "wf-cards", "aria-label": t("finder.bestTitle") }, list.slice(0, 3).map(card)) : null, list.length ? ranked(list) : null,
        h("p", { class: "field-hint", text: t("finder.period", { from: S.whenDay(data.from), to: S.whenDay(data.to) }) + (W.overHolidays(data.from, data.to) ? " " + t("finder.holidays") : "") }),
        c.level ? h("p", { class: "field-hint", text: t("finder.levelNote") }) : null, S.sourceLine(data.meta)]);
    }
    if (!missing.length) { show(); return; }
    if (!out.querySelector(".loading")) out.replaceChildren(S.loading());
    loadHours(missing, mine).then(function () { if (mine === turn) show(); });
  }
  function changed() {
    history.replaceState(null, "", "?" + W.address(location.search, c) + location.hash);
    limit = FIRST;
    if (data) draw();
  }
  function start() {
    out.replaceChildren(S.loading());
    load().then(function () {
      if (!data.extras) W.EXTRAS.forEach(function (k) { boxes[k].disabled = true; boxes[k].checked = false; c[k] = false; });
      draw();
    }).catch(function (e) { out.replaceChildren(S.errorBox(e, start)); });
  }
  S.add(S.clear(root), [questions(), status, out]);
  start();
})();
