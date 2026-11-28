'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useRef } from 'react';
import { useParams } from 'next/navigation';
import { apiFetch } from '../../lib/api';
import { useCart } from '../../lib/cart';
import { trackViewItem, trackAddToCart } from '../../lib/analytics';
import SafeImage from '../../components/SafeImage';
import TierPricingSelector from '../../components/TierPricingSelector';
import type { TierPrice } from '../../components/TierPricingEditor';
import { PageLoadingState } from '../../components/LoadingComponents';

export interface ProductDetail {
  id: string;
  name: string;
  slug: string;
  sku: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  stock: number;
  stockStatus: string;
  shortDescription: string | null;
  fullDescription: string | null;
  category: { name: string; slug: string };
  images: Array<{ url: string; altText: string | null; sortOrder: number }>;
  tierPricing?: TierPrice[] | null;
  hasCustomDelivery?: boolean;
  customDeliveryCharge?: {
    insideDhaka?: number;
    subDhaka?: number;
    outsideDhaka?: number;
  } | null;
  variants: Array<{
    id: string;
    name: string;
    sku: string;
    regularPrice: number;
    finalPrice: number;
    discountPercent: number;
    discountEnabled: boolean;
    stock: number;
  }>;
  related: Array<{
    id: string;
    name: string;
    slug: string;
    regularPrice: number;
    finalPrice: number;
    discountPercent: number;
    discountEnabled: boolean;
    stockStatus: string;
    images: Array<{ url: string }>;
  }>;
}

import toast from 'react-hot-toast';

interface RelatedCombo {
  id: string;
  name: string;
  sku: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  stock: number;
  status: string;
  images?: Array<{ url: string; altText?: string | null }>;
  products: Array<{
    id?: string;
    productId: string;
    quantity: number;
    product: {
      id: string;
      name: string;
      finalPrice: number;
      images?: Array<{ url: string }>;
    };
  }>;
}

interface OptionCardItemState {
  selected: boolean;
  selectedSize: string | null;
  qty: number;
  selectedComboId: string | null;
}

function formatTaka(amount: number): string {
  return `\u09F3${Number(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export interface ProductDetailClientProps {
  initialProduct?: ProductDetail | null;
  initialSlug?: string;
}

export default function ProductDetailPage({ initialProduct, initialSlug }: ProductDetailClientProps = {}) {
  const params = useParams();
  const router = useRouter();
  const rawSlug = (initialSlug || params?.slug) as string;
  let cleanSlug = rawSlug || '';
  try {
    cleanSlug = decodeURIComponent(rawSlug).trim();
  } catch {
    cleanSlug = rawSlug?.trim() || '';
  }
  const [product, setProduct] = useState<ProductDetail | null>(initialProduct ?? null);
  const [combos, setCombos] = useState<RelatedCombo[]>([]);
  const [loading, setLoading] = useState(!initialProduct);
  const [selectedImage, setSelectedImage] = useState(0);
  const mobileGalleryRef = useRef<HTMLDivElement>(null);

  const handleMobileScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    if (!el) return;
    const scrollLeft = el.scrollLeft;
    const width = el.clientWidth || 1;
    const index = Math.round(scrollLeft / width);
    if (index !== selectedImage && index >= 0 && index < (product?.images?.length || 0)) {
      setSelectedImage(index);
    }
  };

  const scrollToImage = (index: number) => {
    setSelectedImage(index);
    if (mobileGalleryRef.current) {
      const width = mobileGalleryRef.current.clientWidth || 0;
      mobileGalleryRef.current.scrollTo({
        left: index * width,
        behavior: 'smooth',
      });
    }
  };
  const [selectedSize, setSelectedSize] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState<string | null>(null);
  const [quantity, setQuantity] = useState(1);
  const [selectedTierId, setSelectedTierId] = useState<string | null>(null);
  const { addItem, addItems, setBuyNow } = useCart();

  const tiers = Array.isArray(product?.tierPricing) && product.tierPricing.length > 0 ? product.tierPricing : null;
  const activeTier = tiers?.find((t) => t.id === selectedTierId) || (tiers ? tiers[0] : null);

  useEffect(() => {
    if (tiers && tiers.length > 0 && (!selectedTierId || !tiers.some((t) => t.id === selectedTierId))) {
      setSelectedTierId(tiers[0].id);
    }
  }, [product?.id, tiers]);

  const knownSizeKeywords = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL', 'FREE SIZE', 'ONE SIZE', 'STANDARD'];
  const isSizeVal = (val: string) => {
    const upper = val.toUpperCase().trim();
    if (knownSizeKeywords.includes(upper)) return true;
    if (/^\d+(\s*(ML|GM|KG|PCS|PC|MM|CM|IN|INCH|OZ))?$/i.test(upper)) return true;
    if (upper.includes('SIZE')) return true;
    return false;
  };

  const variants = product?.variants ?? [];
  const comboVariants = variants.filter((v) => v.name.includes('/'));

  let extractedSizes: string[] = [];
  let extractedColors: string[] = [];

  if (comboVariants.length > 0) {
    extractedSizes = Array.from(new Set(comboVariants.map((v) => v.name.split('/')[0].trim()))).filter(Boolean);
    extractedColors = Array.from(new Set(comboVariants.map((v) => v.name.split('/')[1].trim()))).filter(Boolean);
  } else if (variants.length > 0) {
    const hasAnySizes = variants.some((v) => isSizeVal(v.name));
    if (hasAnySizes) {
      extractedSizes = Array.from(new Set(variants.map((v) => v.name.trim()))).filter(Boolean);
    } else {
      extractedColors = Array.from(new Set(variants.map((v) => v.name.trim()))).filter(Boolean);
    }
  }

  const hasSizes = extractedSizes.length > 0;
  const hasColors = extractedColors.length > 0;

  const matchingVariant = (() => {
    if (hasSizes && hasColors) {
      if (!selectedSize || !selectedColor) return null;
      return (
        variants.find(
          (v) =>
            v.name.toLowerCase() === `${selectedSize} / ${selectedColor}`.toLowerCase() ||
            v.name.toLowerCase() === `${selectedColor} / ${selectedSize}`.toLowerCase(),
        ) || null
      );
    }
    if (hasSizes) {
      if (!selectedSize) return null;
      return variants.find((v) => v.name.toLowerCase() === selectedSize.toLowerCase()) || null;
    }
    if (hasColors) {
      if (!selectedColor) return null;
      return variants.find((v) => v.name.toLowerCase() === selectedColor.toLowerCase()) || null;
    }
    return null;
  })();

  const singleFinalPrice = product?.finalPrice !== undefined && Number(product.finalPrice) > 0
    ? Number(product.finalPrice)
    : (product?.discountEnabled
        ? Number(product.regularPrice) * (1 - product.discountPercent / 100)
        : Number(product?.regularPrice ?? 0));

  const currentPrice = matchingVariant
    ? (matchingVariant.discountEnabled
        ? Number(matchingVariant.regularPrice) * (1 - matchingVariant.discountPercent / 100)
        : Number(matchingVariant.finalPrice || matchingVariant.regularPrice))
    : singleFinalPrice;

  const currentRegularPrice = matchingVariant
    ? Number(matchingVariant.regularPrice)
    : Number(product?.regularPrice ?? 0);

  const currentDiscountEnabled = matchingVariant
    ? matchingVariant.discountEnabled
    : (product?.discountEnabled ?? false);

  const currentDiscountPercent = matchingVariant
    ? matchingVariant.discountPercent
    : (product?.discountPercent ?? 0);

  // Load product & combos
  useEffect(() => {
    if (!cleanSlug) return;
    if (product && (
      product.slug === cleanSlug ||
      product.slug === rawSlug ||
      product.id === cleanSlug ||
      product.id === rawSlug ||
      product.name === cleanSlug ||
      product.name === cleanSlug.replace(/-/g, ' ') ||
      product.sku === cleanSlug ||
      product.sku === cleanSlug.replace(/^sku-?/i, '') ||
      encodeURIComponent(product.slug) === cleanSlug
    )) {
      setLoading(false);
      if (product.id && combos.length === 0) {
        apiFetch<{ items: RelatedCombo[] }>(`/api/combos?status=active&productId=${product.id}`)
          .then((comboRes) => {
            const items = comboRes?.items || [];
            const matching = items.filter((c) =>
              c.products?.some((p) => p.productId === product.id || p.product?.id === product.id)
            );
            setCombos(matching);
          })
          .catch(() => setCombos([]));
      }
      return;
    }
    setLoading(true);
    apiFetch<ProductDetail>(`/api/products/${encodeURIComponent(cleanSlug)}`)
      .then((data) => {
        setProduct(data);
        if (data) {
          trackViewItem({
            id: data.id,
            name: data.name,
            price: data.finalPrice || data.regularPrice,
            category: data.category?.name,
            sku: data.sku,
          });
        }
        if (data?.id) {
          apiFetch<{ items: RelatedCombo[] }>(`/api/combos?status=active&productId=${data.id}`)
            .then((comboRes) => {
              const items = comboRes?.items || [];
              const matching = items.filter((c) =>
                c.products?.some((p) => p.productId === data.id || p.product?.id === data.id)
              );
              setCombos(matching);
            })
            .catch(() => setCombos([]));
        }
      })
      .catch(() => setProduct(null))
      .finally(() => setLoading(false));
  }, [cleanSlug, rawSlug]);

  const trackedRef = useRef(false);
  useEffect(() => {
    if (product && !trackedRef.current) {
      trackedRef.current = true;
      trackViewItem({
        id: product.id,
        name: product.name,
        price: product.finalPrice || product.regularPrice,
        category: product.category?.name,
        sku: product.sku,
      });
    }
  }, [product?.id]);

  if (loading) return <PageLoadingState label="পণ্যের বিবরণ লোড হচ্ছে..." minHeight="min-h-[70vh]" />;
  if (!product) {
    return (
      <div className="min-h-[60vh] flex flex-col items-center justify-center px-4 py-16 text-center">
        <div className="w-20 h-20 bg-emerald-50 rounded-full flex items-center justify-center text-emerald-600 mb-5 shadow-sm">
          <svg className="w-10 h-10" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={1.8} d="M9.172 16.172a4 4 0 015.656 0M9 10h.01M15 10h.01M21 12a9 9 0 11-18 0 9 9 0 0118 0z" />
          </svg>
        </div>
        <h2 className="text-2xl sm:text-3xl font-bold text-gray-900 mb-2">পণ্যটি পাওয়া যায়নি</h2>
        <p className="text-gray-500 max-w-md mb-8 text-sm sm:text-base">
          আপনি যে পণ্যটি খুঁজছেন তা মুছে ফেলা হয়েছে অথবা বর্তমানে বিক্রির জন্য উপলব্ধ নেই।
        </p>
        <Link
          href="/all-products"
          className="inline-flex items-center gap-2 px-6 py-3 bg-[#0E8A44] hover:bg-[#0b6e36] text-white text-sm font-semibold rounded-xl shadow-md transition-all duration-200"
        >
          <svg className="w-4 h-4" fill="none" viewBox="0 0 24 24" stroke="currentColor">
            <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M10 19l-7-7m0 0l7-7m-7 7h18" />
          </svg>
          সকল পণ্য দেখুন
        </Link>
      </div>
    );
  }

  const handleAddToCart = () => {
    // ── Strict Purchase Guard ──
    if (hasSizes && hasColors) {
      if (!selectedSize && !selectedColor) {
        toast.error('দয়া করে সাইজ এবং কালার নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
      if (!selectedSize) {
        toast.error('দয়া করে প্রথমে একটি সাইজ নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
      if (!selectedColor) {
        toast.error('দয়া করে প্রথমে একটি কালার নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
    } else if (hasSizes) {
      if (!selectedSize) {
        toast.error('দয়া করে প্রথমে একটি সাইজ নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
    } else if (hasColors) {
      if (!selectedColor) {
        toast.error('দয়া করে প্রথমে একটি কালার নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
    }

    const variantName = [selectedSize, selectedColor].filter(Boolean).join(', ');
    const itemName = variantName ? `${product.name} (${variantName})` : product.name;
    const finalItemPrice = activeTier ? activeTier.price / (activeTier.quantity || 1) : currentPrice;
    const finalItemQty = activeTier ? activeTier.quantity : quantity;

    const itemToAdd = {
      productId: product.id,
      slug: product.slug,
      name: activeTier ? `${itemName} (${activeTier.title})` : itemName,
      unitPrice: finalItemPrice,
      discountPercent: activeTier ? activeTier.percentageOff || 0 : (currentDiscountEnabled ? currentDiscountPercent : 0),
      image: product.images?.[0]?.url || null,
      stockSignal: 'in_stock' as const,
      quantity: finalItemQty,
      variantId: matchingVariant?.id,
      tierId: activeTier?.id,
      freeDelivery: Boolean(activeTier?.freeDelivery),
      hasCustomDelivery: Boolean(product.hasCustomDelivery),
      customDeliveryCharge: product.hasCustomDelivery ? product.customDeliveryCharge : null,
    };

    addItems([itemToAdd]);
    trackAddToCart([
      {
        id: itemToAdd.productId,
        name: itemToAdd.name,
        price: Number(itemToAdd.unitPrice),
        quantity: itemToAdd.quantity,
        category: product.category?.name,
      },
    ]);
    toast.success('পণ্যটি সফলভাবে কার্টে যোগ করা হয়েছে!');
  };

  const handleBuyNow = () => {
    // ── Strict Purchase Guard ──
    if (hasSizes && hasColors) {
      if (!selectedSize && !selectedColor) {
        toast.error('দয়া করে সাইজ এবং কালার নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
      if (!selectedSize) {
        toast.error('দয়া করে প্রথমে একটি সাইজ নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
      if (!selectedColor) {
        toast.error('দয়া করে প্রথমে একটি কালার নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
    } else if (hasSizes) {
      if (!selectedSize) {
        toast.error('দয়া করে প্রথমে একটি সাইজ নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
    } else if (hasColors) {
      if (!selectedColor) {
        toast.error('দয়া করে প্রথমে একটি কালার নির্বাচন করুন', { id: 'variant-validation' });
        return;
      }
    }

    const variantName = [selectedSize, selectedColor].filter(Boolean).join(', ');
    const itemName = variantName ? `${product.name} (${variantName})` : product.name;
    const finalItemPrice = activeTier ? activeTier.price / (activeTier.quantity || 1) : currentPrice;
    const finalItemQty = activeTier ? activeTier.quantity : quantity;

    const itemToBuy = {
      productId: product.id,
      slug: product.slug,
      name: activeTier ? `${itemName} (${activeTier.title})` : itemName,
      unitPrice: finalItemPrice,
      discountPercent: activeTier ? activeTier.percentageOff || 0 : (currentDiscountEnabled ? currentDiscountPercent : 0),
      image: product.images?.[0]?.url || null,
      stockSignal: 'in_stock' as const,
      quantity: finalItemQty,
      variantId: matchingVariant?.id,
      tierId: activeTier?.id,
      freeDelivery: Boolean(activeTier?.freeDelivery),
      hasCustomDelivery: Boolean(product.hasCustomDelivery),
      customDeliveryCharge: product.hasCustomDelivery ? product.customDeliveryCharge : null,
    };

    setBuyNow([itemToBuy]);
    trackAddToCart([
      {
        id: itemToBuy.productId,
        name: itemToBuy.name,
        price: Number(itemToBuy.unitPrice),
        quantity: itemToBuy.quantity,
        category: product.category?.name,
      },
    ]);
    router.push('/checkout?buyNow=1');
  };

  return (
    <div className="container page-content product-detail-container">
      <script
        type="application/ld+json"
        suppressHydrationWarning
        dangerouslySetInnerHTML={{
          __html: JSON.stringify({
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            image: product.images?.[0]?.url,
            description: product.shortDescription || product.fullDescription || '',
            sku: product.sku || undefined,
            brand: { '@type': 'Brand', name: 'E-Commerce Store' },
            offers: {
              '@type': 'Offer',
              url: `/product/${product.slug}`,
              priceCurrency: 'BDT',
              price: (activeTier ? activeTier.price : (matchingVariant ? currentPrice : singleFinalPrice)).toFixed(2),
              availability: 'https://schema.org/InStock',
            },
          }),
        }}
      />
      <nav className="product-breadcrumb" style={{ marginBottom: 'var(--space-md)', fontSize: '0.85rem', color: 'var(--color-text-muted)', overflowWrap: 'break-word' }}>
        <Link href="/" style={{ color: 'var(--color-accent)' }}>Home</Link>
        {' / '}
        <Link href={`/category/${product.category.slug}`} style={{ color: 'var(--color-accent)' }}>{product.category.name}</Link>
        {' / '}
        <span>{product.name}</span>
      </nav>

      <div className="grid grid-cols-1 md:grid-cols-12 gap-8 lg:gap-12 max-w-7xl mx-auto mb-12 items-start w-full">
        {/* Left Column: Image Gallery */}
        <div className="md:col-span-5 lg:col-span-6 w-full min-w-0">
          {/* Mobile Touch-Swipe Gallery with Pagination Dots */}
          <div className="product-mobile-gallery md:hidden">
            <div
              ref={mobileGalleryRef}
              onScroll={handleMobileScroll}
              className="product-mobile-slider"
            >
              {product.images && product.images.length > 0 ? (
                product.images.map((img, i) => (
                  <div key={i} className="product-mobile-slide">
                    <SafeImage
                      src={img.url}
                      alt={`${product.name} - ${i + 1}`}
                      style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                    />
                  </div>
                ))
              ) : (
                <div className="product-mobile-slide" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>
                  No Image
                </div>
              )}
            </div>
            {product.images && product.images.length > 1 && (
              <div className="product-pagination-dots">
                {product.images.map((_, i) => (
                  <button
                    key={i}
                    type="button"
                    aria-label={`View photo ${i + 1}`}
                    onClick={() => scrollToImage(i)}
                    className={`product-dot ${i === selectedImage ? 'active' : ''}`}
                  />
                ))}
              </div>
            )}
          </div>

          {/* Desktop & Tablet Gallery with Large Main Preview & Thumbnails */}
          <div className="hidden md:block w-full">
            <div className="w-full aspect-square max-w-[520px] mx-auto rounded-2xl overflow-hidden border border-gray-100 bg-[#F8FAF9] flex items-center justify-center p-3 mb-4 shadow-sm">
              {product.images[selectedImage] ? (
                <SafeImage
                  src={product.images[selectedImage].url}
                  alt={product.name}
                  style={{ width: '100%', height: '100%', objectFit: 'contain' }}
                />
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--color-text-muted)' }}>
                  No Image
                </div>
              )}
            </div>
            {product.images.length > 1 && (
              <div className="flex gap-2.5 flex-wrap justify-center max-w-[520px] mx-auto">
                {product.images.map((img, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => {
                      setSelectedImage(i);
                      scrollToImage(i);
                    }}
                    style={{
                      width: 64,
                      height: 64,
                      border: i === selectedImage ? '2px solid #0E8A44' : '1px solid #E5E7EB',
                      borderRadius: 10,
                      overflow: 'hidden',
                      padding: 2,
                      background: '#fff',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    <SafeImage src={img.url} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', borderRadius: 8 }} />
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Product Details */}
        <div className="md:col-span-7 lg:col-span-6 w-full min-w-0">
          <h1 className="product-title text-2xl sm:text-3xl font-extrabold text-gray-900 mb-3 break-words overflow-wrap-anywhere leading-snug">{product.name}</h1>
          <p className="product-category-text" style={{ color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
            Category: <Link href={`/category/${product.category.slug}`} style={{ color: 'var(--color-accent)' }}>{product.category.name}</Link>
          </p>

          <div className="product-price-block" style={{ marginBottom: 'var(--space-lg)' }}>
            {activeTier ? (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                {activeTier.originalPrice && activeTier.originalPrice > activeTier.price && (
                  <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)', fontSize: '1.1rem' }}>
                    {formatTaka(activeTier.originalPrice)}
                  </span>
                )}
                <span style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-accent)' }}>
                  {formatTaka(activeTier.price)}
                </span>
                {activeTier.originalPrice && activeTier.originalPrice > activeTier.price && (
                  <span style={{ fontSize: '0.85rem', color: '#16a34a', fontWeight: 700, background: 'rgba(22,163,74,0.1)', padding: '3px 10px', borderRadius: 9999 }}>
                    সেভ {formatTaka(activeTier.originalPrice - activeTier.price)}
                  </span>
                )}
                {activeTier.freeDelivery && (
                  <span style={{ fontSize: '0.82rem', color: '#2563eb', fontWeight: 700, background: 'rgba(37,99,235,0.1)', padding: '3px 10px', borderRadius: 9999 }}>
                    🚚 ফ্রি ডেলিভারি
                  </span>
                )}
              </div>
            ) : (
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                {currentDiscountEnabled && (
                  <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)', fontSize: '1.15rem' }}>
                    {formatTaka(currentRegularPrice * quantity)}
                  </span>
                )}
                <span style={{ fontSize: '1.75rem', fontWeight: 800, color: 'var(--color-accent)' }}>
                  {formatTaka(currentPrice * quantity)}
                </span>
                {currentDiscountEnabled && (
                  <span style={{ fontSize: '0.88rem', color: '#0E8A44', fontWeight: 700, background: 'rgba(14,138,68,0.1)', padding: '3px 10px', borderRadius: 9999 }}>
                    -{currentDiscountPercent}% ছাড়
                  </span>
                )}
              </div>
            )}
          </div>

          {product.shortDescription && (
            <div className="product-mid-desc break-words overflow-wrap-anywhere whitespace-pre-line text-gray-600 text-sm sm:text-base leading-relaxed mb-6">
              <p style={{ margin: 0 }}>{product.shortDescription}</p>
            </div>
          )}

          {/* Tier Pricing Selector */}
          {tiers && tiers.length > 0 && (
            <div style={{ marginBottom: 'var(--space-lg)' }}>
              <label style={{ display: 'block', fontWeight: 700, fontSize: '0.95rem', color: 'var(--color-text)', marginBottom: 8 }}>
                প্যাকেজ / অফার সিলেক্ট করুন:
              </label>
              <TierPricingSelector
                tiers={tiers}
                selectedTierId={activeTier?.id || null}
                onSelectTier={(t) => setSelectedTierId(t.id)}
                theme="light"
              />
            </div>
          )}

          {/* Sizes Pill Selection */}
          {hasSizes && (
            <div className="flex flex-wrap items-center gap-3" style={{ marginBottom: 18 }}>
              <span className="font-bold text-[15px] text-gray-900 min-w-[65px]">
                সাইজ:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {extractedSizes.map((size) => {
                  const isSelected = selectedSize === size;
                  return (
                    <button
                      key={size}
                      type="button"
                      onClick={() => setSelectedSize(isSelected ? null : size)}
                      style={{ border: '1px solid #0E8A44' }}
                      className={`!h-7 min-h-0 !py-1 px-3 min-w-[40px] rounded-md text-[13px] leading-none flex items-center justify-center transition-all cursor-pointer border border-solid ${
                        isSelected
                          ? 'bg-[#0E8A44] border-[#0E8A44] text-white font-semibold shadow-sm'
                          : 'border-[#0E8A44] bg-white text-gray-900 font-medium hover:bg-[#0E8A44]/5'
                      }`}
                    >
                      {size}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Colors Pill Selection */}
          {hasColors && (
            <div className="flex flex-wrap items-center gap-3" style={{ marginBottom: 18 }}>
              <span className="font-bold text-[15px] text-gray-900 min-w-[65px]">
                কালার:
              </span>
              <div className="flex flex-wrap items-center gap-2">
                {extractedColors.map((color) => {
                  const isSelected = selectedColor === color;
                  return (
                    <button
                      key={color}
                      type="button"
                      onClick={() => setSelectedColor(isSelected ? null : color)}
                      style={{ border: '1px solid #0E8A44' }}
                      className={`!h-7 min-h-0 !py-1 px-3 min-w-[40px] rounded-md text-[13px] leading-none flex items-center justify-center transition-all cursor-pointer border border-solid ${
                        isSelected
                          ? 'bg-[#0E8A44] border-[#0E8A44] text-white font-semibold shadow-sm'
                          : 'border-[#0E8A44] bg-white text-gray-900 font-medium hover:bg-[#0E8A44]/5'
                      }`}
                    >
                      {color}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {/* Quantity Stepper */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 20 }}>
            <span style={{ fontSize: '0.95rem', fontWeight: 700, color: '#1f2937' }}>পরিমাণ:</span>
            <div style={{ display: 'inline-flex', alignItems: 'center', border: '1.5px solid #d1d5db', borderRadius: 8, background: '#ffffff', overflow: 'hidden' }}>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                style={{ width: 38, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '1.15rem', fontWeight: 700, color: '#374151' }}
              >
                -
              </button>
              <span style={{ minWidth: 40, textAlign: 'center', fontSize: '1.05rem', fontWeight: 700, color: '#111827' }}>
                {quantity}
              </span>
              <button
                type="button"
                onClick={() => setQuantity((q) => Math.min(99, q + 1))}
                style={{ width: 38, height: 36, display: 'flex', alignItems: 'center', justifyContent: 'center', border: 'none', background: 'transparent', cursor: 'pointer', fontSize: '1.15rem', fontWeight: 700, color: '#374151' }}
              >
                +
              </button>
            </div>
          </div>

          {/* Dynamic Combo Packages (if any) */}
          {combos.length > 0 && (
            <div style={{ marginBottom: 20 }}>
              <label style={{ display: 'block', marginBottom: 8, fontWeight: 700, fontSize: '0.95rem', color: '#1f2937' }}>
                কম্বো অফার প্যাকেজ:
              </label>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10 }}>
                {combos.map((c) => (
                  <Link
                    key={c.id}
                    href={`/combos/${c.slug}`}
                    className="border border-[#0E8A44]/30 hover:border-[#0E8A44] bg-[#F4FAF6] hover:bg-[#EAF5EF] p-3 rounded-xl transition-all block text-left"
                  >
                    <div className="font-bold text-sm text-gray-900 line-clamp-1">{c.name}</div>
                    <div className="text-xs text-[#0E8A44] font-semibold mt-1">
                      অফার মূল্য: ৳{c.finalPrice}
                    </div>
                  </Link>
                ))}
              </div>
            </div>
          )}

          <div className="product-action-buttons">
            <button
              type="button"
              onClick={handleAddToCart}
              className="btn-add-to-cart-modern"
              style={{
                flex: 1,
                padding: '11px 14px',
                cursor: 'pointer',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
              <span>কার্টে যোগ করুন</span>
            </button>
            <button
              type="button"
              onClick={handleBuyNow}
              className="btn-buy-now-shimmer"
              style={{
                flex: 1.15,
                padding: '11px 16px',
                cursor: 'pointer',
              }}
            >
              <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
              </svg>
              <span>এখনই কিনুন</span>
            </button>
          </div>
        </div>
      </div>

      {(product.shortDescription || product.fullDescription) && (
        <section id="product-description" className="product-description-container max-w-7xl mx-auto my-12 px-4 w-full min-w-0">
          <h2 style={{ fontSize: '1.25rem', fontWeight: 700, marginBottom: 'var(--space-md)' }}>বিবরণ (Description)</h2>
          {product.shortDescription && (
            <div className="product-bottom-highlight-box break-words overflow-wrap-anywhere whitespace-pre-line mb-4">
              {product.shortDescription}
            </div>
          )}
          {product.fullDescription && (
            <div className="product-rich-text break-words overflow-wrap-anywhere leading-relaxed text-gray-700" dangerouslySetInnerHTML={{ __html: product.fullDescription }} />
          )}
        </section>
      )}

      {product.related.length > 0 && (
        <section style={{ marginTop: 'var(--space-2xl)', paddingTop: 'var(--space-xl)', borderTop: '1px solid #EAEAEA' }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '20px' }}>
            <h2 style={{ fontSize: '1.35rem', fontWeight: 800, color: '#1A1A1A', margin: 0 }}>
              Related Products
            </h2>
            <Link href="/all-products" style={{ fontSize: '0.88rem', fontWeight: 700, color: '#0E8A44', textDecoration: 'none' }}>
              View All &rarr;
            </Link>
          </div>
          <div className="related-products-grid">
            {product.related.map((rel) => {
              const relFinal = rel.finalPrice !== undefined && Number(rel.finalPrice) > 0
                ? Number(rel.finalPrice)
                : (rel.discountEnabled ? Number(rel.regularPrice) * (1 - rel.discountPercent / 100) : Number(rel.regularPrice));
              const imgUrl = rel.images?.[0]?.url;

              const onRelAddToCart = (e: React.MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                addItem({
                  productId: rel.id,
                  slug: rel.slug,
                  name: rel.name,
                  unitPrice: relFinal,
                  discountPercent: rel.discountEnabled ? rel.discountPercent : 0,
                  image: imgUrl || null,
                  stockSignal: 'in_stock',
                });
                trackAddToCart({
                  id: rel.id,
                  name: rel.name,
                  price: relFinal,
                  quantity: 1,
                });
                toast.success('Added to cart successfully!');
              };

              const onRelBuyNow = (e: React.MouseEvent) => {
                e.preventDefault();
                e.stopPropagation();
                setBuyNow({
                  productId: rel.id,
                  slug: rel.slug,
                  name: rel.name,
                  unitPrice: relFinal,
                  discountPercent: rel.discountEnabled ? rel.discountPercent : 0,
                  image: imgUrl || null,
                  stockSignal: 'in_stock',
                  quantity: 1,
                });
                router.push('/checkout?buyNow=1');
              };

              return (
                <div
                  key={rel.id}
                  className="rel-product-card"
                  onClick={() => router.push(`/product/${rel.slug}`)}
                  style={{ cursor: 'pointer' }}
                >
                  {rel.discountEnabled && (
                    <span className="rel-card-badge">-{rel.discountPercent}%</span>
                  )}
                  <div className="rel-card-img-wrap">
                    {imgUrl ? (
                      <SafeImage src={imgUrl} alt={rel.name} className="rel-card-img" />
                    ) : (
                      <div className="rel-card-no-img">📦</div>
                    )}
                  </div>
                  <div className="rel-card-content">
                    <h3 className="rel-card-title">{rel.name}</h3>
                    <div className="rel-card-price-row">
                      {rel.discountEnabled && (
                        <span className="rel-card-price-old">{formatTaka(rel.regularPrice)}</span>
                      )}
                      <span className="rel-card-price-final">{formatTaka(relFinal)}</span>
                    </div>

                    <div className="rel-card-btn-stack">
                      <button
                        type="button"
                        onClick={onRelAddToCart}
                        className="rel-btn-addtocart"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <circle cx="9" cy="21" r="1" /><circle cx="20" cy="21" r="1" />
                          <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                        </svg>
                        <span>Add to Cart</span>
                      </button>
                      <button
                        type="button"
                        onClick={onRelBuyNow}
                        className="rel-btn-buynow"
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                          <polygon points="13 2 3 14 12 14 11 22 21 10 12 10 13 2" />
                        </svg>
                        <span>Buy Now</span>
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      <style>{`
        .product-rich-text,
        .product-bottom-highlight-box,
        .product-mid-desc {
          word-break: break-word !important;
          overflow-wrap: anywhere !important;
        }
        .product-rich-text * {
          max-width: 100% !important;
          word-break: break-word !important;
          overflow-wrap: anywhere !important;
        }
        .related-products-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 16px;
        }
        @media (max-width: 1024px) {
          .related-products-grid {
            grid-template-columns: repeat(3, 1fr);
          }
        }
        @media (max-width: 768px) {
          .related-products-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
          }
        }
        .rel-product-card {
          position: relative;
          background: #FFFFFF;
          border-radius: 12px;
          border: 1px solid #EAEAEA;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          transition: transform 0.25s ease, box-shadow 0.25s ease, border-color 0.25s ease;
        }
        .rel-product-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 10px 24px rgba(0, 0, 0, 0.08);
          border-color: #CDEADA;
        }
        .rel-card-img-wrap {
          width: 100%;
          aspect-ratio: 1;
          background: #F8FAF9;
          position: relative;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .rel-card-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.35s ease;
        }
        .rel-product-card:hover .rel-card-img {
          transform: scale(1.06);
        }
        .rel-card-no-img {
          font-size: 2rem;
          color: #999999;
        }
        .rel-card-badge {
          position: absolute;
          top: 8px;
          right: 8px;
          background: #DC2626;
          color: #FFFFFF;
          font-size: 0.72rem;
          font-weight: 800;
          padding: 2px 7px;
          border-radius: 999px;
          z-index: 2;
          box-shadow: 0 2px 6px rgba(220, 38, 38, 0.3);
        }
        .rel-card-content {
          padding: 12px 14px 14px;
          display: flex;
          flex-direction: column;
          flex: 1;
          gap: 2px;
        }
        .rel-card-title {
          font-size: 16px;
          font-weight: 700;
          color: #111827;
          margin: 0 0 2px;
          line-height: 1.35;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          min-height: 2.3em;
        }
        @media (min-width: 640px) {
          .rel-card-title {
            font-size: 17px;
          }
        }
        .rel-card-price-row {
          display: flex;
          align-items: baseline;
          gap: 8px;
          margin-top: 2px;
          margin-bottom: 8px;
        }
        .rel-card-price-old {
          font-size: 0.88rem;
          color: #888888;
          text-decoration: line-through;
        }
        .rel-card-price-final {
          font-size: 1.15rem;
          font-weight: 800;
          color: #0E8A44;
        }
        .rel-card-btn-stack {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-top: auto;
        }
        .rel-btn-addtocart {
          width: 100%;
          padding: 7px 10px;
          border-radius: 6px;
          background: #FFFFFF;
          border: 1.5px solid #0E8A44;
          color: #0E8A44;
          font-size: 0.82rem;
          font-weight: 700;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          transition: all 0.2s ease;
        }
        .rel-btn-addtocart:hover {
          background: #E4F3EA;
          border-color: #0A6E36;
          color: #0A6E36;
          transform: translateY(-1px);
        }
        .rel-btn-buynow {
          width: 100%;
          padding: 7px 10px;
          border-radius: 6px;
          background: linear-gradient(135deg, #0E8A44 0%, #0A6E36 100%);
          border: none;
          color: #FFFFFF;
          font-size: 0.82rem;
          font-weight: 700;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          position: relative;
          overflow: hidden;
          box-shadow: 0 3px 10px rgba(14, 138, 68, 0.3);
          transition: transform 0.15s ease, box-shadow 0.15s ease;
        }
        .rel-btn-buynow::before {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 60%;
          height: 100%;
          background: linear-gradient(
            90deg,
            transparent 0%,
            rgba(255, 255, 255, 0.4) 50%,
            transparent 100%
          );
          animation: btn-shimmer-sweep 2.6s infinite;
          pointer-events: none;
        }
        .rel-btn-buynow:hover {
          background: linear-gradient(135deg, #0A6E36 0%, #08552A 100%);
          transform: translateY(-1px);
          box-shadow: 0 5px 14px rgba(14, 138, 68, 0.4);
        }
        .rel-btn-buynow:active {
          transform: scale(0.97);
        }
      `}</style>
    </div>
  );
}
