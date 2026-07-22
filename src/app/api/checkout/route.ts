import { NextRequest, NextResponse } from 'next/server';
import { createAdminClient } from '@/utils/supabase/admin';
import { createClient } from '@/utils/supabase/server';
import { cookies } from 'next/headers';
import { adjustStockForOrderItems } from '@/lib/stock';
import { createPostExOrder } from '@/lib/postex';

export async function POST(req: NextRequest) {
  try {
    const { amount, phone, email, orderId, formData, items, subtotal, shippingCost, paymentMethod = 'rapidpay' } = await req.json();

    const env = process.env.RG_ENVIRONMENT || 'TEST';
    const isTest = env === 'TEST';

    // ── Step 0: Save Order to Database ─────────────────────────────────────────
    const cookieStore = await cookies();
    const supabase = createClient(cookieStore);
    const { data: { user } } = await supabase.auth.getUser();
    const adminClient = createAdminClient();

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
        total: amount,
        // Order is placed (COD or online payment initiated) — it is a real
        // order now, not a cart, so it starts as `confirmed` rather than
        // `pending`. `pending` is reserved for items still sitting in a cart.
        status: 'confirmed',
      })
      .select('id')
      .single();

    if (orderError || !orderData) {
      console.error('[Checkout] Failed to create order:', orderError);
      return NextResponse.json({ error: 'Failed to create order.' }, { status: 500 });
    }

    // Insert order items
    const orderItems = items.map((item: any) => {
      const variant = item.variantId
        ? item.product.variants?.find((v: any) => v.id === item.variantId)
        : null;

      const unitPrice = variant
        ? (variant.special_price ?? variant.price)
        : (item.product.special_price ?? item.product.price);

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

    if (itemsError) {
      console.error('[Checkout] Failed to create order items:', itemsError);
      // Not failing the request, but we should log it.
    } else {
      // Order items saved successfully — take the ordered quantities off stock.
      await adjustStockForOrderItems(
        adminClient,
        orderItems.map((oi: any) => ({
          product_id: oi.product_id,
          variant_id: oi.variant_id,
          quantity: oi.quantity,
        })),
        -1,
      );
    }

    if (paymentMethod === 'cod') {
      // ── Book COD delivery with PostEx (if Auto-Book is enabled) ─────────────
      const { getAutoBookPostExSetting } = await import('@/app/admin/actions');
      const autoBookEnabled = await getAutoBookPostExSetting();

      let trackingNumber: string | null = null;

      if (autoBookEnabled) {
        const orderDetail = items.map((i: any) => `${i.product?.name || 'Item'} (x${i.quantity})`).join(', ');
        const totalItemsCount = items.reduce((sum: number, i: any) => sum + (i.quantity || 1), 0);

        const postexRes = await createPostExOrder({
          orderRefNumber: orderId,
          customerName: formData.name,
          customerPhone: phone,
          deliveryAddress: formData.address,
          cityName: formData.city,
          invoicePayment: amount, // Amount to collect on delivery for COD
          itemsCount: totalItemsCount,
          orderDetail: orderDetail,
          transactionNotes: formData.notes || '',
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
      return NextResponse.json(
        { error: 'Failed to get payment token. Please try again.' },
        { status: 502 },
      );
    }

    const { access_token } = await tokenRes.json();

    // ── Step 2: Submit transaction ─────────────────────────────────────────────
    const baseUrl = process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.NEXT_PUBLIC_VERCEL_PROJECT_PRODUCTION_URL}`
      : 'http://localhost:3000';

    const body = new URLSearchParams({
      MERCHANT_ID: process.env.RG_MERCHANT_ID!,
      MERCHANT_NAME: 'Ladies Charm',
      TXNAMT: String(amount),
      CURRENCY_CODE: 'PKR',
      CUSTOMER_MOBILE_NO: phone,
      CUSTOMER_EMAIL_ADDRESS: email || 'noemail@example.com',
      BASKET_ID: orderId,
      SUCCESS_URL: `${baseUrl}/order/success?order_id=${orderId}`,
      FAILURE_URL: `${baseUrl}/payment/failure?order_id=${orderId}`,
      CHECKOUT_URL: `${baseUrl}/checkout`,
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
      return NextResponse.json(
        { error: 'Payment gateway did not return a checkout URL.' },
        { status: 502 },
      );
    }

    return NextResponse.json({ redirectUrl });
  } catch (err) {
    console.error('[RapidGateway] Unexpected error:', err);
    return NextResponse.json(
      { error: 'An unexpected error occurred. Please try again.' },
      { status: 500 },
    );
  }
}
