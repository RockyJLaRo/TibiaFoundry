# Tibia Foundry 9.1 – Release Notes

Released 2026-12-13 · Windows 10/11 x64 · Windows Installer (MSI, in a ZIP), portable edition, source and website.
Support for the Tibia client **15.40** (Winter Update 2026); everything in 9.0 to 9.0.5 is included
([9.0.5 release notes](TibiaFoundry-9.0.5-ReleaseNotes.md)).

## Desktop application

* **Two new appearance flags from Tibia 15.40.** The client added two object properties that Tibia Foundry 9.0.5 read
  only as unknown data. Their names come from the client itself:
  * **Delivery task item** (`is_delivery_task_item`): 504 objects in 15.40, mostly creature products plus some
    equipment. These are the items handed in for delivery tasks of the hunting task system.
  * **Imbuement ingredient** (`is_imbuement_ingredient`): the 72 imbuement materials (24 imbuements × 3 tiers).
* **Lists of either flag.** Appearances → *Filters*: tick `is_delivery_task_item` or `is_imbuement_ingredient`, apply,
  then export the listed objects as JSON, as an ID/name table (`.txt`) or to the clipboard.
* **Everywhere else, by name:** JSON exports and file comparisons show the two flags by name, and the Assets Editor
  lists and edits them (labels in all five languages). The Client Converter reports them as information the classic
  `.dat` format cannot store.
* **Compatibility:** the Compatibility check no longer reports unknown appearance fields for the 15.40 client.
* **RCC Editor: previews and sorting in the list** (added to the 9.1 downloads on 2026-12-13; the version stays 9.1).
  The first column shows a small preview of every image resource, so you can see what a resource is without selecting
  it; other resources show an icon of their kind. Previews are made only for the rows on screen, so even the client's
  `graphics_resources.rcc` (1,070 resources) scrolls smoothly. Click the Name, Folder, Type or Size header to sort by
  that column, and again to reverse the order; Size sorts by the number of bytes.

Not changed: the Item Catalog keeps its fixed list of item properties, and the TibiaWiki infobox has no field for
these flags, so neither shows them.

## Downloads

| Archive | Contents |
|---|---|
| `TibiaFoundry-9.1-MSI.zip` | `TibiaFoundry-9.1.msi`, the Windows Installer: Program Files, Start menu entry, upgrades 8.8 and later in place, settings and library are kept |
| `TibiaFoundry-9.1-Portable.zip` | one self-contained `TibiaFoundry.exe` (no .NET installation needed) that keeps its data next to itself |
| `TibiaFoundry-9.1-Source.zip` | the complete source: solution, tests, packaging scripts, website sources and tools |
| `TibiaFoundry-9.1-Website.zip` | the website: built site, sources, translations, screenshot and test tools, documentation |

SHA-256 checksums: `SHA256SUMS.txt` of the release.

## Known limitations

* Earlier clients do not have the two flags: with them the filters list nothing for either flag.
* The known limitations of 9.0.5 still apply ([9.0.5 release notes](TibiaFoundry-9.0.5-ReleaseNotes.md)).
