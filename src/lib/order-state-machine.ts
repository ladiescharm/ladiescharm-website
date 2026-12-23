/**
 * ============================================================================
 * UNIFIED ORDER STATE MACHINE
 * ----------------------------------------------------------------------------
 * Single source of truth for every status transition in the app, matching
 * docs/order_status_flow.md exactly. Every place that changes `orders.status`,
 * `orders.payment_status`, `returns.status`, `product_reviews.status`, or
 * `orders.postex_status` should go through a guard/patch function from this
 * file instead of writing those columns directly.
 *
 * Two kinds of exports:
 *  - `guard*` functions: throw `InvalidTransitionError` if the action isn't
 *    allowed right now, otherwise return the exact patch to persist (or
 *    nothing, for actions whose only job is validation). Called from
 *    server actions right before the Supabase write.
 *  - `get*Buttons` functions: same conditions, but non-throwing — return
 *    { visible, reason } for each button so a component can decide what to
 *    render. Kept in sync with the guard functions on purpose so a visible
 *    button can never fail its own guard.
 *
 * Field names match the Supabase schema (docs/supabase_schema.sql) exactly:
 * snake_case, and the literal enum values from `orders.status`, etc.
 * ============================================================================
 */

// ── Enums (mirror docs/supabase_schema.sql exactly) ─────────────────────────

export type OrderStatus =
  | "pending" // for `payment_method: 'rapidpay'`, the order row is inserted as
  //             'pending' right before redirecting to the gateway — it only
  //             exists to give the gateway an order_number to redirect back
  //             with. It's promoted to 'confirmed' on payment success
  //             (guardConfirmOnlinePayment) or deleted outright on failure
  //             (see app/payment/failure/actions.ts) — a real placed order is
  //             never left sitting in 'pending'. COD orders skip this and are
  //             inserted straight into 'confirmed' (see app/api/checkout/route.ts).
  | "confirmed"
  | "processing"
  | "shipped"
  | "delivered"
  | "cancelled_by_admin"
  | "cancelled_by_customer"
  | "return_requested"
  | "returned";

export type PaymentMethod = "cod" | "rapidpay";

export type PaymentStatus = "pending" | "paid" | "failed" | "refund_pending" | "refunded";

export type ReturnStatus = "pending" | "approved" | "rejected" | "completed";

export type ReviewStatus = "pending" | "approved" | "rejected";

/** The 13 codes PostEx's own "Order Status API" (docs/postex.md §3.15) defines. */
export type PostexStatusCode = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 15 | 16 | 17 | 18;

const POSTEX_STATUS_LABELS: Record<PostexStatusCode, string> = {
  1: "Unbooked",
  2: "Booked",
  3: "PostEx WareHouse",
  4: "Out For Delivery",
  5: "Delivered",
  6: "Returned",
  7: "Un-Assigned By Me",
  8: "Expired",
  9: "Delivery Under Review",
  15: "Picked By PostEx",
  16: "Out For Return",
  17: "Attempted",
  18: "En-Route to PostEx Warehouse",
};

// Minimal shapes the guard/button functions need — a subset of the full
// `orders` / `returns` / `product_reviews` rows.
export interface OrderRecord {
  status: OrderStatus;
  payment_method: PaymentMethod;
  payment_status: PaymentStatus;
  /** Raw text column — whatever PostEx's API returned last. Use
   * `getPostexStatusCode` to read it as a canonical code. */
  postex_status: string | null;
}

export interface ReturnRecord {
  status: ReturnStatus;
}

export interface ReviewRecord {
  status: ReviewStatus;
}

export class InvalidTransitionError extends Error {
  constructor(action: string, reason: string) {
    super(`${action}: ${reason}`);
    this.name = "InvalidTransitionError";
  }
}

function assert(action: string, condition: boolean, reason: string): void {
  if (!condition) throw new InvalidTransitionError(action, reason);
}

// ── PostEx status text <-> canonical code ───────────────────────────────────
// `orders.postex_status` is a free-text column (whatever string PostEx's API
// returned), and PostEx isn't perfectly consistent about casing/spacing
// across endpoints (create-order returns "UnBooked", the status list uses
// "Unbooked", etc.). Normalize before comparing so a guard never misses a
// match over a casing quirk.

function normalizeLabel(s: string): string {
  return s.trim().toLowerCase().replace(/[\s-]+/g, "");
}

const POSTEX_CODE_BY_NORMALIZED_LABEL: Record<string, PostexStatusCode> = Object.fromEntries(
  (Object.entries(POSTEX_STATUS_LABELS) as [string, string][]).map(([code, label]) => [
    normalizeLabel(label),
    Number(code) as PostexStatusCode,
  ])
);

// Code 18's real text isn't fixed — PostEx substitutes the actual hub city
// ("En-Route to Lahore warehouse", "En-Route to Karachi warehouse", etc), so
// the dictionary lookup above (which only matches our own generic stored
// label, "En-Route to PostEx Warehouse") can't catch it on its own. This
// regex catches any city; `postexLabel(18)` is still used for what gets
// written back to the DB, so the specific city name from the webhook isn't
// persisted — matches the existing behavior for every other code.
const EN_ROUTE_TO_WAREHOUSE_PATTERN = /^en[\s-]*route\s+to\s+.+\s+warehouse$/i;

/**
 * Reads the `orders.postex_status` text column as a canonical code.
 * Returns null for an unbooked order (column is null) OR a legacy/unknown
 * value already sitting in the DB (e.g. this app used to write the
 * non-canonical "Cancelled" — see admin/actions.ts history) that doesn't
 * match any of PostEx's 13 known labels.
 */
export function getPostexStatusCode(postexStatusText: string | null): PostexStatusCode | null {
  if (!postexStatusText) return null;
  const trimmed = postexStatusText.trim();
  const exact = POSTEX_CODE_BY_NORMALIZED_LABEL[normalizeLabel(trimmed)];
  if (exact != null) return exact;
  if (EN_ROUTE_TO_WAREHOUSE_PATTERN.test(trimmed)) return 18;
  return null;
}

/** The exact, consistently-cased label to write back to the DB for a code —
 * use this (not a hand-typed string) anywhere `postex_status` is set. */
export function postexLabel(code: PostexStatusCode): string {
  return POSTEX_STATUS_LABELS[code];
}

const CUSTOMER_POSTEX_STATUS_LABELS: Record<PostexStatusCode, string> = {
  1: "At Merchant Warehouse",
  2: "Courier Assigned",
  3: "In Transit to Hub",
  4: "Out for Delivery",
  5: "Delivered",
  6: "Returned to Seller",
  7: "Un-assigned by Seller",
  8: "Delivery Expired",
  9: "Delivery Under Review",
  15: "Picked Up by Courier",
  16: "Out for Return",
  17: "Delivery Attempted",
  18: "In Transit Between Hubs",
};

/** Formats a PostEx status code/string for the customer's order history page. */
export function getPostexCustomerStatusLabel(postexStatusText: string | null): string | null {
  if (!postexStatusText) return null;
  const code = getPostexStatusCode(postexStatusText);
  if (!code) return postexStatusText;
  return CUSTOMER_POSTEX_STATUS_LABELS[code] ?? postexStatusText;
}

/** Valid forward moves for postex_status, per the courier lifecycle diagram
 * in docs/order_status_flow.md. Used to validate incoming status updates
 * (webhook or poll) so an out-of-order/duplicate update is rejected instead
 * of silently corrupting the sequence. */
const POSTEX_TRANSITIONS: Record<PostexStatusCode, PostexStatusCode[]> = {
  1: [2, 7],
  7: [1],
  2: [15, 8],
  15: [3],
  3: [18],
  18: [4],
  4: [5, 17],
  17: [9, 16],
  16: [6],
  // The spec doesn't say what happens after an investigated delivery
  // resolves — treating it as resolving into the return leg is the closest
  // documented path. Revisit if PostEx's actual behavior differs.
  9: [16],
  5: [],
  6: [],
  8: [],
};

// ── Patch shape returned by guard functions ─────────────────────────────────

export interface OrderPatch {
  status?: OrderStatus;
  payment_status?: PaymentStatus;
}

function cancelPatch(order: OrderRecord, cancelledBy: "customer" | "admin"): OrderPatch {
  const patch: OrderPatch = { status: cancelledBy === "customer" ? "cancelled_by_customer" : "cancelled_by_admin" };
  if (order.payment_status === "paid") patch.payment_status = "refund_pending";
  return patch;
}

// ── ONLINE PAYMENT LIFECYCLE (RapidPay redirect flow) ───────────────────────
// checkout/route.ts inserts the order as 'pending' right before handing off
// to RapidPay's hosted payment page — see the OrderStatus.pending comment
// above. These two guards are the only two ways a 'pending' order is allowed
// to leave that state.

/** Gateway confirmed the payment (order/success/actions.ts) — promotes the
 * placeholder row into a real, placed order. */
export function guardConfirmOnlinePayment(order: Pick<OrderRecord, "status">): OrderPatch {
  assert("confirmOnlinePayment", order.status === "pending", "order.status must be 'pending'");
  return { status: "confirmed", payment_status: "paid" };
}

/** Gateway reported failure, or the customer never came back from the
 * hosted payment page (payment/failure/actions.ts) — validates it's safe to
 * delete the row outright rather than marking it 'failed' and keeping it
 * around. The actual delete + stock restore happens in the caller since
 * this file only computes patches, never issues writes/deletes itself. */
export function guardFailOnlinePayment(order: Pick<OrderRecord, "status" | "payment_method">): void {
  assert("failOnlinePayment", order.payment_method === "rapidpay", "order.payment_method must be 'rapidpay'");
  assert("failOnlinePayment", order.status === "pending", "order.status must be 'pending'");
}

// ── CUSTOMER ACTIONS (app/profile/orders) ───────────────────────────────────

/** "Cancel Order" — customer side. Only while still `confirmed`; once the
 * admin moves it to `processing` the request is locked (matches the existing
 * behavior in profile/orders/actions.ts). If a PostEx booking is still
 * sitting unbooked (postex_status == 1), cancelling the order also unassigns
 * it — the caller (cancelOrder in app/profile/orders/actions.ts) is
 * responsible for actually calling PostEx's cancel API when `postex_status`
 * comes back set on this patch. */
export function guardCustomerCancelOrder(order: OrderRecord): OrderPatch & { postex_status?: string } {
  assert("customerCancelOrder", order.status === "confirmed", "order.status must be 'confirmed'");
  const patch: OrderPatch & { postex_status?: string } = cancelPatch(order, "customer");
  if (getPostexStatusCode(order.postex_status) === 1) {
    patch.postex_status = postexLabel(7);
  }
  return patch;
}

/** "Initiate Return" — delivered order, no existing returns row yet. */
export function guardCustomerInitiateReturn(
  order: OrderRecord,
  existingReturn: ReturnRecord | null | undefined
): { status: "return_requested"; return_status: "pending" } {
  assert("customerInitiateReturn", order.status === "delivered", "order.status must be 'delivered'");
  assert("customerInitiateReturn", !existingReturn, "a return already exists for this order");
  return { status: "return_requested", return_status: "pending" };
}

/** "Reorder Items" — visible once the order is delivered, or once it's done
 * (cancelled/returned). Hidden while still in flight (confirmed/processing/
 * shipped/return_requested). */
export function guardCustomerReorder(order: OrderRecord): void {
  assert(
    "customerReorder",
    order.status === "delivered" || order.status === "cancelled_by_admin" || order.status === "cancelled_by_customer" || order.status === "returned",
    "order.status must be 'delivered', 'cancelled_by_admin', 'cancelled_by_customer', or 'returned'"
  );
}

// ── ADMIN — ORDER & COURIER MANAGEMENT ──────────────────────────────────────

export const ADMIN_MANUAL_ORDER_STATUSES: ReadonlyArray<{ value: OrderStatus; label: string }> = [
  { value: "confirmed", label: "Confirmed" },
  { value: "processing", label: "Processing" },
  { value: "shipped", label: "Shipped" },
  { value: "delivered", label: "Delivered" },
  { value: "return_requested", label: "Return Requested" },
  { value: "returned", label: "Returned" },
  { value: "cancelled_by_admin", label: "Cancelled (Admin)" },
  { value: "cancelled_by_customer", label: "Cancelled (Customer)" },
];

const MANUAL_ORDER_STATUS_SET = new Set<OrderStatus>(
  ADMIN_MANUAL_ORDER_STATUSES.map((s) => s.value)
);

/** Manual status override in /admin/orders — keeps payment_status consistent
 * with delivered COD orders and paid cancellations/returns. */
export function computeAdminManualStatusPatch(
  order: Pick<OrderRecord, "status" | "payment_method" | "payment_status">,
  nextStatus: OrderStatus
): OrderPatch {
  assert(
    "adminUpdateOrderStatus",
    MANUAL_ORDER_STATUS_SET.has(nextStatus),
    `invalid target status '${nextStatus}'`
  );
  const patch: OrderPatch = { status: nextStatus };
  if (
    nextStatus === "delivered" &&
    order.payment_method === "cod" &&
    order.payment_status === "pending"
  ) {
    patch.payment_status = "paid";
  } else if (
    (nextStatus === "cancelled_by_admin" ||
      nextStatus === "cancelled_by_customer" ||
      nextStatus === "returned") &&
    order.payment_status === "paid"
  ) {
    patch.payment_status = "refund_pending";
  }
  return patch;
}

export const ADMIN_MANUAL_PAYMENT_STATUSES: ReadonlyArray<{
  value: PaymentStatus;
  label: string;
}> = [
  { value: "pending", label: "Pending" },
  { value: "paid", label: "Paid" },
  { value: "failed", label: "Failed" },
  { value: "refund_pending", label: "Refund Pending" },
  { value: "refunded", label: "Refunded" },
];

const MANUAL_PAYMENT_STATUS_SET = new Set<PaymentStatus>(
  ADMIN_MANUAL_PAYMENT_STATUSES.map((s) => s.value)
);

export function guardAdminManualPaymentStatus(
  nextStatus: PaymentStatus
): { payment_status: PaymentStatus } {
  assert(
    "adminUpdatePaymentStatus",
    MANUAL_PAYMENT_STATUS_SET.has(nextStatus),
    `invalid payment_status '${nextStatus}'`
  );
  return { payment_status: nextStatus };
}

/** "Book PostEx" — confirmed order, no courier booked yet. Validation only;
 * the caller books with the PostEx API first, then persists
 * { postex_status: postexLabel(1), status: 'processing' } once that succeeds. */
export function guardAdminBookPostex(order: OrderRecord): void {
  assert("adminBookPostex", order.status === "confirmed", "order.status must be 'confirmed'");
  assert("adminBookPostex", order.postex_status == null, "postex_status is already set");
}

/** "Cancel PostEx" — courier-only unassign. Requires postex_status == 1
 * (Unbooked). Does NOT touch order.status, payment, or stock — that's what
 * "Cancel Order" is for (see guardAdminCancelOrder). */
export function guardAdminCancelPostex(order: OrderRecord): { postex_status: string } {
  const code = getPostexStatusCode(order.postex_status);
  assert("adminCancelPostex", code === 1, "postex_status must be 1 (Unbooked)");
  return { postex_status: postexLabel(7) };
}

/** "Rebook PostEx" — from the un-assigned state (7) back to unbooked (1).
 * Not offered once the order itself has been cancelled — nothing to rebook
 * for. */
export function guardAdminRebookPostex(order: OrderRecord): { postex_status: string } {
  const code = getPostexStatusCode(order.postex_status);
  assert("adminRebookPostex", code === 7, "postex_status must be 7 (Un-Assigned By Me)");
  assert("adminRebookPostex", order.status !== "cancelled_by_admin" && order.status !== "cancelled_by_customer", "order has been cancelled");
  return { postex_status: postexLabel(1) };
}

/** "Cancel Order" — admin side. Allowed while confirmed or processing. If a
 * PostEx booking is still sitting unbooked (postex_status == 1), cancelling
 * the order also unassigns it — the caller (adminCancelOrder in
 * app/admin/actions.ts) is responsible for actually calling PostEx's cancel
 * API when `postex_status` comes back set on this patch. */
export function guardAdminCancelOrder(order: OrderRecord): OrderPatch & { postex_status?: string } {
  assert(
    "adminCancelOrder",
    order.status === "confirmed" || order.status === "processing",
    "order.status must be 'confirmed' or 'processing'"
  );
  const patch: OrderPatch & { postex_status?: string } = cancelPatch(order, "admin");
  if (getPostexStatusCode(order.postex_status) === 1) {
    patch.postex_status = postexLabel(7);
  }
  return patch;
}

// ── ADMIN — RETURN REQUEST MANAGEMENT ───────────────────────────────────────

/** "Book PostEx Return" — approves the return and, if the order was paid,
 * queues a refund. Caller creates the PostEx reverse order, then persists
 * both patches. */
export function guardAdminBookPostexReturn(
  order: OrderRecord,
  ret: ReturnRecord
): { returnPatch: { status: "approved" }; orderPatch: OrderPatch } {
  assert(
    "adminBookPostexReturn",
    order.status === "return_requested" || ret.status === "pending",
    "order.status must be 'return_requested' or return.status must be 'pending'"
  );
  assert(
    "adminBookPostexReturn",
    ret.status !== "approved" && ret.status !== "rejected" && ret.status !== "completed",
    `return has already been ${ret.status}`
  );
  const orderPatch: OrderPatch = {};
  if (order.payment_status === "paid") orderPatch.payment_status = "refund_pending";
  return { returnPatch: { status: "approved" }, orderPatch };
}

/** "Reject Return" — only from pending. Reverts the order back to
 * `delivered` — a return can only ever have been requested from a delivered
 * order, so rejecting it puts the order back where it was. */
export function guardAdminRejectReturn(ret: ReturnRecord): { returnPatch: { status: "rejected" }; orderPatch: OrderPatch } {
  assert("adminRejectReturn", ret.status === "pending", "return.status must be 'pending'");
  return { returnPatch: { status: "rejected" }, orderPatch: { status: "delivered" } };
}

// ── ADMIN — REVIEWS & PAYMENTS ───────────────────────────────────────────────

export function guardAdminApproveReview(review: ReviewRecord): { status: "approved" } {
  assert("adminApproveReview", review.status === "pending", "review.status must be 'pending'");
  return { status: "approved" };
}

export function guardAdminRejectReview(review: ReviewRecord): { status: "rejected" } {
  assert("adminRejectReview", review.status === "pending", "review.status must be 'pending'");
  return { status: "rejected" };
}

/** "Process Refund" — manual bank/JazzCash/Easypaisa transfer; admin confirms
 * it happened. */
export function guardAdminProcessRefund(order: OrderRecord): { payment_status: "refunded" } {
  assert("adminProcessRefund", order.payment_status === "refund_pending", "payment_status must be 'refund_pending'");
  return { payment_status: "refunded" };
}

// ── SYSTEM-AUTOMATED (COURIER) CASCADES ─────────────────────────────────────
// "No buttons needed" transitions from docs/order_status_flow.md §3. Driven
// by PostEx's real status webhook (docs/postex.md §3.17, app/webhook/postex/
// route.ts) as updates arrive, with the admin "Sync PostEx" poll (see
// syncPostExOrdersStatus in app/admin/actions.ts) left running as a backstop
// for anything the webhook misses — both call this exact same function.

const FORWARD_ORDER_SEQUENCE: OrderStatus[] = ["confirmed", "processing", "shipped", "delivered"];

function isForwardOrderMove(from: OrderStatus, to: OrderStatus): boolean {
  const fromIdx = FORWARD_ORDER_SEQUENCE.indexOf(from);
  const toIdx = FORWARD_ORDER_SEQUENCE.indexOf(to);
  if (fromIdx === -1 || toIdx === -1) return false;
  return toIdx > fromIdx;
}

export interface PostexCascadePatch {
  postex_status: string;
  /** Matches the `orders.status` column name directly — same key as OrderPatch. */
  status?: OrderStatus;
  payment_status?: PaymentStatus;
  /** Set when this update completes a reverse-pickup leg — caller should
   * also update the linked `returns` row to this status. */
  return_status?: ReturnStatus;
}

/**
 * Computes the patch for an incoming PostEx status update, whether it comes
 * from a future webhook or the current polling sync. Validates the courier
 * state move against POSTEX_TRANSITIONS and never regresses `order.status`
 * backwards along the forward pipeline.
 *
 * @param hasActiveReturn  true when this order has a return record in
 *                         'approved' status — i.e. this update is for the
 *                         reverse-pickup leg (customer return), not the
 *                         original forward shipment. Code 6 (Returned)
 *                         cascades differently depending on which leg it's
 *                         for: a reverse leg completes the return; a forward
 *                         leg means the parcel bounced back to the seller
 *                         (RTO — customer didn't accept delivery).
 */
export function applyPostexCascade(
  order: OrderRecord,
  newCode: PostexStatusCode,
  hasActiveReturn: boolean
): PostexCascadePatch {
  const currentCode = getPostexStatusCode(order.postex_status);
  if (currentCode != null) {
    const allowed = POSTEX_TRANSITIONS[currentCode] ?? [];
    assert(
      "applyPostexCascade",
      allowed.includes(newCode),
      `postex_status cannot move from ${currentCode} to ${newCode}`
    );
  }

  const patch: PostexCascadePatch = { postex_status: postexLabel(newCode) };

  if (newCode === 15 && !hasActiveReturn && isForwardOrderMove(order.status, "shipped")) {
    patch.status = "shipped";
  } else if (newCode === 5) {
    patch.status = "delivered";
    if (order.payment_method === "cod") patch.payment_status = "paid";
  } else if (newCode === 6 && hasActiveReturn) {
    // Reverse booking (customer return) — reverse leg delivered to seller.
    patch.return_status = "completed";
    patch.status = "returned";
  } else if (newCode === 6 && !hasActiveReturn) {
    // Forward booking — RTO, customer didn't accept delivery.
    patch.status = "returned";
    if (order.payment_method === "rapidpay" && order.payment_status === "paid") {
      patch.payment_status = "refund_pending";
    }
  }

  return patch;
}

// ── BUTTON VISIBILITY ────────────────────────────────────────────────────────
// Same conditions as the guard functions above, but non-throwing — components
// call these to decide what to render. Kept in this file (not a separate one)
// so the two can never drift apart.

export interface ButtonState {
  visible: boolean;
  reason?: string;
}

const SHOW: ButtonState = { visible: true };
function hide(reason: string): ButtonState {
  return { visible: false, reason };
}

export interface CustomerOrderButtons {
  cancelOrder: ButtonState;
  initiateReturn: ButtonState;
  reorderItems: ButtonState;
}

export function getCustomerOrderButtons(
  order: OrderRecord,
  ctx: { existingReturn?: ReturnRecord | null }
): CustomerOrderButtons {
  return {
    cancelOrder: order.status === "confirmed" ? SHOW : hide(`order.status is '${order.status}'`),
    initiateReturn:
      order.status === "delivered" && !ctx.existingReturn
        ? SHOW
        : hide(order.status !== "delivered" ? `order.status is '${order.status}'` : "a return already exists"),
    reorderItems:
      order.status === "delivered" || order.status === "cancelled_by_admin" || order.status === "cancelled_by_customer" || order.status === "returned"
        ? SHOW
        : hide(`order.status is '${order.status}'`),
  };
}

/** Per order-item — whether to show "Write a Review" for that line. */
export function getWriteReviewButton(
  order: OrderRecord,
  existingReview: ReviewRecord | null | undefined
): ButtonState {
  if (order.status !== "delivered") return hide(`order.status is '${order.status}'`);
  if (existingReview) return hide("a review already exists");
  return SHOW;
}

export interface AdminOrderCourierButtons {
  bookPostex: ButtonState;
  cancelPostex: ButtonState;
  rebookPostex: ButtonState;
  cancelOrder: ButtonState;
}

export function getAdminOrderCourierButtons(order: OrderRecord): AdminOrderCourierButtons {
  const postexCode = getPostexStatusCode(order.postex_status);
  return {
    bookPostex:
      order.status === "confirmed" && order.postex_status == null
        ? SHOW
        : hide(order.postex_status != null ? "postex_status already set" : `order.status is '${order.status}'`),
    cancelPostex: postexCode === 1 ? SHOW : hide(`postex_status is ${postexCode ?? "unset"}, not 1 (Unbooked)`),
    rebookPostex:
      postexCode === 7 && order.status !== "cancelled_by_admin" && order.status !== "cancelled_by_customer"
        ? SHOW
        : hide(
            postexCode !== 7
              ? `postex_status is ${postexCode ?? "unset"}, not 7 (Un-Assigned By Me)`
              : "order has been cancelled"
          ),
    cancelOrder:
      order.status === "confirmed" || order.status === "processing"
        ? SHOW
        : hide(`order.status is '${order.status}'`),
  };
}

export interface AdminReturnButtons {
  bookPostexReturn: ButtonState;
  rejectReturn: ButtonState;
}

export function getAdminReturnButtons(order: OrderRecord, ret: ReturnRecord): AdminReturnButtons {
  const pendingLike = ret.status === "pending" || order.status === "return_requested";
  const resolved = ret.status === "approved" || ret.status === "rejected" || ret.status === "completed";
  return {
    bookPostexReturn: pendingLike && !resolved ? SHOW : hide(`return.status is '${ret.status}'`),
    rejectReturn: ret.status === "pending" ? SHOW : hide(`return.status is '${ret.status}'`),
  };
}

export interface AdminPaymentButtons {
  processRefund: ButtonState;
}

export function getAdminPaymentButtons(order: OrderRecord): AdminPaymentButtons {
  return {
    processRefund:
      order.payment_status === "refund_pending" ? SHOW : hide(`payment_status is '${order.payment_status}'`),
  };
}
