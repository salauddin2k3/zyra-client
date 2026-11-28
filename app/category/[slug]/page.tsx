import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import CategoryClient, { type Category, type Product } from './CategoryClient';
import { generateCategoryMetadata, API_BASE, SITE_URL } from '../../lib/metadata';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return generateCategoryMetadata({ params });
}

export default async function CategoryPage({ params }: PageProps) {
  const { slug } = await params;
  let cleanSlug = slug;
  try {
    cleanSlug = decodeURIComponent(slug).trim();
  } catch {
    cleanSlug = slug?.trim() || '';
  }
  let initialCategory: Category | null = null;
  let initialProducts: Product[] = [];

  try {
    const [catRes, prodRes] = await Promise.all([
      fetch(`${API_BASE}/api/categories/${encodeURIComponent(cleanSlug)}`, {
        headers: { Origin: SITE_URL },
        cache: 'no-store',
      }),
      fetch(`${API_BASE}/api/products?category=${encodeURIComponent(cleanSlug)}&limit=50`, {
        headers: { Origin: SITE_URL },
        cache: 'no-store',
      }),
    ]);
    if (catRes.status === 404) {
      notFound();
    }
    if (catRes.ok) initialCategory = await catRes.json();
    if (prodRes.ok) {
      const data = await prodRes.json();
      initialProducts = data.items || [];
    }
  } catch (err: any) {
    if (err?.digest?.includes('NEXT_NOT_FOUND')) {
      throw err;
    }
  }

  if (!initialCategory) {
    notFound();
  }

  return (
    <CategoryClient
      initialCategory={initialCategory}
      initialProducts={initialProducts}
      initialSlug={cleanSlug}
    />
  );
}
