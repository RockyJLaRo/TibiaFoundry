# Loot Splitter — design (short)

> **Superseded source notes (2026-11-22).** This is a dated record and is kept as written. Under the owner's source
> standard of 2026-11-22, TibiaData, TibiaWiki and TibiaMaps are the only external sources Tibia Foundry uses or cites;
> any other site this record names as a source, reference or calculator check is no longer cited anywhere on the site
> or in `website/src/formulas.json`. Current sources: `website/ATTRIBUTION.md`.

Approved by the owner on 2026-11-21 ("Yes"). Sub-project 2 of the platform expansion, brought forward by the owner
("I want the Loot Splitter added asap"): Tier 1 item 5 of the master brief.

## Intent

After a party hunt, the leader presses "Copy to Clipboard" in Tibia's Party Hunt Analyser. Players want to paste that
text, see who owes whom, and get ready-to-type bank commands, so everyone ends the hunt with the same profit (or the
same loss). It must be correct to the gold coin and use the fewest transfers.

## Goals

- Paste the Party Hunt Analyser text; it is parsed entirely in the browser (nothing is sent anywhere, nothing stored).
- Tolerant reading: tabs, spaces or no indentation; CRLF or LF; blank lines; `(Leader)` mark; thousands separators
  (`,`); negative values; the session header lines (`Session data: From … to …`, `Session: hh:mmh`,
  `Loot Type: Market|NPC|Leader`, party totals) and per-member blocks (`Loot`, `Supplies`, `Balance`, `Damage`,
  `Healing`). Unknown extra lines are ignored. A text it cannot read gives a clear, translated message naming the
  line it could not read — never a crash.
- Per player: extra costs (for example a prey card) as a manual adjustment; remove a player; add a player by hand.
- Results: total party profit, profit per player, each player's balance and surplus/deficit, the transfers as
  copyable `transfer <amount> to <Name>` lines (Tibia bank command, amount as plain digits; Copy All gives one
  `<Payer>: transfer <amount> to <Name>` line per transfer, each line's own Copy gives the bare command), and a settlement check
  (after the transfers every player holds the fair share, the remainder rule aside, and the sum of all changes is 0).
- Fewest transfers with an exact method (not the greedy "largest pays largest" shortcut, which is not always minimal).
- Leftover gold: when the total does not divide evenly, `share = floor(total / N)` and the `total − share × N`
  leftover coins (fewer than N) stay with the players who would otherwise pay (largest surplus first), one coin each.
  The page says so.
- All 5 languages, Title Case English titles/headings/buttons, phone-first layout, Gilded Inlay styling, WCAG 2.2 AA.

## Non-goals and anti-goals

- No share link and no `?query` state: the text contains character names.
- No pricing of items: the split uses the analyser's own Balance values (the Loot Type decides those prices). The page
  explains this in one line (Market / NPC / Leader all players should use the same Loot Type).
- Anti-goal: a transfer list that does not settle exactly, a crash on odd input, or a greedy result presented as minimal.

## Constraints

- Owner rules: correct numbers or it doesn't ship; published sources only (no in-game checks); no coin-seller links.
- Existing calculator system: page under `/calculators/loot-split/`, listed in `registry.json` (so the menu, footer,
  hub card and homepage shortcuts pick it up), "How This Is Calculated" block with sources from `formulas.json`.
- Keep unchanged everything the site-shell work protects (analytics, notices, downloads, contact, profiles).

## Sources

- Format: two real published analyser texts in open-source projects —
  github.com/mbenitezm/tibia-party-session (README, 2 players, Market, 4-space indent) and
  github.com/ademilsonfp/parse-tibia-analyser (test/game-analyser.spec.ts, 2 players, waste hunt, tab indent, MIT);
  TibiaPlan guide (tibiaplan.com/guides/tibia-loot-split/, updated May 2026: current Loot Type options and layout).
- Maths: fair share = total balance / players; surplus = balance − share; TibiaPlan guide.
- tibia.com news 5259 could not be read on 2026-11-21 (Cloudflare human check); not cited — the maths is confirmed by
  the TibiaPlan guide and two independent splitters.
- Verification: the published texts plus constructed texts in the same format (3–10 players, waste hunts, zero
  balances, uneven totals) are fed to two established splitters (tibiamaps.io/tools/loot and one of
  tibiaxplorer.com/loot_splitter / tibiarise.app) by hand in the in-app browser; their final balances and per-player
  amounts must match ours, and our transfer count must be equal or lower. Captures are saved outside the repo like
  batch 1 (`Work_Redesign/research/calc-tests/`).

## Approaches considered

- **Chosen: a self-contained loot page** with a pure, unit-tested engine module (parse, split, settle) plus a small
  page script for the paste box, the editable player table and the results. Fits the calculator system for listing
  and sources, without forcing the paste/player-list UI into `calc.js`'s fixed-field form model.
- Rejected: extending `calc.js` (its contract is fixed named fields and a share link — neither fits).
- Rejected: greedy settlement (brief requires the exact minimum).

## Builder's calls (left to the plan)

- Exact minimum transfers: N − (maximum number of disjoint zero-sum groups of non-zero surpluses), found by subset DP;
  exact up to at least 16 players with surplus/deficit; above that a documented fallback that still settles exactly
  and says it may not be minimal. Deterministic order of transfers.
- Where the engine lives (`website/src/js/loot.js` UMD, browser global plus Node export) and how the page is wired.
