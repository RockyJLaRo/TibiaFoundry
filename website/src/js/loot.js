/*
 * Loot splitter: Party Hunt Analyser text parser (page code is added below by the page script, browser only).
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
 *      * when nothing is indented (the TibiaPlan style), a line like "12x dragon" is never a member name.
 *  - the header-only keys Session data, Session and Loot Type after a member has started are a "line" error: either a
 *    stray line before the header was read as a member (reported at that line, as the member has no fields yet) or a
 *    second session's header follows (reported at the header line).
 *  - the party totals read as a player under a stray line are a "line" error at that line: when members' fields are
 *    indented, a member whose fields are all flush left; and (3+ members) a member whose Loot, Supplies and Balance
 *    each equal the sum of all the other members.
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
    // A member whose Loot, Supplies and Balance each equal the sum of at least 2 other members is the party totals
    // read as a player (a stray line above the header's numbers).
    for (i2 = 0; i2 < members.length && members.length >= 3; i2++) {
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
