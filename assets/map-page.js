/*
 * The map page (map/): the controls around the viewer (map-view.js). Search, layers, towns and own places, what was chosen, the
 * address, the keyboard. The rules are in map-rules.js, the texts of the page in templates/map.html; docs/33_Map.md.
 *
 * What is loaded when: map.json and the pieces of the map on view first, then the markers and the names of the areas; the outlines,
 * the extra collections and the bosses when they are asked for. Everything comes from this site (assets/map/), nothing from TibiaMaps.
 *
 * Kept in this browser: "tf-map" (layers, the last view, whether the keyboard steers), "tf-map-places" (own places).
 */
(function () {
  "use strict";
  const TF = window.TF, R = window.TFMapRules, stage = document.getElementById("map");
  if (!TF || !R || !stage) return;
  const cfg = TF.site.map, t = TF.t, root = document.documentElement, TITLE = document.title, NAME = " \u2013 " + document.querySelector("h1").textContent + " \u2013 Tibia Foundry", KEY = "tf-map", PLACES = "tf-map-places";
  const $ = (q) => document.querySelector(q), number = new Intl.NumberFormat(TF.intl);
  const note = $("[data-map-note]"), input = $("#map-q"), results = $("#map-results"), empty = $("[data-map-empty]"), clearer = $("[data-map-clear]"), card = $("#map-card"), coords = $("[data-map-coords]"), tip = $("[data-map-tip]");
  const panels = { layers: $("#map-layers"), places: $("#map-places") };

  // ---------------------------------------------------------------- small helpers
  function h(tag, props) {
    const el = document.createElement(tag);
    Object.keys(props || {}).forEach((k) => {
      const v = props[k];
      if (v == null || v === false) return;
      if (k === "class") el.className = v; else if (k === "text") el.textContent = v; else if (k.slice(0, 2) === "on") el.addEventListener(k.slice(2), v); else el.setAttribute(k, v === true ? "" : v);
    });
    for (let i = 2; i < arguments.length; i++) add(el, arguments[i]);
    return el;
  }
  function add(el, c) { if (c == null || c === false) return; if (Array.isArray(c)) c.forEach((x) => add(el, x)); else el.append(c); }
  function refill(el, ...parts) { el.replaceChildren(); add(el, parts); }
  function icon(name) {
    const s = document.createElementNS("http://www.w3.org/2000/svg", "svg"), u = document.createElementNS("http://www.w3.org/2000/svg", "use");
    s.setAttribute("class", "ic"); s.setAttribute("aria-hidden", "true"); u.setAttribute("href", "#i-" + name); s.append(u);
    return s;
  }
  const outside = (href, text) => h("a", { href: href, target: "_blank", rel: "noopener noreferrer" }, text, h("span", { class: "sr-only", text: " " + t("js.newTab") }));
  function stored(key, fallback) { try { return JSON.parse(localStorage.getItem(key)) || fallback; } catch (e) { return fallback; } }
  function keep(key, value) { try { localStorage.setItem(key, JSON.stringify(value)); return true; } catch (e) { return false; } }
  function message(text, action) { note.hidden = !text; note.replaceChildren(); if (text) add(note, [h("p", { text: text }), action]); }
  const files = {};
  /** One of the recorded files, once; a failed one can be asked for again. */
  function file(name) {
    if (!files[name]) files[name] = fetch(cfg.base + name + ".json?v=" + cfg.v).then((r) => { if (!r.ok) throw new Error(name + " " + r.status); return r.json(); }).catch((e) => { delete files[name]; throw e; });
    return files[name];
  }

  if (!window.TFMapView || !window.ResizeObserver || !window.AbortController || !document.createElement("canvas").getContext("2d")) { stage.dataset.state = "failed"; message(t("map.t.old")); return; }

  // ---------------------------------------------------------------- what is shown
  // id: [group, default]. The first groups are layers of things, "map" is how the map itself is drawn.
  const LAYERS = { services: ["marks", true], ways: ["marks", true], notes: ["marks", true], own: ["marks", true], npcs: ["things", false], houses: ["things", false], bosses: ["things", false], poi: ["more", false], achievements: ["more", false], respawn: ["more", false], events: ["more", false],
    names: ["map", true], ground: ["map", true], outlines: ["map", false], path: ["map", false], exiva: ["map", false], cross: ["map", false], grid: ["map", false] };
  const IDS = Object.keys(LAYERS), DRAWN = ["names", "ground", "outlines", "path", "exiva", "cross", "grid"], PACKS = ["poi", "achievements", "respawn", "events"];
  const KEYS = { ways: "M", names: "N", ground: "U", outlines: "A", path: "P", exiva: "E", cross: "X", grid: "G" };
  const saved = stored(KEY, {}), usual = IDS.filter((id) => LAYERS[id][1]);
  let shown = new Set(Array.isArray(saved.layers) ? saved.layers.filter((id) => LAYERS[id]) : usual), borrowed = false;   // borrowed: from an address, not to be kept
  let keysOn = saved.keys !== false;

  let view = null, meta = null, places = null, all = null, chosen = null, series = null, own = R.accept(stored(PLACES, [])), sent = [];
  let picked = "";   // the world, when this browser keeps nothing
  const counts = {}, floorsOf = (list) => { const out = Array.from({ length: R.FLOORS }, () => []); list.forEach((x) => out[x.z].push(x)); return out; };

  // ---------------------------------------------------------------- start
  const params = new URLSearchParams(location.search), asked = R.read(location.hash) || R.read("#" + (params.get("coords") || "none"));
  if (params.has("embed")) root.classList.add("map-embed");
  if (params.get("markers")) sent = R.unpack(params.get("markers")).map((m) => Object.assign(m, { sent: true }));
  if (asked && asked.layers) { shown = new Set(asked.layers.filter((id) => LAYERS[id])); borrowed = true; }
  if (sent.length) shown.add("own");

  function begin() {
    file("map").then((m) => {
      meta = m;
      view = window.TFMapView.create(stage, {
        meta: m, url: (kind, name) => cfg.base + "tiles/" + kind + "/" + name + ".webp?v=" + cfg.v, icons: cfg.base + "icons.webp?v=" + cfg.v, font: getComputedStyle(document.body).fontFamily,
        picture: (item) => item.pic ? cfg.pictures + "creatures/" + item.pic + ".webp" : null, onSelect: choose, onHover: hover, onView: viewed, onTiles: tiles
      });
      const c = view.canvas;
      c.tabIndex = 0;
      c.setAttribute("role", "application");
      c.setAttribute("aria-label", t("map.t.canvas"));
      const at = asked || (sent[0] ? { x: sent[0].x, y: sent[0].y, z: sent[0].z } : null), before = !at && saved.last && R.within(saved.last) ? saved.last : null, first = at || before || R.HOME;
      view.go(first, first.level != null ? first.level : at ? R.CLOSE : phone() ? 3 : 4);
      buildFloors();
      apply();
      stage.dataset.state = "ready";
      message("");
      if (asked) choose(asked, null, { still: true }); else named();
      things();
      window.TFMapPage = { view: view, choose: choose, layers: () => [...shown], entries: () => all };   // for the tests and the console
    }).catch(() => { stage.dataset.state = "failed"; message(t("map.t.failed"), h("button", { type: "button", class: "btn btn-small", text: t("map.t.again"), onclick: () => { message(t("map.t.loading")); begin(); } })); });
  }
  /** An address that names something instead of a position: ?house=<its number on Tibia.com>, ?find=<a name on the map>. */
  function named() {
    const house = params.get("house"), name = params.get("find");
    if (!house && !name) return;
    index().then((list) => {
      const s = view.state(), hit = house ? list.find((e) => e.kind === "house" && String(e.places[0].id) === house) : R.find(list, name, s, 1)[0];
      if (hit) { const all = R.near(hit.places, s); choose(all[0], all[0], { go: true, series: all }); } else flash(t("map.t.nothing", { text: name || house }));
    }).catch(() => flash(t("map.t.part")));
  }
  function phone() { return matchMedia("(max-width: 639.98px)").matches; }

  /** The markers and the names, after the map: the first picture does not wait for them. */
  function things() {
    file("markers").then((data) => {
      const by = R.markers(data);
      counts.ways = counts.services = counts.notes = 0;
      by.forEach((l) => l.forEach((m) => { counts[R.groupOf(m.icon)]++; }));
      ["ways", "services", "notes"].forEach((g) => view.layer(g, by.map((l) => l.filter((m) => R.groupOf(m.icon) === g)), shown.has(g), g === "services" ? null : g === "ways" ? (_, css) => css >= 2 : (_, css) => css >= 1));
      drawOwn();
      drawLayers();
      identify();
    }).catch(() => {});
    readPlaces().then(() => { identify(); drawLayers(); }).catch(() => {});
  }
  let reading = null;
  function readPlaces() {
    if (reading) return reading;
    return reading = file("places").then((d) => {
      const at = (x, y) => ({ x: x + R.LEFT, y: y + R.TOP });
      const subs = d.subareas.map((s, i) => s.length > 2 ? Object.assign(at(s[2], s[3]), { kind: "area", name: s[0], z: R.GROUND, sub: i, city: / City$/.test(s[0]) ? 1 : 0, also: s[1] >= 0 ? d.areas[s[1]][0] : "" }) : { kind: "area", name: s[0], sub: i, also: s[1] >= 0 ? d.areas[s[1]][0] : "" });
      places = { subs: subs, towns: d.goto.map((g) => Object.assign(at(g[1], g[2]), { kind: "area", name: g[0], z: g[3], town: true })),
        areas: d.areas.filter((a) => a.length > 1).map((a) => Object.assign(at(a[1], a[2]), { kind: "area", name: a[0], z: R.GROUND, wide: true })),
        npcs: d.npcs.map((n) => Object.assign(at(n[1], n[2]), { kind: "npc", name: n[0], z: n[3], sub: n[4] })),
        houses: d.houses.map((x) => Object.assign(at(x[2], x[3]), { kind: "house", id: x[0], name: x[1], z: x[4], town: d.towns[x[5]], hall: !!x[6], size: x[7], beds: x[8], rent: x[9] })) };
      counts.npcs = places.npcs.length; counts.houses = places.houses.length;
      view.names(subs.filter((s) => s.x).concat(places.areas));
      view.layer("npcs", floorsOf(places.npcs), shown.has("npcs"));
      view.layer("houses", floorsOf(places.houses), shown.has("houses"), (_, css) => css >= 1);
      return places;
    }).catch((e) => { reading = null; throw e; });
  }
  let bosses = null;
  /** Bosses of the same spot (the Dream Scar has seven) are drawn as one: the likeliest today, with their number; the card names the others. */
  function drawBosses(list) {
    const spots = new Map();
    list.forEach((b) => { const k = R.plain(b); if (!spots.has(k)) spots.set(k, []); spots.get(k).push(b); });
    const first = Array.from(spots.values(), (all) => { all.sort((a, b) => (b.chance || 0) - (a.chance || 0)); all.forEach((b) => { b.here = all; }); return all[0]; });
    view.layer("bosses", floorsOf(first), shown.has("bosses"), null, true);
  }
  function readBosses() {
    return bosses || (bosses = file("bosses").then((list) => {
      const out = [];
      list.forEach((b) => b.at.forEach((p) => out.push({ kind: "boss", name: b.name, key: b.key, place: b.place, pic: b.pic, by: b.by || "wiki", near: b.near, x: p[0], y: p[1], z: p[2], sub: -1 })));
      counts.bosses = list.length;
      drawBosses(out);
      return out;
    }).catch((e) => { bosses = null; throw e; }));
  }
  let areas = null, outlined = null;
  function readAreas() {
    return areas || (areas = file("areas").then((list) => {
      const out = list.map((a) => {
        const rings = a[2].map(R.corners), path = new Path2D(), box = [Infinity, Infinity, -Infinity, -Infinity];
        rings.forEach((r) => { for (let i = 0; i < r.length; i += 2) { if (i) path.lineTo(r[i], r[i + 1]); else path.moveTo(r[i], r[i + 1]); box[0] = Math.min(box[0], r[i]); box[1] = Math.min(box[1], r[i + 1]); box[2] = Math.max(box[2], r[i]); box[3] = Math.max(box[3], r[i + 1]); } path.closePath(); });
        return { sub: a[0], rings: rings, path: path, box: box, x: a[1][0] + R.LEFT, y: a[1][1] + R.TOP };
      });
      view.outlines(out);
      return outlined = out;
    }).catch((e) => { areas = null; throw e; }));
  }
  function areaAt(list, p) { const a = list.find((o) => p.x >= o.box[0] && p.x < o.box[2] && p.y >= o.box[1] && p.y < o.box[3] && R.inside(p.x, p.y, o.rings)); return a ? a.sub : -1; }

  // ---------------------------------------------------------------- layers
  function apply() {
    const set = {};
    DRAWN.forEach((id) => { set[id] = shown.has(id); });
    view.set(set);
    IDS.forEach((id) => { if (DRAWN.indexOf(id) < 0) view.layerOn(id, shown.has(id)); });
    const wants = [];
    if (shown.has("npcs") || shown.has("houses")) wants.push(readPlaces());
    if (shown.has("bosses")) wants.push(readBosses().then(chances));
    if (shown.has("outlines")) wants.push(readAreas());
    if (PACKS.some((id) => shown.has(id))) wants.push(file("packs").then((d) => PACKS.forEach((id) => { if (!view.hasLayer(id)) { const by = R.markers(d[id]); counts[id] = by.reduce((n, l) => n + l.length, 0); view.layer(id, by, shown.has(id)); } else view.layerOn(id, shown.has(id)); })));
    if (wants.length) Promise.all(wants).then(drawLayers, () => { drawLayers(); flash(t("map.t.part")); });
  }
  function toggle(id, force) {
    const next = force == null ? !shown.has(id) : force;
    if (next) shown.add(id); else shown.delete(id);
    if (id === "exiva" && next) shown.delete("cross");
    if (id === "cross" && next) shown.delete("exiva");
    borrowed = false;
    apply();
    remember();
    drawLayers();
    if ((id === "exiva" || id === "cross") && next && !chosen) { const s = view.state(); choose({ x: Math.floor(s.x), y: Math.floor(s.y), z: s.z }, null); }
    TF.announce(t(next ? "map.t.isOn" : "map.t.isOff", { layer: t("map.t.layer." + id) }));
  }
  function drawLayers() {
    const box = panels.layers, top = box.scrollTop, active = document.activeElement && box.contains(document.activeElement) ? document.activeElement.dataset.id : null;
    const line = (id) => h("label", { class: "map-check" }, h("input", { type: "checkbox", "data-id": id, checked: shown.has(id), onchange: () => toggle(id) }), h("span", null, t("map.t.layer." + id), counts[id] ? h("small", { text: " " + number.format(counts[id]) }) : null), KEYS[id] ? h("kbd", { text: KEYS[id] }) : null);
    const group = (g) => h("fieldset", null, h("legend", { text: t("map.t.group." + g) }), IDS.filter((id) => LAYERS[id][0] === g && (id !== "own" || own.length || sent.length)).map((id) => [line(id), id === "path" && shown.has("path") ? legend() : null, id === "bosses" && shown.has("bosses") ? worldLine() : null]));
    refill(box, h("div", { class: "map-head" }, h("h2", { text: t("map.t.group.title") }), h("button", { type: "button", class: "map-link", text: t("map.t.reset"), onclick: () => { shown = new Set(usual); borrowed = false; apply(); remember(); drawLayers(); } })), group("marks"), group("things"), group("map"), group("more"), h("p", { class: "map-small", text: t("map.t.english") }));
    if (active) { const el = box.querySelector('[data-id="' + active + '"]'); if (el) el.focus({ preventScroll: true }); }
    box.scrollTop = top;
  }
  function legend() {
    if (!meta) return null;
    const c = meta.ground.map((g) => "#" + g[1]);
    return h("p", { class: "map-legend" }, h("span", { text: t("map.t.fast") }), h("span", { class: "map-ramp", style: "background:linear-gradient(90deg," + c[0] + "," + c[c.length - 1] + ")" }), h("span", { text: t("map.t.slow") }), h("span", { class: "map-swatch", style: "background:#" + meta.wall }), h("span", { text: t("map.t.wall") }));
  }

  // ---------------------------------------------------------------- the bosses' chances today on the visitor's world (the Boss Tracker's own calculation, loaded only for this layer)
  let odds = null, oddsFor = "", likely = [];   // likely: the bosses with a place that have the best chance today
  function script(src) { return new Promise((resolve, reject) => { const s = h("script", { src: src }); s.onload = resolve; s.onerror = reject; document.head.append(s); }); }
  function tracker() {
    if (window.TFBossData) return Promise.resolve();
    // boss-data.js asks the shared page library for four things; this page does without the rest of it.
    if (!window.TFStats) window.TFStats = { enc: encodeURIComponent, ApiError: (kind, status) => Object.assign(new Error(kind), { kind: kind, status: status }), available: () => false, api: () => Promise.reject(new Error("none")) };
    return cfg.chances.reduce((p, src) => p.then(() => script(src)), Promise.resolve());
  }
  /** Writes today's chance behind the name of every boss on the map. Without them the bosses are shown all the same. */
  function chances(list) {
    const name = world();
    if (oddsFor === name) return odds;
    oddsFor = name;
    return odds = tracker().then(() => window.TFBossData.load(name)).then((w) => {
      if (oddsFor !== name) return;
      const by = {}, percent = new Intl.NumberFormat(TF.intl, { style: "percent" });
      w.bosses.forEach((b) => { by[b.key] = b.today; });
      list.forEach((b) => { b.chance = by[b.key]; b.label = b.chance == null ? null : b.name + "  " + (b.chance > 0 && b.chance < 0.01 ? "< " + percent.format(0.01) : percent.format(b.chance)); });
      const once = {};
      likely = list.filter((b) => b.chance > 0.05 && !once[b.key] && (once[b.key] = true)).sort((a, b) => b.chance - a.chance).slice(0, 6);
      drawBosses(list);
      view.redraw();
      drawLayers();
      if (chosen && chosen.item && chosen.item.kind === "boss") drawCard();
    }).catch(() => { oddsFor = ""; likely = []; list.forEach((b) => { b.chance = b.label = null; }); drawLayers(); });
  }
  /** The world the chances are for: the one the visitor looked at last, or another. */
  function worldLine() {
    const names = cfg.worlds, now = world();
    const first = likely.length ? h("div", { class: "map-likely" }, h("h3", { text: t("map.t.likely") }), h("ol", null, likely.map((b) => h("li", null, h("button", { type: "button", class: "map-link", onclick: () => bosses.then((all) => { const places = all.filter((x) => x.key === b.key); choose(places[0], places[0], { go: true, series: places }); }) }, h("strong", { text: b.name }), h("span", { text: b.label.slice(b.name.length + 2) }), h("small", { text: b.place })))))) : null;
    return [h("p", { class: "map-world" }, h("label", { for: "map-world", text: t("map.t.chancesOn") }), h("select", { class: "input", id: "map-world", onchange: (e) => { try { localStorage.setItem("tf-world", e.target.value); } catch (x) { picked = e.target.value; } readBosses().then(chances); } },
      (names.indexOf(now) < 0 ? [now] : []).concat(names).map((n) => h("option", { value: n, selected: n === now, text: n })))), first];
  }

  // ---------------------------------------------------------------- floors
  const shaft = $("[data-map-shaft]"), pick = $("[data-map-floor]");
  const rungs = [];
  let bits = null;
  function floorName(z) { return z === R.GROUND ? t("map.t.floor0") : t("map.t.floor", { n: R.floorText(z) }); }
  function buildFloors() {
    bits = meta.seen.map((s) => atob(s));
    for (let z = 0; z < R.FLOORS; z++) {
      rungs.push(h("button", { type: "button", class: "map-rung" + (z === R.GROUND ? " is-ground" : ""), "data-z": z, "aria-label": z === R.GROUND ? "0, " + floorName(z) : floorName(z), title: floorName(z), onclick: () => setFloor(z), text: R.floorText(z) }));
      shaft.append(rungs[z]);
      pick.append(h("option", { value: z, text: floorName(z) }));
    }
    pick.addEventListener("change", () => setFloor(+pick.value));
  }
  function setFloor(z) {
    z = R.clamp(z, 0, R.FLOORS - 1);
    if (z === view.state().z) return;
    view.floor(z);
    TF.announce(floorName(z));
  }

  // ---------------------------------------------------------------- what the viewer tells
  let covered = 0;
  stage.addEventListener("pointerdown", () => { if (chosen) chosen.until = 0; });
  let addressing = 0, lastFloor = -1, lastLevel = -1, pointed = null;
  function viewed(s) {
    if (!view) return;   // the first picture, while it is being made
    if (s.z !== lastFloor) {
      lastFloor = s.z;
      pick.value = s.z;
      $("[data-map-floor-now]").textContent = R.floorText(s.z);
      rungs.forEach((b, z) => { if (z === s.z) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); });
      $('[data-map-do="up"]').disabled = s.z === 0;
      $('[data-map-do="down"]').disabled = s.z === R.FLOORS - 1;
      pointed = null;
    }
    if (s.level !== lastLevel) {
      lastLevel = s.level;
      $('[data-map-do="in"]').disabled = s.level === R.LEVELS.length - 1;
      $('[data-map-do="out"]').disabled = s.level <= s.lowest;
    }
    // The rest waits until the map rests: writing to the page with every picture would cost more than drawing the map.
    clearTimeout(addressing);
    addressing = setTimeout(rested, 120);
  }
  function rested() {
    const s = view.state();
    if (bits) rungs.forEach((b, z) => b.classList.toggle("is-empty", !R.explored(bits[z], meta.block, s.left, s.top, s.right, s.bottom)));
    readout(pointed);
    clearTimeout(addressing);
    addressing = setTimeout(() => { remember(); address(false); }, 300);
  }
  function readout(p) {
    const s = view.state(), at = p || { x: R.clamp(Math.floor(s.x), R.LEFT, R.LEFT + R.WIDTH - 1), y: R.clamp(Math.floor(s.y), R.TOP, R.TOP + R.HEIGHT - 1), z: s.z };
    const sub = outlined && at.z === R.GROUND ? areaAt(outlined, at) : -1;
    refill(coords, h("span", { text: R.plain(at) }), h("span", { text: floorName(at.z) }), sub >= 0 && places ? h("span", { text: places.subs[sub].name }) : null);
    if (shown.has("exiva") && chosen && p) coords.append(h("span", { class: "map-exiva", text: "exiva: \u201c\u2026 " + R.exiva(chosen, at) + "\u201d" }));
  }
  function hover(p, item, x, y) {
    pointed = p;
    if (p) readout(p);
    const text = item ? titleOf(item) : "";
    tip.hidden = !text;
    if (!text) return;
    tip.textContent = text;
    const w = tip.offsetWidth, wide = stage.clientWidth;
    tip.style.left = Math.max(6, Math.min(wide - w - 6, x + 14)) + "px";
    tip.style.top = (y + 40 > stage.clientHeight ? y - 34 : y + 16) + "px";
  }
  let slow = 0;
  function tiles(s) {
    clearTimeout(slow);
    if (s.failed) { message(t("map.t.pieces"), h("button", { type: "button", class: "btn btn-small", text: t("map.t.again"), onclick: () => { message(""); view.retry(); } })); return; }
    if (s.waiting) slow = setTimeout(() => message(t("map.t.loading")), 700); else if (stage.dataset.state === "ready") message("");
  }
  function flash(text) { message(text); clearTimeout(slow); slow = setTimeout(() => message(""), 4000); }

  // ---------------------------------------------------------------- the address and what is remembered
  function remember() {
    if (!view) return;
    const s = view.state();
    keep(KEY, { layers: borrowed ? saved.layers : [...shown], keys: keysOn, last: { x: Math.floor(s.x), y: Math.floor(s.y), z: s.z, level: s.level } });
    if (!borrowed) saved.layers = [...shown];
  }
  function position() { const s = view.state(); return chosen || { x: R.clamp(Math.floor(s.x), R.LEFT, R.LEFT + R.WIDTH - 1), y: R.clamp(Math.floor(s.y), R.TOP, R.TOP + R.HEIGHT - 1), z: s.z }; }
  function address(push) {
    const next = R.write(position(), view.state().level, borrowed ? [...shown] : null);
    if (location.hash === next) return;
    history[push ? "pushState" : "replaceState"](null, "", next);
  }
  /** The address to pass on: it also names the layers when they are not the usual ones. */
  function shareLink(p) {
    const same = shown.size === usual.length && usual.every((id) => shown.has(id)), url = new URL(location.href);
    url.search = ""; url.hash = R.write(p || position(), view.state().level, same ? null : [...shown].filter((id) => id !== "own"));
    return url.href;
  }
  window.addEventListener("popstate", () => {
    const p = R.read(location.hash);
    if (!view) return;
    if (!p) { if (!location.hash) close(true); return; }   // "#map-help" is no place
    view.go(p, p.level != null ? p.level : view.state().level);
    choose(p, null, { still: true });
  });

  // ---------------------------------------------------------------- the chosen place
  function kindOf(x) { return x.kind === "house" && x.hall ? "hall" : x.town === true ? "town" : x.kind; }
  function titleOf(x) { return x.name || (x.kind === "marker" ? t("map.t.icon." + (x.icon < 6 ? "way" : x.icon < 10 ? ["depot", "bank", "temple", "shop"][x.icon - 6] : "mark")) : t("map.t.kind." + kindOf(x))); }
  function inArea(sub, z) {
    if (sub == null || sub < 0 || !places) return "";
    const name = places.subs[sub].name;
    return z === R.GROUND ? name : t(z < R.GROUND ? "map.t.over" : "map.t.under", { area: name });
  }
  /** Everything that stands on a field, whether its layer is on or not. */
  function standing(p) {
    if (!all) return [];
    const out = [];
    all.forEach((e) => e.places.forEach((x) => { if (x.kind !== "area" && x.x === p.x && x.y === p.y && x.z === p.z) out.push(x); }));
    return out.sort((a, b) => (a.name ? 0 : 1) - (b.name ? 0 : 1));
  }
  /**
   * Chooses a field or a thing on it. how.still: do not write the address (it says so already); how.go: move there; how.series: places
   * of the same name to go through.
   */
  function choose(p, item, how) {
    how = how || {};
    if (item && item.kind === "area" && !how.go) { how.go = !item.wide; if (item.wide) { view.go(item, R.clamp(view.state().level + 2, 0, R.LEVELS.length - 1)); return; } }   // a name on the map: closer to it
    const same = chosen && chosen.x === p.x && chosen.y === p.y && chosen.z === p.z;
    chosen = { x: p.x, y: p.y, z: p.z, item: item || (same ? chosen.item : null) };
    series = how.series || (series && item && series.indexOf(item) >= 0 ? series : null);
    tip.hidden = true;
    view.select(chosen);
    view.focus(item && item.kind === "area" && item.sub != null ? item.sub : null);
    if (item && item.kind === "area" && item.sub != null) readAreas().catch(() => {});
    if (phone() && !how.still) open(null);
    if (how.go) chosen.until = performance.now() + 1500;
    if (!how.go || !phone()) view.cover(0); else { drawCard(); covered = card.offsetHeight; view.cover(covered); }   // on a phone the card lies on the lower part of the map
    if (how.go) view.go(chosen, how.level != null ? how.level : Math.max(view.state().level, item && item.kind === "area" && !item.town ? 4 : R.CLOSE));
    document.title = (chosen.item ? titleOf(chosen.item) : R.plain(chosen)) + NAME;
    if (!how.still) address(true);
    drawCard();
    identify();
    if (view.state().z !== chosen.z && !how.go) view.floor(chosen.z);
  }
  /** What is known only once the files are there: the thing on the field, the area around it, the ground. */
  function identify() {
    if (!chosen) return;
    const c = chosen, still = () => chosen === c;
    if (!c.item) index().then(() => { if (still() && !c.item) { const found = standing(c); if (found.length) { c.item = found[0]; document.title = titleOf(c.item) + NAME; drawCard(); } } }).catch(() => {});
    if (c.sub == null) readAreas().then((list) => { if (still()) { c.sub = c.item && c.item.sub >= 0 ? c.item.sub : areaAt(list, c); drawCard(); } }).catch(() => {});
    if (c.ground === undefined) { c.ground = null; view.ground(c).then((g) => { if (still()) { c.ground = g; drawCard(); } }); }
  }
  function drawCard() {
    const c = chosen, x = c.item, held = card.contains(document.activeElement) ? document.activeElement.dataset.do : null;
    const area = inArea(x && x.sub >= 0 ? x.sub : c.sub, c.z), title = x ? titleOf(x) : area || t("map.t.field");
    const facts = [], links = [], button = (id, name, text, fn, more) => h("button", Object.assign({ type: "button", class: "btn btn-small", "data-do": id, onclick: fn }, more), icon(name), h("span", { class: "copy-label", text: text }));
    if (x && x.kind === "house") {
      facts.push(t("map.t.house", { town: x.town, size: number.format(x.size), beds: number.format(x.beds) }), t("map.t.rent", { gold: number.format(x.rent) }));
      links.push(h("a", { href: cfg.tibia + "#/house/" + encodeURIComponent(world()) + "/" + x.id, text: t("map.t.toHouse", { world: world() }) }));
    }
    if (x && x.kind === "npc") links.push(outside("https://tibia.fandom.com/wiki/" + encodeURIComponent(x.name.replace(/ /g, "_")), t("map.t.onWiki", { name: x.name })));
    if (x && x.kind === "boss") {
      facts.push(x.place);
      if (x.chance != null) facts.push(h("strong", { text: t("map.t.chance", { p: x.label.slice(x.name.length + 2), world: world() }) }));
      if (x.here.length > 1) facts.push(h("span", null, t("map.t.here") + " ", x.here.filter((b) => b !== x).map((b, i) => [i ? ", " : "", h("button", { type: "button", class: "map-link", onclick: () => choose(b, b) }, b.label || b.name)])));
      links.push(h("a", { href: cfg.bosses + "?boss=" + encodeURIComponent(x.name) + "&world=" + encodeURIComponent(world()), text: t("map.t.toBoss", { world: world() }) }));
    }
    if (c.ground) facts.push(c.ground.kind === "walk" ? t("map.t.walk", { n: c.ground.speed }) : t(c.ground.kind === "wall" ? "map.t.noWalk" : "map.t.unknown"));
    const at = series ? series.indexOf(x) : -1, mine = own.find((o) => o.x === c.x && o.y === c.y && o.z === c.z);
    card.hidden = false;
    stage.classList.add("has-card");
    refill(card,
      h("div", { class: "map-head" }, h("h2", { text: title }), h("button", { type: "button", class: "map-icon", "data-do": "close", "aria-label": t("map.t.close"), title: t("map.t.close") + " (Esc)", onclick: () => close() }, icon("x"))),
      h("p", { class: "map-kind" }, [x ? t("map.t.kind." + kindOf(x)) : null, x && area && area !== title ? area : null, floorName(c.z)].filter(Boolean).join(", ")),
      series && series.length > 1 ? h("p", { class: "map-series" }, h("button", { type: "button", class: "map-icon", "data-do": "before", "aria-label": t("map.t.before"), onclick: () => turn(-1) }, icon("arrow-left")), h("span", { text: t("map.t.nth", { n: at + 1, of: series.length }) }), h("button", { type: "button", class: "map-icon", "data-do": "next", "aria-label": t("map.t.next"), onclick: () => turn(1) }, icon("arrow-right"))) : null,
      facts.map((f) => h("p", null, f)), links.length ? h("p", { class: "map-links" }, links) : null,
      h("p", { class: "map-where" }, h("code", { text: R.plain(c) }), h("small", { text: "TibiaWiki: " + R.wiki(c) })),
      h("p", { class: "map-actions" }, button("copy", "copy", t("map.t.copy"), (e) => copy(e.currentTarget, R.plain(c))), button("link", "link", t("map.t.link"), (e) => copy(e.currentTarget, shareLink(c))),
        mine ? button("drop", "x", t("map.t.remove"), () => { own = own.filter((o) => o !== mine); if (x === mine) c.item = null; keepOwn(); drawCard(); }) : button("save", "bookmark", t("map.t.save"), () => saveForm(title))),
      x ? h("p", { class: "map-small", text: (x.kind === "boss" ? t("map.t.placeBy." + x.by) + " " + (x.near ? t("map.t.placeBy.near") + " " : "") : "") + t("map.t.from." + (x.from || (x.sent ? "sent" : x.town === true ? "marker" : x.kind))) }) : null);
    // It grows by what is known a moment later: the place stays in the middle of the rest, unless the visitor has moved the map meanwhile.
    if (phone() && c.until > performance.now() && card.offsetHeight !== covered) { covered = card.offsetHeight; view.cover(covered); view.go(c); }
    if (held) { const el = card.querySelector('[data-do="' + held + '"]') || card.querySelector("button"); if (el) el.focus(); }
  }
  function copy(button, text) { TF.copy(text).then(() => TF.confirmCopy(button, true), () => TF.confirmCopy(button, false)); }
  function turn(by) { const i = (series.indexOf(chosen.item) + by + series.length) % series.length, x = series[i]; choose(x, x, { go: true, series: series }); TF.announce(t("map.t.nth", { n: i + 1, of: series.length })); }
  function close(still) {
    if (!chosen) return;
    chosen = series = null;
    document.title = TITLE;
    card.hidden = true;
    stage.classList.remove("has-card");
    view.select(null);
    view.focus(null);
    if (!still) { address(false); view.canvas.focus({ preventScroll: true }); }
  }
  function saveForm(name) {
    const box = h("input", { class: "input", id: "map-name", type: "text", maxlength: "120", value: name }), c = chosen;
    const form = h("form", { class: "map-save", onsubmit: (e) => {
      e.preventDefault();
      const m = R.accept([{ x: c.x, y: c.y, z: c.z, icon: "star", description: box.value || name }])[0];
      own = own.concat(m);
      shown.add("own");
      if (!keepOwn()) flash(t("map.t.notKept"));
      c.item = m;
      drawCard();
      TF.announce(t("map.t.saved"));
    } }, h("label", { for: "map-name", text: t("map.t.nameIt") }), h("div", null, box, h("button", { type: "submit", class: "btn btn-small btn-primary", text: t("map.t.save") })));
    card.querySelector(".map-actions").replaceWith(form);
    box.focus();
    box.select();
  }

  // ---------------------------------------------------------------- towns, Rashid, own places
  /** Where Rashid stands today (cfg.rashid: build_site.py rashid_spots). */
  function rashid() {
    const F = window.TFFormulas;
    if (!F || !places) return null;
    const town = F.FORMULAS.rashid({ now: Date.now() }).town, spot = cfg.rashid[town];
    if (!spot) return null;
    const host = spot[3] && places.npcs.find((n) => n.name === spot[3]);
    return { kind: "npc", name: "Rashid", from: "rashid", x: spot[0], y: spot[1], z: spot[2], sub: host ? host.sub : -1, text: host ? t("map.t.rashidAt", { area: places.subs[host.sub].name.replace(/ (City|Castle)$/, ""), npc: host.name }) : t("map.t.rashidCarlin") };
  }
  function drawOwn() { if (view) view.layer("own", floorsOf(own.concat(sent)), shown.has("own"), null, true); all = null; indexing = null; }
  function keepOwn() { const ok = keep(PLACES, R.outward(own)); drawOwn(); apply(); remember(); drawLayers(); if (!panels.places.hidden) drawPlaces(); return ok; }
  function drawPlaces() {
    const go = (x, level) => h("button", { type: "button", class: "chip", onclick: () => choose(x, x, { go: true, level: level }), text: x.name }), r = rashid();
    const list = (items, drop) => h("ul", { class: "map-list" }, items.map((m) => h("li", null, h("button", { type: "button", class: "map-link", onclick: () => choose(m, m, { go: true }) }, h("strong", { text: titleOf(m) }), h("small", { text: R.plain(m) })), drop ? h("button", { type: "button", class: "map-icon", "aria-label": t("map.t.removeIt", { name: titleOf(m) }), onclick: () => { own = own.filter((o) => o !== m); keepOwn(); if (chosen && chosen.item === m) close(); } }, icon("x")) : null)));
    refill(panels.places,
      h("h2", { text: t("map.t.towns") }), places ? h("div", { class: "chips" }, places.towns.map((x) => go(x, R.CLOSE))) : h("p", { text: t("map.t.loading") }),
      r ? h("p", { class: "map-rashid" }, h("img", { src: cfg.pictures + (matchMedia("(prefers-reduced-motion: reduce)").matches ? "npcs" : "moving") + "/rashid.webp", alt: "", width: "43", height: "47" }), h("span", null, h("strong", { text: t("map.t.rashid") }), " " + r.text), h("button", { type: "button", class: "btn btn-small", text: t("map.t.show"), onclick: () => choose(r, r, { go: true }) })) : null,
      sent.length ? [h("h2", { text: t("map.t.sent") }), h("p", { class: "map-small", text: t("map.t.sentNote") }), list(sent), h("p", null, h("button", { type: "button", class: "btn btn-small", text: t("map.t.sentKeep"), onclick: () => { own = own.concat(sent.filter((s) => !own.some((o) => o.x === s.x && o.y === s.y && o.z === s.z)).map((s) => Object.assign({}, s, { sent: false }))).slice(0, 300); sent = []; keepOwn(); } }))] : null,
      h("h2", { text: t("map.t.mine") }), own.length ? [list(own, true), h("p", null, h("button", { type: "button", class: "btn btn-small", onclick: (e) => { const u = new URL(location.href); u.hash = ""; u.search = "?markers=" + R.pack(own); copy(e.currentTarget, u.href); } }, icon("link"), h("span", { class: "copy-label", text: t("map.t.mineLink") })))] : h("p", { class: "map-small", text: t("map.t.mineNone") }));
  }

  // ---------------------------------------------------------------- panels
  function open(name) {
    Object.keys(panels).forEach((k) => { const on = k === name; panels[k].hidden = !on; $('[data-map-open="' + k + '"]').setAttribute("aria-expanded", String(on)); });
    if (name) { hideResults(); if (name === "places") { drawPlaces(); readPlaces().then(() => { if (!panels.places.hidden) drawPlaces(); }).catch(() => {}); } else drawLayers(); }
    stage.classList.toggle("has-panel", !!name);
  }
  stage.querySelectorAll("[data-map-open]").forEach((b) => b.addEventListener("click", () => open(b.getAttribute("aria-expanded") === "true" ? null : b.dataset.mapOpen)));

  // ---------------------------------------------------------------- search
  let indexing = null, found = [], active = -1;
  let trader = null;   // Rashid's entry: he is in no list of the client and moves to another town every day
  function index() {
    if (all) { const now = rashid(); if (trader && now) trader.places = [now]; return Promise.resolve(all); }
    return indexing || (indexing = Promise.all([readPlaces(), file("markers").then(R.markers), readBosses().catch(() => [])]).then((d) => {
      const p = d[0], ownSubs = p.subs.filter((s) => s.x || p.npcs.some((n) => n.sub === s.sub)).map((s) => s.x ? s : Object.assign({}, s, middle(p.npcs.filter((n) => n.sub === s.sub))));
      all = R.entries([p.towns, ownSubs, p.npcs, d[2], p.houses, own.concat(sent)].concat(d[1]));
      const today = rashid();
      if (today) all.push(trader = R.entries([[today]])[0]);
      return all;
    }).catch((e) => { indexing = null; throw e; }));
  }
  /** An area the client has no label for (it lies below the ground): the NPC in the midst of the others stands for it. */
  function middle(list) { const mid = { x: list.reduce((n, p) => n + p.x, 0) / list.length, y: list.reduce((n, p) => n + p.y, 0) / list.length, z: list[0].z }, n = R.near(list, mid)[0]; return { x: n.x, y: n.y, z: n.z, below: true }; }
  function showResults(on) { results.hidden = !on; input.setAttribute("aria-expanded", String(on)); if (!on) { active = -1; input.removeAttribute("aria-activedescendant"); } }
  function hideResults() { showResults(false); empty.hidden = true; }
  function search() {
    const text = input.value.trim(), s = view ? view.state() : null;
    clearer.hidden = !input.value;
    if (!text || !s) { hideResults(); return; }
    open(null);
    const p = R.position(text, s.z);
    if (p) {
      found = R.within(p) ? [{ at: p }] : [];
      fill(R.within(p) ? "" : t("map.t.offMap"));
      return;
    }
    index().then((list) => {
      if (input.value.trim() !== text) return;
      found = R.find(list, text, { x: s.x, y: s.y, z: s.z }, 40).map((e) => ({ e: e, places: R.near(e.places, s) }));
      fill(found.length ? "" : t("map.t.nothing", { text: text }));
    }).catch(() => fill(t("map.t.part")));
  }
  function fill(problem) {
    active = -1;
    empty.hidden = !problem;
    empty.textContent = problem || "";
    results.replaceChildren(...(problem ? [] : found).map((f, i) => {
      const x = f.places && f.places[0], where = x ? [t("map.t.kind." + kindOf(x)), x.kind === "house" ? x.town : x.kind === "boss" ? x.place : x.kind === "area" ? x.also : x.from === "rashid" ? x.text : inArea(x.sub, x.z), f.places.length > 1 ? t("map.t.times", { n: f.places.length }) : null].filter(Boolean).join(", ") : t("map.t.goTo");
      return h("li", { role: "option", id: "map-r" + i, "aria-selected": "false", onpointerdown: (e) => e.preventDefault(), onclick: () => take(i) }, h("span", { class: "map-dot is-" + (x ? x.kind : "at"), "aria-hidden": "true" }), h("span", null, h("strong", { text: x ? f.e.name : R.plain(f.at) }), h("small", { text: where })));
    }));
    showResults(!problem && found.length > 0);
    results.scrollTop = 0;
    if (problem) TF.announce(problem); else TF.announce(t("map.t.hits", { n: found.length }));
  }
  function mark(i) {
    const items = results.children;
    if (!items.length) return;
    active = (i + items.length) % items.length;
    [...items].forEach((el, k) => el.setAttribute("aria-selected", String(k === active)));
    input.setAttribute("aria-activedescendant", "map-r" + active);
    items[active].scrollIntoView({ block: "nearest" });
  }
  function take(i) {
    const f = found[i];
    if (!f) return;
    hideResults();
    input.blur();
    if (f.at) choose(f.at, null, { go: true, level: f.at.level });
    else choose(f.places[0], f.places[0], { go: true, series: f.places });
    view.canvas.focus({ preventScroll: true });
  }
  let typing = 0;
  input.addEventListener("focus", () => { index().catch(() => {}); if (input.value.trim()) search(); });
  input.addEventListener("input", () => { clearTimeout(typing); clearer.hidden = !input.value; typing = setTimeout(search, 90); });
  input.addEventListener("keydown", (e) => {
    if (e.key === "ArrowDown" || e.key === "ArrowUp") { if (!results.hidden) { e.preventDefault(); mark(active < 0 ? (e.key === "ArrowDown" ? 0 : -1) : active + (e.key === "ArrowDown" ? 1 : -1)); } }
    else if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); if (!results.hidden || !empty.hidden) hideResults(); else { input.value = ""; clearer.hidden = true; view.canvas.focus({ preventScroll: true }); } }
  });
  input.addEventListener("blur", () => setTimeout(() => { if (document.activeElement !== input) hideResults(); }, 120));
  $("[data-map-search]").addEventListener("submit", (e) => {
    e.preventDefault();
    clearTimeout(typing);
    if (!results.hidden && active >= 0) { take(active); return; }
    const p = view && R.position(input.value, view.state().z);
    if (p) { found = [{ at: p }]; if (R.within(p)) take(0); else fill(t("map.t.offMap")); return; }
    const text = input.value.trim();
    if (text && view) index().then((list) => { const s = view.state(); found = R.find(list, text, s, 40).map((x) => ({ e: x, places: R.near(x.places, s) })); if (found.length) take(0); else fill(t("map.t.nothing", { text: text })); }).catch(() => fill(t("map.t.part")));
  });
  clearer.addEventListener("click", () => { input.value = ""; clearer.hidden = true; hideResults(); input.focus(); });

  // ---------------------------------------------------------------- buttons, keyboard, the whole window
  function world() { let w = picked; try { w = localStorage.getItem("tf-world") || w; } catch (e) { /* none */ } return /^[A-Za-z]{2,30}$/.test(w) ? w : TF.site.defaultWorld || "Antica"; }
  function full(on) {
    const b = $('[data-map-do="full"]');
    root.classList.toggle("map-full", on);
    b.setAttribute("aria-pressed", String(on));
    b.replaceChildren(icon(on ? "minimize" : "maximize"));
    view.resize();
  }
  const DO = { up: () => setFloor(view.state().z - 1), down: () => setFloor(view.state().z + 1), "in": () => view.zoom(1), out: () => view.zoom(-1), full: () => { if (root.classList.contains("map-embed")) { window.open(shareLink(), "_blank", "noopener"); return; } full(!root.classList.contains("map-full")); } };
  stage.querySelectorAll("[data-map-do]").forEach((b) => b.addEventListener("click", () => { if (view) DO[b.dataset.mapDo](); }));
  const STEPS = { ArrowUp: [0, -1], ArrowDown: [0, 1], ArrowLeft: [-1, 0], ArrowRight: [1, 0] };
  const LETTERS = { k: DO.up, j: DO.down, l: () => setFloor(R.GROUND), "+": DO["in"], "=": DO["in"], "-": DO.out, f: DO.full, c: () => { if (chosen) view.go(chosen); }, s: () => { input.focus(); input.select(); },
    m: () => { const on = !["ways", "services", "notes"].some((id) => shown.has(id)); ["ways", "services"].forEach((id) => { if (on) shown.add(id); else shown.delete(id); }); toggle("notes", on); } };
  Object.keys(KEYS).forEach((id) => { if (id !== "ways") LETTERS[KEYS[id].toLowerCase()] = () => toggle(id); });
  function typed(el) { return !!el && (/^(SELECT|TEXTAREA)$/.test(el.tagName) || (el.tagName === "INPUT" && el.type !== "checkbox")); }
  function onScreen() { const b = stage.getBoundingClientRect(); return b.bottom > 0.4 * window.innerHeight && b.top < 0.6 * window.innerHeight; }
  document.addEventListener("keydown", (e) => {
    if (!view || e.defaultPrevented || e.altKey || e.ctrlKey || e.metaKey) return;
    const at = document.activeElement, onMap = !at || at === document.body || stage.contains(at);
    if (root.classList.contains("menu-lock") || !onMap) return;
    if (e.key === "Escape") {
      if (stage.classList.contains("has-panel")) { const name = panels.layers.hidden ? "places" : "layers"; open(null); $('[data-map-open="' + name + '"]').focus(); } else if (chosen) close(); else if (root.classList.contains("map-full")) full(false); else return;
      e.preventDefault();
      return;
    }
    if (!keysOn || typed(at) || !onScreen()) return;
    if (STEPS[e.key]) {
      if (Object.values(panels).some((p) => p.contains(at)) || card.contains(at)) return;   // they scroll
      e.preventDefault();
      view.step(...STEPS[e.key]);
      return;
    }
    const fn = LETTERS[e.key.length === 1 ? e.key.toLowerCase() : ""];
    if (!fn || (e.shiftKey && !/[+=]/.test(e.key))) return;
    e.preventDefault();
    fn();
  });
  const keysBox = $("[data-map-keys-on]");
  if (keysBox) {
    add($("[data-map-keys]"), [["\u2190 \u2191 \u2192 \u2193", "move"], ["+ \u2212", "zoom"], ["K J", "floors"], ["L", "zero"], ["S", "search"], ["C", "center"], ["F", "full"], ["M", "marks"], ["N", "names"], ["U", "ground"], ["A", "outlines"], ["E", "exiva"], ["X", "cross"], ["P", "path"], ["G", "grid"], ["Esc", "close"]].map((k) => h("div", null, h("dt", null, k[0].split(" ").map((c) => h("kbd", { text: c }))), h("dd", { text: t("map.t.key." + k[1]) }))));
    keysBox.checked = keysOn;
    keysBox.addEventListener("change", () => { keysOn = keysBox.checked; remember(); });
  }

  begin();
})();
