'use client';

import { useEffect, useState, useRef } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCart } from '../../lib/cart';
import { trackViewItem, trackAddToCart } from '../../lib/analytics';
import { SafeImage } from '../../components/SafeImage';
import { resolveImageUrl } from '../../lib/imageUrl';
import { apiFetch } from '../../lib/api';
import TierPricingSelector from '../../components/TierPricingSelector';
import type { TierPrice } from '../../components/TierPricingEditor';

interface LandingProduct {
  id: string;
  name: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountEnabled: boolean;
  discountPercent: number;
  stock: number;
  trackInventory: boolean;
  images: Array<{ url: string; altText: string | null }>;
  category: { name: string; slug: string };
  tierPricing?: TierPrice[] | null;
  variants: Array<{
    id: string;
    name: string;
    sku: string;
    regularPrice: number;
    finalPrice: number;
    discountEnabled: boolean;
    discountPercent: number;
    stock: number;
  }>;
}

interface ContentSection {
  id: string;
  type: string;
  enabled: boolean;
  sortOrder: number;
  data: Record<string, unknown>;
}

interface HeaderConfig {
  showAnnouncement?: boolean;
  announcementText?: string;
  showHotline?: boolean;
  hotline?: string;
  showWhatsapp?: boolean;
  whatsappNumber?: string;
}

interface FooterConfig {
  showGuarantees?: boolean;
  copyrightText?: string;
}

export interface LandingPageData {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  template: 'design_a' | 'design_b' | 'design_c' | string;
  content: {
    sections?: ContentSection[];
    headerConfig?: HeaderConfig;
    footerConfig?: FooterConfig;
    [key: string]: unknown;
  };
  heroImageUrl: string | null;
  metaDescription: string | null;
  product: LandingProduct | null;
}

function formatTaka(amount: number): string {
  return `\u09F3${Number(amount || 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

function getSections(content: Record<string, unknown>): ContentSection[] {
  const raw = content?.sections;
  if (Array.isArray(raw)) return raw as ContentSection[];
  return [];
}

/* ─── Scroll animation hook ─── */
function useScrollReveal() {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([e]) => {
        if (e.isIntersecting) {
          el.classList.add('lp-visible');
          obs.unobserve(el);
        }
      },
      { threshold: 0.1 },
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);
  return ref;
}

function RevealDiv({
  children,
  className = '',
  style = {},
  delay = 0,
}: {
  children: React.ReactNode;
  className?: string;
  style?: React.CSSProperties;
  delay?: number;
}) {
  const ref = useScrollReveal();
  return (
    <div ref={ref} className={`lp-reveal ${className}`} style={{ ...style, transitionDelay: `${delay}ms` }}>
      {children}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODULAR COMPONENT: Checkout Widget (ProductOrdering)
   Strictly handles reverse-markup pricing & GTM dataLayer
   ═══════════════════════════════════════════════════ */
function ProductOrdering({
  product,
  ctaText = 'অর্ডার করতে চাই',
  theme = 'light',
}: {
  product: LandingProduct;
  ctaText?: string;
  theme?: 'light' | 'dark';
}) {
  const router = useRouter();
  const { setBuyNow } = useCart();
  const [selectedVariantId, setSelectedVariantId] = useState<string | null>(
    product.variants.length > 0 ? product.variants[0].id : null,
  );

  const tiers = Array.isArray(product.tierPricing) && product.tierPricing.length > 0 ? product.tierPricing : null;
  const [selectedTierId, setSelectedTierId] = useState<string | null>(tiers ? tiers[0].id : null);
  const activeTier = tiers?.find((t) => t.id === selectedTierId) || null;

  const [qty, setQty] = useState(activeTier ? activeTier.quantity : 1);

  const activeVariant = product.variants.find((v) => v.id === selectedVariantId);
  const isVariant = !!activeVariant;

  // Actual selling price customer pays
  const basePrice = isVariant
    ? activeVariant!.finalPrice !== undefined && Number(activeVariant!.finalPrice) > 0
      ? Number(activeVariant!.finalPrice)
      : Number(activeVariant!.regularPrice)
    : product.finalPrice !== undefined && Number(product.finalPrice) > 0
    ? Number(product.finalPrice)
    : Number(product.regularPrice);

  const rawRegular = isVariant ? Number(activeVariant!.regularPrice) : Number(product.regularPrice);
  const discountEnabled = isVariant ? activeVariant!.discountEnabled : product.discountEnabled;
  const discountPercent = isVariant ? activeVariant!.discountPercent : product.discountPercent;

  // Reverse discount formula: MRP = sellingPrice / (1 - discount/100)
  // Falls back to DB regularPrice if that is already greater (preserves manually set MRPs)
  const baseDisplayMRP =
    discountEnabled && discountPercent > 0 && discountPercent < 100
      ? rawRegular > basePrice
        ? rawRegular
        : Math.round(basePrice / (1 - discountPercent / 100))
      : basePrice;

  const displayPrice = activeTier ? activeTier.price : basePrice;
  const displayMRP = activeTier ? (activeTier.originalPrice || activeTier.price) : baseDisplayMRP;

  const buildItem = (quantity: number) => ({
    productId: product.id,
    slug: product.slug,
    name: isVariant ? `${product.name} - ${activeVariant!.name}` : product.name,
    unitPrice: activeTier ? activeTier.price / activeTier.quantity : basePrice,
    discountPercent: 0,
    image: product.images?.[0]?.url || null,
    stockSignal: 'in_stock' as const,
    quantity: activeTier ? activeTier.quantity : quantity,
    variantId: activeVariant?.id,
    tierId: activeTier?.id,
    freeDelivery: activeTier?.freeDelivery || false,
  });

  const handleOrderNow = () => {
    const item = buildItem(activeTier ? activeTier.quantity : qty);
    trackAddToCart({
      id: item.productId,
      name: item.name,
      price: item.unitPrice,
      quantity: item.quantity,
      variant: isVariant ? activeVariant?.name : undefined,
    });
    setBuyNow(item);
    router.push('/checkout?buyNow=1');
  };

  const isDark = theme === 'dark';

  return (
    <div
      className="lp-order-widget"
      style={{
        background: isDark ? 'rgba(255,255,255,0.04)' : '#ffffff',
        border: `1px solid ${isDark ? 'rgba(255,255,255,0.1)' : 'var(--color-border)'}`,
        borderRadius: 16,
        padding: 24,
        boxShadow: isDark ? '0 12px 32px rgba(0,0,0,0.4)' : '0 12px 32px rgba(0,0,0,0.06)',
      }}
    >
      {/* Variants Selection */}
      {product.variants.length > 0 && (
        <div style={{ marginBottom: 16 }}>
          <label
            style={{
              display: 'block',
              marginBottom: 8,
              fontWeight: 700,
              fontSize: '0.85rem',
              color: isDark ? '#e2e8f0' : 'var(--color-text)',
              textTransform: 'uppercase',
              letterSpacing: '0.5px',
            }}
          >
            Select Option / Variant:
          </label>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            {product.variants.map((v) => {
              const isSelected = v.id === selectedVariantId;
              const vPrice =
                v.finalPrice !== undefined && Number(v.finalPrice) > 0 ? Number(v.finalPrice) : Number(v.regularPrice);
              return (
                <button
                  key={v.id}
                  type="button"
                  onClick={() => setSelectedVariantId(v.id)}
                  style={{
                    padding: '8px 14px',
                    borderRadius: 8,
                    cursor: 'pointer',
                    textAlign: 'left',
                    transition: 'all 0.15s ease',
                    border: isSelected
                      ? '2px solid var(--color-accent)'
                      : `1px solid ${isDark ? 'rgba(255,255,255,0.15)' : 'var(--color-border)'}`,
                    background: isSelected
                      ? isDark
                        ? 'rgba(37,99,235,0.2)'
                        : 'rgba(37,99,235,0.06)'
                      : isDark
                      ? 'rgba(255,255,255,0.02)'
                      : '#ffffff',
                    color: isDark ? '#ffffff' : 'var(--color-text)',
                  }}
                >
                  <div style={{ fontWeight: 600, fontSize: '0.85rem' }}>{v.name}</div>
                  <div style={{ fontSize: '0.75rem', opacity: 0.8 }}>{formatTaka(vPrice)}</div>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Quantity-Based Tier Pricing / Volume Discounts */}
      {tiers && tiers.length > 0 && (
        <TierPricingSelector
          tiers={tiers}
          selectedTierId={selectedTierId}
          onSelectTier={(t) => {
            setSelectedTierId(t.id);
            setQty(t.quantity);
          }}
          theme={theme}
        />
      )}

      {/* Pricing Header */}
      <div
        style={{
          display: 'flex',
          alignItems: 'baseline',
          gap: 12,
          marginBottom: 16,
          paddingBottom: 16,
          borderBottom: `1px solid ${isDark ? 'rgba(255,255,255,0.08)' : 'var(--color-border)'}`,
        }}
      >
        <span
          style={{
            fontWeight: 800,
            fontSize: '1.75rem',
            color: isDark ? '#ffffff' : 'var(--color-text)',
            letterSpacing: '-0.02em',
          }}
        >
          {formatTaka(displayPrice)}
        </span>
        {displayMRP > displayPrice && (
          <>
            <span
              style={{
                textDecoration: 'line-through',
                color: isDark ? '#94a3b8' : 'var(--color-text-muted)',
                fontSize: '1rem',
              }}
            >
              {formatTaka(displayMRP)}
            </span>
            <span
              style={{
                background: 'var(--color-danger)',
                color: '#ffffff',
                padding: '3px 8px',
                borderRadius: 6,
                fontSize: '0.75rem',
                fontWeight: 700,
              }}
            >
              Save {Math.round(((displayMRP - displayPrice) / displayMRP) * 100)}%
            </span>
          </>
        )}
      </div>

      {/* Quantity Selector & Guarantee Notice */}
      {(!tiers || tiers.length === 0) && (
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: '0.85rem', fontWeight: 600, color: isDark ? '#cbd5e1' : 'var(--color-text-muted)' }}>
              Quantity:
            </span>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                border: `1px solid ${isDark ? 'rgba(255,255,255,0.15)' : 'var(--color-border)'}`,
                borderRadius: 8,
                background: isDark ? 'rgba(255,255,255,0.04)' : '#ffffff',
              }}
            >
              <button
                type="button"
                onClick={() => setQty(Math.max(1, qty - 1))}
                style={{
                  padding: '6px 12px',
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  color: isDark ? '#ffffff' : 'inherit',
                }}
              >
                -
              </button>
              <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 700, fontSize: '0.9rem', color: isDark ? '#ffffff' : 'inherit' }}>
                {qty}
              </span>
              <button
                type="button"
                onClick={() => setQty(Math.min(10, qty + 1))}
                style={{
                  padding: '6px 12px',
                  border: 'none',
                  background: 'none',
                  cursor: 'pointer',
                  fontWeight: 700,
                  color: isDark ? '#ffffff' : 'inherit',
                }}
              >
                +
              </button>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.8rem', color: 'var(--color-success)', fontWeight: 600 }}>
            <span>✓</span>
            <span>In Stock</span>
          </div>
        </div>
      )}

      {/* Primary Action Button */}
      <button
        type="button"
        onClick={handleOrderNow}
        className="lp-order-btn"
        style={{
          width: '100%',
          padding: '16px 24px',
          border: 'none',
          borderRadius: 12,
          background: 'var(--color-accent)',
          color: '#ffffff',
          fontWeight: 700,
          fontSize: '1.05rem',
          cursor: 'pointer',
          letterSpacing: '0.02em',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 10,
          boxShadow: '0 8px 24px rgba(37,99,235,0.3)',
        }}
      >
        <span>🛒</span>
        <span>
          {(!ctaText || ctaText === 'Order Cash on Delivery' || ctaText === 'Order Now — Cash on Delivery' || ctaText === 'Order Now')
            ? 'অর্ডার করতে চাই'
            : ctaText}
        </span>
      </button>

      {/* Trust micro-text */}
      <div
        style={{
          marginTop: 12,
          textAlign: 'center',
          fontSize: '0.78rem',
          color: isDark ? '#94a3b8' : 'var(--color-text-muted)',
          display: 'flex',
          justifyContent: 'center',
          gap: 20,
          flexWrap: 'wrap',
        }}
      >
        <span>🔒 Secure COD Order</span>
        <span>⚡ 2-3 Day Delivery</span>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODULAR COMPONENT: LandingHeader
   ═══════════════════════════════════════════════════ */
function LandingHeader({
  page,
  product,
}: {
  page: LandingPageData;
  product: LandingProduct | null;
}) {
  const headerConfig = page.content?.headerConfig || {};
  const showAnnouncement = false; // Hidden on landing pages so page starts cleanly from the dedicated white header
  const announcementText =
    headerConfig.announcementText || 'Cash on Delivery Available Across Bangladesh 🇧🇩 · 100% Authentic Quality';
  const hotline = headerConfig.hotline || '+880 1700-000000';

  const scrollToOrder = () => {
    const el = document.getElementById('order-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <header className="lp-header" style={{ width: '100%', zIndex: 40 }}>
      {showAnnouncement && (
        <div
          style={{
            background: 'var(--color-accent)',
            color: '#ffffff',
            textAlign: 'center',
            padding: '8px 16px',
            fontSize: '0.8rem',
            fontWeight: 600,
            letterSpacing: '0.2px',
          }}
        >
          {announcementText}
        </div>
      )}

      <div
        style={{
          borderBottom: '1px solid var(--color-border)',
          background: 'rgba(255,255,255,0.92)',
          backdropFilter: 'blur(10px)',
          padding: '12px 24px',
        }}
      >
        <div
          style={{
            maxWidth: 1180,
            margin: '0 auto',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 16,
          }}
        >
          <Link href="/" style={{ textDecoration: 'none', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span style={{ fontWeight: 800, fontSize: '1.2rem', color: 'var(--color-text)', letterSpacing: '-0.02em' }}>
              Zyra<span style={{ color: 'var(--color-accent)' }}>Store</span>
            </span>
          </Link>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            {headerConfig.showHotline !== false && (
              <a
                href={`tel:${hotline.replace(/\s+/g, '')}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  color: 'var(--color-text)',
                  fontSize: '0.85rem',
                  fontWeight: 600,
                  textDecoration: 'none',
                }}
              >
                <span>📞</span>
                <span className="lp-header-phone">{hotline}</span>
              </a>
            )}

            {product && (
              <button
                type="button"
                onClick={scrollToOrder}
                style={{
                  padding: '8px 18px',
                  background: 'var(--color-accent)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: 8,
                  fontSize: '0.85rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                }}
              >
                অর্ডার করতে চাই
              </button>
            )}
          </div>
        </div>
      </div>
    </header>
  );
}

/* ═══════════════════════════════════════════════════
   MODULAR COMPONENT: StickyOrderBar
   ═══════════════════════════════════════════════════ */
function StickyOrderBar({
  product,
  ctaText = 'অর্ডার করতে চাই',
}: {
  product: LandingProduct;
  ctaText?: string;
}) {
  const [visible, setVisible] = useState(false);
  const router = useRouter();
  const { setBuyNow } = useCart();

  useEffect(() => {
    const onScroll = () => setVisible(window.scrollY > 480);
    window.addEventListener('scroll', onScroll, { passive: true });
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  if (!visible) return null;

  const price =
    product.finalPrice !== undefined && Number(product.finalPrice) > 0
      ? Number(product.finalPrice)
      : Number(product.regularPrice);

  const handleInstantBuy = () => {
    const item = {
      productId: product.id,
      slug: product.slug,
      name: product.name,
      unitPrice: price,
      discountPercent: 0,
      image: product.images?.[0]?.url || null,
      stockSignal: 'in_stock' as const,
      quantity: 1,
    };
    trackAddToCart({
      id: item.productId,
      name: item.name,
      price: item.unitPrice,
      quantity: 1,
    });
    setBuyNow(item);
    router.push('/checkout?buyNow=1');
  };

  return (
    <div className="lp-sticky-bar">
      <div className="lp-sticky-bar-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0, flex: 1 }}>
          {product.images?.[0] && (
            <SafeImage
              src={product.images[0].url}
              alt=""
              style={{ width: 44, height: 44, borderRadius: 8, objectFit: 'contain', background: '#f8fafc' }}
            />
          )}
          <div style={{ minWidth: 0, overflow: 'hidden' }}>
            <div
              style={{
                fontWeight: 700,
                fontSize: '0.9rem',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis',
              }}
            >
              {product.name}
            </div>
            <div style={{ fontWeight: 800, fontSize: '1rem', color: 'var(--color-accent)' }}>
              {formatTaka(price)}
            </div>
          </div>
        </div>

        <button
          type="button"
          onClick={handleInstantBuy}
          style={{
            padding: '12px 24px',
            background: 'var(--color-accent)',
            color: '#ffffff',
            border: 'none',
            borderRadius: 10,
            fontWeight: 700,
            fontSize: '0.95rem',
            cursor: 'pointer',
            flexShrink: 0,
            boxShadow: '0 4px 14px rgba(37,99,235,0.3)',
          }}
        >
          {(!ctaText || ctaText === 'Order Cash on Delivery' || ctaText === 'Order Now — Cash on Delivery' || ctaText === 'Order Now')
            ? 'অর্ডার করতে চাই'
            : ctaText}
        </button>
      </div>
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MODULAR COMPONENT: LandingFooter
   ═══════════════════════════════════════════════════ */
function LandingFooter({
  page,
}: {
  page: LandingPageData;
  product: LandingProduct | null;
}) {
  const footerConfig = page.content?.footerConfig || {};
  const copyright =
    footerConfig.copyrightText || `© ${new Date().getFullYear()} Zyra Demo Store. All Rights Reserved.`;

  return (
    <footer
      style={{
        background: '#0f172a',
        color: '#94a3b8',
        padding: '64px 20px 40px',
        borderTop: '1px solid rgba(255,255,255,0.08)',
      }}
    >
      <div style={{ maxWidth: 1180, margin: '0 auto' }}>
        {/* Trust Badges Bar */}
        {footerConfig.showGuarantees !== false && (
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: 24,
              paddingBottom: 40,
              marginBottom: 40,
              borderBottom: '1px solid rgba(255,255,255,0.08)',
              textAlign: 'center',
            }}
          >
            <div>
              <div style={{ fontSize: '1.5rem', marginBottom: 8 }}>🚚</div>
              <div style={{ color: '#ffffff', fontWeight: 700, fontSize: '0.95rem', marginBottom: 4 }}>
                Fast Express Delivery
              </div>
              <div style={{ fontSize: '0.8rem' }}>Delivery within 24-48 hours across Bangladesh</div>
            </div>
            <div>
              <div style={{ fontSize: '1.5rem', marginBottom: 8 }}>💵</div>
              <div style={{ color: '#ffffff', fontWeight: 700, fontSize: '0.95rem', marginBottom: 4 }}>
                Cash On Delivery
              </div>
              <div style={{ fontSize: '0.8rem' }}>Check product in hand before paying</div>
            </div>
            <div>
              <div style={{ fontSize: '1.5rem', marginBottom: 8 }}>⭐</div>
              <div style={{ color: '#ffffff', fontWeight: 700, fontSize: '0.95rem', marginBottom: 4 }}>
                100% Authentic Quality
              </div>
              <div style={{ fontSize: '0.8rem' }}>Direct imported genuine guaranteed products</div>
            </div>
          </div>
        )}

        {/* Links and Copyright */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 16,
            fontSize: '0.85rem',
          }}
        >
          <div>{copyright}</div>
          <div style={{ display: 'flex', gap: 20 }}>
            <Link href="/privacy" style={{ color: '#cbd5e1', textDecoration: 'none' }}>
              Privacy Policy
            </Link>
            <Link href="/terms" style={{ color: '#cbd5e1', textDecoration: 'none' }}>
              Terms & Conditions
            </Link>
            <Link href="/returns" style={{ color: '#cbd5e1', textDecoration: 'none' }}>
              Return Policy
            </Link>
            <Link href="/track" style={{ color: '#cbd5e1', textDecoration: 'none' }}>
              Track Order
            </Link>
          </div>
        </div>
      </div>
    </footer>
  );
}

/* ═══════════════════════════════════════════════════
   TEMPLATE A: "Conversion Showcase"
   High-converting D2C layout with soft radial spotlight,
   split hero, transparent cutout optimization, and full funnel.
   ═══════════════════════════════════════════════════ */
function TemplateA({ page }: { page: LandingPageData }) {
  const product = page.product;
  const sections = getSections(page.content);
  const heroSection = sections.find((s) => s.type === 'hero' && s.enabled);
  const otherSections = sections
    .filter((s) => s.type !== 'hero' && s.type !== 'cta' && s.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const ctaSection = sections.find((s) => s.type === 'cta' && s.enabled);

  const heroHeading = (heroSection?.data?.heading as string) || page.title;
  const heroSubheading = (heroSection?.data?.subheading as string) || page.subtitle || '';
  const heroImageUrl = page.heroImageUrl || product?.images?.[0]?.url || '';

  return (
    <div className="lp-template-a" style={{ background: '#ffffff', color: '#0f172a' }}>
      {/* Hero Section */}
      <section className="lp-section lp-hero-section" style={{ padding: '64px 20px 80px', background: '#fafafa' }}>
        <div style={{ maxWidth: 1180, margin: '0 auto' }}>
          <div className="lp-hero-grid">
            {/* Left Content Column */}
            <div className="lp-hero-content-col" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <RevealDiv>
                <div className="lp-badge" style={{ background: 'rgba(37,99,235,0.08)', color: 'var(--color-accent)' }}>
                  ⚡ Limited Stock Offer
                </div>
              </RevealDiv>

              <RevealDiv delay={60}>
                <h1 className="lp-heading-gradient" style={{ margin: '16px 0 16px', maxWidth: 680 }}>
                  {heroHeading}
                </h1>
              </RevealDiv>

              {heroSubheading && (
                <RevealDiv delay={120}>
                  <p style={{ fontSize: '1.15rem', lineHeight: 1.6, color: '#475569', marginBottom: 24, maxWidth: 620 }}>
                    {heroSubheading}
                  </p>
                </RevealDiv>
              )}

              {/* Social Proof Star Pill */}
              <RevealDiv delay={180}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 28 }}>
                  <div style={{ color: '#f59e0b', fontSize: '1.1rem', letterSpacing: 2 }}>★★★★★</div>
                  <span style={{ fontSize: '0.9rem', fontWeight: 600, color: '#334155' }}>
                    4.9 / 5.0 (1,400+ Verified Customers)
                  </span>
                </div>
              </RevealDiv>

              {/* Instant Purchase Widget */}
              {product && (
                <RevealDiv delay={240}>
                  <div id="order-section">
                    <ProductOrdering product={product} />
                  </div>
                </RevealDiv>
              )}
            </div>

            {/* Right Product Cutout Column with Soft Radial Spotlight */}
            <div className="lp-hero-image-col" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <RevealDiv delay={100} style={{ width: '100%' }}>
                <div className="lp-product-spotlight">
                  <SafeImage
                    src={page.heroImageUrl}
                    fallbackSrc={product?.images?.[0]?.url}
                    alt={product?.name || page.title}
                    className="lp-cutout-img"
                  />
                  <div className="lp-floating-pill">
                    <span style={{ color: 'var(--color-success)', fontWeight: 800 }}>✓</span>
                    <span>100% Genuine Guaranteed</span>
                  </div>
                </div>
              </RevealDiv>
            </div>
          </div>
        </div>
      </section>

      {/* Trust Grid Bar */}
      <section style={{ borderTop: '1px solid #f1f5f9', borderBottom: '1px solid #f1f5f9', padding: '24px 20px', background: '#ffffff' }}>
        <div style={{ maxWidth: 1180, margin: '0 auto' }}>
          <div className="lp-trust-grid">
            <div className="lp-trust-pill">
              <span style={{ fontSize: '1.25rem' }}>💵</span>
              <span>Cash on Delivery</span>
            </div>
            <div className="lp-trust-pill">
              <span style={{ fontSize: '1.25rem' }}>🚚</span>
              <span>Nationwide Fast Shipping</span>
            </div>
            <div className="lp-trust-pill">
              <span style={{ fontSize: '1.25rem' }}>🛡️</span>
              <span>Quality Inspection Check</span>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Sections (Benefits, Features, Reviews, FAQ, Gallery) */}
      {otherSections.map((sec) => {
        switch (sec.type) {
          case 'benefits': {
            const items = (sec.data.items as string[]) || [];
            const title = (sec.data.title as string) || 'Why Customers Choose This';
            if (items.length === 0) return null;
            return (
              <section key={sec.id} className="lp-section" style={{ padding: '80px 20px', background: '#ffffff' }}>
                <div style={{ maxWidth: 1180, margin: '0 auto' }}>
                  <RevealDiv>
                    <h2 className="lp-section-title">{title}</h2>
                  </RevealDiv>
                  <div className="lp-card-grid">
                    {items.map((item, idx) => (
                      <RevealDiv key={idx} delay={idx * 60} className="lp-feature-card">
                        <div className="lp-card-icon">✓</div>
                        <p style={{ margin: 0, fontSize: '1rem', lineHeight: 1.6, fontWeight: 500, color: '#1e293b' }}>
                          {item}
                        </p>
                      </RevealDiv>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          case 'features': {
            const items = (sec.data.items as string[]) || [];
            const title = (sec.data.title as string) || 'Product Specifications & Highlights';
            if (items.length === 0) return null;
            return (
              <section key={sec.id} className="lp-section" style={{ padding: '80px 20px', background: '#f8fafc' }}>
                <div style={{ maxWidth: 880, margin: '0 auto' }}>
                  <RevealDiv>
                    <h2 className="lp-section-title">{title}</h2>
                  </RevealDiv>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {items.map((item, idx) => (
                      <RevealDiv key={idx} delay={idx * 50} className="lp-spec-row">
                        <span className="lp-spec-num">{String(idx + 1).padStart(2, '0')}</span>
                        <span style={{ fontSize: '1rem', lineHeight: 1.5, color: '#1e293b' }}>{item}</span>
                      </RevealDiv>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          case 'testimonials': {
            const items = (sec.data.items as Array<{ name: string; text: string; rating: number }>) || [];
            const title = (sec.data.title as string) || 'Real Customer Experiences';
            if (items.length === 0) return null;
            return (
              <section key={sec.id} className="lp-section" style={{ padding: '80px 20px', background: '#ffffff' }}>
                <div style={{ maxWidth: 1180, margin: '0 auto' }}>
                  <RevealDiv>
                    <h2 className="lp-section-title">{title}</h2>
                  </RevealDiv>
                  <div className="lp-card-grid">
                    {items.map((review, idx) => (
                      <RevealDiv key={idx} delay={idx * 80} className="lp-testimonial-card">
                        <div style={{ color: '#f59e0b', fontSize: '1rem', marginBottom: 12 }}>
                          {'★'.repeat(review.rating || 5)}
                        </div>
                        <p style={{ fontSize: '0.95rem', lineHeight: 1.6, color: '#334155', fontStyle: 'italic', marginBottom: 16 }}>
                          &ldquo;{review.text}&rdquo;
                        </p>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>{review.name}</span>
                          <span style={{ fontSize: '0.75rem', color: 'var(--color-success)', fontWeight: 600 }}>
                            ✓ Verified Buyer
                          </span>
                        </div>
                      </RevealDiv>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          case 'gallery': {
            if (!product) return null;
            const extraUrls = (sec.data.urls as string[]) || [];
            const allImages = [...product.images.map((img) => img.url), ...extraUrls].slice(0, 8);
            if (allImages.length === 0) return null;
            return (
              <section key={sec.id} className="lp-section" style={{ padding: '80px 20px', background: '#f8fafc' }}>
                <div style={{ maxWidth: 1180, margin: '0 auto' }}>
                  <RevealDiv>
                    <h2 className="lp-section-title">Product Image Gallery</h2>
                  </RevealDiv>
                  <div className="lp-gallery-grid">
                    {allImages.map((url, idx) => (
                      <RevealDiv key={idx} delay={idx * 60} className="lp-gallery-card">
                        <SafeImage
                          src={url}
                          fallbackSrc={product.images?.[0]?.url}
                          alt={`${product.name} detail ${idx + 1}`}
                          loading="lazy"
                        />
                      </RevealDiv>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          case 'faq': {
            const items = (sec.data.items as string[]) || [];
            const title = (sec.data.title as string) || 'Frequently Asked Questions';
            if (items.length === 0) return null;
            return (
              <section key={sec.id} className="lp-section" style={{ padding: '80px 20px', background: '#ffffff' }}>
                <div style={{ maxWidth: 800, margin: '0 auto' }}>
                  <RevealDiv>
                    <h2 className="lp-section-title">{title}</h2>
                  </RevealDiv>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    {items.map((item, idx) => (
                      <RevealDiv key={idx} delay={idx * 50} className="lp-faq-item">
                        <div style={{ fontWeight: 700, fontSize: '1rem', color: '#0f172a', marginBottom: 4 }}>
                          {item}
                        </div>
                        <div style={{ fontSize: '0.9rem', color: '#64748b', lineHeight: 1.5 }}>
                          All orders are processed swiftly with Cash on Delivery options across Bangladesh. You can check the package before finalizing payment.
                        </div>
                      </RevealDiv>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          default:
            return null;
        }
      })}

      {/* Final Action CTA Block */}
      {product && (
        <section style={{ padding: '80px 20px', background: '#f1f5f9' }}>
          <div style={{ maxWidth: 700, margin: '0 auto', textAlign: 'center' }}>
            <RevealDiv>
              <h2 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: 12, color: '#0f172a' }}>
                {(ctaSection?.data?.heading as string) || 'Ready to Experience the Quality?'}
              </h2>
              <p style={{ fontSize: '1.05rem', color: '#475569', marginBottom: 32 }}>
                {(ctaSection?.data?.text as string) ||
                  'Place your order now with Cash on Delivery and enjoy fast home delivery.'}
              </p>
              <ProductOrdering product={product} ctaText={(ctaSection?.data?.buttonText as string) || 'অর্ডার করতে চাই'} />
            </RevealDiv>
          </div>
        </section>
      )}

      {/* Persistent Floating Sticky Bar */}
      {product && <StickyOrderBar product={product} />}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   TEMPLATE B: "Problem-Agitation-Solution"
   Story-driven transformation layout with stats bar,
   comparison matrix, process steps, and bold hierarchy.
   ═══════════════════════════════════════════════════ */
function TemplateB({ page }: { page: LandingPageData }) {
  const product = page.product;
  const sections = getSections(page.content);
  const heroSection = sections.find((s) => s.type === 'hero' && s.enabled);
  const otherSections = sections
    .filter((s) => s.type !== 'hero' && s.type !== 'cta' && s.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const ctaSection = sections.find((s) => s.type === 'cta' && s.enabled);

  const heroHeading = (heroSection?.data?.heading as string) || page.title;
  const heroSubheading = (heroSection?.data?.subheading as string) || page.subtitle || '';
  const heroImageUrl = page.heroImageUrl || product?.images?.[0]?.url || '';

  const scrollToOrder = () => {
    const el = document.getElementById('order-section');
    if (el) el.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <div className="lp-template-b" style={{ background: '#ffffff', color: '#1e293b' }}>
      {/* Editorial Hero */}
      <section className="lp-hero-section" style={{ padding: '80px 20px 64px', background: '#ffffff' }}>
        <div className="lp-editorial-hero-container" style={{ maxWidth: 1080, margin: '0 auto', textAlign: 'center' }}>
          <RevealDiv className="lp-editorial-badge-wrap">
            <div className="lp-badge" style={{ background: '#fef3c7', color: '#b45309', margin: '0 auto 16px' }}>
              ⚡ The Smarter Choice
            </div>
          </RevealDiv>

          <RevealDiv delay={60} className="lp-editorial-title-wrap">
            <h1 className="lp-heading-gradient" style={{ margin: '0 auto 20px', maxWidth: 720 }}>
              {heroHeading}
            </h1>
          </RevealDiv>

          {heroSubheading && (
            <RevealDiv delay={120} className="lp-editorial-subheading-wrap">
              <p style={{ fontSize: '1.2rem', color: '#64748b', maxWidth: 640, margin: '0 auto 36px', lineHeight: 1.6 }}>
                {heroSubheading}
              </p>
            </RevealDiv>
          )}

          {/* Large Hero Cutout Spotlight */}
          <RevealDiv delay={180} className="lp-editorial-image-wrap">
            <div className="lp-product-spotlight" style={{ maxWidth: 700, margin: '0 auto 40px' }}>
              <SafeImage
                src={page.heroImageUrl}
                fallbackSrc={product?.images?.[0]?.url}
                alt={product?.name || page.title}
                className="lp-cutout-img"
                style={{ maxHeight: 420 }}
              />
            </div>
          </RevealDiv>

          <RevealDiv delay={240} className="lp-editorial-btn-wrap">
            <div style={{ display: 'flex', justifyContent: 'center', gap: 16 }}>
              <button
                type="button"
                onClick={scrollToOrder}
                className="lp-order-btn"
                style={{
                  padding: '16px 36px',
                  borderRadius: 12,
                  background: 'var(--color-accent)',
                  color: '#ffffff',
                  fontSize: '1.1rem',
                  fontWeight: 700,
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 8px 24px rgba(37,99,235,0.3)',
                }}
              >
                অর্ডার করতে চাই
              </button>
            </div>
          </RevealDiv>
        </div>
      </section>

      {/* Stats Counter Bar */}
      <section style={{ background: '#0f172a', color: '#ffffff', padding: '40px 20px' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>
          <div className="lp-stats-grid">
            <div>
              <div style={{ fontSize: '2.2rem', fontWeight: 800, color: 'var(--color-accent)' }}>10,000+</div>
              <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Orders Delivered</div>
            </div>
            <div>
              <div style={{ fontSize: '2.2rem', fontWeight: 800, color: '#f59e0b' }}>4.9 ★</div>
              <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Customer Rating</div>
            </div>
            <div>
              <div style={{ fontSize: '2.2rem', fontWeight: 800, color: '#10b981' }}>24h</div>
              <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Fast Dispatch</div>
            </div>
            <div>
              <div style={{ fontSize: '2.2rem', fontWeight: 800, color: '#a855f7' }}>100%</div>
              <div style={{ fontSize: '0.85rem', color: '#94a3b8' }}>Authentic Quality</div>
            </div>
          </div>
        </div>
      </section>

      {/* Comparison Matrix ("Why Ours vs Ordinary") */}
      <section style={{ padding: '80px 20px', background: '#fafafa' }}>
        <div style={{ maxWidth: 900, margin: '0 auto' }}>
          <RevealDiv>
            <h2 className="lp-section-title">Why Choose Ours vs Ordinary Products</h2>
          </RevealDiv>
          <RevealDiv delay={80}>
            <div className="lp-comparison-table">
              <div className="lp-comparison-header">
                <div>Key Features</div>
                <div style={{ color: 'var(--color-accent)', fontWeight: 800 }}>Our Premium Product</div>
                <div style={{ color: '#94a3b8' }}>Ordinary Alternatives</div>
              </div>
              <div className="lp-comparison-row">
                <div>Material & Build Quality</div>
                <div style={{ color: 'var(--color-success)', fontWeight: 700 }}>✓ 100% Genuine Direct Import</div>
                <div style={{ color: '#94a3b8' }}>✗ Low-grade copies</div>
              </div>
              <div className="lp-comparison-row">
                <div>Quality Inspection</div>
                <div style={{ color: 'var(--color-success)', fontWeight: 700 }}>✓ Verified before packing</div>
                <div style={{ color: '#94a3b8' }}>✗ Unchecked shipments</div>
              </div>
              <div className="lp-comparison-row">
                <div>Payment & Trust</div>
                <div style={{ color: 'var(--color-success)', fontWeight: 700 }}>✓ Cash on Delivery at doorstep</div>
                <div style={{ color: '#94a3b8' }}>✗ Forced advance payments</div>
              </div>
              <div className="lp-comparison-row">
                <div>Customer Protection</div>
                <div style={{ color: 'var(--color-success)', fontWeight: 700 }}>✓ 100% Satisfaction Guarantee</div>
                <div style={{ color: '#94a3b8' }}>✗ No after-sales support</div>
              </div>
            </div>
          </RevealDiv>
        </div>
      </section>

      {/* How it Works / 3 Step Progression */}
      <section style={{ padding: '80px 20px', background: '#ffffff' }}>
        <div style={{ maxWidth: 1080, margin: '0 auto' }}>
          <RevealDiv>
            <h2 className="lp-section-title">How It Works in 3 Simple Steps</h2>
          </RevealDiv>
          <div className="lp-card-grid">
            <RevealDiv delay={0} className="lp-feature-card">
              <div className="lp-step-num">1</div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '12px 0 8px' }}>Place Your Order</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#64748b', lineHeight: 1.5 }}>
                Fill out the simple checkout form with your phone and delivery address. No advance payment required.
              </p>
            </RevealDiv>
            <RevealDiv delay={80} className="lp-feature-card">
              <div className="lp-step-num">2</div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '12px 0 8px' }}>Fast Verification & Dispatch</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#64748b', lineHeight: 1.5 }}>
                Our team confirms your order details and hands over the package to our trusted courier partners.
              </p>
            </RevealDiv>
            <RevealDiv delay={160} className="lp-feature-card">
              <div className="lp-step-num">3</div>
              <h3 style={{ fontSize: '1.15rem', fontWeight: 700, margin: '12px 0 8px' }}>Receive & Pay</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: '#64748b', lineHeight: 1.5 }}>
                Receive your package at your doorstep, verify the contents, and pay safely in cash.
              </p>
            </RevealDiv>
          </div>
        </div>
      </section>

      {/* Testimonials & FAQs */}
      {otherSections.map((sec) => {
        if (sec.type === 'testimonials') {
          const items = (sec.data.items as Array<{ name: string; text: string; rating: number }>) || [];
          if (items.length === 0) return null;
          return (
            <section key={sec.id} style={{ padding: '80px 20px', background: '#f8fafc' }}>
              <div style={{ maxWidth: 1080, margin: '0 auto' }}>
                <RevealDiv>
                  <h2 className="lp-section-title">Customer Feedback</h2>
                </RevealDiv>
                <div className="lp-card-grid">
                  {items.map((rev, i) => (
                    <RevealDiv key={i} delay={i * 80} className="lp-testimonial-card">
                      <div style={{ color: '#f59e0b', marginBottom: 8 }}>{'★'.repeat(rev.rating || 5)}</div>
                      <p style={{ fontStyle: 'italic', fontSize: '0.95rem', color: '#334155', marginBottom: 12 }}>
                        &ldquo;{rev.text}&rdquo;
                      </p>
                      <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>— {rev.name}</div>
                    </RevealDiv>
                  ))}
                </div>
              </div>
            </section>
          );
        }
        if (sec.type === 'faq') {
          const items = (sec.data.items as string[]) || [];
          if (items.length === 0) return null;
          return (
            <section key={sec.id} style={{ padding: '80px 20px', background: '#ffffff' }}>
              <div style={{ maxWidth: 800, margin: '0 auto' }}>
                <RevealDiv>
                  <h2 className="lp-section-title">Answers to Common Questions</h2>
                </RevealDiv>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  {items.map((q, i) => (
                    <RevealDiv key={i} delay={i * 50} className="lp-faq-item">
                      <div style={{ fontWeight: 700, marginBottom: 4 }}>{q}</div>
                      <div style={{ fontSize: '0.9rem', color: '#64748b' }}>
                        We ensure complete transparency and quick delivery with nationwide Cash on Delivery service.
                      </div>
                    </RevealDiv>
                  ))}
                </div>
              </div>
            </section>
          );
        }
        return null;
      })}

      {/* Dedicated Order Section */}
      {product && (
        <section id="order-section" style={{ padding: '80px 20px', background: '#f8fafc' }}>
          <div style={{ maxWidth: 640, margin: '0 auto' }}>
            <RevealDiv>
              <div style={{ textAlign: 'center', marginBottom: 28 }}>
                <h2 style={{ fontSize: '2rem', fontWeight: 800, margin: '0 0 8px' }}>
                  {(ctaSection?.data?.heading as string) || 'Order Yours Right Now'}
                </h2>
                <p style={{ color: '#64748b' }}>
                  {(ctaSection?.data?.text as string) || 'Complete your delivery details below to confirm.'}
                </p>
              </div>
              <ProductOrdering product={product} />
            </RevealDiv>
          </div>
        </section>
      )}

      {/* Sticky Order Bar */}
      {product && <StickyOrderBar product={product} />}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   TEMPLATE C: "Minimalist Luxe"
   Atmospheric dark canvas (#090d16), metallic gradients,
   luminous halo glow for transparent cutouts, glassmorphism card.
   ═══════════════════════════════════════════════════ */
function TemplateC({ page }: { page: LandingPageData }) {
  const product = page.product;
  const sections = getSections(page.content);
  const heroSection = sections.find((s) => s.type === 'hero' && s.enabled);
  const otherSections = sections
    .filter((s) => s.type !== 'hero' && s.type !== 'cta' && s.enabled)
    .sort((a, b) => a.sortOrder - b.sortOrder);
  const ctaSection = sections.find((s) => s.type === 'cta' && s.enabled);

  const heroHeading = (heroSection?.data?.heading as string) || page.title;
  const heroSubheading = (heroSection?.data?.subheading as string) || page.subtitle || '';
  const heroImageUrl = page.heroImageUrl || product?.images?.[0]?.url || '';

  return (
    <div className="lp-template-c" style={{ background: '#090d16', color: '#ffffff' }}>
      {/* Luxury Dark Hero */}
      <section className="lp-hero-section" style={{ padding: '80px 20px 80px', position: 'relative', overflow: 'hidden' }}>
        <div style={{ maxWidth: 1180, margin: '0 auto' }}>
          <div className="lp-hero-grid">
            {/* Left Content */}
            <div className="lp-hero-content-col" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'center' }}>
              <RevealDiv>
                <div
                  className="lp-badge"
                  style={{
                    background: 'rgba(255,255,255,0.08)',
                    color: '#e2e8f0',
                    border: '1px solid rgba(255,255,255,0.15)',
                  }}
                >
                  ✨ Exclusive Collection
                </div>
              </RevealDiv>

              <RevealDiv delay={60}>
                <h1
                  style={{
                    fontSize: 'clamp(2.2rem, 5vw, 3.4rem)',
                    fontWeight: 800,
                    lineHeight: 1.1,
                    letterSpacing: '-0.03em',
                    margin: '16px 0 16px',
                    background: 'linear-gradient(135deg, #ffffff 40%, #94a3b8 100%)',
                    WebkitBackgroundClip: 'text',
                    WebkitTextFillColor: 'transparent',
                    maxWidth: 680,
                  }}
                >
                  {heroHeading}
                </h1>
              </RevealDiv>

              {heroSubheading && (
                <RevealDiv delay={120}>
                  <p style={{ fontSize: '1.15rem', color: '#94a3b8', lineHeight: 1.6, marginBottom: 24, maxWidth: 620 }}>
                    {heroSubheading}
                  </p>
                </RevealDiv>
              )}

              {/* VIP Guarantees */}
              <RevealDiv delay={180}>
                <div style={{ display: 'flex', gap: 20, marginBottom: 32, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: '#cbd5e1' }}>
                    <span style={{ color: '#10b981' }}>✓</span> 100% Original
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: '#cbd5e1' }}>
                    <span style={{ color: '#10b981' }}>✓</span> Express COD
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', color: '#cbd5e1' }}>
                    <span style={{ color: '#10b981' }}>✓</span> Premium Packaging
                  </div>
                </div>
              </RevealDiv>

              {/* Glassmorphic Order Widget */}
              {product && (
                <RevealDiv delay={240}>
                  <div id="order-section">
                    <ProductOrdering product={product} theme="dark" />
                  </div>
                </RevealDiv>
              )}
            </div>

            {/* Right Product Cutout with Luminous Halo */}
            <div className="lp-hero-image-col" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <RevealDiv delay={100} style={{ width: '100%' }}>
                <div
                  className="lp-product-spotlight"
                  style={{
                    background:
                      'radial-gradient(circle at 50% 50%, rgba(255,255,255,0.08) 0%, rgba(255,255,255,0.01) 60%, transparent 80%)',
                  }}
                >
                  <SafeImage
                    src={page.heroImageUrl}
                    fallbackSrc={product?.images?.[0]?.url}
                    alt={product?.name || page.title}
                    className="lp-cutout-img"
                    style={{ filter: 'drop-shadow(0 25px 40px rgba(0,0,0,0.7))' }}
                  />
                  <div
                    className="lp-floating-pill"
                    style={{
                      background: 'rgba(17,24,39,0.85)',
                      color: '#ffffff',
                      border: '1px solid rgba(255,255,255,0.12)',
                    }}
                  >
                    <span>💎 Premium Craftsmanship</span>
                  </div>
                </div>
              </RevealDiv>
            </div>
          </div>
        </div>
      </section>

      {/* Dynamic Sections (Dark Mode Card Styling) */}
      {otherSections.map((sec) => {
        switch (sec.type) {
          case 'benefits': {
            const items = (sec.data.items as string[]) || [];
            const title = (sec.data.title as string) || 'Distinctive Advantages';
            if (items.length === 0) return null;
            return (
              <section key={sec.id} style={{ padding: '80px 20px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                <div style={{ maxWidth: 1180, margin: '0 auto' }}>
                  <RevealDiv>
                    <h2 style={{ fontSize: '2rem', fontWeight: 800, textAlign: 'center', marginBottom: 48, color: '#ffffff' }}>
                      {title}
                    </h2>
                  </RevealDiv>
                  <div className="lp-card-grid">
                    {items.map((item, idx) => (
                      <RevealDiv
                        key={idx}
                        delay={idx * 60}
                        style={{
                          background: 'rgba(255,255,255,0.03)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          borderRadius: 16,
                          padding: 24,
                          display: 'flex',
                          gap: 16,
                          alignItems: 'flex-start',
                        }}
                      >
                        <div
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: '50%',
                            background: 'rgba(16,185,129,0.15)',
                            color: '#10b981',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            fontWeight: 800,
                            flexShrink: 0,
                          }}
                        >
                          ✓
                        </div>
                        <p style={{ margin: 0, fontSize: '0.95rem', color: '#cbd5e1', lineHeight: 1.6 }}>{item}</p>
                      </RevealDiv>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          case 'testimonials': {
            const items = (sec.data.items as Array<{ name: string; text: string; rating: number }>) || [];
            const title = (sec.data.title as string) || 'Patron Testimonials';
            if (items.length === 0) return null;
            return (
              <section key={sec.id} style={{ padding: '80px 20px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
                <div style={{ maxWidth: 1180, margin: '0 auto' }}>
                  <RevealDiv>
                    <h2 style={{ fontSize: '2rem', fontWeight: 800, textAlign: 'center', marginBottom: 48, color: '#ffffff' }}>
                      {title}
                    </h2>
                  </RevealDiv>
                  <div className="lp-card-grid">
                    {items.map((rev, idx) => (
                      <RevealDiv
                        key={idx}
                        delay={idx * 80}
                        style={{
                          background: 'rgba(255,255,255,0.03)',
                          border: '1px solid rgba(255,255,255,0.08)',
                          borderRadius: 16,
                          padding: 28,
                        }}
                      >
                        <div style={{ color: '#f59e0b', fontSize: '1rem', marginBottom: 12 }}>
                          {'★'.repeat(rev.rating || 5)}
                        </div>
                        <p style={{ fontSize: '0.95rem', color: '#94a3b8', fontStyle: 'italic', lineHeight: 1.6, marginBottom: 16 }}>
                          &ldquo;{rev.text}&rdquo;
                        </p>
                        <div style={{ fontWeight: 700, fontSize: '0.85rem', color: '#ffffff' }}>— {rev.name}</div>
                      </RevealDiv>
                    ))}
                  </div>
                </div>
              </section>
            );
          }

          default:
            return null;
        }
      })}

      {/* Bottom Order CTA */}
      {product && (
        <section style={{ padding: '80px 20px', borderTop: '1px solid rgba(255,255,255,0.05)' }}>
          <div style={{ maxWidth: 640, margin: '0 auto', textAlign: 'center' }}>
            <RevealDiv>
              <h2 style={{ fontSize: '2rem', fontWeight: 800, marginBottom: 12, color: '#ffffff' }}>
                {(ctaSection?.data?.heading as string) || 'Claim Your Exclusive Order'}
              </h2>
              <p style={{ color: '#94a3b8', marginBottom: 32 }}>
                {(ctaSection?.data?.text as string) || 'Direct delivery right to your door with full payment on delivery.'}
              </p>
              <ProductOrdering product={product} theme="dark" />
            </RevealDiv>
          </div>
        </section>
      )}

      {/* Sticky Bar */}
      {product && <StickyOrderBar product={product} />}
    </div>
  );
}

/* ═══════════════════════════════════════════════════
   MAIN LANDING PAGE SHELL
   ═══════════════════════════════════════════════════ */
export interface LandingClientProps {
  initialPage?: LandingPageData | null;
  initialSlug?: string;
}

export default function LandingPage({ initialPage, initialSlug }: LandingClientProps = {}) {
  const params = useParams();
  const rawSlug = (initialSlug || params?.slug) as string;
  let cleanSlug = rawSlug || '';
  try {
    cleanSlug = decodeURIComponent(rawSlug).trim();
  } catch {
    cleanSlug = rawSlug?.trim() || '';
  }
  const [page, setPage] = useState<LandingPageData | null>(initialPage ?? null);
  const [loading, setLoading] = useState(!initialPage);
  const [error, setError] = useState(false);

  useEffect(() => {
    if (!cleanSlug) return;
    if (page && (
      page.slug === cleanSlug ||
      page.slug === rawSlug ||
      page.id === cleanSlug ||
      page.id === rawSlug ||
      encodeURIComponent(page.slug) === cleanSlug
    )) {
      setLoading(false);
      return;
    }
    setLoading(true);
    apiFetch<LandingPageData>(`/api/landing/${encodeURIComponent(cleanSlug)}`)
      .then((data: LandingPageData) => {
        setPage(data);
        setError(false);
        if (data?.product) {
          trackViewItem({
            id: data.product.id,
            name: data.product.name,
            price: Number(data.product.finalPrice) || Number(data.product.regularPrice) || 0,
            category: data.product.category?.name || 'Landing Pages',
          });
        }
      })
      .catch(() => setError(true))
      .finally(() => setLoading(false));
  }, [cleanSlug, rawSlug]);

  const trackedLpRef = useRef(false);
  useEffect(() => {
    if (page?.product && !trackedLpRef.current) {
      trackedLpRef.current = true;
      trackViewItem({
        id: page.product.id,
        name: page.product.name,
        price: Number(page.product.finalPrice) || Number(page.product.regularPrice) || 0,
        category: page.product.category?.name || 'Landing Pages',
      });
    }
  }, [page?.product?.id]);

  useEffect(() => {
    if (page) {
      document.title = `${page.title} | Order Now`;
      const metaDesc = document.querySelector('meta[name="description"]');
      if (metaDesc && page.metaDescription) metaDesc.setAttribute('content', page.metaDescription);
      const ogTitle = document.querySelector('meta[property="og:title"]');
      if (ogTitle) ogTitle.setAttribute('content', page.title);
      const ogDesc = document.querySelector('meta[property="og:description"]');
      if (ogDesc && page.metaDescription) ogDesc.setAttribute('content', page.metaDescription);
      if (page.product?.images?.[0]) {
        const ogImage = document.querySelector('meta[property="og:image"]');
        if (ogImage) ogImage.setAttribute('content', page.product.images[0].url);
      }
    }
  }, [page]);

  if (loading)
    return (
      <div style={{ padding: '120px 20px', textAlign: 'center', color: 'var(--color-text-muted)' }}>
        Loading landing page...
      </div>
    );

  if (error || !page)
    return (
      <div style={{ padding: '120px 20px', textAlign: 'center' }}>
        <h2 style={{ marginBottom: 12 }}>Landing Page Not Found</h2>
        <Link href="/" style={{ color: 'var(--color-accent)', fontWeight: 600 }}>
          Return to Storefront
        </Link>
      </div>
    );

  return (
    <>
      <style>{`
        /* ── Design System CSS Tokens & Utilities ── */
        .lp-reveal { opacity: 0; transform: translateY(24px); transition: opacity 0.5s cubic-bezier(0.16, 1, 0.3, 1), transform 0.5s cubic-bezier(0.16, 1, 0.3, 1); }
        .lp-reveal.lp-visible { opacity: 1; transform: translateY(0); }
        .lp-order-btn {
          position: relative;
          overflow: hidden;
          will-change: transform, box-shadow;
          transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s ease, filter 0.2s ease;
        }
        .lp-order-btn:hover {
          filter: brightness(1.06);
          transform: translateY(-2px);
          box-shadow: 0 10px 28px rgba(37,99,235,0.42);
        }
        .lp-order-btn:active {
          transform: scale(0.95) !important;
        }
        .lp-order-btn::after {
          content: '';
          position: absolute;
          top: -60%;
          left: -120%;
          width: 60%;
          height: 220%;
          background: linear-gradient(
            90deg,
            rgba(255, 255, 255, 0) 0%,
            rgba(255, 255, 255, 0.2) 20%,
            rgba(255, 255, 255, 0.65) 50%,
            rgba(255, 255, 255, 0.2) 80%,
            rgba(255, 255, 255, 0) 100%
          );
          transform: rotate(25deg);
          pointer-events: none;
          animation: lpBtnShimmer 2.8s ease-in-out infinite;
        }
        @keyframes lpBtnShimmer {
          0% { left: -120%; }
          35% { left: 220%; }
          100% { left: 220%; }
        }

        /* Typography & Headings */
        .lp-heading-gradient {
          font-size: clamp(2.2rem, 5vw, 3.5rem);
          font-weight: 800;
          line-height: 1.12;
          letter-spacing: -0.03em;
          background: linear-gradient(135deg, #0f172a 30%, #475569 100%);
          -webkit-background-clip: text;
          -webkit-text-fill-color: transparent;
        }

        .lp-badge {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 6px 14px;
          border-radius: 9999px;
          font-size: 0.78rem;
          font-weight: 700;
          letter-spacing: 0.05em;
          text-transform: uppercase;
        }

        .lp-section-title {
          font-size: clamp(1.8rem, 3.5vw, 2.4rem);
          font-weight: 800;
          letter-spacing: -0.02em;
          text-align: center;
          margin: 0 0 48px;
          color: inherit;
        }

        /* Hero Layout Grid */
        .lp-hero-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 48px;
          align-items: center;
        }
        .lp-hero-content-col {
          order: 1;
        }
        .lp-hero-image-col {
          order: 2;
        }

        /* Product Cutout Radial Spotlight */
        .lp-product-spotlight {
          position: relative;
          display: flex;
          align-items: center;
          justify-content: center;
          padding: 32px 24px;
          border-radius: 20px;
          overflow: hidden;
          background: radial-gradient(circle at 50% 50%, rgba(37,99,235,0.08) 0%, rgba(37,99,235,0.02) 50%, transparent 70%);
          border: 1px solid rgba(0, 0, 0, 0.06);
          box-shadow: 0 16px 36px rgba(0, 0, 0, 0.08);
          transition: transform 0.3s ease, box-shadow 0.3s ease;
        }

        .lp-template-c .lp-product-spotlight {
          border: 1px solid rgba(255, 255, 255, 0.1);
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.45);
        }

        .lp-cutout-img {
          width: 100%;
          max-height: 480px;
          object-fit: contain;
          border-radius: 16px;
          filter: drop-shadow(0 20px 30px rgba(0,0,0,0.12));
          transition: transform 0.4s ease;
          display: block;
        }
        .lp-cutout-img:hover {
          transform: scale(1.02);
        }

        .lp-floating-pill {
          position: absolute;
          bottom: 14px;
          left: 50%;
          transform: translateX(-50%);
          display: flex;
          align-items: center;
          gap: 6px;
          padding: 8px 16px;
          border-radius: 9999px;
          background: rgba(255,255,255,0.95);
          backdrop-filter: blur(8px);
          box-shadow: 0 8px 24px rgba(0,0,0,0.12);
          font-size: 0.8rem;
          font-weight: 700;
          color: #0f172a;
          white-space: nowrap;
          z-index: 10;
          pointer-events: none;
        }

        /* Trust Grid */
        .lp-trust-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 16px;
        }
        .lp-trust-pill {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 10px;
          padding: 12px 16px;
          border-radius: 12px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          font-size: 0.85rem;
          font-weight: 700;
          color: #1e293b;
        }

        /* Cards & Grid */
        .lp-card-grid {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(280px, 1fr));
          gap: 24px;
        }

        .lp-feature-card {
          padding: 28px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          display: flex;
          gap: 16px;
          align-items: flex-start;
          transition: all 0.2s ease;
        }
        .lp-feature-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 12px 32px rgba(0,0,0,0.06);
          border-color: #cbd5e1;
        }

        .lp-card-icon {
          width: 32px;
          height: 32px;
          border-radius: 8px;
          background: rgba(37,99,235,0.1);
          color: var(--color-accent);
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          flex-shrink: 0;
        }

        .lp-spec-row {
          display: flex;
          align-items: center;
          gap: 16px;
          padding: 18px 24px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
        }
        .lp-spec-num {
          font-weight: 800;
          font-size: 0.85rem;
          color: var(--color-accent);
          min-width: 24px;
        }

        .lp-testimonial-card {
          padding: 28px;
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          box-shadow: 0 4px 16px rgba(0,0,0,0.04);
        }

        .lp-faq-item {
          padding: 20px 24px;
          background: #f8fafc;
          border: 1px solid #e2e8f0;
          border-radius: 12px;
        }

        .lp-gallery-grid {
          display: grid;
          grid-template-columns: repeat(auto-fill, minmax(240px, 1fr));
          gap: 16px;
        }
        .lp-gallery-card {
          border-radius: 16px;
          overflow: hidden;
          aspect-ratio: 1;
          border: 1px solid #e2e8f0;
          background: #ffffff;
        }
        .lp-gallery-card img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.3s ease;
        }
        .lp-gallery-card:hover img {
          transform: scale(1.04);
        }

        /* Stats Grid (Template B) */
        .lp-stats-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 24px;
          text-align: center;
        }

        .lp-step-num {
          width: 36px;
          height: 36px;
          border-radius: 10px;
          background: var(--color-accent);
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: center;
          font-weight: 800;
          font-size: 1.1rem;
        }

        /* Comparison Table */
        .lp-comparison-table {
          background: #ffffff;
          border: 1px solid #e2e8f0;
          border-radius: 16px;
          overflow: hidden;
          box-shadow: 0 8px 24px rgba(0,0,0,0.04);
        }
        .lp-comparison-header {
          display: grid;
          grid-template-columns: 2fr 1.5fr 1.5fr;
          padding: 18px 24px;
          background: #f8fafc;
          border-bottom: 2px solid #e2e8f0;
          font-weight: 700;
          font-size: 0.95rem;
        }
        .lp-comparison-row {
          display: grid;
          grid-template-columns: 2fr 1.5fr 1.5fr;
          padding: 16px 24px;
          border-bottom: 1px solid #f1f5f9;
          font-size: 0.9rem;
          align-items: center;
        }

        /* Sticky Persistent Bar */
        .lp-sticky-bar {
          position: fixed;
          bottom: 0;
          left: 0;
          right: 0;
          z-index: 50;
          background: rgba(255,255,255,0.96);
          backdrop-filter: blur(12px);
          border-top: 1px solid var(--color-border);
          box-shadow: 0 -4px 24px rgba(0,0,0,0.08);
          padding: 10px 16px;
          animation: lpSlideUp 0.25s ease-out;
        }
        .lp-sticky-bar-inner {
          max-width: 900px;
          margin: 0 auto;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 16px;
        }

        @keyframes lpSlideUp {
          from { transform: translateY(100%); }
          to { transform: translateY(0); }
        }

        /* Responsive Breakpoints */
        @media (max-width: 900px) {
          .lp-hero-grid {
            grid-template-columns: 1fr;
            gap: 20px;
          }
          .lp-hero-image-col {
            order: 1 !important;
            margin-bottom: 8px;
            width: 100%;
            display: flex;
            justify-content: center;
          }
          .lp-hero-content-col {
            order: 2 !important;
          }
          .lp-product-spotlight {
            padding: 16px 12px;
          }
          .lp-cutout-img {
            max-height: 420px;
          }
          .lp-editorial-hero-container {
            display: flex;
            flex-direction: column;
          }
          .lp-editorial-image-wrap {
            order: 1 !important;
            margin-bottom: 12px;
            width: 100%;
          }
          .lp-editorial-badge-wrap {
            order: 2 !important;
          }
          .lp-editorial-title-wrap {
            order: 3 !important;
          }
          .lp-editorial-subheading-wrap {
            order: 4 !important;
          }
          .lp-editorial-btn-wrap {
            order: 5 !important;
          }
          .lp-trust-grid, .lp-stats-grid { grid-template-columns: 1fr 1fr; gap: 12px; }
          .lp-comparison-header, .lp-comparison-row { grid-template-columns: 1.5fr 1fr 1fr; padding: 12px 16px; font-size: 0.8rem; }
          .lp-header-phone { display: none; }
        }

        /* Mobile Sizing & Rounded Card Design (max-width: 640px / 375px - 430px) */
        @media (max-width: 640px) {
          .lp-hero-section {
            padding-top: 16px !important;
            padding-bottom: 32px !important;
            padding-left: 10px !important;
            padding-right: 10px !important;
          }
          .lp-hero-grid {
            gap: 16px !important;
          }
          .lp-hero-image-col {
            width: 100% !important;
            padding: 0 !important;
            margin-bottom: 6px !important;
          }
          .lp-product-spotlight {
            width: 100% !important;
            max-width: 95% !important;
            margin: 0 auto !important;
            padding: 0 !important;
            border-radius: 16px !important;
            overflow: hidden !important;
            box-shadow: 0 14px 32px rgba(0, 0, 0, 0.45) !important;
            border: 1px solid rgba(255, 255, 255, 0.1) !important;
          }
          .lp-template-a .lp-product-spotlight,
          .lp-template-b .lp-product-spotlight {
            box-shadow: 0 10px 26px rgba(0, 0, 0, 0.08) !important;
            border: 1px solid rgba(0, 0, 0, 0.08) !important;
          }
          .lp-cutout-img {
            width: 100% !important;
            max-width: 100% !important;
            height: auto !important;
            max-height: 480px !important;
            object-fit: contain !important;
            border-radius: 16px !important;
            display: block !important;
            filter: none !important;
            margin: 0 auto !important;
          }
          .lp-floating-pill {
            bottom: 10px !important;
            padding: 6px 14px !important;
            font-size: 0.78rem !important;
          }
          .lp-editorial-image-wrap {
            order: 1 !important;
            margin-bottom: 12px !important;
            width: 100% !important;
          }
          .lp-editorial-image-wrap .lp-product-spotlight {
            width: 100% !important;
            max-width: 95% !important;
            margin: 0 auto !important;
            padding: 0 !important;
            border-radius: 16px !important;
            overflow: hidden !important;
          }
        }

        @media (max-width: 520px) {
          .lp-trust-grid, .lp-stats-grid { grid-template-columns: 1fr; }
          .lp-comparison-header, .lp-comparison-row { grid-template-columns: 1fr 1fr; }
          .lp-comparison-header > div:last-child, .lp-comparison-row > div:last-child { display: none; }
        }

        @media (prefers-reduced-motion: reduce) {
          .lp-reveal { opacity: 1; transform: none; transition: none; }
          .lp-sticky-bar { animation: none; }
          .lp-cutout-img { transition: none; }
          .lp-order-btn { animation: none; transition: none; }
          .lp-order-btn::after { display: none; }
        }
      `}</style>

      {/* Modular Header */}
      <LandingHeader page={page} product={page.product} />

      {/* Template View Router */}
      <main>
        {(() => {
          switch (page.template) {
            case 'design_b':
              return <TemplateB page={page} />;
            case 'design_c':
              return <TemplateC page={page} />;
            default:
              return <TemplateA page={page} />;
          }
        })()}
      </main>

      {/* Modular Footer */}
      <LandingFooter page={page} product={page.product} />
    </>
  );
}
