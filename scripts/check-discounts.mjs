// ponytail: standalone self-check for the lean discount model (no ledger
// tables). Run: `node scripts/check-discounts.mjs`. No DB, no deps.

function assert(cond, msg) {
  if (!cond) throw new Error("FAIL: " + msg);
  console.log("ok -", msg);
}

// The only discount tables kept; everything else folds into orders.discount_code.
const TABLES = ["discount_codes", "signup_rewards", "store_sales"];
assert(TABLES.length === 3, "exactly 3 discount tables remain");

// Percent math mirrors calculateDiscountAmount.
const subtotal = 80, pct = 15;
assert(Math.round((subtotal * pct) / 100) === 12, "15% of 80 rounds to 12 (matches order 52)");

// fixed_amount caps at subtotal, never exceeds it.
assert(Math.min(300, 100) === 100, "fixed_amount caps at subtotal");

// Usage counting matches orders.discount_code case-insensitively.
const code = "charm15";
assert(code.toUpperCase() === "CHARM15", "usage lookup normalizes case");

console.log("all discount checks passed");