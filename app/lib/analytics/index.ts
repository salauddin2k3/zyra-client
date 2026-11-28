import { pushToDataLayer } from './gtm';
import { TRACKING_CONFIG } from './config';
import { GA4Item, GA4EcommercePayload, TrackOrderPayload } from './types';
import { trackMetaEvent } from './metaPixel';
import { sendClientCapiEvent, generateEventId } from './capi';

export * from './types';
export * from './config';
export * from './gtm';
export * from './metaPixel';
export * from './capi';

/**
 * Track client-side page views on navigation.
 * Dispatched to GTM dataLayer and Meta CAPI with matching event_id for deduplication.
 */
export function trackPageView(url: string, title?: string, customEventId?: string): void {
  if (typeof window === 'undefined') return;

  const eventId = customEventId || generateEventId('pv');
  const pageTitle = title || document.title;
  pushToDataLayer('page_view', undefined, {
    page_path: url,
    page_title: pageTitle,
    page_location: window.location.href,
    event_id: eventId,
    eventID: eventId,
  });

  // Meta Pixel & Server CAPI are handled via GTM + Stape dataLayer mapping
  // Direct fbq / CAPI calls disabled to eliminate duplicate event tracking
  // trackMetaEvent('PageView', undefined, eventId);
  // sendClientCapiEvent({
  //   eventName: 'PageView',
  //   eventId,
  //   eventSourceUrl: window.location.href,
  // });
}

/**
 * Track viewing a single product detail page (ViewContent).
 */
export function trackViewItem(
  product: {
    id: string;
    name: string;
    price: number;
    category?: string;
    sku?: string;
    variant?: string;
  },
  customEventId?: string,
): void {
  const eventId = customEventId || generateEventId('vc');
  const item: GA4Item = {
    item_id: product.id,
    item_name: product.name,
    price: Number(product.price) || 0,
    quantity: 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: product.category || 'General',
    item_variant: product.variant,
  };

  const ecommerce: GA4EcommercePayload = {
    currency: TRACKING_CONFIG.currency,
    value: item.price,
    items: [item],
  };

  pushToDataLayer('view_item', ecommerce, { event_id: eventId, eventID: eventId });

  // Meta ViewContent is handled via GTM + Stape dataLayer mapping
  // Direct fbq / CAPI calls disabled to eliminate duplicate event tracking
  // trackMetaEvent('ViewContent', { ... }, eventId);
  // sendClientCapiEvent({ eventName: 'ViewContent', ... });
}

/**
 * Track viewing a list of products (category, all products, or search results).
 */
export function trackViewItemList(
  items: Array<{ id: string; name: string; price: number; category?: string; variant?: string }>,
  listName = 'Product List',
  listId = 'product_list',
): void {
  if (!items || items.length === 0) return;

  const gaItems: GA4Item[] = items.map((p, index) => ({
    item_id: p.id,
    item_name: p.name,
    price: Number(p.price) || 0,
    quantity: 1,
    index: index + 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: p.category || 'General',
    item_variant: p.variant,
    item_list_id: listId,
    item_list_name: listName,
  }));

  pushToDataLayer('view_item_list', {
    currency: TRACKING_CONFIG.currency,
    item_list_id: listId,
    item_list_name: listName,
    items: gaItems,
  });
}

/**
 * Track selecting/clicking an item from a list.
 */
export function trackSelectItem(
  product: { id: string; name: string; price: number; category?: string; variant?: string },
  listName = 'Product List',
  listId = 'product_list',
  index = 1,
): void {
  const gaItem: GA4Item = {
    item_id: product.id,
    item_name: product.name,
    price: Number(product.price) || 0,
    quantity: 1,
    index,
    item_brand: TRACKING_CONFIG.brand,
    item_category: product.category || 'General',
    item_variant: product.variant,
    item_list_id: listId,
    item_list_name: listName,
  };

  pushToDataLayer('select_item', {
    currency: TRACKING_CONFIG.currency,
    item_list_id: listId,
    item_list_name: listName,
    items: [gaItem],
  });
}

/**
 * Track adding items to the shopping cart (AddToCart).
 */
export function trackAddToCart(
  itemsOrItem:
    | { id: string; name: string; price: number; quantity: number; category?: string; variant?: string }
    | Array<{ id: string; name: string; price: number; quantity: number; category?: string; variant?: string }>,
  customEventId?: string,
): void {
  const rawItems = Array.isArray(itemsOrItem) ? itemsOrItem : [itemsOrItem];
  if (rawItems.length === 0) return;

  const eventId = customEventId || generateEventId('atc');

  const gaItems: GA4Item[] = rawItems.map((i) => ({
    item_id: i.id,
    item_name: i.name,
    price: Number(i.price) || 0,
    quantity: Number(i.quantity) || 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: i.category || 'General',
    item_variant: i.variant,
  }));

  const totalValue = gaItems.reduce((acc, i) => acc + i.price * i.quantity, 0);

  pushToDataLayer(
    'add_to_cart',
    {
      currency: TRACKING_CONFIG.currency,
      value: totalValue,
      items: gaItems,
    },
    { event_id: eventId, eventID: eventId },
  );

  // Meta AddToCart is handled via GTM + Stape dataLayer mapping
  // Direct fbq / CAPI calls disabled to eliminate duplicate event tracking
  // trackMetaEvent('AddToCart', { ... }, eventId);
  // sendClientCapiEvent({ eventName: 'AddToCart', ... });
}

/**
 * Track removing an item from the cart.
 */
export function trackRemoveFromCart(
  item: {
    id: string;
    name: string;
    price: number;
    quantity: number;
    category?: string;
    variant?: string;
  },
  eventId?: string,
): void {
  const gaItem: GA4Item = {
    item_id: item.id,
    item_name: item.name,
    price: Number(item.price) || 0,
    quantity: Number(item.quantity) || 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: item.category || 'General',
    item_variant: item.variant,
  };

  pushToDataLayer(
    'remove_from_cart',
    {
      currency: TRACKING_CONFIG.currency,
      value: gaItem.price * gaItem.quantity,
      items: [gaItem],
    },
    eventId ? { event_id: eventId } : undefined,
  );
}

/**
 * Track viewing the shopping cart.
 */
export function trackViewCart(
  items: Array<{ id: string; name: string; price: number; quantity: number; category?: string; variant?: string }>,
  subtotal: number,
  eventId?: string,
): void {
  const gaItems: GA4Item[] = items.map((i) => ({
    item_id: i.id,
    item_name: i.name,
    price: Number(i.price) || 0,
    quantity: Number(i.quantity) || 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: i.category || 'General',
    item_variant: i.variant,
  }));

  pushToDataLayer(
    'view_cart',
    {
      currency: TRACKING_CONFIG.currency,
      value: Number(subtotal) || 0,
      items: gaItems,
    },
    eventId ? { event_id: eventId } : undefined,
  );
}

/**
 * Track initiating the checkout step (InitiateCheckout).
 */
export function trackBeginCheckout(
  items: Array<{ id: string; name: string; price: number; quantity: number; category?: string; variant?: string }>,
  total: number,
  customEventId?: string,
): void {
  const eventId = customEventId || generateEventId('ic');
  const gaItems: GA4Item[] = items.map((i) => ({
    item_id: i.id,
    item_name: i.name,
    price: Number(i.price) || 0,
    quantity: Number(i.quantity) || 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: i.category || 'General',
    item_variant: i.variant,
  }));

  const value = Number(total) || 0;

  pushToDataLayer(
    'begin_checkout',
    {
      currency: TRACKING_CONFIG.currency,
      value,
      items: gaItems,
    },
    { event_id: eventId, eventID: eventId },
  );

  // Meta InitiateCheckout is handled via GTM + Stape dataLayer mapping
  // Direct fbq / CAPI calls disabled to eliminate duplicate event tracking
  // trackMetaEvent('InitiateCheckout', { ... }, eventId);
  // sendClientCapiEvent({ eventName: 'InitiateCheckout', ... });
}

/**
 * Track selecting or adding shipping information.
 */
export function trackAddShippingInfo(
  items: Array<{ id: string; name: string; price: number; quantity: number; category?: string; variant?: string }>,
  total: number,
  shippingTier: string,
  eventId?: string,
): void {
  const gaItems: GA4Item[] = items.map((i) => ({
    item_id: i.id,
    item_name: i.name,
    price: Number(i.price) || 0,
    quantity: Number(i.quantity) || 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: i.category || 'General',
    item_variant: i.variant,
  }));

  pushToDataLayer(
    'add_shipping_info',
    {
      currency: TRACKING_CONFIG.currency,
      value: Number(total) || 0,
      shipping_tier: shippingTier,
      items: gaItems,
    },
    eventId ? { event_id: eventId } : undefined,
  );
}

/**
 * Track payment step / selection.
 */
export function trackAddPaymentInfo(
  items: Array<{ id: string; name: string; price: number; quantity: number; category?: string; variant?: string }>,
  total: number,
  paymentType = 'COD',
  eventId?: string,
): void {
  const gaItems: GA4Item[] = items.map((i) => ({
    item_id: i.id,
    item_name: i.name,
    price: Number(i.price) || 0,
    quantity: Number(i.quantity) || 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: i.category || 'General',
    item_variant: i.variant,
  }));

  const value = Number(total) || 0;

  pushToDataLayer(
    'add_payment_info',
    {
      currency: TRACKING_CONFIG.currency,
      value,
      payment_type: paymentType,
      items: gaItems,
    },
    eventId ? { event_id: eventId } : undefined,
  );
}

/**
 * Track successful order purchase with strict duplicate-firing protection.
 * Pushes standard GA4 ecommerce payload and includes event_id for Meta CAPI deduplication.
 * Returns true if the event was fired, false if it was suppressed as a duplicate.
 */
export function trackPurchase(order: TrackOrderPayload, customEventId?: string): boolean {
  if (typeof window === 'undefined') return false;
  if (!order || !order.orderNumber) return false;

  const storageKey = `ecomm_tracked_purchase_${order.orderNumber}`;
  try {
    if (localStorage.getItem(storageKey)) {
      // Order already tracked — prevent duplicate purchase events on page refresh or back navigation
      return false;
    }
  } catch {
    // If localStorage is unavailable, proceed safely
  }

  const gaItems: GA4Item[] = order.items.map((i) => ({
    item_id: i.productId,
    item_name: i.productName,
    price: Number(i.unitPrice) || 0,
    quantity: Number(i.quantity) || 1,
    item_brand: TRACKING_CONFIG.brand,
    item_category: i.category || 'General',
    item_variant: i.variantName,
  }));

  const totalValue = Number(order.total) || 0;
  const eventId = customEventId || order.orderNumber;

  // GA4 / GTM DataLayer E-commerce Purchase Event with CAPI deduplication event_id
  pushToDataLayer(
    'purchase',
    {
      transaction_id: order.orderNumber,
      value: totalValue,
      currency: TRACKING_CONFIG.currency,
      shipping: Number(order.deliveryCharge) || 0,
      items: gaItems,
    },
    {
      event_id: eventId,
      eventID: eventId,
    },
  );

  // Meta Purchase is handled via GTM + Stape dataLayer mapping
  // Direct fbq / CAPI calls disabled to eliminate duplicate event tracking
  // trackMetaEvent('Purchase', { ... }, eventId);
  // sendClientCapiEvent({ eventName: 'Purchase', ... });

  // Mark order as tracked in localStorage
  try {
    localStorage.setItem(storageKey, new Date().toISOString());
  } catch {
    // Fail silently if localStorage full
  }

  return true;
}

/**
 * Track site search event.
 */
export function trackSearch(searchTerm: string, eventId?: string): void {
  if (!searchTerm || !searchTerm.trim()) return;

  pushToDataLayer(
    'search',
    undefined,
    {
      search_term: searchTerm.trim(),
      ...(eventId ? { event_id: eventId } : {}),
    },
  );
}
