# Source standard audit and cleanup (2026-11-22)

Owner's brief: *Tibia Foundry – Authoritative Source Standard and Reference Cleanup*. TibiaData (https://tibiadata.com/),
TibiaWiki (https://tibia.fandom.com/) and TibiaMaps (https://tibiamaps.io/) are the only external sources of Tibia
information that Tibia Foundry uses or cites. Branch `source-standard` (from `loot-splitter`). Nothing pushed or deployed.

## 1. Unapproved sources found

| Source | Where it was cited |
|---|---|
| Tibia.com (official site: experience table, manual) | `formulas.json` (levelExp, levelPlan, characterStats); "Original on Tibia.com" links under all 20 data views, the news article, ticker and archive; Legal credits (`credits.tibiacom`); `providers.json`; copy in 5 languages ("data from Tibia.com", "each view links to the original") |
| Tibia fansite programme page as a "provider" | `providers.json` `fansites`, Legal credits (`credits.fansites`) |
| TibiaPal | `formulas.json` (shareRange, staminaRest, blessings, nextServerSave), 3 source qualifiers |
| TibiaRoute | `formulas.json` (levelPlan, characterStats news copy, rashid), 1 qualifier, Title Case allowlist |
| GuildStats | `formulas.json` (characterStats), 1 qualifier, a code comment, a unit test name |
| TibiaStats | `formulas.json` (nextServerSave, rashid), one test note |
| TibiaXplorer | `formulas.json` (lootSplit), 1 qualifier |
| TibiaPlan | `formulas.json` (lootSplit), a parser comment, a test fixture copied from its guide |

Dated records (research, specs, plans, reports, release notes, audits) also name these and many other fansites.

## 2. Removed

* **Calculators (`website/src/formulas.json`)**: 15 source entries removed (TibiaPal 4, Tibia.com 3, TibiaRoute 3
  including its copy of CipSoft's news, TibiaStats 2, GuildStats, TibiaPlan, TibiaXplorer). The 26 tests that only those
  sites showed are now `computed` (expected value from the rule). Where TibiaWiki shows the same value, the test is
  re-cited to TibiaWiki instead (below).
* **Source qualifiers and kinds**: `calc.how.label.*` for the removed sites (6 keys) and the `official` and `news` kinds,
  in all 5 languages.
* **Data views (`website/src/js/data-app.js`)**: the "Original on Tibia.com" link in every source line, the article's
  "Read on Tibia.com" button, the ticker's original link and the archive's "Original" column. Each view now says
  "Data: TibiaData · updated …".
* **Credits**: the Tibia.com and "Tibia fansites" provider entries (`providers.json`, `credits.tibiacom`,
  `credits.fansites`).
* **Copy (5 languages)**: 17 texts that named Tibia.com as the data's origin or told visitors to check "the original"
  (FAQ, news lead and noscript, online-tools lead, data guide, Tibia tools lead and noscript, Legal sources, error,
  deaths, highscores and kill-statistics notes, calculators hub).
* **Code, tests and fixtures**: the GuildStats/manual comment in `formulas.js`, the TibiaPlan comment in `loot.js`, the
  GuildStats test name, the TibiaStats test note. The fixture copied from TibiaPlan's guide was replaced by a constructed
  sample (`tests/fixtures/loot/guide-no-indent.txt`, invented characters, values checked by hand), and the even-split
  unit test uses new numbers.

## 3. Approved sources kept or added

| Calculator | Sources now | Tests not computed |
|---|---|---|
| levelExp | TibiaWiki Experience_Formula, **Experience_Table (added)** | 6 (5 re-read on the Experience Table, 2026-11-22) |
| levelPlan | TibiaWiki Experience_Formula, **Experience_Table (added)** | 1 (exp 113,695,000 = 129,389,800 − 15,694,800 on the table; minutes by the rule) |
| shareRange | TibiaWiki Party_Experience_Sharing, Character_Stats_Calculator | 7 (levels 3, 100, 1000 re-read on the wiki table) |
| staminaRest | TibiaWiki Stamina | 1 |
| blessings | TibiaWiki Blessings, Character_Stats_Calculator | 13 |
| characterStats | **TibiaWiki Hit_Point, Mana_Point, Capacity (added)**, Character_Stats_Calculator | 13 |
| lootSplit | TibiaMaps party loot splitter | 5 |
| nextServerSave | TibiaWiki Server_Save | 3 |
| rashid | TibiaWiki Rashid | 6 |

* Source link text is now "TibiaWiki: <page>", "TibiaMaps" or "TibiaData" (`SOURCE_NAMES`).
* Legal credits: TibiaData, TibiaWiki (canonical https://tibia.fandom.com/, now also credited for the calculators),
  **TibiaMaps (added)**, CipSoft (rights holder, not a source), Lucide (software, not a source).
* **Enforcement**: `build_site.py --strict` refuses a formula source on any other host, and only the kinds `wiki` and
  `calculator`; checked by putting a TibiaPal source in, which failed the build. `tests/unit/formulas.test.mjs`
  checks the same, `tests/e2e.py` checks every rendered source link's host and bans the removed names on the built
  site, and the news test checks the article names TibiaData only.

## 4. Not verifiable with the approved sources

* **characterStats starting values and the October 2025 +200 oz capacity**: TibiaWiki's rule pages give only the gains
  per level. The starting values and the +200 rest on TibiaWiki's Character Stats Calculator (all 36 values match).
  TibiaWiki's **Formulae** page still shows capacity 200 oz lower and Monk mana as 5(2L − 9). Both are outdated or wrong
  against the calculator, so that page is not cited.
* **staminaRest**: only one value (39:00 → 42:00 = 18 h 10 min) is shown by TibiaWiki; the other six tests are computed
  from the rule.
* **lootSplit leftover coins**: who receives the leftover coins (players with the largest balance − share, ties by input
  order) is Tibia Foundry's own convention, not a game rule. TibiaMaps agrees on total, share and final amounts except
  where those coins land, which the source qualifier says.
* **nextServerSave, rashid**: TibiaWiki gives the rule (10:00 CET/CEST, weekly route). The checks against live countdowns
  on other sites are gone; those tests are computed.

## 5. Files changed

`website/src/formulas.json`, `website/src/providers.json`, `website/src/js/data-app.js`, `website/src/js/formulas.js`,
`website/src/js/loot.js`, `website/src/locales/{en,de,pl,es,pt-BR}.json`, `website/build_site.py`,
`website/tests/e2e.py`, `website/tests/check_i18n.py`, `website/tests/unit/formulas.test.mjs`,
`website/tests/unit/loot-parse.test.mjs`, `website/tests/unit/loot-split.test.mjs`,
`website/tests/fixtures/loot/guide-no-indent.txt` (renamed from `tibiaplan-guide.txt`, new content),
`website/ATTRIBUTION.md`, `website/TIBIADATA.md`, `website/README.md`, `website/THIRD-PARTY-NOTICES.md`, a superseded-source
note at the top of 8 dated records in `docs/redesign/` and `docs/superpowers/`, and this report.

## 6. Kept on purpose (not citations)

* **Legal notice**: footer and Legal links to Tibia.com, CipSoft, the Tibia Rules and the Fansite Programme page, and the
  "© CipSoft GmbH" notices. Tibia's fansite terms require these, and `build_site.py` checks they are there.
* **Navigation**: "Open on Tibia.com" on a character or guild, fansite contacts' character links, and the creator's own
  Tibia character, YouTube, Instagram, GitHub and Reddit links.
* **Functionality**: game images on static.tibia.com at the addresses TibiaData returns, and the privacy text that
  discloses it. The links inside news articles are TibiaData's article content.
* **Desktop app (`src/`)**: no change needed. It uses the TibiaWiki API and TibiaMaps. It links Tibia.com only as a
  rights-holder credit, for the Fansite Programme and to download test-server assets. Its TibiaWiki credit still points
  to `/wiki/Main_Page`; changing that waits for the next app release.
* **Dated records**: research notes, specs, plans, reports, release notes, audits, `website/legacy/` and
  `website/src/locales/redesign_texts.py` (a record, not read by the build) are kept as written, so the history of how
  things were checked stays true. The 8 that cite sources now carry the superseded-source note.
* **TibiaData fixtures** (`website/tests/fixtures/tibiadata/`): recorded API answers, which contain fansite and guild
  links as data.

## 7. Final check

* A repo-wide search after the changes found none of the removed names in `website/src`, `website/tests` (except the
  e2e ban list) or the built site.
* The built site links Tibia.com only at: `/` (legal link), the Tibia Rules, the Fansite Programme page, character
  profiles and the guild "Open on Tibia.com" fallback.
* Build `--strict` passes. `check_i18n` passes (5 × 1022 keys). Contrast passes. Unit tests: 96/96.
* e2e: 21/22 checks on the full run, including calculators (330 values in 5 languages) and loot-splitter (9 tests).
  `responsive` failed twice with `ERR_ADDRESS_IN_USE`, because Windows ran out of local ports (8,669 sockets were waiting
  to close). Once those cleared, it passed on its own: 2,060 layouts at 9 widths.
