/* Tibia Foundry – the Outfitter page (outfitter/). Loaded after src/outfitter/js/outfitter-settings.js and before the
   Outfitter's own scripts (all deferred, so they run in this order).

   * The Outfitter reads its sprite sheets from OutfiterSettings.asset_folder (originally "base64/" next to its page). On this
     site the files exist once, under <site root>/outfitter/base64/, for every language: the template writes that address,
     relative to the page, into #outfiter_container's data-asset-folder (/de/outfitter/ -> ../../outfitter/base64/).
   * If the Outfitter's scripts never start (blocked or failed download), the "Loading" line turns into a readable error
     instead of staying forever. */
(function () {
  "use strict";
  var box = document.getElementById("outfiter_container");
  if (!box) return;
  var settings = window.OutfiterSettings || (window.OutfiterSettings = {});
  var folder = box.getAttribute("data-asset-folder");
  if (folder) settings.asset_folder = folder;

  function started() { return !!box.querySelector(".outfiter, .outfiter_fatal"); }
  function fail() {
    if (started()) return;
    var p = document.createElement("p");
    p.className = "outfiter_fatal";
    p.setAttribute("role", "alert");
    p.textContent = box.getAttribute("data-failed") || "The Outfitter could not be loaded.";
    box.textContent = "";
    box.appendChild(p);
  }
  // outfitter.js builds its interface (or its own error message) when the document is ready, so by the window's load event
  // it has done one or the other - unless one of its scripts did not arrive (blocked, offline, a failed download).
  window.addEventListener("load", function () { setTimeout(fail, 0); });
})();
