import type { Metadata } from 'next';

export const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000'
).replace(/\/+$/, '');

export const API_BASE = (
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:5000'
).replace(/\/+$/, '');

/**
 * Ensures an image URL is absolute and crawler-friendly (HTTPS for WhatsApp, Facebook, Messenger, etc.)
 */
export function toAbsoluteImageUrl(url: string | null | undefined): string {
  if (!url || typeof url !== 'string') {
    return `${SITE_URL}/logo2.png`;
  }
  let trimmed = url.trim().replace(/\\/g, '/');
  if (!trimmed || trimmed.startsWith('data:') || trimmed.startsWith('blob:')) {
    return `${SITE_URL}/logo2.png`;
  }

  // If URL contains localhost or 127.0.0.1, strip the origin so we attach public SITE_URL
  if (trimmed.includes('localhost') || trimmed.includes('127.0.0.1')) {
    trimmed = trimmed.replace(/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?/, '');
  }

  // Already an external HTTPS/HTTP URL (e.g. Cloudinary, Imgur, S3, CDN)
  if (trimmed.startsWith('https://') || trimmed.startsWith('http://')) {
    return trimmed;
  }

  // Ensure leading slash
  if (!trimmed.startsWith('/')) {
    trimmed = `/${trimmed}`;
  }

  // Public URL served by Next.js via rewrites (/uploads/* or /storage/*) or public folder
  return `${SITE_URL}${trimmed}`;
}

/**
 * Strips HTML and markdown, collapsing whitespace to produce clean snippets for social descriptions
 */
export function cleanDescription(
  text: string | null | undefined,
  fallback = 'Shop the best products online with cash on delivery at Zyra Demo Store. Fast shipping across Bangladesh.',
): string {
  if (!text || typeof text !== 'string') return fallback;
  const cleaned = text
    .replace(/<[^>]*>/g, ' ')
    .replace(/[#*`_~>[\]]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return fallback;
  return cleaned.length > 180 ? `${cleaned.slice(0, 177)}...` : cleaned;
}

/**
 * Safely fetches JSON with short timeout and Next.js revalidation cache
 */
async function safeFetchJson<T>(url: string, timeoutMs = 3000): Promise<T | null> {
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    const res = await fetch(url, {
      signal: controller.signal,
      headers: {
        Origin: SITE_URL,
      },
      cache: 'no-store',
    });
    clearTimeout(timer);
    if (!res.ok) return null;
    return (await res.json()) as T;
  } catch {
    return null;
  }
}

interface ProductPayload {
  name: string;
  shortDescription?: string | null;
  fullDescription?: string | null;
  regularPrice?: number | string;
  finalPrice?: number | string;
  discountEnabled?: boolean;
  discountPercent?: number;
  images?: Array<{ url: string; altText?: string | null }>;
}

export async function generateProductMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const fallbackMeta: Metadata = {
    title: 'পণ্য | Zyra Demo Store',
    description: 'Shop the best products online with cash on delivery at Zyra Demo Store.',
    openGraph: {
      title: 'Zyra Demo Store | Shop Online in Bangladesh',
      description: 'Shop the best products online with cash on delivery. Fast shipping across Bangladesh.',
      url: `${SITE_URL}/`,
      siteName: 'Zyra Demo Store',
      locale: 'bn_BD',
      type: 'website',
      images: [{ url: `${SITE_URL}/logo2.png`, width: 1200, height: 630, alt: 'Zyra Demo Store' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'Zyra Demo Store | Shop Online in Bangladesh',
      description: 'Shop the best products online with cash on delivery.',
      images: [`${SITE_URL}/logo2.png`],
    },
  };

  try {
    const { slug } = await params;
    let cleanSlug = slug;
    try {
      cleanSlug = decodeURIComponent(slug).trim();
    } catch {
      cleanSlug = slug?.trim() || '';
    }
    const product = await safeFetchJson<ProductPayload>(
      `${API_BASE}/api/products/${encodeURIComponent(cleanSlug)}`,
    );

    if (!product) {
      return {
        ...fallbackMeta,
        alternates: { canonical: `${SITE_URL}/product/${encodeURIComponent(cleanSlug)}` },
        openGraph: { ...fallbackMeta.openGraph, url: `${SITE_URL}/product/${encodeURIComponent(cleanSlug)}` },
      };
    }

    const title = `${product.name} | Zyra Demo Store`;
    const rawDesc =
      product.shortDescription ||
      product.fullDescription ||
      `Buy ${product.name} online at Zyra Demo Store for ৳${product.finalPrice || product.regularPrice}. Fast cash on delivery across Bangladesh.`;
    const description = cleanDescription(rawDesc);
    const primaryImageUrl = toAbsoluteImageUrl(product.images?.[0]?.url);

    return {
      title,
      description,
      alternates: {
        canonical: `${SITE_URL}/product/${encodeURIComponent(cleanSlug)}`,
      },
      openGraph: {
        title: product.name,
        description,
        url: `${SITE_URL}/product/${encodeURIComponent(cleanSlug)}`,
        siteName: 'Zyra Demo Store',
        locale: 'bn_BD',
        type: 'website',
        images: [
          {
            url: primaryImageUrl,
            width: 800,
            height: 800,
            alt: product.name,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: product.name,
        description,
        images: [primaryImageUrl],
      },
    };
  } catch {
    return fallbackMeta;
  }
}

interface LandingPayload {
  title?: string;
  subtitle?: string | null;
  metaDescription?: string | null;
  heroImageUrl?: string | null;
  product?: {
    name: string;
    shortDescription?: string | null;
    regularPrice?: number | string;
    finalPrice?: number | string;
    images?: Array<{ url: string; altText?: string | null }>;
  } | null;
}

export async function generateLandingMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const fallbackMeta: Metadata = {
    title: 'Zyra Demo Store | Order Now',
    description: 'Special promotion with cash on delivery and fast shipping across Bangladesh.',
    openGraph: {
      title: 'Zyra Demo Store | Order Now',
      description: 'Special promotion with cash on delivery and fast shipping across Bangladesh.',
      url: `${SITE_URL}/`,
      siteName: 'Zyra Demo Store',
      locale: 'bn_BD',
      type: 'website',
      images: [{ url: `${SITE_URL}/logo2.png`, width: 1200, height: 630, alt: 'Zyra Demo Store' }],
    },
    twitter: {
      card: 'summary_large_image',
      title: 'Zyra Demo Store | Order Now',
      images: [`${SITE_URL}/logo2.png`],
    },
  };

  try {
    const { slug } = await params;
    let cleanSlug = slug;
    try {
      cleanSlug = decodeURIComponent(slug).trim();
    } catch {
      cleanSlug = slug?.trim() || '';
    }
    const page = await safeFetchJson<LandingPayload>(
      `${API_BASE}/api/landing/${encodeURIComponent(cleanSlug)}`,
    );

    if (!page) {
      return {
        ...fallbackMeta,
        alternates: { canonical: `${SITE_URL}/landing/${encodeURIComponent(cleanSlug)}` },
        openGraph: { ...fallbackMeta.openGraph, url: `${SITE_URL}/landing/${encodeURIComponent(cleanSlug)}` },
      };
    }

    const pageTitle = page.title || page.product?.name || 'Special Offer';
    const title = `${pageTitle} | Zyra Demo Store`;
    const rawDesc =
      page.metaDescription ||
      page.subtitle ||
      page.product?.shortDescription ||
      `${pageTitle} - Order now with cash on delivery and fast shipping across Bangladesh.`;
    const description = cleanDescription(rawDesc);
    const imageUrl = toAbsoluteImageUrl(page.heroImageUrl || page.product?.images?.[0]?.url);

    return {
      title,
      description,
      alternates: {
        canonical: `${SITE_URL}/landing/${encodeURIComponent(cleanSlug)}`,
      },
      openGraph: {
        title: pageTitle,
        description,
        url: `${SITE_URL}/landing/${encodeURIComponent(cleanSlug)}`,
        siteName: 'Zyra Demo Store',
        locale: 'bn_BD',
        type: 'website',
        images: [
          {
            url: imageUrl,
            width: 800,
            height: 800,
            alt: pageTitle,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: pageTitle,
        description,
        images: [imageUrl],
      },
    };
  } catch {
    return fallbackMeta;
  }
}

interface ComboPayload {
  name: string;
  sku?: string;
  regularPrice?: number | string;
  finalPrice?: number | string;
  images?: Array<{ url: string; altText?: string | null }>;
  products?: Array<{
    product: {
      name: string;
      images?: Array<{ url: string }>;
    };
  }>;
}

export async function generateComboMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const fallbackMeta: Metadata = {
    title: 'কম্বো অফার | Zyra Demo Store',
    description: 'Exclusive combo offer with special discounts at Zyra Demo Store.',
    openGraph: {
      title: 'কম্বো অফার | Zyra Demo Store',
      url: `${SITE_URL}/`,
      siteName: 'Zyra Demo Store',
      locale: 'bn_BD',
      type: 'website',
      images: [{ url: `${SITE_URL}/logo2.png`, width: 1200, height: 630, alt: 'Zyra Demo Store' }],
    },
  };

  try {
    const { slug } = await params;
    let cleanSlug = slug;
    try {
      cleanSlug = decodeURIComponent(slug).trim();
    } catch {
      cleanSlug = slug?.trim() || '';
    }
    const combo = await safeFetchJson<ComboPayload>(
      `${API_BASE}/api/combos/${encodeURIComponent(cleanSlug)}`,
    );

    if (!combo) {
      return {
        ...fallbackMeta,
        alternates: { canonical: `${SITE_URL}/combos/${encodeURIComponent(cleanSlug)}` },
        openGraph: { ...fallbackMeta.openGraph, url: `${SITE_URL}/combos/${encodeURIComponent(cleanSlug)}` },
      };
    }

    const title = `${combo.name} | Zyra Demo Store`;
    const description = cleanDescription(
      `Exclusive Combo: ${combo.name}. Special price ৳${combo.finalPrice || combo.regularPrice} with cash on delivery across Bangladesh.`,
    );
    const imageUrl = toAbsoluteImageUrl(
      combo.images?.[0]?.url || combo.products?.[0]?.product?.images?.[0]?.url,
    );

    return {
      title,
      description,
      alternates: {
        canonical: `${SITE_URL}/combos/${encodeURIComponent(cleanSlug)}`,
      },
      openGraph: {
        title: combo.name,
        description,
        url: `${SITE_URL}/combos/${encodeURIComponent(cleanSlug)}`,
        siteName: 'Zyra Demo Store',
        locale: 'bn_BD',
        type: 'website',
        images: [
          {
            url: imageUrl,
            width: 800,
            height: 800,
            alt: combo.name,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: combo.name,
        description,
        images: [imageUrl],
      },
    };
  } catch {
    return fallbackMeta;
  }
}

interface CategoryPayload {
  name: string;
  slug: string;
}

export async function generateCategoryMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const fallbackMeta: Metadata = {
    title: 'ক্যাটাগরি | Zyra Demo Store',
    description: 'Browse quality products by category at Zyra Demo Store.',
  };

  try {
    const { slug } = await params;
    let cleanSlug = slug;
    try {
      cleanSlug = decodeURIComponent(slug).trim();
    } catch {
      cleanSlug = slug?.trim() || '';
    }
    const category = await safeFetchJson<CategoryPayload>(
      `${API_BASE}/api/categories/${encodeURIComponent(cleanSlug)}`,
    );

    if (!category) {
      return {
        ...fallbackMeta,
        alternates: { canonical: `${SITE_URL}/category/${encodeURIComponent(cleanSlug)}` },
      };
    }

    const title = `${category.name} | Zyra Demo Store`;
    const description = cleanDescription(`Browse the latest ${category.name} collection at Zyra Demo Store with cash on delivery.`);

    return {
      title,
      description,
      alternates: {
        canonical: `${SITE_URL}/category/${encodeURIComponent(cleanSlug)}`,
      },
      openGraph: {
        title: category.name,
        description,
        url: `${SITE_URL}/category/${encodeURIComponent(cleanSlug)}`,
        siteName: 'Zyra Demo Store',
        locale: 'bn_BD',
        type: 'website',
        images: [
          {
            url: `${SITE_URL}/logo2.png`,
            width: 800,
            height: 800,
            alt: category.name,
          },
        ],
      },
      twitter: {
        card: 'summary_large_image',
        title: category.name,
        description,
        images: [`${SITE_URL}/logo2.png`],
      },
    };
  } catch {
    return fallbackMeta;
  }
}
