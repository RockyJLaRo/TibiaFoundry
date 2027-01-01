/*
 * Global Tibia search (the header of every page, after tibiadata.js). The types come from registry.json "search"
 * (TF_SITE.search); the first one, "all", looks everywhere at once and shows what it finds grouped by kind:
 *
 * * worlds from TibiaData's list; creatures, bosses, items, spells, houses, NPCs, towns and areas (kind "place") from assets/search.json (build_site.py
 *   search_index), loaded once when the field is first used; the pages of this site from the menu drawer, by their label there and
 *   the other names in data-find (the English label, registry.json "find");
 * * characters and guilds by the beginning of their name from the tracker API (TF_SITE.find.api), when typing pauses; without the
 *   tracker their exact names still work. knownPeople() has what needs no request: names of earlier answers and, for the one or two letters
 *   that fit too many characters to ask for, the best known ones (assets/players.json). Guilds from 3 letters;
 * * matching ignores case and accents and takes singular and plural as the same word ("demon" is "Demons"): the exact name
 *   first, then names that start with the text, then a word that starts with it, then names containing it; shorter names first;
 * * Enter: decide() below is the one rule. When several things could be meant, the list stays open with its first entry marked.
 *   With one type chosen, a text without a match opens the type's list, filtered by the text, where near names are offered;
 * * items are only the loot Tibia.com names, so a text that is no item here can be looked up on TibiaWiki (the last entry);
 * * the static library pages (library-page.js) load this file when their field is first used;
 * * the field is an ARIA combobox with a listbox popup (APG pattern, list autocomplete without automatic selection):
 *   arrow keys move the active option (aria-activedescendant), Enter opens it, Escape closes the popup, then clears; after an
 *   Enter that was not clear the first option is active, so a second Enter opens it;
 * * recent searches: localStorage "tf-recent-searches", a JSON array of {type, q} (plus id for creatures, spells and houses),
 *   newest first, each once, at most 6; shown when the field is empty and focused, with a "Clear Recent Searches" button.
 *   Every storage access is guarded: with storage blocked they last for the page only.
 *
 * Without JavaScript the form is a plain GET to tibia/?character=<name> (the type picker is hidden, it has no name).
 * window.TFSearch is also used by the data views: index(), search(), near(), suggest() and hrefFor(type, item), and by every other
 * field for a character's name (name-field.js): known(), suggest() and parts().
 * Works in Node for the unit tests (module.exports = create).
 */
(function (root, factory) {
  if (typeof module === "object" && module.exports) { module.exports = factory; return; }
  var site = root.TF_SITE || {};
  var api = factory({ search: site.search, defaultWorld: site.defaultWorld, defaultTown: site.defaultTown, find: site.find, paths: site.paths,
    storage: function () { return root.localStorage; }, fetch: root.fetch ? root.fetch.bind(root) : null, location: root.location });
  root.TFSearch = api;
  api.mount(root);
})(typeof self !== "undefined" ? self : this, function create(env) {
  "use strict";
  var KEY = "tf-recent-searches", WORLD_KEY = "tf-world", MAX = 8, MAX_RECENT = 6, PER_GROUP = 4, ALL = "all";
  var entries = env.search || [], find = env.find || {}, sitePaths = env.paths || {};
  // A null-prototype map: a type read from storage ("constructor", "__proto__", "toString") is never a search type.
  var byType = Object.create(null);
  entries.forEach(function (e) { if (e && typeof e.type === "string") byType[e.type] = e; });
  function known(type) { return typeof type === "string" && type !== ALL && Object.prototype.hasOwnProperty.call(byType, type); }
  var defaultWorld = env.defaultWorld || "Antica", defaultTown = env.defaultTown || "Thais";

  // ------------------------------------------------------------------ storage (every access guarded: it may be blocked)
  function storage() { try { return env.storage ? env.storage() : null; } catch (e) { return null; } }
  function readKey(key) { var s = storage(); if (!s) return null; try { return s.getItem(key); } catch (e) { return null; } }
  function writeKey(key, value) {
    var s = storage();
    if (!s) return false;
    try { if (value == null) s.removeItem(key); else s.setItem(key, value); return true; } catch (e) { return false; }
  }

  // ------------------------------------------------------------------ matching
  var MARKS = /[\u0300-\u036f]/g;
  function clean(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }
  function normalize(s) {
    var x = clean(s);
    if (x.normalize) x = x.normalize("NFD").replace(MARKS, "");
    return x.toLowerCase();
  }
  /** For comparing: also without the signs people leave out ("ferumbras hat", "sunset homes flat 24", "loot aufteilung"); the Polish l is an l. */
  function plain(s) { return normalize(s).replace(/\u0142/g, "l").replace(/['\u2019]/g, "").replace(/[,:;()\-\u2013]+/g, " ").replace(/\s+/g, " ").trim() || normalize(s); }
  var IRREGULAR = [["men", "man"], ["wolves", "wolf"], ["mice", "mouse"], ["thieves", "thief"], ["elves", "elf"], ["dwarves", "dwarf"], ["geese", "goose"], ["feet", "foot"],
    ["teeth", "tooth"], ["cyclopes", "cyclops"], ["ies", "y"], ["ves", "f"], ["ves", "fe"],
    ["sses", "ss"], ["xes", "x"], ["zes", "z"], ["ches", "ch"], ["shes", "sh"], ["oes", "o"], ["s", ""], ["ae", "a"], ["i", "us"]];
  /** A name and what it can be in the singular: its last word, and in "monks of the order" the word before "of". */
  function forms(name) {
    var out = [name], m = /^(.+?)( of .+)$/.exec(name);
    [[name, ""], m ? [m[1], m[2]] : null].forEach(function (p) {
      if (p) IRREGULAR.forEach(function (r) {
        if (p[0].length > r[0].length + 1 && p[0].slice(-r[0].length) === r[0]) out.push(p[0].slice(0, -r[0].length) + r[1] + p[1]);
      });
    });
    return out;
  }
  var keyCache = typeof WeakMap === "function" ? new WeakMap() : null;
  function keysOf(item) {
    var k = keyCache && keyCache.get(item);
    if (!k) {
      k = [item.name, item.words, item.alt].concat(item.find || []).filter(function (x) { return typeof x === "string" && x; }).map(plain);
      k.exact = Object.create(null);
      k.forEach(function (x) { forms(x).forEach(function (f) { k.exact[f] = true; }); });
      if (keyCache) keyCache.set(item, k);
    }
    return k;
  }
  /**
   * How well a name fits: [0 the name itself (singular or plural), 1 starts with the text, 2 a word starts with it, or every word of the
   * text starts one ("flat 24 sunset"), 3 contains it; length], or null.
   */
  function rank(item, q, qForms) {
    var keys = keysOf(item), best = null, words = q.indexOf(" ") > 0 ? q.split(" ") : null;
    if (qForms.some(function (f) { return keys.exact[f]; })) return [0, keys[0].length];
    keys.forEach(function (k) {
      var i = k.indexOf(q), all = " " + k;
      if (i < 0 && !(words && words.every(function (w) { return all.indexOf(" " + w) >= 0; }))) return;
      var r = i < 0 ? 2 : i === 0 ? 1 : /[^a-z0-9]/.test(k.charAt(i - 1)) || k.indexOf(" " + q) >= 0 ? 2 : 3;
      if (!best || r < best[0]) best = [r, k.length];
    });
    return best;
  }
  /** The matching items with their rank, best first; ordered: the list has an order of its own (levels), only an exact name goes first. */
  function ranked(items, query, ordered) {
    var q = plain(query);
    if (!q) return [];
    var qForms = forms(q), out = [];
    (items || []).forEach(function (item, i) {
      var r = rank(item, q, qForms);
      if (r) out.push({ item: item, rank: r[0], length: r[1], i: i });
    });
    return out.sort(function (a, b) {
      if (ordered) return (a.rank === 0 ? 0 : 1) - (b.rank === 0 ? 0 : 1) || a.i - b.i;
      return a.rank - b.rank || (a.item.kills ? 1 : 0) - (b.item.kills ? 1 : 0) || a.length - b.length || (a.item.name < b.item.name ? -1 : a.item.name > b.item.name ? 1 : a.i - b.i);
    });
  }
  /** The best matches of a list, at most max (8). */
  function filter(items, query, max) { return ranked(items, query).slice(0, max || MAX).map(function (x) { return x.item; }); }
  /** The item with exactly this name (or formula), ignoring case, accents and singular or plural. */
  function resolve(items, text) {
    var first = ranked(items, text)[0];
    return first && first.rank === 0 ? first.item : null;
  }
  // Which kind is meant when names fit equally well: "demon" is the creature, not the character of that name. Guilds and characters
  // come last: anybody can have any name, and their answers arrive after the rest, below what is already on screen.
  var KINDS = ["world", "creature", "boss", "spell", "item", "page", "house", "place", "guild", "character"];
  function person(type) { return type === "guild" || type === "character"; }
  /**
   * One search over lists of every kind: [{type, items, total, rank}], the group with the best match first, guilds and characters after
   * all others. lists: {type: [items]}; the items of characters and guilds come sorted by the API.
   */
  function groups(lists, query, max) {
    return KINDS.map(function (type) {
      var hits = ranked(lists[type], query, person(type));
      // total: what the type's list page can show (creatures known only from the kill statistics are not in it)
      var listed = hits.filter(function (x) { return !x.item.kills; }).length;
      return hits.length ? { type: type, items: hits.slice(0, max || PER_GROUP).map(function (x) { return x.item; }), total: Math.max(listed, (lists[type] && lists[type].total) || 0), rank: hits[0].rank } : null;
    }).filter(Boolean).sort(function (a, b) { return (person(a.type) ? 1 : 0) - (person(b.type) ? 1 : 0) || a.rank - b.rank || (a.items[0].kills ? 1 : 0) - (b.items[0].kills ? 1 : 0) || KINDS.indexOf(a.type) - KINDS.indexOf(b.type); });
  }
  /** The best match with exactly this name among the kinds that pass, or null. */
  function named(lists, text, pass) {
    var g = groups(lists, text, 1).filter(function (x) { return x.rank === 0 && pass(x.type); })[0];
    return g ? { type: g.type, item: g.items[0] } : null;
  }
  // NPCs, towns and areas have names that players and guilds bear as well: they open only when nobody else is meant.
  function thing(type) { return !person(type) && type !== "place"; }
  /**
   * What Enter opens for a text typed into the search over everything: {type, item}, or null when that is not clear and the list of
   * finds stays open. One rule for all pages (examples: tests/unit/search.test.mjs):
   *
   * 1. a thing of the game or a page of this site with exactly this name, in the singular or plural ("demon", "antica", "houses"); an
   *    item only if no guild has that name too ("red rose");
   * 2. a guild or character with exactly this name, if no thing begins with the text ("herox");
   * 3. the only thing that begins with the text, or else has a word that does ("ferum", "stamina"). Of several, the one whose name
   *    begins all the others ("dragon l": Dragon Lord, Dragon Lord Hatchling). Not when the text is a guild's or character's name but
   *    for a letter or two ("red ros" is the item red rose or the guild Red Rose). Houses, named with everyday words, count only when
   *    nothing else fits as well ("loot" is the Loot Splitter, not Loot Lane 1);
   * 4. the only guild or character that begins with the text, if no more than those two letters are missing;
   * 5. an NPC, a town or an area of exactly this name when 1 and 2 found nothing ("thais", "captain bluebear"), or the only one that begins with
   *    the text when nothing else fits;
   * 6. nothing fits and no name is just one letter off: the character of this name, whom the tracker may not know yet.
   *
   * So a text never opens a stranger whose name only happens to begin with it ("loot": not Looting Brothers).
   */
  function decide(lists, text) {
    var q = plain(text), hits = [], people = [];
    if (!q) return null;
    var exact = named(lists, text, thing);
    if (exact) return exact.type === "item" && named(lists, text, function (type) { return type === "guild"; }) ? null : exact;
    KINDS.forEach(function (type) {
      if (type !== "place") ranked(lists[type], text, person(type)).forEach(function (x) { (person(type) ? people : hits).push({ type: type, item: x.item, rank: x.rank }); });
    });
    var rankOfBest = hits.reduce(function (low, x) { return Math.min(low, x.rank); }, 9);
    var someone = named(lists, text, person);
    if (someone) return rankOfBest > 1 ? someone : null;
    var spot = named(lists, text, function (type) { return type === "place"; });
    if (spot) return spot;
    var nearly = people.filter(function (x) { var k = keysOf(x.item)[0]; return q.length >= 5 && k.indexOf(q) === 0 && k.length - q.length <= 2; });
    if (rankOfBest <= 2) {
      hits = hits.filter(function (x) { return x.rank === rankOfBest; });
      var others = hits.filter(function (x) { return x.type !== "house"; });
      if (others.length) hits = others;
      if (nearly.length) return null;
      if (hits.length === 1) return hits[0];
      if (rankOfBest === 2) return null;
      var first = hits.slice().sort(function (a, b) { return (a.item.kills ? 1 : 0) - (b.item.kills ? 1 : 0) || keysOf(a.item)[0].length - keysOf(b.item)[0].length; })[0], starts = forms(keysOf(first.item)[0]);
      return hits.every(function (x) { return x === first || keysOf(x.item).some(function (k) { return starts.some(function (s) { return s.length >= q.length && k.indexOf(s) === 0; }); }); }) ? first : null;
    }
    if (hits.length) return null;
    var spots = ranked(lists.place, text).filter(function (x) { return x.rank <= 1; });
    if (spots.length && !people.length) return spots.length === 1 ? { type: "place", item: spots[0].item } : null;
    if (people.length) return people.length === 1 && nearly.length === 1 ? people[0] : null;
    return nameLike(text) && !near(Object.assign({}, lists, { place: [] }), text, 1, 1).length ? { type: "character", item: { q: clean(text) } } : null;
  }
  /** Letters to change to get from one word to the other (a swap of two neighbours counts as one), or more than limit. */
  function distance(a, b, limit) {
    if (Math.abs(a.length - b.length) > limit) return limit + 1;
    var before = null, prev = [], cur, i, j;
    for (j = 0; j <= b.length; j++) prev[j] = j;
    for (i = 1; i <= a.length; i++) {
      cur = [i];
      var low = i;
      for (j = 1; j <= b.length; j++) {
        cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
        if (before && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) cur[j] = Math.min(cur[j], before[j - 2] + 1);
        if (cur[j] < low) low = cur[j];
      }
      if (low > limit) return limit + 1;
      before = prev; prev = cur;
    }
    return prev[b.length];
  }
  /** Names that are spelt nearly like the text ("dragn lord"): [{type, item}], the nearest first; letters: how many may differ (1 to 3 by length). */
  function near(lists, query, max, letters) {
    var said = mentioned(lists, query, max);
    if (said.length) return said;
    var q = plain(query), limit = letters || (q.length < 5 ? 1 : q.length < 9 ? 2 : 3), out = [];
    if (q.length < 3) return [];
    var qForms = forms(q);
    KINDS.forEach(function (type, order) {
      (lists[type] || []).forEach(function (item) {
        var best = limit + 1;
        Object.keys(keysOf(item).exact).forEach(function (k) { qForms.forEach(function (f) { if (best) best = Math.min(best, distance(f, k, Math.min(limit, best))); }); });
        if (best <= limit) out.push({ type: type, item: item, d: best, order: order });
      });
    });
    return out.sort(function (a, b) { return a.d - b.d || a.order - b.order || a.item.name.length - b.item.name.length; }).slice(0, max || 6).map(function (x) { return { type: x.type, item: x.item }; });
  }

  /** Names that stand in a longer text, whole words only: "orshabaal chance", "chance of undead cavebear today", in any language. The longest name wins. */
  function mentioned(lists, query, max) {
    var q = " " + plain(query) + " ", out = [], longest = 0;
    KINDS.forEach(function (type, order) {
      (lists[type] || []).forEach(function (item) {
        var most = Object.keys(keysOf(item).exact).reduce(function (n, k) { return k.length > 2 && q.indexOf(" " + k + " ") >= 0 ? Math.max(n, k.length) : n; }, 0);
        if (most) { out.push({ type: type, item: item, n: most, order: order }); longest = Math.max(longest, most); }
      });
    });
    return out.filter(function (x) { return x.n === longest; }).sort(function (a, b) { return a.order - b.order; }).slice(0, max || 6).map(function (x) { return { type: x.type, item: x.item }; });
  }

  // ------------------------------------------------------------------ what there is to find
  function str(v) { return typeof v === "string" && v !== ""; }
  /** TibiaData's worlds as items. */
  function worldItems(data) {
    var w = (data || {}).worlds || {};
    return (w.regular_worlds || []).concat(w.tournament_worlds || []).filter(function (x) { return x && str(x.name); }).map(function (x) { return { name: x.name }; });
  }
  function words(file) { return file ? String(file).replace(/-/g, " ") : ""; }
  /**
   * assets/search.json as items per type: creature {name, race, pic, hp, xp} (kills: only in the kill statistics), boss, item {n: how
   * many creatures drop it}, spell {name, id, words}, house {name, id, town, hall}. alt: the singular, from the picture's name. show: the
   * moving picture of a creature, where there is one.
   */
  function fromIndex(d) {
    d = d || {};
    function pics(kind, f) { return f ? kind + "/" + f : ""; }
    function show(f) { return pics((d.still || []).indexOf(f) < 0 ? "moving" : "creatures", f); }
    var houses = [];
    Object.keys(d.houses || {}).forEach(function (town) { d.houses[town].forEach(function (x) { houses.push({ name: x[1], id: String(x[0]), town: town, hall: !!x[2] }); }); });
    return {
      creature: (d.creatures || []).map(function (x) { return { name: x[0], race: x[1], alt: words(x[2]), pic: pics("creatures", x[2]), show: show(x[2]), hp: x[3], xp: x[4] }; })
        .concat((d.races || []).map(function (x) { return { name: title(x[0]), alt: words(x[1]), pic: pics("creatures", x[1]), show: show(x[1]), kills: true }; })),
      boss: (d.bosses || []).map(function (x) { return { name: x[0], alt: words(x[1]), pic: pics("creatures", x[1]), show: show(x[1]) }; }),
      item: (d.items || []).map(function (x) { return { name: x[0], alt: words(x[1]), pic: pics("items", x[1]), n: x[2] }; }),
      spell: (d.spells || []).map(function (x) { return { name: x[0], id: x[3] === 0 ? "" : x[1], words: x[2], image: x[3] === 0 ? "" : "https://static.tibia.com/images/library/" + x[1] + ".png" }; }),
      house: houses,
      place: (d.places || []).map(function (x) { return { name: x[0], at: x[1] ? [x[1], x[2], x[3]] : null, npc: !!x[4], area: (d.areas || [])[x[5]] || "" }; })
    };
  }
  var SMALL = /^(of|the|and|in|on|to|from|with|a|an|for)$/i;
  /** One way of writing creature names, which the sources write in several ("flimsy lost souls", "Acolytes Of The Cult"). */
  function title(name) {
    return clean(name).split(" ").map(function (w, i) {
      return i && SMALL.test(w) ? w.toLowerCase() : w.charAt(0).toUpperCase() + w.slice(1);
    }).join(" ");
  }
  var indexP = null, loaded = null;
  /** The items of assets/search.json per type; loaded once, tried again after a failure. */
  function index() {
    if (indexP) return indexP;
    if (!env.fetch || !find.index) return Promise.reject(new Error("no index"));
    indexP = env.fetch(find.index, { credentials: "omit" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
      .then(function (d) { loaded = fromIndex(d); if (!trackerPath("kills")) loaded.creature = loaded.creature.filter(function (x) { return !x.kills; }); return loaded; });
    indexP.catch(function () { indexP = null; });
    return indexP;
  }

  // ------------------------------------------------------------------ addresses
  function rememberedWorld() { return clean(readKey(WORLD_KEY)) || defaultWorld; }
  /**
   * The hash route of a search: item is the typed text or {q|name, race|id, world, town}. A route whose key is missing (a creature
   * typed but not picked) opens the type's list, filtered by the text (browse), or "" when there is none (an empty name).
   */
  function routeFor(type, item) {
    if (!known(type)) return "";
    var entry = byType[type];
    if (item == null || typeof item !== "object") item = { q: item };
    var q = clean(item.q != null ? item.q : item.name);
    if (type === "item" && q) return "#/creatures?loot=" + encodeURIComponent(q);
    if (type === "boss") return "#/bosses" + (q ? "?q=" + encodeURIComponent(q) : "");
    if (type === "house" && /^\d+$/.test(item.id || "")) return "#/house/" + encodeURIComponent(clean(item.world) || rememberedWorld()) + "/" + item.id;
    var values = { q: q, name: q, race: item.race || item.id, id: item.id, world: clean(item.world) || q || rememberedWorld(), town: clean(item.town) || defaultTown };
    var missing = false;
    var path = entry.route.split("/").map(function (seg) {
      var m = /^\{(\w+)\}$/.exec(seg);
      if (!m) return seg;
      var v = values[m[1]];
      if (v == null || String(v) === "") { missing = true; return ""; }
      return encodeURIComponent(String(v));
    }).join("/");
    if (missing) return entry.browse ? listRoute(type, q) : "";
    return "#/" + path;
  }
  /** The list page of a type, filtered by the text. */
  function listRoute(type, q) { var e = byType[type]; return e && e.browse ? "#/" + e.browse + (clean(q) ? "?q=" + encodeURIComponent(clean(q)) : "") : ""; }
  // A local test address (?api=) stays in links to the tracker pages.
  function localApi() {
    var LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])$/, loc = env.location, m = loc && LOCAL.test(loc.hostname) && /[?&]api=([^&#]*)/.exec(loc.search);
    try { var u = m && new URL(decodeURIComponent(m[1])); return u && LOCAL.test(u.hostname) ? u.href.replace(/\/?$/, "/") : ""; } catch (e) { return ""; }
  }
  function trackerPath(key) { return (find.paths || {})[key] || ""; }
  function trackerHref(key, query) { var api = localApi(); return trackerPath(key) + "?" + query + (api ? "&api=" + encodeURIComponent(api) : ""); }
  /**
   * Where a found thing opens, relative to this page: a data view, or a page of the recorded statistics for what Tibia.com's library
   * does not have (a boss, a creature that is only in the kill statistics).
   */
  function hrefFor(type, item) {
    if (type === "page") return item.href || "";
    if (type === "wiki") return "https://tibia.fandom.com/wiki/Special:Search?query=" + encodeURIComponent(clean(item.q));
    var name = clean(item.q != null ? item.q : item.name);
    if (type === "place") return find.map ? find.map + (item.at ? "#" + item.at.join(",") + ":2" : name ? "?find=" + encodeURIComponent(name) : "") : "";
    if (type === "boss" && name && trackerPath("bosses")) return trackerHref("bosses", "boss=" + encodeURIComponent(name));
    if (type === "boss" && name && trackerPath("kills")) return trackerHref("kills", "race=" + encodeURIComponent(name.toLowerCase()));
    if (type === "creature" && name && (item.kills || item.id === "kills") && trackerPath("kills")) return trackerHref("kills", "race=" + encodeURIComponent(name.toLowerCase()));
    var hash = routeFor(type, item);
    return hash ? (sitePaths.tibiaHash || "") + hash : "";
  }

  // ------------------------------------------------------------------ characters and guilds: the tracker API
  var MANY = 50, KEPT = 300, LEAST = { character: 1, guild: 3 };
  var answers = Object.create(null), kept = 0;   // kind + text -> items with .total: all there are, when it is no more than their number
  var famous = null, famousP = null;             // the characters of assets/players.json, highest level first
  /** Text that can be part of a character's or guild's name. */
  function nameLike(text) { return /^[A-Za-z\u00c0-\u024f][A-Za-z\u00c0-\u024f '.\-]{0,28}$/.test(clean(text)); }
  /** Whether a name begins with the text: accents aside, and apostrophes too unless the text has one ("rock" finds "Roc'ky", "roc'" not "Rocky"). */
  function begins(name, text) {
    var q = normalize(text);
    return normalize(name).indexOf(q) === 0 || (q === plain(text) && plain(name).indexOf(q) === 0);
  }
  function list(items, total) { items.total = total == null ? items.length : total; return items; }
  /** The exact name first, then the highest level; without a level last. */
  function byLevel(items, text) {
    var q = normalize(text);
    function first(x) { return normalize(x.name) === q ? 0 : 1; }
    return items.map(function (x, i) { return { x: x, i: i }; }).sort(function (a, b) { return first(a.x) - first(b.x) || (b.x.level || 0) - (a.x.level || 0) || a.i - b.i; }).map(function (o) { return o.x; });
  }
  /**
   * What is known without a request: {items, done}. done: asking would add nothing. The names come from the answers to this text and to
   * its beginnings, each sorted like a new answer would be, so an answer that arrives only adds names below (and the exact one on top).
   */
  function knownPeople(type, text) {
    var q = normalize(text), items = [], seen = Object.create(null), i, a;
    if (!nameLike(text) || (LEAST[type] || 1) > q.length) return { items: list([]), done: true };
    function add(x) { var n = normalize(x.name); if (!seen[n] && begins(x.name, text)) { seen[n] = true; items.push(x); } }
    for (i = q.length; i > 0; i--) {
      a = answers[type + ":" + q.slice(0, i)];
      if (!a) continue;
      if (i === q.length) return { items: a, done: true };
      a.forEach(add);
      if (a.total <= a.length) return { items: list(type === "character" ? byLevel(items, text) : items), done: true };
    }
    if (type === "character" && famous) famous.forEach(add);
    items = list(type === "character" ? byLevel(items, text) : items);
    items.partial = true;
    return { items: items, done: type === "character" && q.length < 3 && items.length >= MAX };
  }
  /** The best known characters, for one or two letters; loaded once, tried again after a failure. */
  function loadFamous() {
    if (famous || !find.players || !env.fetch) return Promise.resolve();
    if (!famousP) {
      famousP = env.fetch(find.players, { credentials: "omit" }).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); })
        .then(function (d) { famous = (d.names || []).filter(str).map(function (n) { return { name: n }; }); });
      famousP = famousP.then(null, function () { famousP = null; });
    }
    return famousP;
  }
  function people() { return localApi() || find.api || ""; }
  function askList(path, type, signal) {
    return env.fetch(people() + path, { signal: signal, credentials: "omit", headers: { Accept: "application/json" } }).then(function (r) {
      if (!r.ok) throw new Error("HTTP " + r.status);
      return r.json();
    }).then(function (j) {
      if (!j || !Array.isArray(j.data)) throw new Error("malformed");
      var items = j.data.filter(function (x) { return x && str(x.name); }).map(function (x) {
        return type === "guild" ? { name: x.name, world: x.world, members: x.members, rec: x } : { name: x.name, world: x.world, level: x.level, vocation: x.vocation, rec: x };
      });
      return list(items, Math.max(items.length, (j.meta && j.meta.total) || 0));
    });
  }
  /**
   * Characters whose name starts with the text. First by name: that is quick for the tracker however few there are, and it has the exact
   * name. When there are more than fit in one answer, a second question brings those with the highest levels (sorting by level is slow
   * for the tracker only when few names fit).
   */
  function askCharacters(text, signal) {
    var path = "characters?q=" + encodeURIComponent(clean(text)) + "&limit=" + MANY;
    return askList(path + "&sort=name&dir=asc", "character", signal).then(function (all) {
      if (all.total <= all.length) return list(byLevel(all, text));
      return askList(path + "&sort=level&dir=desc", "character", signal).then(function (best) {
        var q = normalize(text), exact = all.filter(function (x) { return normalize(x.name) === q; })[0];
        if (exact) best = [exact].concat(best.filter(function (x) { return normalize(x.name) !== q; }));
        return list(best, all.total);
      }, function (e) { if (signal && signal.aborted) throw e; return all; });
    });
  }
  /**
   * Characters (the exact name, then the highest level first) or guilds (most members first) whose name starts with the text: a Promise of
   * items with .total. What knownPeople() has completely is not asked for again.
   */
  function suggest(type, text, signal) {
    var q = normalize(text), have = knownPeople(type, text);
    if (have.done) return Promise.resolve(have.items);
    if (!people() || !env.fetch) return Promise.reject(new Error("no tracker"));
    if (type === "character" && q.length < 3 && !famous) return loadFamous().then(function () {
      if (signal && signal.aborted) throw new Error("aborted");
      if (famous) return suggest(type, text, signal);
      var none = list([]);   // too many characters fit one or two letters to ask for them
      none.short = true;
      return none;
    });
    return (type === "guild" ? askList("guilds?q=" + encodeURIComponent(clean(text)) + "&limit=" + MANY + "&sort=members&order=desc", type, signal) : askCharacters(text, signal)).then(function (items) {
      if (++kept > KEPT) { answers = Object.create(null); kept = 1; }
      answers[type + ":" + q] = items;
      return items;
    });
  }
  /** A name cut where the text stands in it, [before, the text, after], or null: for marking what was typed. */
  function parts(name, text) {
    var q = normalize(text), i, k, hit;
    function at(skip) {
      var letters = String(name).split("").map(function (c) { return skip && /['\u2019]/.test(c) ? "" : (c.normalize ? c.normalize("NFD").replace(MARKS, "") : c).toLowerCase(); });
      for (i = 0; i < letters.length; i++) {
        if (letters[i] === "" || (i && letters.slice(0, i).join("") !== "" && /[a-z0-9]/.test(letters[i - 1]))) continue;   // where a word begins
        for (k = i, hit = ""; k < letters.length && hit.length < q.length; k++) hit += letters[k];
        if (hit === q) return [name.slice(0, i), name.slice(i, k), name.slice(k)];
      }
      return null;
    }
    return q ? at(false) || at(true) : null;
  }

  // ------------------------------------------------------------------ recent searches
  var memory = null;   // set when storage cannot be written: the recent searches then last for this page only
  function valid(r) {
    return !!r && typeof r === "object" && known(r.type) && typeof r.q === "string" && clean(r.q) !== "" && r.q.length <= 100 &&
      (r.id == null || typeof r.id === "string" || typeof r.id === "number");
  }
  function tidy(r) {
    var out = { type: r.type, q: clean(r.q) };
    if (r.id != null && String(r.id) !== "") out.id = String(r.id);
    return out;
  }
  function readRecents() {
    if (memory) return memory.slice();
    var list;
    try { list = JSON.parse(readKey(KEY) || "[]"); } catch (e) { list = []; }
    return Array.isArray(list) ? list.filter(valid).map(tidy).slice(0, MAX_RECENT) : [];
  }
  function saveRecents(list) { memory = writeKey(KEY, JSON.stringify(list)) ? null : list; }
  function addRecent(r) {
    if (!valid(r)) return readRecents();
    var entry = tidy(r), n = normalize(entry.q);
    var list = [entry].concat(readRecents().filter(function (x) { return !(x.type === entry.type && normalize(x.q) === n); })).slice(0, MAX_RECENT);
    saveRecents(list);
    return list.slice();
  }
  function clearRecents() { memory = writeKey(KEY, null) ? null : []; }

  /** A name as an element with what was typed marked in it (also for name-field.js). */
  function nameOf(doc, name, text) {
    var box = doc.createElement("span"), cut = parts(name, text), hit;
    box.className = "search-option-name";
    if (!cut) { box.textContent = name; return box; }
    if (cut[0]) box.appendChild(doc.createTextNode(cut[0]));
    hit = doc.createElement("mark");
    hit.className = "search-hit";
    hit.textContent = cut[1];
    box.appendChild(hit);
    if (cut[2]) box.appendChild(doc.createTextNode(cut[2]));
    return box;
  }

  // ------------------------------------------------------------------ the header search (browser only)
  function mount(win) {
    var doc = win.document;
    if (!doc) return;
    var TF = win.TF || {};
    var t = TF.t || function (k) { return k; };
    var nf = win.Intl ? new Intl.NumberFormat(TF.intl || "en-US") : { format: String };
    var rules = win.Intl && Intl.PluralRules ? new Intl.PluralRules(TF.intl || "en-US") : { select: function (n) { return n === 1 ? "one" : "other"; } };

    function go(href) {
      if (win.TFNav && win.TFNav.closeDrawer) win.TFNav.closeDrawer(false);
      if (href.charAt(0) === "#") {
        if (win.location.hash !== href) win.location.hash = href;
      } else win.location.href = href;
    }
    function remember(type, item) {
      var q = clean(item.name != null ? item.name : item.q);
      if (q && known(type)) addRecent({ type: type, q: q, id: item.kills ? "kills" : item.race || item.id });
    }

    // Any other search form a page may add: data-search-form="<type>", the same routes and recent searches (no page has one now).
    Array.prototype.forEach.call(doc.querySelectorAll("form[data-search-form]"), function (f) {
      f.addEventListener("submit", function (e) {
        e.preventDefault();
        var type = f.getAttribute("data-search-form"), field = f.querySelector("input");
        var href = clean(field.value) ? hrefFor(type, { q: field.value }) : "";
        if (!href) { field.focus(); return; }
        remember(type, { q: field.value });
        go(href);
      });
    });

    var form = doc.querySelector("form[data-global-search]");
    if (!form) return;
    var select = form.querySelector("[data-search-type]"), input = form.querySelector("[data-search-input]");
    var popup = form.querySelector("[data-search-popup]"), listbox = popup.querySelector("[role=listbox]");
    var titleEl = popup.querySelector("[data-search-title]"), status = popup.querySelector("[data-search-status]");
    var clearBtn = popup.querySelector("[data-search-clear]");
    var worlds = { items: null, promise: null, error: null }, names = { items: null, promise: null, error: null };
    var NOBODY = { text: "", character: null, guild: null, waiting: false, failed: false };
    var remote = NOBODY, remoteTimer = null, remoteCtl = null, remoteP = null;
    var shown = [];          // the options: {type, item, recent, more, direct}
    var active = -1, open = false, announceTimer = null;
    var asked = "";          // the text for which Enter was not clear: the list says so

    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", listbox.id);

    function type() { return Object.prototype.hasOwnProperty.call(byType, select.value) ? select.value : ALL; }
    function typeLabel(x) { return t("js.searchBox.type." + x); }
    function wants(x) { return type() === ALL || type() === x || (type() === "house" && x === "world"); }
    function wantsNames() { return type() === ALL || (byType[type()] || {}).list === "index" || type() === "house"; }
    function wantsPeople() { return type() === ALL || type() === "character" || type() === "guild"; }
    function updateType() {
      var text = t("js.searchBox.placeholder." + type());
      input.placeholder = text;
      input.setAttribute("aria-label", text);
    }
    var ERR = { notfound: "js.errNotFound", invalid: "js.errInvalid", network: "js.errNetwork", server: "js.errServer", ratelimit: "js.errRateLimit", malformed: "js.errMalformed" };

    // The pages of this site, by their names in the menu drawer.
    var pages = null;
    function pageItems() {
      if (!pages) {
        var seen = Object.create(null);
        pages = Array.prototype.map.call(doc.querySelectorAll("a.drawer-link[href], .drawer-links a[href]"), function (a) {
          var use = a.querySelector("use"), label = clean(a.textContent);
          if (a.target === "_blank" || seen[label]) return null;
          seen[label] = true;
          return { name: label, link: a, find: (a.getAttribute("data-find") || "").split(", "), icon: use ? use.getAttribute("href") : "" };
        }).filter(Boolean);
      }
      pages.forEach(function (p) { p.href = p.link.getAttribute("href"); });   // links to a world follow the visitor's last world
      return pages;
    }

    /** Loads a list once; the popup is drawn again when it is there or has failed. */
    function load(box, ask) {
      if (box.items) return Promise.resolve(box.items);
      if (!box.promise) {
        box.error = null;
        box.promise = ask().then(function (items) { box.items = items; box.promise = null; render(); return items; },
          function (e) { box.promise = null; box.error = e || {}; render(); return null; });
      }
      return box.promise;
    }
    function ensure() {
      return Promise.all([
        wants("world") && win.TFData ? load(worlds, function () { return win.TFData.get("worlds", []).then(function (r) { return worldItems(r.data); }); }) : null,
        wantsNames() ? load(names, index) : null,
        type() === "character" ? loadFamous() : null]);
    }

    /**
     * Characters and guilds: at once what is known already, the rest once typing has paused; the promise is done when the answers for
     * this text are there.
     */
    function askPeople(now) {
      var text = clean(input.value), key = normalize(text) + "|" + type(), kinds = ["character", "guild"].filter(wants), have = {};
      if (!kinds.length || !nameLike(text)) {
        clearTimeout(remoteTimer);
        if (remoteCtl) remoteCtl.abort();
        remote = NOBODY;
        remoteP = null;
        return Promise.resolve();
      }
      if (remote.text === key && (!now || !remote.waiting || remote.sent)) return remoteP || Promise.resolve();
      clearTimeout(remoteTimer);
      if (remoteCtl) remoteCtl.abort();
      kinds.forEach(function (k) { have[k] = knownPeople(k, text); });
      var open = kinds.filter(function (k) { return !have[k].done; });
      var mine = remote = { text: key, character: have.character ? have.character.items : null, guild: have.guild ? have.guild.items : null, waiting: open.length > 0, failed: false };
      if (!open.length) { remoteP = null; return Promise.resolve(); }
      var ctl = remoteCtl = win.AbortController ? new win.AbortController() : null;
      remoteP = new Promise(function (resolve) {
        remoteTimer = setTimeout(function () {
          mine.sent = true;
          Promise.all(open.map(function (k) {
            return suggest(k, text, ctl && ctl.signal).then(function (items) { mine[k] = items; }, function () { mine.failed = true; });
          })).then(function () {
            if (mine !== remote) return resolve();
            mine.waiting = false;
            remoteP = null;
            render();
            resolve();
          });
        }, now ? 0 : 200);
      });
      return remoteP;
    }

    function announce(text) {
      clearTimeout(announceTimer);
      if (TF.announce && text) announceTimer = setTimeout(function () { TF.announce(text); }, 700);
    }
    function options() { return listbox.querySelectorAll("[role=option]"); }
    function setActive(i) {
      var opts = options();
      active = i < 0 || !opts.length ? -1 : i % opts.length;
      Array.prototype.forEach.call(opts, function (o, j) { o.setAttribute("aria-selected", j === active ? "true" : "false"); });
      if (active >= 0) {
        input.setAttribute("aria-activedescendant", opts[active].id);
        if (opts[active].scrollIntoView) opts[active].scrollIntoView({ block: "nearest" });
      } else input.removeAttribute("aria-activedescendant");
    }
    function close() {
      open = false;
      popup.hidden = true;
      input.setAttribute("aria-expanded", "false");
      setActive(-1);
    }

    function el(tag, cls, text) { var x = doc.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; }
    /** The picture of a find: the game's own, a spell's icon, a page's symbol, or a symbol of its kind. */
    var ICONS = { character: "user", guild: "users", world: "globe", house: "house", creature: "paw-print", boss: "crown", item: "package", spell: "wand-sparkles", page: "arrow-right", wiki: "book-open" };
    function picture(o) {
      var box = el("span", "search-option-pic"), file = o.item.show || o.item.pic, src = file ? (find.images || "") + file + ".webp" : o.item.image || "";
      box.setAttribute("aria-hidden", "true");
      function symbol() {
        var NS = "http://www.w3.org/2000/svg", svg = doc.createElementNS(NS, "svg"), use = doc.createElementNS(NS, "use");
        svg.setAttribute("class", "ic");
        use.setAttribute("href", !o.recent && !o.more && o.item.icon || (find.icons || "") + "#i-" + (o.recent ? "clock" : o.more ? "search" : ICONS[o.type]));
        svg.appendChild(use);
        box.textContent = "";
        box.appendChild(svg);
      }
      if (o.recent || !src) { symbol(); return box; }
      var img = el("img");
      img.alt = "";
      img.decoding = "async";
      if (o.item.image) img.referrerPolicy = "no-referrer";
      img.addEventListener("error", symbol);
      img.src = src;
      box.appendChild(img);
      return box;
    }
    function meta(o) {
      var x = o.item;
      if (o.type === "wiki") return t("js.searchBox.wikiNote");
      if (o.recent || o.near) return typeLabel(o.type);
      if (o.more || o.direct) return "";
      if (o.type === "character") return [x.level ? t("js.levelVocation", { level: nf.format(x.level), vocation: x.vocation && x.vocation !== "None" ? x.vocation : "" }).trim() : "", x.world].filter(Boolean).join(" · ");
      if (o.type === "guild") return [x.members ? t("js.searchBox.members." + rules.select(x.members), { n: nf.format(x.members) }) : "", x.world].filter(Boolean).join(" · ");
      if (o.type === "creature") return x.hp ? t("js.finder.hpXp", { hp: nf.format(x.hp), xp: nf.format(x.xp) }) : t("js.searchBox.killsOnly");
      if (o.type === "item") return t("js.searchBox.drops." + rules.select(x.n), { n: nf.format(x.n) });
      if (o.type === "place") return [x.npc ? "NPC" : "", x.area].filter(Boolean).join(" · ") || t("js.searchBox.group.place");
      if (o.type === "house") return x.town ? x.town + " · " + rememberedWorld() : t("js.toolHouses");
      if (o.type === "boss") return type() === "creature" ? typeLabel("boss") : "";
      return o.type === "spell" ? x.words : "";
    }
    function option(o, i) {
      var li = el("li", "search-option" + (o.more ? " search-option-more" : ""));
      li.id = listbox.id + "-" + i;
      li.setAttribute("role", "option");
      li.setAttribute("aria-selected", "false");
      li.appendChild(picture(o));
      var text = el("span", "search-option-text"), m = meta(o);
      text.appendChild(o.more || o.direct || o.recent ? el("span", "search-option-name", o.more ? t("js.searchBox.showAll", { n: nf.format(o.more) }) : o.direct ? t("js.searchBox.open." + o.type, { name: o.item.q }) : o.item.q) : nameOf(doc, o.item.name, input.value));
      if (m) text.appendChild(el("span", "search-option-meta", m));
      li.appendChild(text);
      return li;
    }
    /** The lists as they are now, for groups() and near(). */
    function lists() {
      var n = names.items || {}, out = {}, k = type();
      ["creature", "boss", "item", "spell", "house", "place"].forEach(function (x) { if (k === ALL || k === x || (k === "creature" && x === "boss")) out[x] = n[x]; });
      if (wants("world")) out.world = worlds.items;
      if (k === ALL) out.page = pageItems();
      if (wants("character")) out.character = remote.character;
      if (wants("guild")) out.guild = remote.guild;
      return out;
    }
    /** A find as an option; with "House" chosen, a world stands for its houses. */
    function findOf(kind, item) { return kind === "world" && type() === "house" ? { type: "house", item: { name: item.name, world: item.name } } : { type: kind, item: item }; }
    /** Where all results of a group are listed, or "" when there is no such page. */
    function allOf(kind, text) {
      if (kind === "item") return hrefFor("item", { q: text });
      if (kind === "character" && trackerPath("directory")) return trackerHref("directory", "q=" + encodeURIComponent(text) + "&sort=level&dir=desc");
      if (kind === "boss" && trackerPath("bosses")) return trackerHref("bosses", "q=" + encodeURIComponent(text));
      if (kind === "guild" && trackerPath("guilds")) return trackerHref("guilds", "q=" + encodeURIComponent(text));
      return listRoute(kind, text) ? (sitePaths.tibiaHash || "") + listRoute(kind, text) : "";
    }

    /** Rebuilds the popup from the field: recent searches when empty, else what was found, or the state of the lists. */
    function render() {
      var focused = doc.activeElement === input || popup.contains(doc.activeElement);
      var text = clean(input.value), kind = type(), notes = [], retry = null, recent = false, blocks = [];
      var before = active >= 0 ? shown[active] : null;
      shown = [];
      if (!text) {
        shown = readRecents().map(function (r) { return { type: r.type, item: r, recent: true }; });
        recent = shown.length > 0;
        blocks = [{ options: shown }];
      } else {
        var found = groups(lists(), text, kind === ALL ? PER_GROUP : MAX);
        blocks = found.map(function (g) {
          var opts = g.items.map(function (item) { return findOf(g.type, item); });
          if (g.total > opts.length && !(person(g.type) && remote[g.type].partial) && allOf(g.type, text)) opts.push({ type: g.type, item: { q: text }, more: g.total });
          return { type: g.type, options: opts };
        });
        if (!found.length && text.length > 3 && !remote.waiting) {
          var close = near(lists(), text, 4);
          if (close.length) blocks.push({ type: "near", options: close.map(function (x) { var o = findOf(x.type, x.item); o.near = true; return o; }) });
        }
        if (wantsPeople() && nameLike(text) && text.length >= 2) {
          var direct = ["character", "guild"].filter(function (k) { return wants(k) && !resolve(remote[k], text); }).map(function (k) { return { type: k, item: { q: text }, direct: true }; });
          if (direct.length) blocks.push({ type: "direct", options: direct });
        }
        if ((kind === ALL || kind === "item") && text.length > 2 && !named(lists(), text, thing)) blocks.push({ type: "wiki", options: [{ type: "wiki", item: { q: text }, direct: true }] });
        shown = blocks.reduce(function (all, b) { return all.concat(b.options); }, []);
        var failed = wantsNames() && names.error ? names.error : wants("world") && worlds.error ? worlds.error : null;
        if (failed) { notes.push(t(Object.prototype.hasOwnProperty.call(ERR, failed.kind) ? ERR[failed.kind] : "js.searchBox.listFailed")); retry = true; }
        else if ((wantsNames() && names.promise) || (wants("world") && worlds.promise)) notes.push(t("js.loading"));
        if (wantsPeople()) {
          if (remote.waiting && !shown.some(function (o) { return person(o.type) && !o.direct; })) notes.push(t("js.searchBox.asking"));
          else if (remote.failed) notes.push(t("js.searchBox.noNames"));
          else if (kind !== ALL && normalize(text).length < 3 && !(remote[kind] || []).length) notes.push(t("js.searchBox.threeLetters"));
        }
        var hits = shown.filter(function (o) { return !o.direct && !o.more; }).length;
        if (!hits && !notes.length) notes.push(t(kind === "character" ? "js.searchBox.noPlayers" : "js.searchBox.noMatches"));
        if (asked === text && !notes.length) notes.push(t("js.searchBox.choose"));
        announce(hits && asked !== text ? t("js.searchBox.count", { n: hits }) : notes.join(" "));
      }
      listbox.textContent = "";
      var n = 0;
      blocks.forEach(function (b) {
        var into = listbox;
        if ((kind === ALL || b.type === "near") && b.type && b.options.length) {
          var group = el("li", "search-group"), head = el("span", "search-group-title", t("js.searchBox.group." + b.type));
          head.id = listbox.id + "-g-" + b.type;
          group.setAttribute("role", "group");
          group.setAttribute("aria-labelledby", head.id);
          into = el("ul", "search-group-list");
          into.setAttribute("role", "presentation");
          group.appendChild(head);
          group.appendChild(into);
          listbox.appendChild(group);
        }
        b.options.forEach(function (o) { into.appendChild(option(o, n++)); });
      });
      listbox.classList.toggle("search-options-grouped", kind === ALL && !!text);
      listbox.hidden = !shown.length;
      listbox.setAttribute("aria-label", recent ? t("js.searchBox.recent") : t("js.searchBox.suggestions"));
      titleEl.hidden = !recent;
      clearBtn.hidden = !recent;
      status.textContent = "";
      status.hidden = !notes.length;
      if (notes.length) {
        status.appendChild(el("span", "", notes.join(" ")));
        if (retry) {
          var b = el("button", "btn search-retry", t("js.retry"));
          b.type = "button";
          b.addEventListener("click", function () { input.focus(); ensure(); render(); });
          status.appendChild(b);
        }
      }
      open = focused && (shown.length > 0 || notes.length > 0);
      popup.hidden = !open;
      input.setAttribute("aria-expanded", open ? "true" : "false");
      if (open) fit();
      // Characters arrive after the rest: the option chosen with the arrow keys stays the active one.
      active = -1;
      input.removeAttribute("aria-activedescendant");
      if (before && text) shown.some(function (o, i) {
        if (o.type !== before.type || !!o.more !== !!before.more || !!o.direct !== !!before.direct || (o.item !== before.item && o.item.q !== before.item.q)) return false;
        if (o.item !== before.item && !o.more && !o.direct) return false;
        setActive(i);
        return true;
      });
    }
    /** The popup ends above the phone's keyboard. */
    function fit() {
      var v = win.visualViewport, room = (v ? v.height + v.offsetTop : win.innerHeight) - popup.getBoundingClientRect().top - 8;
      popup.style.maxHeight = Math.max(180, Math.round(room)) + "px";
    }
    if (win.visualViewport) win.visualViewport.addEventListener("resize", function () { if (open) fit(); });

    function finish(kind, item) {
      var href = hrefFor(kind, item);
      if (!href) { input.focus(); return; }
      remember(kind, item);
      close();
      go(href);
    }
    function choose(i) {
      var o = shown[i];
      if (!o) return;
      if (o.more) { close(); go(allOf(o.type, o.item.q)); return; }
      if (o.recent && type() !== ALL) { select.value = o.type; updateType(); }
      input.value = o.item.q != null ? o.item.q : o.item.name;
      finish(o.type, o.item);
    }
    /** With one type chosen: what Enter opens for the typed text, from the lists as they are: {type, item} or null. */
    function best(text, exactOnly) {
      var g = groups(lists(), text, 1)[0];
      return g && (!exactOnly || g.rank === 0) ? findOf(g.type, g.items[0]) : null;
    }
    function wait(promise, ms) { return Promise.race([promise, new Promise(function (r) { setTimeout(r, ms); })]); }
    /** Several things could be meant: the list stays open (or opens again after a click on "Search"), its first entry marked. */
    function letChoose(text) {
      asked = text;
      if (doc.activeElement !== input) input.focus();
      render();
      setActive(0);
    }
    /** Enter without an active option: what decide() or the chosen type finds, never a silent nothing. */
    function submitTyped() {
      var kind = type(), text = clean(input.value);
      if (!text) {   // nothing typed: a list to browse, if the type has one
        var list = kind === ALL ? "" : hrefFor(kind, {});
        if (list) { close(); go(list); } else input.focus();
        return;
      }
      if (kind === "character" || kind === "guild") { finish(kind, { q: text }); return; }
      ensure().then(function () {
        if (clean(input.value) !== text) return null;
        if (kind === ALL || kind === "house") {   // an exact name of the game need not wait for the guilds and characters (an item's does)
          var hit = named(lists(), text, thing);
          return hit && hit.type !== "item" ? findOf(hit.type, hit.item) : wait(askPeople(true), 2500).then(function () { var x = decide(lists(), text); return x && findOf(x.type, x.item); });
        }
        var exact = best(text, true);
        // "Ferumbras" typed as an item or a spell is still the boss: an exact name of another kind goes before a similar one.
        if (!exact && names.items) {
          var other = groups(names.items, text, 1)[0];
          if (other && other.rank === 0) return { type: other.type, item: other.items[0] };
        }
        return exact || best(text);
      }).then(function (hit) {
        if (clean(input.value) !== text) return;
        if (hit) { finish(hit.type, hit.item); return; }
        if (kind === ALL || kind === "house") { letChoose(text); return; }
        close();
        if (kind === "place") { go(hrefFor(kind, { q: text })); return; }
        go((sitePaths.tibiaHash || "") + (kind === "item" ? routeFor(kind, text) : listRoute(kind, text)));
      });
    }

    form.addEventListener("submit", function (ev) { ev.preventDefault(); submitTyped(); });
    select.addEventListener("change", function () {
      try { win.sessionStorage.setItem("tf-search-type", select.value); } catch (e) { /* chosen for this page only */ }
      updateType();
      close();
    });
    function typed() { ensure(); askPeople(false); render(); }
    input.addEventListener("focus", typed);
    input.addEventListener("input", function () { active = -1; asked = ""; typed(); });
    input.addEventListener("keydown", function (ev) {
      if (ev.isComposing) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!open) render();
        if (open) setActive(ev.key === "ArrowDown" ? active + 1 : active > 0 ? active - 1 : options().length - 1);   // around the ends
      } else if (ev.key === "Enter") {
        if (open && active >= 0) { ev.preventDefault(); choose(active); }
      } else if (ev.key === "Escape") {
        if (open) { ev.preventDefault(); ev.stopPropagation(); close(); }
        else if (input.value) { ev.preventDefault(); input.value = ""; }
      } else if (ev.key === "Tab") {
        // Tab moves into an open popup's buttons ("Clear Recent Searches", "Try again"; they follow the field in the
        // DOM), so they are reachable by keyboard; otherwise Tab closes the popup.
        if (!(open && !ev.shiftKey && popupButtons().length)) close();
      }
    });
    function popupButtons() {
      return Array.prototype.filter.call(popup.querySelectorAll("button"), function (b) { return !b.disabled && b.getClientRects().length > 0; });
    }
    // Escape on a popup button closes the popup and returns to the field.
    popup.addEventListener("keydown", function (ev) {
      if (ev.key === "Escape") { ev.preventDefault(); ev.stopPropagation(); input.focus(); close(); }
    });
    // A press anywhere in the popup keeps the focus in the field (aria-activedescendant pattern). Safari and Firefox do not
    // focus a clicked button, so without this the field would blur and close the popup before the click arrives.
    popup.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
    listbox.addEventListener("click", function (ev) {
      var li = ev.target.closest && ev.target.closest("[role=option]");
      if (li) choose(Array.prototype.indexOf.call(options(), li));
    });
    clearBtn.addEventListener("click", function () {
      clearRecents();
      input.focus();
      render();
      if (TF.announce) TF.announce(t("js.searchBox.cleared"));
    });
    form.addEventListener("focusout", function (ev) {
      if (!ev.relatedTarget || !popup.contains(ev.relatedTarget)) {
        if (ev.relatedTarget !== input) close();
      }
    });
    doc.addEventListener("click", function (ev) { if (open && !form.contains(ev.target)) close(); });

    // The type chosen in this tab stays chosen on the next page; a new visit starts with everything.
    try {
      var kept = win.sessionStorage.getItem("tf-search-type");
      if (kept && Object.prototype.hasOwnProperty.call(byType, kept)) select.value = kept;
    } catch (e) { /* storage blocked */ }
    // On the Tibia page the header shows the character or guild being viewed, so a misspelt name can be corrected.
    function syncFromRoute() {
      if (doc.activeElement === input) return;
      var m = /^#\/(character|guild)\/([^/]+)\/?$/.exec(win.location.hash);
      if (!m || !known(m[1])) return;
      try { input.value = decodeURIComponent(m[2]); } catch (e) { return; }
      if (type() !== ALL) { select.value = m[1]; updateType(); }
    }
    if (doc.body.getAttribute("data-page") === "tibia") {
      syncFromRoute();
      win.addEventListener("hashchange", syncFromRoute);
    }
    updateType();
  }

  return {
    normalize: normalize, filter: filter, resolve: resolve, groups: groups, decide: decide, near: near, title: title, worldItems: worldItems, fromIndex: fromIndex, index: index, suggest: suggest,
    known: knownPeople, loadPlayers: loadFamous, people: people, nameLike: nameLike, parts: parts, nameOf: nameOf,
    routeFor: routeFor, listRoute: listRoute, hrefFor: hrefFor, types: entries.map(function (e) { return e.type; }),
    recents: { read: readRecents, add: addRecent, clear: clearRecents, key: KEY, max: MAX_RECENT },
    mount: mount
  };
});
