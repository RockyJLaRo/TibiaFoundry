/*
 * The rules of the data views (tibia/): which creatures and spells match, and in what order; who can share experience on a
 * world; what a guild's members add up to. Pure functions, tested in tests/unit/library.test.mjs. The rows join TibiaData's current creature list with the recorded facts of
 * src/library/creatures.json (hit points, experience, resistances, loot; kills a day from kills.json), because the API gives those one creature at a time.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) module.exports = factory(); else root.TFLibrary = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var ELEMENTS = ["physical", "fire", "earth", "energy", "ice", "holy", "death", "agony"], SORTS = ["name", "xp", "hp", "ratio", "day"];
  var ENTITIES = { "&#39;": "'", "&quot;": "\"", "&amp;": "&", "&lt;": "<", "&gt;": ">" };

  /**
   * The items of a loot list. The source splits its sentence at commas only, so its last entry can hold two items ("gold coins and
   * worms "), an HTML entity ("lion&#39;s manes") or "nothing". tools/record_library.py cleans the recorded lists by the same rule.
   */
  function lootNames(list) {
    var seen = Object.create(null), out = [];
    (list || []).forEach(function (entry) {
      String(entry).replace(/&(#39|quot|amp|lt|gt);/g, function (m) { return ENTITIES[m]; }).split(" and ").forEach(function (part) {
        var name = part.trim();
        if (!name || name === "nothing" || seen[name]) return;
        seen[name] = true;
        out.push(name);
      });
    });
    return out;
  }

  /** Experience for each hit point: how much a creature is worth for the damage it takes. null when a value is missing or 0. */
  function ratio(c) { return c && c.hp > 0 && c.xp > 0 ? c.xp / c.hp : null; }

  /** The current list with the recorded facts of each creature; one that was added to Tibia since the recording has none. */
  function rows(live, recorded) {
    var facts = Object.create(null);
    (recorded || []).forEach(function (c) { facts[c.race] = c; });
    return (live || []).filter(function (x) { return x && x.name && x.race; }).map(function (x) {
      var f = facts[x.race] || null;
      return { name: x.name, race: x.race, image: x.image_url, known: !!f, hp: f ? f.hp : null, xp: f ? f.xp : null, ratio: ratio(f), day: f && f.day != null ? f.day : null,
        weak: (f && f.weak) || [], strong: (f && f.strong) || [], immune: (f && f.immune) || [], loot: (f && f.loot) || [] };
    });
  }

  /** Every item that creatures drop, in alphabetical order. */
  function items(list) {
    var seen = Object.create(null);
    list.forEach(function (c) { c.loot.forEach(function (i) { seen[i] = true; }); });
    return Object.keys(seen).sort(function (a, b) { return a.toLowerCase() < b.toLowerCase() ? -1 : 1; });
  }

  /** Reads the finder's choices from the address; anything unknown is left out. */
  function choices(query) {
    var p = query || new URLSearchParams("");
    return { q: (p.get("q") || "").trim().slice(0, 60), weak: ELEMENTS.indexOf(p.get("weak")) >= 0 ? p.get("weak") : "", loot: (p.get("loot") || "").trim().slice(0, 60),
      sort: SORTS.indexOf(p.get("sort")) >= 0 ? p.get("sort") : "name", view: p.get("view") === "table" ? "table" : "" };
  }
  /** The address of a set of choices, without the defaults ("?weak=fire&sort=xp", or ""). */
  function address(c) {
    var p = new URLSearchParams();
    ["q", "weak", "loot", "sort", "view"].forEach(function (k) { if (c[k] && !(k === "sort" && c[k] === "name")) p.set(k, c[k]); });
    var s = p.toString();
    return s ? "?" + s : "";
  }

  /** The creatures that match, sorted. Creatures without the value sorted by come last; equal ones stay in alphabetical order. */
  function find(list, c) {
    var q = c.q.toLowerCase(), loot = c.loot.toLowerCase();
    var exact = loot && list.some(function (x) { return x.loot.some(function (i) { return i.toLowerCase() === loot; }); });
    var out = list.filter(function (x) {
      if (q && x.name.toLowerCase().indexOf(q) < 0 && (x.alt || "").indexOf(q) < 0) return false;
      if (c.weak && x.weak.indexOf(c.weak) < 0) return false;
      return !loot || x.loot.some(function (i) { i = i.toLowerCase(); return exact ? i === loot : i.indexOf(loot) >= 0; });
    });
    if (c.sort === "name") return out;
    return out.map(function (x, i) { return [x, i]; }).sort(function (a, b) {
      var x = a[0][c.sort], y = b[0][c.sort];
      if (x == null || y == null) return x === y ? a[1] - b[1] : x == null ? 1 : -1;
      return y - x || a[1] - b[1];
    }).map(function (p) { return p[0]; });
  }

  /**
   * A spell of TibiaData's list with the recorded facts. Where the two answers of the source contradict each other, the recorded
   * value is the right one of the two (tools/record_library.py compact_spell): the list calls no spell premium. null: not known.
   * Without the recorded facts premium is therefore unknown, not "no".
   */
  function spell(listed, fact) {
    var f = fact || {}, level = f.level || listed.level || null;
    function has(g) { return !!listed["group_" + g] || (f.groups || []).indexOf(g) >= 0; }
    return { id: listed.spell_id, name: listed.name, formula: listed.formula || "", level: level, mana: listed.mana >= 0 ? listed.mana : null, price: level ? listed.price : null,
      premium: typeof f.premium === "boolean" ? f.premium : listed.premium_only ? true : null, groups: ["attack", "healing", "support"].filter(has), rune: !!listed.type_rune,
      vocations: f.vocations || [], damage: f.damage || "", cooldown: f.cooldown == null ? null : f.cooldown, image: f.image || "", page: f.page !== false };
  }
  /** The spells that fit: c = {voc: "Knight", level: highest level, group, type: "instant", "rune", "premium" or "free"}, each optional. */
  function spells(list, c) {
    return list.filter(function (x) {
      return (!c.voc || x.vocations.indexOf(c.voc) >= 0) && (!c.level || (x.level != null && x.level <= c.level)) && (!c.group || x.groups.indexOf(c.group) >= 0) &&
        (!c.type || (c.type === "rune" ? x.rune : c.type === "instant" ? !x.rune : c.type === "premium" ? x.premium === true : x.premium === false));
    });
  }
  /** Seconds as [number, unit] parts of a duration: 30 -> 30 seconds, 90 -> 1 minute 30 seconds, 7200 -> 2 hours. */
  function duration(s) {
    if (typeof s !== "number" || !(s >= 0)) return [];
    var h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60), rest = s % 60;
    var parts = [[h, "hour"], [m, "minute"], [rest, "second"]].filter(function (p) { return p[0] > 0; });
    return parts.length ? parts : [[0, "second"]];
  }

  var VOCATION = /knight|paladin|sorcerer|druid|monk/;
  /** The vocation of a character without its promotion: "Elite Knight" -> "Knight"; "" without one. */
  function vocationOf(name) { var m = VOCATION.exec(String(name || "").toLowerCase()); return m ? m[0].charAt(0).toUpperCase() + m[0].slice(1) : ""; }
  /** Players of a vocation ("none": without one) and a level range; every choice is optional. */
  function players(list, c) {
    return (list || []).filter(function (p) {
      return (!c.voc || (c.voc === "none" ? !vocationOf(p.vocation) : vocationOf(p.vocation) === c.voc)) && (!c.from || p.level >= c.from) && (!c.to || p.level <= c.to);
    });
  }
  /** What the members of a guild add up to: {average, highest: the member, level: members with a level}. null without members. */
  function memberFacts(members) {
    var known = (members || []).filter(function (m) { return typeof m.level === "number" && m.level > 0; });
    if (!known.length) return null;
    return { average: Math.round(known.reduce(function (n, m) { return n + m.level; }, 0) / known.length), counted: known.length,
      highest: known.reduce(function (best, m) { return m.level > best.level ? m : best; }) };
  }
  /** A level typed by the visitor, or 0 (empty or not a level). */
  function levelOf(text) { var m = /^\s*(\d{1,5})\s*$/.exec(String(text == null ? "" : text)); return m ? +m[1] : 0; }

  return { spell: spell, spells: spells, duration: duration, vocationOf: vocationOf, players: players, memberFacts: memberFacts, levelOf: levelOf, ELEMENTS: ELEMENTS, SORTS: SORTS, lootNames: lootNames, ratio: ratio, rows: rows, items: items, choices: choices, address: address, find: find };
});
