import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  applyPostexCascade,
  getPostexStatusCode,
  InvalidTransitionError,
  type OrderRecord,
} from "@/lib/order-state-machine";

/**
 * PostEx status webhook — the "no buttons needed" cascades from
 * docs/order_status_flow.md §3 (delivered → order delivered [+ payment
 * paid if COD]; reverse-pickup delivered → return completed → order
 * returned).
 *
 * IMPORTANT: as of writing, PostEx's own integration guide
 * (docs/postex.md) documents only polling endpoints (get-all-order,
 * track-order) — no outbound webhook registration process. Until PostEx
 * support confirms a webhook exists and gives you the payload shape to
 * point here, the same cascade runs from the admin "Sync PostEx" button
 * (see syncPostExOrdersStatus in app/admin/actions.ts), which polls
 * instead of waiting for a push. This route exists so switching over is a
 * five-minute job once a real webhook exists: adjust the field names below
 * to match the actual payload, point PostEx at this URL, and the poll-based
 * sync becomes redundant (safe to leave running as a fallback either way).
 */
export async function POST(request: Request) {
  let body: any;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  // Field names are a best guess based on PostEx's other API responses
  // (docs/postex.md) — confirm against the real webhook payload once one
  // exists, this is almost certainly not exact.
  const trackingNumber: string | undefined = body.trackingNumber ?? body.TrackingNumber;
  const rawStatus: string | undefined = body.transactionStatus ?? body.TransactionStatus;

  if (!trackingNumber || !rawStatus) {
    return NextResponse.json({ error: "Missing trackingNumber/transactionStatus" }, { status: 400 });
  }

  const newCode = getPostexStatusCode(rawStatus);
  if (newCode == null) {
    // Unrecognized status text — ack so PostEx doesn't retry, but don't guess.
    return NextResponse.json({ handled: false, reason: "unrecognized status" });
  }

  const admin = createAdminClient();
  const { data: order } = await admin
    .from("orders")
    .select("id, status, payment_method, payment_status, postex_status")
    .eq("tracking_number", trackingNumber)
    .maybeSingle();

  if (!order) {
    // Unknown tracking number — nothing to update, still ack.
    return NextResponse.json({ handled: false, reason: "no matching order" });
  }

  const { data: approvedReturn } = await admin
    .from("returns")
    .select("id, status")
    .eq("order_id", order.id)
    .eq("status", "approved")
    .maybeSingle();

  let patch;
  try {
    patch = applyPostexCascade(order as OrderRecord, newCode, Boolean(approvedReturn));
  } catch (err) {
    // Out-of-order/duplicate delivery of the same webhook — ack with 200 so
    // PostEx doesn't retry forever (see note in lib/order-state-machine.ts).
    if (err instanceof InvalidTransitionError) {
      return NextResponse.json({ handled: false, reason: err.message });
    }
    throw err;
  }

  const { return_status, ...orderPatch } = patch;
  await admin.from("orders").update(orderPatch).eq("id", order.id);
  if (return_status && approvedReturn) {
    await admin.from("returns").update({ status: return_status }).eq("id", approvedReturn.id);
  }

  return NextResponse.json({ handled: true, patch });
}
