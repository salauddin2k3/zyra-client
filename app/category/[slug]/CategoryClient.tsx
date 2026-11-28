'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { trackViewItemList, trackSelectItem } from '../../lib/analytics';
import SafeImage from '../../components/SafeImage';
import { ProductGridSkeleton } from '../../components/LoadingComponents';

export interface Product {
  id: string;
  name: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  stockStatus: string;
  images: Array<{ url: string; altText: string | null }>;
}

export interface Category {
  id: string;
  name: string;
  slug: string;
}

function formatTaka(amount: number): string {
  return `\u09F3${Number(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export interface CategoryClientProps {
  initialCategory?: Category | null;
  initialProducts?: Product[];
  initialSlug?: string;
}

export default function CategoryPage({ initialCategory, initialProducts = [], initialSlug }: CategoryClientProps = {}) {
  const params = useParams();
  const rawSlug = (initialSlug || params?.slug) as string;
  let cleanSlug = rawSlug || '';
  try {
    cleanSlug = decodeURIComponent(rawSlug).trim();
  } catch {
    cleanSlug = rawSlug?.trim() || '';
  }
  const slug = cleanSlug;
  const [category, setCategory] = useState<Category | null>(initialCategory ?? null);
  const [products, setProducts] = useState<Product[]>(initialProducts);
  const [loading, setLoading] = useState(!initialCategory);
  const { addItem } = useCart();

  useEffect(() => {
    if (!cleanSlug) return;
    if (category && (category.slug === cleanSlug || category.slug === rawSlug || category.id === cleanSlug) && products.length > 0) {
      setLoading(false);
      return;
    }
    setLoading(true);
    Promise.all([
      apiFetch<Category>(`/api/categories/${encodeURIComponent(cleanSlug)}`),
      apiFetch<{ items: Product[] }>(`/api/products?category=${encodeURIComponent(cleanSlug)}&limit=50`),
    ])
      .then(([cat, prod]) => {
        setCategory(cat);
        setProducts(prod.items);
        if (prod.items && prod.items.length > 0) {
          trackViewItemList(
            prod.items.map((p) => ({
              id: p.id,
              name: p.name,
              price: p.finalPrice || p.regularPrice,
              category: cat?.name,
            })),
            cat?.name || 'Category List',
            cleanSlug,
          );
        }
      })
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [cleanSlug, rawSlug]);

  if (loading) {
    return (
      <div className="container page-content" style={{ paddingTop: 'var(--space-2xl)', paddingBottom: 'var(--space-2xl)' }}>
        <div className="w-48 h-6 bg-gray-200/80 rounded animate-pulse mb-6" />
        <div className="products-grid">
          <ProductGridSkeleton count={8} />
        </div>
      </div>
    );
  }
  if (!category) return <div className="container" style={{ padding: 'var(--space-2xl)', textAlign: 'center' }}><h2>Category not found</h2></div>;

  return (
    <div className="container page-content" style={{ paddingTop: 'var(--space-2xl)', paddingBottom: 'var(--space-2xl)' }}>
      <nav style={{ marginBottom: 'var(--space-lg)', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
        <Link href="/" style={{ color: 'var(--color-accent)' }}>Home</Link>
        {' / '}
        <span>{category.name}</span>
      </nav>

      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-lg)' }}>{category.name}</h1>

      {products.length === 0 ? (
        <p style={{ color: 'var(--color-text-muted)' }}>No products in this category yet.</p>
      ) : (
        <div className="products-grid">
          {products.map((prod) => {
            const image = prod.images?.[0];
            const finalPrice = prod.finalPrice !== undefined && Number(prod.finalPrice) > 0
              ? Number(prod.finalPrice)
              : (prod.discountEnabled ? Number(prod.regularPrice) * (1 - prod.discountPercent / 100) : Number(prod.regularPrice));
            return (
              <Link
                key={prod.id}
                href={`/product/${prod.slug}`}
                onClick={() =>
                  trackSelectItem(
                    {
                      id: prod.id,
                      name: prod.name,
                      price: finalPrice,
                      category: category?.name,
                    },
                    category?.name || 'Category List',
                    slug,
                  )
                }
                style={{ textDecoration: 'none', color: 'inherit' }}
              >
                <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', overflow: 'hidden' }}>
                  <div style={{ aspectRatio: '1', background: 'var(--color-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                    {image ? <SafeImage src={image.url} alt={image.altText || prod.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span>No Image</span>}
                  </div>
                  <div style={{ padding: '12px 14px 14px', display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div style={{ height: '44px', display: 'flex', alignItems: 'center', marginBottom: '2px' }}>
                      <h3 style={{
                        fontSize: '16px',
                        fontWeight: 700,
                        color: '#111827',
                        margin: 0,
                        lineHeight: 1.35,
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                        width: '100%',
                      }}>
                        {prod.name}
                      </h3>
                    </div>
                    <span style={{ fontSize: '13px', fontWeight: 500, color: '#4B5563', marginBottom: '4px' }}>
                      {category?.name || 'General'}
                    </span>
                    <div style={{ display: 'flex', alignItems: 'baseline', gap: 8, marginTop: 2, marginBottom: 4 }}>
                      {prod.discountEnabled && <span style={{ textDecoration: 'line-through', color: '#888888', fontSize: '0.88rem' }}>{formatTaka(prod.regularPrice)}</span>}
                      <span style={{ fontWeight: 800, fontSize: '1.15rem', color: prod.discountEnabled ? '#0E8A44' : '#111827' }}>{formatTaka(finalPrice)}</span>
                    </div>
                  </div>
                </div>
              </Link>
            );
          })}
        </div>
      )}
    </div>
  );
}
