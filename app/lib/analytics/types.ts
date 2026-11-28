export interface GA4Item {
  item_id: string;
  item_name: string;
  affiliation?: string;
  coupon?: string;
  discount?: number;
  index?: number;
  item_brand?: string;
  item_category?: string;
  item_category2?: string;
  item_list_id?: string;
  item_list_name?: string;
  item_variant?: string;
  price: number;
  quantity: number;
}

export interface GA4EcommercePayload {
  currency: string;
  value?: number;
  items: GA4Item[];
  transaction_id?: string;
  coupon?: string;
  shipping?: number;
  tax?: number;
  item_list_id?: string;
  item_list_name?: string;
  shipping_tier?: string;
  payment_type?: string;
}

export interface MetaCustomData {
  content_category?: string;
  content_ids?: string[];
  content_name?: string;
  content_type?: 'product' | 'product_group';
  contents?: Array<{
    id: string;
    quantity: number;
    item_price?: number;
  }>;
  currency?: string;
  num_items?: number;
  order_id?: string;
  predicted_ltv?: number;
  search_string?: string;
  status?: boolean;
  value?: number;
  [key: string]: unknown;
}

export interface TrackOrderPayload {
  orderNumber: string;
  trackingCode?: string;
  total: number;
  subtotal?: number;
  deliveryCharge?: number;
  customerName?: string;
  customerPhone?: string;
  customerEmail?: string;
  items: Array<{
    productId: string;
    productName: string;
    sku?: string;
    unitPrice: number;
    quantity: number;
    variantName?: string;
    category?: string;
  }>;
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[];
    fbq?: ((...args: unknown[]) => void) & {
      callMethod?: (...args: unknown[]) => void;
      queue?: unknown[];
      loaded?: boolean;
      version?: string;
    };
    _fbq?: unknown;
  }
}

