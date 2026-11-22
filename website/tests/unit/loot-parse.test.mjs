// Unit tests of the Party Hunt Analyser text parser (src/js/loot.js): node --test website/tests/unit/loot-parse.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const website = path.resolve(here, "..", "..");
const require = createRequire(import.meta.url);
const { parseAnalyser } = require(path.join(website, "src", "js", "loot.js"));

// Fixtures start with a "#" comment naming the source; the parser does not know about it, so strip it here.
function fixture(name) {
  return readFileSync(path.join(website, "tests", "fixtures", "loot", name), "utf8")
    .split("\n").filter((l) => !l.startsWith("#")).join("\n");
}
const readme = fixture("party-session-readme.txt");
const spec = fixture("parse-tibia-analyser-spec.txt");
const plan = fixture("guide-no-indent.txt");

const m = (name, leader, loot, supplies, balance, damage, healing) =>
  ({ name, leader, loot, supplies, balance, damage, healing });

test("README fixture (4-space indent, market)", () => {
  assert.deepEqual(parseAnalyser(readme), {
    ok: true, lootType: "market", session: "00:50h",
    members: [
      m("Eternal Oblivion", true, 2937, 43999, -41062, 267928, 80118),
      m("Bubble", false, 111370, 34303, 77067, 266463, 62791),
    ],
  });
});

test("parse-tibia-analyser fixture (tab indent, waste hunt)", () => {
  assert.deepEqual(parseAnalyser(spec), {
    ok: true, lootType: "market", session: "02:06h",
    members: [
      m("Hello Dev", false, 19701, 352150, -332449, 167993, 4853),
      m("Ninja Hunter", true, 44357, 34573, 9784, 6762, 113443),
    ],
  });
});

test("guide sample without indentation (blank lines, party Damage/Healing in header)", () => {
  assert.deepEqual(parseAnalyser(plan), {
    ok: true, lootType: "leader", session: "02:00h",
    members: [
      m("Ardent Vale", true, 214750, 131920, 82830, 95310, 22040),
      m("Mossy Quill", false, 158260, 104977, 53283, 71445, 30118),
    ],
  });
});

test("CRLF, BOM, trailing and non-breaking spaces", () => {
  const messy = "﻿" + readme.split("\n").map((l) => l.replace(/^ {4}/, "    ") + "  ").join("\r\n");
  assert.deepEqual(parseAnalyser(messy), parseAnalyser(readme));
  assert.equal(parseAnalyser(messy).ok, true);
});

test("names: apostrophe, accent, (Leader) suffix", () => {
  const text = [
    "Loot Type: NPC", "Loot: 30", "Supplies: 9", "Balance: 21",
    "Mc'Lovin", "  Loot: 10", "  Supplies: 3", "  Balance: 7",
    "Zé Ninja", "  Loot: 10", "  Supplies: 3", "  Balance: 7",
    "Eternal Oblivion (Leader)", "  Loot: 10", "  Supplies: 3", "  Balance: 7",
  ].join("\n");
  const r = parseAnalyser(text);
  assert.equal(r.ok, true);
  assert.equal(r.lootType, "npc");
  assert.equal(r.session, null);
  assert.deepEqual(r.members.map((x) => [x.name, x.leader]),
    [["Mc'Lovin", false], ["Zé Ninja", false], ["Eternal Oblivion", true]]);
  assert.equal(r.members[0].damage, null);
  assert.equal(r.members[0].healing, null);
});

test("loot type: unknown or absent is null", () => {
  assert.equal(parseAnalyser(readme.replace("Market", "Banana")).lootType, null);
  assert.equal(parseAnalyser(readme.replace("Loot Type: Market\n", "")).lootType, null);
});

test("errors: empty", () => {
  assert.deepEqual(parseAnalyser(""), { ok: false, error: "empty" });
  assert.deepEqual(parseAnalyser(" \n \r\n"), { ok: false, error: "empty" });
});

test("errors: solo Hunting Session Analyser has no members (item lines are not names)", () => {
  const solo = [
    "Session data: From 2020-08-06, 16:38:14 to 2020-08-06, 17:29:11",
    "Session: 00:50h", "XP Gain: 1,234,567", "Raw XP Gain: 987,654", "Loot: 114,307",
    "Supplies: 78,302", "Balance: 36,005", "Damage: 1,000", "Healing: 2,000",
    "Killed Monsters:", "  12x dragon", "  3x dragon lord",
    "Looted Items:", "  40x gold coin", "  a dragon ham", "  2x small ruby",
  ].join("\n");
  assert.deepEqual(parseAnalyser(solo), { ok: false, error: "noMembers" });
  // Same text without any indentation: "Nx name" lines are never member names.
  const flat = solo.split("\n").map((l) => l.trim()).filter((l) => !/^a dragon ham$/.test(l)).join("\n");
  assert.deepEqual(parseAnalyser(flat), { ok: false, error: "noMembers" });
});

test("errors: member missing Balance points at the member's name line", () => {
  const text = ["Session: 01:00h", "", "Alpha", "  Loot: 10", "  Supplies: 5", "Beta", "  Loot: 1", "  Supplies: 1", "  Balance: 0"].join("\n");
  assert.deepEqual(parseAnalyser(text), { ok: false, error: "line", line: 3, text: "Alpha" });
});

test("errors: bad number", () => {
  const text = readme.replace("Loot: 111,370", "Loot: 1,2,3");
  const r = parseAnalyser(text);
  assert.equal(r.ok, false);
  assert.equal(r.error, "line");
  assert.equal(r.line, 14);
  assert.equal(r.text, "Loot: 1,2,3");
});

test("errors: line numbers count the original text (blank lines, BOM)", () => {
  const text = "﻿\n\n" + plan.replace("Balance: 82,830", "Balance: abc");
  const r = parseAnalyser(text);
  assert.equal(r.error, "line");
  assert.equal(r.text, "Balance: abc");
  assert.equal(text.split("\n")[r.line - 1].trim(), "Balance: abc");
});

test("errors: mismatch (member and header)", () => {
  const member = parseAnalyser(readme.replace("Balance: 77,067", "Balance: 77,068"));
  assert.deepEqual(member, { ok: false, error: "mismatch", name: "Bubble" });
  const header = parseAnalyser(readme.replace("Balance: 36,005", "Balance: 36,006"));
  assert.equal(header.error, "mismatch");
  assert.equal(header.name, undefined);
  // header Balance is optional
  assert.equal(parseAnalyser(readme.replace("Balance: 36,005\n", "")).ok, true);
});

test("errors: duplicate (two sessions pasted)", () => {
  const r = parseAnalyser(readme + "\n" + readme);
  assert.equal(r.ok, false);
  assert.equal(r.error, "duplicate");
  assert.equal(r.name, "Eternal Oblivion");
});

// ---- Review round 1 ----
const lineErr = (r, text) => { assert.equal(r.ok, false); assert.equal(r.error, "line"); if (text) assert.equal(r.text, text); return r; };

test("stray indent on a name in a flat text is an error, not a merge", () => {
  const text = plan.replace("Balance: 136,113\n", "").replace("\nMossy Quill", "\n Mossy Quill");
  lineErr(parseAnalyser(text), "Mossy Quill");
});

test("repeated key in a member or in the header is an error", () => {
  const member = readme.replace("    Supplies: 43,999", "    Supplies: 43,999\n    Loot: 5");
  assert.equal(lineErr(parseAnalyser(member), "Loot: 5").line, 10);
  const head = readme.replace("Supplies: 78,302", "Supplies: 78,302\nBalance: 36,005");
  lineErr(parseAnalyser(head), "Balance: 36,005");
});

test("duplicate names compare case-insensitively", () => {
  const r = parseAnalyser(readme.replace("Bubble", "eternal oblivion"));
  assert.equal(r.error, "duplicate");
});

test("two leaders and empty names are errors", () => {
  const two = readme.replace("Bubble", "Bubble (Leader)");
  assert.equal(lineErr(parseAnalyser(two), "Bubble (Leader)").line, 13);
  lineErr(parseAnalyser(readme.replace("Bubble", "(Leader)")), "(Leader)");
});

test("zero-width characters are removed everywhere", () => {
  const r = parseAnalyser(readme.replace("Bubble", "Bub\u200Bble\u2060").replace("Loot: 111,370", "Loot: 111,\u200B370"));
  assert.equal(r.ok, true);
  assert.equal(r.members[1].name, "Bubble");
  assert.equal(r.members[1].loot, 111370);
});

test("prototype keys are plain data", () => {
  assert.equal(parseAnalyser(readme.replace("Market", "constructor")).lootType, null);
  assert.equal(parseAnalyser(readme.replace("Loot Type: Market", "constructor: 5\nLoot Type: toString")).lootType, null);
  const r = parseAnalyser(readme.replace("    Damage: 267,928", "    constructor: 5\n    __proto__: 7\n    Damage: 267,928"));
  assert.equal(r.ok, true);
  assert.equal(r.members[0].damage, 267928);
  assert.equal(parseAnalyser(readme.replace("Eternal Oblivion", "constructor")).ok, true);
});

test("source has no literal invisible characters", () => {
  const src = readFileSync(path.join(website, "src", "js", "loot.js"), "utf8");
  assert.equal(/[\u00A0\u200B-\u200D\u2060\u202F\uFEFF]/.test(src), false);
});

test("digit cap and non-negative Loot/Supplies", () => {
  lineErr(parseAnalyser(readme.replace("Loot: 111,370", "Loot: 1,234,567,890,123,456")), "Loot: 1,234,567,890,123,456");
  lineErr(parseAnalyser(readme.replace("Balance: 77,067", "Balance: 1234567890123456")));
  lineErr(parseAnalyser(readme.replace("Loot: 111,370", "Loot: -111,370")), "Loot: -111,370");
  lineErr(parseAnalyser(readme.replace("Supplies: 34,303", "Supplies: -34,303")), "Supplies: -34,303");
  assert.equal(parseAnalyser(readme).members[0].balance, -41062); // negative Balance still fine
  const fifteen = ["Eve", " Loot: 999,999,999,999,999", " Supplies: 0", " Balance: 999,999,999,999,999"].join("\n");
  assert.equal(parseAnalyser(fifteen).members[0].loot, 999999999999999);
});

// ---- Task 3 review round 1 ----
test("a stray line before the header is an error, not a player holding the party totals", () => {
  lineErr(parseAnalyser("Party Hunt Analyser\n" + readme), "Party Hunt Analyser");
  const raw = readFileSync(path.join(website, "tests", "fixtures", "loot", "constructed-3-players-remainder.txt"), "utf8");
  const r = lineErr(parseAnalyser(raw)); // pasted with its "#" comment line
  assert.equal(r.line, 1);
  assert.equal(r.text, raw.split("\n")[0]);
});

test("a second session's header after the members is an error at that header line", () => {
  const other = readme.replace("Eternal Oblivion", "Zed").replace("Bubble", "Yan");
  const r = lineErr(parseAnalyser(readme + "\n" + other));
  assert.match(r.text, /^Session data:/);
  // the same text pasted twice still says "duplicate"
  assert.equal(parseAnalyser(readme + "\n" + readme).error, "duplicate");
});

test("registry: the lootSplit tests' balances are the fixtures' balances, in registry order", () => {
  const registry = JSON.parse(readFileSync(path.join(website, "src", "formulas.json"), "utf8"));
  const tests = registry.formulas.find((f) => f.id === "lootSplit").tests;
  const files = ["party-session-readme", "parse-tibia-analyser-spec", "guide-no-indent", "constructed-3-players-remainder",
    "constructed-4-players-zero", "constructed-4-players-tie", "constructed-5-players-waste", "constructed-6-players-exact",
    "constructed-10-players"];
  assert.equal(tests.length, files.length);
  files.forEach((name, i) => {
    const r = parseAnalyser(fixture(name + ".txt"));
    assert.equal(r.ok, true, name);
    assert.deepEqual(r.members.map((m) => m.balance), tests[i].in.balances, name);
  });
});

// ---- Task 3 review round 2: the party totals read as a player ----
const insertAfter = (t, after, line) => { const a = t.split("\n"); a.splice(a.findIndex((x) => x.trim() === after) + 1, 0, line); return a.join("\n"); };

test("a stray line after the header-only keys is an error at that line (C1 indented, C2 flat)", () => {
  assert.equal(lineErr(parseAnalyser(insertAfter(readme, "Loot Type: Market", "Party Hunt Analyser")), "Party Hunt Analyser").line, 4);
  assert.equal(lineErr(parseAnalyser(insertAfter(plan, "Loot Type: Leader", "Party Hunt Analyser")), "Party Hunt Analyser").line, 4);
  assert.equal(lineErr(parseAnalyser(insertAfter(spec, "Loot Type: Market", "Party Hunt Analyser")), "Party Hunt Analyser").line, 4);
});

test("a stray line before a header without Session lines is an error at that line (C5, C6)", () => {
  assert.equal(lineErr(parseAnalyser("Party Hunt Analyser\n" + readme.split("\n").slice(3).join("\n")), "Party Hunt Analyser").line, 1);
  assert.equal(lineErr(parseAnalyser("Party Hunt Analyser\n" + spec.split("\n").slice(3).join("\n")), "Party Hunt Analyser").line, 1);
  assert.equal(lineErr(parseAnalyser("Party Hunt Analyser\n" + plan.split("\n").slice(3).join("\n")), "Party Hunt Analyser").line, 1);
});

test("each guard on its own: flush-left fields among indented members; a member equal to the sum of the others", () => {
  // indentation only (2 members, so the sum rule cannot apply)
  const flush = ["Alpha", "Loot: 10", "Supplies: 5", "Balance: 5", "Beta", "  Loot: 1", "  Supplies: 1", "  Balance: 0"].join("\n");
  assert.equal(lineErr(parseAnalyser(flush), "Alpha").line, 1);
  // sum only (flat text, 3 members): Total = Alpha + Beta in Loot, Supplies and Balance
  const flat = ["Total", "Loot: 30", "Supplies: 12", "Balance: 18", "Alpha", "Loot: 10", "Supplies: 5", "Balance: 5",
    "Beta", "Loot: 20", "Supplies: 7", "Balance: 13"].join("\n");
  assert.equal(lineErr(parseAnalyser(flat), "Total").line, 1);
  // equal Balance alone is a real party, not the totals
  assert.equal(parseAnalyser(flat.replace("Loot: 30", "Loot: 31").replace("Supplies: 12", "Supplies: 13")).ok, true);
});

// ---- Final review: the party-totals guard runs only when the header has no Balance ----
// With header totals, a member whose Loot, Supplies and Balance each equal the sum of the others is a real player.
const party = (rows, totals, indent) => {
  const sum = (k) => rows.reduce((a, r) => a + r[k], 0);
  const lines = ["Session data: From 2026-11-21, 10:00:00 to 2026-11-21, 11:00:00", "Session: 01:00h", "Loot Type: Market"];
  if (totals) lines.push("Loot: " + sum(1), "Supplies: " + sum(2), "Balance: " + sum(3));
  rows.forEach((r) => lines.push(r[0], indent + "Loot: " + r[1], indent + "Supplies: " + r[2], indent + "Balance: " + r[3]));
  return lines.join("\n");
};

test("valid 3-player texts with header totals parse (100/50/50, 60/30/30, 40/20/20, all zero), indented and flat", () => {
  const cases = [
    [["Alpha", 100, 0, 100], ["Beta", 50, 0, 50], ["Gamma", 50, 0, 50]],
    [["Alpha", 60, 0, 60], ["Beta", 30, 0, 30], ["Gamma", 30, 0, 30]],
    [["Alpha", 40, 0, 40], ["Beta", 20, 0, 20], ["Gamma", 20, 0, 20]],
    [["Alpha", 120, 20, 100], ["Beta", 70, 20, 50], ["Gamma", 50, 0, 50]],
    [["Alpha", 0, 0, 0], ["Beta", 0, 0, 0], ["Gamma", 0, 0, 0]],
    [["Alpha", 0, 0, 0], ["Beta", 0, 0, 0], ["Gamma", 0, 0, 0], ["Delta", 0, 0, 0]],
  ];
  for (const rows of cases) for (const indent of ["\t", "    ", ""]) {
    const r = parseAnalyser(party(rows, true, indent));
    assert.equal(r.ok, true, JSON.stringify([rows, indent, r]));
    assert.deepEqual(r.members.map((x) => [x.name, x.loot, x.supplies, x.balance]), rows);
  }
});

test("without header totals the same party still hits the guard (a stray line may hold the totals)", () => {
  const rows = [["Alpha", 100, 0, 100], ["Beta", 50, 0, 50], ["Gamma", 50, 0, 50]];
  assert.equal(lineErr(parseAnalyser(party(rows, false, "")), "Alpha").line, 4);
});
