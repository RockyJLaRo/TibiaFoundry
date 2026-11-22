// Unit tests of the loot settlement formula (FORMULAS.lootSplit in src/js/formulas.js): node --test website/tests/unit/loot-split.test.mjs
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import path from "node:path";

const here = path.dirname(fileURLToPath(import.meta.url));
const website = path.resolve(here, "..", "..");
const require = createRequire(import.meta.url);
const { FORMULAS } = require(path.join(website, "src", "js", "formulas.js"));
const lootSplit = (balances) => FORMULAS.lootSplit({ balances });

// Applies the transfers to the balances (the payer sends, the receiver gets) and returns the resulting amounts.
function applied(balances, transfers) {
  const out = balances.slice();
  for (const [from, to, amount] of transfers) { out[from] -= amount; out[to] += amount; }
  return out;
}

// Tiny deterministic PRNG so the property test is reproducible.
function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Independent brute force: k minus the maximum number of disjoint zero-sum groups, by exhaustive partition search.
function bruteMinTransfers(diffs) {
  const d = diffs.filter((x) => x !== 0);
  const n = d.length;
  const maxGroups = (remaining) => {
    if (remaining.length === 0) return 0;
    const [first, ...rest] = remaining;
    let best = -Infinity;
    for (let sub = 0; sub < (1 << rest.length); sub++) {
      let sum = first;
      const left = [];
      for (let j = 0; j < rest.length; j++) { if (sub & (1 << j)) sum += rest[j]; else left.push(rest[j]); }
      if (sum === 0) best = Math.max(best, 1 + maxGroups(left));
    }
    return best;
  };
  return n - maxGroups(d);
}

test("published 2-player market hunt", () => {
  const r = lootSplit([-41062, 77067]);
  assert.equal(r.total, 36005);
  assert.equal(r.share, 18002);
  assert.equal(r.leftover, 1);
  assert.deepEqual(r.final, [18002, 18003]);
  assert.deepEqual(r.transfers, [[1, 0, 59064]]);
  assert.equal(r.minimal, true);
});

test("published 2-player waste hunt", () => {
  const r = lootSplit([-332449, 9784]);
  assert.equal(r.total, -322665);
  assert.equal(r.share, -161333);
  assert.equal(r.leftover, 1);
  assert.deepEqual(r.final, [-161333, -161332]);
  assert.deepEqual(r.transfers, [[1, 0, 171116]]);
});

test("even split", () => {
  const r = lootSplit([71400, 38600]);
  assert.equal(r.share, 55000);
  assert.equal(r.leftover, 0);
  assert.deepEqual(r.transfers, [[0, 1, 16400]]);
});

test("already settled", () => {
  const r = lootSplit([500, 500, 500]);
  assert.deepEqual(r.transfers, []);
  assert.equal(r.minimal, true);
});

test("exact beats greedy", () => {
  const balances = [92, 106, 98, 103, 104, 97];
  const r = lootSplit(balances);
  assert.equal(r.total, 600);
  assert.equal(r.share, 100);
  assert.equal(r.transfers.length, 4);
  assert.deepEqual(applied(balances, r.transfers), r.final);
  assert.equal(r.minimal, true);
});

test("no shortcut groups", () => {
  const balances = [110, 110, 110, 85, 85];
  const r = lootSplit(balances);
  assert.equal(r.share, 100);
  assert.equal(r.transfers.length, 4);
  assert.deepEqual(applied(balances, r.transfers), r.final);
});

test("property: settles exactly", () => {
  const rand = mulberry32(20261121);
  let brute = 0;
  for (let run = 0; run < 2000; run++) {
    const n = 2 + Math.floor(rand() * 11);
    const balances = Array.from({ length: n }, () => -5000000 + Math.floor(rand() * 25000001));
    const r = lootSplit(balances);
    const total = balances.reduce((a, b) => a + b, 0);
    assert.equal(r.total, total);
    assert.equal(r.share, Math.floor(total / n));
    assert.equal(r.leftover, total - r.share * n);
    assert.equal(r.final.reduce((a, b) => a + b, 0), total);
    assert.equal(r.final.filter((f) => f === r.share + 1).length, r.leftover);
    assert.ok(r.final.every((f) => f === r.share || f === r.share + 1));
    assert.deepEqual(applied(balances, r.transfers), r.final);
    assert.ok(r.transfers.every(([f, t, a]) => a > 0 && f !== t));
    assert.equal(r.minimal, true);
    if (n <= 8) {
      brute++;
      assert.equal(r.transfers.length, bruteMinTransfers(balances.map((b, i) => b - r.final[i])));
    }
  }
  assert.ok(brute > 500);
});

test("property: small values hit zero-sum groups", () => {
  const rand = mulberry32(7);
  for (let run = 0; run < 500; run++) {
    const n = 2 + Math.floor(rand() * 7);
    const balances = Array.from({ length: n }, () => 90 + Math.floor(rand() * 21));
    const r = lootSplit(balances);
    assert.deepEqual(applied(balances, r.transfers), r.final);
    assert.equal(r.transfers.length, bruteMinTransfers(balances.map((b, i) => b - r.final[i])));
  }
});

test("large values", () => {
  const balances = [3000000000, -1000000000, 7];
  const r = lootSplit(balances);
  assert.equal(r.total, 2000000007);
  assert.equal(r.share, 666666669);
  assert.equal(r.leftover, 0);
  assert.deepEqual(applied(balances, r.transfers), r.final);
});

test("more than 20 players falls back and still settles", () => {
  const balances = Array.from({ length: 24 }, (_, i) => (i % 2 ? 1000 + i * 37 : -500 + i * 11));
  const r = lootSplit(balances);
  assert.equal(r.minimal, false);
  assert.deepEqual(applied(balances, r.transfers), r.final);
});

test("20 players in 10 opposite pairs need exactly 10 transfers", () => {
  const balances = [];
  for (let x = 1; x <= 10; x++) balances.push(1000 + x, 1000 - x);
  const r = lootSplit(balances);
  assert.equal(r.minimal, true);
  assert.equal(r.transfers.length, 10);
  assert.deepEqual(applied(balances, r.transfers), r.final);
});

test("20 players are solved exactly", () => {
  const balances = Array.from({ length: 20 }, (_, i) => 1000 + ((i * 7919) % 101));
  const r = lootSplit(balances);
  assert.equal(r.minimal, true);
  assert.deepEqual(applied(balances, r.transfers), r.final);
});

test("errors", () => {
  assert.throws(() => lootSplit([]), RangeError);
  assert.throws(() => lootSplit([5]), RangeError);
  assert.throws(() => lootSplit([1.5, 2]), RangeError);
  assert.throws(() => lootSplit([2 ** 53, 1]), RangeError);
  for (const bad of [5, null, undefined, {}, { balances: 5 }, { balances: "12" }, { balances: null }, { length: 2, 0: 1, 1: 2 }, { balances: { length: 2, 0: 1, 1: 2 } }]) {
    assert.throws(() => FORMULAS.lootSplit(bad), RangeError);
  }
  assert.throws(() => FORMULAS.lootSplit(), RangeError);
});
