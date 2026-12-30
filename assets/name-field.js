/*
 * A field for a character's name that suggests names while one types (after site.js and search.js). The header search has its own list
 * for every kind of thing; this is for the fields that ask for a player: the character lookup, the tracker's search, directory and
 * profile page, My Tibia and the comparison.
 *
 *   TFNameField.attach(input, options)   turns the field into a combobox; what the form does with a name stays as it is
 *
 * * where the names come from: TFSearch (search.js) for characters. known() is shown at once, the tracker is asked when typing pauses,
 *   and an answer for a text that is no longer in the field is dropped (its request is cancelled as well);
 * * a list never shows a name that does not fit the text in the field: what is left of the earlier list stays, the rest goes;
 * * arrow keys mark a name, Enter or a tap takes it: the full name is put into the field and the form is sent, as if it had been typed.
 *   Without a marked name Enter sends what was typed. Escape closes the list, Tab goes on;
 * * the field keeps the focus all the time (APG combobox with a listbox popup, like the header search).
 *
 * options: source {known(text) -> {items, done}, ask(text, signal) -> Promise of items, describe(item) -> small text, least: letters,
 * delay: ms, asking, none: what a wait and an empty list say, fault(error) -> text}, pick(item) instead of sending the form,
 * filter(items), quiet: say nothing when no name is found (the field also takes other things than players).
 */
(function () {
  "use strict";
  var FIND = window.TFSearch, TF = window.TF || {}, t = TF.t || String;
  var MAX = 8, DELAY = 200, PATIENCE = 250;   // names shown; ms without typing until the tracker is asked; ms until a wait is mentioned
  var count = 0, number = window.Intl ? new Intl.NumberFormat(TF.intl || "en-US") : { format: String };
  function clean(s) { return String(s == null ? "" : s).replace(/\s+/g, " ").trim(); }

  /** Characters by the beginning of their name. */
  var players = {
    least: 1, delay: DELAY, asking: "js.searchBox.askingPlayers", none: "js.searchBox.noPlayers",
    fault: function () { return t("js.searchBox.noPlayerNames"); },
    known: function (text) { return FIND.known("character", text); },
    ask: function (text, signal) { return FIND.suggest("character", text, signal); },
    describe: function (x) {
      return [x.level ? t("js.levelVocation", { level: number.format(x.level), vocation: x.vocation && x.vocation !== "None" ? x.vocation : "" }).trim() : "", x.world].filter(Boolean).join(" · ");
    }
  };

  function attach(input, o) {
    o = o || {};
    var from = o.source || players;
    if (!FIND || !input || (from === players && !FIND.people())) return null;   // without the tracker there are no names to suggest
    var id = "name-list-" + (++count), had = document.activeElement === input;
    var box = document.createElement("div"), popup = document.createElement("div"), note = document.createElement("p"), listbox = document.createElement("ul");
    box.className = "name-field";
    input.parentNode.insertBefore(box, input);
    box.appendChild(input);
    popup.className = "search-popup name-popup";
    popup.hidden = true;
    note.className = "search-status";
    note.hidden = true;
    listbox.className = "search-options";
    listbox.id = id;
    listbox.setAttribute("role", "listbox");
    listbox.setAttribute("aria-label", t("js.searchBox.suggestions"));
    popup.appendChild(note);
    popup.appendChild(listbox);
    box.appendChild(popup);
    input.setAttribute("role", "combobox");
    input.setAttribute("aria-autocomplete", "list");
    input.setAttribute("aria-expanded", "false");
    input.setAttribute("aria-controls", id);
    if (had) input.focus();

    var asked = null;                       // the text the list belongs to
    var settled = key(input.value);         // a text that is no question any more: it was there from the start, taken from the list or sent
    var items = [], shown = [], drawn = "", active = -1;
    var waiting = false, slow = false, failed = null, timer = null, patience = null, ctl = null, turn = 0, speak = null, moved = false;

    function key(s) { return clean(s).toLowerCase(); }
    function isOpen() { return !popup.hidden; }
    function stop() {
      turn++;
      clearTimeout(timer);
      clearTimeout(patience);
      if (ctl) ctl.abort();
      ctl = null;
      waiting = slow = false;
    }
    function mark(i) {
      active = i >= 0 && i < shown.length ? i : -1;
      Array.prototype.forEach.call(listbox.children, function (li, k) { li.setAttribute("aria-selected", k === active ? "true" : "false"); });
      if (active < 0) { input.removeAttribute("aria-activedescendant"); return; }
      input.setAttribute("aria-activedescendant", id + "-" + active);
      listbox.children[active].scrollIntoView({ block: "nearest" });
    }
    function outside(ev) { if (!box.contains(ev.target)) close(); }
    /** What an open list listens to: a press elsewhere, and the size of what can be seen (a phone's keyboard, a turned screen). */
    function watch(how) {
      document[how]("pointerdown", outside, true);
      (window.visualViewport || window)[how]("resize", fit);
    }
    function close() {
      clearTimeout(speak);
      if (isOpen()) watch("removeEventListener");
      popup.hidden = true;
      input.setAttribute("aria-expanded", "false");
      mark(-1);
    }
    /**
     * Under the field, or above it when there is more room; never wider than the screen and never behind a phone's keyboard. When both
     * sides are short (a phone with its keyboard open), the page moves the field up below the header, once until the field is left.
     */
    function fit() {
      var v = window.visualViewport, wide = document.documentElement.clientWidth, top = v ? v.offsetTop : 0, end = v ? v.offsetTop + v.height : window.innerHeight;
      var r = input.getBoundingClientRect(), head = document.querySelector(".site-header"), start = Math.max(top, head ? head.getBoundingClientRect().bottom : 0);
      var below = end - r.bottom - 12, above = r.top - start - 12, up = below < 180 && above > below;
      if (!moved && Math.max(below, above) < 260 && above > 20) {
        moved = true;
        window.scrollBy({ top: above, behavior: "instant" });
        fit();
        return;
      }
      var width = Math.min(Math.max(r.width, 288), wide - 16);
      popup.classList.toggle("is-up", up);
      popup.style.maxHeight = Math.max(120, Math.min(512, Math.round(up ? above : below))) + "px";
      popup.style.width = width + "px";
      popup.style.left = Math.min(0, wide - 8 - r.left - width) + "px";
    }

    /** Shows names, or a line of text, or nothing. */
    function show(names, text) {
      var before = active >= 0 && isOpen() ? key(shown[active].name) : null, now = key(input.value) + "|" + JSON.stringify(names.map(function (x) { return [x.name, from.describe(x)]; }));
      if (document.activeElement !== input || (!names.length && !text)) { shown = []; drawn = ""; close(); return; }
      shown = names;
      if (now !== drawn) {
        drawn = now;
        listbox.textContent = "";
        names.forEach(function (x, i) {
          var li = document.createElement("li"), line = document.createElement("span"), about = from.describe(x);
          li.className = "search-option";
          li.id = id + "-" + i;
          li.setAttribute("role", "option");
          li.setAttribute("aria-selected", "false");
          line.className = "search-option-text";
          line.appendChild(FIND.nameOf(document, x.name, input.value));
          if (about) {
            var small = document.createElement("span");
            small.className = "search-option-meta";
            small.textContent = about;
            line.appendChild(small);
          }
          li.appendChild(line);
          listbox.appendChild(li);
        });
      }
      listbox.hidden = !names.length;
      note.hidden = !text;
      note.textContent = text || "";
      popup.classList.toggle("is-waiting", waiting && slow);
      if (!isOpen()) {
        popup.hidden = false;
        input.setAttribute("aria-expanded", "true");
        watch("addEventListener");
      }
      fit();
      // The name marked with the arrow keys stays marked when more names arrive.
      var again = -1;
      if (before != null) names.forEach(function (x, i) { if (key(x.name) === before) again = i; });
      mark(again);
      clearTimeout(speak);
      if (!waiting && TF.announce) speak = setTimeout(function () { if (isOpen()) TF.announce(text || t("js.searchBox.count", { n: shown.length })); }, 700);
    }
    function draw() {
      var names = (o.filter ? o.filter(items) : items).slice(0, MAX), text = "";
      if (!names.length) {
        if (waiting) text = slow || isOpen() ? t(from.asking) : "";
        else if (failed) text = from.fault(failed);
        else if (!o.quiet) text = t(items.short ? "js.searchBox.threeLetters" : from.none);
      }
      show(names, text);
    }

    /** Looks for what stands in the field now. again: also when it was looked for before (the arrow keys open the list again). */
    function look(again) {
      var text = clean(input.value), valid = from !== players || FIND.nameLike(text);
      if (key(text) === asked && (waiting || !(again || failed))) { draw(); return; }
      stop();
      failed = null;
      asked = key(text);
      if (!text || text.length < (from.least || 1)) { items = []; show([], ""); return; }
      if (!valid) { items = []; draw(); return; }   // no name can be written like this
      var have = from.known(text), mine = turn;
      items = have.items;
      waiting = !have.done;
      if (waiting) {
        patience = setTimeout(function () { slow = true; draw(); }, PATIENCE + (from.delay || 0));
        timer = setTimeout(function () {
          ctl = window.AbortController ? new AbortController() : null;
          function answered(list, error) {
            if (mine !== turn) return;   // the field has another text by now
            clearTimeout(patience);
            waiting = slow = false;
            failed = error;
            if (list) items = list;
            draw();
          }
          from.ask(text, ctl && ctl.signal).then(function (list) { answered(list, null); }, function (e) { answered(null, e || {}); });
        }, from.delay || 0);
      }
      draw();
    }

    /** Takes a name; by finger: the phone's keyboard goes away, what the name leads to is behind it. */
    function take(i, byFinger) {
      var x = shown[i];
      if (!x) return;
      stop();
      if (byFinger) input.blur();
      input.value = x.name;
      settled = asked = key(x.name);
      items = [x];
      close();
      if (o.pick) { o.pick(x); return; }
      var form = input.form;
      if (!form) return;
      if (form.requestSubmit) form.requestSubmit();
      else if (form.dispatchEvent(new Event("submit", { bubbles: true, cancelable: true }))) form.submit();
    }

    input.addEventListener("input", function (ev) { settled = null; if (!ev.isComposing) look(); });
    input.addEventListener("compositionend", function () { look(); });
    input.addEventListener("focus", function () { if (from === players) FIND.loadPlayers(); if (key(input.value) !== settled) look(); });
    input.addEventListener("blur", function () { moved = false; close(); });
    input.addEventListener("keydown", function (ev) {
      if (ev.isComposing) return;
      if (ev.key === "ArrowDown" || ev.key === "ArrowUp") {
        ev.preventDefault();
        if (!isOpen()) look(true);
        if (!isOpen() || !shown.length) return;
        mark(ev.key === "ArrowDown" ? (active + 1) % shown.length : active > 0 ? active - 1 : shown.length - 1);   // around the ends
      } else if (ev.key === "Enter") {
        if (isOpen() && active >= 0) { ev.preventDefault(); take(active); }
      } else if (ev.key === "Escape" && isOpen()) {
        ev.preventDefault();   // the text stays; a second Escape is the browser's and empties the field
        ev.stopPropagation();
        close();
      }
    });
    // A press in the list keeps the focus in the field, so the list is still there when the click arrives (Safari, Firefox).
    popup.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
    var finger = false;   // what pressed last: Safari's click event does not say
    popup.addEventListener("pointerdown", function (ev) { finger = ev.pointerType === "touch"; });
    popup.addEventListener("touchstart", function () { finger = true; }, { passive: true });
    listbox.addEventListener("click", function (ev) {
      var li = ev.target.closest && ev.target.closest("[role=option]");
      if (li) take(Array.prototype.indexOf.call(listbox.children, li), finger);
    });
    if (input.form) input.form.addEventListener("submit", function () {
      stop();
      settled = key(input.value);
      asked = null;
      close();
    }, true);   // before the form's own handler, which may show something in the list

    return { show: function (names, text) { stop(); items = names; asked = key(input.value); show(names.slice(0, MAX), text); }, close: close };
  }

  window.TFNameField = { attach: attach, players: players };
})();
