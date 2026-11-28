/**
 * Client-side Meta Conversions API (CAPI) Dispatcher
 *
 * Facilitates dual-tracking (Browser Pixel + Server CAPI) with deduplication:
 * - Reads _fbp and _fbc cookies
 * - Auto-detects fbclid from URL if _fbc cookie is not yet set
 * - Sends non-blocking POST to /api/capi/event with shared event_id
 */

export function getCookie(name: string): string | undefined {
  if (typeof document === 'undefined') return undefined;
  const match = document.cookie.match(new RegExp('(^|;\\s*)(' + name + ')=([^;]*)'));
  return match ? decodeURIComponent(match[3]) : undefined;
}

export function getFbp(): string | undefined {
  return getCookie('_fbp');
}

export function getFbc(): string | undefined {
  const existing = getCookie('_fbc');
  if (existing) return existing;

  // If _fbc is not yet set but fbclid is present in query parameters, format according to Meta specs:
  // fb.1.{creation_time}.{fbclid}
  if (typeof window !== 'undefined' && window.location.search) {
    try {
      const urlParams = new URLSearchParams(window.location.search);
      const fbclid = urlParams.get('fbclid');
      if (fbclid) {
        return `fb.1.${Date.now()}.${fbclid}`;
      }
    } catch {
      // Ignore URL parsing errors
    }
  }
  return undefined;
}

export function generateEventId(prefix = 'evt'): string {
  const ts = Date.now();
  const rand = Math.random().toString(36).substring(2, 8);
  return `${prefix}_${ts}_${rand}`;
}

export interface ClientCapiPayload {
  eventName: 'PageView' | 'ViewContent' | 'AddToCart' | 'InitiateCheckout' | 'AddPaymentInfo' | 'Purchase' | 'Search';
  eventId: string;
  eventSourceUrl?: string;
  userData?: {
    email?: string;
    phone?: string;
    name?: string;
    fbp?: string;
    fbc?: string;
  };
  customData?: {
    currency?: string;
    value?: number;
    content_ids?: string[];
    content_name?: string;
    content_category?: string;
    content_type?: 'product' | 'product_group';
    contents?: Array<{
      id: string;
      quantity: number;
      item_price?: number;
      title?: string;
    }>;
  };
}

/**
 * Dispatch an event to the backend CAPI proxy endpoint.
 * Fire-and-forget: never blocks UI or throws errors.
 */
export async function sendClientCapiEvent(payload: ClientCapiPayload): Promise<void> {
  if (typeof window === 'undefined') return;

  try {
    const fbp = payload.userData?.fbp || getFbp();
    const fbc = payload.userData?.fbc || getFbc();
    const eventSourceUrl = payload.eventSourceUrl || window.location.href;

    const body = {
      ...payload,
      eventSourceUrl,
      userData: {
        ...(payload.userData || {}),
        fbp,
        fbc,
      },
    };

    const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
    const endpoint = `${apiBase}/api/capi/event`;

    // Use sendBeacon if available for PageView / unload reliability, else fetch
    if (typeof navigator !== 'undefined' && typeof navigator.sendBeacon === 'function' && payload.eventName === 'PageView') {
      const blob = new Blob([JSON.stringify(body)], { type: 'application/json' });
      navigator.sendBeacon(endpoint, blob);
      return;
    }

    fetch(endpoint, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      credentials: 'include',
      body: JSON.stringify(body),
    }).catch(() => {
      // Non-blocking logger
    });
  } catch {
    // Fail silently on adblocker or network issues
  }
}

