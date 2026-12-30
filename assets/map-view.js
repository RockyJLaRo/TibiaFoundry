/*
 * The map viewer of the map page (map/): draws the floors, moves, zooms, and tells the page what is under the pointer.
 *
 * Adapted from TibiaMaps' online map viewer, https://github.com/tibiamaps/tibia-map (src/_js/map.js, commit 57b5b8fc56 of
 * 2026-12-06), which goes back to the TibiaMaps viewer by Syntax (@Cavitt).
 * Copyright Mathias Bynens <https://mathiasbynens.be/>. MIT licence: the full text is in assets/map/LICENSE.txt of the website
 * (src/map/LICENSE.txt) and in website/THIRD-PARTY-NOTICES.md.
 *
 * Kept: the camera in game coordinates with its limits, tiles by floor and kind, zooming around the pointer, the exiva squares and
 * rays, the area outlines with the rest dimmed, the 256-field grid, markers with a hit zone, the keyboard's steps.
 * Changed for Tibia Foundry (docs/33_Map.md lists every change):
 *   - an instance with options and callbacks instead of one page with globals; the controls are the page's (map-page.js);
 *   - own tiles of 512 fields without loss, kept across floors (the original empties its cache with every floor) and tried again when
 *     one fails; the neighbouring floors are fetched ahead;
 *   - sharp on every screen: it draws in device pixels with whole numbers of them per field, so there are no seams and no uneven fields;
 *   - it asks for the next picture only while something moves (the original asks with every frame, also at rest);
 *   - pointer events: one finger moves, two zoom, a flick glides; wheel steps add up, so a trackpad does not race;
 *   - steps between the original's zooms, and two that show the whole world;
 *   - the ground floor shines through the other floors where nothing is;
 *   - NPCs, houses, bosses and labels that never cover each other.
 */
(function () {
  "use strict";
  const R = window.TFMapRules;
  if (!R) return;
  const SIZE = 512, KEEP = 72, DRAG = { mouse: 3, touch: 9 }, ICON = 11, GLIDE = 130, EASE = 65;
  const COLORS = { npc: "#7a2be0", house: "#0a7c86", boss: "#d1006c", own: "#c98a00", line: "#ffffff", dark: "#000000", area: "#ffcc00" };

  /**
   * options: meta (map.json), url(kind, name) of a tile, icons (address of icons.webp), picture(item) (an address or null, for bosses), font,
   * onSelect(position, item), onHover(position, item, x, y) (position null: left the map), onView(state), onTiles({waiting, failed}).
   */
  function create(container, options) {
    const meta = options.meta, known = { c: new Set(meta.tiles.c.split(" ")), p: new Set(meta.tiles.p.split(" ")) };
    const still = window.matchMedia ? matchMedia("(prefers-reduced-motion: reduce)") : { matches: false };
    const stop = new AbortController(), on = (el, type, fn, more) => el.addEventListener(type, fn, Object.assign({ signal: stop.signal }, more));
    const call = (name, ...args) => { if (options[name]) options[name](...args); };

    const canvas = document.createElement("canvas"), ctx = canvas.getContext("2d", { alpha: false });
    canvas.className = "map-canvas";
    container.prepend(canvas);

    // ---- state: the camera in game coordinates; sizes and scale in device pixels
    let width = 1, height = 1, dpr = 1;
    let centerX = R.HOME.x + 0.5, centerY = R.HOME.y + 0.5, floor = R.GROUND, level = R.CLOSE, scale = 1, target = 1;
    let covered = 0;   // CSS pixels at the bottom that something lies on: a chosen place comes to the middle of the rest
    let pivot = null, pan = null, frame = 0, last = 0, dirty = false, hits = [], hovered = null, selected = null, focus = null;
    const show = { ground: true, path: false, grid: false, cross: false, exiva: false, outlines: false, names: true };
    const layers = new Map();   // id -> {floors: [[item, ...] x 16], on}
    let outlines = [], names = [];

    const scaleOf = (i) => { const s = R.LEVELS[i] * dpr; return s >= 1 ? Math.round(s) : s; };
    /** The widest step that still fills a good part of the window. */
    function lowest() { let i = 0; while (i < 3 && R.LEVELS[i] * R.WIDTH * dpr < 0.75 * width && R.LEVELS[i] * R.HEIGHT * dpr < 0.75 * height) i++; return i; }

    // ---- tiles
    const tiles = new Map(), pictures = new Map();
    let waiting = 0, failed = 0, ahead = 0;
    const report = () => call("onTiles", { waiting: waiting, failed: failed });
    function tile(kind, name) {
      const key = kind + name;
      let t = tiles.get(key);
      if (t) { tiles.delete(key); tiles.set(key, t); return t; }   // the last one used is the last one dropped
      t = { img: new Image(), ready: false, failed: false, tries: 0 };
      tiles.set(key, t);
      waiting++;
      t.img.decoding = "async";
      t.img.onload = () => { t.ready = true; waiting--; report(); redraw(); };
      t.img.onerror = () => {
        if (stop.signal.aborted) return;
        if (++t.tries < 3) setTimeout(() => { t.img.src = options.url(kind, name) + "&try=" + t.tries; }, 600 * t.tries);
        else { t.failed = true; waiting--; failed++; report(); redraw(); }
      };
      t.img.src = options.url(kind, name);
      report();
      return t;
    }
    function prune() {
      for (const [key, t] of tiles) { if (tiles.size <= KEEP) return; if (t.ready) tiles.delete(key); }
    }
    /** Every tile that failed is asked for again. */
    function retry() {
      for (const [key, t] of tiles) if (t.failed) tiles.delete(key);
      failed = 0;
      report();
      redraw();
    }
    function inView() {
      const x0 = R.clamp(Math.floor((view.left - R.LEFT) / SIZE), 0, R.WIDTH / SIZE - 1), x1 = R.clamp(Math.floor((view.right - R.LEFT) / SIZE), 0, R.WIDTH / SIZE - 1);
      const y0 = R.clamp(Math.floor((view.top - R.TOP) / SIZE), 0, R.HEIGHT / SIZE - 1), y1 = R.clamp(Math.floor((view.bottom - R.TOP) / SIZE), 0, R.HEIGHT / SIZE - 1), out = [];
      for (let row = y0; row <= y1; row++) for (let col = x0; col <= x1; col++) out.push([col, row]);
      return out;
    }
    /** When nothing is being fetched, the floors above and below the one on view: going up or down shows them at once. */
    function fetchAhead() {
      clearTimeout(ahead);
      ahead = setTimeout(() => {
        if (waiting || document.hidden || (navigator.connection && navigator.connection.saveData)) return;
        const part = inView();
        if (part.length > 6) return;
        [floor - 1, floor + 1].forEach((z) => part.forEach(([col, row]) => { const name = z + "-" + col + "-" + row, kind = show.path ? "p" : "c"; if (known[kind].has(name)) tile(kind, name); }));
      }, 350);
    }

    // ---- the camera
    const view = { left: 0, top: 0, right: 0, bottom: 0 };
    let ox = 0, oy = 0;   // where the field 0, 0 would be on the canvas, in whole device pixels
    function clampCenter(x, y, s) {
      const halfW = width / 2 / s, halfH = height / 2 / s, edge = Math.min(256, 0.45 * Math.min(width, height) / s);
      const fit = (v, low, high, half) => low - edge + half > high + edge - half ? (low + high) / 2 : R.clamp(v, low - edge + half, high + edge - half);
      return { x: fit(x, R.LEFT, R.LEFT + R.WIDTH, halfW), y: fit(y, R.TOP, R.TOP + R.HEIGHT, halfH) };
    }
    function place() {
      const c = clampCenter(centerX, centerY, scale);
      centerX = c.x; centerY = c.y;
      ox = Math.round(width / 2 - centerX * scale);
      oy = Math.round(height / 2 - centerY * scale);
      view.left = -ox / scale; view.right = (width - ox) / scale; view.top = -oy / scale; view.bottom = (height - oy) / scale;
    }
    const sx = (x) => Math.round(ox + x * scale), sy = (y) => Math.round(oy + y * scale);
    /** The field under a point of the canvas (CSS pixels from its corner). */
    function fieldAt(px, py) { return { x: Math.floor((px * dpr - ox) / scale), y: Math.floor((py * dpr - oy) / scale), z: floor }; }

    // ---- drawing
    function drawTiles(kind, z) {
      inView().forEach(([col, row]) => {
        const name = z + "-" + col + "-" + row;
        if (!known[kind].has(name)) return;
        const t = tile(kind, name);
        if (!t.ready) return;
        // Only the part on view, in whole fields: at 40 pixels a field a tile would be 20,000 pixels wide.
        const x = R.LEFT + col * SIZE, y = R.TOP + row * SIZE;
        const a = R.clamp(Math.floor(view.left - x), 0, SIZE), b = R.clamp(Math.ceil(view.right - x), 0, SIZE), c = R.clamp(Math.floor(view.top - y), 0, SIZE), d = R.clamp(Math.ceil(view.bottom - y), 0, SIZE);
        if (b <= a || d <= c) return;
        const left = sx(x + a), top = sy(y + c);
        ctx.drawImage(t.img, a, c, b - a, d - c, left, top, sx(x + b) - left, sy(y + d) - top);
      });
    }
    /** Lines that stay visible on every ground: dark below, light above. */
    function twice(path, thin, light) {
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0,0,0,.65)"; ctx.lineWidth = Math.round((thin + 2) * dpr); ctx.stroke(path);
      ctx.strokeStyle = light; ctx.lineWidth = Math.max(1, Math.round(thin * dpr)); ctx.stroke(path);
    }
    function drawOutlines() {
      if (floor !== R.GROUND) return;
      const lit = focus != null && outlines.find((o) => o.sub === focus);
      if (!show.outlines && !lit) return;
      ctx.save();
      ctx.setTransform(scale, 0, 0, scale, ox, oy);
      const seen = (o) => o.box[2] >= view.left && o.box[0] <= view.right && o.box[3] >= view.top && o.box[1] <= view.bottom;
      if (lit) {
        const cover = new Path2D();
        cover.rect(view.left, view.top, view.right - view.left, view.bottom - view.top);
        cover.addPath(lit.path);
        ctx.fillStyle = "rgba(0,0,0,.5)";
        ctx.fill(cover, "evenodd");
      }
      ctx.strokeStyle = COLORS.area;
      outlines.forEach((o) => {
        if (!seen(o) || (!show.outlines && o !== lit)) return;
        ctx.lineWidth = (o === lit ? 2.5 : 1.25) * dpr / scale;
        ctx.stroke(o.path);
      });
      ctx.restore();
    }
    function drawGrid() {
      const p = new Path2D(), step = 256;
      for (let x = Math.max(R.LEFT, Math.ceil(view.left / step) * step); x <= Math.min(R.LEFT + R.WIDTH, view.right); x += step) { p.moveTo(sx(x) + 0.5, Math.max(0, sy(R.TOP))); p.lineTo(sx(x) + 0.5, Math.min(height, sy(R.TOP + R.HEIGHT))); }
      for (let y = Math.max(R.TOP, Math.ceil(view.top / step) * step); y <= Math.min(R.TOP + R.HEIGHT, view.bottom); y += step) { p.moveTo(Math.max(0, sx(R.LEFT)), sy(y) + 0.5); p.lineTo(Math.min(width, sx(R.LEFT + R.WIDTH)), sy(y) + 0.5); }
      ctx.strokeStyle = "rgba(255,255,255,.45)";
      ctx.lineWidth = Math.max(1, Math.round(dpr));
      ctx.stroke(p);
    }
    function drawCross() {
      if (!selected || !(show.exiva || show.cross)) return;
      const x = sx(selected.x), y = sy(selected.y), one = Math.max(1, Math.round(scale)), cx = x + one / 2, cy = y + one / 2, p = new Path2D();
      if (show.exiva) {
        [99, 250].forEach((n) => { const s = Math.round(n * scale); p.rect(x - s, y - s, one + 2 * s, one + 2 * s); });
        const far = width + height + Math.abs(cx) + Math.abs(cy);
        for (let i = 0; i < 8; i++) {   // from the edge of "standing next to you" on
          const a = (22.5 + 45 * i) * Math.PI / 180, dx = Math.cos(a), dy = Math.sin(a), near = 4.5 * scale / Math.max(Math.abs(dx), Math.abs(dy));
          p.moveTo(cx + near * dx, cy + near * dy);
          p.lineTo(cx + far * dx, cy + far * dy);
        }
      } else { p.moveTo(cx, 0); p.lineTo(cx, height); p.moveTo(0, cy); p.lineTo(width, cy); }
      twice(p, 1.5, "rgba(255,255,255,.95)");
    }
    let sheet = null;
    function icons() {
      if (!sheet) { sheet = new Image(); sheet.onload = redraw; sheet.src = options.icons; }
      return sheet.complete && sheet.naturalWidth ? sheet : null;
    }
    function picture(item) {
      const src = options.picture && options.picture(item);
      if (!src) return null;
      let img = pictures.get(src);
      if (!img) { img = new Image(); img.onload = redraw; img.src = src; pictures.set(src, img); }
      return img.complete && img.naturalWidth ? img : null;
    }
    function drawItem(item, x, y) {
      const big = scale >= 7 * dpr;
      if (item.icon != null) {
        const k = Math.max(1, Math.round(dpr)) * (scale >= 12 * dpr ? 2 : 1), size = ICON * k, img = icons();
        if (img) ctx.drawImage(img, item.icon * ICON, 0, ICON, ICON, Math.round(x - size / 2), Math.round(y - size / 2), size, size);
        if (item.kind === "own") { ctx.strokeStyle = COLORS.own; ctx.lineWidth = 2 * dpr; ctx.strokeRect(Math.round(x - size / 2) - 2 * dpr, Math.round(y - size / 2) - 2 * dpr, size + 4 * dpr, size + 4 * dpr); }
        return size / 2;
      }
      const img = item.kind === "boss" && scale >= 4 * dpr ? picture(item) : null;
      if (img) {
        const k = Math.max(1, Math.round(dpr)) * Math.max(img.naturalWidth, img.naturalHeight) > 40 * dpr ? 1 : Math.max(1, Math.round(dpr)), w = img.naturalWidth * k, h = img.naturalHeight * k;
        ctx.drawImage(img, Math.round(x - w / 2), Math.round(y - h / 2), w, h);
        return Math.max(w, h) / 2;
      }
      const r = (item.kind === "house" ? (big ? 7 : 4.5) : big ? 6 : 4.5) * dpr, p = new Path2D();
      if (item.kind === "boss") { p.moveTo(x, y - r * 1.35); p.lineTo(x + r * 1.35, y); p.lineTo(x, y + r * 1.35); p.lineTo(x - r * 1.35, y); p.closePath(); }
      else if (item.kind === "house") { p.moveTo(x, y - r); p.lineTo(x + r, y - r * 0.1); p.lineTo(x + r * 0.72, y - r * 0.1); p.lineTo(x + r * 0.72, y + r * 0.85); p.lineTo(x - r * 0.72, y + r * 0.85); p.lineTo(x - r * 0.72, y - r * 0.1); p.lineTo(x - r, y - r * 0.1); p.closePath(); }
      else p.arc(x, y, r, 0, 2 * Math.PI);
      ctx.lineJoin = "round";
      ctx.strokeStyle = "#000"; ctx.lineWidth = 4.5 * dpr; ctx.stroke(p);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2.5 * dpr; ctx.stroke(p);
      ctx.fillStyle = COLORS[item.kind] || COLORS.npc;
      ctx.fill(p);
      return r + 2 * dpr;
    }
    const measured = new Map();
    function textWidth(text, font) {
      const key = font + text;
      let w = measured.get(key);
      if (w == null) { ctx.font = font; w = ctx.measureText(text).width; measured.set(key, w); }
      return w;
    }
    const fontOf = (px, weight) => (weight || 600) + " " + Math.round(px * dpr) + "px " + (options.font || "sans-serif");
    function drawLabels(list) {
      const pad = 3 * dpr;
      R.room(list.map((l) => {
        const w = textWidth(l.text, l.font) + 2 * pad, h = l.px * dpr * 1.25 + pad;
        return { x: l.x - w / 2, y: l.below ? l.y : l.y - h / 2, w: w, h: h, l: l };
      }).filter((b) => b.x + b.w > 0 && b.x < width && b.y + b.h > 0 && b.y < height)).forEach((b) => {
        ctx.font = b.l.font; ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.lineJoin = "round";
        ctx.strokeStyle = "rgba(0,0,0,.85)"; ctx.lineWidth = 3.5 * dpr;
        ctx.strokeText(b.l.text, b.x + b.w / 2, b.y + b.h / 2);
        ctx.fillStyle = b.l.color || "#fff";
        ctx.fillText(b.l.text, b.x + b.w / 2, b.y + b.h / 2);
        if (b.l.item) hits.push({ x: b.x + b.w / 2, y: b.y + b.h / 2, w: b.w / 2, h: b.h / 2, item: b.l.item, label: true });
      });
    }
    function drawPin() {
      if (!selected) return;
      const here = selected.z === floor, one = Math.max(1, Math.round(scale)), x = sx(selected.x), y = sy(selected.y), cx = x + one / 2, cy = y + one / 2, r = 8.5 * dpr;
      ctx.save();
      if (!here) ctx.globalAlpha = 0.55;
      if (here && scale >= 4 * dpr) { const box = new Path2D(); box.rect(x, y, one, one); twice(box, 1.5, "#fff"); }
      const tip = here && scale >= 4 * dpr ? y : cy, p = new Path2D(), top = tip - 2.6 * r;
      p.moveTo(cx, tip);
      p.bezierCurveTo(cx - r * 0.35, tip - r, cx - r, top + r * 1.35, cx - r, top + r);
      p.arc(cx, top + r, r, Math.PI, 0);
      p.bezierCurveTo(cx + r, top + r * 1.35, cx + r * 0.35, tip - r, cx, tip);
      p.closePath();
      ctx.lineJoin = "round";
      ctx.strokeStyle = "rgba(0,0,0,.75)"; ctx.lineWidth = 4 * dpr; ctx.stroke(p);
      ctx.strokeStyle = "#fff"; ctx.lineWidth = 2 * dpr; ctx.stroke(p);
      ctx.fillStyle = here ? "#d89a1e" : "#6c727a"; ctx.fill(p);
      ctx.fillStyle = "#fff";
      if (here) { ctx.beginPath(); ctx.arc(cx, top + r, r * 0.38, 0, 2 * Math.PI); ctx.fill(); }
      else { ctx.font = fontOf(10, 700); ctx.textAlign = "center"; ctx.textBaseline = "middle"; ctx.fillText(R.floorText(selected.z), cx, top + r); }   // it stands on another floor: which one
      ctx.restore();
    }
    function draw() {
      place();
      hits = [];
      ctx.setTransform(1, 0, 0, 1, 0, 0);
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#000";
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = scale < 1;
      if (floor !== R.GROUND && show.ground) { ctx.globalAlpha = floor < R.GROUND ? 0.38 : 0.24; drawTiles("c", R.GROUND); ctx.globalAlpha = 1; }
      drawTiles(show.path ? "p" : "c", floor);
      ctx.imageSmoothingEnabled = false;
      drawOutlines();
      if (show.grid) drawGrid();
      drawCross();
      const near = scale >= 7 * dpr, labels = [], css = scale / dpr;
      const list = show.names && floor === R.GROUND ? names.filter((n) => css < 2 ? n.wide : !n.wide || n.only) : [];
      const thing = (item, away) => {
        if (item.x < view.left - 6 || item.x > view.right + 6 || item.y < view.top - 6 || item.y > view.bottom + 6) return;
        const x = ox + (item.x + 0.5) * scale, y = oy + (item.y + 0.5) * scale;
        if (away) ctx.globalAlpha = 0.6;
        const r = drawItem(item, x, y);
        ctx.globalAlpha = 1;
        hits.push({ x: x, y: y, w: r, h: r, item: item });
        if (item.name && item.kind !== "marker" && (near || item.kind === "boss" && css >= 2) && (item.kind !== "house" || css >= 12)) labels.push({ text: (item.label || item.name) + (item.here && item.here.length > 1 ? "  +" + (item.here.length - 1) : "") + (away ? "  (" + R.floorText(item.z) + ")" : ""), px: 12, font: fontOf(12), x: x, y: y + r + dpr, below: true, item: item });
      };
      layers.forEach((layer) => {
        if (!layer.on) return;
        // A layer with few things (bosses, own places) also shows, fainter, what is on the other floors.
        if (layer.deep) layer.floors.forEach((items, z) => { if (z !== floor) items.forEach((item) => thing(item, true)); });
        layer.floors[floor].forEach((item) => { if (!layer.pass || layer.pass(item, css)) thing(item, false); });
      });
      list.sort((a, b) => (b.city || 0) - (a.city || 0));
      drawLabels(list.map((n) => { const px = n.wide || n.city ? 14 : 12; return { text: n.name, px: px, font: fontOf(px, n.city || n.wide ? 700 : 600), x: ox + (n.x + 0.5) * scale, y: oy + (n.y + 0.5) * scale, color: n.sub != null && n.sub === focus ? "#ffd84d" : "#fff", item: n }; }).concat(labels));
      drawPin();
      prune();
    }

    // ---- frames: only while something moves or has changed
    function redraw() { dirty = true; if (!frame) { last = performance.now(); frame = requestAnimationFrame(tick); } }
    function tick(now) {
      frame = 0;
      const dt = Math.min(64, Math.max(1, now - last)), jump = still.matches;
      last = now;
      let moving = false;
      if (scale !== target) {
        const next = jump ? target : scale * Math.pow(target / scale, 1 - Math.exp(-dt / EASE));
        scale = Math.abs(target / next - 1) < 0.004 ? target : next;
        if (pivot) { centerX = pivot.x - (pivot.px - width / 2) / scale; centerY = pivot.y - (pivot.py - height / 2) / scale; }
        if (scale === target) pivot = null;
        moving = scale !== target;
        dirty = true;
      }
      if (pan) {
        const c = clampCenter(pan.x, pan.y, scale), f = jump ? 1 : 1 - Math.exp(-dt / pan.tau);
        centerX += (c.x - centerX) * f; centerY += (c.y - centerY) * f;
        if (Math.abs(c.x - centerX) * scale < 0.5 && Math.abs(c.y - centerY) * scale < 0.5) { centerX = c.x; centerY = c.y; pan = null; } else moving = true;
        dirty = true;
      }
      if (dirty) { dirty = false; draw(); call("onView", state()); }
      if (moving || dirty) frame = frame || requestAnimationFrame(tick); else fetchAhead();
    }
    function state() { return { x: centerX, y: centerY, z: floor, level: level, lowest: lowest(), moving: scale !== target || !!pan, left: view.left, top: view.top, right: view.right, bottom: view.bottom }; }

    // ---- moving
    function zoomTo(next, px, py) {
      next = R.clamp(next, lowest(), R.LEVELS.length - 1);
      if (next === level) return;
      level = next;
      target = scaleOf(level);
      pan = null;
      if (px == null) { px = width / 2; py = height / 2; }
      pivot = { px: px, py: py, x: (px - width / 2) / scale + centerX, y: (py - height / 2) / scale + centerY };
      redraw();
    }
    function setFloor(z) {
      z = R.clamp(z, 0, R.FLOORS - 1);
      if (z === floor) return;
      floor = z;
      hovered = null;
      redraw();
    }
    /** Moves the middle to a position: gliding when it is near, else at once. */
    function go(p, toLevel) {
      const zoomed = toLevel != null && toLevel !== level, x = p.x + 0.5, y = p.y + 0.5 + covered * dpr / 2 / (toLevel != null ? scaleOf(R.clamp(toLevel, lowest(), R.LEVELS.length - 1)) : target), way = Math.max(Math.abs(x - centerX), Math.abs(y - centerY)) * scale;
      if (p.z != null) floor = R.clamp(p.z, 0, R.FLOORS - 1);
      if (toLevel != null) { level = R.clamp(toLevel, lowest(), R.LEVELS.length - 1); target = scale = scaleOf(level); pivot = null; }
      if (zoomed || way > 1.5 * Math.max(width, height) || still.matches) { centerX = x; centerY = y; pan = null; } else pan = { x: x, y: y, tau: 90 };
      redraw();
    }
    /** A step of the arrow keys: steps in quick succession add up. */
    function step(dx, dy) {
      const from = pan || { x: centerX, y: centerY };
      pan = Object.assign(clampCenter(from.x + dx * 110 * dpr / scale, from.y + dy * 110 * dpr / scale, scale), { tau: EASE });
      redraw();
    }

    // ---- the pointer
    /** What is drawn under a point: the nearest thing within reach. Things before labels. */
    function hit(px, py, reach) {
      const x = px * dpr, y = py * dpr, r = reach * dpr;
      let best = null, low = Infinity;
      hits.forEach((h) => {
        const dx = Math.max(0, Math.abs(h.x - x) - h.w), dy = Math.max(0, Math.abs(h.y - y) - h.h), d = Math.max(dx, dy) + (h.label ? r : 0);
        if (Math.max(dx, dy) > (h.label ? 0 : r)) return;
        const all = d * 1000 + Math.abs(h.x - x) + Math.abs(h.y - y);
        if (all < low) { low = all; best = h.item; }
      });
      return best;
    }
    const pointers = new Map();
    let drag = null, pinch = null, tapped = 0;
    const local = (e) => ({ x: e.offsetX, y: e.offsetY });   // of the canvas: it has no border and nothing in it
    function begin(p) { drag = { x: p.x, y: p.y, cx: centerX, cy: centerY, moved: false, trail: [] }; pan = null; }
    function beginPinch() {
      const [a, b] = [...pointers.values()], x = (a.x + b.x) / 2 * dpr, y = (a.y + b.y) / 2 * dpr;
      drag = null; pan = null; pivot = null; target = scale;
      pinch = { d: Math.max(20, Math.hypot(a.x - b.x, a.y - b.y)), scale: scale, x: (x - width / 2) / scale + centerX, y: (y - height / 2) / scale + centerY, px: x, py: y };
    }
    function endPinch() {   // the nearest step, around the middle of the fingers
      const low = lowest();
      let best = low;
      R.LEVELS.forEach((_, i) => { if (i >= low && Math.abs(Math.log(scaleOf(i) / scale)) < Math.abs(Math.log(scaleOf(best) / scale))) best = i; });
      level = best; target = scaleOf(level);
      pivot = { px: pinch.px, py: pinch.py, x: (pinch.px - width / 2) / scale + centerX, y: (pinch.py - height / 2) / scale + centerY };
      pinch = null;
      redraw();
    }
    on(canvas, "pointerdown", (e) => {
      if (e.pointerType === "mouse" && e.button !== 0) return;
      const p = local(e);
      try { canvas.setPointerCapture(e.pointerId); } catch (x) { /* a pointer that has ended already */ }
      pointers.set(e.pointerId, p);
      if (pointers.size === 1) begin(p); else if (pointers.size === 2) beginPinch();
      canvas.focus({ preventScroll: true });
    });
    on(canvas, "pointermove", (e) => {
      const p = local(e);
      if (!pointers.has(e.pointerId)) { if (e.pointerType === "mouse") hover(p); return; }
      pointers.set(e.pointerId, p);
      if (pinch && pointers.size >= 2) {
        const [a, b] = [...pointers.values()];
        pinch.px = (a.x + b.x) / 2 * dpr; pinch.py = (a.y + b.y) / 2 * dpr;
        scale = target = R.clamp(pinch.scale * Math.hypot(a.x - b.x, a.y - b.y) / pinch.d, scaleOf(lowest()) * 0.8, scaleOf(R.LEVELS.length - 1) * 1.15);
        centerX = pinch.x - (pinch.px - width / 2) / scale; centerY = pinch.y - (pinch.py - height / 2) / scale;
        redraw();
      } else if (drag) {
        if (!drag.moved && Math.max(Math.abs(p.x - drag.x), Math.abs(p.y - drag.y)) <= (DRAG[e.pointerType] || DRAG.touch)) return;
        if (!drag.moved) { drag.moved = true; canvas.classList.add("is-dragged"); call("onHover", null, null); }
        const c = clampCenter(drag.cx - (p.x - drag.x) * dpr / scale, drag.cy - (p.y - drag.y) * dpr / scale, scale);
        centerX = c.x; centerY = c.y;
        drag.trail.push({ t: e.timeStamp, x: p.x, y: p.y });
        if (drag.trail.length > 12) drag.trail.shift();
        redraw();
      }
    });
    function release(e, cancelled) {
      if (!pointers.delete(e.pointerId)) return;
      canvas.classList.remove("is-dragged");
      if (pinch) { if (pointers.size < 2) { endPinch(); drag = null; } return; }   // the finger that stays does not go on moving the map
      const d = drag, p = local(e);
      drag = null;
      if (!d || cancelled) return;
      if (d.moved) {   // a flick goes on
        const from = d.trail.find((s) => e.timeStamp - s.t < 90);
        if (from && e.timeStamp > from.t) {
          const ms = Math.max(8, e.timeStamp - from.t), vx = (p.x - from.x) / ms, vy = (p.y - from.y) / ms;
          if (Math.hypot(vx, vy) > 0.25) { pan = { x: centerX - vx * GLIDE * 1.6 * dpr / scale, y: centerY - vy * GLIDE * 1.6 * dpr / scale, tau: GLIDE }; redraw(); }
        }
        return;
      }
      if (e.pointerType !== "mouse" && e.timeStamp - tapped < 300) { tapped = 0; zoomTo(level + 1, p.x * dpr, p.y * dpr); return; }
      tapped = e.timeStamp;
      const at = fieldAt(p.x, p.y), item = hit(p.x, p.y, e.pointerType === "mouse" ? 5 : 14);
      if (item) call("onSelect", { x: item.x, y: item.y, z: item.z == null ? floor : item.z }, item);
      else if (R.within(at)) call("onSelect", at, null);
    }
    on(canvas, "pointerup", (e) => release(e, false));
    on(canvas, "pointercancel", (e) => release(e, true));
    on(canvas, "pointerleave", (e) => { if (!pointers.has(e.pointerId)) { hovered = null; call("onHover", null, null); } });
    on(window, "blur", () => { pointers.clear(); drag = pinch = null; canvas.classList.remove("is-dragged"); if (target === scale && scale !== scaleOf(level)) { target = scaleOf(level); redraw(); } });
    on(canvas, "dblclick", (e) => { const p = local(e); zoomTo(level + 1, p.x * dpr, p.y * dpr); });
    function hover(p) {
      const item = hit(p.x, p.y, 4), at = fieldAt(p.x, p.y);
      hovered = item;
      canvas.classList.toggle("is-over", !!item);
      call("onHover", R.within(at) ? at : null, item, p.x, p.y);
    }
    // The wheel: 100 for a notch of a mouse, many small ones from a trackpad; with Ctrl it is the trackpad's pinch.
    let turned = 0, turnedAt = 0, steppedAt = 0;
    on(canvas, "wheel", (e) => {
      e.preventDefault();
      const by = e.deltaY * (e.deltaMode === 1 ? 33 : e.deltaMode === 2 ? 400 : 1) * (e.ctrlKey ? 4 : 1), now = performance.now(), p = local(e);
      if (now - turnedAt > 250 || by * turned < 0) turned = 0;
      turned += by; turnedAt = now;
      if (Math.abs(turned) < 60 || now - steppedAt < 90) return;
      zoomTo(level + (turned < 0 ? 1 : -1), p.x * dpr, p.y * dpr);
      turned = 0; steppedAt = now;
    }, { passive: false });

    // ---- the window
    function resize() {
      const ratio = window.devicePixelRatio || 1, w = Math.max(1, Math.round(canvas.clientWidth * ratio)), h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (w === width && h === height && ratio === dpr) return;
      width = canvas.width = w; height = canvas.height = h;
      dpr = ratio;
      level = Math.max(level, lowest());
      scale = target = scaleOf(level);
      pivot = null;
      frame = frame || 0;
      dirty = false;
      draw();   // at once: a canvas is empty after it changed its size
      call("onView", state());
      fetchAhead();
    }
    const watcher = new ResizeObserver(resize);
    watcher.observe(canvas);
    on(document, "visibilitychange", () => { if (!document.hidden) redraw(); });
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { measured.clear(); redraw(); });

    /** What a field is like to walk on: {kind: "walk", speed} (less is faster), {kind: "wall"}, {kind: "none"} (nothing explored), or null when the browser does not let the picture be read. */
    function ground(p) {
      const col = Math.floor((p.x - R.LEFT) / SIZE), row = Math.floor((p.y - R.TOP) / SIZE), name = p.z + "-" + col + "-" + row;
      if (!known.p.has(name)) return Promise.resolve({ kind: "none" });
      return new Promise((resolve) => {
        const t = tile("p", name);
        const read = () => {
          try {
            const one = document.createElement("canvas"), c = one.getContext("2d");
            one.width = one.height = 1;
            c.drawImage(t.img, (p.x - R.LEFT) % SIZE, (p.y - R.TOP) % SIZE, 1, 1, 0, 0, 1, 1);
            const d = c.getImageData(0, 0, 1, 1).data, hex = [d[0], d[1], d[2]].map((v) => ("0" + v.toString(16)).slice(-2)).join(""), found = meta.ground.find((g) => g[1] === hex);
            resolve(d[3] === 0 ? { kind: "none" } : hex === meta.wall ? { kind: "wall" } : found ? { kind: "walk", speed: found[0] } : null);
          } catch (e) { resolve(null); }
        };
        if (t.ready) read(); else { t.img.addEventListener("load", read, { once: true }); setTimeout(() => resolve(null), 8000); }
      });
    }

    return {
      canvas: canvas, state: state, zoom: (by) => zoomTo(level + by), zoomTo: (i) => zoomTo(i), floor: setFloor, go: go, step: step, retry: retry, ground: ground, resize: resize, redraw: redraw,
      select: (p) => { selected = p; redraw(); }, focus: (sub) => { if (focus !== sub) { focus = sub; redraw(); } },
      cover: (px) => { covered = px; },
      set: (more) => { Object.assign(show, more); redraw(); }, shown: () => Object.assign({}, show),
      layer: (id, floors, isOn, pass, deep) => { layers.set(id, { floors: floors, on: isOn, pass: pass, deep: deep }); redraw(); }, layerOn: (id, isOn) => { const l = layers.get(id); if (l && l.on !== isOn) { l.on = isOn; redraw(); } }, hasLayer: (id) => layers.has(id),
      outlines: (list) => { outlines = list; redraw(); }, names: (list) => { names = list; redraw(); },
      /** Where a field is on the canvas, in CSS pixels (for the tests). */
      pixel: (p) => ({ x: (sx(p.x) + scale / 2) / dpr, y: (sy(p.y) + scale / 2) / dpr }),
      destroy: () => { stop.abort(); watcher.disconnect(); cancelAnimationFrame(frame); clearTimeout(ahead); tiles.clear(); pictures.clear(); canvas.remove(); }
    };
  }

  window.TFMapView = { create: create };
})();
