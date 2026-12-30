/*
 * Tibia data views (tibia/ page) and the home page's live sections, built on TFData (tibiadata.js) and TFSanitize.
 * Routes live in the URL hash (#/character/Name, #/world/Antica, ...) so every view survives a reload and works on
 * GitHub Pages without server routing; the route list comes from registry.json (TF_SITE.dataRoutes).
 * Everything from the API is written with textContent / attributes only; news HTML goes through TFSanitize.
 */
(function () {
  "use strict";
  var TF = window.TF, API = window.TFData, SAN = window.TFSanitize;
  if (!TF || !API) return;
  var t = TF.t, SITE = TF.site || {}, LOCALE = TF.intl || "en-US";
  var APIcfg = SITE.api || {};
  /** The formatter for these options, made once (as in stats-core.js): making one takes far longer than using it. */
  var formatters = Object.create(null);
  function kept(kind, o) { var key = kind + JSON.stringify(o); return formatters[key] || (formatters[key] = new Intl[kind](LOCALE, o)); }
  function dates(o) { return kept("DateTimeFormat", o); }
  function numbers(o) { return kept("NumberFormat", o); }
  var nf = new Intl.NumberFormat(LOCALE);

  // ---------------------------------------------------------------- formatting
  function num(n) { return n == null || n === "" ? "–" : nf.format(n); }
  function parseDate(s) {
    if (!s) return null;
    var d = /^\d{4}-\d{2}-\d{2}$/.test(s) ? new Date(s + "T12:00:00Z") : /^\d{4}-\d{2}$/.test(s) ? new Date(s + "-15T12:00:00Z") : new Date(s);
    return isNaN(d.getTime()) ? null : d;
  }
  function fmtDate(s, withTime) {
    var d = parseDate(s);
    if (!d) return s || "–";
    if (/^\d{4}-\d{2}$/.test(s)) return dates({ year: "numeric", month: "long", timeZone: "UTC" }).format(d);
    var o = withTime ? { dateStyle: "medium", timeStyle: "short" } : { dateStyle: "medium", timeZone: "UTC" };
    return dates(o).format(d);
  }
  function fmtTime(ms) { return dates({ timeStyle: "short" }).format(new Date(ms)); }
  // A time today, or date and time for anything older (TibiaData's cached data can be from an earlier day).
  function fmtWhen(ms) {
    var d = new Date(ms), n = new Date();
    var today = d.getFullYear() === n.getFullYear() && d.getMonth() === n.getMonth() && d.getDate() === n.getDate();
    return today ? fmtTime(ms) : dates({ dateStyle: "medium", timeStyle: "short" }).format(d);
  }
  /** Words TibiaData gives in English only, in the page's language (stats-core.js); "release": protected since the world opened. */
  function apiValue(v) { return window.TFStats ? window.TFStats.apiValue(v) : v; }
  function battlEye(date) { return date === "release" ? apiValue(date) : fmtDate(date); }
  function yesNo(v) { return v ? t("js.yes") : t("js.no"); }
  // A no-break space shown as "Â " by the source (double-encoded) is a plain space.
  function tidy(s) { return String(s == null ? "" : s).replace(/Â /g, " "); }

  // ---------------------------------------------------------------- DOM helpers (text only, never innerHTML with data)
  function h(tag, props) {
    var el = document.createElement(tag);
    if (props) Object.keys(props).forEach(function (k) {
      var v = props[k];
      if (v == null || v === false) return;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    });
    for (var i = 2; i < arguments.length; i++) append(el, arguments[i]);
    return el;
  }
  function append(el, c) {
    if (c == null || c === false) return;
    if (Array.isArray(c)) c.forEach(function (x) { append(el, x); });
    else el.appendChild(typeof c === "object" ? c : document.createTextNode(String(c)));
  }
  // A visitor who already uses a field while a view loads (types, clicks, marks the old name with Ctrl+A) keeps it: the view then does not take the focus.
  var fieldUsed = 0, viewAsked = 0;
  ["input", "pointerdown", "focusin", "keydown", "select"].forEach(function (kind) {
    document.addEventListener(kind, function (e) { if (e.target && e.target.matches && e.target.matches("input, select, textarea")) fieldUsed = performance.now(); }, true);
  });
  window.addEventListener("hashchange", function () { viewAsked = performance.now(); }, true);
  function busyField() { var el = document.activeElement; return !!el && el.matches("input, select, textarea") && fieldUsed > viewAsked; }

  function route(path) { return "#/" + path.split("/").map(function (p) { return encodeURIComponent(p); }).join("/"); }
  function link(path, text, props) { return h("a", Object.assign({ href: route(path) }, props || {}), text); }
  // A Lucide icon from the inline sprite (#i-<name>); decorative.
  function icon(name, cls) {
    var NS = "http://www.w3.org/2000/svg", svg = document.createElementNS(NS, "svg"), use = document.createElementNS(NS, "use");
    svg.setAttribute("class", "ic" + (cls ? " " + cls : "")); svg.setAttribute("aria-hidden", "true");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  }
  function ext(href, text, cls) {
    // Text links get the external-link mark from CSS; buttons carry the icon themselves.
    return h("a", { href: href, target: "_blank", rel: "noopener noreferrer", class: cls || null },
      cls && /btn/.test(cls) ? icon("external-link") : null, text, h("span", { class: "sr-only", text: " " + t("js.newTab") }));
  }
  function img(src, alt, cls, size) {
    if (!src || !/^https:\/\//.test(src)) return null;
    return h("img", { src: src, alt: alt || "", loading: "lazy", decoding: "async", referrerpolicy: "no-referrer", class: cls || null, width: size || null, height: size || null });
  }
  function dl(pairs) {
    return h("dl", { class: "facts" }, pairs.filter(function (p) { return p && p[1] != null && p[1] !== "" && p[1] !== false; }).map(function (p) {
      return h("div", null, h("dt", { text: p[0] }), h("dd", null, p[1]));
    }));
  }
  function phone() { return !!(window.matchMedia && matchMedia("(max-width: 639.98px)").matches); }   // rows are cards there: shorter lists first
  /** Key figures: [label, value, note]. */
  function statTiles(list) {
    return h("dl", { class: "stat-tiles" }, list.filter(function (x) { return x && x[1] != null && x[1] !== ""; }).map(function (x) {
      return h("div", { class: "stat-tile" }, h("dt", { text: x[0] }), h("dd", null, x[1]), x[2] ? h("dd", { class: "stat-tile-note" }, x[2]) : null);
    }));
  }
  /** A guild's logo on a plate of middle brightness: many logos are plain white or plain black. */
  function logo(src, large) { var i = img(src, "", large ? "guild-logo-large" : "guild-logo", large ? 64 : 32); return i ? h("span", { class: "logo-plate" }, i) : null; }
  function regionName(r) { var k = "js.region." + String(r).toLowerCase().replace(/\s+/g, ""), v = t(k); return v === k ? r : v; }
  function section(title, body, id) { return h("section", { class: "data-section", "aria-labelledby": id || null }, h("h2", { id: id || null, text: title }), body); }
  function copyButton(text, label) {
    return h("button", { type: "button", class: "btn btn-small btn-quiet", "data-copy": text }, icon("copy"), h("span", { class: "copy-label", text: label || t("js.copy") }));
  }
  function tibiaUrl(json, fallback) {
    var urls = json && json.information && json.information.tibia_urls;
    return urls && urls.length && /^https:\/\/www\.tibia\.com\//.test(urls[0]) ? urls[0] : fallback;
  }
  function tibiaCharacter(name) { return "https://www.tibia.com/community/?name=" + encodeURIComponent(name).replace(/%20/g, "+"); }

  // ---------------------------------------------------------------- states: loading, error, empty, source line
  function loading(label) {
    var box = h("div", { class: "loading", role: "status" }, h("span", { class: "sr-only", text: label || t("js.loading") }));
    for (var i = 0; i < 6; i++) box.appendChild(h("div", { class: "skeleton", "aria-hidden": "true", style: "--w:" + (60 + (i * 37) % 40) + "%" }));
    return box;
  }
  function errorTitle(error) { return t(error && error.kind === "notfound" ? "js.errNotFoundTitle" : "js.errTitle"); }
  // untitled: a heading above already says it (a failed view), so the box gives only the reason and the retry
  function errorBox(error, retry, untitled) {
    var kind = error && error.kind || "network";
    var msg = { notfound: "js.errNotFound", invalid: "js.errInvalid", restricted: "js.errRestricted", network: "js.errNetwork", server: "js.errServer",
                ratelimit: "js.errRateLimit", malformed: "js.errMalformed" }[kind] || "js.errNetwork";
    return h("div", { class: "notice notice-error", role: "alert" },
      untitled ? null : h("p", { class: "notice-title", text: errorTitle(error) }),
      h("p", { text: t(msg) }),
      retry && kind !== "notfound" && kind !== "invalid" && kind !== "restricted" ? h("button", { type: "button", class: "btn btn-small", onclick: retry, text: t("js.retry") }) : null,
      // highscores of one vocation, which Tibia.com does not give out at the moment: the same list for everyone
      kind === "restricted" && /^#\/highscores\//.test(location.hash) ? h("a", { class: "btn btn-small", href: location.hash.replace(/^(#\/highscores\/[^/]+\/[^/]+\/)[^/]+.*$/, "$1all/1"), text: t("js.voc.all") }) : null);
  }
  function empty(text) { return h("p", { class: "notice notice-empty", text: text || t("js.empty") }); }
  // Every data view names its one source, TibiaData (owner's source standard of 2026-11-22: no other site is cited), and when
  // TibiaData read the data from Tibia.com (dataAt), which can be well before our fetch because TibiaData caches too.
  function sourceLine(result) {
    var at = typeof result.dataAt === "number" ? result.dataAt : result.fetchedAt;
    return h("p", { class: "source-line" },
      t("js.dataBy") + " ", ext("https://tibiadata.com/", "TibiaData"), " · ",
      h("time", { datetime: new Date(at).toISOString(), text: t("js.dataFrom", { time: fmtWhen(at) }) }),
      result.stale ? h("strong", { class: "stale", text: " " + t("js.stale") }) : null);
  }

  // ---------------------------------------------------------------- sortable, filterable table (stacks into cards on phones)
  function wikiCell(v) { return String(v == null ? "" : v).replace(/\|/g, "{{!}}").replace(/\n/g, " "); }
  function csvCell(v) {
    var s = String(v == null ? "" : v);
    if (/^[=+\-@\t\r]/.test(s)) s = "'" + s;           // no spreadsheet formulas from data
    return /[",\n;]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
  }
  // ---------------------------------------------------------------- sorting: one comparator for every table
  // Types: number (also "1,234 gp", "45%"), date (ISO), version ("1.10" after "1.9"), text (locale collation, numeric).
  // Empty values always sort last; ties keep the original order; the data itself is never changed.
  var collator = new Intl.Collator(LOCALE, { numeric: true, sensitivity: "base" });
  function isEmpty(v) { return v == null || v === "" || v === "–" || (typeof v === "number" && isNaN(v)); }
  function toNumber(v) {
    if (typeof v === "number") return v;
    if (typeof v === "boolean") return v ? 1 : 0;
    var m = String(v).replace(/[\s\u00a0\u202f']/g, "").match(/-?\d[\d.,]*/);
    if (!m) return NaN;
    var n = m[0], dec = Math.max(n.lastIndexOf("."), n.lastIndexOf(","));
    if (dec >= 0) {
      var both = n.indexOf(".") >= 0 && n.indexOf(",") >= 0, after = n.length - dec - 1;
      n = both || after !== 3 ? n.slice(0, dec).replace(/[.,]/g, "") + "." + n.slice(dec + 1) : n.replace(/[.,]/g, "");
    }
    return parseFloat(n);
  }
  function versionParts(v) { return String(v).split(/[^\d]+/).filter(Boolean).map(Number); }
  function detectType(values) {
    var list = values.filter(function (v) { return !isEmpty(v); });
    if (!list.length) return "text";
    if (list.every(function (v) { return typeof v === "number"; })) return "number";
    var str = list.map(String);
    if (str.every(function (v) { return /^\d{4}-\d{2}-\d{2}/.test(v); })) return "date";
    if (str.every(function (v) { return /^v?\d+(\.\d+){2,3}$/.test(v); })) return "version";
    if (str.every(function (v) { return /^[^\d-]{0,3}-?\d[\d.,\s\u00a0]*\s*(%|gp|kk|k|tc)?$/i.test(v.trim()); })) return "number";
    return "text";
  }
  function compareValues(x, y, type) {
    if (type === "number") return toNumber(x) - toNumber(y);
    if (type === "date") return (Date.parse(x) || 0) - (Date.parse(y) || 0);
    if (type === "version") {
      var a = versionParts(x), b = versionParts(y);
      for (var i = 0; i < Math.max(a.length, b.length); i++) { var d = (a[i] || 0) - (b[i] || 0); if (d) return d; }
      return 0;
    }
    return collator.compare(String(x), String(y));
  }
  function sortIcon(dir) { return icon(dir > 0 ? "arrow-up" : dir < 0 ? "arrow-down" : "arrow-up-down", "sort-icon"); }
  function announce(text) { var live = document.getElementById("live-status"); if (live) { live.textContent = ""; setTimeout(function () { live.textContent = text; }, 30); } }

  /**
   * Columns: {key, label, num, type, get, render, wiki, sort, phone}. phone says where the value stands on a phone, where a row is one
   * or two lines instead of a card with a line for every column: "lead" (a rank before the name), "main" (the name), "side" (the
   * figure at the right), "sub" (the small line below; "sub label": with the column's name in front), "line" (a line of its own) or
   * "hide". Tables without any keep the cards. opts.filterText: the filter to start with; opts.nothing(text): what to offer when no
   * row matches it.
   */
  function table(opts) {
    var cols = opts.columns, all = opts.rows || [], pageSize = opts.pageSize || 100, shown = pageSize;
    var slim = cols.some(function (c) { return c.phone; });
    var sortCol = opts.sort ? cols.findIndex(function (c) { return c.key === opts.sort; }) : -1, sortDir = opts.sortDir || 1;
    var filter = "", extraFilter = null;
    var wrap = h("div", { class: "table-block" });
    var count = h("p", { class: "table-count", "aria-live": "polite" });
    var search = opts.filter === false ? null : h("input", { type: "search", class: "input", placeholder: opts.filterPlaceholder || t("js.filter"), "aria-label": opts.filterPlaceholder || t("js.filter"),
      oninput: function () { filter = search.value.trim().toLowerCase(); shown = pageSize; draw(); } });
    if (search && opts.filterText) { search.value = opts.filterText; filter = opts.filterText.trim().toLowerCase(); }
    function value(c, r) { return c.get ? c.get(r) : r[c.key]; }
    function sortValue(c, r) { return c.sortValue ? c.sortValue(r) : value(c, r); }
    var types = {};
    function colType(c) {
      if (!types[c.key]) types[c.key] = c.type || (c.num ? "number" : detectType(all.map(function (r) { return sortValue(c, r); })));
      return types[c.key];
    }
    function firstDir(c) { return c.firstDir || (colType(c) === "number" || colType(c) === "date" ? -1 : 1); }
    function rows() {
      var list = all.filter(function (r) {
        if (extraFilter && !extraFilter(r)) return false;
        if (!filter) return true;
        return cols.some(function (c) { var v = value(c, r); return v != null && String(v).toLowerCase().indexOf(filter) >= 0; });
      });
      if (sortCol >= 0) {
        var c = cols[sortCol], type = colType(c);
        list = list.map(function (r, i) { return [r, i]; }).sort(function (A, B) {
          var x = sortValue(c, A[0]), y = sortValue(c, B[0]), ex = isEmpty(x), ey = isEmpty(y);
          if (ex || ey) return ex === ey ? A[1] - B[1] : ex ? 1 : -1;
          return compareValues(x, y, type) * sortDir || A[1] - B[1];
        }).map(function (P) { return P[0]; });
      }
      return list;
    }
    var thead = h("thead"), tbody = h("tbody");
    var tableEl = h("table", { class: "data-table" + (opts.compact ? " compact" : "") + (slim ? " slim" : "") }, opts.caption ? h("caption", { class: "sr-only", text: opts.caption }) : null, thead, tbody);
    var more = h("button", { type: "button", class: "btn btn-small more", onclick: function () { shown += pageSize; draw(); } });
    function head() {
      thead.textContent = "";
      var tr = h("tr");
      cols.forEach(function (c, i) {
        var on = i === sortCol;
        var th = h("th", { scope: "col", class: (c.num ? "num " : "") + (on ? "sorted" : ""), "aria-sort": on ? (sortDir > 0 ? "ascending" : "descending") : (c.sort === false ? null : "none") });
        if (c.sort === false) th.textContent = c.label;
        else th.appendChild(h("button", { type: "button", class: "sort", title: t("js.sortBy", { column: c.label }), onclick: function () { sortBy(i, sortCol === i ? -sortDir : firstDir(c)); } },
          h("span", { text: c.label }), sortIcon(on ? sortDir : 0)));
        tr.appendChild(th);
      });
      thead.appendChild(tr);
      syncBar();
    }
    function sortBy(i, dir) {
      sortCol = i; sortDir = dir;
      var focused = thead.contains(document.activeElement);
      head(); draw();
      if (focused) { var b = thead.querySelector("th.sorted button"); if (b) b.focus(); }   // the header was drawn again
      announce(t(dir > 0 ? "js.sortedAsc" : "js.sortedDesc", { column: cols[i].label }));
    }
    // Phones show rows as cards without a header row, so the same sorting is offered as a select + direction button.
    var barSelect = h("select", { class: "input", "aria-label": t("js.sortByLabel"), onchange: function () { var i = +barSelect.value; sortBy(i, firstDir(cols[i])); } },
      [h("option", { value: "-1", text: t("js.sortNone"), disabled: true })].concat(cols.map(function (c, i) { return c.sort === false ? null : h("option", { value: String(i), text: c.label }); })));
    var barDir = h("button", { type: "button", class: "btn btn-small", onclick: function () { if (sortCol >= 0) sortBy(sortCol, -sortDir); } });
    var bar = h("div", { class: "table-sortbar" }, h("label", null, h("span", { class: "field-label", text: t("js.sortByLabel") }), barSelect), barDir);
    function syncBar() {
      barSelect.value = String(sortCol);
      barDir.textContent = "";
      barDir.appendChild(sortIcon(sortDir));
      barDir.appendChild(h("span", { text: t(sortDir > 0 ? "js.ascending" : "js.descending") }));
      barDir.disabled = sortCol < 0;
    }
    function draw() {
      var list = rows();
      tbody.textContent = "";
      list.slice(0, shown).forEach(function (r) {
        var tr = h("tr");
        cols.forEach(function (c, i) {
          var content = c.render ? c.render(r) : value(c, r);
          var none = content == null || content === "" || content === "–";
          var td = h(i === 0 ? "th" : "td", { class: [c.num ? "num" : "", slim ? "p-" + (c.phone || "hide").replace(" ", " p-") : "", slim && none ? "p-none" : ""].join(" ").trim() || null, "data-label": c.label, scope: i === 0 ? "row" : null });
          append(td, content == null || content === "" ? "–" : (typeof content === "number" ? num(content) : content));
          tr.appendChild(td);
        });
        tbody.appendChild(tr);
      });
      count.textContent = t("js.showing", { shown: Math.min(shown, list.length), total: list.length });
      more.hidden = list.length <= shown;
      more.textContent = t("js.showMore", { n: Math.min(pageSize, list.length - shown) });
      if (!list.length) tbody.appendChild(h("tr", { class: "no-rows" }, h("td", { colspan: cols.length, class: "empty-row" }, t("js.noMatches"), filter && opts.nothing ? opts.nothing(search.value.trim()) : null)));
    }
    function asWiki() {
      var list = rows(), out = ['{| class="wikitable sortable"', "! " + cols.map(function (c) { return wikiCell(c.label); }).join(" !! ")];
      list.forEach(function (r) { out.push("|-"); out.push("| " + cols.map(function (c) { return wikiCell(c.wiki ? c.wiki(r) : value(c, r)); }).join(" || ")); });
      out.push("|}");
      return out.join("\n");
    }
    function asCsv() {
      return [cols.map(function (c) { return csvCell(c.label); }).join(",")].concat(rows().map(function (r) {
        return cols.map(function (c) { return csvCell(c.wiki ? c.wiki(r) : value(c, r)); }).join(",");
      })).join("\r\n");
    }
    function copyAs(fn) {
      return function (e) { var b = e.currentTarget; TF.copy(fn()).then(function () { TF.confirmCopy(b, true); }, function () { TF.confirmCopy(b, false); }); };
    }
    var tools = h("div", { class: "table-tools" }, search,
      h("div", { class: "table-actions" },
        h("button", { type: "button", class: "btn btn-small btn-quiet", onclick: copyAs(asWiki), title: t("js.copyWikiHint") }, icon("copy"), h("span", { class: "copy-label", text: t("js.copyWiki") })),
        h("button", { type: "button", class: "btn btn-small btn-quiet", onclick: copyAs(asCsv) }, icon("copy"), h("span", { class: "copy-label", text: t("js.copyCsv") }))));
    wrap.appendChild(tools);
    if (opts.controls) wrap.appendChild(opts.controls);
    wrap.appendChild(bar);
    wrap.appendChild(count);
    wrap.appendChild(h("div", { class: "table-scroll" + (all.length > 25 ? " tall" : ""), tabindex: "0", role: "region", "aria-label": (opts.caption ? opts.caption + ", " : "") + t("js.table") }, tableEl));
    wrap.appendChild(more);
    head(); draw();
    wrap.setFilter = function (fn) { extraFilter = fn; shown = pageSize; draw(); };
    wrap.asWiki = asWiki;
    wrap.listState = function () { return { filter: search ? search.value : "", shown: shown, col: sortCol, dir: sortDir }; };
    wrap.restoreList = function (s) {
      if (search && s.filter) { search.value = s.filter; filter = s.filter.trim().toLowerCase(); }
      shown = s.shown; sortCol = s.col; sortDir = s.dir;
      head(); draw();
    };
    return wrap;
  }

  // ---------------------------------------------------------------- shared pieces
  var WORLD_KEY = "tf-world";
  function rememberWorld(w) { try { localStorage.setItem(WORLD_KEY, w); } catch (e) {} if (TF.worldLinks) TF.worldLinks(); }
  function lastWorld() { try { return localStorage.getItem(WORLD_KEY) || (SITE.fixtures && SITE.fixtures.world) || "Antica"; } catch (e) { return "Antica"; } }
  function worldSelect(current, onChange, signal, extra) {
    var sel = h("select", { class: "input", "aria-label": t("js.world"), onchange: function () { onChange(sel.value); } });
    (extra || []).forEach(function (o) { sel.appendChild(h("option", { value: o[0], text: o[1] })); });
    sel.appendChild(h("option", { value: current, text: current, selected: true }));
    API.get("worlds", [], { signal: signal }).then(function (r) {
      var names = (r.data.worlds.regular_worlds || []).concat(r.data.worlds.tournament_worlds || []).map(function (w) { return w.name; }).sort();
      sel.textContent = "";
      (extra || []).forEach(function (o) { sel.appendChild(h("option", { value: o[0], text: o[1], selected: o[0] === current })); });
      names.forEach(function (n) { sel.appendChild(h("option", { value: n, text: n, selected: n.toLowerCase() === String(current).toLowerCase() })); });
    }, function () { /* keep the current world only */ });
    return h("label", { class: "field" }, h("span", { class: "field-label", text: t("js.world") }), sel);
  }
  function selectField(label, options, current, onChange) {
    var sel = h("select", { class: "input", onchange: function () { onChange(sel.value); } },
      options.map(function (o) { return h("option", { value: o[0], text: o[1], selected: String(o[0]) === String(current) }); }));
    return h("label", { class: "field" }, h("span", { class: "field-label", text: label }), sel);
  }
  function vocationLabel(v) { return t("js.voc." + v); }
  var VOCATIONS = ["Knight", "Paladin", "Sorcerer", "Druid", "Monk"];
  /** The star that keeps a thing on "My Tibia" (follow.js). */
  function follow(kind, name, more) { return window.TFFollow ? TFFollow.button(Object.assign({ kind: kind, name: name }, more || {})) : null; }
  /** The record's static page, the address to share (library-link.js). */
  function sharePage(kind, key) { return window.TFLibraryLink ? TFLibraryLink(kind, key) : null; }
  /** The page that compares two worlds, characters or guilds, with this one filled in. */
  function compareLink(kind, name) {
    var S = window.TFStats;
    return tracked() && S && S.paths().compare ? h("a", { class: "btn btn-small btn-quiet", href: S.pageHref("compare", "kind=" + kind + "&a=" + S.enc(name)) }, icon("arrow-up-down"), t("js.compare")) : null;
  }
  /** A text field for a level; changed(level) gets 0 while it is empty or not a level. */
  function levelField(label, value, changed) {
    var input = h("input", { type: "text", class: "input", inputmode: "numeric", maxlength: "5", autocomplete: "off", value: value || "", oninput: function () { changed(LIB.levelOf(input.value)); } });
    var field = h("label", { class: "field" }, h("span", { class: "field-label", text: label }), input);
    field.set = function (n) { input.value = n || ""; };
    return field;
  }

  // ---------------------------------------------------------------- names: links to creatures and bosses, and near names (search.js)
  var FIND = window.TFSearch, races = null;
  /** The names of assets/search.json, by which kill statistics and deaths find the page of a creature or a boss. */
  function loadRaces() {
    if (!FIND) return Promise.resolve(null);
    return FIND.index().then(function (ix) {
      if (!races) {
        races = Object.create(null);
        [["boss", ix.boss], ["creature", ix.creature]].forEach(function (g) {
          g[1].forEach(function (x) { [x.alt, x.name].forEach(function (n) { if (n) races[FIND.normalize(n)] = { type: g[0], item: x }; }); });
        });
      }
      return races;
    }, function () { return null; });
  }
  /**
   * A creature's or boss's name as a link to its page (a creature without a page: to its kills). recorded: the name comes from the
   * kill statistics, so there is a history even when the name is new to the site. A name that is no creature ("agony") stays text.
   */
  function raceText(name) { return name === "(elemental forces)" ? t("js.raceElements") : name === "players" ? t("js.racePlayers") : FIND ? FIND.title(name) : name; }
  function raceNode(name, recorded) {
    var shown = raceText(name);
    if (name === "(elemental forces)" || name === "players") return shown;
    var known = races && races[FIND.normalize(name)];
    var href = known ? FIND.hrefFor(known.type, known.item) : recorded && FIND && tracked() ? FIND.hrefFor("creature", { name: name, kills: true }) : "";
    return href ? h("a", { href: href }, shown) : h("span", { "data-race": races ? null : name, text: shown });
  }
  /** Turns the names written before the list was there into links. */
  function linkRaces(signal) {
    loadRaces().then(function (r) {
      if (!r || signal.aborted) return;
      app.querySelectorAll("[data-race]").forEach(function (el) { el.replaceWith(raceNode(el.getAttribute("data-race"))); });
    });
  }
  function bossHref(name) { return FIND ? FIND.hrefFor("boss", { name: name }) : route("bosses"); }
  function findLink(type, x) {
    return h("li", null, h("a", { class: "chip", href: FIND.hrefFor(type, x) }, x.pic && PICS ? PICS.path(x.pic) : null, h("span", { text: x.name }), h("span", { class: "chip-kind", text: t("js.searchBox.type." + type) })));
  }
  /**
   * What a search without a result can still offer: the same text among everything else on the site, else names spelt nearly like it.
   * kinds: where to look. Empty until the names are there, and when nothing is similar.
   */
  function elsewhere(text, kinds) {
    var box = h("div", { class: "elsewhere" });
    if (!FIND || !text) return box;
    Promise.all([FIND.index().catch(function () { return {}; }), kinds.indexOf("world") >= 0 ? API.get("worlds", []).then(function (r) { return FIND.worldItems(r.data); }, function () { return []; }) : []]).then(function (r) {
      var lists = {}, head = "js.elsewhere.other";
      kinds.forEach(function (k) { lists[k] = k === "world" ? r[1] : r[0][k] || []; });
      var hits = FIND.groups(lists, text, 4).reduce(function (all, g) { return all.concat(g.items.map(function (x) { return { type: g.type, item: x }; })); }, []).slice(0, 8);
      if (!hits.length) { hits = FIND.near(lists, text, 6); head = "js.elsewhere.near"; }
      if (hits.length) append(box, [h("p", { text: t(head) }), h("ul", { class: "chips" }, hits.map(function (x) { return findLink(x.type, x.item); }))]);
    });
    return box;
  }
  /** A character or guild that does not exist under this name: names that begin with it, else names spelt nearly like it. */
  function nearPeople(type, name) {
    var box = h("div", { class: "elsewhere" });
    if (!FIND || !tracked()) return box;
    function show(list) { append(box, [h("p", { text: t("js.elsewhere.names") }), h("ul", { class: "chips" }, list.slice(0, 6).map(function (x) {
      return h("li", null, h("a", { class: "chip", href: route(type + "/" + x.name) }, h("span", { text: x.name }), h("span", { class: "chip-kind", text: [x.level ? t("js.level") + " " + num(x.level) : "", x.world].filter(Boolean).join(" · ") })));
    }))]); }
    FIND.suggest(type, name).then(function (list) {
      if (list.length) return show(list);
      var start = name.slice(0, Math.max(3, Math.ceil(name.length * 0.6)));
      return start.length < name.length ? FIND.suggest(type, start).then(function (more) {
        var lists = {};
        lists[type] = more;
        var close = FIND.near(lists, name, 6).map(function (x) { return x.item; });
        if (close.length) show(close);
      }) : null;
    }).catch(function () { /* without the tracker there is nothing to offer */ });
    return box;
  }
  function categoryLabel(c) { return t("js.hs." + c); }
  function statusBadge(online) { return h("span", { class: "badge " + (online ? "badge-online" : "badge-offline"), text: online ? t("js.online") : t("js.offline") }); }
  // The tracker (tracker.js, loaded before this file on the Tibia page) is live: its pages record the same subjects over time.
  function tracked() { return !!(window.TFTracker && TFTracker.available() && TFTracker.links); }
  // "Data shown: Current Data | Recorded History" (the control is tracker.js's, shared by both halves of the section).
  function viewSwitch(recordedHref) { return tracked() && recordedHref ? TFTracker.viewSwitch("live", null, recordedHref) : null; }
  // A world's datasets as one row of links, live and recorded (tracker.js, shared with the tracker pages); null without tracker.js.
  function worldBar(world, current, select) { return window.TFTracker && TFTracker.worldBar ? TFTracker.worldBar(world, current, true, select) : null; }
  function characterSearch(value, autofocus) {
    var input = h("input", { type: "search", name: "character", class: "input input-large", value: value || "", placeholder: t("js.characterPlaceholder"),
      "aria-label": t("js.characterLabel"), autocomplete: "off", autocapitalize: "words", spellcheck: "false", maxlength: "29", autofocus: autofocus || null });
    var form = h("form", { class: "search-row", role: "search", onsubmit: function (e) {
      e.preventDefault();
      var name = input.value.replace(/\s+/g, " ").trim();
      // With the tracker live, the section has one character search (tracker/): the profile as Tibia.com shows it now and every
      // recorded current or former name containing the text. Without it, the profile opens here.
      if (name && tracked()) location.href = TFTracker.links.search(name);
      else if (name) location.hash = route("character/" + name);
      else input.focus();
    } }, input, h("button", { type: "submit", class: "btn btn-primary", text: t("js.search") }));
    if (window.TFNameField) TFNameField.attach(input);
    return form;
  }

  // ---------------------------------------------------------------- views
  var V = {};

  V.hub = function (p, ctx) {
    ctx.title("");
    var boosted = h("div", { class: "boosted" }, loading());
    var online = h("p", { class: "lead-number" });
    // Every page of the section, under the same headings as the menu and the section strip (built from registry.json's menu,
    // TF_SITE.section); a card for a world's data opens the world the visitor looked at last.
    var grid = h("div", null, (SITE.section || []).map(function (g) {
      return h("div", { class: "tool-group" }, h("h3", { id: "hub-group-" + g.key, text: g.heading }),
        h("ul", { class: "tool-grid", "aria-labelledby": "hub-group-" + g.key }, g.items.map(function (x) {
          var a = h("a", { class: "tool-card", href: x.worldRoute ? route(x.worldRoute.replace("{world}", lastWorld())) : x.href, "data-card": x.key });
          a.appendChild(x.picture && PICS ? h("span", { class: "icon-tile pic-tile", "aria-hidden": "true" }, PICS.path(x.picture, /^creatures/.test(x.picture) ? "lg" : "")) : pixelTile(x.icon));
          a.appendChild(h("span", { class: "tool-title", text: x.label }));
          if (x.text) a.appendChild(h("span", { class: "tool-text", text: x.text }));
          return h("li", null, a);
        })));
    }));
    ctx.render([
      section(t("js.characterLabel"), characterSearch("", false), "hub-search"),
      online,
      section(t("js.boostedTitle"), boosted, "hub-boosted"),
      section(t("js.allTools"), grid, "hub-tools")
    ]);
    API.get("worlds", [], { signal: ctx.signal }).then(function (r) {
      online.textContent = t("js.playersOnlineAll", { n: r.data.worlds.players_online });
    }, function () {});
    renderBoosted(boosted, ctx.signal);
  };

  // Lucide icons (inline sprite #i-*) in their tile; decorative, so hidden from assistive technology.
  function pixelTile(name) {
    var ICON = { character: "user", guild: "users", world: "globe", highscores: "trophy", killstatistics: "skull", houses: "house",
      creatures: "paw-print", bosses: "crown", spells: "wand-sparkles", news: "newspaper", fansites: "flag" };
    var tile = h("span", { class: "icon-tile", "aria-hidden": "true" });
    tile.appendChild(icon(ICON[name] || name));
    return tile;
  }

  // Today's boosted creature and boss (creatures and boostablebosses answers). An entry counts only with a non-empty name (and,
  // for the creature, the race its page is named by); anything else is treated as "TibiaData cannot tell".
  var BOOSTED = {
    creature: { endpoint: "creatures", label: "js.boostedCreature", pick: function (d) { return d.creatures && d.creatures.boosted; },
                path: function (x) { return "creature/" + x.race; }, valid: function (x) { return typeof x.race === "string" && x.race !== ""; } },
    boss: { endpoint: "boostablebosses", label: "js.boostedBoss", pick: function (d) { return d.boostable_bosses && d.boostable_bosses.boosted; },
            path: function () { return "bosses"; }, valid: function () { return true; } }
  };
  function boostedOf(kind, r) {
    var x = r && r.data ? BOOSTED[kind].pick(r.data) : null;
    return x && typeof x.name === "string" && x.name.trim() !== "" && BOOSTED[kind].valid(x) ? x : null;
  }
  // The boosted creature and boss change at server save. An answer is today's only while no server save has passed since TibiaData
  // read it from Tibia.com (dataAt): a fresh fetch can still return TibiaData's cached copy from before the save, and a stale
  // answer (TibiaData failed, our last copy is handed out) can be from yesterday. Without the formula, a stale answer counts as old.
  function fromEarlierDay(r) {
    if (!r) return false;
    var at = typeof r.dataAt === "number" ? r.dataAt : r.fetchedAt;
    var F = window.TFFormulas;
    if (!F || !F.FORMULAS || typeof at !== "number") return !!r.stale;
    try { return F.FORMULAS.nextServerSave({ now: at }).at <= Date.now(); } catch (e) { return !!r.stale; }
  }
  function boostCard(kind, x) {
    return h("a", { class: "boost-card", href: kind === "boss" ? bossHref(x.name) : (SITE.paths && SITE.paths.tibiaHash || "") + route(BOOSTED[kind].path(x)) },
      creaturePic(x.name, "lg", x.image_url), h("span", { class: "boost-kind", text: t(BOOSTED[kind].label) }), h("span", { class: "boost-name", text: x.name }));
  }

  // target: the tibia/ hub's box (both cards and the source line, or an error with Retry), or the home page's Today strip, whose
  // .today-cell[data-boosted] cells are filled one by one; a cell whose answer fails, is empty or is a stale answer from before the
  // last server save (yesterday's boosted) is hidden, never guessed.
  function renderBoosted(target, signal) {
    var cells = target.querySelectorAll(".today-cell[data-boosted]");
    if (cells.length) {
      Array.prototype.forEach.call(cells, function (cell) {
        var kind = cell.getAttribute("data-boosted");
        function hide() { cell.hidden = true; cell.removeAttribute("aria-busy"); }
        if (!BOOSTED.hasOwnProperty(kind)) return hide();
        API.get(BOOSTED[kind].endpoint, [], { signal: signal }).then(function (r) {
          var x = fromEarlierDay(r) ? null : boostedOf(kind, r);
          if (!x) return hide();
          cell.textContent = "";
          cell.appendChild(boostCard(kind, x));
          cell.removeAttribute("aria-busy");
        }, function (e) { if (e.kind !== "aborted") hide(); });
      });
      return;
    }
    Promise.all([API.get("creatures", [], { signal: signal }), API.get("boostablebosses", [], { signal: signal })]).then(function (res) {
      // Per card, an answer from before the last server save is hidden, never guessed; the source line is marked stale when either is.
      var c = fromEarlierDay(res[0]) ? null : boostedOf("creature", res[0]), b = fromEarlierDay(res[1]) ? null : boostedOf("boss", res[1]);
      target.textContent = "";
      if (c) target.appendChild(boostCard("creature", c));
      if (b) target.appendChild(boostCard("boss", b));
      target.appendChild(sourceLine({ fetchedAt: Math.min(res[0].fetchedAt, res[1].fetchedAt), dataAt: Math.min(res[0].dataAt || res[0].fetchedAt, res[1].dataAt || res[1].fetchedAt), stale: !!(res[0].stale || res[1].stale) }));
    }, function (e) { if (e.kind !== "aborted") { target.textContent = ""; target.appendChild(errorBox(e, function () { renderBoosted(target, signal); })); } });
  }

  V["character-search"] = function (p, ctx) {
    if (tracked()) { location.replace(TFTracker.links.search("")); return; }   // tracker/ is the section's character search
    ctx.title(t("js.toolCharacter"));
    ctx.render([h("h2", { class: "view-title", text: t("js.toolCharacter") }), h("p", { class: "muted", text: t("js.characterHelp") }), characterSearch("", true)]);
  };

  V.character = function (p, ctx) {
    var name = p.name;
    ctx.title(name);
    // Not on Tibia.com under this exact name: it may be a former name or part of one, which the tracker records.
    ctx.afterError = function (e) {
      return e.kind === "notfound" && tracked() ? [nearPeople("character", name), elsewhere(name, ["world", "creature", "boss", "item", "spell"]), h("p", null, h("a", { class: "btn btn-small", href: TFTracker.links.search(name) }, t("js.searchRecorded", { name: name })))] : null;
    };
    return ctx.load("character", [name], function (r) {
      var all = r.data.character, c = all.character;
      ctx.title(c.name);
      // Online status: the character's own line in the account's character list (absent when the account hides it).
      var self = (all.other_characters || []).filter(function (o) { return o.name === c.name; })[0];
      var head = h("div", { class: "view-head profile-head" },
        h("div", null, h("h2", { class: "view-title", text: c.name }),
          h("p", { class: "subtitle" }, t("js.levelVocation", { level: num(c.level), vocation: c.vocation }), " · ", link("world/" + c.world, c.world),
            self ? h("span", null, " ", statusBadge(self.status === "online")) : null)),
        h("div", { class: "head-actions" }, follow("character", c.name, { world: c.world }), compareLink("characters", c.name), copyButton(c.name, t("js.copyName")),
          copyButton(characterWiki(all), t("js.copyWiki")), ext(tibiaUrl(r.data, tibiaCharacter(c.name)), t("js.openTibia"), "btn btn-small")));
      var acc0 = all.account_information || {};
      var stats = statTiles([
        [t("js.level"), num(c.level)], [t("js.achievementPoints"), num(c.achievement_points)],
        [t("js.lastLogin"), c.last_login ? fmtDate(c.last_login, true) : null], [t("js.accountStatus"), apiValue(c.account_status)],
        [t("js.created"), acc0.created ? fmtDate(acc0.created) : null], [t("js.guild"), c.guild && c.guild.name ? c.guild.name : null],
      ]);
      var info = dl([   // what the heading and the tiles do not say already
        [t("js.formerNames"), (c.former_names || []).join(", ")], [t("js.title"), c.title],
        [t("js.sexLabel"), c.sex ? t("js.sex." + c.sex) : null],
        [t("js.formerWorlds"), (c.former_worlds || []).join(", ")], [t("js.residence"), c.residence],
        [t("js.marriedTo"), c.married_to ? link("character/" + c.married_to, c.married_to) : null],
        [t("js.houses"), (c.houses || []).length ? h("ul", { class: "plain" }, c.houses.map(function (x) {
          return h("li", null, link("house/" + c.world + "/" + x.houseid, x.name), " (" + x.town + ", " + t("js.paidUntil", { date: fmtDate(x.paid) }) + ")");
        })) : null],
        [t("js.guild"), c.guild && c.guild.name ? h("span", null, t("js.guildRank", { rank: c.guild.rank }) + " ", link("guild/" + c.guild.name, c.guild.name)) : null],
        [t("js.position"), c.position], [t("js.unlockedTitles"), c.unlocked_titles ? num(c.unlocked_titles) : null],
        [t("js.traded"), c.traded ? t("js.yes") : null], [t("js.deletionDate"), c.deletion_date ? fmtDate(c.deletion_date, true) : null]
      ]);
      // Recorded history from Tibia Foundry's tracker (only once the tracker is live; nothing is shown before that).
      var history = h("div", { class: "trk-embed" });
      var hasHistory = !!(window.TFTracker && TFTracker.available() && TFTracker.characterHistory(history, c.name, c.world));
      var jumps = [["profile-overview", t("js.profileOverview")], hasHistory ? ["profile-history", t("js.profileHistory")] : null, ["deaths", t("js.deaths")],
        ["profile-achievements", t("js.achievements")], (all.account_badges || []).length ? ["profile-badges", t("js.badges")] : null,
        (all.other_characters || []).length ? ["profile-characters", t("js.otherCharacters")] : null].filter(Boolean);
      var nav = h("nav", { class: "profile-nav", "aria-label": t("js.profileSections") }, jumps.map(function (j) {
        return h("button", { type: "button", class: "chip", text: j[1], onclick: function () { var el = document.getElementById(j[0]); if (el) el.scrollIntoView({ block: "start" }); } });
      }));
      var parts = [head, viewSwitch(tracked() ? TFTracker.links.character(c.name, c.world) : null), stats, nav, h("section", { class: "data-section", id: "profile-overview", "aria-labelledby": "profile-overview-h" },
        h("h2", { id: "profile-overview-h", text: t("js.profileOverview") }), h("div", { class: "now-label", text: t("js.currentInfo") }), info)];
      if (hasHistory) parts.push(h("section", { class: "data-section profile-history", id: "profile-history", "aria-labelledby": "profile-history-h" },
        h("h2", { id: "profile-history-h", text: t("js.profileHistory") }), h("p", { class: "field-hint", text: t("js.profileHistoryNote") }), history));
      if (c.comment) parts.push(section(t("js.comment"), h("p", { class: "pre", text: c.comment })));
      var acc = all.account_information;
      if (acc && (acc.created || acc.loyalty_title || acc.position)) parts.push(section(t("js.accountInfo"), dl([
        [t("js.created"), acc.created ? fmtDate(acc.created, true) : null], [t("js.loyaltyTitle"), acc.loyalty_title], [t("js.position"), acc.position]])));
      var deaths = all.deaths || [];
      parts.push(section(t("js.deaths"), deaths.length ? h("ol", { class: "timeline" }, deaths.map(function (d) {
        return h("li", null, h("time", { datetime: d.time, text: fmtDate(d.time, true) }),
          h("p", null, t("js.diedAtLevel", { level: num(d.level) }) + " ", killerList(d.killers), d.assists && d.assists.length ? h("span", { class: "muted" }, " " + t("js.assistedBy") + " ", killerList(d.assists)) : null));
      })) : empty(t("js.noDeaths")), "deaths"));
      if (all.deaths_truncated) parts.push(h("p", { class: "muted", text: t("js.deathsTruncated") }));
      var ach = all.achievements || [];
      parts.push(section(t("js.achievements"), ach.length ? h("ul", { class: "chips" }, ach.map(function (a) {
        return h("li", { class: "chip" }, a.name, h("span", { class: "grade", role: "img", "aria-label": t("js.grade", { n: a.grade }), text: " " + "★".repeat(Math.max(0, Math.min(5, a.grade || 0))) }), a.secret ? h("span", { class: "muted", text: " (" + t("js.secret") + ")" }) : null);
      })) : empty(t("js.noAchievements")), "profile-achievements"));
      var badges = all.account_badges || [];
      if (badges.length) parts.push(section(t("js.badges"), h("ul", { class: "badges" }, badges.map(function (b) {
        return h("li", { class: "badge-card" }, img(b.icon_url, "", "badge-icon", 64), h("span", { class: "badge-text" }, h("strong", { text: b.name }), h("span", { class: "muted", text: b.description })));
      })), "profile-badges"));
      var others = all.other_characters || [];
      if (others.length) parts.push(section(t("js.otherCharacters"), table({
        caption: t("js.otherCharacters"), filter: false, columns: [
          { key: "name", label: t("js.name"), render: function (o) { return link("character/" + o.name, o.name); } },
          { key: "world", label: t("js.world"), render: function (o) { return link("world/" + o.world, o.world); } },
          { key: "status", label: t("js.status"), render: function (o) { return statusBadge(o.status === "online"); } },
          { key: "flags", label: t("js.notes"), get: function (o) { return [o.main ? t("js.main") : "", o.deleted ? t("js.deleted") : "", o.traded ? t("js.traded") : ""].filter(Boolean).join(", "); } }
        ], rows: others }), "profile-characters"));
      parts.push(sourceLine(r));
      if (deaths.length) linkRaces(ctx.signal);
      return parts;
    });
  };
  function killerList(list) {
    var out = h("span");
    (list || []).forEach(function (k, i) {
      if (i) out.appendChild(document.createTextNode(i === list.length - 1 ? " " + t("js.and") + " " : ", "));
      out.appendChild(k.player ? link("character/" + k.name, k.name) : withPic(PICS && PICS.find("creatures", k.name) ? creaturePic(k.name) : null, raceNode(k.name)));
      if (k.summon) out.appendChild(document.createTextNode(" (" + t("js.summonOf", { name: k.summon }) + ")"));
    });
    return out;
  }
  function characterWiki(all) {
    var c = all.character;
    return factsWiki([["Name", c.name], ["Level", c.level], ["Vocation", c.vocation], ["World", c.world], ["Residence", c.residence],
      ["Guild", c.guild && c.guild.name ? c.guild.rank + " of [[" + c.guild.name + "]]" : ""], ["Achievement points", c.achievement_points],
      ["Account status", c.account_status], ["Source", "TibiaData / Tibia.com, " + new Date().toISOString().slice(0, 10)]]);
  }

  // Every world now: the figures, where people play, then the list, busiest first, by region and PvP type. The region chosen last
  // (here or on the home page) stays chosen while the browser tab is open.
  var REGION_KEY = "tf-worlds-region";
  V.worlds = function (p, ctx) {
    ctx.title(t("js.toolWorlds"));
    return ctx.load("worlds", [], function (r) {
      var w = r.data.worlds, list = w.regular_worlds || [], I = window.TFInsights, S = window.TFStats;
      var ends = I.extremes(list), regions = I.regions(list), max = list.reduce(function (m, x) { return Math.max(m, x.players_online || 0); }, 0);
      var pick = { region: "", pvp: "" };
      try { pick.region = sessionStorage.getItem(REGION_KEY) || ""; } catch (e) { /* nothing remembered */ }
      if (!regions.some(function (x) { return x.region === pick.region; })) pick.region = "";
      var cols = [
        { key: "name", label: t("js.world"), phone: "main", render: function (x) { return link("world/" + x.name, x.name); } },
        { key: "players_online", label: t("js.playersOnline"), num: true, phone: "side", render: function (x) { return x.players_online == null ? null : S.valueBar(x.players_online, max, num(x.players_online)); } },
        { key: "location", label: t("js.location"), phone: "sub", get: function (x) { return regionName(x.location); } }, { key: "pvp_type", label: t("js.pvpType"), phone: "sub" },
        { key: "transfer_type", label: t("js.transfer"), get: function (x) { return apiValue(x.transfer_type); } },
        { key: "premium_only", label: t("js.premium"), get: function (x) { return yesNo(x.premium_only); } },
        { key: "battleye_protected", label: "BattlEye", type: "date", sortValue: function (x) { return x.battleye_protected ? (x.battleye_date || "1970-01-01") : null; }, get: function (x) { return x.battleye_protected ? (x.battleye_date ? battlEye(x.battleye_date) : t("js.yes")) : t("js.no"); } },
        { key: "game_world_type", label: t("js.worldType"), get: function (x) { return apiValue(x.game_world_type); } }
      ];
      var types = list.map(function (x) { return x.pvp_type; }).filter(function (x, i, all) { return x && all.indexOf(x) === i; }).sort();
      function apply() {
        try { if (pick.region) sessionStorage.setItem(REGION_KEY, pick.region); else sessionStorage.removeItem(REGION_KEY); } catch (e) { /* not kept */ }
        worldsTable.setFilter(pick.region || pick.pvp ? function (x) { return (!pick.region || x.location === pick.region) && (!pick.pvp || x.pvp_type === pick.pvp); } : null);
      }
      var regionField = selectField(t("js.location"), [["", t("js.allRegions")]].concat(regions.map(function (x) { return [x.region, regionName(x.region)]; })), pick.region, function (v) { pick.region = v; apply(); });
      var worldsTable = table({ caption: t("js.toolWorlds"), columns: cols, rows: list, sort: "players_online", sortDir: -1, pageSize: phone() ? 20 : 200, filterPlaceholder: t("js.findWorld"),
        filterText: p.query.get("q"), nothing: function (text) { return elsewhere(text, ["world"]); },
        controls: h("div", { class: "controls" }, regionField, selectField(t("js.pvpType"), [["", t("js.allTypes")]].concat(types.map(function (x) { return [x, x]; })), "", function (v) { pick.pvp = v; apply(); })) });
      if (pick.region) apply();
      function show(region) { return function () { pick.region = region; regionField.querySelector("select").value = region; apply(); worldsTable.scrollIntoView({ block: "start" }); }; }
      function worldTile(x) { return x ? link("world/" + x.name, x.name) : null; }
      var parts = [h("h2", { class: "view-title", text: t("js.toolWorlds") }), viewSwitch(tracked() ? TFTracker.links.worlds() : null),
        statTiles([[t("js.playersOnline"), num(w.players_online), t("js.onWorlds", { n: num(list.length + (w.tournament_worlds || []).length) })],
          [t("js.busiestWorld"), worldTile(ends && ends.most), ends && ends.most ? t("js.onlineN", { n: num(ends.most.players_online) }) : null],
          [t("js.quietestWorld"), worldTile(ends && ends.least), ends && ends.least ? t("js.onlineN", { n: num(ends.least.players_online) }) : null],
          [t("js.record"), num(w.record_players), fmtDate(w.record_date, true)]]),
        regions.length > 1 ? section(t("js.byRegion"), S.barList(regions.map(function (x) {
          return { label: h("button", { type: "button", class: "link-button", onclick: show(x.region), text: regionName(x.region) }), value: x.players, text: num(x.players), note: t("js.regionNote", { n: num(x.worlds), pct: S.pct.format(x.share), world: x.busiest || "–" }) };
        }), { stacked: true })) : null,
        section(t("js.everyWorld"), worldsTable)];
      if ((w.tournament_worlds || []).length) parts.push(section(t("js.tournamentWorlds"), table({ caption: t("js.tournamentWorlds"), columns: cols, rows: w.tournament_worlds, filter: false })));
      parts.push(sourceLine(r));
      return parts;
    });
  };

  /**
   * Who is online on a world: by vocation and level, and the party finder: a level gives the range that can share experience with it
   * (formulas.js shareRange, the rule of the experience calculator). The choices are kept in the address ("?share=300&voc=Druid").
   */
  function onlineList(players, query, address) {
    var share = window.TFFormulas.FORMULAS.shareRange, c = { voc: VOCATIONS.concat("none").indexOf(query.get("voc")) >= 0 ? query.get("voc") : "", from: LIB.levelOf(query.get("from")), to: LIB.levelOf(query.get("to")), share: LIB.levelOf(query.get("share")) };
    var result = h("p", { class: "party-result", role: "status" }), counts = h("div", { class: "chips party-vocations", role: "group", "aria-label": t("js.vocation") });
    var list = table({ caption: t("js.onlinePlayers"), sort: "level", sortDir: -1, pageSize: phone() ? 20 : 100, filterPlaceholder: t("js.findName"), columns: [
      { key: "name", label: t("js.name"), phone: "main", render: function (x) { return link("character/" + x.name, x.name); } },
      { key: "level", label: t("js.level"), num: true, phone: "side label" }, { key: "vocation", label: t("js.vocation"), phone: "sub", render: vocationCell }], rows: players });
    function draw() {
      var all = LIB.players(players, { from: c.from, to: c.to });
      result.textContent = c.share ? t("js.party.result", { level: num(c.share), from: num(c.from), to: num(c.to), n: num(all.length) }) : t("js.party.hint");
      counts.textContent = "";
      append(counts, [["", t("js.voc.all"), all.length]].concat(VOCATIONS.map(function (v) { return [v, vocationLabel(v.toLowerCase() + "s"), LIB.players(all, { voc: v }).length]; }),
        [["none", t("js.noVocation"), LIB.players(all, { voc: "none" }).length]]).filter(function (x) { return x[2] || x[0] === c.voc || !x[0]; }).map(function (x) {
        return h("button", { type: "button", class: "chip", "data-voc": x[0], "aria-pressed": x[0] === c.voc ? "true" : "false", onclick: function () {
          c.voc = x[0];
          changed();
          var b = counts.querySelector('[aria-pressed="true"]');
          if (b) b.focus();
        } }, x[0] && x[0] !== "none" && PICS ? PICS.vocation(x[0]) : null, h("span", { text: x[1] }), h("span", { class: "chip-kind", text: num(x[2]) }));
      }));
      list.setFilter(c.voc || c.from || c.to ? function (x) { return LIB.players([x], c).length > 0; } : null);
    }
    function changed() {
      var q = new URLSearchParams();
      ["share", "voc"].concat(c.share ? [] : ["from", "to"]).forEach(function (k) { if (c[k]) q.set(k, c[k]); });
      history.replaceState(history.state, "", address + (q.toString() ? "?" + q : ""));
      draw();
    }
    function range() { var r = c.share ? share({ level: c.share }) : { min: 0, max: 0 }; c.from = r.min; c.to = r.max; from.set(c.from); to.set(c.to); }
    var mine = levelField(t("js.party.level"), c.share, function (n) { c.share = n; range(); changed(); });
    var from = levelField(t("js.party.from"), c.from, function (n) { c.from = n; c.share = 0; mine.set(0); changed(); });
    var to = levelField(t("js.party.to"), c.to, function (n) { c.to = n; c.share = 0; mine.set(0); changed(); });
    if (c.share) range();
    draw();
    return h("div", null, h("div", { class: "party" }, h("div", { class: "party-fields" }, h("div", { class: "party-finder" }, h("h3", { text: t("js.party.title") }), mine), from, to), result, counts), list);
  }

  V.world = function (p, ctx) {
    ctx.title(p.name);
    ctx.afterError = function (e) { return e.kind === "notfound" ? [elsewhere(p.name, ["world"]), h("p", null, link("worlds", t("js.everyWorld"), { class: "btn btn-small" }))] : null; };
    return ctx.load("world", [p.name], function (r) {
      var w = r.data.world;
      rememberWorld(w.name);
      ctx.title(w.name);
      var players = w.online_players || [], S = window.TFStats, vocs = window.TFInsights.vocations(players);
      return [
        h("div", { class: "view-head" }, h("div", null, h("h2", { class: "view-title", text: w.name }), h("p", { class: "subtitle", text: [w.location ? regionName(w.location) : null, w.pvp_type].filter(Boolean).join(" · ") })),
          h("div", { class: "head-actions" }, follow("world", w.name), compareLink("worlds", w.name), copyButton(w.name, t("js.copyName")), sharePage("worlds", w.name))),
        viewSwitch(tracked() ? TFTracker.links.world(w.name) : null),
        worldBar(w.name, "overview", (function () {
          var sel = worldSelect(w.name, function (n) { location.hash = route("world/" + n); }, ctx.signal).querySelector("select");
          sel.removeAttribute("aria-label");
          return sel;
        })()) || h("nav", { class: "chips", "aria-label": t("js.moreAboutWorld") }, [
          link("highscores/" + w.name + "/experience/all/1", t("js.toolHighscores"), { class: "chip" }), link("guilds/" + w.name, t("js.toolGuilds"), { class: "chip" }),
          link("houses/" + w.name + "/Thais", t("js.toolHouses"), { class: "chip" }), link("killstatistics/" + w.name, t("js.toolKills"), { class: "chip" })]),
        statTiles([[t("js.playersOnline"), num(w.players_online), w.status === "online" ? t("js.online") : t("js.offline")],
          [t("js.record"), w.record_players ? num(w.record_players) : null, w.record_date ? fmtDate(w.record_date, true) : null],
          [t("js.location"), w.location ? regionName(w.location) : null], [t("js.pvpType"), w.pvp_type]]),
        vocs.length > 1 ? section(t("js.byVocation"), S.barList(vocs.map(function (x) {
          return { label: x.key === "none" ? t("js.noVocation") : vocationLabel(x.key), value: x.players, text: num(x.players), note: S.pct.format(x.players / players.length) };
        }), { stacked: true })) : null,
        section(t("js.onlinePlayers"), players.length ? onlineList(players, p.query, route("world/" + w.name)) : empty(t("js.nobodyOnline"))),
        section(t("js.aboutWorld"), dl([[t("js.status"), w.status === "online" ? t("js.online") : t("js.offline")],
          [t("js.record"), w.record_players ? t("js.recordOn", { n: num(w.record_players), date: fmtDate(w.record_date, true) }) : null],
          [t("js.created"), fmtDate(w.creation_date)], [t("js.location"), w.location ? regionName(w.location) : null], [t("js.pvpType"), w.pvp_type], [t("js.transfer"), apiValue(w.transfer_type)],
          [t("js.premium"), yesNo(w.premium_only)], ["BattlEye", w.battleye_protected ? (w.battleye_date === "release" ? apiValue("release") : w.battleye_date ? t("js.since", { date: fmtDate(w.battleye_date) }) : t("js.yes")) : t("js.no")],
          [t("js.worldType"), apiValue(w.game_world_type)], [t("js.questTitles"), (w.world_quest_titles || []).join(", ")]])),
        sourceLine(r)
      ];
    });
  };

  V.guilds = function (p, ctx) {
    ctx.title(t("js.toolGuilds") + " – " + p.world);
    var controls = h("div", { class: "controls" }, worldSelect(p.world, function (w) { location.hash = route("guilds/" + w); }, ctx.signal));
    ctx.afterError = function (e) { return e.kind === "notfound" ? elsewhere(p.world, ["world"]) : null; };
    return ctx.load("guilds", [p.world], function (r) {
      var g = r.data.guilds;
      rememberWorld(g.world);
      function list(items) {
        return table({ caption: t("js.toolGuilds"), sort: "name", filterPlaceholder: t("js.findGuild"), pageSize: phone() ? 20 : 100, nothing: function (text) { return nearPeople("guild", text); }, columns: [
          { key: "name", label: t("js.guild"), phone: "main", render: function (x) { return h("span", { class: "with-pic" }, logo(x.logo_url), link("guild/" + x.name, x.name)); } },
          { key: "description", label: t("js.description"), phone: "line", render: function (x) { return x.description ? h("span", { class: "clamp", text: x.description.replace(/\s+/g, " ") }) : null; } }], rows: items || [] });
      }
      return [h("h2", { class: "view-title", text: t("js.guildsOf", { world: g.world }) }), viewSwitch(tracked() ? TFTracker.links.guilds(g.world) : null), worldBar(g.world, "guilds"), controls,
        section(t("js.activeGuilds", { n: num((g.active || []).length) }), (g.active || []).length ? list(g.active) : empty()),
        (g.formation || []).length ? section(t("js.formingGuilds", { n: num(g.formation.length) }), list(g.formation)) : null,
        sourceLine(r)];
    }, controls);
  };

  V.guild = function (p, ctx) {
    ctx.title(p.name);
    ctx.afterError = function (e) { return e.kind === "notfound" ? nearPeople("guild", p.name) : null; };
    return ctx.load("guild", [p.name], function (r) {
      var g = r.data.guild;
      ctx.title(g.name);
      var members = g.members || [], facts = LIB.memberFacts(members), vocs = window.TFInsights.vocations(members), S = window.TFStats;
      var rankOrder = {};   // guild ranks in Tibia.com order (leader first), so "Rank" sorts by hierarchy, not alphabetically
      members.forEach(function (m) { if (!(m.rank in rankOrder)) rankOrder[m.rank] = Object.keys(rankOrder).length; });
      var onlineOnly = h("input", { type: "checkbox", id: "online-only" });
      var memberTable = table({ caption: t("js.members"), sort: "level", sortDir: -1, pageSize: phone() ? 20 : 100, filterPlaceholder: t("js.findName"), columns: [
        { key: "rank", label: t("js.rank"), type: "number", firstDir: 1, phone: "sub", sortValue: function (x) { return rankOrder[x.rank]; } },
        { key: "name", label: t("js.name"), phone: "main", render: function (x) { return link("character/" + x.name, x.name); } },
        { key: "title", label: t("js.title") }, { key: "vocation", label: t("js.vocation"), phone: "sub", render: vocationCell },
        { key: "level", label: t("js.level"), num: true, phone: "side label" },
        { key: "status", label: t("js.status"), phone: "sub", render: function (x) { return statusBadge(x.status === "online"); } },
        { key: "joined", label: t("js.joined"), type: "date", render: function (x) { return fmtDate(x.joined); } }], rows: members,
        controls: h("label", { class: "check" }, onlineOnly, " " + t("js.onlineOnly")) });
      onlineOnly.addEventListener("change", function () { memberTable.setFilter(onlineOnly.checked ? function (x) { return x.status === "online"; } : null); });
      var homepage = g.homepage && /^https?:\/\//i.test(g.homepage) ? ext(g.homepage, g.homepage) : null;
      return [
        h("div", { class: "view-head" }, h("div", { class: "with-logo" }, logo(g.logo_url, true),
          h("div", null, h("h2", { class: "view-title", text: g.name }), h("p", { class: "subtitle" }, link("world/" + g.world, g.world)))),
          h("div", { class: "head-actions" }, follow("guild", g.name, { world: g.world }), compareLink("guilds", g.name), copyButton(g.name, t("js.copyName")), ext(tibiaUrl(r.data, "https://www.tibia.com/community/?subtopic=guilds&page=view&GuildName=" + encodeURIComponent(g.name)), t("js.openTibia"), "btn btn-small"))),
        viewSwitch(tracked() ? TFTracker.links.guild(g.name, g.world) : null),
        statTiles([[t("js.membersCount"), num(g.members_total), t("js.onlineN", { n: num(g.players_online) })],
          facts ? [t("js.averageLevel"), num(facts.average)] : null,
          facts ? [t("js.highestLevel"), num(facts.highest.level), link("character/" + facts.highest.name, facts.highest.name)] : null,
          [t("js.founded"), fmtDate(g.founded)]]),
        g.description ? h("p", { class: "pre description", text: g.description }) : null,
        vocs.length > 1 ? section(t("js.membersByVocation"), S.barList(vocs.map(function (x) {
          return { label: x.key === "none" ? t("js.noVocation") : vocationLabel(x.key), value: x.players, text: num(x.players), note: S.pct.format(x.players / members.length) };
        }), { stacked: true })) : null,
        section(t("js.aboutGuild"), dl([[t("js.active"), yesNo(g.active)], [t("js.openApplications"), yesNo(g.open_applications)],
          [t("js.inWar"), yesNo(g.in_war)], [t("js.homepage"), homepage],
          [t("js.invited"), g.members_invited ? num(g.members_invited) : null],
          [t("js.guildhalls"), (g.guildhalls || []).length ? (g.guildhalls || []).map(function (x) { return x.name + " (" + t("js.paidUntil", { date: fmtDate(x.paid_until) }) + ")"; }).join("; ") : null],
          [t("js.disband"), g.disband_date ? fmtDate(g.disband_date) + (g.disband_condition ? " – " + g.disband_condition : "") : null]])),
        section(t("js.members"), members.length ? memberTable : empty()),
        (g.invites || []).length ? section(t("js.invites"), h("ul", { class: "plain" }, g.invites.map(function (i) { return h("li", null, link("character/" + i.name, i.name), " – " + fmtDate(i.date)); }))) : null,
        sourceLine(r)
      ];
    });
  };

  var SKILLS = ["fistfighting", "clubfighting", "swordfighting", "axefighting", "distancefighting", "shielding", "fishing"];   // their value is the skill's level
  V.highscores = function (p, ctx) {
    var cats = APIcfg.highscoreCategories || ["experience"], vocs = APIcfg.highscoreVocations || ["all"];
    var world = p.world, category = cats.indexOf(p.category) >= 0 ? p.category : "experience", vocation = vocs.indexOf(p.vocation) >= 0 ? p.vocation : "all";
    var page = Math.max(1, parseInt(p.page, 10) || 1);
    function go(w, c, v, pg) { location.hash = route(["highscores", w, c, v, pg].join("/")); }
    ctx.title(t("js.toolHighscores") + " – " + categoryLabel(category));
    var controls = h("div", { class: "controls" },
      worldSelect(world.toLowerCase() === "all" ? "all" : world, function (w) { go(w, category, vocation, 1); }, ctx.signal, [["all", t("js.allWorlds")]]),
      selectField(t("js.category"), cats.map(function (c) { return [c, categoryLabel(c)]; }), category, function (c) { go(world, c, vocation, 1); }),
      selectField(t("js.vocation"), vocs.map(function (v) { return [v, vocationLabel(v)]; }), vocation, function (v) { go(world, category, v, 1); }));
    return ctx.load("highscores", [world.toLowerCase() === "all" ? "all" : world, category, vocation, page], function (r) {
      var hs = r.data.highscores, list = hs.highscore_list || [], pg = hs.highscore_page || {}, readAt = typeof r.dataAt === "number" ? r.dataAt : r.fetchedAt;
      // Tibia.com says how old its list was when TibiaData read it: one time for the list, in the note and in the source line.
      var listAt = readAt - (hs.highscore_age > 0 ? hs.highscore_age * 60000 : 0);
      if (world.toLowerCase() !== "all" && hs.world) rememberWorld(hs.world);
      var cols = [{ key: "rank", label: t("js.place"), num: true, firstDir: 1, phone: "lead" },
        { key: "name", label: t("js.name"), phone: "main", render: function (x) { return link("character/" + x.name, x.name); } },
        { key: "vocation", label: t("js.vocation"), phone: "sub", render: vocationCell }];
      if (world.toLowerCase() === "all") cols.push({ key: "world", label: t("js.world"), phone: "sub", render: function (x) { return link("world/" + x.world, x.world); } });
      cols.push({ key: "level", label: t("js.level"), num: true, phone: "sub label" });
      if (list.some(function (x) { return x.title; })) cols.push({ key: "title", label: t("js.title"), phone: "sub" });
      cols.push({ key: "value", phone: "side", label: category === "experience" ? t("js.experience") : category === "magiclevel" ? t("js.magicLevel") : SKILLS.indexOf(category) >= 0 ? t("js.skillLevel") : t("js.points"), num: true });
      var total = pg.total_pages || 1;
      var pager = h("nav", { class: "pager", "aria-label": t("js.pages") },
        h("button", { type: "button", class: "btn btn-small", disabled: page <= 1 || null, onclick: function () { go(world, category, vocation, page - 1); } }, icon("arrow-left"), t("js.previous")),
        h("span", { text: t("js.pageOf", { page: num(page), total: num(total) }) }),
        h("button", { type: "button", class: "btn btn-small", disabled: page >= total || null, onclick: function () { go(world, category, vocation, page + 1); } }, t("js.next"), icon("arrow-right")));
      return [h("h2", { class: "view-title" }, withPic(PICS ? PICS.skill(category) : null, h("span", { text: t("js.toolHighscores") + " – " + categoryLabel(category) }))), world.toLowerCase() === "all" ? null : worldBar(world, "highscores"), controls,
        h("p", { class: "muted", text: t("js.highscoreAge", { time: fmtWhen(listAt) }) }),
        tracked() ? h("p", { class: "cross-link" }, h("a", { href: TFTracker.links.rankings() }, t("js.rankingsLink"), " ", icon("arrow-right"))) : null,
        list.length ? table({ caption: t("js.toolHighscores"), columns: cols, rows: list, filterPlaceholder: t("js.findOnPage"), pageSize: phone() ? 20 : 50 }) : empty(),
        pager, sourceLine(Object.assign({}, r, { dataAt: listAt }))];
    }, controls);
  };

  V.houses = function (p, ctx) {
    var towns = APIcfg.towns || ["Thais"];
    var world = p.world, town = towns.filter(function (x) { return x.toLowerCase() === p.town.toLowerCase(); })[0] || p.town;
    ctx.title(t("js.toolHouses") + " – " + town + ", " + world);
    var controls = h("div", { class: "controls" },
      worldSelect(world, function (w) { location.hash = route("houses/" + w + "/" + town); }, ctx.signal),
      selectField(t("js.town"), towns.map(function (x) { return [x, x]; }), town, function (x) { location.hash = route("houses/" + world + "/" + x); }));
    ctx.afterError = function (e) { return e.kind === "notfound" ? elsewhere(world, ["world"]) : null; };
    return ctx.load("houses", [world, town], function (r) {
      var hs = r.data.houses, STATUS = ["auctioned", "rented", "free"];
      function state(x) { return x.auctioned ? "auctioned" : x.rented ? "rented" : "free"; }
      if ((hs.house_list || []).length || (hs.guildhall_list || []).length) rememberWorld(hs.world || world);
      function status(x) { return t("js." + state(x)); }
      function list(items) {
        var tbl = table({ caption: t("js.toolHouses"), sort: "name", pageSize: phone() ? 20 : 100, filterPlaceholder: t("js.findHouse"),
          controls: h("div", { class: "controls" }, selectField(t("js.status"), [["", t("js.anyStatus")]].concat(STATUS.map(function (k) { return [k, t("js." + k) + " (" + num(items.filter(function (x) { return state(x) === k; }).length) + ")"]; })), "", function (v) {
            tbl.setFilter(v ? function (x) { return state(x) === v; } : null);
          })), columns: [
          { key: "name", label: t("js.house"), phone: "main", render: function (x) { return link("house/" + world + "/" + x.house_id, x.name); } },
          { key: "size", label: t("js.size"), num: true, phone: "sub", render: function (x) { return x.size == null ? null : t("js.sqm", { n: num(x.size) }); }, get: function (x) { return x.size; } },
          { key: "rent", label: t("js.rent"), num: true, phone: "sub label" },
          { key: "status", label: t("js.status"), phone: "side", get: status },
          { key: "bid", label: t("js.currentBid"), num: true, phone: "sub label", get: function (x) { return x.auctioned && x.auction ? x.auction.current_bid : null; } },
          { key: "left", label: t("js.timeLeft"), phone: "sub label", get: function (x) { return x.auctioned && x.auction && x.auction.time_left ? window.TFStats.timeLeft(x.auction.time_left) : null; }, type: "number",
            sortValue: function (x) { var m = /^(\d+)\s+(day|hour|minute)/.exec(x.auctioned && x.auction && x.auction.time_left || ""); return m ? m[1] * { day: 1440, hour: 60, minute: 1 }[m[2]] : null; } }], rows: items });
        return tbl;
      }
      return [h("h2", { class: "view-title", text: t("js.housesIn", { town: hs.town, world: hs.world }) }), viewSwitch(tracked() ? TFTracker.links.houses(world, town) : null), worldBar(hs.world || world, "houses"), controls,
        section(t("js.housesCount", { n: num((hs.house_list || []).length) }), (hs.house_list || []).length ? list(hs.house_list) : empty()),
        section(t("js.guildhallsCount", { n: num((hs.guildhall_list || []).length) }), (hs.guildhall_list || []).length ? list(hs.guildhall_list) : empty()),
        sourceLine(r)];
    }, controls);
  };

  V.house = function (p, ctx) {
    ctx.title(t("js.house"));
    return ctx.load("house", [p.world, p.id], function (r) {
      var x = r.data.house, s = x.status || {}, rent = s.rental || {}, auc = s.auction || {};
      ctx.title(x.name);
      return [
        h("div", { class: "view-head" }, h("div", null, h("h2", { class: "view-title", text: x.name }),
          h("p", { class: "subtitle" }, x.town + " · ", link("world/" + x.world, x.world))),
          h("div", { class: "head-actions" }, copyButton(x.name, t("js.copyName")), copyButton(String(x.houseid), t("js.copyId")), h("a", { class: "btn btn-small", href: SITE.paths.map + "?house=" + encodeURIComponent(x.houseid) }, t("js.onMap")))),
        viewSwitch(tracked() ? TFTracker.links.house(x.world || p.world, x.houseid) : null),
        h("div", { class: "split" }, img(x.img, t("js.houseImage", { name: x.name }), "house-img"),
          dl([[t("js.houseId"), String(x.houseid)], [t("js.type"), x.type === "guildhall" ? t("js.guildhall") : t("js.house")], [t("js.size"), t("js.sqm", { n: num(x.size) })],
            [t("js.beds"), num(x.beds)], [t("js.rentMonth"), t("js.gold", { n: num(x.rent) })],
            [t("js.status"), s.is_auctioned ? t("js.auctioned") : s.is_rented ? t("js.rented") : t("js.free")],
            [t("js.owner"), rent.owner ? link("character/" + rent.owner, rent.owner) : null], [t("js.paidUntilLabel"), rent.paid_until ? fmtDate(rent.paid_until, true) : null],
            [t("js.movingDate"), rent.moving_date ? fmtDate(rent.moving_date, true) : null],
            [t("js.currentBid"), s.is_auctioned ? t("js.gold", { n: num(auc.current_bid) }) : null], [t("js.bidder"), auc.current_bidder || null],
            [t("js.auctionEnd"), auc.auction_end ? fmtDate(auc.auction_end, true) : null]])),
        s.original ? h("p", { class: "muted", lang: "en", text: s.original }) : null,
        sourceLine(r)
      ];
    });
  };

  V.killstatistics = function (p, ctx) {
    ctx.title(t("js.toolKills") + " – " + p.world);
    var controls = h("div", { class: "controls" }, worldSelect(p.world, function (w) { location.hash = route("killstatistics/" + w); }, ctx.signal));
    ctx.afterError = function (e) { return e.kind === "notfound" ? elsewhere(p.world, ["world"]) : null; };
    var named = loadRaces();   // the names that lead to a creature's or boss's page
    return ctx.load("killstatistics", [p.world], function (r) {
      var k = r.data.killstatistics, total = k.total || {}, S = window.TFStats, box = h("div", null, loading());
      function pic(x) { return x.race.charAt(0) === "(" || x.race === "players" ? null : creaturePic(x.race); }
      if ((k.entries || []).length) rememberWorld(k.world);
      function most(key) {
        // "players" and "(elemental forces)" are no creatures: they stay in the table and the tiles above
        return S.barList((k.entries || []).filter(function (x) { return x[key] > 0 && x.race !== "players" && x.race.charAt(0) !== "("; }).sort(function (a, b) { return b[key] - a[key]; }).slice(0, 5).map(function (x) { return { pic: creaturePic(x.race), label: raceNode(x.race, true), value: x[key], text: num(x[key]) }; }), { ordered: true });
      }
      named.then(function () {
        if (ctx.signal.aborted) return;
        box.textContent = "";
        append(box, [(k.entries || []).length ? h("div", { class: "trk-grid2" }, h("div", null, h("h3", { text: t("js.mostKilledDay") }), most("last_day_killed")), h("div", null, h("h3", { text: t("js.deadliestDay") }), most("last_day_players_killed"))) : null,
          section(t("trk.kill.allTitle"), table({ caption: t("js.toolKills"), sort: "last_day_killed", sortDir: -1, pageSize: phone() ? 20 : 100, filterPlaceholder: t("trk.kill.search"), columns: [
            { key: "race", label: t("js.creature"), phone: "main", get: function (x) { return raceText(x.race); }, render: function (x) { return withPic(pic(x), raceNode(x.race, true)); } },
            { key: "last_day_killed", label: t("js.killedDay"), num: true, phone: "side" },
            { key: "last_day_players_killed", label: t("js.playersKilledDay"), num: true, phone: "sub label" },
            { key: "last_week_killed", label: t("js.killedWeek"), num: true, phone: "sub label" },
            { key: "last_week_players_killed", label: t("js.playersKilledWeek"), num: true }], rows: k.entries || [] }))]);
        ctx.settled();
      });
      return [h("h2", { class: "view-title", text: t("js.killsOn", { world: k.world }) }), viewSwitch(tracked() ? TFTracker.links.kills(k.world) : null), worldBar(k.world, "kills"), controls,
        h("p", { class: "muted", text: t("js.killsPeriod") }),
        statTiles([[t("js.killedLastDay"), num(total.last_day_killed)], [t("js.playersKilledLastDay"), num(total.last_day_players_killed)],
          [t("js.killedLastWeek"), num(total.last_week_killed)], [t("js.playersKilledLastWeek"), num(total.last_week_players_killed)]]),
        box, sourceLine(r)];
    }, controls);
  };

  /** Boss pictures with a name filter; every boss leads to its page. */
  function bossGrid(items, text) {
    var filter = "", grid = h("ul", { class: "card-grid" }), count = h("p", { class: "table-count", "aria-live": "polite" }), more = h("div");
    var input = h("input", { type: "search", class: "input", value: text, maxlength: "60", autocomplete: "off", placeholder: t("js.searchBox.placeholder.boss"), "aria-label": t("js.searchBox.placeholder.boss"), oninput: draw });
    function draw() {
      filter = input.value.trim();
      var list = filter && FIND ? FIND.filter(items, filter, items.length) : items;
      grid.textContent = "";
      list.forEach(function (x) { grid.appendChild(h("li", null, h("a", { class: "mini-card", href: bossHref(x.name) }, creaturePic(x.name, "lg", x.image_url), h("span", { class: "card-name", text: x.name })))); });
      count.textContent = t("js.showing", { shown: num(list.length), total: num(items.length) });
      more.textContent = "";
      if (!list.length) append(more, [empty(t("js.noBoostable")), elsewhere(filter, ["boss", "creature"])]);
    }
    draw();
    return h("div", { class: "table-block" }, h("div", { class: "table-tools" }, input), count, grid, more);
  }

  // ---------------------------------------------------------------- creatures: a finder over all of them, and one creature's page
  var LIB = window.TFLibrary, PICS = window.TFPictures;
  function creaturePic(name, size, fallback) { return PICS ? PICS.creature(name, size, fallback) : null; }
  function withPic(pic, label) { return pic ? h("span", { class: "with-pic" }, pic, label) : label; }
  function vocationCell(x) { return x.vocation === "None" ? t("js.noVocation") : x.vocation ? withPic(PICS ? PICS.vocation(x.vocation) : null, x.vocation) : "–"; }
  function element(e) { var k = "js.element." + String(e).replace(/\W/g, ""), v = t(k); return v === k ? e : v; }
  /** Damage types as marked words: the colour helps to recognise a type, the word says it. */
  function elements(list) {
    return list && list.length ? h("span", { class: "elements" }, list.map(function (e) { return h("span", { class: "element element-" + String(e).replace(/\W/g, ""), text: element(e) }); })) : null;
  }
  function perHp(v) { return v == null ? "–" : numbers({ minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(v); }
  var recorded = null;   // the recorded facts of all creatures, loaded once per visit
  function creatureFacts() {
    if (!recorded) recorded = fetch(SITE.library).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    recorded.catch(function () { recorded = null; });
    return recorded;
  }
  function boostedCard(kind, x) {
    return x && x.name ? h("a", { class: "boost-card wide", href: kind === "creature" ? route("creature/" + x.race) : bossHref(x.name) }, creaturePic(x.name, "lg", x.image_url),
      h("span", { class: "boost-kind", text: t(BOOSTED[kind].label) }), h("span", { class: "boost-name", text: x.name })) : null;
  }

  function creatureFinder(rows, choice, day) {
    var SIZE = 96, shown = SIZE, items = LIB.items(rows);
    var grid = h("div"), count = h("p", { class: "table-count", "aria-live": "polite" });
    var more = h("button", { type: "button", class: "btn btn-small more", onclick: function () { shown += SIZE; draw(); } });
    function changed() {
      shown = SIZE;
      history.replaceState(history.state, "", route("creatures") + LIB.address(choice));   // the address keeps the search, for reloading and sharing
      draw();
    }
    function field(label, input) { return h("label", { class: "field" }, h("span", { class: "field-label", text: label }), input); }
    var name = h("input", { type: "search", class: "input", value: choice.q, maxlength: "60", autocomplete: "off", oninput: function () { choice.q = name.value.trim(); changed(); } });
    var loot = h("input", { type: "search", class: "input", value: choice.loot, maxlength: "60", list: "loot-items", autocomplete: "off", placeholder: t("js.finder.lootHint"), oninput: function () { choice.loot = loot.value.trim(); changed(); } });
    var controls = h("form", { class: "controls finder-controls", role: "search", "aria-label": t("js.toolCreatures"), onsubmit: function (e) { e.preventDefault(); } },
      field(t("js.finder.name"), name),
      selectField(t("js.finder.weakTo"), [["", t("js.finder.anyDamage")]].concat(LIB.ELEMENTS.filter(function (e) { return rows.some(function (x) { return x.weak.indexOf(e) >= 0; }); }).map(function (e) { return [e, element(e)]; })), choice.weak, function (v) { choice.weak = v; changed(); }),
      field(t("js.finder.drops"), loot), h("datalist", { id: "loot-items" }, items.map(function (i) { return h("option", { value: i }); })),
      selectField(t("js.sortByLabel"), LIB.SORTS.map(function (s) { return [s, t("js.finder.sort." + s)]; }), choice.sort, function (v) { choice.sort = v; changed(); }));
    var views = h("div", { class: "chips finder-views", role: "group", "aria-label": t("js.finder.view") }, ["", "table"].map(function (v) {
      return h("button", { type: "button", class: "chip", "aria-pressed": v === choice.view ? "true" : "false", text: t(v ? "js.finder.asTable" : "js.finder.asPictures"), onclick: function (e) {
        choice.view = v;
        views.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b === e.currentTarget ? "true" : "false"); });
        changed();
      } });
    }));
    function kills(n) { return n >= 9.95 ? num(Math.round(n)) : n.toLocaleString(LOCALE, { minimumFractionDigits: 1, maximumFractionDigits: 1 }); }
    function card(x) {
      return h("li", null, h("a", { class: "mini-card", href: route("creature/" + x.race) }, creaturePic(x.name, "lg", x.image), h("span", { class: "card-name", text: x.name }),
        x.known ? h("span", { class: "card-facts", text: t("js.finder.hpXp", { hp: num(x.hp), xp: num(x.xp) }) }) : null,
        choice.sort === "day" && x.day != null ? h("span", { class: "card-facts", text: t("js.finder.dayN", { n: kills(x.day) }) }) : null,
        choice.sort === "ratio" && x.ratio != null ? h("span", { class: "card-facts", text: t("js.finder.ratioN", { n: perHp(x.ratio) }) }) : null));
    }
    function asTable(list) {
      return table({ caption: t("js.toolCreatures"), filter: false, pageSize: SIZE, sort: choice.sort, sortDir: choice.sort === "name" ? 1 : -1, columns: [
        { key: "name", label: t("js.creature"), type: "text", render: function (x) { return withPic(creaturePic(x.name, "", x.image), link("creature/" + x.race, x.name)); } },
        { key: "hp", label: t("js.hitpoints"), num: true }, { key: "xp", label: t("js.experience"), num: true },
        { key: "ratio", label: t("js.finder.ratio"), num: true, render: function (x) { return perHp(x.ratio); }, wiki: function (x) { return x.ratio == null ? "" : perHp(x.ratio); } },
        { key: "day", label: t("js.finder.day"), num: true, render: function (x) { return x.day == null ? "" : kills(x.day); }, wiki: function (x) { return x.day == null ? "" : kills(x.day); } },
        { key: "weak", label: t("js.weak"), get: function (x) { return x.weak.map(element).join(", "); }, render: function (x) { return elements(x.weak); } },
        { key: "immune", label: t("js.immune"), get: function (x) { return x.immune.map(element).join(", "); }, render: function (x) { return elements(x.immune); } }], rows: list });
    }
    function draw() {
      var list = LIB.find(rows, choice), asList = choice.view === "table" && list.length;
      grid.textContent = "";
      if (asList) grid.appendChild(asTable(list));
      else grid.appendChild(list.length ? h("ul", { class: "card-grid" }, list.slice(0, shown).map(card)) : h("div", null, empty(t("js.noMatches")), elsewhere(choice.q || choice.loot, ["boss", "creature", "item", "spell"])));
      count.hidden = !!asList;   // the table has its own count and button
      count.textContent = t("js.showing", { shown: num(Math.min(shown, list.length)), total: num(list.length) });
      more.hidden = !!asList || list.length <= shown;
      more.textContent = t("js.showMore", { n: Math.min(SIZE, list.length - shown) });
    }
    draw();
    var finder = h("div", { class: "finder table-block" }, controls, views, count, grid, more, day ? h("p", { class: "field-hint", text: t("js.finder.recorded", { date: fmtDate(day) }) }) : null);
    // Back from a creature's page: as many pictures as before (the choices are in the address).
    finder.listState = function () { return { shown: shown }; };
    finder.restoreList = function (s) { shown = s.shown; draw(); };
    return finder;
  }

  V.creatures = function (p, ctx) {
    ctx.title(t("js.toolCreatures"));
    return ctx.load("creatures", [], function (r) {
      var c = r.data.creatures, box = h("div", null, loading());
      creatureFacts().then(function (d) { return d; }, function () { return null; }).then(function (d) {
        if (ctx.signal.aborted) return;
        box.textContent = "";
        // Without the recorded facts the finder still finds creatures by name.
        var rows = LIB.rows(c.creature_list, d ? d.creatures : []);
        rows.forEach(function (x) { x.name = FIND ? FIND.title(x.name) : x.name; x.alt = PICS ? (PICS.find("creatures", x.name) || "").replace(/-/g, " ") : ""; });   // alt: the singular ("wolf")
        box.appendChild(creatureFinder(rows, LIB.choices(p.query), d ? d.recorded : null));
        ctx.settled();
      });
      return [h("h2", { class: "view-title", text: t("js.toolCreatures") }), h("p", { class: "muted", text: t("js.finder.lead") }),
        h("div", { class: "finder-today" }, boostedCard("creature", c.boosted),
          tracked() ? h("p", { class: "cross-link" }, h("a", { href: TFTracker.links.boosted("creature") }, t("js.boostedHistory"), " ", icon("arrow-right"))) : null),
        box, sourceLine(r)];
    });
  };

  /** The recorded kills of the last 30 days (the tracker), with a link to their history; left out when nothing is recorded. */
  function creatureKills(name, signal) {
    var S = window.TFStats, box = h("div");
    if (!tracked() || !S || !S.available()) return box;
    S.creatureKills(name, "?period=30d").then(function (j) {
      var d = j.data, known = d.series.filter(function (x) { return x.killed != null; }), marks = {};
      if (signal.aborted || !known.length) return;
      d.boosted_days.forEach(function (x) { marks[x] = true; });
      var last = known[known.length - 1], avg = known.reduce(function (n, x) { return n + x.killed; }, 0) / known.length;
      box.appendChild(section(t("js.creatureKills.title"), [
        statTiles([[t("js.creatureKills.average"), num(Math.round(avg)), t("js.creatureKills.days", { n: num(known.length) })],
          [t("js.creatureKills.last"), num(last.killed), S.dateText(last.day)], [t("js.creatureKills.players"), num(last.players_killed), S.dateText(last.day)]]),
        S.barChart(d.series.map(function (x) { return { label: S.day(x.day), value: x.killed, gap: x.killed == null, mark: !!marks[x.day] }; }),
          { label: t("trk.kill.chartAlt", { n: num(known.length) }), tick: function (v) { return S.compact(Math.round(v)); }, fmt: function (v) { return num(Math.round(v)); } }),
        h("p", { class: "trk-legend" }, S.legendItem("trk-sw-bar", t("trk.kill.legendKilled")), " ", d.boosted_days.length ? S.legendItem("trk-sw-mark", t("trk.kill.legendBoosted")) : null),
        h("p", { class: "cross-link" }, h("a", { href: S.pageHref("kills", "race=" + S.enc(d.race)) }, t("js.creatureKills.more"), " ", icon("arrow-right"))),
        h("p", { class: "cross-link" }, h("a", { href: S.pageHref("kills", "race=" + S.enc(d.race)) + "#where" }, t("trk.kill.where.link"), " ", icon("arrow-right")))]));
    }, function () { /* the page is complete without the recorded kills */ });
    return box;
  }

  V.creature = function (p, ctx) {
    ctx.title(t("js.creature"));
    ctx.afterError = function (e) { return e.kind === "notfound" ? [elsewhere(p.race, ["creature", "boss"]), h("p", null, link("creatures", t("js.finder.all"), { class: "btn btn-small" }))] : null; };
    return ctx.load("creature", [p.race], function (r) {
      var c = r.data.creature, loot = c.is_lootable ? LIB.lootNames(c.loot_list) : [], per = LIB.ratio({ hp: c.hitpoints, xp: c.experience_points });
      c.name = FIND ? FIND.title(c.name) : c.name;
      ctx.title(c.name);
      function damage(kind, list) { return list && list.length ? h("div", { class: "damage damage-" + kind }, h("dt", { text: t("js." + kind) }), h("dd", null, elements(list))) : null; }
      var types = [damage("weak", c.weakness), damage("strong", c.strong), damage("immune", c.immune), damage("healed", c.healed)].filter(Boolean);
      return [
        h("p", { class: "cross-link" }, link("creatures", [icon("arrow-left"), " ", t("js.finder.all")])),
        h("div", { class: "view-head creature-head" }, h("div", { class: "creature-title" }, creaturePic(c.name, "xl", c.image_url),
          h("div", null, h("h2", { class: "view-title", text: c.name }), c.featured ? h("p", { class: "badge badge-online", text: t("js.boostedCreature") }) : null)),
          h("div", { class: "head-actions" }, follow("creature", c.name, { id: p.race }), copyButton(c.name, t("js.copyName")), copyButton(creatureWiki(c, loot), t("js.copyWiki")), sharePage("creatures", p.race))),
        statTiles([[t("js.hitpoints"), num(c.hitpoints)], [t("js.experience"), num(c.experience_points)], per == null ? null : [t("js.finder.ratio"), perHp(per)]]),
        types.length ? section(t("js.damageTaken"), h("dl", { class: "damages" }, types)) : null,
        section(t("js.loot"), loot.length ? [h("ul", { class: "loot-grid" }, loot.map(function (i) {
          return h("li", null, h("a", { class: "loot-item", href: route("creatures") + LIB.address({ loot: i }), title: t("js.finder.whoDrops") }, PICS ? PICS.item(i) : null, h("span", { text: i })));
        })), h("p", { class: "field-hint", text: t("js.finder.lootNote") })] : empty(t("js.none"))),
        creatureKills(c.name, ctx.signal),
        section(t("js.traits"), dl([[t("js.paralysable"), yesNo(c.be_paralysed)], [t("js.summonable"), c.be_summoned ? t("js.manaCost", { n: num(c.summoned_mana) }) : t("js.no")],
          [t("js.convincible"), c.be_convinced ? t("js.manaCost", { n: num(c.convinced_mana) }) : t("js.no")], [t("js.seesInvisible"), yesNo(c.see_invisible)]])),
        c.behaviour ? section(t("js.behaviour"), h("p", { class: "prose", lang: "en" }, libraryText(c.behaviour))) : null,
        c.description ? section(t("js.description"), h("p", { class: "pre prose", lang: "en" }, libraryText(c.description))) : null,
        sourceLine(r)
      ];
    });
  };
  // A plain wikitable of the facts (no template guessing): editors move the values into the template they use.
  /** A text of Tibia.com's library: it can hold links to other creatures, which lead to their page here. Everything else goes through the same allow-list as the news. */
  function libraryText(text) {
    var out = SAN.fragment(tidy(text), document);
    out.querySelectorAll("a").forEach(function (a) {
      var u = new URL(a.href), race = u.searchParams.get("race");
      if (/(^|\.)tibia\.com$/.test(u.hostname) && u.searchParams.get("subtopic") === "creatures" && /^[a-z0-9]+$/i.test(race || "")) a.replaceWith(link("creature/" + race.toLowerCase(), a.textContent));
      else a.appendChild(h("span", { class: "sr-only", text: " " + t("js.newTab") }));
    });
    return out;
  }
  function creatureWiki(c, loot) {
    return factsWiki([["Name", c.name], ["Hit points", c.hitpoints], ["Experience", c.experience_points], ["Immune to", (c.immune || []).join(", ")],
      ["Strong against", (c.strong || []).join(", ")], ["Weak against", (c.weakness || []).join(", ")],
      ["Summon", c.be_summoned ? c.summoned_mana : "--"], ["Convince", c.be_convinced ? c.convinced_mana : "--"],
      ["Paralysable", c.be_paralysed ? "yes" : "no"], ["Sees invisible", c.see_invisible ? "yes" : "no"], ["Loot", loot.join(", ")],
      ["Source", "TibiaData / Tibia.com library, " + new Date().toISOString().slice(0, 10)]]);
  }
  function factsWiki(rows) {
    return ['{| class="wikitable"'].concat(rows.filter(function (r) { return r[1] !== "" && r[1] != null; }).map(function (r) { return "|-\n! " + r[0] + "\n| " + wikiCell(r[1]); })).concat(["|}"]).join("\n");
  }

  var recordedSpells = null;   // vocations, damage types, cooldowns and icons of all spells, loaded once per visit
  function spellFacts() {
    if (!recordedSpells) recordedSpells = fetch(SITE.spells).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    recordedSpells.catch(function () { recordedSpells = null; });
    return recordedSpells;
  }
  function spellIcon(src) { return PICS ? PICS.external(src) : null; }
  function vocationNames(list) { return (list || []).slice().sort().map(function (v) { return vocationLabel(v.toLowerCase() + "s"); }); }
  /** A duration in seconds, in words: "30 sec", "10 min", "2 hr". */
  function duration(s) {
    return s == null ? null : LIB.duration(s).map(function (x) { return numbers({ style: "unit", unit: x[1], unitDisplay: "short" }).format(x[0]); }).join(" ");
  }
  function manaText(x) { return x.mana == null ? t("js.varies") : num(x.mana); }
  function groupNames(x) { return x.groups.map(function (g) { return t({ attack: "js.groupAttack", healing: "js.groupHealing", support: "js.groupSupport" }[g]); }).join(", "); }
  function premiumText(x) { return x.premium == null ? null : yesNo(x.premium); }
  // The vocation comes first: a player looks for the spells of a character. The choices are kept in the address (?voc=Druid&level=80).
  V.spells = function (p, ctx) {
    ctx.title(t("js.toolSpells"));
    return ctx.load("spells", [], function (r) {
      var box = h("div", null, loading());
      spellFacts().then(function (d) { return d; }, function () { return null; }).then(function (d) {
        if (ctx.signal.aborted) return;
        var facts = Object.create(null), known = !!d;
        var c = { voc: known && VOCATIONS.indexOf(p.query.get("voc")) >= 0 ? p.query.get("voc") : "", level: LIB.levelOf(p.query.get("level")), group: "", type: "" };
        (d ? d.spells : []).forEach(function (x) { facts[x.id] = x; });
        var list = (r.data.spells.spell_list || []).map(function (x) { return LIB.spell(x, facts[x.spell_id]); });
        function changed() {
          var q = new URLSearchParams();
          ["voc", "level"].forEach(function (k) { if (c[k]) q.set(k, c[k]); });
          history.replaceState(history.state, "", route("spells") + (q.toString() ? "?" + q : ""));
          apply();
        }
        function apply() {
          tbl.setFilter(c.voc || c.level || c.group || c.type ? function (x) { return LIB.spells([x], c).length > 0; } : null);
          if (choose) choose.querySelectorAll("button").forEach(function (b) { b.setAttribute("aria-pressed", b.getAttribute("data-voc") === c.voc ? "true" : "false"); });
        }
        var choose = known ? h("div", { class: "voc-choice" }, h("h3", { id: "voc-choice", text: t("js.chooseVocation") }), h("div", { class: "chips", role: "group", "aria-labelledby": "voc-choice" }, VOCATIONS.concat("").map(function (v) {
          return h("button", { type: "button", class: "chip", "data-voc": v, onclick: function () { c.voc = v; changed(); } }, v && PICS ? PICS.vocation(v) : null, h("span", { text: v ? vocationLabel(v.toLowerCase() + "s") : t("js.voc.all") }));
        }))) : null;
        var tbl = table({ caption: t("js.toolSpells"), sort: "level", filterPlaceholder: t("js.spellSearch"), filterText: p.query.get("q"), nothing: function (text) { return elsewhere(text, ["spell", "item"]); }, columns: [
          { key: "name", label: t("js.spell"), type: "text", phone: "main", render: function (x) { return withPic(known ? spellIcon(x.image) : null, x.page ? link("spell/" + x.id, x.name) : h("span", { text: x.name })); } },
          { key: "formula", label: t("js.formula"), phone: "sub", render: function (x) { return h("code", { lang: "la", text: x.formula }); } },
          known ? { key: "vocations", label: t("js.vocation"), type: "text", phone: "sub", get: function (x) { return x.vocations.length === VOCATIONS.length ? t("js.voc.all") : vocationNames(x.vocations).join(", "); } } : null,
          { key: "level", label: t("js.level"), num: true, phone: "side label" }, { key: "mana", label: t("js.mana"), num: true, phone: "sub label", render: manaText },
          known ? { key: "cooldown", label: t("js.cooldownShort"), num: true, phone: "sub label", render: function (x) { return duration(x.cooldown); } } : null,
          known ? { key: "damage", label: t("js.damageType"), type: "text", get: function (x) { return x.damage ? element(x.damage) : null; }, render: function (x) { return x.damage ? elements([x.damage]) : null; } } : null,
          { key: "group", label: t("js.group"), get: groupNames },
          { key: "price", label: t("js.price"), num: true, render: function (x) { return x.price == null ? null : x.price ? num(x.price) : t("js.noCost"); } },
          { key: "premium", label: t("js.premium"), get: premiumText }].filter(Boolean), rows: list, pageSize: phone() ? 20 : 250,
          controls: h("div", { class: "controls" }, levelField(t("js.spellLevel"), c.level, function (n) { c.level = n; changed(); }),
            selectField(t("js.group"), [["", t("js.allGroups")], ["attack", t("js.groupAttack")], ["healing", t("js.groupHealing")], ["support", t("js.groupSupport")]], "", function (v) { c.group = v; apply(); }),
            selectField(t("js.type"), [["", t("js.allTypes")], ["instant", t("js.instant")], ["rune", t("js.rune")]].concat(known ? [["premium", t("js.premium")], ["free", t("js.freeAccount")]] : []), "", function (v) { c.type = v; apply(); })) });
        apply();
        box.textContent = "";
        append(box, [choose, tbl, h("p", { class: "field-hint", text: t("js.spellNoLevel") }), known ? h("p", { class: "field-hint", text: t("js.spellsRecorded", { date: fmtDate(d.recorded) }) }) : null]);
        ctx.settled();
      });
      return [h("h2", { class: "view-title", text: t("js.toolSpells") }), h("p", { class: "muted", text: t("js.formulaNote") }), box, sourceLine(r)];
    });
  };

  function spellVocations(list) {
    return list && list.length ? h("span", { class: "trk-killers" }, list.slice().sort().map(function (v) { return withPic(PICS ? PICS.vocation(v) : null, vocationLabel(v.toLowerCase() + "s")); })) : null;
  }
  // The page of a spell shows the live answer; what that answer lacks or contradicts (a second group, a level of 0) follows the same
  // rule as the list (LIB.spell).
  V.spell = function (p, ctx) {
    ctx.title(t("js.spell"));
    ctx.afterError = function (e) { return e.kind === "notfound" ? [elsewhere(p.id, ["spell"]), h("p", null, link("spells", t("js.allSpells"), { class: "btn btn-small" }))] : null; };
    return ctx.load("spell", [p.id], function (r) {
      var s = r.data.spell, i = s.spell_information || {}, rune = s.rune_information || {}, box = h("div", null, loading());
      ctx.title(s.name);
      if (s.has_spell_information) spellFacts().then(function (d) { return d.spells.filter(function (x) { return x.id === p.id; })[0]; }, function () { return null; }).then(function (fact) {
        if (ctx.signal.aborted) return;
        var x = LIB.spell(Object.assign({ spell_id: p.id, name: s.name }, i, { mana: fact && fact.mana == null ? -1 : i.mana }), Object.assign({}, fact || {}, { premium: i.premium_only }));
        box.textContent = "";
        append(box, [dl([
          [t("js.formula"), i.formula ? h("code", { lang: "la", text: i.formula }) : null], [t("js.vocation"), spellVocations(i.vocation)],
          [t("js.type"), x.rune ? t("js.rune") : t("js.instant")], [t("js.damageType"), i.damage_type ? element(i.damage_type) : null], [t("js.group"), groupNames(x)],
          [t("js.level"), num(x.level)], [t("js.mana"), manaText(x)], [t("js.soul"), i.soul_points ? num(i.soul_points) : null], [t("js.amount"), i.amount ? num(i.amount) : null],
          [t("js.price"), x.price == null ? "–" : x.price ? t("js.gold", { n: num(x.price) }) : t("js.noCost")], [t("js.city"), (i.city || []).join ? (i.city || []).join(", ") : i.city],
          [t("js.cooldown"), duration(i.cooldown_alone)], [t("js.groupCooldown"), i.cooldown_group ? duration(i.cooldown_group) : null],
          [t("js.premium"), premiumText(x)]]), x.level == null ? h("p", { class: "field-hint", text: t("js.spellNoLevel") }) : null]);
        ctx.settled();
      });
      else box.textContent = "";
      var parts = [h("p", { class: "cross-link" }, link("spells", [icon("arrow-left"), " ", t("js.allSpells")])),
        h("div", { class: "view-head" }, h("div", { class: "with-logo" }, spellIcon(s.image_url), h("h2", { class: "view-title", text: s.name })),
        h("div", { class: "head-actions" }, i.formula ? copyButton(i.formula, t("js.copyFormula")) : null, sharePage("spells", p.id)))];
      if (s.description) parts.push(h("p", { lang: "en" }, libraryText(s.description)));
      if (s.has_spell_information) parts.push(section(t("js.spellInfo"), box));
      if (s.has_rune_information) parts.push(section(t("js.runeInfo"), dl([[t("js.vocation"), spellVocations(rune.vocation)],
        [t("js.damageType"), rune.damage_type ? element(rune.damage_type) : null], [t("js.level"), num(rune.level)], [t("js.magicLevel"), num(rune.magic_level)]])));
      parts.push(sourceLine(r));
      return parts;
    });
  };

  V.bosses = function (p, ctx) {
    ctx.title(t("js.toolBosses"));
    return ctx.load("boostablebosses", [], function (r) {
      var b = r.data.boostable_bosses;
      return [h("h2", { class: "view-title", text: t("js.toolBosses") }), h("p", { class: "muted", text: t("js.bossesNote") }),
        h("div", { class: "finder-today" }, boostedCard("boss", b.boosted),
          tracked() ? h("p", { class: "cross-link" }, h("a", { href: TFTracker.links.boosted("boss") }, t("js.boostedHistory"), " ", icon("arrow-right"))) : null),
        bossGrid(b.boostable_boss_list || [], (p.query.get("q") || "").trim().slice(0, 60)),
        sourceLine(r)];
    });
  };

  V.fansites = function (p, ctx) {
    ctx.title(t("js.toolFansites"));
    return ctx.load("fansites", [], function (r) {
      var f = r.data.fansites;
      function cards(list) {
        return h("ul", { class: "fansite-grid" }, (list || []).map(function (x) {
          var types = Object.keys(x.content_type || {}).filter(function (k) { return x.content_type[k]; }).map(function (k) { return t("js.content." + k); });
          var social = Object.keys(x.social_media || {}).filter(function (k) { return x.social_media[k]; });
          return h("li", { class: "fansite" }, img(x.logo_url, "", "fansite-logo"),
            h("h3", null, /^https?:\/\//.test(x.homepage) ? ext(x.homepage, x.name) : x.name),
            dl([[t("js.contact"), x.contact ? ext("https://www.tibia.com/community/?name=" + encodeURIComponent(x.contact).replace(/%20/g, "+"), x.contact) : null], [t("js.contentTypes"), types.join(", ")], [t("js.languages"), (x.languages || []).join(", ").toUpperCase()],
              [t("js.specials"), (x.specials || []).map(function (s) { return String(s).replace(/\.\s*$/, ""); }).join(", ")], [t("js.socialMedia"), social.join(", ")], [t("js.fansiteItem"), yesNo(x.fansite_item)]]));
        }));
      }
      return [h("h2", { class: "view-title", text: t("js.toolFansites") }), h("p", { class: "muted", text: t("js.fansitesNote") }),
        section(t("js.promoted", { n: num((f.promoted || []).length) }), cards(f.promoted)),
        section(t("js.supported", { n: num((f.supported || []).length) }), cards(f.supported)),
        sourceLine(r)];
    });
  };

  // Tibia.com's lists cut the messages of its ticker, often in the middle of a word: they end at the last whole word here, and lead to the full text.
  function isCut(n) { return n.type === "ticker" && /\.\.\.$/.test(n.news || ""); }
  function headlineOf(n) { return isCut(n) ? tidy(n.news).replace(/\s*\S*\.\.\.$/, " …") : SAN.text(tidy(n.news)); }

  function newsList(items, compact) {
    return h("ul", { class: "news-list" + (compact ? " compact" : "") }, items.map(function (n) {
      var isTicker = n.type === "ticker";
      var headline = headlineOf(n);
      return h("li", { class: "news-item news-" + (n.category || "other") },
        h("p", { class: "news-meta" }, h("time", { datetime: n.date, text: fmtDate(n.date) }), " · ", h("span", { text: t("js.cat." + (n.category || "other")) }), isTicker ? " · " + t("js.ticker") : ""),
        isTicker ? h("p", { class: "news-ticker", lang: "en", text: headline }) :
          h("h3", { class: "news-title", lang: "en" }, link("news/" + n.id, headline, { href: (TF.site.paths && TF.site.paths.tibiaHash || "") + route("news/" + n.id) })),
        h("p", { class: "news-links" }, isTicker && !isCut(n) ? null : link("news/" + n.id, t("js.read"), { href: (TF.site.paths && TF.site.paths.tibiaHash || "") + route("news/" + n.id), "aria-label": t("js.readNamed", { title: headline }) })));
    }));
  }

  V.news = function (p, ctx) {
    ctx.title(t("js.toolNews"));
    return ctx.load("news", [], function (r) {
      var items = r.data.news || [];
      var ticker = h("div", null, loading());
      API.get("newsticker", [], { signal: ctx.signal }).then(function (tr) {
        ticker.textContent = "";
        ticker.appendChild((tr.data.news || []).length ? newsList(tr.data.news.slice(0, 12), true) : empty());
      }, function (e) { if (e.kind !== "aborted") { ticker.textContent = ""; ticker.appendChild(errorBox(e)); } });
      return [h("h2", { class: "view-title", text: t("js.toolNews") }),
        h("p", null, link("news/archive/90", t("js.toolArchive"), { class: "btn btn-small" })),
        section(t("js.latestNews"), items.length ? newsList(items) : empty(t("js.noNews"))),
        section(t("js.newsTicker"), ticker),
        sourceLine(r)];
    });
  };

  V["news-archive"] = function (p, ctx) {
    var days = Math.max(1, parseInt(p.days, 10) || 90);
    ctx.title(t("js.toolArchive"));
    var controls = h("div", { class: "controls" }, selectField(t("js.period"), [[30, t("js.days", { n: 30 })], [90, t("js.days", { n: 90 })], [180, t("js.days", { n: 180 })], [365, t("js.days", { n: 365 })]],
      days, function (d) { location.hash = route("news/archive/" + d); }));
    return ctx.load("newsarchive", [days], function (r) {
      var items = r.data.news || [];
      var tbl = table({ caption: t("js.toolArchive"), sort: "date", sortDir: -1, columns: [
        { key: "date", label: t("js.date"), type: "date", render: function (n) { return h("time", { datetime: n.date, text: fmtDate(n.date) }); } },
        { key: "category", label: t("js.category"), get: function (n) { return t("js.cat." + (n.category || "other")); } },
        { key: "type", label: t("js.type"), get: function (n) { return t("js.newsType." + (n.type || "news")); } },
        { key: "news", label: t("js.headline"), render: function (n) { return n.type === "ticker" && !isCut(n) ? h("span", { lang: "en", text: headlineOf(n) }) : link("news/" + n.id, headlineOf(n), { lang: "en" }); } }], rows: items, pageSize: 100 });
      return [h("h2", { class: "view-title", text: t("js.toolArchive") }), controls, tbl, sourceLine(r)];
    }, controls);
  };

  V["news-article"] = function (p, ctx) {
    ctx.title(t("js.toolNews"));
    return ctx.load("newsarticle", [p.id], function (r) {
      var n = r.data.news, title = SAN.text(tidy(n.title));   // "Demon&#39;s Lullaby"
      ctx.title(title || t(n.type === "ticker" ? "js.newsType.ticker" : "js.toolNews"));
      var body = h("div", { class: "article-body", lang: "en" });
      body.appendChild(SAN.fragment(tidy(n.content_html || ""), document));
      if (!body.textContent.trim() && n.content) body.appendChild(h("p", { class: "pre", text: tidy(n.content) }));
      body.querySelectorAll("a").forEach(function (a) { if (!a.textContent.trim() && !a.querySelector("img[alt]:not([alt=''])")) a.setAttribute("aria-label", a.hostname.replace(/^www\./, "") + " " + t("js.newTab")); });
      return [h("article", { class: "article" },
        h("p", { class: "news-meta" }, h("time", { datetime: n.date, text: fmtDate(n.date) }), " · ", t("js.cat." + (n.category || "other"))),
        title ? h("h2", { class: "view-title", lang: "en", text: title }) : h("h2", { class: "view-title", text: t(n.type === "ticker" ? "js.newsType.ticker" : "js.toolNews") }), body,
        h("p", null, link("news", t("js.allNews"), { class: "btn btn-small btn-quiet" }))),
        sourceLine(r)];
    });
  };

  // ---------------------------------------------------------------- router
  var routes = (SITE.dataRoutes || []).map(function (rt) {
    var names = [];
    var rx = rt.pattern === "" ? /^$/ : new RegExp("^" + rt.pattern.split("/").map(function (seg) {
      if (seg.charAt(0) === ":") { names.push(seg.slice(1)); return "([^/]+)"; }
      return seg.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    }).join("/") + "/?$");
    return { id: rt.id, rx: rx, names: names };
  });
  // Fixed paths before patterns ("news/archive/90" is not the article "news/:id").
  routes.sort(function (a, b) { return a.names.length - b.names.length; });

  function match(hash) {
    // "creatures?weak=fire": what follows the path are a view's own choices. A "?" inside a name is always written as %3F.
    var full = hash.replace(/^#\/?/, ""), cut = full.indexOf("?"), path = cut < 0 ? full : full.slice(0, cut), query = new URLSearchParams(cut < 0 ? "" : full.slice(cut + 1));
    for (var i = 0; i < routes.length; i++) {
      var m = routes[i].rx.exec(path);
      if (!m) continue;
      var params = {};
      try { routes[i].names.forEach(function (n, j) { params[n] = decodeURIComponent(m[j + 1]); }); } catch (e) { return null; }
      params.query = query;
      return { id: routes[i].id, params: params };
    }
    return null;
  }

  var app = document.getElementById("app");
  var current = null;
  var siteTitle = document.title, baseTitle = t("js.hubTitle") + " – Tibia Foundry";

  // The menus and the section strip mark the item that stands for this data view: each link names its route ids in
  // data-route-link (registry.json menu "route" and "current"). The strip shows the row of the item's heading.
  function markRoute(id) {
    var row = null;
    document.querySelectorAll("a[data-route-link]").forEach(function (a) {
      var on = (" " + a.getAttribute("data-route-link") + " ").indexOf(" " + id + " ") >= 0;
      if (on) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
      if (on && !row && a.closest) row = a.closest(".section-sub");
    });
    if (window.TFNav) TFNav.markGroups();
    var nav = document.querySelector("[data-section-nav]");
    if (!nav) return;
    var key = row ? row.getAttribute("data-section-sub") : null;
    nav.querySelectorAll(".section-sub").forEach(function (r) { r.hidden = r !== row; });
    nav.querySelectorAll("[data-section-tab]").forEach(function (tab) {
      if (tab.getAttribute("data-section-tab") === key) tab.setAttribute("aria-current", "true"); else tab.removeAttribute("aria-current");
    });
  }

  /** An address without its world or town ("#/houses", "#/guilds/") opens the visitor's last world, not an error. */
  function completed(hash) {
    var path = hash.replace(/^#\/?/, "").replace(/\/+$/, ""), w = encodeURIComponent(lastWorld());
    var to = { guilds: "guilds/" + w, killstatistics: "killstatistics/" + w, houses: "houses/" + w + "/" + encodeURIComponent(SITE.defaultTown || "Thais"), highscores: "highscores/all/experience/all/1", "news/archive": "news/archive/90", world: "worlds", guild: "guilds/" + w, creature: "creatures", spell: "spells" }[path];
    if (!to && /^houses\/[^/]+$/.test(path)) to = path + "/" + encodeURIComponent(SITE.defaultTown || "Thais");
    var hs = /^highscores\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/.exec(path);
    if (!to && hs) to = "highscores/" + hs[1] + "/" + (hs[2] || "experience") + "/" + (hs[3] || "all") + "/1";
    return to ? "#/" + to : null;
  }

  // Back and Forward bring a view back as it was left: how far it was scrolled, and what its lists showed. Every entry of the
  // browser's history gets a number (history.state); what was on screen is kept under it until the page is closed.
  var left = {}, entry = null, entries = 0;
  if (app && "scrollRestoration" in history) history.scrollRestoration = "manual";
  function leave() {
    if (entry == null) return;
    left[entry] = { y: window.pageYOffset, lists: Array.prototype.map.call(app.querySelectorAll(".table-block"), function (el) { return el.listState ? el.listState() : null; }) };
  }
  function arrive() {
    var s = history.state && history.state.tfEntry, back = s != null && left[s] ? left[s] : null;
    entry = s != null ? s : Date.now() + "-" + (++entries);
    if (s == null) history.replaceState({ tfEntry: entry }, "");
    return back;
  }
  function putBack(back) {
    var lists = app.querySelectorAll(".table-block");
    if (lists.length === back.lists.length) back.lists.forEach(function (s, i) { if (s && lists[i].restoreList) lists[i].restoreList(s); });
    window.scrollTo(0, back.y);
  }

  function show() {
    var whole = completed(location.hash);
    if (whole) history.replaceState(history.state, "", location.pathname + location.search + whole);
    var back = arrive(), moved = show.focusNext;
    // Once a view is complete: back to where it was left, or the start of a new one (its heading, for the keyboard and screen readers).
    function settled() {
      if (back) { putBack(back); back = null; moved = false; return; }
      var title = app.querySelector("h2");
      if (moved && title && !busyField()) { title.setAttribute("tabindex", "-1"); title.focus({ preventScroll: true }); }
      moved = false;
    }
    if (current) current.abort();
    var controller = new AbortController();
    current = controller;
    var m = match(location.hash);
    var view = m && V[m.id];
    app.setAttribute("aria-busy", "true");
    var ctx = {
      signal: controller.signal,
      settled: settled,
      title: function (s) {
        document.title = s ? s + " – " + baseTitle : siteTitle;
        // Breadcrumb: Home › Tibia tools › <this view> (the hub itself ends at "Tibia tools").
        var cur = document.querySelector("[data-crumb-current]"), hub = document.querySelector("[data-crumb-hub]");
        if (cur && hub) {
          cur.textContent = s || "";
          cur.hidden = !s;
          var a = hub.querySelector("a");
          if (s) { hub.removeAttribute("aria-current"); a.setAttribute("href", "#/"); }
          else { hub.setAttribute("aria-current", "page"); a.removeAttribute("href"); }
        }
      },
      render: function (nodes) {
        if (controller.signal.aborted) return;
        app.textContent = "";
        append(app, nodes);
        app.removeAttribute("aria-busy");
      },
      load: function (endpoint, args, build, before) {
        ctx.render([before || null, loading()]);
        return API.get(endpoint, args, { signal: controller.signal }).then(function (result) {
          if (controller.signal.aborted) return;
          ctx.render(build(result));
          if (!app.querySelector(".loading")) settled();   // otherwise the view says so once its list is there (ctx.settled)
        }, function (error) {
          if (error.kind === "aborted" || controller.signal.aborted) return;
          ctx.render([before || null, h("h2", { class: "view-title", text: errorTitle(error) }), errorBox(error, show, true), ctx.afterError ? ctx.afterError(error) : null]);
          settled();
        });
      }
    };
    document.body.setAttribute("data-route", m ? m.id : "unknown");
    if (!view) {
      ctx.title(t("js.errNotFoundTitle"));
      ctx.render([h("h2", { class: "view-title", text: t("js.errNotFoundTitle") }), h("p", { text: t("js.unknownRoute") }), link("", t("js.hubTitle"), { class: "btn" })]);
      return;
    }
    markRoute(m.id);
    try { view(m.params, ctx); } catch (e) { ctx.render(errorBox({ kind: "malformed" }, show)); if (TF.dev) console.error(e); }
    if (!app.querySelector(".loading")) settled();   // a view without a request of its own
    show.focusNext = true;
  }

  if (app) {
    // tibia/?character=Name (search without JavaScript in the form, or shared links) opens the character view.
    var q = /[?&]character=([^&#]*)/.exec(location.search);
    if (q && !location.hash) {
      var nm = (new URLSearchParams(location.search).get("character") || "").trim();   // reads a stray "%" too, where decodeURIComponent throws
      if (nm) history.replaceState(history.state, "", location.pathname + route("character/" + nm));
    }
    window.addEventListener("hashchange", function () { leave(); window.scrollTo(0, 0); show(); });
    show();
  }

  // ---------------------------------------------------------------- home page: live news and boosted creatures
  function mountNews(el) {
    var list = el.querySelector("[data-news-list]"), status = el.querySelector("[data-news-status]"), refresh = el.querySelector("[data-news-refresh]");
    var controller = null;
    function load(force) {
      if (controller) controller.abort();
      controller = new AbortController();
      el.setAttribute("aria-busy", "true");
      if (force || !list.children.length) { list.textContent = ""; list.appendChild(loading(t("js.loadingNews"))); }
      API.get("news", [], { signal: controller.signal, force: !!force }).then(function (r) {
        list.textContent = "";
        var items = (r.data.news || []).slice(0, 6);
        list.appendChild(items.length ? newsList(items) : empty(t("js.noNews")));
        status.textContent = "";
        status.appendChild(sourceLine(r));
        el.removeAttribute("aria-busy");
      }, function (e) {
        if (e.kind === "aborted") return;
        list.textContent = "";
        list.appendChild(errorBox(e, function () { load(true); }));
        el.removeAttribute("aria-busy");
      });
    }
    if (refresh) refresh.addEventListener("click", function () { load(true); });
    load(false);
  }
  document.querySelectorAll("[data-live-news]").forEach(mountNews);
  document.querySelectorAll("[data-live-boosted], [data-today-strip]").forEach(function (el) { renderBoosted(el, null); });

  window.TFApp = { match: match, views: Object.keys(V), table: table };
})();
