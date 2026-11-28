import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ProductDetailClient, { type ProductDetail } from './ProductDetailClient';
import { generateProductMetadata, API_BASE, SITE_URL } from '../../lib/metadata';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return generateProductMetadata({ params });
}

export default async function ProductPage({ params }: PageProps) {
  const { slug } = await params;
  let cleanSlug = slug;
  try {
    cleanSlug = decodeURIComponent(slug).trim();
  } catch {
    cleanSlug = slug?.trim() || '';
  }

  let initialProduct: ProductDetail | null = null;
  try {
    const res = await fetch(`${API_BASE}/api/products/${encodeURIComponent(cleanSlug)}`, {
      headers: { Origin: SITE_URL },
      cache: 'no-store',
    });
    if (res.status === 404) {
      notFound();
    }
    if (res.ok) {
      initialProduct = await res.json();
    }
  } catch (err: any) {
    if (err?.digest?.includes('NEXT_NOT_FOUND')) {
      throw err;
    }
  }

  if (!initialProduct) {
    notFound();
  }

  return <ProductDetailClient initialProduct={initialProduct} initialSlug={cleanSlug} />;
}
