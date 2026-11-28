export const TRACKING_CONFIG = {
  gtmId: process.env.NEXT_PUBLIC_GTM_ID || 'GTM-DEMO000',
  ga4Id: process.env.NEXT_PUBLIC_GA4_ID || 'G-DEMO000',
  /**
   * @deprecated Direct Meta Pixel initialization is disabled. All pixel events are managed via Google Tag Manager (GTM).
   */
  metaPixelId: process.env.NEXT_PUBLIC_META_PIXEL_ID || '000000000000000',
  currency: 'BDT',
  brand: 'Zyra Demo Store',
};
