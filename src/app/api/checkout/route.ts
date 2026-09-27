import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
import { adjustStockForOrderItems } from '@/lib/stock';
import { createPostExOrder } from '@/lib/postex';
import { sendOrderConfirmationEmail, sendNewOrderAdminAlert } from '@/lib/email/send';
import { SITE_URL } from '@/lib/utils';
import { getStoreSaleTotals } from '@/lib/item-pricing';
import { allocateDiscount, pickBestDiscount } from '@/lib/discount-math';
import { findBreachedLimit, getCouponUsage } from '@/lib/coupon-usage';
import { calculateShippingCost, calculateCartWeightKg, mergeShippingConfig, DEFAULT_COURIER_NOTES } from '@/lib/shipping';

interface CartVariant {
  id: number;
  price: number;
  weight?: number;
  weight_unit?: string;
  options?: unknown;
}

interface CartProduct {
  id: number;
  name: string;
  price: number;
  weight?: number;
  weight_unit?: string;
  variants?: CartVariant[];
}

interface CartItem {
  product: CartProduct;
  variantId: number | null;
  quantity: number;
  customizations?: unknown;
}

/** Full (pre-sale) unit price of a cart line — the same source the order_items rows use. */
function unitPriceOf(item: CartItem): number {
  const variant = item.variantId
    ? item.product.variants?.find((v: CartVariant) => v.id === item.variantId)
    : null;
  return variant ? variant.price : item.product.price;
}

/**
 * Checks that every order item still has enough stock to fulfill the order.
 * Returns the offending item name + requested/available qty, or null if OK.
 */
async function checkStockSufficiency(
  admin: ReturnType<typeof createAdminClient>,
  items: { product_id: number; variant_id: number | null; quantity: number }[]
): Promise<{ product_id: number; variant_id: number | null; quantity: number } | null> {
  const variantIds = [...new Set(items.filter((it) => it.variant_id).map((it) => it.variant_id as number))];
  const productIds = [...new Set(items.filter((it) => !it.variant_id).map((it) => it.product_id))];

  const [variantRes, productRes] = await Promise.all([
    variantIds.length
      ? admin.from('product_variants').select('id, stock').in('id', variantIds)
      : Promise.resolve({ data: [] as { id: number; stock: number | null }[], error: null }),
    productIds.length
      ? admin.from('products').select('id, stock').in('id', productIds)
      : Promise.resolve({ data: [] as { id: number; stock: number | null }[], error: null }),
  ]);

  const variantStock = new Map((variantRes.data ?? []).map((r) => [r.id, r.stock]));
  const productStock = new Map((productRes.data ?? []).map((r) => [r.id, r.stock]));

  for (const it of items) {
    const stock = it.variant_id
      ? variantStock.get(it.variant_id)
      : productStock.get(it.product_id);
    if (stock == null || stock < it.quantity) {
      return it;
    }
  }
  return null;
}

/**
 * Deletes a freshly-created (status `pending`/`confirmed`) order row whose
 * stock turned out to be insufficient, so it never becomes a real order.
 */
async function deleteOrder(admin: ReturnType<typeof createAdminClient>, orderDbId: number) {
  await admin.from('order_items').delete().eq('order_id', orderDbId);
  const { error } = await admin.from('orders').delete().eq('id', orderDbId);
  if (error) console.error('[Checkout] Failed to delete discarded order:', error);
}

type CartLoadResult =
  | { ok: true; items: CartItem[] }
  | { ok: false; error: string; status: number };

interface DbProductRow {
  id: number;
  name: string;
  price: number | null;
  weight: number | null;
  weight_unit: string | null;
}

interface DbVariantRow {
  id: number;
  product_id: number;
  price: number | null;
  weight: number | null;
  weight_unit: string | null;
}

const MAX_LINE_QUANTITY = 1000;

/**
 * Rebuilds the cart from the database so subtotal, shipping and discount math
 * never depend on client-supplied numbers. From the client snapshot we keep
 * only product ids, variant ids, quantities and display options — name, price
 * and weight always come from the DB, a variant must belong to its product, and
 * quantities must be positive integers. Anything that doesn't check out rejects
 * the whole order.
 */
async function loadServerCartItems(
  admin: ReturnType<typeof createAdminClient>,
  items: unknown,
): Promise<CartLoadResult> {
  const unavailable: CartLoadResult = {
    ok: false,
    status: 409,
    error: 'Sorry, one of the items you selected is no longer available. Please remove it from your cart and try again.',
  };

  if (!Array.isArray(items) || items.length === 0) {
    return { ok: false, status: 400, error: 'Your cart is empty.' };
  }

  const lines = items as CartItem[];
  for (const it of lines) {
    const validShape =
      it?.product != null &&
      Number.isInteger(it.product.id) &&
      Number.isInteger(it.quantity) &&
      it.quantity >= 1 &&
      it.quantity <= MAX_LINE_QUANTITY &&
      (it.variantId == null || Number.isInteger(it.variantId));
    if (!validShape) {
      return { ok: false, status: 400, error: 'Your cart contains an invalid item. Please refresh your cart and try again.' };
    }
  }

  const productIds = [...new Set(lines.map((it) => it.product.id))];
  const variantIds = [...new Set(lines.map((it) => it.variantId).filter((v): v is number => v != null))];

  const [productRes, variantRes] = await Promise.all([
    admin.from('products').select('id, name, price, weight, weight_unit').in('id', productIds),
    variantIds.length
      ? admin.from('product_variants').select('id, product_id, price, weight, weight_unit').in('id', variantIds)
      : Promise.resolve({ data: [] as DbVariantRow[], error: null }),
  ]);

  if (productRes.error || variantRes.error || !productRes.data || !variantRes.data) {
    console.error('[Checkout] Could not load cart from DB:', productRes.error ?? variantRes.error);
    return { ok: false, status: 500, error: 'Could not verify your cart. Please try again.' };
  }

  const productMap = new Map((productRes.data as DbProductRow[]).map((r) => [r.id, r]));
  const variantMap = new Map((variantRes.data as DbVariantRow[]).map((r) => [r.id, r]));

  const rebuilt: CartItem[] = [];
  for (const it of lines) {
    const dbProduct = productMap.get(it.product.id);
    if (!dbProduct) return unavailable;

    const base = {
      id: dbProduct.id,
      name: dbProduct.name,
      weight: dbProduct.weight ?? undefined,
      weight_unit: dbProduct.weight_unit ?? undefined,
    };

    if (it.variantId != null) {
      const dbVariant = variantMap.get(it.variantId);
      if (!dbVariant || dbVariant.product_id !== dbProduct.id || dbVariant.price == null) return unavailable;

      const clientVariant = it.product.variants?.find((v) => v.id === it.variantId);
      rebuilt.push({
        ...it,
        product: {
          ...base,
          price: dbProduct.price ?? dbVariant.price,
          variants: [
            {
              id: dbVariant.id,
              price: dbVariant.price,
              weight: dbVariant.weight ?? undefined,
              weight_unit: dbVariant.weight_unit ?? undefined,
              options: clientVariant?.options,
            },
          ],
        },
      });
    } else {
      // A product that is priced per variant can't be ordered without one.
      if (dbProduct.price == null) return unavailable;
      rebuilt.push({ ...it, product: { ...base, price: dbProduct.price } });
    }
  }
  return { ok: true, items: rebuilt };
}

/**
 * Undoes a `pending` rapidpay order created earlier in this same request —
 * used when the gateway hand-off itself fails (bad token, no redirect URL,
 * unexpected exception) before the customer ever reaches RapidPay's hosted
 * page, so there's no FAILURE_URL redirect to clean it up via
 * payment/failure/actions.ts. Mirrors that same "delete, don't mark failed"
 * behavior (see guardFailOnlinePayment in lib/order-state-machine.ts).
 */
async function cleanupPendingRapidpayOrder(
  admin: ReturnType<typeof createAdminClient>,
  orderDbId: number,
  stockItems: { product_id: number; variant_id: number | null; quantity: number }[],
) {
  await adjustStockForOrderItems(admin, stockItems, 1);
  const { error } = await admin.from('orders').delete().eq('id', orderDbId);
  if (error) console.error('[Checkout] Failed to clean up pending order:', error);
}

export async function POST(req: NextRequest) {
  let adminClient: ReturnType<typeof createAdminClient> | null = null;
  let dbOrderId: number | null = null;
  let stockItems: { product_id: number; variant_id: number | null; quantity: number }[] = [];
  let paymentMethodForCleanup = 'rapidpay';

  try {
    adminClient = createAdminClient();
    const { phone, email, orderId, formData, items, amount: clientAmount, paymentMethod = 'rapidpay', couponCode } = await req.json();
    paymentMethodForCleanup = paymentMethod;

    if (!formData?.city || !formData?.state) {
      return NextResponse.json({ error: 'Please choose a delivery city and province.' }, { status: 400 });
    }

    // ── Server-side revalidation ─────────────────────────────────────────────
    // NEVER trust client-supplied prices, weights, subtotal, shipping or
    // discountAmount — everything is recomputed from the live DB below so a
    // tampered request can't inflate discounts or underpay shipping.
    const { validateCouponCode, getLiveStoreSale, resolveDiscountCode } = await import('@/app/actions/coupons');
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const { data: { user } } = await supabase.auth.getUser();

    const cart = await loadServerCartItems(adminClient, items);
    if (!cart.ok) {
      return NextResponse.json({ error: cart.error }, { status: cart.status });
    }
    const serverItems = cart.items;

    const lineTotals = serverItems.map((it) => unitPriceOf(it) * it.quantity);
    const cartSubtotal = lineTotals.reduce((sum, t) => sum + t, 0);

    // Shipping from the admin-configured rates, using DB weights.
    const shippingConfigRes = await adminClient
      .from('store_settings')
      .select('value')
      .eq('key', 'postex_shipping_config')
      .maybeSingle();
    let storedShippingConfig = null;
    try {
      storedShippingConfig = shippingConfigRes.data?.value ? JSON.parse(shippingConfigRes.data.value) : null;
    } catch {
      console.warn('[Checkout] postex_shipping_config is not valid JSON — using default rates.');
    }
    const shippingBreakdown = calculateShippingCost({
      cartSubtotal,
      weightKg: calculateCartWeightKg(serverItems),
      destCity: formData.city,
      destProvince: formData.state,
      isFragile: false, // checkout form doesn't collect a fragile flag
      config: mergeShippingConfig(storedShippingConfig),
    });
    const shippingCost = shippingBreakdown.total;

    // Coupon vs store-wide sale: no stacking, whichever takes more off wins
    // (a tie goes to the sale, so no coupon use is burned for nothing).
    const storeSale = await getLiveStoreSale();
    const saleTotals = storeSale
      ? getStoreSaleTotals(
          serverItems.map((it) => ({ unitPrice: unitPriceOf(it), quantity: it.quantity })),
          storeSale.discountPercent
        )
      : null;
    const saleDiscount = saleTotals?.discount ?? 0;

    let couponResult: Awaited<ReturnType<typeof validateCouponCode>> | null = null;
    if (couponCode) {
      couponResult = await validateCouponCode({
        code: couponCode,
        subtotal: cartSubtotal,
        userId: user?.id ?? null,
        email: email || null,
        phone: phone || null,
        isAnonymous: Boolean(user?.is_anonymous),
      });
      if (!couponResult.valid) {
        // Reject rather than silently discounting to zero — the customer saw a
        // discounted total and must not be charged more without knowing.
        console.warn('[Checkout] Server rejected coupon:', couponCode, couponResult.message);
        return NextResponse.json(
          { error: couponResult.message || 'Invalid or expired code.' },
          { status: 409 },
        );
      }
    }
    const couponDiscount = couponResult?.valid ? couponResult.discountAmount || 0 : 0;

    let discountAmount = 0;
    let discountLabel: string | undefined;
    let discountKind: 'coupon' | 'sale' | undefined;
    let lineDiscounts = lineTotals.map(() => 0);

    const winner = pickBestDiscount(couponDiscount, saleDiscount);
    if (winner === 'coupon' && couponResult?.code) {
      discountAmount = couponDiscount;
      discountLabel = couponResult.code;
      discountKind = 'coupon';
      lineDiscounts = allocateDiscount(lineTotals, discountAmount);
    } else if (winner === 'sale' && storeSale && saleTotals) {
      discountAmount = saleDiscount;
      discountLabel = storeSale.name;
      discountKind = 'sale';
      lineDiscounts = saleTotals.lines.map((l, i) =>
        Math.max(0, Math.round((lineTotals[i] - l.discountedTotal) * 100) / 100)
      );
    }

    const amount = Math.max(0, cartSubtotal + shippingCost - discountAmount);

    // What the customer saw must be what they're charged. If prices, shipping
    // or a sale changed since the page loaded, say so instead of charging a
    // different amount.
    if (typeof clientAmount === 'number' && Number.isFinite(clientAmount) && Math.abs(clientAmount - amount) > 1) {
      return NextResponse.json(
        { error: `Prices or shipping changed since you opened checkout. The new total is Rs. ${amount.toLocaleString('en-PK')} — please review your order and try again.` },
        { status: 409 },
      );
    }

    const env = process.env.RG_ENVIRONMENT || 'TEST';
    const isTest = env === 'TEST';

    // ── Step 0: Save Order to Database ─────────────────────────────────────────
    // Re-check stock against the live DB before creating any order. The
    // customer may have had stock in their cart that another buyer drained —
    // with one unit left, the second order must be rejected, not sold against
    // inventory the seller doesn't have.
    const stockCheckItems = serverItems.map((it) => ({
      product_id: it.product.id,
      variant_id: it.variantId || null,
      quantity: it.quantity,
    }));
    const shortItem = await checkStockSufficiency(adminClient, stockCheckItems);
    if (shortItem) {
      return NextResponse.json(
        { error: 'Sorry, one of the items you selected is now out of stock. Please remove it from your cart and try again.' },
        { status: 409 },
      );
    }

    // Insert order
    const { data: orderData, error: orderError } = await adminClient
      .from('orders')
      .insert({
        order_number: orderId,
        customer_id: user?.id || null,
        contact_email: email,
        contact_phone: phone,
        shipping_name: formData.name,
        shipping_address: formData.address,
        shipping_city: formData.city,
        shipping_state: formData.state,
        shipping_country: 'pk',
        notes: formData.notes ?? '',
        payment_method: paymentMethod,
        payment_status: 'pending',
        subtotal: cartSubtotal,
        shipping_cost: shippingCost,
        discount_amount: discountAmount || 0,
        discount_code: discountLabel || null,
        total: amount,
        status: paymentMethod === 'cod' ? 'confirmed' : 'pending',
      })
      .select('id')
      .single();

    if (orderError || !orderData) {
      console.error('[Checkout] Failed to create order:', orderError);
      return NextResponse.json({ error: 'Failed to create order.' }, { status: 500 });
    }

    dbOrderId = orderData.id;

    // Book the discount in the ledger (one row per order per kind). It is the
    // only source for usage-limit counts, so a failed write must not slip
    // through: no ledger row means an uncounted use — discard the order.
    if (discountKind && discountLabel) {
      const { error: ledgerError } = await adminClient
        .from('order_discounts')
        .insert({
          order_id: orderData.id,
          kind: discountKind,
          code: discountLabel.toUpperCase(),
          amount: discountAmount,
        });
      if (ledgerError) {
        console.error('[Checkout] Failed to write discount ledger row:', ledgerError);
        await deleteOrder(adminClient, orderData.id);
        dbOrderId = null;
        return NextResponse.json({ error: 'Could not apply your discount. Please try again.' }, { status: 500 });
      }

      // Validation above and this insert are separate steps, so two checkouts
      // can both pass validation. Re-count now that this order is on the ledger:
      // the count includes it, so a cap may be met but not exceeded. If two
      // orders race, at worst both back out and the customer retries — a limit
      // is never silently overrun.
      if (discountKind === 'coupon') {
        const resolved = await resolveDiscountCode(discountLabel);
        const usage = await getCouponUsage({
          code: discountLabel,
          userId: user?.id ?? null,
          email,
          phone,
        });
        const breached =
          resolved && usage
            ? findBreachedLimit(
                usage,
                { usageLimit: resolved.usage_limit, maxUsesPerUser: resolved.max_uses_per_user },
                true
              )
            : 'unverified';
        if (breached) {
          console.warn('[Checkout] Coupon limit breached after insert:', discountLabel, breached);
          await deleteOrder(adminClient, orderData.id);
          dbOrderId = null;
          return NextResponse.json(
            {
              error:
                breached === 'unverified'
                  ? "We couldn't verify your discount code. Please try again."
                  : 'This code just reached its usage limit. Please remove it and try again.',
            },
            { status: 409 },
          );
        }
      }
    }

    // Insert order items — an order without items must never go on to payment.
    const orderItems = serverItems.map((item: CartItem, i: number) => {
      const variant = item.variantId
        ? item.product.variants?.find((v: CartVariant) => v.id === item.variantId)
        : null;

      const unitPrice = unitPriceOf(item);

      return {
        order_id: orderData.id,
        product_id: item.product.id,
        variant_id: item.variantId || null,
        product_name: item.product.name,
        product_options: variant ? variant.options : (item.customizations || {}),
        quantity: item.quantity,
        unit_price: unitPrice,
        total_price: unitPrice * item.quantity,
        discount_amount: lineDiscounts[i] ?? 0,
      };
    });

    const { error: itemsError } = await adminClient
      .from('order_items')
      .insert(orderItems);

    if (itemsError) {
      console.error('[Checkout] Failed to create order items:', itemsError);
      await deleteOrder(adminClient, dbOrderId as number);
      dbOrderId = null;
      return NextResponse.json({ error: 'Failed to save your order. Please try again.' }, { status: 500 });
    }

    stockItems = orderItems.map((oi: { product_id: number; variant_id: number | null; quantity: number }) => ({
      product_id: oi.product_id,
      variant_id: oi.variant_id,
      quantity: oi.quantity,
    }));

    // Order items saved successfully — take the ordered quantities off stock.
    const stockOk = await adjustStockForOrderItems(adminClient, stockItems, -1);
    if (!stockOk) {
      console.warn('[Checkout] Stock became insufficient after pre-check; rejecting order.');
      await deleteOrder(adminClient, dbOrderId as number);
      dbOrderId = null;
      return NextResponse.json(
        { error: 'Sorry, one of the items you selected just went out of stock. Please remove it and try again.' },
        { status: 409 },
      );
    }

    if (paymentMethod === 'cod') {
      // COD orders are `confirmed` the moment they're placed (see the insert
      // above) — no separate confirmation step, so send the emails right here.
      // These MUST be awaited (not fired-and-forgotten): this is an API route
      // handler, and on serverless hosting the function invocation can be
      // frozen/torn down the moment NextResponse.json() below returns,
      // killing any promise that isn't part of the awaited chain first.
      await Promise.allSettled([
        sendOrderConfirmationEmail(adminClient, dbOrderId as number),
        sendNewOrderAdminAlert(adminClient, dbOrderId as number),
      ]);

      // ── Book COD delivery with PostEx (if Auto-Book is enabled) ─────────────
      const { getAutoBookPostExSetting } = await import('@/app/admin/actions');
      const autoBookEnabled = await getAutoBookPostExSetting();

      let trackingNumber: string | null = null;

      if (autoBookEnabled) {
        const orderDetail = `Ladies Charm Order ${orderId}`;
        const totalItemsCount = serverItems.reduce((sum: number, i: CartItem) => sum + i.quantity, 0);

        const postexRes = await createPostExOrder({
          orderRefNumber: orderId,
          customerName: formData.name,
          customerPhone: phone,
          deliveryAddress: formData.address,
          cityName: formData.city,
          invoicePayment: amount, // Amount to collect on delivery for COD
          itemsCount: totalItemsCount,
          orderDetail: orderDetail,
          // The shopper's box ships pre-filled with the default (see
          // DEFAULT_COURIER_NOTES), so forward it as-is — appending the
          // default here too would send the courier the same line twice.
          transactionNotes: formData.notes || DEFAULT_COURIER_NOTES,
        });

        if (postexRes.success && postexRes.trackingNumber) {
          trackingNumber = postexRes.trackingNumber;
          console.log(`[PostEx] COD Order ${orderId} successfully booked with tracking number: ${trackingNumber}`);
          await adminClient
            .from('orders')
            .update({
              tracking_number: trackingNumber,
              postex_status: postexRes.orderStatus || 'UnBooked',
            })
            .eq('id', orderData.id);
        } else {
          console.warn(`[PostEx] Could not book COD Order ${orderId} with PostEx:`, postexRes.error);
        }
      } else {
        console.log(`[PostEx] Auto-book is disabled. COD Order ${orderId} created without automatic PostEx booking.`);
      }

      return NextResponse.json({
        success: true,
        trackingNumber: trackingNumber,
      });
    }

    // ── Step 1: Get Bearer token ───────────────────────────────────────────────
    // The sandbox accepts the shared test client "client" and "secret".
    const clientId = isTest ? 'client' : process.env.RG_MERCHANT_ID;
    const clientSecret = isTest ? 'secret' : process.env.RG_CLIENT_SECRET;

    const creds = Buffer
      .from(`${clientId}:${clientSecret}`)
      .toString('base64');

    const tokenRes = await fetch('https://secure.rapid-gateway.com/oauth2/token', {
      method: 'POST',
      headers: {
        Authorization: `Basic ${creds}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      body: 'grant_type=client_credentials',
    });

    if (!tokenRes.ok) {
      const text = await tokenRes.text();
      console.error('[RapidGateway] Token fetch failed:', tokenRes.status, text);
      await cleanupPendingRapidpayOrder(adminClient, dbOrderId as number, stockItems);
      return NextResponse.json(
        { error: 'Failed to get payment token. Please try again.' },
        { status: 502 },
      );
    }

    const { access_token } = await tokenRes.json();

    // ── Step 2: Submit transaction ─────────────────────────────────────────────
    const body = new URLSearchParams({
      MERCHANT_ID: process.env.RG_MERCHANT_ID!,
      MERCHANT_NAME: 'Ladies Charm',
      TXNAMT: String(amount),
      CURRENCY_CODE: 'PKR',
      CUSTOMER_MOBILE_NO: phone,
      CUSTOMER_EMAIL_ADDRESS: email || 'noemail@example.com',
      BASKET_ID: orderId,
      SUCCESS_URL: `${SITE_URL}/order/success?order_id=${orderId}&payment_method=rapidpay`,
      FAILURE_URL: `${SITE_URL}/payment/failure?order_id=${orderId}`,
      CHECKOUT_URL: `${SITE_URL}/checkout`,
      VERSION: '1.0.0',
      PROCCODE: '0',
    });

    const endpoint = isTest
      ? 'https://secure.rapid-gateway.com/sandbox/process-transaction'
      : 'https://secure.rapid-gateway.com/rapid/process-transaction';

    const payRes = await fetch(
      endpoint,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${access_token}`,
          'Content-Type': 'application/x-www-form-urlencoded',
          'X-Environment': env,
        },
        body: body.toString(),
        redirect: 'manual', // capture Location header without following it
      },
    );

    const redirectUrl = payRes.headers.get('location');

    if (!redirectUrl) {
      const text = await payRes.text();
      console.error('[RapidGateway] No redirect URL in response:', payRes.status, text);
      await cleanupPendingRapidpayOrder(adminClient, dbOrderId as number, stockItems);
      return NextResponse.json(
        { error: 'Payment gateway did not return a checkout URL.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ redirectUrl });
  } catch (err) {
    console.error('[RapidGateway] Unexpected error:', err);
    // Same cleanup as the explicit gateway-failure branches above — if we
    // got far enough to create a `pending` order for this rapidpay attempt
    // before the exception hit, don't leave it stranded with no way back to
    // a failure page (the customer's browser never got a redirect to be
    // sent back from).
    if (paymentMethodForCleanup === 'rapidpay' && adminClient && dbOrderId) {
      await cleanupPendingRapidpayOrder(adminClient, dbOrderId, stockItems).catch((cleanupErr) =>
        console.error('[Checkout] Failed to clean up pending order after error:', cleanupErr)
      );
    }
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 },
    );
  }
}
