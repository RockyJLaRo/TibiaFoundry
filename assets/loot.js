/*
 * Loot splitter: the Party Hunt Analyser text parser (pure, below) and the loot split page code (browser only, at the end).
 *
 * parseAnalyser(text) reads the text the Tibia client copies from the Party Hunt Analyser and returns
 *   { ok: true, lootType, session, members: [{ name, leader, loot, supplies, balance, damage, healing }] }
 * or { ok: false, error: "empty" | "noMembers" | "line" | "mismatch" | "duplicate", line?, text?, name? }.
 *
 * Line rules (after stripping BOM and CR, turning NBSP into spaces and trimming trailing spaces):
 *  - blank lines are ignored.
 *  - "Key: value" (a colon after a key without a colon) is a field. Before the first member it belongs to the header,
 *    afterwards to the current member. Unknown keys are ignored. Keys are case-insensitive.
 *  - any other line is a member name, with two exceptions that keep the solo Hunting Session Analyser's
 *    "Killed Monsters:" / "Looted Items:" lists from turning into members:
 *      * when the text indents anything, a member name must start in column 0 (indented non-field lines are ignored);
 *      * when nothing is indented (as in some guides' copies), a line like "12x dragon" is never a member name.
 *  - the header-only keys Session data, Session and Loot Type after a member has started are a "line" error: either a
 *    stray line before the header was read as a member (reported at that line, as the member has no fields yet) or a
 *    second session's header follows (reported at the header line).
 *  - the party totals read as a player under a stray line are a "line" error at that line: when members' fields are
 *    indented, a member whose fields are all flush left; and (3+ members, only when the header has no Balance) a member
 *    whose Loot, Supplies and Balance each equal the sum of all the other members.
 *  - zero-width characters are removed everywhere. A repeated numeric key in one member (or the header), an indented
 *    list line after a member has started, a second "(Leader)" and an empty name are "line" errors.
 *  - a trailing "(Leader)" on a name marks the leader and is removed from the name. Names compare case-insensitively.
 *  - numbers have at most 15 digits; Loot and Supplies are never negative (Balance may be).
 *  - member Loot, Supplies and Balance are required; Damage and Healing are null when absent. A bad number or a
 *    missing required field is a "line" error (the member's name line for a missing field).
 * Checks, in order: line errors, no members, duplicate names, member balance = loot - supplies, header Balance =
 * sum of member balances (only when the header has one). "line" numbers count the original text, 1-based.
 *
 * Pure: no DOM, no globals. Works in Node (module.exports) and the browser (window.TFLoot).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory();
  else root.TFLoot = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";

  var NUMBER = /^-?(?:\d{1,3}(?:,\d{3})+|\d+)$/;
  var FIELD = /^([^:]+):\s*(.*)$/;
  // Null-prototype maps, so a key such as "constructor" is never found on Object.prototype.
  function map(o) {
    var m = Object.create(null);
    for (var k in o) m[k] = o[k];
    return m;
  }
  var KEYS = map({ "loot": "loot", "supplies": "supplies", "balance": "balance", "damage": "damage", "healing": "healing" });
  var TYPES = map({ market: "market", npc: "npc", leader: "leader" });
  var HEADER_ONLY = map({ "session data": true, "session": true, "loot type": true });
  var INVISIBLE = /[\u200B-\u200D\u2060\uFEFF]/g; // zero-width and format characters, removed everywhere

  function fail(error, extra) {
    var r = { ok: false, error: error };
    for (var k in extra) r[k] = extra[k];
    return r;
  }

  function parseAnalyser(text) {
    var lines = String(text).replace(INVISIBLE, "").replace(/\r/g, "").replace(/[\u00A0\u202F]/g, " ").split("\n");
    var rows = [];
    var indented = false;
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i].replace(/\s+$/, "");
      var t = raw.trim();
      if (!t) continue;
      if (/^\s/.test(raw)) indented = true;
      rows.push({ n: i + 1, t: t, indent: /^\s/.test(raw) });
    }
    if (!rows.length) return fail("empty");

    var header = Object.create(null);
    var headerSet = Object.create(null);
    var members = [];
    var cur = null;
    var leaders = 0;
    var pending = null; // first repeated key / second leader; reported after the duplicate-name check, so a text pasted twice says "duplicate"
    for (var j = 0; j < rows.length; j++) {
      var row = rows[j];
      var f = FIELD.exec(row.t);
      if (f) {
        var key = KEYS[f[1].trim().toLowerCase()];
        var val = f[2].trim();
        var lower = f[1].trim().toLowerCase();
        if (cur) {
          cur.fields++;
          if (row.indent) cur.indented++;
        }
        if (key === undefined) {
          if (!cur) header[lower] = val;
          else if (HEADER_ONLY[lower]) {
            // A stray line before the header (a member without fields yet) would otherwise take the party totals.
            var stray = Object.keys(cur.set).length === 0;
            pending = pending || fail("line", stray ? { line: cur.n, text: cur.t } : { line: row.n, text: row.t });
          }
          continue;
        }
        // At most 15 digits (exact in a double); Loot and Supplies are never negative.
        var bad = !NUMBER.test(val) || val.replace(/\D/g, "").length > 15 ||
          ((key === "loot" || key === "supplies") && val.charAt(0) === "-");
        if (bad) {
          if (cur || key === "balance") return fail("line", { line: row.n, text: row.t });
          continue; // header Loot/Supplies/Damage/Healing are not used
        }
        var set = cur ? cur.set : headerSet;
        if (set[key]) {
          pending = pending || fail("line", { line: row.n, text: row.t }); // repeated key
          continue;
        }
        set[key] = true;
        var num = parseInt(val.replace(/,/g, ""), 10);
        if (cur) cur[key] = num;
        else header[key] = num;
        continue;
      }
      if (indented ? row.indent : /^\d+x\s/.test(row.t)) {
        // item / monster list line of a solo analyser; a party text has none once a member has started
        if (cur) return fail("line", { line: row.n, text: row.t });
        continue;
      }
      var leader = /\s*\(leader\)$/i.test(row.t);
      var name = row.t.replace(/\s*\(leader\)$/i, "").trim();
      if (!name) return fail("line", { line: row.n, text: row.t });
      if (leader && ++leaders > 1) pending = pending || fail("line", { line: row.n, text: row.t });
      cur = { name: name, leader: leader, set: Object.create(null), loot: null, supplies: null, balance: null,
        damage: null, healing: null, n: row.n, t: row.t, fields: 0, indented: 0 };
      members.push(cur);
    }

    if (!members.length) return fail("noMembers");
    var i2, mem;
    var seen = Object.create(null);
    for (i2 = 0; i2 < members.length; i2++) {
      mem = members[i2];
      var lowered = mem.name.toLowerCase(); // Tibia names are case-insensitive
      if (seen[lowered]) return fail("duplicate", { name: mem.name });
      seen[lowered] = true;
    }
    if (pending) return pending;
    for (i2 = 0; i2 < members.length; i2++) {
      mem = members[i2];
      if (mem.loot === null || mem.supplies === null || mem.balance === null) return fail("line", { line: mem.n, text: mem.t });
    }
    // Where members' fields are indented, a member whose fields are all flush left is the header under a stray line.
    var anyIndented = members.some(function (x) { return x.indented > 0; });
    for (i2 = 0; i2 < members.length && anyIndented; i2++) {
      mem = members[i2];
      if (mem.fields > 0 && mem.indented === 0) return fail("line", { line: mem.n, text: mem.t });
    }
    var sum = 0, sumLoot = 0, sumSupplies = 0;
    for (i2 = 0; i2 < members.length; i2++) {
      mem = members[i2];
      if (mem.balance !== mem.loot - mem.supplies) return fail("mismatch", { name: mem.name });
      sum += mem.balance; sumLoot += mem.loot; sumSupplies += mem.supplies;
    }
    // Without a header Balance, a member whose Loot, Supplies and Balance each equal the sum of at least 2 other members is
    // the party totals read as a player (a stray line above the header's numbers). With one, such a member is a real player.
    for (i2 = 0; i2 < members.length && members.length >= 3 && typeof header.balance !== "number"; i2++) {
      mem = members[i2];
      if (sumLoot - mem.loot === mem.loot && sumSupplies - mem.supplies === mem.supplies && sum - mem.balance === mem.balance)
        return fail("line", { line: mem.n, text: mem.t });
    }
    if (typeof header.balance === "number" && header.balance !== sum) return fail("mismatch");

    return {
      ok: true,
      lootType: TYPES[(header["loot type"] || "").toLowerCase()] || null,
      session: header["session"] || null,
      members: members.map(function (x) {
        return { name: x.name, leader: x.leader, loot: x.loot, supplies: x.supplies, balance: x.balance,
          damage: x.damage, healing: x.healing };
      }),
    };
  }

  return { parseAnalyser: parseAnalyser };
});

/*
 * Loot split page (calculators/loot-split/, src/templates/calc-loot.html; browser only, inert in Node and on other pages).
 *
 * Split reads the pasted text with parseAnalyser and fills the player table (name, leader mark, loot, supplies, balance,
 * an Extra Costs field, Remove); Add Player takes a name and a balance (a loss as a negative number). Every change of the
 * player list or of an Extra Costs field (on change, not per keystroke) recomputes the split: the balances minus the
 * extra costs go to TFFormulas.FORMULAS.lootSplit, whose transfers are checked against its final amounts before anything
 * is shown. The no-totals warning, the totals, the leftover note and the check line sit in the one polite live region; the
 * per-player table and the transfer lines ("transfer <amount> to <Name>", amount as plain digits, the name as written)
 * follow it. Copy All copies one "<Payer>: transfer <amount> to <Name>" line per transfer; each line's own Copy the bare
 * command.
 * Copy never copies a result the visitor has not seen: the press on a Copy button blurs a pending Extra Costs field, whose
 * change recomputes before the click. When that commit changes the result in any way, the click copies nothing (it is
 * cancelled before site.js's copy handler) and a short note says the amounts changed and to press Copy again. Otherwise the
 * click copies the pressed button's own command (the transfer lines are updated in place; site.js reads data-copy).
 * Editing the pasted text hides the results (and their Copy buttons) until Split is pressed again.
 * Numbers are read and written in the page language. The page writes nothing to the address bar, storage or analytics.
 */
(function () {
  "use strict";
  if (typeof document === "undefined") return;
  var root = document.querySelector("[data-loot]");
  var L = typeof window !== "undefined" && window.TFLoot, F = window.TFFormulas, TF = window.TF;
  if (!root || !L || !F || !TF) return;
  var lang = (window.TF_I18N && window.TF_I18N.lang) || TF.lang || "en";
  var MINUS = /^[-\u2212]\s*/;
  var INVISIBLE = /[\u200b-\u200d\u2060\ufeff]/g;

  function $(sel) { return root.querySelector(sel); }
  function t(key, vars) { return TF.t(key, vars); }
  function num(v) { return F.formatNumber(v, lang); }
  function el(tag, attrs, children) {
    var e = document.createElement(tag);
    Object.keys(attrs || {}).forEach(function (k) {
      if (k === "text") e.textContent = attrs[k];
      else if (attrs[k] !== null && attrs[k] !== undefined && attrs[k] !== false) e.setAttribute(k, attrs[k] === true ? "" : attrs[k]);
    });
    (children || []).forEach(function (c) { if (c) e.appendChild(typeof c === "string" ? document.createTextNode(c) : c); });
    return e;
  }
  function icon(name) {
    var svg = document.createElementNS("http://www.w3.org/2000/svg", "svg");
    svg.setAttribute("class", "ic");
    svg.setAttribute("aria-hidden", "true");
    var use = document.createElementNS("http://www.w3.org/2000/svg", "use");
    use.setAttribute("href", "#i-" + name);
    svg.appendChild(use);
    return svg;
  }
  function setText(node, text) { if (node.textContent !== text) node.textContent = text; }
  function show(node, on) { node.hidden = !on; }

  var text = $("[data-loot-text]"), errorBox = $("[data-loot-error]");
  var rowsBody = $("[data-loot-rows]"), tableWrap = $("[data-loot-table]"), empty = $("[data-loot-empty]"), extraHint = $("[data-loot-extra-hint]");
  var addName = $("[data-add-name]"), addBalance = $("[data-add-balance]"), addError = $("[data-add-error]");
  var calcError = $("[data-loot-calc-error]"), waiting = $("[data-loot-waiting]"), results = $("[data-loot-results]"), detail = $("[data-loot-detail]");
  var totalOut = $('[data-loot-out="total"]'), shareOut = $('[data-loot-out="share"]'), leftoverOut = $('[data-loot-out="leftover"]');
  var checkText = $("[data-loot-check-text]"), resultRows = $("[data-loot-result-rows]"), transfers = $("[data-loot-transfers]");
  var none = $("[data-loot-none]"), transfersHint = $("[data-loot-transfers-hint]"), copyAll = $("[data-copy-all]");
  var noteTotals = $('[data-loot-note="totals"]'), noteMinimal = $('[data-loot-note="minimal"]'), staleNote = $("[data-loot-stale]");
  var headers = {
    loot: t("calc.loot.col.loot"), supplies: t("calc.loot.col.supplies"), balance: t("calc.loot.col.balance"), extra: t("calc.loot.col.extra"),
    adjusted: t("calc.loot.col.adjusted"), change: t("calc.loot.col.change"), final: t("calc.loot.col.final")
  };

  // players: { name, leader, loot, supplies, balance, manual, extraText, extra, extraError }
  var players = [], noTotals = false, uid = 0;
  var splitText = "", stale = false; // the text last read by Split; stale: the text was edited since
  var pressed = null;                // { changed }: a press on a Copy button is in progress; changed: it committed an edit that changed the result
  var blockClick = false;            // cancel the click of the current input event (its press changed the result)
  var resultSig = "";                // everything the results show, to tell whether a commit changed them
  var changedNote = $("[data-loot-changed]");

  // ------------------------------------------------------------------ paste and parse
  function parseError(r) {
    var parts = [], session = false;
    if (r.error === "empty") parts.push(t("calc.loot.error.empty"));
    else if (r.error === "noMembers") parts.push(t("calc.loot.error.noMembers"));
    else if (r.error === "duplicate") { parts.push(t("calc.loot.error.duplicate", { name: r.name })); session = true; }
    else if (r.error === "mismatch") parts.push(r.name ? t("calc.loot.error.mismatch", { name: r.name }) : t("calc.loot.error.mismatchTotal"));
    else {
      parts.push(t("calc.loot.error.line"));
      if (r.line) parts.push({ line: t("calc.loot.error.lineAt", { line: String(r.line), text: r.text || "" }) });
      session = /^session data\b/i.test(r.text || "");
    }
    if (session) parts.push(t("calc.loot.error.oneSession"));
    return parts;
  }

  function showError(parts) {
    errorBox.textContent = "";
    if (!parts) {
      show(errorBox, false);
      text.removeAttribute("aria-invalid");
      return;
    }
    // The message, then the line it could not read (as code) and the one-session hint, each on its own line.
    parts.forEach(function (p, i) {
      if (i) errorBox.appendChild(document.createTextNode(" "));
      errorBox.appendChild(p.line ? el("code", { class: "loot-error-line", text: p.line }) : el("span", { class: "loot-error-part", text: p }));
    });
    show(errorBox, true);
    text.setAttribute("aria-invalid", "true");
    TF.announce(parts.map(function (p) { return p.line || p; }).join(" "));
  }

  // The party totals are a "Balance:" line of the header: a text with no more Balance lines than members has none.
  function hasPartyTotals(value, members) {
    var count = String(value).replace(INVISIBLE, "").split(/\r?\n/).filter(function (l) { return /^\s*balance\s*:/i.test(l); }).length;
    return count > members;
  }

  function split() {
    var value = text.value, r = L.parseAnalyser(value);
    splitText = value;
    stale = false;
    clearAddError();
    if (!r.ok) {
      players = [];
      noTotals = false;
      showError(parseError(r));
    } else {
      showError(null);
      noTotals = !hasPartyTotals(value, r.members.length);
      players = r.members.map(function (m) {
        return { id: ++uid, name: m.name, leader: m.leader, loot: m.loot, supplies: m.supplies, balance: m.balance, manual: false, extraText: "", extra: 0, extraError: null };
      });
    }
    show(changedNote, false);
    renderPlayers();
    compute();
  }

  function clearAll() {
    text.value = "";
    splitText = "";
    stale = false;
    players = [];
    noTotals = false;
    showError(null);
    clearAddError();
    addName.value = "";
    addBalance.value = "";
    show(changedNote, false);
    renderPlayers();
    compute();
    text.focus();
  }

  // ------------------------------------------------------------------ player table
  function cell(label, value, cls) {
    return el("td", { class: cls || "num", "data-label": label }, [value === null ? el("span", { class: "loot-na", "aria-hidden": "true", text: "\u2013" }) : num(value)]);
  }

  function readExtra(p) {
    var s = String(p.extraText || "").trim();
    p.extra = 0;
    p.extraError = null;
    if (s === "") return;
    var r = F.parseNumber(s, lang, { integer: true });
    if (r.error) p.extraError = t(r.error === "integer" ? "calc.error.integer" : r.error === "range" ? "calc.error.range" : "calc.error.format");
    else p.extra = r.value;
  }

  function renderPlayers() {
    rowsBody.textContent = "";
    players.forEach(function (p) {
      var errId = "loot-extra-error-" + p.id, echoId = "loot-extra-echo-" + p.id;
      var input = el("input", { class: "input loot-extra", "data-extra": true, inputmode: "text", spellcheck: "false", autocomplete: "off", enterkeyhint: "done",
        "aria-label": t("calc.loot.extraLabel", { name: p.name }), "aria-describedby": echoId + " " + errId });
      input.value = p.extraText;
      var echo = el("p", { class: "echo", id: echoId, "data-extra-echo": true });
      var err = el("p", { class: "field-error", id: errId, "data-extra-error": true });
      var tags = [];
      if (p.leader) tags.push(el("span", { class: "loot-tag", text: t("calc.loot.leader") }));
      if (p.manual) tags.push(el("span", { class: "loot-tag loot-tag-quiet", text: t("calc.loot.manual") }));
      var remove = el("button", { type: "button", class: "btn btn-quiet loot-remove", "data-remove": true, "aria-label": t("calc.loot.removeLabel", { name: p.name }) },
        [icon("x"), el("span", { text: t("calc.loot.remove") })]);
      var tr = el("tr", { "data-player": p.name }, [
        el("th", { scope: "row" }, [el("span", { class: "loot-name", text: p.name })].concat(tags)),
        cell(headers.loot, p.loot), cell(headers.supplies, p.supplies), cell(headers.balance, p.balance),
        el("td", { class: "loot-extra-cell", "data-label": headers.extra }, [el("div", { class: "loot-extra-field" }, [input, echo, err])]),
        el("td", { class: "loot-actions" }, [remove])
      ]);
      tr._player = p;
      rowsBody.appendChild(tr);
      showExtra(tr, p);
    });
    show(tableWrap, players.length > 0);
    show(extraHint, players.length > 0);
    show(empty, players.length === 0);
  }

  function showExtra(tr, p) {
    var input = tr.querySelector("[data-extra]"), echo = tr.querySelector("[data-extra-echo]"), err = tr.querySelector("[data-extra-error]");
    setText(err, p.extraError || "");
    setText(echo, !p.extraError && p.extra > 0 ? t("calc.readAs", { value: num(p.extra) }) : "");
    if (p.extraError) input.setAttribute("aria-invalid", "true"); else input.removeAttribute("aria-invalid");
  }

  function rowOf(node) { var tr = node.closest && node.closest("tr[data-player]"); return tr && tr._player ? tr : null; }

  function remove(tr) {
    var p = tr._player, i = players.indexOf(p);
    if (i < 0) return;
    players.splice(i, 1);
    renderPlayers();
    compute();
    TF.announce(t("calc.loot.removed", { name: p.name }));
    var next = rowsBody.querySelectorAll("[data-remove]")[Math.min(i, players.length - 1)];
    (next || addName).focus();
  }

  // ------------------------------------------------------------------ add a player by hand
  function clearAddError() {
    addError.textContent = "";
    addName.removeAttribute("aria-invalid");
    addBalance.removeAttribute("aria-invalid");
  }
  function addFail(field, message) {
    addError.textContent = message;
    field.setAttribute("aria-invalid", "true");
    field.focus();
  }
  function add() {
    clearAddError();
    var name = addName.value.replace(INVISIBLE, "").replace(/\s+/g, " ").trim();
    if (!name) return addFail(addName, t("calc.loot.error.nameEmpty"));
    var lower = name.toLowerCase();
    if (players.some(function (p) { return p.name.toLowerCase() === lower; })) return addFail(addName, t("calc.loot.error.nameTaken"));
    var raw = addBalance.value.trim(), negative = MINUS.test(raw), rest = raw.replace(MINUS, "");
    var r = rest === "" ? { error: "empty" } : F.parseNumber(rest, lang, { integer: true });
    if (r.error) return addFail(addBalance, t(r.error === "empty" ? "calc.error.empty" : r.error === "integer" ? "calc.error.integer" : r.error === "range" ? "calc.error.range" : "calc.error.format"));
    var balance = negative && r.value ? -r.value : r.value;
    players.push({ id: ++uid, name: name, leader: false, loot: null, supplies: null, balance: balance, manual: true, extraText: "", extra: 0, extraError: null });
    addName.value = "";
    addBalance.value = "";
    renderPlayers();
    compute();
    TF.announce(t("calc.loot.added", { name: name }));
    addName.focus();
  }

  // ------------------------------------------------------------------ the split
  function fail(key) {
    setText(calcError, key ? t(key) : "");
    show(calcError, !!key);
  }

  function compute() {
    var problem = null, out = null, balances = players.map(function (p) { return p.balance - p.extra; });
    var waitSplit = stale && players.length > 0; // the players shown come from a text that has been edited since
    show(staleNote, waitSplit);
    if (waitSplit) problem = "";
    else if (!players.length) problem = "";
    else if (players.some(function (p) { return p.extraError; })) problem = "calc.loot.error.fix";
    else if (players.length < 2) problem = "calc.loot.error.fewPlayers";
    else if (!balances.every(Number.isSafeInteger)) problem = "calc.loot.error.tooLarge";
    else {
      try { out = F.FORMULAS.lootSplit({ balances: balances }); } catch (e) { problem = e instanceof RangeError ? "calc.loot.error.tooLarge" : "calc.error.failed"; }
      // Settlement check: the transfers take every balance exactly to its final amount, and the changes add up to 0.
      if (out) {
        var after = balances.slice(), sum = 0;
        out.transfers.forEach(function (x) { after[x[0]] -= x[2]; after[x[1]] += x[2]; });
        after.forEach(function (v, i) { sum += out.final[i] - balances[i]; });
        if (sum !== 0 || after.some(function (v, i) { return v !== out.final[i]; })) { out = null; problem = "calc.error.failed"; }
      }
    }
    fail(problem || null);
    show(waiting, !out && !problem && !waitSplit);
    show(noteTotals, !!out && noTotals);
    show(results, !!out);
    show(detail, !!out);
    resultSig = out ? JSON.stringify([out.total, out.share, out.leftover, out.final, out.transfers, out.minimal, noTotals, players.map(function (p) { return p.name; })])
      : "-" + (problem || "") + (waitSplit ? "stale" : "");
    if (!out) return;
    if (!errorBox.hidden) showError(null); // a parse error from before players were added by hand no longer applies

    setText(totalOut, num(out.total)); totalOut.setAttribute("data-value", String(out.total));
    setText(shareOut, num(out.share)); shareOut.setAttribute("data-value", String(out.share));
    if (out.leftover > 0) {
      setText(leftoverOut, t("calc.loot.leftover", { n: num(out.leftover) }));
      leftoverOut.setAttribute("data-value", String(out.leftover));
    } else leftoverOut.removeAttribute("data-value");
    show(leftoverOut, out.leftover > 0);
    setText(checkText, out.leftover > 0 ? t("calc.loot.checkLeftover", { share: num(out.share), more: num(out.share + 1), n: num(out.leftover) })
      : t("calc.loot.check", { share: num(out.share) }));

    resultRows.textContent = "";
    players.forEach(function (p, i) {
      var change = balances[i] - out.final[i];   // above the share: pays; below: receives
      var what = change > 0 ? t("calc.loot.pays", { amount: num(change) }) : change < 0 ? t("calc.loot.receives", { amount: num(-change) }) : t("calc.loot.even");
      resultRows.appendChild(el("tr", { "data-result": p.name }, [
        el("th", { scope: "row" }, [el("span", { class: "loot-name", text: p.name })]),
        el("td", { class: "num", "data-label": headers.adjusted, "data-value": String(balances[i]), text: num(balances[i]) }),
        el("td", { class: "num loot-change" + (change > 0 ? " loot-pays" : change < 0 ? " loot-gets" : ""), "data-label": headers.change, "data-diff": String(change), text: what }),
        el("td", { class: "num loot-final", "data-label": headers.final, "data-final": true, "data-value": String(out.final[i]), text: num(out.final[i]) })
      ]));
    });

    // The transfer lines are updated in place: a Copy button under the pointer stays the same node while the result changes.
    var all = [], items = transfers.children;
    out.transfers.forEach(function (x, i) {
      var from = players[x[0]].name, line = "transfer " + x[2] + " to " + players[x[1]].name;
      all.push(from + ": " + line);
      var li = items[i];
      if (!li) {
        li = el("li", { class: "loot-transfer", "data-transfer": true }, [
          el("span", { class: "loot-payer" }), el("code", { class: "loot-line", "data-transfer-line": true }),
          el("button", { type: "button", class: "btn loot-copy", "data-copy": "" },
            [icon("copy"), el("span", { class: "copy-label", text: t("calc.loot.copyLine") }), el("span", { class: "sr-only loot-copy-what" })])
        ]);
        transfers.appendChild(li);
      }
      li.setAttribute("data-from", from);
      setText(li.querySelector(".loot-payer"), from);
      setText(li.querySelector("[data-transfer-line]"), line);
      setCopy(li.querySelector("[data-copy]"), line);
      setText(li.querySelector(".loot-copy-what"), ": " + line);
    });
    while (items.length > out.transfers.length) transfers.removeChild(transfers.lastChild);
    show(transfers, out.transfers.length > 0);
    show(transfersHint, out.transfers.length > 0);
    show(none, out.transfers.length === 0);
    show(copyAll.parentNode, out.transfers.length > 0);
    // Plain text for game chat: the names as written, normal spaces.
    setCopy(copyAll, all.join("\n").replace(/[\u00a0\u202f\u2009]/g, " "));
    show(noteMinimal, !out.minimal);
  }

  // A Copy button's text; a "Copied" confirmation still showing for an older text goes back to the button's label.
  function setCopy(button, value) {
    if (button.getAttribute("data-copy") === value) return;
    button.setAttribute("data-copy", value);
    if (!button.classList.contains("copied")) return;
    clearTimeout(button._copyTimer);
    button.classList.remove("copied");
    var label = button.querySelector(".copy-label");
    if (label && button.dataset.label) label.textContent = button.dataset.label;
  }

  // ------------------------------------------------------------------ events
  $("[data-loot-split]").addEventListener("click", split);
  $("[data-loot-clear]").addEventListener("click", clearAll);
  text.addEventListener("keydown", function (e) { if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) { e.preventDefault(); split(); } });
  $("[data-add]").addEventListener("click", add);
  [addName, addBalance].forEach(function (f) {
    f.addEventListener("keydown", function (e) { if (e.key === "Enter") { e.preventDefault(); add(); } });
  });
  rowsBody.addEventListener("click", function (e) {
    var btn = e.target.closest && e.target.closest("[data-remove]"), tr = btn && rowOf(btn);
    if (tr) remove(tr);
  });
  function extraChanged(e) {
    if (!e.target.hasAttribute || !e.target.hasAttribute("data-extra")) return;
    var tr = rowOf(e.target);
    if (!tr || tr._player.extraText === e.target.value) return;
    var before = resultSig;
    tr._player.extraText = e.target.value;
    readExtra(tr._player);
    showExtra(tr, tr._player);
    compute();
    if (resultSig === before) return;
    if (pressed) pressed.changed = true;   // mouse and pen: the click follows the release, see pointerup below
    armBlock();                            // touch: the tap's mousedown (this blur) and its click come in one input event
  }
  function armBlock() {
    blockClick = true;
    setTimeout(function () { blockClick = false; }, 0);
  }
  rowsBody.addEventListener("change", extraChanged);
  text.addEventListener("input", function () {
    var was = stale;
    stale = text.value !== splitText;
    if (stale !== was) compute();
  });
  // A press on a Copy button that commits a pending Extra Costs edit changing the result copies nothing: the button (or, when
  // the new layout moved it away from under the pointer, the element around it) gets a click that is cancelled here, before
  // site.js's document listener, and the note asks to check the transfers and press Copy again. The click follows the
  // release in the same input event, so the release arms the block for that event only.
  root.addEventListener("pointerdown", function (e) {
    pressed = e.target.closest && e.target.closest("[data-loot-detail] [data-copy]") ? { changed: false } : null;
  }, true);
  document.addEventListener("pointerup", release, true);
  document.addEventListener("pointercancel", release, true);
  function release() {
    if (pressed && pressed.changed) armBlock();
    pressed = null;
  }
  root.addEventListener("click", function (e) {
    var copyish = detail.contains(e.target) && e.target.closest && (e.target.closest("[data-copy]") || e.target.querySelector("[data-copy]"));
    if (!copyish) return;
    if (!blockClick) { show(changedNote, false); return; }
    blockClick = false;
    e.preventDefault();
    e.stopPropagation();
    show(changedNote, true);
    TF.announce(changedNote.textContent.trim());
  }, true);
  rowsBody.addEventListener("keydown", function (e) { if (e.key === "Enter" && e.target.hasAttribute && e.target.hasAttribute("data-extra")) { e.preventDefault(); extraChanged(e); } });
  renderPlayers();
  compute();
  root.setAttribute("data-ready", "1");
})();
