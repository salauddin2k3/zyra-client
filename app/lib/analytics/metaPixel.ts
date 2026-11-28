import { MetaCustomData } from './types';

/**
 * Push an event safely to Meta Pixel (fbq) if present in window.
 * Ensures eventID is passed for deduplication with Server-Side CAPI.
 */
export function trackMetaEvent(
  eventName: 'PageView' | 'ViewContent' | 'Search' | 'AddToCart' | 'InitiateCheckout' | 'AddPaymentInfo' | 'Purchase' | string,
  data?: MetaCustomData,
  eventId?: string,
): void {
  if (typeof window === 'undefined') return;

  if (typeof window.fbq === 'function') {
    try {
      if (eventId) {
        window.fbq('track', eventName, data || {}, { eventID: eventId });
      } else if (data) {
        window.fbq('track', eventName, data);
      } else {
        window.fbq('track', eventName);
      }
    } catch {
      // Ignore errors if adblocker blocks fbq
    }
  }
}
