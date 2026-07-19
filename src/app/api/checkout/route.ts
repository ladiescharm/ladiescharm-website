import { NextRequest, NextResponse } from 'next/server';

export async function POST(req: NextRequest) {
  try {
    const { amount, phone, email, orderId } = await req.json();

    // ── Step 1: Get Bearer token ───────────────────────────────────────────────
    const creds = Buffer
      .from(`${process.env.RG_MERCHANT_ID}:${process.env.RG_CLIENT_SECRET}`)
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
    const baseUrl = process.env.BASE_URL ?? 'http://localhost:3000';

    const body = new URLSearchParams({
      MERCHANT_ID:            process.env.RG_MERCHANT_ID!,
      MERCHANT_NAME:          'Ladies Charm',
      TXNAMT:                 String(amount),
      CURRENCY_CODE:          'PKR',
      CUSTOMER_MOBILE_NO:     phone,
      CUSTOMER_EMAIL_ADDRESS: email || 'noemail@example.com',
      BASKET_ID:              orderId,
      SUCCESS_URL:            `${baseUrl}/payment/success`,
      FAILURE_URL:            `${baseUrl}/payment/failure`,
      CHECKOUT_URL:           `${baseUrl}/checkout`,
      VERSION:                '1.0.0',
      PROCCODE:               '0',
    });

    const payRes = await fetch(
      'https://secure.rapid-gateway.com/rapid/process-transaction',
      {
        method: 'POST',
        headers: {
          Authorization:   `Bearer ${access_token}`,
          'Content-Type':  'application/x-www-form-urlencoded',
          'X-Environment': 'TEST',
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
