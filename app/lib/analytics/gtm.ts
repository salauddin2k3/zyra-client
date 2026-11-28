import { GA4EcommercePayload } from './types';

/**
 * Push an event safely to Google Tag Manager dataLayer.
 * Following GA4 recommendations: if ecommerce data is present,
 * clear the previous ecommerce object before pushing the new event.
 */
export function pushToDataLayer(event: string, ecommerceData?: GA4EcommercePayload, additionalParams?: Record<string, unknown>): void {
  if (typeof window === 'undefined') return;

  window.dataLayer = window.dataLayer || [];

  if (ecommerceData) {
    // Clear the previous ecommerce object to prevent parameter leakage
    window.dataLayer.push({ ecommerce: null });
    window.dataLayer.push({
      event,
      ecommerce: ecommerceData,
      ...(additionalParams || {}),
    });
  } else {
    window.dataLayer.push({
      event,
      ...(additionalParams || {}),
    });
  }
}

