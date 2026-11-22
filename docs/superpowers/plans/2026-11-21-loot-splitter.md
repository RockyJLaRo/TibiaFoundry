# Loot Splitter Implementation Plan

> **Superseded source notes (2026-11-22).** This is a dated record and is kept as written. Under the owner's source
> standard of 2026-11-22, TibiaData, TibiaWiki and TibiaMaps are the only external sources Tibia Foundry uses or cites;
> any other site this record names as a source, reference or calculator check is no longer cited anywhere on the site
> or in `website/src/formulas.json`. Current sources: `website/ATTRIBUTION.md`.

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A `/calculators/loot-split/` page that reads a pasted Party Hunt Analyser text and gives each player's balance, the fair share and the fewest exact bank transfers, in 5 languages.

**Architecture:**
- The settlement maths is a formula in the existing registry: `FORMULAS.lootSplit` in `website/src/js/formulas.js`, documented and tested through `website/src/formulas.json` like every calculator.
- The text parser is a separate UMD module, `website/src/js/loot.js` (browser global `TFLoot`, Node export for tests), which also drives the page.
- The page is a normal calculator page in `registry.json` (menu, footer, hub card and "How This Is Calculated" come for free); it has no `form[data-calc]`, so `calc.js` stays inert on it.

**Tech Stack:** Python static generator (`website/build_site.py`), plain UMD JS, `node --test` unit tests, Playwright e2e (`website/tests/e2e.py`).

**Spec:** `docs/superpowers/specs/2026-11-21-loot-splitter-design.md`

## Global Constraints

- **Branch:** `loot-splitter` (from `site-shell` 4fdc1bf0) in worktree `F:\Users\Rocky\Desktop\TibiaFoundry_Master\Work_Redesign\repo`. Local commits only. Never push, merge, deploy, force-push, `git reset --hard` or `git clean`.
- **Build:** `python -I website/build_site.py --strict --checksums F:/Users/Rocky/Desktop/TibiaFoundry_Master/Work_9.0.5/release/Release/9.0.5/SHA256SUMS.txt` must pass at the end of every task; commit the regenerated `website/site`, reverting line-ending-only diffs with `git checkout -- <path>`. If the build fails with WinError 5 on a `website/site` folder, clear that folder's ReadOnly attribute (nothing else) and rerun.
- **Tests:** `node --test "website/tests/unit/*.test.mjs"`; `python -I website/tests/check_i18n.py`; `python -I website/tests/check_contrast.py`; e2e with `F:/Users/Rocky/Desktop/TibiaFoundry_Master/Work_9.0.5/.venv-qa/Scripts/python.exe website/tests/e2e.py`. Known flake: `responsive` may fail with `ERR_ADDRESS_IN_USE` after heavy runs — wait and rerun it alone, and say so.
- **Correctness (owner rules):** correct numbers or it doesn't ship; published sources only, no in-game checks; no coin-seller links.
- **Privacy:** the pasted text never leaves the browser, is never stored (no localStorage, no URL/query string, no share link), and nothing is sent to analytics.
- **Leftover rule (exact):** `share = floor(total / N)`; `leftover = total − share × N` (0 ≤ leftover < N); the `leftover` players with the largest `balance − share` (ties: earlier in the input first) end with `share + 1`, everyone else with `share`.
- **Fewest transfers (exact):** `transfers = k − g`, where `k` = number of players whose `balance ≠ final`, and `g` = the maximum number of disjoint zero-sum groups those players can be split into. Exact for `k ≤ 20`; above that a fallback that still settles exactly and reports `minimal: false`.
- **Bank command text:** `transfer <amount> to <Name>` — amount as plain digits (no separators), Name exactly as in the text without ` (Leader)`.
- **Languages:** en, de, pl, es, pt-BR; every new string in all 5 locale files, real translations; English Title Case for titles, headings, buttons (small words lowercase unless first/last).
- **Accessibility:** WCAG 2.2 AA both themes, touch targets ≥ 44 px, gold focus ring, no horizontal overflow at 320 px, results in one polite live region.
- **Unchanged:** analytics ID `G-J3EX3FB3PB` + opt-out, early `tf-theme` script, downloads and checksums, contact email, creator profiles, required notices; existing `calculators` and `today-in-tibia` e2e checks pass unmodified.

## Review Focus

1. **Windows clipboard text** (CRLF, trailing spaces, non-breaking spaces, a leading BOM) must parse exactly like the clean text. Test in Task 2.
2. **Names with spaces, apostrophes, accents and the `(Leader)` mark** (`Eternal Oblivion (Leader)`, `Mc'Lovin`, `Zé Ninja`) appear exactly in the transfer lines. Test in Tasks 2 and 4.
3. **A waste hunt** (negative total, e.g. −322,665 over 2) floors the share (−161,333 with 1 leftover coin) and settles exactly. Test in Task 1.
4. **Large values** (billions; totals above 2³¹) stay exact integers. Test in Task 1.
5. **The wrong text** — a solo Hunting Session Analyser text, a half-copied party text, two sessions pasted together — gives a clear message, never a wrong split. Test in Task 2.

---

### Task 1: Settlement Formula `lootSplit`

**Files:**
- Modify: `website/src/js/formulas.js` (add `FORMULAS.lootSplit`)
- Test: `website/tests/unit/loot-split.test.mjs` (new)

**Interfaces:**
- Produces: `FORMULAS.lootSplit({ balances: number[] }) -> { total, share, leftover, final: number[], transfers: [from, to, amount][], minimal: boolean }`
  - `balances`: integers (gp), one per player, in input order; `from`/`to` are indexes into it.
  - Throws `RangeError` for fewer than 2 players or a non-integer / unsafe value.
  - `transfers` order: by `from` ascending, then `to` ascending. Each amount > 0.

Expected values below were computed by hand from the Global Constraints rules (and the greedy/exact counts by a brute-force check); copy them verbatim.

- [ ] **Step 1: Write the failing tests** in `loot-split.test.mjs` (load `formulas.js` with `createRequire`, as `formulas.test.mjs` does):
  - `published 2-player market hunt`: balances `[-41062, 77067]` → `total 36005`, `share 18002`, `leftover 1`, `final [18002, 18003]`, `transfers [[1, 0, 59064]]`, `minimal true`.
  - `published 2-player waste hunt`: `[-332449, 9784]` → `total -322665`, `share -161333`, `leftover 1`, `final [-161333, -161332]`, `transfers [[1, 0, 171116]]`.
  - `even split`: `[69900, 37300]` → `share 53600`, `leftover 0`, `transfers [[0, 1, 16300]]`.
  - `already settled`: `[500, 500, 500]` → `transfers []`.
  - `exact beats greedy`: balances `[92, 106, 98, 103, 104, 97]` (total 600, share 100, diffs −8, +6, −2, +3, +4, −3): exact minimum is **4** transfers (e.g. `{+3, −3}` and `{−8, +6, −2, +4}`); "largest pays largest" needs 5. Assert `transfers.length === 4` and that the transfers settle exactly.
  - `no shortcut groups`: `[110, 110, 110, 85, 85]` (share 100, diffs +10, +10, +10, −15, −15): no zero-sum subgroup, so **4** transfers.
  - `property: settles exactly` — 2,000 seeded random parties (2–12 players, balances −5,000,000…+20,000,000): for each, applying the transfers to `balances` gives `final`; `final` values are `share` or `share + 1` with exactly `leftover` of the latter; sum of `final` = `total`; `transfers.length` equals a brute-force minimum for parties ≤ 8 players.
  - `large values`: `[3000000000, -1000000000, 7]` → exact integers, `total 2000000007`.
  - `errors`: `[]`, `[5]`, `[1.5, 2]`, `[2 ** 53, 1]` throw `RangeError`.
- [ ] **Step 2: Run** `node --test website/tests/unit/loot-split.test.mjs` → FAIL (`lootSplit` is not a function).
- [ ] **Step 3: Implement `lootSplit`** in `formulas.js`. Diffs `d_i = balances_i − final_i`; players with `d_i ≠ 0` form the set; for `k ≤ 20` a bitmask DP over subsets (`best[mask]` = max zero-sum groups in `mask`, +1 when `sum(mask) = 0`) and reconstruction of the groups; within each group, settle by repeatedly matching the largest remaining payer with the largest remaining receiver (one group of size `m` takes `m − 1` transfers). For `k > 20`: the same matching over the whole set, `minimal: false`. Merge duplicates (same from→to) and sort.
- [ ] **Step 4: Run** the new test → PASS; `node --test "website/tests/unit/*.test.mjs"` → PASS.
- [ ] **Step 5: Commit** `feat(loot): exact settlement formula with the fewest transfers`.

### Task 2: Analyser Text Parser

**Files:**
- Create: `website/src/js/loot.js` (UMD: Node `module.exports = { parseAnalyser }`, browser `window.TFLoot`; the page code from Task 4 lives in the same file behind a `typeof document` check)
- Create: `website/tests/fixtures/loot/` with the published texts verbatim: `party-session-readme.txt` (github.com/mbenitezm/tibia-party-session README, 4-space indent), `parse-tibia-analyser-spec.txt` (github.com/ademilsonfp/parse-tibia-analyser test spec, tab indent, waste hunt), `tibiaplan-guide.txt` (tibiaplan.com/guides/tibia-loot-split/, no indent, blank lines); each file starts with a `#` comment line naming its source URL and the date read (the parser must skip lines starting with `#` only in tests — strip them in the test helper, not in the parser).
- Test: `website/tests/unit/loot-parse.test.mjs`

**Interfaces:**
- Produces: `parseAnalyser(text: string) -> { ok: true, lootType: "market"|"npc"|"leader"|null, session: string|null, members: { name, leader, loot, supplies, balance, damage, healing }[] } | { ok: false, error: "empty"|"noMembers"|"line"|"mismatch"|"duplicate", line?: number, text?: string, name?: string }`
  - `line` is 1-based in the original text; `text` is that line trimmed.
  - `mismatch`: a member whose `balance ≠ loot − supplies`, or a header `Balance` ≠ the sum of member balances. `duplicate`: the same name twice (e.g. two sessions pasted).
  - Fields other than `Loot`, `Supplies`, `Balance` are optional (`null` when absent); unknown `Key: value` lines are ignored.

- [ ] **Step 1: Write the failing tests:**
  - each fixture parses to the exact members (names, leader flags, all five numbers) — values copied from the fixtures.
  - `CRLF, BOM, trailing and non-breaking spaces`: the README fixture with `\r\n`, a leading `\uFEFF`, trailing spaces and `\u00a0` in place of the indent parses identically (Review Focus 1).
  - `names`: a constructed 3-member text with `Mc'Lovin`, `Zé Ninja`, `Eternal Oblivion (Leader)` → names `Mc'Lovin`, `Zé Ninja`, `Eternal Oblivion`, leader only on the last (Review Focus 2).
  - `errors` (Review Focus 5): `""` → `empty`; a solo Hunting Session Analyser text (`Session data: …`, `Session: …`, `XP Gain: …`, `Loot: …`, `Supplies: …`, `Balance: …`, `Killed Monsters:` …) → `noMembers`; a member block missing `Balance` → `line` with that member's name line; `Loot: 1,2,3` → `line`; balance off by 1 → `mismatch`; the README text pasted twice → `duplicate`.
- [ ] **Step 2: Run** `node --test website/tests/unit/loot-parse.test.mjs` → FAIL.
- [ ] **Step 3: Implement `parseAnalyser`.** Normalise (strip BOM, `\r`, NBSP → space, trim lines); header = lines before the first member; a member starts at a non-empty line that is not `Key: value`; numbers match `^-?\d{1,3}(,\d{3})*$` or `^-?\d+$`.
- [ ] **Step 4: Run** → PASS; full unit suite → PASS.
- [ ] **Step 5: Commit** `feat(loot): Party Hunt Analyser text parser`.

### Task 3: Verified Sources and Registry Entry

**Files:**
- Create (outside the repo): `F:/Users/Rocky/Desktop/TibiaFoundry_Master/Work_Redesign/research/calc-tests/loot-*.json` — one capture per splitter: input text, the splitter's shown per-player amounts / final balance and transfers, date.
- Create: `website/tests/fixtures/loot/constructed-*.txt` — at least 6 constructed texts in the published format: 3, 4, 5, 6 and 10 players; one waste hunt with 3+ players; one with a zero-balance player; one whose total leaves a remainder; one where the exact minimum beats greedy.
- Modify: `website/src/formulas.json` (new entry `lootSplit`), the 5 locale files (`calc.loot.rule.lootSplit`, `calc.how.label.*` keys).

**Interfaces:**
- Consumes: `FORMULAS.lootSplit` (Task 1), `parseAnalyser` (Task 2).
- Produces: registry entry `{ "id": "lootSplit", "calc": "loot", "rule": "calc.loot.rule.lootSplit", sources: [...], tests: [...] }` with ≥ 3 tests, `from` values naming listed sources (`calculator:tibiamaps`, `calculator:tibiaplan`, …).

- [ ] **Step 1: Capture** every published and constructed text in **two** established splitters — `https://tibiamaps.io/tools/loot` and `https://www.tibiaxplorer.com/loot_splitter` (if one is unusable, `https://tibiarise.app/en/tools/loot-split`) — by typing/pasting into the page with Playwright (venv above), one page load per case, no bypassing of human checks (if a page shows a challenge, stop and report). Save each result.
- [ ] **Step 2: Compare** (a small script under the research folder, not in the repo): for each case our `share`/`final` per player equals what both splitters show (allowing their rounding of the leftover coin, which must be explained in the capture note), and our `transfers.length` ≤ theirs. Any real disagreement stops the task: report it (BLOCKED) with the case.
- [ ] **Step 3: Add the `lootSplit` entry** with sources (kinds from `official|wiki|calculator|news`): the TibiaPlan guide (`calculator`), the two splitters used (`calculator`) (tibia.com news 5259 is not cited: it could not be read, see the spec), each with `read` date and a `note` summarising what it confirms; tests = the published cases and ≥ 2 constructed cases as `{ in: { balances }, out: <lootSplit result> }` with `from` naming the splitter that agreed and `cites: ["share", "final"]`.
- [ ] **Step 4: Run** unit suite (registry test runs the new entry) and `build_site.py --strict` → PASS.
- [ ] **Step 5: Commit** `feat(loot): sourced lootSplit entry and verification fixtures`.

### Task 4: Loot Split Page

**Files:**
- Modify: `website/src/registry.json` — page `{ "id": "calc-loot", "path": "calculators/loot-split/", "template": "calc-loot.html", "nav": "calc.loot.title", "icon": "coins", "calc": ["lootSplit"] }` and its `registry.menu` Online Tools item (after the other calculators).
- Create: `website/src/templates/calc-loot.html` (uses `{{CALC_HOW:lootSplit}}` like the other calculator templates).
- Modify: `website/src/js/loot.js` (page code), `website/build_site.py` (load `loot.js` after `calc.js` on `calc-loot` only), `website/src/css/pages/calc.css`, the 5 locale files (`calc.loot.*`), the `coins` icon in the UI icon sprite if missing (Lucide, already credited).
- Test: `website/tests/e2e.py` — new check `loot-splitter`.

**Interfaces:**
- Consumes: `TFLoot.parseAnalyser`, `TFFormulas.FORMULAS.lootSplit`, `TFFormulas.parseNumber` (extra costs accept `250k`/`1.5kk` in the page language), `TFFormulas.formatNumber`.

Page (top to bottom): one-line intro; a "Paste the Party Hunt Analyser text" textarea with Split and Clear buttons and a one-line Loot Type note ("everyone should use the same Loot Type: Market, NPC or Leader"); the player table (name, leader mark, loot, supplies, balance, an "Extra Costs" number field, a Remove button) plus "Add Player" (name + balance); results: Total Profit, Profit per Player, the leftover note when `leftover > 0`, per-player surplus/deficit, the transfer lines (`transfer 59064 to Eternal Oblivion`), Copy All Transfers and one Copy per line, and the check line ("Settled: everyone ends with 18,002 gp (1 player keeps 1 leftover coin)"); "How This Is Calculated". Errors show inline with the line number and text from `parseAnalyser`. The page never writes the URL, storage or a share link.

- [ ] **Step 1: Write the failing e2e check `loot-splitter`** (all 5 languages for text presence; en for flows):
  - paste the README fixture → 1 transfer, text `transfer 59064 to Eternal Oblivion`; Copy All puts one `<Payer>: transfer <amount> to <Name>` line per transfer on the clipboard (here `Bubble: transfer 59064 to Eternal Oblivion`); the line's own Copy gives the bare command.
  - the names fixture → transfer lines contain `Mc'Lovin` / `Zé Ninja` verbatim (Review Focus 2).
  - extra costs `20k` on one player changes the share accordingly; Remove and Add Player recompute.
  - the Hunting Session text → the `noMembers` message, no results shown.
  - `location.search === ""` and `localStorage` untouched after use; no request leaves the origin.
  - 320 px: no horizontal overflow; targets ≥ 44 px.
- [ ] **Step 2: Run** `<venv python> website/tests/e2e.py --only loot-splitter` → FAIL.
- [ ] **Step 3: Implement** the registry entry, template, page code, styles (tokens only, Gilded Inlay rules), locales (real translations, Title Case English).
- [ ] **Step 4: Run** `loot-splitter`, `navigation`, `no-js-reachability`, `calculators`, `pages-and-attribution`, then the full e2e, `check_i18n.py`, `check_contrast.py`, unit tests, `--strict` build → PASS.
- [ ] **Step 5: Commit** `feat(loot): loot split page`.

### Task 5: Release Check

- [ ] **Step 1:** Clean `--strict` build, unit, i18n, contrast, full e2e, and `site_screenshots.py --routes calc-loot --out <scratchpad>` (all languages, themes, 7 viewports); open the 320 and 1440 shots in en and de, both themes.
- [ ] **Step 2:** Append a "Results" section to this plan with the counts and the splitter comparison summary; commit `docs(loot): release check results`.
- [ ] **Step 3:** Send the owner screenshots (paste → results, en 1440 dark and de 375 light) and ask before any push or deploy.

## Results

Release check on 2026-11-21, branch `loot-splitter` at f2ee0e92, clean `--strict` build (70 pages × 5 languages; the build now clears the Windows ReadOnly attribute itself).

| Check | Result |
|---|---|
| `node --test "website/tests/unit/*.test.mjs"` | 96 / 96 pass |
| `check_i18n.py` | Pass: 5 locales, 1033 keys each |
| `check_contrast.py` | All pairs pass |
| `e2e.py` (full) | 21 / 22 on the first run; `calculators` failed only with `net::ERR_ADDRESS_IN_USE` (port exhaustion after the long `responsive` run) and passed when rerun alone. `loot-splitter` passes: all 9 `lootSplit` tests through the page, 5 languages, privacy, 320 px |
| `site_screenshots.py --routes calc-loot` | 70 / 70 captured (5 languages × 2 themes × 7 viewports); overflow 0, offscreen 0, clipped 0, mid-word 0 |
| Splitter comparison | 9 cases × 2 splitters (tibiamaps.io, tibiaxplorer.com): per-player amounts agree apart from where the leftover coins land; our transfer count is never higher (6-player case: 4 against 5) |

Not pushed, merged or deployed. Deploying needs the owner's yes.
