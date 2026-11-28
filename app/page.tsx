'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useCallback, useMemo } from 'react';
import { apiFetch } from './lib/api';
import { calculateFinalPrice, formatTaka } from './lib/money';
import { useCart } from './lib/cart';
import toast from 'react-hot-toast';
import { trackAddToCart } from './lib/analytics';
import { ProductGridSkeleton } from './components/LoadingComponents';
import './homepage-styles.css';

interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  ctaEnabled: boolean;
  ctaText: string;
  ctaUrl: string;
  showOverlay?: boolean;
  ctaPosition?: 'bottom-left' | 'bottom-right';
  slot?: 'main' | 'top_right' | 'bottom_right';
}

interface Product {
  id: string;
  name: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  images: Array<{ url: string; altText: string | null }>;
  category: { name: string; slug: string };
  variants?: Array<{ id: string; name: string }>;
  hasCustomDelivery?: boolean;
  customDeliveryCharge?: {
    insideDhaka?: number;
    subDhaka?: number;
    outsideDhaka?: number;
  } | null;
}

interface Combo {
  id: string;
  name: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  status: string;
  products: Array<{ product: { name: string; images: Array<{ url: string }> } }>;
  images: Array<{ url: string; altText: string | null }>;
  hasCustomDelivery?: boolean;
  customDeliveryCharge?: {
    insideDhaka?: number;
    subDhaka?: number;
    outsideDhaka?: number;
  } | null;
}

interface Category {
  id: string;
  name: string;
  slug: string;
  imageUrl: string | null;
}

/* ==========================================================================
   1. SECONDARY CATEGORY BAR (Centered, Single-Row, Text-Only)
   ========================================================================== */
function SecondaryCategoryBar({
  categories,
  onOpenAll,
}: {
  categories: Category[];
  onOpenAll: () => void;
}) {
  if (!categories || categories.length === 0) return null;

  // Show up to 8 top categories cleanly in the single centered row
  const visibleCategories = categories.slice(0, 8);

  return (
    <div className="flq-category-bar">
      <div className="hp-container">
        <div className="flq-category-inner">
          <nav className="flq-category-nav">
            {visibleCategories.map((cat) => (
              <Link
                key={cat.id}
                href={`/all-products?category=${cat.slug}`}
                className="flq-cat-link"
              >
                {cat.name}
              </Link>
            ))}

            {categories.length > 8 && (
              <button
                type="button"
                onClick={onOpenAll}
                className="flq-cat-all-btn"
                title="View All Categories"
              >
                <span>More Categories</span>
                <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </button>
            )}
          </nav>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. HERO SECTION (Asymmetric Bento Grid ~68% Left, ~32% Right)
   ========================================================================== */
function HeroBentoGrid({ slides }: { slides: HeroSlide[] }) {
  const [current, setCurrent] = useState(0);
  const [paused, setPaused] = useState(false);

  const mainSlides = useMemo(() => slides.filter((s) => !s.slot || s.slot === 'main'), [slides]);
  const topRightBanner = useMemo(() => slides.find((s) => s.slot === 'top_right'), [slides]);
  const bottomRightBanner = useMemo(() => slides.find((s) => s.slot === 'bottom_right'), [slides]);

  const next = useCallback(() => {
    if (mainSlides.length <= 1) return;
    setCurrent((prev) => (prev + 1) % mainSlides.length);
  }, [mainSlides.length]);

  const prev = useCallback(() => {
    if (mainSlides.length <= 1) return;
    setCurrent((prev) => (prev - 1 + mainSlides.length) % mainSlides.length);
  }, [mainSlides.length]);

  useEffect(() => {
    if (mainSlides.length <= 1 || paused) return;
    const timer = setInterval(next, 5000);
    return () => clearInterval(timer);
  }, [mainSlides.length, next, paused]);

  return (
    <section className="flq-hero-section">
      <div className="hp-container">
        <div className="flq-hero-bento">
          {/* Left Side (~68% width): Multi-image carousel with auto-play & slide animations */}
          <div
            className="flq-slider-box"
            onMouseEnter={() => setPaused(true)}
            onMouseLeave={() => setPaused(false)}
          >
            {mainSlides.length === 0 ? (
              <div
                style={{
                  height: '100%',
                  width: '100%',
                  background: 'linear-gradient(135deg, #0E8A44, #0A6E36)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  padding: 32,
                  textAlign: 'center',
                  color: '#FFFFFF',
                }}
              >
                <div>
                  <h1 style={{ fontSize: 'clamp(1.7rem, 3.5vw, 2.6rem)', fontWeight: 800, marginBottom: 14 }}>
                    Welcome to Zyra Demo Store
                  </h1>
                  <p style={{ fontSize: '1.08rem', opacity: 0.95, marginBottom: 22, maxWidth: 500 }}>
                    100% Authentic & Premium Quality Products Delivered to Your Doorstep
                  </p>
                  <Link href="/all-products" className="flq-slide-cta-btn">
                    Shop Now →
                  </Link>
                </div>
              </div>
            ) : (
              <>
                <div className="flq-slider-stage">
                  {mainSlides.map((s, idx) => (
                    <div
                      key={s.id}
                      className={`flq-slide-item ${idx === current ? 'active' : ''}`}
                    >
                      <div className="flq-slide-img-box">
                        {s.imageUrl ? (
                          <img
                            src={s.imageUrl}
                            alt={s.title || 'Hero Banner'}
                            className="flq-slide-img"
                            loading={idx === 0 ? 'eager' : 'lazy'}
                            fetchPriority={idx === 0 ? 'high' : 'low'}
                          />
                        ) : (
                          <div
                            style={{
                              width: '100%',
                              height: '100%',
                              background: 'linear-gradient(135deg, #0E8A44, #0A6E36)',
                            }}
                          />
                        )}
                        {/* Dark overlay is only rendered when explicitly enabled in Admin */}
                        {s.showOverlay && <div className="flq-slide-overlay" />}
                      </div>

                      {/* Text content - Only render if Title or Subtitle has text */}
                      {(s.title?.trim() || s.subtitle?.trim()) && (
                        <div className="flq-slide-content">
                          <div style={{ maxWidth: 540 }}>
                            {s.title?.trim() && <h1 className="flq-slide-title">{s.title}</h1>}
                            {s.subtitle?.trim() && <p className="flq-slide-sub">{s.subtitle}</p>}
                          </div>
                        </div>
                      )}

                      {/* Repositioned CTA Button - Anchored to bottom corner */}
                      {s.ctaEnabled && s.ctaUrl && (
                        <div className={`flq-slide-cta-wrap ${s.ctaPosition === 'bottom-right' ? 'pos-bottom-right' : 'pos-bottom-left'}`}>
                          <Link href={s.ctaUrl} className="flq-slide-cta-btn">
                            <span>{s.ctaText || 'Shop Now'}</span>
                            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                              <line x1="5" y1="12" x2="19" y2="12" />
                              <polyline points="12 5 19 12 12 19" />
                            </svg>
                          </Link>
                        </div>
                      )}
                    </div>
                  ))}
                </div>

                {mainSlides.length > 1 && (
                  <>
                    <button
                      onClick={prev}
                      aria-label="Previous slide"
                      className="flq-arrow-btn flq-arrow-prev"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="15 18 9 12 15 6" />
                      </svg>
                    </button>
                    <button
                      onClick={next}
                      aria-label="Next slide"
                      className="flq-arrow-btn flq-arrow-next"
                    >
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                        <polyline points="9 18 15 12 9 6" />
                      </svg>
                    </button>
                    <div className="flq-dots-row">
                      {mainSlides.map((_, i) => (
                        <button
                          key={i}
                          onClick={() => setCurrent(i)}
                          className={`flq-dot ${i === current ? 'active' : ''}`}
                          aria-label={`Slide ${i + 1}`}
                        />
                      ))}
                    </div>
                  </>
                )}
              </>
            )}
          </div>

          {/* Right Side (~32% width): 2 static promotional banner cards vertically stacked */}
          <div className="flq-bento-promo-stack">
            {/* Promo Card 1: Top-Right Banner */}
            <Link href={topRightBanner?.ctaUrl || '/combos'} className="flq-promo-box">
              <div className="flq-promo-bg">
                <img
                  src={
                    topRightBanner?.imageUrl ||
                    'https://images.unsplash.com/photo-1544816155-12df9643f363?auto=format&fit=crop&w=700&q=80'
                  }
                  alt={topRightBanner?.title || 'Exclusive Combos'}
                  loading="lazy"
                />
              </div>
              {topRightBanner?.showOverlay && <div className="flq-promo-overlay" />}
              <div className="flq-promo-content">
                <span className="flq-promo-tag">{topRightBanner?.subtitle?.trim() || 'COMBO DEALS'}</span>
                <h3 className="flq-promo-title">{topRightBanner?.title?.trim() || 'Save More with Curated Combos'}</h3>
                <span className="flq-promo-link-text">
                  <span>{topRightBanner?.ctaText || 'Explore Combos'}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </span>
              </div>
            </Link>

            {/* Promo Card 2: Bottom-Right Banner */}
            <Link href={bottomRightBanner?.ctaUrl || '/all-products'} className="flq-promo-box">
              <div className="flq-promo-bg">
                <img
                  src={
                    bottomRightBanner?.imageUrl ||
                    'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=700&q=80'
                  }
                  alt={bottomRightBanner?.title || 'Best Sellers'}
                  loading="lazy"
                />
              </div>
              {bottomRightBanner?.showOverlay && <div className="flq-promo-overlay" />}
              <div className="flq-promo-content">
                <span className="flq-promo-tag">{bottomRightBanner?.subtitle?.trim() || 'TOP RATED'}</span>
                <h3 className="flq-promo-title">{bottomRightBanner?.title?.trim() || 'Fast Cash on Delivery Nationwide'}</h3>
                <span className="flq-promo-link-text">
                  <span>{bottomRightBanner?.ctaText || 'Shop All Products'}</span>
                  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                    <polyline points="9 18 15 12 9 6" />
                  </svg>
                </span>
              </div>
            </Link>
          </div>
        </div>
      </div>
      <style>{`
        @media (max-width: 768px) {
          .flq-slider-box {
            aspect-ratio: 21 / 9 !important;
            height: auto !important;
            min-height: 0 !important;
            max-height: none !important;
            overflow: hidden !important;
            border-radius: 14px !important;
          }
          .flq-slider-stage,
          .flq-slide-item,
          .flq-slide-img-box {
            height: 100% !important;
            width: 100% !important;
            aspect-ratio: 21 / 9 !important;
          }
          .flq-slide-img {
            width: 100% !important;
            height: 100% !important;
            object-fit: contain !important;
            object-position: left center !important;
          }
        }
      `}</style>
    </section>
  );
}

/* ==========================================================================
   3. PRODUCT CARD (5-per-row, Dual Stacked Buttons)
   ========================================================================== */
function ProductCard({ product }: { product: Product }) {
  const router = useRouter();
  const { addItem, setBuyNow } = useCart();

  const image = product.images?.[0];
  const finalPrice = product.discountEnabled
    ? Number(product.regularPrice) * (1 - product.discountPercent / 100)
    : Number(product.regularPrice);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (product.variants && product.variants.length > 0) {
      router.push(`/product/${product.slug}`);
      return;
    }

    addItem({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      unitPrice: finalPrice,
      discountPercent: product.discountEnabled ? product.discountPercent : 0,
      image: image?.url || null,
      stockSignal: 'in_stock',
      hasCustomDelivery: Boolean(product.hasCustomDelivery),
      customDeliveryCharge: product.hasCustomDelivery ? product.customDeliveryCharge : null,
    });

    trackAddToCart({
      id: product.id,
      name: product.name,
      price: finalPrice,
      quantity: 1,
      category: product.category?.name,
    });

    toast.success('Added to cart successfully!');
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    if (product.variants && product.variants.length > 0) {
      router.push(`/product/${product.slug}`);
      return;
    }

    setBuyNow({
      productId: product.id,
      slug: product.slug,
      name: product.name,
      unitPrice: finalPrice,
      discountPercent: product.discountEnabled ? product.discountPercent : 0,
      image: image?.url || null,
      stockSignal: 'in_stock',
      quantity: 1,
      hasCustomDelivery: Boolean(product.hasCustomDelivery),
      customDeliveryCharge: product.hasCustomDelivery ? product.customDeliveryCharge : null,
    });

    router.push('/checkout?buyNow=1');
  };

  return (
    <div
      className="flq-card"
      onClick={() => router.push('/product/' + product.slug)}
      style={{ cursor: 'pointer' }}
    >
      {product.discountEnabled && (
        <span className="flq-discount-badge">-{product.discountPercent}%</span>
      )}
      <Link href={'/product/' + product.slug} className="flq-card-img-anchor">
        {image ? (
          <img
            src={image.url}
            alt={image.altText || product.name}
            className="flq-card-img"
            loading="lazy"
          />
        ) : (
          <div className="flq-card-no-img">
            <span style={{ fontSize: '2rem' }}>📦</span>
            <span>No Image</span>
          </div>
        )}
      </Link>

      <div className="flq-card-body">
        <Link href={'/product/' + product.slug} className="flq-card-title">
          <span className="flq-card-title-text">{product.name}</span>
        </Link>
        <span className="flq-card-meta">{product.category?.name || 'General'}</span>

        <div className="flq-card-price-row">
          {product.discountEnabled && (
            <span className="flq-price-original">
              {formatTaka(product.regularPrice)}
            </span>
          )}
          <span className={`flq-price-final ${!product.discountEnabled ? 'plain' : ''}`}>
            {formatTaka(finalPrice)}
          </span>
        </div>

        {/* Dual Stacked Action Buttons */}
        <div className="flq-card-btn-stack">
          <button
            type="button"
            onClick={handleAddToCart}
            className="flq-btn-addtocart"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
            <span>Add to Cart</span>
          </button>
          <button
            type="button"
            onClick={handleBuyNow}
            className="flq-btn-buynow"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <span>Buy Now</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   4. COMBO CARD (5-per-row, Dual Stacked Buttons)
   ========================================================================== */
function ComboCard({ combo }: { combo: Combo }) {
  const router = useRouter();
  const { addItem, setBuyNow } = useCart();

  const image = combo.images?.[0];
  const finalPrice = calculateFinalPrice(Number(combo.regularPrice), combo.discountPercent);

  const handleAddToCart = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    addItem({
      productId: combo.id,
      slug: combo.slug,
      name: combo.name,
      unitPrice: finalPrice,
      discountPercent: combo.discountEnabled ? combo.discountPercent : 0,
      image: image?.url || null,
      stockSignal: 'in_stock',
      hasCustomDelivery: Boolean(combo.hasCustomDelivery),
      customDeliveryCharge: combo.hasCustomDelivery ? combo.customDeliveryCharge : null,
    });

    toast.success('Combo added to cart successfully!');
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();

    setBuyNow({
      productId: combo.id,
      slug: combo.slug,
      name: combo.name,
      unitPrice: finalPrice,
      discountPercent: combo.discountEnabled ? combo.discountPercent : 0,
      image: image?.url || null,
      stockSignal: 'in_stock',
      quantity: 1,
      hasCustomDelivery: Boolean(combo.hasCustomDelivery),
      customDeliveryCharge: combo.hasCustomDelivery ? combo.customDeliveryCharge : null,
    });

    router.push('/checkout?buyNow=1');
  };

  return (
    <div
      className="flq-card"
      onClick={() => router.push('/combos/' + combo.slug)}
      style={{ cursor: 'pointer' }}
    >
      {combo.discountEnabled && (
        <span className="flq-discount-badge">-{combo.discountPercent}%</span>
      )}
      <Link href={'/combos/' + combo.slug} className="flq-card-img-anchor">
        {image ? (
          <img
            src={image.url}
            alt={combo.name}
            className="flq-card-img"
            loading="lazy"
          />
        ) : (
          <div className="flq-card-no-img">
            <span style={{ fontSize: '2rem' }}>🎁</span>
            <span>No Image</span>
          </div>
        )}
      </Link>

      <div className="flq-card-body">
        <Link href={'/combos/' + combo.slug} className="flq-card-title">
          <span className="flq-card-title-text">{combo.name}</span>
        </Link>
        <span className="flq-card-meta">
          {combo.products?.slice(0, 2).map((p) => p.product.name).join(' + ') || 'Curated Bundle'}
        </span>

        <div className="flq-card-price-row">
          {combo.discountEnabled && (
            <span className="flq-price-original">
              {formatTaka(combo.regularPrice)}
            </span>
          )}
          <span className={`flq-price-final ${!combo.discountEnabled ? 'plain' : ''}`}>
            {formatTaka(finalPrice)}
          </span>
        </div>

        {/* Dual Stacked Action Buttons */}
        <div className="flq-card-btn-stack">
          <button
            type="button"
            onClick={handleAddToCart}
            className="flq-btn-addtocart"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
              <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
            </svg>
            <span>Add to Cart</span>
          </button>
          <button
            type="button"
            onClick={handleBuyNow}
            className="flq-btn-buynow"
          >
            <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
              <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
            </svg>
            <span>Buy Now</span>
          </button>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   5. "WHY TRUST US" SECTION (Soft Pale Mint #E4F3EA, 3x2 Grid)
   ========================================================================== */
function WhyTrustUsSection() {
  const pillars = [
    {
      title: '100% Authentic & Quality Products',
      desc: 'All products are guaranteed 100% genuine and sourced directly from verified manufacturers.',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
          <polyline points="9 12 11 14 15 10" />
        </svg>
      ),
    },
    {
      title: 'Fast & Reliable Nationwide Delivery',
      desc: 'Speedy cash on delivery straight to your doorstep across all 64 districts in Bangladesh.',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="1" y="3" width="15" height="13" rx="1" />
          <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
          <circle cx="5.5" cy="18.5" r="2.5" />
          <circle cx="18.5" cy="18.5" r="2.5" />
        </svg>
      ),
    },
    {
      title: 'Dedicated Customer Support',
      desc: 'Prompt, caring assistance available directly through phone call or WhatsApp anytime.',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
        </svg>
      ),
    },
    {
      title: 'Safe & Secure Payment',
      desc: 'Pay flexibly with Cash on Delivery (COD) or safe digital payment methods (bKash, Nagad).',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <rect x="2" y="5" width="20" height="14" rx="2" />
          <line x1="2" y1="10" x2="22" y2="10" />
        </svg>
      ),
    },
    {
      title: 'Hassle-Free Return Policy',
      desc: 'Simple and transparent 7-day return and exchange policy for complete peace of mind.',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <polyline points="1 4 1 10 7 10" />
          <path d="M3.51 15a9 9 0 1 0 2.13-9.36L1 10" />
        </svg>
      ),
    },
    {
      title: 'Best Value & Fair Pricing',
      desc: 'Exceptional product quality offered at competitive, honest, and affordable prices.',
      icon: (
        <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
          <circle cx="12" cy="8" r="7" />
          <polyline points="8.21 13.89 7 23 12 20 17 23 15.79 13.88" />
        </svg>
      ),
    },
  ];

  return (
    <section className="flq-trust-section">
      <div className="hp-container">
        <div className="flq-section-title-wrap">
          <h2 className="flq-section-title">Why Shop With Zyra Demo Store</h2>
          <p className="flq-section-subtitle">
            Committed to purity, reliability, and superior customer satisfaction
          </p>
        </div>

        <div className="flq-trust-grid">
          {pillars.map((p, idx) => (
            <div key={idx} className="flq-trust-card">
              <div className="flq-trust-icon-box">{p.icon}</div>
              <div>
                <h3 className="flq-trust-title">{p.title}</h3>
                <p className="flq-trust-desc">{p.desc}</p>
              </div>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}

/* ==========================================================================
   6. CUSTOMER REVIEWS (3-Column White Cards)
   ========================================================================== */
function CustomerReviewsSection() {
  const reviews = useMemo(
    () => [
      {
        name: 'Tanvir Hossain',
        comment: 'পণ্য হাতে পেয়ে খুব ভালো লাগলো। প্যাকেজিং সুন্দর ও সুরক্ষিত ছিল এবং দ্রুত ডেলিভারি পেয়েছি। ১০০% অরিজিনাল কোয়ালিটি!',
      },
      {
        name: 'Mahmudur Rahman',
        comment: 'Very satisfied with the product quality! Customer support team was extremely helpful and responsive over WhatsApp. Highly recommended!',
      },
      {
        name: 'Fatima Zohra',
        comment: 'আলহামদুলিল্লাহ, পণ্যের মান অনেক ভালো। দাম অনুযায়ী কোয়ালিটি সত্যিই প্রিমিয়াম। ইনশাআল্লাহ আবার অর্ডার করব।',
      },
      {
        name: 'Saif Ahmed',
        comment: 'Cash on delivery-তে অর্ডার করেছিলাম। ডেলিভারিম্যান সামনে রেখে চেক করার সুযোগ দিয়েছে। দারুণ সার্ভিস!',
      },
      {
        name: 'Sharmin Akter',
        comment: 'Combo offer-এ নিয়েছিলাম, অনেক টাকা সেভ হয়েছে। ডেলিভারি স্পিড এবং সার্ভিসের মান সত্যিই প্রশংসনীয়। ৫ স্টার!',
      },
      {
        name: 'Imran Kabir',
        comment: 'Great shopping experience with Zyra Demo Store. Genuine products and reliable doorstep delivery in Chittagong.',
      },
    ],
    [],
  );

  const [slideIndex, setSlideIndex] = useState(0);

  const handleNext = () => {
    setSlideIndex((prev) => (prev + 1) % Math.ceil(reviews.length / 3));
  };

  const handlePrev = () => {
    setSlideIndex((prev) => (prev - 1 + Math.ceil(reviews.length / 3)) % Math.ceil(reviews.length / 3));
  };

  const visibleReviews = reviews.slice(slideIndex * 3, slideIndex * 3 + 3);

  return (
    <section className="flq-reviews-section">
      <div className="hp-container">
        <div className="flq-section-title-wrap">
          <h2 className="flq-section-title">Customer Reviews</h2>
          <p className="flq-section-subtitle">
            What our valued customers say about their shopping experience
          </p>
        </div>

        <div className="flq-reviews-grid">
          {visibleReviews.map((r, i) => (
            <div key={i} className="flq-review-card">
              <div className="flq-review-top">
                <span className="flq-review-name">{r.name}</span>
                <div className="flq-review-stars">
                  {Array.from({ length: 5 }).map((_, starIdx) => (
                    <svg key={starIdx} width="16" height="16" viewBox="0 0 24 24" fill="#EAB308">
                      <polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2" />
                    </svg>
                  ))}
                </div>
              </div>
              <p className="flq-review-text">“{r.comment}”</p>
            </div>
          ))}
        </div>

        <div className="flq-review-controls">
          <button
            onClick={handlePrev}
            className="flq-review-nav-btn"
            aria-label="Previous reviews"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="15 18 9 12 15 6" />
            </svg>
          </button>
          <button
            onClick={handleNext}
            className="flq-review-nav-btn"
            aria-label="Next reviews"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <polyline points="9 18 15 12 9 6" />
            </svg>
          </button>
        </div>
      </div>
    </section>
  );
}

/* ==========================================================================
   MAIN HOME PAGE COMPONENT
   ========================================================================== */
export default function HomePage() {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [featuredProducts, setFeaturedProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [combos, setCombos] = useState<Combo[]>([]);
  const [loading, setLoading] = useState(true);
  const [allCategoriesModalOpen, setAllCategoriesModalOpen] = useState(false);

  useEffect(() => {
    Promise.all([
      apiFetch<{ items: HeroSlide[] }>('/api/hero').catch(() => ({ items: [] })),
      apiFetch<{ items: Product[] }>('/api/products?limit=10&sort=newest').catch(() => ({ items: [] })),
      apiFetch<{ items: Product[] }>('/api/products?limit=10&featured=true&sort=newest').catch(() => ({ items: [] })),
      apiFetch<{ items: Category[] }>('/api/categories?limit=50').catch(() => ({ items: [] })),
      apiFetch<{ items: Combo[] }>('/api/combos?status=active&limit=10').catch(() => ({ items: [] })),
    ])
      .then(([heroRes, prodRes, featuredRes, catRes, comboRes]) => {
        setSlides(heroRes.items || []);
        setProducts(prodRes.items || []);
        const featuredList = (featuredRes.items && featuredRes.items.length > 0)
          ? featuredRes.items
          : (prodRes.items || []);
        setFeaturedProducts(featuredList);
        setCategories(catRes.items || []);
        setCombos(comboRes.items || []);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  }, []);

  const exploreProducts = useMemo(() => {
    return products.filter((p) => !featuredProducts.some((fp) => fp.id === p.id));
  }, [products, featuredProducts]);

  return (
    <div className="flq-homepage-wrapper">
      {/* 1. SECONDARY CATEGORY BAR (Centered, directly below Navbar) */}
      <SecondaryCategoryBar
        categories={categories}
        onOpenAll={() => setAllCategoriesModalOpen(true)}
      />

      {/* 2. HERO SECTION (Asymmetric Bento Grid: ~68% Left, ~32% Right) */}
      <HeroBentoGrid slides={slides} />

      {/* 3. FEATURED PRODUCTS (5-Column Grid, Dual Stacked Buttons, Centered View More) */}
      {(loading || featuredProducts.length > 0) && (
        <section style={{ padding: '32px 0 20px' }}>
          <div className="hp-container">
            <div className="flq-section-title-wrap">
              <h2 className="flq-section-title">Featured Products</h2>
              <p className="flq-section-subtitle">
                Hand-picked trending items with exclusive price discounts
              </p>
            </div>

            {loading ? (
              <div className="flq-product-grid-5col">
                <ProductGridSkeleton count={5} />
              </div>
            ) : (
              <>
                <div className="flq-product-grid-5col">
                  {featuredProducts.map((prod) => (
                    <ProductCard key={prod.id} product={prod} />
                  ))}
                </div>
                <div className="flq-view-more-box">
                  <Link href="/all-products" className="flq-view-more-btn">
                    <span>VIEW MORE</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </Link>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* 4. EXCLUSIVE COMBO OFFERS (Directly below Featured Products) */}
      {(loading || combos.length > 0) && (
        <section style={{ padding: '32px 0 20px' }}>
          <div className="hp-container">
            <div className="flq-section-title-wrap">
              <h2 className="flq-section-title">Exclusive Combo Offers</h2>
              <p className="flq-section-subtitle">
                Bundle up and save more with curated combo packages
              </p>
            </div>

            {loading ? (
              <div className="flq-product-grid-5col">
                <ProductGridSkeleton count={5} />
              </div>
            ) : (
              <>
                <div className="flq-product-grid-5col">
                  {combos.map((combo) => (
                    <ComboCard key={combo.id} combo={combo} />
                  ))}
                </div>
                <div className="flq-view-more-box">
                  <Link href="/combos" className="flq-view-more-btn">
                    <span>VIEW MORE</span>
                    <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                      <polyline points="9 18 15 12 9 6" />
                    </svg>
                  </Link>
                </div>
              </>
            )}
          </div>
        </section>
      )}

      {/* 5. EXPLORE MORE PRODUCTS (Directly below Combo Offers) */}
      {exploreProducts.length > 0 && (
        <section style={{ padding: '32px 0 20px' }}>
          <div className="hp-container">
            <div className="flq-section-title-wrap">
              <h2 className="flq-section-title">Explore More Products</h2>
              <p className="flq-section-subtitle">
                Discover more authentic items from our full catalog
              </p>
            </div>
            <div className="flq-product-grid-5col">
              {exploreProducts.map((prod) => (
                <ProductCard key={prod.id} product={prod} />
              ))}
            </div>
            <div className="flq-view-more-box">
              <Link href="/all-products" className="flq-view-more-btn">
                <span>VIEW MORE</span>
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
                  <polyline points="9 18 15 12 9 6" />
                </svg>
              </Link>
            </div>
          </div>
        </section>
      )}

      {/* 6. "WHY TRUST US" SECTION (Moved below all 3 product sections) */}
      <WhyTrustUsSection />

      {/* 7. CUSTOMER REVIEWS SECTION (No photos, 3-column white cards) */}
      <CustomerReviewsSection />

      {/* ALL CATEGORIES MODAL (Triggered when user clicks 'More Categories') */}
      {allCategoriesModalOpen && (
        <div
          className="flq-category-modal-overlay"
          onClick={() => setAllCategoriesModalOpen(false)}
        >
          <div
            className="flq-category-modal"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flq-modal-header">
              <h3 className="flq-modal-title">All Categories</h3>
              <button
                type="button"
                onClick={() => setAllCategoriesModalOpen(false)}
                className="flq-modal-close-btn"
                aria-label="Close modal"
              >
                ✕
              </button>
            </div>
            <div className="flq-modal-cat-grid">
              {categories.map((cat) => (
                <Link
                  key={cat.id}
                  href={`/all-products?category=${cat.slug}`}
                  className="flq-modal-cat-item"
                  onClick={() => setAllCategoriesModalOpen(false)}
                >
                  <span>{cat.name}</span>
                  <span style={{ color: '#0E8A44', fontSize: '1rem' }}>→</span>
                </Link>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
