# Data and resource credits – tibiafoundry.com

The registry is `src/providers.json`; the build renders it as **Data & resource credits** on the Legal page
(`#attribution`, all five languages, both themes), puts the TibiaData thank-you and a link to that list in the footer of
every page, and refuses to write a page where a credit or its link is missing. `tests/e2e.py` (*pages-and-attribution*)
checks the rendered links on every page, language and theme.

## Source standard (owner, 2026-11-22)

**TibiaData, TibiaWiki and TibiaMaps are the only external sources of Tibia information that Tibia Foundry uses or
cites.** Every calculator source in `src/formulas.json` must be on one of their hosts (`build_site.py --strict` and
`tests/unit/formulas.test.mjs` refuse anything else), and every data view names TibiaData alone as its source.

| Source | Canonical link | What it is used for |
|---|---|---|
| **TibiaData** | https://tibiadata.com/ | All live data: characters, worlds, guilds, highscores, houses, kill statistics, creatures, spells, boostable bosses, fansites, news |
| **TibiaWiki** | https://tibia.fandom.com/ | The calculators' rules and test values; each calculator links the exact pages it was checked against |
| **TibiaMaps** | https://tibiamaps.io/ | The Loot Splitter's independent check (https://tibiamaps.io/tools/loot) |

Not sources, and not presented as sources:

* **CipSoft GmbH / Tibia.com** – the rights holder. The footer and the Legal page keep the trademark and copyright
  notice with links to Tibia.com and CipSoft, the link to the Tibia Rules and the Fansite Programme page, as the legal
  notice requires. Game images are shown from CipSoft's server (static.tibia.com) at the addresses TibiaData returns.
  "Open on Tibia.com" on a character or guild and the creator's own Tibia character link are navigation, not citations.
* **Fansites** in the fansite directory are TibiaData's data (names, logos and links of the programme's fansites).
* **Software** – Lucide (icons), the Barlow fonts, Playwright, Node.js and the other build and test tools in
  `THIRD-PARTY-NOTICES.md` – are dependencies, never a source of Tibia information.

## Registry

| Provider | Link | What the site uses | Where | Credit shown | Terms and notes |
|---|---|---|---|---|---|
| **TibiaData** | https://tibiadata.com/ (docs: https://docs.tibiadata.com/) | Public API v5: characters, worlds, guilds, highscores, houses, kill statistics, creatures, spells, boostable bosses, fansites, news | Tibia data pages; home news and boosted creature/boss | Footer: “Thanks to TibiaData for providing the Tibia data used on this site.” (translated; “TibiaData” links to https://tibiadata.com/); “Data: TibiaData” link under every data view | Free public API, no key, no production rate limit; cache times respected. No partnership or endorsement. |
| **TibiaWiki** | https://tibia.fandom.com/ | Rules and test values of the calculators; named as the wiki the program works for, template names described | Calculators (How this is calculated), features, guides, Legal | Legal credit; page links in every calculator | No TibiaWiki content is copied. Not affiliated with Fandom. |
| **TibiaMaps** | https://tibiamaps.io/ | Independent check of the Loot Splitter (same texts pasted into its party loot splitter) | Loot Splitter (How this is calculated), Legal | Legal credit; tool link in the calculator | Nothing is copied. No partnership or endorsement. |
| **CipSoft GmbH** | https://www.cipsoft.com/en/ | Rights holder of Tibia: game graphics in program screenshots and pixel-art samples, all game data, game images on static.tibia.com | Every page | Footer and Legal notice | Independent fan project; not affiliated with or endorsed by CipSoft. |
| **Lucide** | https://lucide.dev/ | 49 interface icons (software dependency) | Every page | Legal credit; `THIRD-PARTY-NOTICES.md` | ISC License. |

The Google tag (`G-J3EX3FB3PB`, unchanged since earlier versions) is analytics, not a data provider.

Software licences of the desktop program are listed in `THIRD-PARTY-NOTICES.txt` (generated for each release). The
website ships no third-party code; see `website/THIRD-PARTY-NOTICES.md` for the tools used to build and test it.
