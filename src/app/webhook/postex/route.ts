import { NextResponse } from "next/server";
import { createAdminClient } from "@/utils/supabase/admin";
import {
  applyPostexCascade,
  getPostexStatusCode,
  InvalidTransitionError,
  type OrderRecord,
} from "@/lib/order-state-machine";
import { sendWhatsApp, whatsappConfigured } from "@/lib/daraz-sync";
import { sendOrderDeliveredEmail, sendOrderShippedEmail } from "@/lib/email/send";
import { syncSalesCountForOrder } from "@/lib/sales-count";

/** Notifies the admin's WhatsApp (ADMIN_NUMBERS) about an incoming PostEx
 * webhook. Fire-and-forget so a slow WhatsApp bridge never delays the ack. */
function notifyPostexWebhook(summary: string): void {
  const numbers = (process.env.ADMIN_NUMBERS ?? "")
    .split(",")
    .map((n) => n.trim())
    .filter(Boolean);
  if (numbers.length === 0 || !whatsappConfigured()) {
    console.log(`[PostEx Webhook] WhatsApp notify skipped (unconfigured): ${summary}`);
    return;
  }
  const text = `PostEx webhook: ${summary}`;
  Promise.allSettled(numbers.map((phone) => sendWhatsApp(phone, text))).then((results) => {
    results.forEach((r, i) => {
      if (r.status === "rejected") {
        console.error(`[PostEx Webhook] WhatsApp notify to ${numbers[i]} failed:`, r.reason);
      }
    });
  });
}

/**
 * PostEx status webhook — the "no buttons needed" cascades from
 * docs/order_status_flow.md §3 (delivered → order delivered [+ payment
 * paid if COD]; reverse-pickup delivered → return completed → order
 * returned).
 *
 * Payload confirmed against PostEx's real webhook (docs/postex.md §3.17):
 *   { trackingNumber, orderReferenceNumber, statusUpdateDatetime, orderStatus }
 *
 * `orderStatus` free text is read through the same `getPostexStatusCode`
 * normalizer the polling sync uses (see syncPostExOrdersStatus in
 * app/admin/actions.ts) — including its regex fallback for code 18's
 * dynamic city name ("En-Route to Lahore warehouse", etc). Matches on
 * either trackingNumber or orderReferenceNumber, same as the poll, since a
 * booking's tracking_number can theoretically be unset for a moment
 * between us calling PostEx's create-order and persisting the result.
 *
 * The poll-based sync (button in /admin/orders) is left running as a
 * backstop in case this webhook is ever missed/delayed — safe to leave
 * either way since both funnel through the identical cascade function.
 *
 * NOTE: PostEx's docs as given don't mention any signature/shared-secret
 * on this webhook, so right now this endpoint trusts any POST body that
 * matches an existing tracking/reference number. If PostEx documents an
 * auth header, token, or IP allowlist, that check should be added here.
 */
export async function POST(request: Request) {
  let body: { trackingNumber?: string; orderReferenceNumber?: string; orderStatus?: string };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Invalid JSON body" }, { status: 400 });
  }

  const trackingNumber: string | undefined = body.trackingNumber;
  const orderReferenceNumber: string | undefined = body.orderReferenceNumber;
  const rawStatus: string | undefined = body.orderStatus;

  if ((!trackingNumber && !orderReferenceNumber) || !rawStatus) {
    notifyPostexWebhook(`invalid payload (missing trackingNumber/orderReferenceNumber or orderStatus)`);
    return NextResponse.json(
      { error: "Missing trackingNumber/orderReferenceNumber or orderStatus" },
      { status: 400 }
    );
  }

  const newCode = getPostexStatusCode(rawStatus);
  if (newCode == null) {
    // Unrecognized status text — ack so PostEx doesn't retry, but don't guess.
    notifyPostexWebhook(`unrecognized status "${rawStatus}" (ref ${orderReferenceNumber ?? trackingNumber}) — not applied`);
    return NextResponse.json({ handled: false, reason: "unrecognized status" });
  }

  const admin = createAdminClient();

  // Two separate .eq() lookups rather than building a combined .or() filter
  // string — this webhook has no documented auth, so trackingNumber/
  // orderReferenceNumber are untrusted input and shouldn't be interpolated
  // into a raw PostgREST filter expression.
  const matchedById = new Map<number, { id: number; status: OrderRecord["status"]; payment_method: OrderRecord["payment_method"]; payment_status: OrderRecord["payment_status"]; postex_status: string | null }>();
  const selectCols = "id, status, payment_method, payment_status, postex_status";

  if (trackingNumber) {
    const { data } = await admin.from("orders").select(selectCols).eq("tracking_number", trackingNumber);
    data?.forEach((o) => matchedById.set(o.id, o));
  }
  if (orderReferenceNumber) {
    const { data } = await admin.from("orders").select(selectCols).eq("order_number", orderReferenceNumber);
    data?.forEach((o) => matchedById.set(o.id, o));
  }
  const orders = Array.from(matchedById.values());

  if (!orders || orders.length === 0) {
    // Unknown tracking/reference number — nothing to update, still ack.
    notifyPostexWebhook(`no matching order (ref ${orderReferenceNumber ?? trackingNumber}, status "${rawStatus}")`);
    return NextResponse.json({ handled: false, reason: "no matching order" });
  }

  const results: Array<{ orderId: number; handled: boolean; reason?: string; patch?: unknown }> = [];

  // One query for every matched order's approved return instead of one per order.
  const { data: approvedReturns } = await admin
    .from("returns")
    .select("id, order_id, status")
    .in("order_id", orders.map((o) => o.id))
    .eq("status", "approved");
  const approvedReturnByOrder = new Map((approvedReturns ?? []).map((r) => [r.order_id, r]));

  for (const order of orders) {
    const approvedReturn = approvedReturnByOrder.get(order.id) ?? null;

    let patch;
    try {
      patch = applyPostexCascade(order as OrderRecord, newCode, Boolean(approvedReturn));
    } catch (err) {
      // Out-of-order/duplicate delivery of the same webhook — ack with 200 so
      // PostEx doesn't retry forever (see note in lib/order-state-machine.ts).
      if (err instanceof InvalidTransitionError) {
        results.push({ orderId: order.id, handled: false, reason: err.message });
        continue;
      }
      throw err;
    }

    const { return_status, ...orderPatch } = patch;
    await admin.from("orders").update(orderPatch).eq("id", order.id);
    if (orderPatch.status && (orderPatch.status === "delivered" || order.status === "delivered")) {
      await syncSalesCountForOrder(admin, order.id);
    }
    if (return_status && approvedReturn) {
      await admin.from("returns").update({ status: return_status }).eq("id", approvedReturn.id);
    }
    if (orderPatch.status === "delivered") {
      sendOrderDeliveredEmail(admin, order.id).catch((err) =>
        console.error("[PostEx Webhook] Delivered email failed:", err)
      );
    } else if (orderPatch.status === "shipped") {
      sendOrderShippedEmail(admin, order.id).catch((err) =>
        console.error("[PostEx Webhook] Shipped email failed:", err)
      );
    }
    results.push({ orderId: order.id, handled: true, patch });
  }

  notifyPostexWebhook(
    `ref ${orderReferenceNumber ?? trackingNumber}, status "${rawStatus}": ${results
      .map((r) =>
        r.handled ? `order ${r.orderId} ✓ ${JSON.stringify(r.patch)}` : `order ${r.orderId} ✗ ${r.reason}`
      )
      .join("; ")}`
  );

  return NextResponse.json({ results });
}
