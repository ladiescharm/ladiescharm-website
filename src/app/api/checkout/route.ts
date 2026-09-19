import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
import { adjustStockForOrderItems } from '@/lib/stock';
import { createPostExOrder } from '@/lib/postex';
import { sendOrderConfirmationEmail, sendNewOrderAdminAlert } from '@/lib/email/send';
import { SITE_URL } from '@/lib/utils';
import { getStoreSaleTotals } from '@/lib/item-pricing';

interface CartVariant {
  id: number;
  price: number;
  options?: unknown;
}

interface CartProduct {
  id: number;
  name: string;
  price: number;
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
  if (error) console.error('[Checkout] Failed to delete insufficient-stock order:', error);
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
    const { phone, email, orderId, formData, items, subtotal, shippingCost, paymentMethod = 'rapidpay', couponCode, storeSaleDiscount: clientStoreSaleDiscount = 0 } = await req.json();
    paymentMethodForCleanup = paymentMethod;

    // ── Server-side discount revalidation ─────────────────────────────────────
    // Never trust the client-supplied discountAmount — recompute from DB so
    // a tampered request can't inflate discounts.
    const { validateCouponCode, getLiveStoreSale } = await import('@/app/actions/coupons');
    let discountAmount = 0;
    let discountLabel: string | undefined;

    if (couponCode) {
      const cookieStore = await cookies();
      const supabase = createClient(cookieStore);
      const { data: { user } } = await supabase.auth.getUser();
      const result = await validateCouponCode({
        code: couponCode,
        subtotal,
        userId: user?.id ?? null,
        email: email || null,
        phone: phone || null,
        isAnonymous: Boolean(user?.is_anonymous),
      });
      if (!result.valid) {
        // Client claimed a coupon but server says no — proceed without discount
        console.warn('[Checkout] Server rejected coupon:', couponCode, result.message);
        discountAmount = 0;
      } else {
        discountAmount = result.discountAmount || 0;
        discountLabel = result.code;
      }
    } else if (clientStoreSaleDiscount > 0) {
      const storeSale = await getLiveStoreSale();
      if (storeSale) {
        // Same per-unit charm-rounded pricing the shelf, cart and checkout
        // page use (getStoreSaleTotals), so the charge equals what was shown.
        const saleTotals = getStoreSaleTotals(
          (items as CartItem[]).map((it) => ({
            unitPrice: unitPriceOf(it),
            quantity: it.quantity,
          })),
          storeSale.discountPercent
        );
        discountAmount = saleTotals.discount;
        discountLabel = storeSale.name;
      }
    }

    const amount = Math.max(0, subtotal + shippingCost - discountAmount);

    const env = process.env.RG_ENVIRONMENT || 'TEST';
    const isTest = env === 'TEST';

    // ── Step 0: Save Order to Database ─────────────────────────────────────────
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const { data: { user } } = await supabase.auth.getUser();
    adminClient = createAdminClient();

    // Re-check stock against the live DB before creating any order. The
    // customer may have had stock in their cart that another buyer drained —
    // with one unit left, the second order must be rejected, not sold against
    // inventory the seller doesn't have.
    const stockCheckItems = items.map((it: { product: { id: number }; variantId: number | null; quantity: number }) => ({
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
        notes: '',
        payment_method: paymentMethod,
        payment_status: 'pending',
        subtotal: subtotal,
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

    // Insert order items
    const orderItems = items.map((item: CartItem) => {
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
      };
    });

    const { error: itemsError } = await adminClient
      .from('order_items')
      .insert(orderItems);

    stockItems = orderItems.map((oi: { product_id: number; variant_id: number | null; quantity: number }) => ({
      product_id: oi.product_id,
      variant_id: oi.variant_id,
      quantity: oi.quantity,
    }));

    if (itemsError) {
      console.error('[Checkout] Failed to create order items:', itemsError);
      // Not failing the request, but we should log it.
    } else {
      // Order items saved successfully — take the ordered quantities off stock.
      const stockOk = await adjustStockForOrderItems(adminClient, stockItems, -1);
      if (!stockOk) {
        console.warn('[Checkout] Stock became insufficient after pre-check; rejecting order.');
        await deleteOrder(adminClient, dbOrderId as number);
        return NextResponse.json(
          { error: 'Sorry, one of the items you selected just went out of stock. Please remove it and try again.' },
          { status: 409 },
        );
      }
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
        const totalItemsCount = items.reduce((sum: number, i: CartItem) => sum + (i.quantity || 1), 0);

        const postexRes = await createPostExOrder({
          orderRefNumber: orderId,
          customerName: formData.name,
          customerPhone: phone,
          deliveryAddress: formData.address,
          cityName: formData.city,
          invoicePayment: amount, // Amount to collect on delivery for COD
          itemsCount: totalItemsCount,
          orderDetail: orderDetail,
          transactionNotes: `Call the customer before delivering. Allow the customer to open the package before payment.${formData.notes ? ' ' + formData.notes : ''}`,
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
