// Runnable with: node scripts/check-manual-order-math.ts
// No test framework in this repo; Node 26 executes TypeScript directly.
//
// Guards two things, both by calling production code rather than restating it:
//   1. the discount-allocation contract (allocateDiscount)
//   2. the order-totals arithmetic (orderTotals)
//
// What that covers, and what it does not — read this before trusting a green run.
// Every check below calls a helper in discount-math.ts with literal arguments;
// no caller is imported, read, or executed. So what this guards is the
// FUNCTIONS, never their call sites:
//   - allocateDiscount IS shared. createManualOrder and the checkout API route
//     both call it. Only a change to allocateDiscount's own body turns this red.
//     Editing a call site — including one that stops calling it, or that hands it
//     a different discount — does not.
//   - orderTotals has TWO callers, createManualOrder and ManualOrderClient (the
//     form's live total), and both are covered only in the sense that they call
//     this same function. The checkout API route still inlines that arithmetic,
//     and nothing here covers it. The route's own variant floors the total but
//     does NOT cap the discount — it never needs to, because the value it
//     discounts by is already bounded upstream: a fixed-amount coupon comes back
//     clamped to the subtotal (coupons.ts:283) and a percentage one is bounded by
//     construction as long as the percentage is sane (coupons.ts:281), and the
//     route takes that value as-is (api/checkout/route.ts:312). So on the ordinary
//     paths repointing the route at orderTotals would change nothing; what it
//     would add is a backstop for a misconfigured percentage above 100%, where
//     today's outcome is an insert rejected by the
//     orders_discount_within_subtotal constraint (docs/checks.sql:100-103) rather
//     than an over-discounted order. That constraint is the last line of defence
//     on that path, not its only bound. If
//     you repoint a caller, correct this header in the same change.
import { allocateDiscount, orderTotals } from "../src/lib/discount-math.ts";

let failures = 0;

function check(name: string, actual: unknown, expected: unknown) {
  const a = JSON.stringify(actual);
  const e = JSON.stringify(expected);
  if (a === e) {
    console.log(`ok   ${name}`);
  } else {
    console.error(`FAIL ${name}\n  expected ${e}\n  actual   ${a}`);
    failures++;
  }
}

// No weight checks here, and none are needed: createManualOrder has no weight
// input at all — the admin enters the delivery charge directly
// (manual-orders.ts:28) — so this action's money path has no weight to convert.
// The g→kg conversion the cart paths do use lives in calculateCartWeightKg
// (shipping.ts:235, via toKg at shipping.ts:226-228), outside this script's
// scope. Do not re-add it as an inlined copy — that is what this file stopped
// doing.

// --- Order totals: discount capped at goods, total floored at zero ---
check("total = subtotal + shipping - discount", orderTotals(1000, 250, 400), {
  discount: 400,
  total: 850,
});
check("oversized discount caps at the subtotal", orderTotals(1000, 250, 1500), {
  discount: 1000,
  total: 250,
});
check("negative discount floors at 0", orderTotals(1000, 250, -50), {
  discount: 0,
  total: 1250,
});
check("discount above subtotal leaves total at shipping", orderTotals(100, 0, 400), {
  discount: 100,
  total: 0,
});
// Only reachable with a negative shipping figure (the action floors shipping at
// 0 before calling), so the total's own zero-floor is a defensive branch.
check("negative total floors at 0", orderTotals(100, -150, 0), { discount: 0, total: 0 });

// --- Per-line allocation sums to exactly the discount ---
const lines = [300, 500, 200];
const shares = allocateDiscount(lines, 400);
check("allocation is proportional", shares, [120, 200, 80]);
check("shares sum to the discount", shares.reduce((a, b) => a + b, 0), 400);
check("zero discount allocates nothing", allocateDiscount([0, 0, 100], 0), [0, 0, 0]);
// A gift line prices at 0 but still occupies a line, and gets no share of the
// discount (a share it could not absorb).
check("gift line receives no discount share", allocateDiscount([...lines, 0], 400), [
  120, 200, 80, 0,
]);

if (failures > 0) {
  console.error(`\n${failures} check(s) failed`);
  process.exit(1);
}
console.log("\nall manual-order math checks passed");
