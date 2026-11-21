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
 *  - a trailing "(Leader)" on a name marks the leader and is removed from the name.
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
  var KEYS = { "loot": "loot", "supplies": "supplies", "balance": "balance", "damage": "damage", "healing": "healing" };
  var TYPES = { market: "market", npc: "npc", leader: "leader" };

  function fail(error, extra) {
    var r = { ok: false, error: error };
    for (var k in extra) r[k] = extra[k];
    return r;
  }

  function parseAnalyser(text) {
    var lines = String(text).replace(/^﻿/, "").replace(/\r/g, "").replace(/[  ]/g, " ").split("\n");
    var rows = [];
    var indented = false;
    for (var i = 0; i < lines.length; i++) {
      var raw = lines[i].replace(/﻿/g, "").replace(/\s+$/, "");
      var t = raw.trim();
      if (!t) continue;
      if (/^\s/.test(raw)) indented = true;
      rows.push({ n: i + 1, t: t, indent: /^\s/.test(raw) });
    }
    if (!rows.length) return fail("empty");

    var header = {};
    var members = [];
    var cur = null;
    for (var j = 0; j < rows.length; j++) {
      var row = rows[j];
      var f = FIELD.exec(row.t);
      if (f) {
        var key = KEYS[f[1].trim().toLowerCase()];
        var val = f[2].trim();
        var lower = f[1].trim().toLowerCase();
        if (key === undefined) {
          if (!cur) header[lower] = val;
          continue;
        }
        if (!NUMBER.test(val)) {
          if (cur || key === "balance") return fail("line", { line: row.n, text: row.t });
          continue; // header Loot/Supplies/Damage/Healing are not used
        }
        var num = parseInt(val.replace(/,/g, ""), 10);
        if (cur) cur[key] = num;
        else header[key] = num;
        continue;
      }
      if (indented ? row.indent : /^\d+x\s/.test(row.t)) continue; // item / monster list line
      var leader = /\s*\(leader\)$/i.test(row.t);
      cur = { name: row.t.replace(/\s*\(leader\)$/i, ""), leader: leader, loot: null, supplies: null, balance: null,
        damage: null, healing: null, n: row.n, t: row.t };
      members.push(cur);
    }

    if (!members.length) return fail("noMembers");
    var i2, mem;
    for (i2 = 0; i2 < members.length; i2++) {
      mem = members[i2];
      if (mem.loot === null || mem.supplies === null || mem.balance === null) return fail("line", { line: mem.n, text: mem.t });
    }
    var seen = {};
    for (i2 = 0; i2 < members.length; i2++) {
      mem = members[i2];
      if (Object.prototype.hasOwnProperty.call(seen, mem.name)) return fail("duplicate", { name: mem.name });
      seen[mem.name] = true;
    }
    var sum = 0;
    for (i2 = 0; i2 < members.length; i2++) {
      mem = members[i2];
      if (mem.balance !== mem.loot - mem.supplies) return fail("mismatch", { name: mem.name });
      sum += mem.balance;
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
