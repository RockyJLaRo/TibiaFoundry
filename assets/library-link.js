/*
 * The static page of what a live view shows (creatures/demon/ for tibia/#/creature/demon): its address is the one to share, because
 * search engines and link previews see nothing of an address behind "#". library_pages.py writes the pages and the list of them
 * (assets/library/pages.json: kind -> the view's key -> the page's folder), which is loaded when the first such view opens.
 *
 *   TFLibraryLink("creatures", "demon")   the button "Copy Link"; stays empty when there is no such page
 */
(function () {
  "use strict";
  var TF = window.TF, config = TF && TF.site && TF.site.libraryPages, pages = null;
  function load() {
    if (!pages) pages = fetch(config.index).then(function (r) { if (!r.ok) throw new Error("HTTP " + r.status); return r.json(); });
    pages.catch(function () { pages = null; });
    return pages;
  }
  window.TFLibraryLink = function (kind, key) {
    var box = document.createElement("span");
    box.className = "share-page";
    if (!config || !key) return box;
    load().then(function (list) {
      var folder = Object.prototype.hasOwnProperty.call(list[kind] || {}, key) ? list[kind][key] : null;
      if (!folder) return;
      var path = config.base + kind + "/" + folder + "/", copy = document.createElement("button"), label = document.createElement("span");
      copy.type = "button"; copy.className = "btn btn-small";
      copy.setAttribute("data-copy", new URL(path, location.href).href);   // site.js copies it and says so
      label.className = "copy-label"; label.textContent = TF.t("js.sharePage.copy");
      copy.appendChild(label);
      box.appendChild(copy);
    }).catch(function () { /* the view is complete without it */ });
    return box;
  };
})();
