/*
 * Following without an account: a star on the page of a character, a guild, a world or a creature keeps it in this browser
 * (localStorage "tf-follow", at most 30 entries); the My Tibia page (my.js) and the home page show what is new about them.
 * Nothing is sent anywhere.
 *
 *   TFFollow.button({kind, name, world, id}, {compact})   a star button; every copy on the page shows the same state
 *       kind: "character", "guild", "world" or "creature"; id: the tracker's id of a character or guild, a creature's race key
 *       ("demon"); world: of a character or guild. id and world are optional and are filled in later when they become known.
 *   TFFollow.list(kind?), has(x), add(x) -> "added" | "known" | "full" | "invalid", remove(x), replace(list), clear()
 *   TFFollow.update(x, {name, world, id})   what became known about an entry (a new name, its id)
 *   TFFollow.onChange(fn) -> stop           after every change, also one made in another tab
 *   TFFollow.myWorld(), setMyWorld(name)    the world remembered by the whole site (tf-world)
 *   TFFollow.saved()                        false when this browser keeps nothing (the list then lasts as long as the page)
 *
 * The rules (what is a valid entry, when two entries are the same) are pure functions: tests/unit/follow.test.mjs.
 */
(function (root, factory) {
  var rules = factory();
  if (typeof module === "object" && module.exports) { module.exports = rules; return; }
  root.TFFollow = rules.create(root);
})(typeof self !== "undefined" ? self : this, function () {
  "use strict";
  var KEY = "tf-follow", WORLD_KEY = "tf-world", VERSION = 1, MAX = 30, KINDS = ["character", "guild", "world", "creature"];

  function text(v, max) { return typeof v === "string" ? v.normalize("NFC").replace(/[\u0000-\u001f\u007f\u00a0\s]+/g, " ").trim().slice(0, max) : ""; }

  /** Creature lists use the plural ("Demons", "Wolves"), the boosted creature the singular: one entry for both. */
  function singular(name) {
    return name.replace(/ies$/, "y").replace(/(l|ar|ie|ea)ves$/, "$1f").replace(/(ch|sh|ss|x)es$/, "$1").replace(/men$/, "man").replace(/([^s])s$/, "$1");
  }
  /** Two entries with the same key are the same thing: "character:herox". */
  function keyOf(x) {
    var n = text(x && x.name, 60).toLowerCase();
    return (x && x.kind) + ":" + (x && x.kind === "creature" ? singular(n) : n);
  }
  function same(a, b) { return a.kind === b.kind && ((!!a.id && a.id === b.id) || keyOf(a) === keyOf(b)); }

  /** A valid entry with only the known fields, or null. */
  function clean(x) {
    if (!x || typeof x !== "object" || KINDS.indexOf(x.kind) < 0) return null;
    var name = text(x.name, 60);
    if (!name || /[<>]/.test(name)) return null;
    var out = { kind: x.kind, name: name };
    if (/^[A-Za-z]{2,30}$/.test(x.world || "")) out.world = x.world;
    if (/^[\w-]{1,64}$/.test(x.id || "")) out.id = x.id;
    if (typeof x.added === "number" && isFinite(x.added) && x.added > 0) out.added = Math.floor(x.added);
    return out;
  }
  /** The valid entries of a list, each once, at most MAX. */
  function cleanList(list) {
    var out = [];
    (Array.isArray(list) ? list : []).forEach(function (x) {
      var c = clean(x);
      if (c && out.length < MAX && !out.some(function (y) { return same(c, y); })) out.push(c);
    });
    return out;
  }
  /** The stored text as entries; anything damaged counts as nothing stored. */
  function parse(raw) {
    try { var j = JSON.parse(raw || "null"); return j && typeof j === "object" ? cleanList(j.items) : []; } catch (e) { return []; }
  }
  function format(items) { return JSON.stringify({ v: VERSION, items: items }); }

  /** The exported file, and what an import adds to the entries there are: {items, added, known, left (no room), bad}. */
  function exportText(items, world, iso) { return JSON.stringify({ app: "tibiafoundry.com", type: "my-tibia", v: VERSION, exported: iso, world: world || null, items: items }, null, 2); }
  function importText(raw, items) {
    var j;
    try { j = JSON.parse(raw); } catch (e) { return null; }
    if (!j || j.type !== "my-tibia" || !Array.isArray(j.items)) return null;
    var out = { items: items.slice(), added: 0, known: 0, left: 0, bad: 0, world: /^[A-Za-z]{2,30}$/.test(j.world || "") ? j.world : null };
    j.items.slice(0, 500).forEach(function (x) {
      var c = clean(x);
      if (!c) out.bad++;
      else if (out.items.some(function (y) { return same(c, y); })) out.known++;
      else if (out.items.length >= MAX) out.left++;
      else { out.items.push(c); out.added++; }
    });
    return out;
  }

  /** The browser part: the list kept in w.localStorage, the buttons and the other tabs. */
  function create(w) {
    var doc = w.document, items = null, kept = true, listeners = [];
    function read(key) { try { return w.localStorage.getItem(key); } catch (e) { kept = false; return null; } }
    function write(key, v) {
      try { if (v == null) w.localStorage.removeItem(key); else w.localStorage.setItem(key, v); kept = true; } catch (e) { kept = false; }
    }
    function all() { if (!items) items = parse(read(KEY)); return items; }
    function find(x) { return all().filter(function (y) { return same(x, y); })[0] || null; }
    function changed() {
      Array.prototype.forEach.call(doc.querySelectorAll("[data-follow]"), paint);
      listeners.slice().forEach(function (fn) { fn(); });
    }
    /** Another tab may have changed the list since it was read: every change starts from what is stored now. */
    function change(fn) {
      var stored = read(KEY);
      if (stored != null) items = parse(stored); else all();
      var result = fn();
      write(KEY, items.length ? format(items) : null);
      changed();
      return result;
    }
    function add(x) {
      var c = clean(x);
      if (!c) return "invalid";
      return change(function () {
        if (find(c)) return "known";
        if (items.length >= MAX) return "full";
        if (!c.added) c.added = Date.now();
        items = items.concat([c]);
        return "added";
      });
    }
    function remove(x) { change(function () { items = items.filter(function (y) { return !same(x, y); }); }); }
    function update(x, facts) {
      var old = find(x), next = old && clean({ kind: old.kind, name: facts.name || old.name, world: facts.world || old.world, id: facts.id || old.id, added: old.added });
      if (!next || JSON.stringify(next) === JSON.stringify(old)) return;
      change(function () { items = cleanList(items.map(function (y) { return same(old, y) ? next : y; })); });
    }

    // ---------------------------------------------------------------- the star button
    function t(key, vars) { return w.TF ? w.TF.t(key, vars) : key; }
    function star() {
      var ns = "http://www.w3.org/2000/svg", s = doc.createElementNS(ns, "svg"), u = doc.createElementNS(ns, "use");
      s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-star"); s.appendChild(u);
      return s;
    }
    function paint(b) {
      var x = b.tfFollow;
      if (!x) return;
      var on = !!find(x), label = t(on ? "js.follow.onNamed" : "js.follow.add", { name: x.name });
      b.setAttribute("aria-pressed", on ? "true" : "false");
      b.setAttribute("aria-label", label);
      b.title = on ? t("js.follow.stop", { name: x.name }) : label;
      b.querySelector(".follow-label").textContent = on ? t("js.follow.on") : label;
    }
    function button(x, opts) {
      var c = clean(x);
      if (!c) return doc.createDocumentFragment();
      var b = doc.createElement("button"), label = doc.createElement("span");
      b.type = "button";
      b.className = "btn btn-small follow-btn" + (opts && opts.compact ? " follow-compact" : "");
      b.setAttribute("data-follow", c.kind);
      b.tfFollow = c;
      label.className = "follow-label";
      b.appendChild(star()); b.appendChild(label);
      b.addEventListener("click", function () {
        if (find(c)) { remove(c); if (w.TF) w.TF.announce(t("js.follow.removed", { name: c.name })); return; }
        var r = add(c), note = r === "full" ? t("js.follow.full", { n: MAX }) : t(kept ? "js.follow.added" : "js.follow.notKept", { name: c.name });
        if (w.TF) w.TF.announce(note);
        if (r === "full" || !kept) say(b, note);
      });
      paint(b);
      return b;
    }
    /** What a click could not do, as text beside the button (for a few seconds). */
    function say(b, note) {
      var old = b.parentNode && b.parentNode.querySelector(".follow-note");
      if (old) old.remove();
      var p = doc.createElement("span");
      p.className = "follow-note"; p.setAttribute("aria-hidden", "true"); p.textContent = note;   // announced already
      b.insertAdjacentElement("afterend", p);
      setTimeout(function () { p.remove(); }, 8000);
    }

    if (w.addEventListener) w.addEventListener("storage", function (e) {
      if (e.key !== KEY && e.key !== null) return;
      items = parse(e.key === null ? null : e.newValue);
      changed();
    });

    return {
      KINDS: KINDS, MAX: MAX, rules: rules, keyOf: keyOf, same: same, button: button,
      list: function (kind) { return all().filter(function (x) { return !kind || x.kind === kind; }); },
      has: function (x) { return !!find(x); }, add: add, remove: remove, update: update,
      replace: function (list) { change(function () { items = cleanList(list); }); },
      clear: function () { change(function () { items = []; }); },
      onChange: function (fn) { listeners.push(fn); return function () { listeners = listeners.filter(function (x) { return x !== fn; }); }; },
      saved: function () { try { w.localStorage.setItem("tf-test", "1"); w.localStorage.removeItem("tf-test"); return true; } catch (e) { return false; } },
      myWorld: function () { var v = read(WORLD_KEY); return /^[A-Za-z]{2,30}$/.test(v || "") ? v : ""; },
      setMyWorld: function (v) { write(WORLD_KEY, v || null); if (w.TF && w.TF.worldLinks) w.TF.worldLinks(); }
    };
  }

  var rules = { KEY: KEY, MAX: MAX, KINDS: KINDS, singular: singular, keyOf: keyOf, same: same, clean: clean, cleanList: cleanList, parse: parse, format: format,
    exportText: exportText, importText: importText, create: create };
  return rules;
});
