/*
 * The rules of the map page (map/) as pure functions: positions and how they are written, the address, zoom steps, exiva, the
 * search, the recorded files and shared markers. Drawing: map-view.js. The page around it: map-page.js. Data: website/tools/record_map.py.
 * Tests: tests/unit/map.test.mjs.
 *
 * The address (#x,y,floor:zoom), its zoom numbers, the way a copied marker is read, the ?markers= parameter and the distances of
 * exiva are those of TibiaMaps' online map viewer (https://github.com/tibiamaps/tibia-map, MIT licence, Copyright Mathias Bynens:
 * THIRD-PARTY-NOTICES.md), so an address of one works in the other.
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory(); return; }
  root.TFMapRules = factory();
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var LEFT = 31744, TOP = 30976, WIDTH = 2560, HEIGHT = 2048, FLOORS = 16, GROUND = 7;
  var HOME = { x: 32369, y: 32241, z: 7 };   // the temple of Thais
  // Screen pixels per field, and how an address names them. TibiaMaps has 0 to 4 (1, 2, 7, 20 and 40 pixels); its viewer reads our steps between them as the one below.
  var LEVELS = [0.25, 0.5, 1, 2, 4, 7, 12, 20, 40], CODES = ["0.25", "0.5", "0", "1", "1.5", "2", "2.5", "3", "4"], CLOSE = 5;
  // The marker icons in the order of icons.webp (website/tools/record_map.py ICONS).
  var ICONS = ["up", "down", "red up", "red down", "red left", "red right", "lock", "$", "cross", "bag", "mouth", "star", "flag", "checkmark", "crossmark", "?", "!", "sword", "skull",
    "scroll", "chest", "spear", "1", "2", "3", "4", "5", "6", "7", "8", "9", "bone", "book", "campfire", "eye", "key", "leaf", "mushroom", "potion"];
  var WAYS = 6, SERVICES = 10;   // icons before 6: stairs, holes and arrows; before 10: depots, banks, temples and shops; the rest: notes
  var MAX_SHARED = 300, MAX_TEXT = 120;

  function clamp(v, low, high) { return Math.max(low, Math.min(high, v)); }
  function within(p) { return p.x >= LEFT && p.x < LEFT + WIDTH && p.y >= TOP && p.y < TOP + HEIGHT && p.z >= 0 && p.z < FLOORS; }

  // ---------------------------------------------------------------- positions
  /**
   * A position somebody typed or pasted, or null when the text is none: "32369, 32241, 7", "x: 32369 y: 32241 z: 7", {"x": 32369, ...}, TibiaWiki's
   * "126.113,125.241,7" (with or without its zoom behind it), or an address with one of these in it. Without a floor: the one given.
   * The position can lie outside the map; see within().
   */
  function position(text, floor) {
    var s = String(text == null ? "" : text).trim(), m;
    if (/^https?:|^[\w.\/-]*[#?]/.test(s)) {
      try { s = decodeURIComponent(s); } catch (e) { /* as it is */ }
      m = /[?&]coords=([\d.,\s-]+)/.exec(s) || /#([^&]*)/.exec(s);
      if (!m) return null;
      s = m[1];
    }
    m = /^\D{0,12}?(\d{2,3})\.(\d{1,3})\s*[,;\s]\s*(\d{2,3})\.(\d{1,3})(?:\s*[,;\s]\s*(\d{1,2}))?(?=$|[^\d.])/.exec(s);
    if (m) {
      if (+m[2] > 255 || +m[4] > 255) return null;
      return made(+m[1] * 256 + +m[2], +m[3] * 256 + +m[4], m[5] == null ? floor : +m[5], null);
    }
    if (/[a-wA-W]{3,}/.test(s.replace(/"?(description|icon)"?\s*:.*$/i, ""))) return null;   // words: a name with numbers in it ("Coastwood 10")
    m = /^\D{0,12}?(\d{5})\D{1,8}?(\d{5})(?:\D{1,8}?(\d{1,2}))?(?::(-?[\d.]+))?(?=$|\D)/.exec(s);
    return m ? made(+m[1], +m[2], m[3] == null ? floor : +m[3], m[4]) : null;
  }
  function made(x, y, z, code) { var p = { x: x, y: y, z: z == null ? GROUND : z }, l = levelOf(code); if (l != null) p.level = l; return p; }
  /** The step of a zoom number in an address, or null. */
  function levelOf(code) {
    if (code == null || code === "") return null;
    var i = CODES.indexOf(String(code));
    if (i >= 0) return i;
    i = CODES.indexOf(String(Math.floor(+code)));
    return i >= 0 && +code >= 0 ? i : null;
  }
  function plain(p) { return p.x + ", " + p.y + ", " + p.z; }
  /** As TibiaWiki writes positions: the part of the map (256 fields to a side) and the field in it. */
  function wiki(p) { return [p.x, p.y].map(function (v) { return Math.floor(v / 256) + "." + v % 256; }).join(",") + "," + p.z; }

  // ---------------------------------------------------------------- the address
  /** What an address opens: {x, y, z, level, layers} (each only when it is there), or null. "#x,y,floor:zoom&layers=npcs,houses". */
  function read(hash) {
    var s = String(hash || "").replace(/^#/, ""), at = s.indexOf("&"), out, m;
    out = position("#" + (at < 0 ? s : s.slice(0, at)), GROUND);
    if (!out || !within(out)) return null;
    m = /&layers=([\w,-]*)/.exec(at < 0 ? "" : s.slice(at));
    if (m) out.layers = m[1].split(",").filter(Boolean);
    return out;
  }
  function write(p, level, layers) { return "#" + p.x + "," + p.y + "," + p.z + ":" + CODES[level] + (layers ? "&layers=" + layers.join(",") : ""); }

  // ---------------------------------------------------------------- floors, directions, exiva
  /** Tibia counts floors from the top (0) down to 15; players count from the ground: 7 is 0, 6 is +1, 8 is -1. */
  function floorText(z) { return z === GROUND ? "0" : z < GROUND ? "+" + (GROUND - z) : "\u2212" + (z - GROUND); }
  var POINTS = ["e", "se", "s", "sw", "w", "nw", "n", "ne"], IN_GAME = { e: "east", se: "south-east", s: "south", sw: "south-west", w: "west", nw: "north-west", n: "north", ne: "north-east" };
  /** The direction of a step on the map (y grows to the south): one of eight, each 45 degrees wide. "" for no step. */
  function direction(dx, dy) { return dx || dy ? POINTS[(Math.round(Math.atan2(dy, dx) / (Math.PI / 4)) + 8) % 8] : ""; }
  /** What exiva would answer at `from` about somebody at `to`, in the words of the game. The distances are the squares of the overlay. */
  function exiva(from, to) {
    var dx = to.x - from.x, dy = to.y - from.y, far = Math.max(Math.abs(dx), Math.abs(dy)), name = IN_GAME[direction(dx, dy)];
    if (far <= 4) return to.z === from.z ? "is standing next to you" : to.z < from.z ? "is above you" : "is below you";
    if (far <= 99) return (to.z === from.z ? "is" : to.z < from.z ? "is on a higher level" : "is on a lower level") + " to the " + name;
    return (far <= 250 ? "is far" : "is very far") + " to the " + name;
  }

  // ---------------------------------------------------------------- the recorded files
  /** markers.json or a collection of packs.json: one list per floor of {x, y, z, icon, text, sub}. */
  function markers(data) {
    var out = [], r = data.rows;
    for (var z = 0; z < FLOORS; z++) out.push([]);
    for (var i = 0; i < r.length; i += 6) out[r[i + 2]].push({ kind: "marker", x: r[i] + LEFT, y: r[i + 1] + TOP, z: r[i + 2], icon: r[i + 3], name: data.texts[r[i + 4]], sub: r[i + 5] });
    return out;
  }
  function groupOf(icon) { return icon < WAYS ? "ways" : icon < SERVICES ? "services" : "notes"; }
  /** An outline of areas.json as corners: from the first one on, steps to the east or west and to the north or south by turns. */
  function corners(ring) {
    var x = ring[0] + LEFT, y = ring[1] + TOP, out = [x, y];
    for (var i = 2; i < ring.length; i++) { if (i % 2 === 0) x += ring[i]; else y += ring[i]; out.push(x, y); }
    return out;
  }
  /** Whether the middle of a field lies within an area's rings (even-odd, as they are filled). */
  function inside(x, y, rings) {
    x += 0.5; y += 0.5;
    return rings.reduce(function (hit, r) {
      for (var i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if ((r[i + 1] > y) !== (r[j + 1] > y) && x < r[i]) hit = !hit;   // the sides that cross are upright: r[i] === r[j]
      return hit;
    }, false);
  }
  /** Whether anything is explored in a part of a floor. seen: the bits of map.json for that floor, one for every block of fields. */
  function explored(bits, block, x0, y0, x1, y1) {
    var cols = WIDTH / block, rows = HEIGHT / block, a = clamp(Math.floor((x0 - LEFT) / block), 0, cols), b = clamp(Math.ceil((x1 - LEFT) / block), 0, cols), c = clamp(Math.floor((y0 - TOP) / block), 0, rows), d = clamp(Math.ceil((y1 - TOP) / block), 0, rows);
    for (var y = c; y < d; y++) for (var x = a; x < b; x++) { var n = y * cols + x; if (bits.charCodeAt(n >> 3) >> (7 - (n & 7)) & 1) return true; }
    return false;
  }

  // ---------------------------------------------------------------- search
  function norm(s) { return String(s == null ? "" : s).toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\u0142/g, "l").replace(/['\u2019`]/g, "").replace(/[^a-z0-9]+/g, " ").trim(); }
  var ORDER = { area: 0, npc: 1, boss: 2, house: 3, marker: 4 };
  /** The search's list from places of one kind and name together: [{kind, name, places: [{x, y, z, ...}]}]. */
  function entries(lists) {
    var by = Object.create(null), out = [];
    lists.forEach(function (list) {
      list.forEach(function (p) {
        if (!p.name) return;
        var id = p.kind + "|" + (p.kind === "house" ? p.id : norm(p.name)), e = by[id];
        if (!e) out.push(e = by[id] = { kind: p.kind, name: p.name, key: norm(p.name + (p.also ? " " + p.also : "")), places: [] });
        e.places.push(p);
      });
    });
    return out;
  }
  /** How well an entry fits: 0 the same, 1 begins so, 2 every word begins one of its words, 3 it only contains them; -1 not at all. */
  function fit(key, q, words) {
    if (key === q) return 0;
    if (key.indexOf(q) === 0) return 1;
    var padded = " " + key;
    if (words.every(function (w) { return padded.indexOf(" " + w) >= 0; })) return 2;
    return q.length > 2 && words.every(function (w) { return key.indexOf(w) >= 0; }) ? 3 : -1;
  }
  function gap(a, b) { return Math.max(Math.abs(a.x - b.x), Math.abs(a.y - b.y)) + 40 * Math.abs(a.z - b.z); }
  /** The places of an entry, the nearest first. */
  function near(places, from) { return places.map(function (p) { return { p: p, d: gap(p, from) }; }).sort(function (a, b) { return a.d - b.d; }).map(function (x) { return x.p; }); }
  /** The entries that fit a text, best first; among equals towns and areas before NPCs, bosses, houses and markers, then the nearest to `from`. */
  function find(list, text, from, max) {
    var q = norm(text), words = q.split(" "), hits = [];
    if (!q) return [];
    list.forEach(function (e) {
      var r = fit(e.key, q, words);
      if (r < 0) return;
      var d = e.places.reduce(function (low, p) { return Math.min(low, gap(p, from)); }, Infinity);
      hits.push({ e: e, r: r, d: d });
    });
    hits.sort(function (a, b) { return a.r - b.r || ORDER[a.e.kind] - ORDER[b.e.kind] || a.d - b.d || a.e.name.length - b.e.name.length; });
    return hits.slice(0, max || 50).map(function (h) { return h.e; });
  }

  // ---------------------------------------------------------------- own and shared markers
  function clean(s) { return String(s == null ? "" : s).replace(/[\u0000-\u001f\u007f]+/g, " ").replace(/\s+/g, " ").trim().slice(0, MAX_TEXT); }
  /** Markers from outside (this browser's storage or an address), only what is a marker: at most 300, on the map, short plain texts. */
  function accept(list) {
    return (Array.isArray(list) ? list : []).slice(0, MAX_SHARED).map(function (m) {
      if (!m || typeof m !== "object") return null;
      var p = { kind: "own", x: +m.x, y: +m.y, z: +m.z, icon: Math.max(0, ICONS.indexOf(m.icon)), name: clean(m.description) };
      if (ICONS.indexOf(m.icon) < 0) p.icon = ICONS.indexOf("star");
      return [p.x, p.y, p.z].every(function (v) { return Math.floor(v) === v; }) && within(p) ? p : null;
    }).filter(Boolean);
  }
  function outward(list) { return list.map(function (m) { return { x: m.x, y: m.y, z: m.z, icon: ICONS[m.icon], description: m.name }; }); }
  /** TibiaMaps' ?markers= parameter: the list as JSON in Base64. Letters outside ASCII are written as \u...., which its viewer reads as well. */
  function pack(list) {
    var json = JSON.stringify(outward(list)).replace(/[\u007f-\uffff]/g, function (c) { return "\\u" + ("000" + c.charCodeAt(0).toString(16)).slice(-4); });
    return btoa(json).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
  }
  function unpack(text) { try { return accept(JSON.parse(atob(String(text).replace(/ /g, "+").replace(/-/g, "+").replace(/_/g, "/")))); } catch (e) { return []; } }

  /** Which labels have room: in the order given, each only when it does not touch one before it. {x, y, w, h} are boxes. */
  function room(boxes) {
    var out = [];
    boxes.forEach(function (b) { if (out.every(function (o) { return b.x + b.w <= o.x || o.x + o.w <= b.x || b.y + b.h <= o.y || o.y + o.h <= b.y; })) out.push(b); });
    return out;
  }

  return { LEFT: LEFT, TOP: TOP, WIDTH: WIDTH, HEIGHT: HEIGHT, FLOORS: FLOORS, GROUND: GROUND, HOME: HOME, LEVELS: LEVELS, CODES: CODES, CLOSE: CLOSE, ICONS: ICONS, clamp: clamp, within: within, position: position, levelOf: levelOf,
    plain: plain, wiki: wiki, read: read, write: write, floorText: floorText, direction: direction, exiva: exiva, markers: markers, groupOf: groupOf, corners: corners, inside: inside, explored: explored,
    norm: norm, entries: entries, near: near, gap: gap, find: find, accept: accept, outward: outward, pack: pack, unpack: unpack, room: room };
});
