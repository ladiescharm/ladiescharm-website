/**
 * PostEx Courier Integration Utility
 * Based on Merchant API Integration Guide (docs/postex.md)
 */

export interface PostExCreateOrderParams {
  orderRefNumber: string;
  customerName: string;
  customerPhone: string;
  deliveryAddress: string;
  cityName: string;
  invoicePayment: number; // For COD: total amount to collect. For Prepaid: 0.
  itemsCount: number;
  orderDetail: string;
  orderType?: 'Normal' | 'Reversed' | 'Replacement';
  transactionNotes?: string;
  pickupAddressCode?: string;
}

/**
 * Generates the official PostEx parcel tracking link.
 */
export function getPostExTrackingUrl(trackingNumber: string): string {
  if (!trackingNumber) return '#';
  return `https://postextracking.pk/track/${encodeURIComponent(trackingNumber.trim())}`;
}

export interface PostExCreateOrderResponse {
  success: boolean;
  trackingNumber?: string;
  orderStatus?: string;
  orderDate?: string;
  error?: string;
  statusCode?: string;
}

export interface PostExTrackingHistoryItem {
  transactionStatusMessage: string;
  transactionStatusMessageCode: string;
}

export interface PostExTrackingResponse {
  success: boolean;
  trackingNumber?: string;
  orderStatus?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  cityName?: string;
  invoicePayment?: number;
  statusHistory?: PostExTrackingHistoryItem[];
  error?: string;
}

/** Live courier status straight from PostEx's track-order API. Used by the
 * admin orders "Track" button — inbound webhook updates remain the source of
 * truth for order.postex_status. */
export async function trackPostExOrder(trackingNumber: string): Promise<PostExTrackingResponse> {
  const token = getApiToken();

  if (!token) {
    return {
      success: false,
      error: 'POSTEX_API_TOKEN is not configured.',
    };
  }

  try {
    const res = await fetch(`${POSTEX_BASE_URL}/order/v1/track-order/${encodeURIComponent(trackingNumber)}`, {
      method: 'GET',
      headers: {
        'token': token,
      },
    });

    const data = await res.json();

    if (!res.ok || (data.statusCode && data.statusCode !== '200')) {
      return {
        success: false,
        error: data.statusMessage || 'Failed to fetch PostEx tracking status.',
      };
    }

    const dist = data.dist || {};
    return {
      success: true,
      trackingNumber: dist.trackingNumber || trackingNumber,
      orderStatus: dist.transactionStatus,
      customerName: dist.customerName,
      customerPhone: dist.customerPhone,
      deliveryAddress: dist.deliveryAddress,
      cityName: dist.cityName,
      invoicePayment: dist.invoicePayment,
      statusHistory: dist.transactionStatusHistory || [],
    };
  } catch (err) {
    console.error('[PostEx] Unexpected error calling track-order:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Network failure contacting PostEx API',
    };
  }
}

export interface PostExOrderListItem {
  trackingNumber: string;
  orderRefNumber?: string;
  transactionStatus?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  cityName?: string;
  invoicePayment?: number;
}

interface PostExOrderItemResponse {
  trackingNumber?: string;
  orderRefNumber?: string;
  transactionStatus?: string;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  cityName?: string;
  invoicePayment?: number;
}

interface PostExOrderItem {
  trackingNumber?: string;
  trackingResponse?: PostExOrderItemResponse;
}

const POSTEX_BASE_URL = 'https://api.postex.pk/services/integration/api';

function getApiToken(): string | null {
  return process.env.POSTEX_API_TOKEN || null;
}

/**
 * Creates a new order in PostEx courier system.
 * 
 * - For COD orders: invoicePayment should be the total order amount to collect on delivery.
 * - For Paid/Prepaid orders: invoicePayment MUST be 0 since payment was already received.
 * - For Returns: orderType should be 'Reversed'.
 */
export async function createPostExOrder(params: PostExCreateOrderParams): Promise<PostExCreateOrderResponse> {
  const token = getApiToken();

  if (!token) {
    console.warn('[PostEx] POSTEX_API_TOKEN environment variable is not configured.');
    return {
      success: false,
      error: 'POSTEX_API_TOKEN is not configured in environment variables.',
    };
  }

  // Format phone number to standard format e.g. 03xxxxxxxxx if required
  let formattedPhone = params.customerPhone.replace(/[\s\-\+]/g, '');
  if (formattedPhone.startsWith('92')) {
    formattedPhone = '0' + formattedPhone.slice(2);
  }

  const pickupAddressCode = params.pickupAddressCode || process.env.POSTEX_PICKUP_ADDRESS_CODE || undefined;

  const payload = {
    cityName: params.cityName,
    customerName: params.customerName,
    customerPhone: formattedPhone,
    deliveryAddress: params.deliveryAddress,
    invoiceDivision: 0,
    invoicePayment: Math.max(0, Math.round(params.invoicePayment)),
    items: Math.max(1, params.itemsCount),
    orderDetail: params.orderDetail || `Order ${params.orderRefNumber}`,
    orderRefNumber: params.orderRefNumber,
    orderType: params.orderType || 'Normal',
    transactionNotes: params.transactionNotes || '',
    ...(pickupAddressCode ? { pickupAddressCode } : {}),
  };

  try {
    const res = await fetch(`${POSTEX_BASE_URL}/order/v3/create-order`, {
      method: 'POST',
      headers: {
        'token': token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });

    const data = await res.json();

    if (!res.ok || (data.statusCode && data.statusCode !== '200')) {
      console.error('[PostEx] Order creation failed:', data);
      return {
        success: false,
        statusCode: data.statusCode || String(res.status),
        error: data.statusMessage || 'PostEx API order creation failed',
      };
    }

    const dist = data.dist || {};
    return {
      success: true,
      trackingNumber: dist.trackingNumber,
      orderStatus: dist.orderStatus || 'UnBooked',
      orderDate: dist.orderDate,
      statusCode: data.statusCode,
    };
  } catch (err) {
    console.error('[PostEx] Unexpected error calling create-order:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Network failure contacting PostEx API',
    };
  }
}

/**
 * Tracks a parcel order using PostEx Order Tracking API
 */

export async function getAllPostExOrders(
  orderStatusId: number = 0,
  startDate?: string,
  endDate?: string
): Promise<PostExOrderListItem[]> {
  const token = getApiToken();

  if (!token) {
    console.warn('[PostEx] POSTEX_API_TOKEN is missing for get-all-order.');
    return [];
  }

  const end = endDate || new Date().toISOString().slice(0, 10);
  const start =
    startDate ||
    new Date(Date.now() - 30 * 24 * 60 * 60 * 1000).toISOString().slice(0, 10);

  const query = new URLSearchParams({
    orderStatusId: String(orderStatusId),
    startDate: start,
    endDate: end,
  });

  try {
    const res = await fetch(`${POSTEX_BASE_URL}/order/v1/get-all-order?${query.toString()}`, {
      method: 'GET',
      headers: {
        'token': token,
        'Content-Type': 'application/json',
      },
    });

    const data = await res.json();

    if (!res.ok || !data.dist || !Array.isArray(data.dist)) {
      console.warn('[PostEx] get-all-order did not return expected array:', data);
      return [];
    }

    return data.dist.map((item: PostExOrderItem) => {
      const resp: PostExOrderItemResponse = item.trackingResponse || (item as PostExOrderItemResponse);
      return {
        trackingNumber: item.trackingNumber || resp.trackingNumber,
        orderRefNumber: resp.orderRefNumber,
        transactionStatus: resp.transactionStatus,
        customerName: resp.customerName,
        customerPhone: resp.customerPhone,
        deliveryAddress: resp.deliveryAddress,
        cityName: resp.cityName,
        invoicePayment: resp.invoicePayment,
      };
    }).filter((i: PostExOrderListItem) => Boolean(i.trackingNumber));
  } catch (err) {
    console.error('[PostEx] Failed calling get-all-order:', err);
    return [];
  }
}

/**
 * Get operational cities from PostEx API.
 *
 * NOTE: the ?operationalCityType=... query filter is skipped intentionally —
 * the confirmed-working request against this endpoint omits it, and the
 * documented response already includes isPickupCity/isDeliveryCity booleans
 * per city, so we fetch everything and filter locally instead of relying on
 * a server-side filter param that may not behave as documented.
 */
export async function getPostExOperationalCities(type: 'Pickup' | 'Delivery' = 'Delivery') {
  const token = getApiToken();
  if (!token) return [];

  try {
    const res = await fetch(`${POSTEX_BASE_URL}/order/v2/get-operational-city`, {
      headers: { token },
    });
    const data = await res.json();

    if (!res.ok || !data.dist || !Array.isArray(data.dist)) {
      console.warn('[PostEx] get-operational-city did not return expected array:', data);
      return [];
    }

    const flagKey = type === 'Pickup' ? 'isPickupCity' : 'isDeliveryCity';
    return data.dist.filter((c: Record<string, unknown>) => {
      const val = c[flagKey];
      return val === true || val === 'true';
    });
  } catch (err) {
    console.error('[PostEx] Failed to fetch operational cities:', err);
  }
  return [];
}

/**
 * Cancels a booked parcel in PostEx system using PUT /order/v1/cancel-order
 */
export async function cancelPostExOrder(trackingNumber: string): Promise<{ success: boolean; statusCode?: string; error?: string }> {
  const token = getApiToken();

  if (!token) {
    return {
      success: false,
      error: 'POSTEX_API_TOKEN is not configured.',
    };
  }

  try {
    const res = await fetch(`${POSTEX_BASE_URL}/order/v1/cancel-order`, {
      method: 'PUT',
      headers: {
        'token': token,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ trackingNumber }),
    });

    const data = await res.json();

    if (!res.ok || (data.statusCode && data.statusCode !== '200')) {
      return {
        success: false,
        statusCode: data.statusCode || String(res.status),
        error: data.statusMessage || 'Failed to cancel PostEx order.',
      };
    }

    return {
      success: true,
      statusCode: data.statusCode || '200',
    };
  } catch (err) {
    console.error('[PostEx] Unexpected error calling cancel-order:', err);
    return {
      success: false,
      error: err instanceof Error ? err.message : 'Network failure calling PostEx API',
    };
  }
}

/** PostEx generates one Airway Bill PDF per request for up to 10 tracking numbers. */
export const POSTEX_MAX_AWB_TRACKING_NUMBERS = 10;

/**
 * Fetches the printable Airway Bill PDF for one or more booked PostEx orders
 * using GET /order/v1/get-invoice?trackingNumbers=...
 */
export async function getPostExAirwayBillPdf(
  trackingNumbers: string[]
): Promise<{ ok: boolean; pdf?: ArrayBuffer; error?: string }> {
  const token = getApiToken();

  if (!token) {
    return { ok: false, error: 'POSTEX_API_TOKEN is not configured.' };
  }

  const cleaned = trackingNumbers.map((t) => t.trim()).filter(Boolean);

  if (cleaned.length === 0) {
    return { ok: false, error: 'At least one tracking number is required.' };
  }

  if (cleaned.length > POSTEX_MAX_AWB_TRACKING_NUMBERS) {
    return { ok: false, error: `PostEx generates airway bills for a maximum of ${POSTEX_MAX_AWB_TRACKING_NUMBERS} tracking numbers at a time.` };
  }

  try {
    const query = cleaned.map(encodeURIComponent).join(',');
    const res = await fetch(`${POSTEX_BASE_URL}/order/v1/get-invoice?trackingNumbers=${query}`, {
      method: 'GET',
      headers: { token },
    });

    const contentType = res.headers.get('content-type') || '';

    if (!res.ok || !contentType.includes('pdf')) {
      const errBody = await res.text().catch(() => '');
      console.error('[PostEx] get-invoice did not return a PDF:', res.status, errBody);
      return {
        ok: false,
        error: 'PostEx could not generate the airway bill (check that every order is booked and the tracking numbers are correct).',
      };
    }

    const pdf = await res.arrayBuffer();
    return { ok: true, pdf };
  } catch (err) {
    console.error('[PostEx] Unexpected error calling get-invoice:', err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Network failure calling PostEx API',
    };
  }
}
