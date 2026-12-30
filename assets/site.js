/*
 * Tibia Foundry website shell (every page): texts (TF.t), theme, language selector and offer, copy buttons, screenshot tabs, lightbox and the analytics click events.
 * Texts come from window.TF_I18N (written into each page by build_site.py from src/locales/<lang>.json).
 */
(function () {
  "use strict";
  var root = document.documentElement;
  root.classList.remove("no-js");   // also done by the layout's first script, before the first paint

  // ---------------------------------------------------------------- texts: this language, else English (never a bare key)
  var I18N = window.TF_I18N || { lang: "en", intl: "en-US", strings: {}, fallback: {}, languages: [] };
  var SITE = window.TF_SITE || {};
  var DEV = location.protocol === "file:" || /^(localhost|127\.0\.0\.1|\[::1\])$/.test(location.hostname);
  var numberFormat = window.Intl ? new Intl.NumberFormat(I18N.intl) : null;
  function t(key, vars) {
    var text = I18N.strings[key];
    if (text == null || text === "") {
      text = I18N.fallback[key];
      if (DEV) console.warn('[i18n] "' + key + '" is missing in ' + I18N.lang + (text == null ? " and in English" : "; English is shown"));
      if (text == null) text = key;
    }
    // A date can end in a full stop of its own ("19. Feb."): at the end of a sentence it is the sentence's as well.
    return String(text).replace(/\{(\w+)\}(\.(?!\.))?/g, function (m, name, stop) {
      if (!vars || vars[name] == null) return m;
      var value = typeof vars[name] === "number" && numberFormat ? numberFormat.format(vars[name]) : String(vars[name]);
      return value + (stop && !/\.$/.test(value) ? stop : "");
    });
  }
  function store(key, value) { try { localStorage.setItem(key, value); } catch (e) { /* storage blocked */ } }
  function read(key) { try { return localStorage.getItem(key); } catch (e) { return null; } }

  // ---------------------------------------------------------------- copy to clipboard (data-copy="text" or data-copy-from="#id")
  function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) return navigator.clipboard.writeText(text);
    return new Promise(function (resolve, reject) {
      var area = document.createElement("textarea");
      area.value = text; area.setAttribute("readonly", ""); area.style.position = "fixed"; area.style.opacity = "0";
      document.body.appendChild(area); area.select();
      var ok = false; try { ok = document.execCommand("copy"); } catch (e) { ok = false; }
      document.body.removeChild(area);
      if (ok) resolve(); else reject(new Error("copy failed"));
    });
  }
  var live = document.getElementById("live-status");
  function announce(message) { if (live) { live.textContent = ""; setTimeout(function () { live.textContent = message; }, 30); } }
  function confirmCopy(button, ok) {
    var label = button.querySelector(".copy-label") || button;
    if (!button.dataset.label) button.dataset.label = label.textContent;
    label.textContent = ok ? t("js.copied") : t("js.copyFailed");
    button.classList.toggle("copied", ok);
    announce(ok ? t("js.copied") : t("js.copyFailed"));
    clearTimeout(button._copyTimer);
    button._copyTimer = setTimeout(function () { label.textContent = button.dataset.label; button.classList.remove("copied"); }, 1800);
  }
  // Safari does not focus a button or a box that is clicked. The pages count on it: the map's keys go on working, a list drawn anew keeps the focus where it was.
  document.addEventListener("click", function (e) {
    var button = e.target.closest && e.target.closest("button,summary,input[type=checkbox],input[type=radio]"), now = document.activeElement;
    if (button && !button.disabled && now !== button && (!now || now.contains(button))) button.focus({ preventScroll: true });   // what has the focus instead is the page or a part of it around the button
  }, true);
  document.addEventListener("click", function (e) {
    var button = e.target.closest && e.target.closest("[data-copy],[data-copy-from]");
    if (!button) return;
    e.preventDefault();
    var text = button.getAttribute("data-copy");
    if (text == null) { var from = document.querySelector(button.getAttribute("data-copy-from")); text = from ? from.textContent : ""; }
    copyText(text).then(function () { confirmCopy(button, true); }, function () { confirmCopy(button, false); });
  });

  // Runs fn at every full minute while the page is visible, and once when it becomes visible again (so nothing shows a stale clock
  // after the tab was in the background); hidden pages run no timer. Used by the calculators and the "Today in Tibia" panel.
  function everyMinute(fn) {
    var tick = null;
    function schedule() {
      clearTimeout(tick);
      if (document.hidden) return;
      tick = setTimeout(function () { fn(); schedule(); }, 60000 - (Date.now() % 60000) + 50);
    }
    document.addEventListener("visibilitychange", function () { if (!document.hidden) fn(); schedule(); });
    schedule();
  }

  window.TF = { t: t, lang: I18N.lang, intl: I18N.intl, site: SITE, copy: copyText, confirmCopy: confirmCopy, announce: announce, dev: DEV, everyMinute: everyMinute };

  // ---------------------------------------------------------------- language: selector, remembered choice, same page and place
  var LANG_KEY = "tf-lang";
  if (location.protocol === "file:") {
    document.querySelectorAll("a[data-lang], a[data-page-link]").forEach(function (a) {
      var href = a.getAttribute("href");
      if (/^https?:|^mailto:|#/.test(href)) return;
      a.setAttribute("href", href.replace(/\/?$/, "/").replace(/^\.\/$/, "") + "index.html");
    });
  }
  if (/[?&]lang=en\b/.test(location.search)) store(LANG_KEY, "en");
  document.addEventListener("click", function (e) {
    var a = e.target.closest && e.target.closest("a[data-lang]");
    if (!a || e.ctrlKey || e.metaKey || e.shiftKey || e.button > 0) return;
    store(LANG_KEY, a.getAttribute("data-lang"));
    if (a.getAttribute("data-lang") === I18N.lang) { e.preventDefault(); closeLang(); return; }
    // What is open stays open in the new language: the record or filters in the query (?name=Antica) and the data view in the
    // hash (#/character/...). A link that already has a query (the calculators' values) keeps its own.
    var href = a.getAttribute("href"), query = new URLSearchParams(location.search);
    query.delete("lang");
    if (href.indexOf("?") < 0 && query.toString()) href += "?" + query.toString();
    if (href + location.hash !== a.getAttribute("href")) { e.preventDefault(); location.href = href + location.hash; }
  });

  // "Skip to content": the address stays as it is, because on the Tibia data page the hash names the data view.
  var skip = document.querySelector(".skip"), main = document.getElementById("main");
  if (skip && main) skip.addEventListener("click", function (e) {
    e.preventDefault();
    if (!main.hasAttribute("tabindex")) main.setAttribute("tabindex", "-1");
    main.focus();
    main.scrollIntoView();
  });

  var langBox = document.getElementById("lang"), langBtn = document.getElementById("lang-btn"), langMenu = document.getElementById("lang-menu");
  function langLinks() { return Array.prototype.slice.call(langMenu.querySelectorAll("a")); }
  function openLang(focusIndex) {
    langMenu.hidden = false;
    langBtn.setAttribute("aria-expanded", "true");
    var links = langLinks(), cur = links.filter(function (a) { return a.hasAttribute("aria-current"); })[0];
    (focusIndex === -1 ? links[links.length - 1] : focusIndex != null ? links[focusIndex] : cur || links[0]).focus();
  }
  function closeLang(focusButton) {
    if (!langMenu || langMenu.hidden) return;
    langMenu.hidden = true;
    langBtn.setAttribute("aria-expanded", "false");
    if (focusButton) langBtn.focus();
  }
  if (langBtn && langMenu) {
    langBtn.addEventListener("click", function () { if (langMenu.hidden) openLang(); else closeLang(); });
    langBtn.addEventListener("keydown", function (e) {
      if (e.key === "ArrowDown") { e.preventDefault(); openLang(0); }
      else if (e.key === "ArrowUp") { e.preventDefault(); openLang(-1); }
    });
    langMenu.addEventListener("keydown", function (e) {
      var links = langLinks(), i = links.indexOf(document.activeElement);
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        links[(i + (e.key === "ArrowDown" ? 1 : -1) + links.length) % links.length].focus();
      } else if (e.key === "Home" || e.key === "End") {
        e.preventDefault(); links[e.key === "Home" ? 0 : links.length - 1].focus();
      } else if (e.key === "Escape") {
        e.preventDefault(); closeLang(true);
      } else if (e.key === "Tab") closeLang();
    });
    document.addEventListener("click", function (e) { if (!langBox.contains(e.target)) closeLang(); });
  }

  // A visitor whose browser prefers another of the five languages, and who has not chosen one, is offered it once.
  (function offer() {
    var bar = document.getElementById("lang-suggest");
    if (!bar || read(LANG_KEY) || read("tf-lang-offer-closed")) return;
    var wanted = (navigator.languages || [navigator.language || ""]).map(function (l) { return String(l).toLowerCase(); });
    var match = null;
    for (var i = 0; i < wanted.length && !match; i++) {
      I18N.languages.forEach(function (l) {
        if (match) return;
        var code = l.code.toLowerCase();
        if (wanted[i] === code || wanted[i].split("-")[0] === code.split("-")[0]) match = l;
      });
    }
    if (!match || match.code === I18N.lang) return;
    var link = document.querySelector('#lang-menu a[data-lang="' + match.code + '"]');
    if (!link) return;
    bar.setAttribute("lang", match.code);
    bar.querySelector(".lang-suggest-text").textContent = match.offer.text;
    var go = bar.querySelector(".lang-suggest-go");
    go.textContent = match.offer.go;
    go.setAttribute("href", link.getAttribute("href"));
    go.setAttribute("data-lang", match.code);
    go.setAttribute("hreflang", match.code);
    var close = bar.querySelector(".lang-suggest-close");
    close.setAttribute("aria-label", match.offer.close);
    close.title = match.offer.close;
    close.addEventListener("click", function () { bar.hidden = true; store("tf-lang-offer-closed", "1"); });
    bar.hidden = false;
  })();

  // ---------------------------------------------------------------- theme: stored choice, else the system's (set before paint in <head>)
  var THEME_KEY = "tf-theme";
  function systemDark() { return window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches; }
  function currentTheme() { return root.getAttribute("data-theme") || (systemDark() ? "dark" : "light"); }
  var toggles = document.querySelectorAll("[data-theme-toggle]");
  function themeLabel() {
    var dark = currentTheme() === "dark";
    toggles.forEach(function (btn) {
      btn.setAttribute("aria-label", dark ? t("js.themeToLight") : t("js.themeToDark"));
      var text = btn.querySelector(".theme-label");
      if (text) text.textContent = dark ? t("js.themeToLight") : t("js.themeToDark");
    });
  }
  toggles.forEach(function (btn) {
    btn.addEventListener("click", function () {
      var next = currentTheme() === "dark" ? "light" : "dark";
      root.setAttribute("data-theme", next);
      store(THEME_KEY, next);
      themeLabel();
      themePictures();
      document.dispatchEvent(new CustomEvent("tf-theme", { detail: next }));
    });
  });
  if (window.matchMedia) {
    var mq = matchMedia("(prefers-color-scheme: dark)");
    if (mq.addEventListener) mq.addEventListener("change", themeLabel);
  }
  themeLabel();
  // Screenshots as <picture>: the dark <source> answers prefers-color-scheme; a visitor's own choice (data-theme) overrides it, so
  // the media query is switched to "all" (dark chosen) or "not all" (light chosen) and the browser picks the matching file.
  function themePictures() {
    var chosen = root.getAttribute("data-theme");
    document.querySelectorAll("picture source[data-theme-source=dark]").forEach(function (s) {
      var media = chosen === "dark" ? "all" : chosen === "light" ? "not all" : "(prefers-color-scheme: dark)";
      if (s.getAttribute("media") !== media) s.setAttribute("media", media);
    });
  }
  themePictures();

  // The header menu and the phone drawer are src/js/nav.js; it closes the language menu through TF.closeLang.
  window.TF.closeLang = closeLang;

  // ---------------------------------------------------------------- strips that scroll sideways on phones (section tabs, a world's
  // datasets, profile sections, time ranges): the selected entry is brought into view, and an edge fades where more follows. Views
  // draw their strips at any time and mark another entry without a new page, so <main> is watched for both.
  var STRIPS = ".data-nav ul, .world-bar-links, .profile-nav, .trk-range, .tabs, [data-strip]", strips = window.WeakMap ? new WeakMap() : null, stripsDue = false;
  function stripEdges(el) {
    el.classList.toggle("fade-start", el.scrollLeft > 2);
    el.classList.toggle("fade-end", el.scrollLeft < el.scrollWidth - el.clientWidth - 2);
  }
  function wireStrips() {
    stripsDue = false;
    document.querySelectorAll(STRIPS).forEach(function (el) {
      if (!el.clientWidth) return;   // a hidden row
      var current = el.querySelector("[aria-current]:not([aria-current=false]), [aria-pressed=true], [aria-selected=true]"), known = strips.get(el);
      if (!known) {
        el.addEventListener("scroll", function () { stripEdges(el); }, { passive: true });
        strips.set(el, known = {});
      }
      if (current && known.current !== current && el.scrollWidth > el.clientWidth) {
        var box = el.getBoundingClientRect(), at = current.getBoundingClientRect();
        if (at.left < box.left + 28 || at.right > box.right - 28) el.scrollLeft += at.left - box.left - (box.width - at.width) / 2;
      }
      known.current = current;
      stripEdges(el);
    });
  }
  function dueStrips() { if (!stripsDue) { stripsDue = true; requestAnimationFrame(wireStrips); } }
  if (strips && main && window.MutationObserver) {
    wireStrips();
    new MutationObserver(dueStrips).observe(main, { childList: true, subtree: true, attributes: true, attributeFilter: ["aria-current", "aria-pressed", "hidden"] });
    window.addEventListener("resize", dueStrips);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(dueStrips);
  }

  // ---------------------------------------------------------------- tabs (screenshots)
  document.querySelectorAll("[role=tablist]").forEach(function (list) {
    var tabs = Array.prototype.slice.call(list.querySelectorAll("[role=tab]"));
    function select(tab) {
      tabs.forEach(function (x) {
        var on = x === tab;
        x.setAttribute("aria-selected", String(on));
        x.tabIndex = on ? 0 : -1;
        document.getElementById(x.getAttribute("aria-controls")).hidden = !on;
      });
    }
    tabs.forEach(function (tab, i) {
      tab.addEventListener("click", function () { select(tab); });
      tab.addEventListener("keydown", function (e) {
        var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tabs.length - 1 : null;
        if (j === null) return;
        j = (j + tabs.length) % tabs.length;
        tabs[j].focus(); select(tabs[j]); e.preventDefault();
      });
    });
  });

  // ---------------------------------------------------------------- lightbox (screenshots)
  var box = document.getElementById("lightbox");
  if (box && typeof box.showModal === "function") {
    var big = box.querySelector("img"), cap = box.querySelector("p");
    document.addEventListener("click", function (e) {
      var btn = e.target.closest && e.target.closest("[data-zoom]");
      if (!btn) return;
      var img = Array.prototype.slice.call(btn.querySelectorAll("img")).filter(function (i) { return i.offsetParent !== null; })[0] || btn.querySelector("img");
      big.src = img.currentSrc || img.src;
      big.alt = img.alt;
      cap.textContent = btn.getAttribute("data-zoom") || img.alt;
      box.showModal();
    });
    box.addEventListener("click", function (e) { if (e.target === box || e.target.closest(".close")) box.close(); });
  }

  // ---------------------------------------------------------------- footer: the current year (the build year is the fallback)
  Array.prototype.forEach.call(document.querySelectorAll("[data-year]"), function (el) { el.textContent = String(new Date().getFullYear()); });

  // ---------------------------------------------------------------- statistics opt-out (Legal page): stored as tf-analytics=off;
  // the layout's Google tag snippet reads it before configuring the tag. The browser's Global Privacy Control also turns it off.
  var toggle = document.querySelector("[data-analytics-toggle]");
  if (toggle) {
    var state = toggle.querySelector("[data-analytics-state]"), off = toggle.querySelector("[data-analytics-off]"), on = toggle.querySelector("[data-analytics-on]");
    var gpc = navigator.globalPrivacyControl === true;
    var showState = function () {
      var isOff = read("tf-analytics") === "off" || gpc;
      state.textContent = t(gpc ? "js.analyticsGpc" : isOff ? "js.analyticsOff" : "js.analyticsOn");
      off.hidden = isOff;
      on.hidden = !isOff || gpc;
    };
    off.addEventListener("click", function () { store("tf-analytics", "off"); window["ga-disable-G-J3EX3FB3PB"] = true; showState(); announce(t("js.analyticsOff")); });
    on.addEventListener("click", function () {
      try { localStorage.removeItem("tf-analytics"); } catch (e) { /* storage blocked */ }
      window["ga-disable-G-J3EX3FB3PB"] = false; showState(); announce(t("js.analyticsOn"));
    });
    showState();
  }

  // ---------------------------------------------------------------- analytics: one event per download, release, repository or issues link
  var EVENTS = { download: "download_click", releases: "releases_click", repository: "repository_click", issues: "issues_click", email: "email_click" };
  document.addEventListener("click", function (e) {
    var link = e.target.closest && e.target.closest("a[data-track]");
    if (!link || typeof window.gtag !== "function") return;
    var kind = link.getAttribute("data-track");
    window.gtag("event", EVENTS[kind] || "outbound_click", {
      link_url: link.href, link_category: kind, link_location: link.getAttribute("data-place") || "", app_version: SITE.version,
      page_language: I18N.lang
    });
  });
})();
