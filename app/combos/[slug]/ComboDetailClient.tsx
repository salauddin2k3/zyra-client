'use client';

import { useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import toast from 'react-hot-toast';
import { apiFetch } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { trackViewItem, trackAddToCart } from '../../lib/analytics';
import SafeImage from '../../components/SafeImage';
import { PageLoadingState } from '../../components/LoadingComponents';

export interface Combo {
  id: string;
  name: string;
  sku: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  stock: number;
  trackInventory: boolean;
  status: string;
  products: Array<{ product: { id: string; name: string; slug: string; finalPrice: number; images: Array<{ url: string; altText: string | null }> }; quantity: number }>;
  images: Array<{ url: string; altText: string | null }>;
  hasCustomDelivery?: boolean;
  customDeliveryCharge?: {
    insideDhaka?: number;
    subDhaka?: number;
    outsideDhaka?: number;
  } | null;
}

function formatTaka(amount: number): string {
  return `\u09F3${Number(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export interface ComboDetailClientProps {
  initialCombo?: Combo | null;
  initialSlug?: string;
}

export default function ComboDetailPage({ initialCombo, initialSlug }: ComboDetailClientProps = {}) {
  const router = useRouter();
  const params = useParams();
  const rawSlug = (initialSlug || params?.slug) as string;
  let cleanSlug = rawSlug || '';
  try {
    cleanSlug = decodeURIComponent(rawSlug).trim();
  } catch {
    cleanSlug = rawSlug?.trim() || '';
  }
  const { addItem, setBuyNow } = useCart();
  const [combo, setCombo] = useState<Combo | null>(initialCombo ?? null);
  const [loading, setLoading] = useState(!initialCombo);
  const [adding, setAdding] = useState(false);
  const [selectedImageIndex, setSelectedImageIndex] = useState(0);

  useEffect(() => {
    if (!cleanSlug) return;
    if (combo && (combo.slug === cleanSlug || combo.slug === rawSlug || combo.id === cleanSlug)) {
      setLoading(false);
      return;
    }
    const fetchCombo = async () => {
      setLoading(true);
      setSelectedImageIndex(0);
      try {
        const res = await apiFetch<Combo>(`/api/combos/${encodeURIComponent(cleanSlug)}`);
        setCombo(res);
        if (res) {
          trackViewItem({
            id: res.id,
            name: res.name,
            price: Number(res.finalPrice) || Number(res.regularPrice) || 0,
            category: 'Combo Offers',
            sku: res.sku,
          });
        }
      } catch {
        toast.error('Combo not found');
      } finally {
        setLoading(false);
      }
    };
    fetchCombo();
  }, [cleanSlug, rawSlug]);

  const activeImage = combo?.images?.[selectedImageIndex] || combo?.images?.[0];

  const handleAddToCart = async () => {
    if (!combo) return;
    setAdding(true);
    try {
      const image = activeImage || combo.images?.[0];
      await addItem({
        productId: combo.id,
        slug: combo.slug,
        name: combo.name,
        unitPrice: combo.finalPrice,
        discountPercent: combo.discountPercent,
        quantity: 1,
        variantId: undefined,
        image: image?.url ?? null,
        stockSignal: 'in_stock',
        hasCustomDelivery: Boolean(combo.hasCustomDelivery),
        customDeliveryCharge: combo.hasCustomDelivery ? combo.customDeliveryCharge : null,
      });
      trackAddToCart({
        id: combo.id,
        name: combo.name,
        price: Number(combo.finalPrice) || 0,
        quantity: 1,
        category: 'Combo Offers',
      });
      toast.success('Added to cart');
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Failed to add to cart');
    } finally {
      setAdding(false);
    }
  };

  const handleBuyNow = () => {
    if (!combo) return;
    const image = activeImage || combo.images?.[0];
    setBuyNow({
      productId: combo.id,
      slug: combo.slug,
      name: combo.name,
      unitPrice: combo.finalPrice,
      discountPercent: combo.discountPercent,
      quantity: 1,
      variantId: undefined,
      image: image?.url ?? null,
      stockSignal: 'in_stock',
      hasCustomDelivery: Boolean(combo.hasCustomDelivery),
      customDeliveryCharge: combo.hasCustomDelivery ? combo.customDeliveryCharge : null,
    });
    trackAddToCart({
      id: combo.id,
      name: combo.name,
      price: Number(combo.finalPrice) || 0,
      quantity: 1,
      category: 'Combo Offers',
    });
    router.push('/checkout?buyNow=1');
  };

  if (loading) {
    return <PageLoadingState label="কম্বো বিবরণ লোড হচ্ছে..." minHeight="min-h-[70vh]" />;
  }

  if (!combo) {
    return (
      <div className="container page-content" style={{ padding: 'var(--space-2xl) 0', textAlign: 'center' }}>
        <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-md)' }}>Combo Not Found</h1>
        <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-lg)' }}>The combo you're looking for doesn't exist or is no longer available.</p>
        <Link href="/combos" style={{ display: 'inline-block', padding: '10px 20px', background: 'var(--color-accent)', color: '#fff', borderRadius: 'var(--radius-md)', textDecoration: 'none' }}>
          Browse Combo Offers
        </Link>
      </div>
    );
  }

  return (
    <div>
      <div className="container page-content" style={{ padding: 'var(--space-2xl) 0' }}>
        <Link href="/combos" style={{ display: 'inline-block', marginBottom: 'var(--space-lg)', color: 'var(--color-accent)', textDecoration: 'none', fontSize: '0.9rem' }}>
          ← Back to Combo Offers
        </Link>

        <div className="grid-2" style={{ gap: 'var(--space-xl)', alignItems: 'start' }}>
          <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
            {activeImage ? (
              <div style={{ width: '100%', aspectRatio: '1', overflow: 'hidden', background: 'var(--color-surface)' }}>
                <SafeImage src={activeImage.url} alt={activeImage.altText || combo.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
              </div>
            ) : (
              <div style={{ width: '100%', aspectRatio: '1', background: 'var(--color-surface)', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>No image</div>
            )}
            {combo.images && combo.images.length > 1 && (
              <div style={{ display: 'flex', gap: 8, padding: 'var(--space-md)', overflowX: 'auto' }}>
                {combo.images.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setSelectedImageIndex(i)}
                    style={{
                      padding: 0,
                      background: 'none',
                      border: i === selectedImageIndex ? '2px solid var(--color-accent)' : '1px solid var(--color-border)',
                      borderRadius: 6,
                      overflow: 'hidden',
                      cursor: 'pointer',
                      opacity: i === selectedImageIndex ? 1 : 0.7,
                      transition: 'all 0.15s ease',
                      flexShrink: 0,
                    }}
                    title={img.altText || `Image ${i + 1}`}
                  >
                    <SafeImage src={img.url} alt={img.altText || ''} style={{ width: 60, height: 60, objectFit: 'cover', display: 'block' }} />
                  </button>
                ))}
              </div>
            )}
          </div>

          <div style={{ background: '#fff', padding: 'var(--space-lg)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)' }}>
            <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-sm)' }}>{combo.name}</h1>
            
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 12, marginBottom: 'var(--space-md)' }}>
              {combo.discountEnabled && (
                <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)', fontSize: '1rem' }}>
                  {formatTaka(combo.regularPrice)}
                </span>
              )}
              <span style={{ fontWeight: 700, fontSize: '1.5rem', color: combo.discountEnabled ? 'var(--color-accent)' : 'inherit' }}>
                {formatTaka(combo.finalPrice)}
              </span>
              {combo.discountEnabled && (
                <span style={{ fontSize: '0.9rem', color: 'var(--color-accent)', background: 'rgba(220,53,69,0.1)', padding: '4px 10px', borderRadius: 'var(--radius-sm)' }}>
                  -{combo.discountPercent}%
                </span>
              )}
            </div>

            <p style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
              Includes {combo.products.length} products
            </p>

            <div style={{ marginBottom: 'var(--space-lg)', padding: 'var(--space-md)', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-sm)' }}>
                <h3 style={{ fontSize: '1rem', fontWeight: 600, margin: 0 }}>What's Included</h3>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>Click item to inspect individual product</span>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {combo.products.map((p, i) => (
                  <Link
                    key={i}
                    href={`/product/${p.product.slug}`}
                    className="flq-included-product-link"
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 12,
                      padding: '10px 12px',
                      borderRadius: 'var(--radius-md)',
                      border: '1.5px solid var(--color-border)',
                      background: '#fff',
                      textDecoration: 'none',
                      color: 'inherit',
                      transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)',
                      boxShadow: '0 1px 2px rgba(0,0,0,0.03)',
                    }}
                  >
                    <div style={{ width: 48, height: 48, borderRadius: 6, overflow: 'hidden', flexShrink: 0, background: 'var(--color-surface)', border: '1px solid var(--color-border)' }}>
                      {p.product.images?.[0] ? (
                        <SafeImage
                          src={p.product.images[0].url}
                          alt={p.product.name}
                          style={{ width: '100%', height: '100%', objectFit: 'cover', transition: 'transform 0.25s ease' }}
                        />
                      ) : (
                        <div style={{ width: '100%', height: '100%', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '1.1rem' }}>🛍️</div>
                      )}
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.9rem', fontWeight: 600, color: 'var(--color-text-main, #1F2937)', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {p.product.name}
                      </div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
                        Qty: <strong style={{ color: 'var(--color-accent)' }}>{p.quantity}</strong> × {formatTaka(p.product.finalPrice || 0)}
                      </div>
                    </div>
                    <span
                      style={{
                        fontSize: '0.75rem',
                        fontWeight: 600,
                        color: 'var(--color-accent, #0E8A44)',
                        background: 'rgba(14, 138, 68, 0.08)',
                        padding: '4px 10px',
                        borderRadius: 16,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 4,
                        flexShrink: 0,
                      }}
                    >
                      View Product →
                    </span>
                  </Link>
                ))}
              </div>
            </div>

            {/* Action Buttons: Buy Now (with continuous white shimmer sweep), Add to Cart, View Cart */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                onClick={handleBuyNow}
                className="btn-buy-now-shimmer"
                style={{
                  width: '100%',
                  padding: '14px 24px',
                  minHeight: '48px',
                  fontSize: '1rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: 8,
                }}
              >
                <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round">
                  <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <path d="M16 10a4 4 0 0 1-8 0" />
                </svg>
                <span>অর্ডার করুন (Buy Now)</span>
              </button>

              <div style={{ display: 'flex', gap: 10, width: '100%' }}>
                <button
                  type="button"
                  onClick={handleAddToCart}
                  disabled={adding}
                  className="btn-add-to-cart-modern"
                  style={{
                    flex: 1,
                    padding: '12px 20px',
                    minHeight: '46px',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    cursor: adding ? 'wait' : 'pointer',
                  }}
                >
                  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <circle cx="9" cy="21" r="1" />
                    <circle cx="20" cy="21" r="1" />
                    <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                  </svg>
                  <span>{adding ? 'Adding...' : 'Add to Cart'}</span>
                </button>

                <Link
                  href="/cart"
                  style={{
                    flex: 1,
                    padding: '12px 20px',
                    minHeight: '46px',
                    background: '#fff',
                    color: 'var(--color-text-main, #1F2937)',
                    border: '1.5px solid var(--color-border, #E5E7EB)',
                    borderRadius: 'var(--radius-md)',
                    fontSize: '0.95rem',
                    fontWeight: 600,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 6,
                    textDecoration: 'none',
                    transition: 'all 0.15s ease',
                    boxShadow: 'var(--shadow-xs, 0 1px 2px rgba(0,0,0,0.05))',
                    cursor: 'pointer',
                  }}
                  className="combo-view-cart-btn"
                >
                  <span>View Cart →</span>
                </Link>
              </div>
            </div>

            <style jsx>{`
              .flq-included-product-link:hover {
                border-color: #0E8A44 !important;
                background: rgba(14, 138, 68, 0.03) !important;
                transform: translateY(-2px);
                box-shadow: 0 4px 14px rgba(14, 138, 68, 0.12) !important;
              }
              .flq-included-product-link:hover img {
                transform: scale(1.08);
              }
              .combo-view-cart-btn:hover {
                border-color: #0E8A44 !important;
                color: #0E8A44 !important;
                background: rgba(14, 138, 68, 0.04) !important;
                transform: translateY(-1.5px);
                box-shadow: 0 4px 12px rgba(0, 0, 0, 0.08) !important;
              }
            `}</style>

            <div style={{ marginTop: 'var(--space-lg)', padding: 'var(--space-md)', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
              <span>SKU: {combo.sku}</span>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}