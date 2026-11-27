# Death Loss calculator — design (short)

Owner's request 2026-11-27: "Can we add the death losses calculator to the website?" (reference: a 2020 fan-made
React calculator, not copied). Owner's call the same day: leave Retro Hardcore PvP out ("Leave it out").

## Intent

Before a risky hunt, a player wants to know what dying would cost at their level: how much experience, how many levels,
how much skill, and whether their items are safe, with and without blessings and promotion. It shows how much
blessings save, next to the existing Blessings price calculator.

## Rule (TibiaWiki only, read 2026-11-27)

* **Death** page: levels 1–23 lose 10% of their experience, skill tries and spent mana. From level 24 the maximum loss is
  `MeL = ((L + 50) / 100) × 50 × (L² − 5L + 8)` experience; the maximum percentage `M% = MeL / total experience`, used
  for skills too. Promotion −30%, each blessing −8%: `loss = MeL × (1 − 0.08 n − 0.30 if promoted)`. Item loss table.
* **Blessings** page: the same rule; "Each of the 7 available blessings reduces … by 8%", promotion 30%, maximum
  reduction 86%. Summary table (reductions 8–56%, 38–86% promoted; equipment 10/7/4.5/2.5/1/0%, container
  100/70/45/25/10/0%, safe from 5 blessings except red or black skull). Twist of Fate is not one of the 7.
* **Experience_Table / Experience_Formula**: total experience `50/3 (L³ − 6L² + 17L − 12)` (already in `formulas.json`).

Checked by hand: level 24 loses 74% of the experience from 23 to 24, level 50 exactly one level, level 100 1.5 levels,
level 200 2.5 levels, maximum percentage 3.7685% at 200 and 3.0765% at 2000 — all as TibiaWiki states.

## Goals

* Inputs: level (8–20,000; mainland characters), promoted (yes/no), blessings (0–7, a select with the count; "5 — all
  regular", "7 — all").
* Results: experience lost (main), share of total experience, levels lost (`loss / experience from L − 1 to L`,
  TibiaWiki's own measure), skill and mana loss %, total reduction %, equipment loss %, container (backpack) loss %,
  experience saved by the chosen blessings and promotion compared with none.
* Notes on the page: red skull, black skull and Amulet of Loss (TibiaWiki's Death page); Twist of Fate does not count;
  link to the Blessings calculator for prices.
* Same calculator contract as the others: `formulas.json` entry `deathLoss` (sources: TibiaWiki Death, Blessings,
  Experience_Table), tests with at least 3 values cited from TibiaWiki, "How this is calculated", copy, share link,
  reset, 5 languages, Title Case English, phone-first, Gilded Inlay, WCAG 2.2 AA. Hub card and search entry.

## Non-goals

* **Retro Hardcore PvP** (owner, 2026-11-27): TibiaWiki gives +16% and 6.4% per blessing but not how they combine with
  promotion.
* **Unfair fight** reduction: TibiaWiki does not give an exact rule.
* **Levels 1–7** (Rookgaard, Dawnport, the level 6 rule): TibiaWiki's text on dying at level 6 is not exact enough.
* No vocation stats (Character Stats calculator exists) and no blessing prices (Blessings calculator exists).

## Approaches

1. **New calculator page** (picked): `calculators/death-loss/`, its own formula and tests, linked from Blessings. Fits
   the registry, hub and test harness as they are.
2. Extend the Blessings price calculator with loss rows: one page, but it mixes two questions, and the level input
   range and the price formulas' tests would have to change.
3. Port the reference React app: wrong at level 24 and on Retro Hardcore PvP, outdated stats, and React is not used by
   the site.

## Builder's calls (marked as mine)

* Experience values are rounded down to whole points; TibiaWiki does not say how the game rounds, and the page says so.
* Promotion is allowed at any level (TibiaWiki does not limit the reduction by level).
* A `percent` output format is added to `calc.js` (shown to 2 decimals; the formula keeps full precision, so tests check TibiaWiki's 4-decimal values).
* Icon: `skull` (already in the icon set).
