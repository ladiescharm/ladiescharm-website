/**
 * Self-check for the fake-sales boost math. Run: `./node_modules/.bin/jiti scripts/boost-sales-check.ts`
 * Imports the real logic from src/lib/boost.ts — fails if the formula breaks.
 */

import {
  BOOST_PATTERNS,
  computeBoost,
  mulberry32,
  rankPercentile,
  validateBoostParams,
} from "../src/lib/boost";

function ok(cond: boolean, msg: string) {
  if (!cond) throw new Error("FAIL: " + msg);
  console.log("ok -", msg);
}

const rng = mulberry32(42);
ok(typeof rng() === "number" && rng() !== rng(), "mulberry32 emits values");

const seqA = Array.from({ length: 5 }, mulberry32(123));
const seqB = Array.from({ length: 5 }, mulberry32(123));
ok(JSON.stringify(seqA) === JSON.stringify(seqB), "same seed -> identical sequence");
ok(JSON.stringify(seqA) !== JSON.stringify(Array.from({ length: 5 }, mulberry32(124))), "different seed -> different sequence");

const params = { minBase: 15, maxBase: 100, multiplier: 1.25, pattern: "uniform" as const };
ok(BOOST_PATTERNS.map((p) => p.value).filter((v) => v === params.pattern).length === 1, "uniform is a known pattern");

const fixed = () => 0.5;
const fakeUniform = computeBoost({ realSales: 100, rank01: 0.5, params, random: fixed });
ok(fakeUniform === Math.round((15 + 0.5 * 85) + 1.25 * 100), "uniform = base(mid) + multiplier*real");
ok(fakeUniform >= 15 + 1.25 * 100 && fakeUniform <= 100 + 1.25 * 100, "uniform stays inside base+mult range");

const headLow = computeBoost({ realSales: 1000, rank01: 0, params: { ...params, pattern: "head" }, random: fixed });
const headHigh = computeBoost({ realSales: 1000, rank01: 1, params: { ...params, pattern: "head" }, random: fixed });
ok(headHigh > headLow, "head: top-ranked product gets a bigger fake count");

const dogLow = computeBoost({ realSales: 1000, rank01: 1, params: { ...params, pattern: "underdog" }, random: fixed });
const dogHigh = computeBoost({ realSales: 1000, rank01: 0, params: { ...params, pattern: "underdog" }, random: fixed });
ok(dogHigh > dogLow, "underdog: low-ranked product gets a bigger fake count");

const pure = computeBoost({ realSales: 99999, rank01: 0, params: { ...params, pattern: "pure" }, random: fixed });
ok(pure <= 100 && pure >= 15, "pure ignores real sales (bounded by base range)");

ok(rankPercentile(0, [0, 0, 5, 10]) === 0, "percentile rank of lowest value is 0");
ok(rankPercentile(10, [0, 0, 5, 10]) === 1, "percentile rank of highest value is 1");
ok(rankPercentile(5, [0, 0, 5, 10]) === 2 / 3, "percentile rank of 5 over [0,0,5,10] is 2/3");
ok(rankPercentile(50, [50]) === 0, "single element ranks 0");

ok(validateBoostParams({ minBase: 15, maxBase: 100, multiplier: 1.25, pattern: "uniform" }) === null, "valid params pass");
ok(validateBoostParams({ minBase: 100, maxBase: 15, multiplier: 1.25, pattern: "uniform" }) === "maxBase", "maxBase < minBase rejected");
ok(validateBoostParams({ minBase: 15, maxBase: 100, multiplier: -2, pattern: "uniform" }) === "multiplier", "negative multiplier rejected");
ok(validateBoostParams({ minBase: Number.NaN, maxBase: 100, multiplier: 1, pattern: "uniform" }) === "minBase", "NaN minBase rejected");
ok(validateBoostParams({ minBase: 15, maxBase: 100, multiplier: 1, pattern: "uniform", seed: -1 }) === "seed", "negative seed rejected");
ok(validateBoostParams({ minBase: 15, maxBase: 100, multiplier: 1, pattern: "bogus" as never }) === "pattern", "unknown pattern rejected");

console.log("\nAll boost-math checks passed.");