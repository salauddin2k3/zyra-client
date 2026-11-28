'use client';

import Link from 'next/link';
import { Suspense, useEffect, useState, useMemo } from 'react';
import { useSearchParams, useRouter } from 'next/navigation';
import { apiFetch } from '../lib/api';
import { useCart } from '../lib/cart';
import toast from 'react-hot-toast';
import { trackViewItemList, trackSelectItem, trackAddToCart } from '../lib/analytics';
import SafeImage from '../components/SafeImage';
import { ProductGridSkeleton, PageLoadingState } from '../components/LoadingComponents';

interface Product {
  id: string;
  name: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  stock?: number;
  stockStatus?: string;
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

function formatTaka(amount: number): string {
  return `\u09F3${Math.round(amount).toLocaleString('en-US')}`;
}

function AllProductsContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const { addItem, setBuyNow } = useCart();

  const [products, setProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);

  // Query parameters from URL
  const sort = searchParams.get('sort') || 'newest';
  const search = searchParams.get('q') || '';
  const category = searchParams.get('category') || '';

  // Filter States
  const [minPriceBound, setMinPriceBound] = useState(0);
  const [maxPriceBound, setMaxPriceBound] = useState(10000);
  const [priceMin, setPriceMin] = useState(0);
  const [priceMax, setPriceMax] = useState(10000);
  const [appliedMin, setAppliedMin] = useState<number | null>(null);
  const [appliedMax, setAppliedMax] = useState<number | null>(null);
  const [onSaleOnly, setOnSaleOnly] = useState(false);
  const [inStockOnly, setInStockOnly] = useState(false);
  const [mobileFilterOpen, setMobileFilterOpen] = useState(false);

  const activeFiltersCount = (
    ((appliedMin !== null && appliedMin > minPriceBound) || (appliedMax !== null && appliedMax < maxPriceBound) ? 1 : 0) +
    (onSaleOnly ? 1 : 0) +
    (inStockOnly ? 1 : 0)
  );

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const ITEMS_PER_PAGE = 8;

  // Pretty category display name
  const categoryDisplayName = useMemo(() => {
    if (!category) return '';
    const match = products.find((p) => p.category?.slug === category);
    if (match?.category?.name) return match.category.name;
    return category
      .split('-')
      .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
      .join(' ');
  }, [category, products]);

  // Fetch products
  useEffect(() => {
    let isCancelled = false;
    setLoading(true);
    setAppliedMin(null);
    setAppliedMax(null);
    setCurrentPage(1);

    const params = new URLSearchParams({ limit: '100', sort });
    if (search) params.set('search', search);
    if (category) params.set('category', category);

    apiFetch<{ items: Product[] }>(`/api/products?${params.toString()}`)
      .then((res) => {
        if (isCancelled) return;
        const items = res.items || [];
        setProducts(items);

        if (items.length > 0) {
          const prices = items.map((p) => {
            return p.finalPrice && Number(p.finalPrice) > 0
              ? Number(p.finalPrice)
              : p.discountEnabled
              ? Number(p.regularPrice) * (1 - p.discountPercent / 100)
              : Number(p.regularPrice);
          });
          const lowest = Math.max(0, Math.floor(Math.min(...prices)));
          const highest = Math.ceil(Math.max(...prices));
          const roundedMax = highest > 0 ? highest : 10000;
          setMinPriceBound(lowest);
          setMaxPriceBound(roundedMax);
          setPriceMin(lowest);
          setPriceMax(roundedMax);

          const listTitle = category
            ? `Category: ${category}`
            : search
            ? `Search: ${search}`
            : 'Shop All Products';
          trackViewItemList(
            items.map((p) => ({
              id: p.id,
              name: p.name,
              price: p.finalPrice || p.regularPrice,
              category: p.category?.name,
            })),
            listTitle,
            category || (search ? 'search_results' : 'all_products'),
          );
        }
      })
      .catch(() => {
        if (!isCancelled) setProducts([]);
      })
      .finally(() => {
        if (!isCancelled) setLoading(false);
      });

    return () => {
      isCancelled = true;
    };
  }, [sort, search, category]);

  // Handle Filter & Clear
  const handleApplyPriceFilter = () => {
    setAppliedMin(priceMin);
    setAppliedMax(priceMax);
    setCurrentPage(1);
  };

  const handleClearFilters = () => {
    setPriceMin(minPriceBound);
    setPriceMax(maxPriceBound);
    setAppliedMin(null);
    setAppliedMax(null);
    setOnSaleOnly(false);
    setInStockOnly(false);
    setCurrentPage(1);
  };

  const handleSortChange = (newSort: string) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('sort', newSort);
    router.push(`/all-products?${params.toString()}`);
    setCurrentPage(1);
  };

  // Filtered Products computation
  const filteredProducts = useMemo(() => {
    return products.filter((p) => {
      const finalPrice =
        p.finalPrice && Number(p.finalPrice) > 0
          ? Number(p.finalPrice)
          : p.discountEnabled
          ? Number(p.regularPrice) * (1 - p.discountPercent / 100)
          : Number(p.regularPrice);

      // Price filter
      if (appliedMin !== null && finalPrice < appliedMin) return false;
      if (appliedMax !== null && finalPrice > appliedMax) return false;

      // On sale filter
      if (onSaleOnly && (!p.discountEnabled || p.discountPercent <= 0)) return false;

      // In stock filter
      if (inStockOnly && p.stockStatus === 'out_of_stock') return false;

      return true;
    });
  }, [products, appliedMin, appliedMax, onSaleOnly, inStockOnly]);

  // Pagination calculations
  const totalPages = Math.max(1, Math.ceil(filteredProducts.length / ITEMS_PER_PAGE));
  const paginatedProducts = useMemo(() => {
    const start = (currentPage - 1) * ITEMS_PER_PAGE;
    return filteredProducts.slice(start, start + ITEMS_PER_PAGE);
  }, [filteredProducts, currentPage]);

  const handlePageChange = (page: number) => {
    if (page < 1 || page > totalPages) return;
    setCurrentPage(page);
    window.scrollTo({ top: 120, behavior: 'smooth' });
  };

  // Add to Cart
  const handleAddToCart = (e: React.MouseEvent, prod: Product, finalPrice: number) => {
    e.preventDefault();
    e.stopPropagation();

    if (prod.variants && prod.variants.length > 0) {
      router.push(`/product/${prod.slug}`);
      return;
    }

    addItem({
      productId: prod.id,
      slug: prod.slug,
      name: prod.name,
      unitPrice: finalPrice,
      discountPercent: prod.discountEnabled ? prod.discountPercent : 0,
      image: prod.images?.[0]?.url || null,
      stockSignal: 'in_stock',
      hasCustomDelivery: Boolean(prod.hasCustomDelivery),
      customDeliveryCharge: prod.hasCustomDelivery ? prod.customDeliveryCharge : null,
    });

    trackAddToCart({
      id: prod.id,
      name: prod.name,
      price: finalPrice,
      quantity: 1,
      category: prod.category?.name,
    });

    toast.success('Added to cart successfully!');
  };

  // Buy Now
  const handleBuyNow = (e: React.MouseEvent, prod: Product, finalPrice: number) => {
    e.preventDefault();
    e.stopPropagation();

    if (prod.variants && prod.variants.length > 0) {
      router.push(`/product/${prod.slug}`);
      return;
    }

    setBuyNow({
      productId: prod.id,
      slug: prod.slug,
      name: prod.name,
      unitPrice: finalPrice,
      discountPercent: prod.discountEnabled ? prod.discountPercent : 0,
      image: prod.images?.[0]?.url || null,
      stockSignal: 'in_stock',
      quantity: 1,
      hasCustomDelivery: Boolean(prod.hasCustomDelivery),
      customDeliveryCharge: prod.hasCustomDelivery ? prod.customDeliveryCharge : null,
    });

    router.push('/checkout?buyNow=1');
  };

  // Slider progress percentages
  const minPercent = maxPriceBound > minPriceBound
    ? Math.max(0, Math.min(100, ((priceMin - minPriceBound) / (maxPriceBound - minPriceBound)) * 100))
    : 0;
  const maxPercent = maxPriceBound > minPriceBound
    ? Math.max(0, Math.min(100, ((priceMax - minPriceBound) / (maxPriceBound - minPriceBound)) * 100))
    : 100;

  return (
    <div className="flq-shop-page">
      <div className="hp-container">
        <div className="flq-shop-layout">
          {/* =================================================================
              LEFT SIDEBAR: FILTERS CARD (Hidden on mobile < lg)
              ================================================================= */}
          <aside className="flq-shop-sidebar hidden lg:block" aria-label="Filters">
            <div className="flq-filter-card">
              <h2 className="flq-filter-heading">Filters</h2>
              <div className="flq-filter-divider" />

              {/* Filter By Price */}
              <div className="flq-filter-section">
                <h3 className="flq-filter-subheading">Filter By Price</h3>

                {/* Dual Slider Graphic */}
                <div className="flq-range-slider-wrap">
                  <div className="flq-range-track" />
                  <div
                    className="flq-range-highlight"
                    style={{
                      left: `calc(9px + ${minPercent * 0.01} * (100% - 18px))`,
                      width: `calc(${Math.max(0, maxPercent - minPercent) * 0.01} * (100% - 18px))`,
                    }}
                  />
                  <input
                    type="range"
                    min={minPriceBound}
                    max={maxPriceBound}
                    value={priceMin}
                    onChange={(e) => {
                      const val = Math.min(Number(e.target.value), priceMax - 50);
                      setPriceMin(val);
                    }}
                    className="flq-thumb flq-thumb-left"
                    aria-label="Minimum price slider"
                  />
                  <input
                    type="range"
                    min={minPriceBound}
                    max={maxPriceBound}
                    value={priceMax}
                    onChange={(e) => {
                      const val = Math.max(Number(e.target.value), priceMin + 50);
                      setPriceMax(val);
                    }}
                    className="flq-thumb flq-thumb-right"
                    aria-label="Maximum price slider"
                  />
                </div>

                {/* Price Range Input Boxes */}
                <div className="flq-price-inputs-row">
                  <div className="flq-price-input-box">
                    <span className="flq-price-prefix">৳</span>
                    <input
                      type="number"
                      value={priceMin}
                      onChange={(e) => setPriceMin(Number(e.target.value))}
                      className="flq-price-input"
                      placeholder="Min"
                      aria-label="Minimum price"
                    />
                  </div>
                  <span className="flq-price-dash">-</span>
                  <div className="flq-price-input-box">
                    <span className="flq-price-prefix">৳</span>
                    <input
                      type="number"
                      value={priceMax}
                      onChange={(e) => setPriceMax(Number(e.target.value))}
                      className="flq-price-input"
                      placeholder="Max"
                      aria-label="Maximum price"
                    />
                  </div>
                </div>

                {/* Full-Width Filter Button */}
                <button
                  type="button"
                  onClick={handleApplyPriceFilter}
                  className="flq-btn-filter-apply"
                >
                  Filter
                </button>
              </div>

              <div className="flq-filter-divider" />

              {/* Stock Status Section */}
              <div className="flq-filter-section">
                <h3 className="flq-filter-subheading">Stock Status</h3>
                <div className="flq-checkbox-group">
                  <label className="flq-checkbox-label">
                    <input
                      type="checkbox"
                      checked={onSaleOnly}
                      onChange={(e) => {
                        setOnSaleOnly(e.target.checked);
                        setCurrentPage(1);
                      }}
                      className="flq-checkbox"
                    />
                    <span>On sale</span>
                  </label>
                  <label className="flq-checkbox-label">
                    <input
                      type="checkbox"
                      checked={inStockOnly}
                      onChange={(e) => {
                        setInStockOnly(e.target.checked);
                        setCurrentPage(1);
                      }}
                      className="flq-checkbox"
                    />
                    <span>In stock</span>
                  </label>
                </div>
              </div>

              {/* Clear Button */}
              <button
                type="button"
                onClick={handleClearFilters}
                className="flq-btn-filter-clear"
              >
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                >
                  <line x1="18" y1="6" x2="6" y2="18" />
                  <line x1="6" y1="6" x2="18" y2="18" />
                </svg>
                <span>Clear</span>
              </button>
            </div>
          </aside>

          {/* =================================================================
              RIGHT MAIN AREA: TOP BAR, PRODUCT GRID & PAGINATION
              ================================================================= */}
          <main className="flq-shop-main">
            {/* Desktop Top Bar (Hidden on Mobile) */}
            <div className="hidden lg:flex flq-shop-topbar">
              <h1 className="flq-shop-title">
                {search
                  ? `Search: "${search}"`
                  : category
                  ? categoryDisplayName
                  : 'Shop'}
              </h1>

              <div className="flq-sort-box">
                <svg
                  width="16"
                  height="16"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="#555555"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  className="flq-sort-icon"
                >
                  <line x1="3" y1="6" x2="21" y2="6" />
                  <line x1="7" y1="12" x2="17" y2="12" />
                  <line x1="10" y1="18" x2="14" y2="18" />
                </svg>
                <select
                  value={sort}
                  onChange={(e) => handleSortChange(e.target.value)}
                  className="flq-sort-select"
                  aria-label="Sort products"
                >
                  <option value="newest">Sort by latest</option>
                  <option value="price_asc">Price: Low to High</option>
                  <option value="price_desc">Price: High to Low</option>
                  <option value="popular">Popular</option>
                </select>
              </div>
            </div>

            {/* Mobile Header & Horizontal Toolbar (< lg) */}
            <div className="lg:hidden mb-4">
              <h1 className="flq-shop-title mb-2.5">
                {search
                  ? `Search: "${search}"`
                  : category
                  ? categoryDisplayName
                  : 'Shop'}
              </h1>
              <div className="flex items-center justify-between gap-3 bg-white p-2.5 rounded-xl border border-gray-200 shadow-sm">
                <button
                  type="button"
                  onClick={() => setMobileFilterOpen(true)}
                  style={{ border: '1px solid #0E8A44' }}
                  className="px-4 py-2 rounded-lg bg-white border border-solid border-[#0E8A44] text-[#0E8A44] font-medium text-[13.5px] flex items-center gap-2 shadow-sm active:scale-95 transition-all cursor-pointer"
                >
                  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                    <polygon points="22 3 2 3 10 12.46 10 19 14 21 14 12.46 22 3" />
                  </svg>
                  <span>Filter</span>
                  {activeFiltersCount > 0 && (
                    <span className="w-5 h-5 rounded-full bg-[#0E8A44] text-white text-[10.5px] font-extrabold flex items-center justify-center">
                      {activeFiltersCount}
                    </span>
                  )}
                </button>

                <div className="flq-sort-box !m-0 !w-auto">
                  <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="#555555" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" className="flq-sort-icon">
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <line x1="7" y1="12" x2="17" y2="12" />
                    <line x1="10" y1="18" x2="14" y2="18" />
                  </svg>
                  <select
                    value={sort}
                    onChange={(e) => handleSortChange(e.target.value)}
                    className="flq-sort-select !text-[13px] !py-2 !pl-8 !pr-3"
                    aria-label="Sort products"
                  >
                    <option value="newest">Sort by latest</option>
                    <option value="price_asc">Price: Low to High</option>
                    <option value="price_desc">Price: High to Low</option>
                    <option value="popular">Popular</option>
                  </select>
                </div>
              </div>
            </div>

            {/* Product Grid */}
            {loading ? (
              <div className="flq-products-grid">
                <ProductGridSkeleton count={8} />
              </div>
            ) : paginatedProducts.length === 0 ? (
              <div className="flq-shop-empty">
                <span style={{ fontSize: '2.5rem' }}>🍃</span>
                <h3>No products found</h3>
                <p>Try clearing your price or stock filters to see more items.</p>
                <button
                  type="button"
                  onClick={handleClearFilters}
                  className="flq-btn-filter-apply"
                  style={{ maxWidth: '200px', margin: '16px auto 0' }}
                >
                  Reset Filters
                </button>
              </div>
            ) : (
              <>
                <div className="flq-products-grid">
                  {paginatedProducts.map((prod) => {
                    const image = prod.images?.[0];
                    const finalPrice =
                      prod.finalPrice && Number(prod.finalPrice) > 0
                        ? Number(prod.finalPrice)
                        : prod.discountEnabled
                        ? Number(prod.regularPrice) * (1 - prod.discountPercent / 100)
                        : Number(prod.regularPrice);

                    return (
                      <div
                        key={prod.id}
                        className="flq-card"
                        onClick={() => {
                          trackSelectItem({
                            id: prod.id,
                            name: prod.name,
                            price: finalPrice,
                            category: prod.category?.name,
                          });
                          router.push('/product/' + prod.slug);
                        }}
                        style={{ cursor: 'pointer' }}
                      >
                        <div className="flq-card-img-anchor">
                          {prod.discountEnabled && prod.discountPercent > 0 && (
                            <span className="flq-discount-badge">
                              -{prod.discountPercent}%
                            </span>
                          )}
                          {image ? (
                            <SafeImage
                              src={image.url}
                              alt={image.altText || prod.name}
                              className="flq-card-img"
                            />
                          ) : (
                            <div className="flq-card-no-img">
                              <span style={{ fontSize: '2rem' }}>📦</span>
                              <span>No Image</span>
                            </div>
                          )}
                        </div>

                        <div className="flq-card-body">
                          <h3 className="flq-card-title">
                            <span className="flq-card-title-text">{prod.name}</span>
                          </h3>
                          <span className="flq-card-meta">
                            {prod.category?.name || 'General'}
                          </span>

                          <div className="flq-card-price-row">
                            {prod.discountEnabled && (
                              <span className="flq-price-original">
                                {formatTaka(prod.regularPrice)}
                              </span>
                            )}
                            <span
                              className={`flq-price-final ${
                                !prod.discountEnabled ? 'plain' : ''
                              }`}
                            >
                              {formatTaka(finalPrice)}
                            </span>
                          </div>

                          {/* Dual Action Buttons */}
                          <div className="flq-card-btn-stack">
                            <button
                              type="button"
                              onClick={(e) => handleAddToCart(e, prod, finalPrice)}
                              className="flq-btn-addtocart"
                            >
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
                                <circle cx="9" cy="21" r="1" />
                                <circle cx="20" cy="21" r="1" />
                                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
                              </svg>
                              <span>Add to Cart</span>
                            </button>
                            <button
                              type="button"
                              onClick={(e) => handleBuyNow(e, prod, finalPrice)}
                              className="flq-btn-buynow"
                            >
                              <svg
                                width="15"
                                height="15"
                                viewBox="0 0 24 24"
                                fill="none"
                                stroke="currentColor"
                                strokeWidth="2.2"
                                strokeLinecap="round"
                                strokeLinejoin="round"
                              >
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

                {/* Numbered Pagination Bar */}
                {totalPages > 1 && (
                  <div className="flq-pagination-bar">
                    <button
                      type="button"
                      onClick={() => handlePageChange(currentPage - 1)}
                      disabled={currentPage === 1}
                      className="flq-page-nav-btn"
                      aria-label="Previous Page"
                    >
                      &lsaquo;
                    </button>
                    {Array.from({ length: totalPages }, (_, i) => i + 1).map((pageNum) => (
                      <button
                        key={pageNum}
                        type="button"
                        onClick={() => handlePageChange(pageNum)}
                        className={`flq-page-num-btn ${
                          currentPage === pageNum ? 'active' : ''
                        }`}
                      >
                        {pageNum}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => handlePageChange(currentPage + 1)}
                      disabled={currentPage === totalPages}
                      className="flq-page-nav-btn"
                      aria-label="Next Page"
                    >
                      &rsaquo;
                    </button>
                  </div>
                )}
              </>
            )}
          </main>
        </div>
      </div>

      {/* =================================================================
          MOBILE SLIDE-OVER DRAWER FOR FILTERS (< lg)
          ================================================================= */}
      <div
        className={`lg:hidden fixed inset-0 z-50 bg-black/60 backdrop-blur-sm transition-opacity duration-300 ${
          mobileFilterOpen ? 'opacity-100 pointer-events-auto' : 'opacity-0 pointer-events-none'
        }`}
        onClick={() => setMobileFilterOpen(false)}
        aria-hidden="true"
      />
      <aside
        className={`lg:hidden fixed inset-y-0 right-0 z-50 w-[320px] max-w-[88vw] bg-white shadow-2xl flex flex-col justify-between transition-transform duration-300 ease-in-out ${
          mobileFilterOpen ? 'translate-x-0' : 'translate-x-full'
        }`}
        aria-label="Mobile Filters"
      >
        <div className="p-4 border-b border-gray-100 flex items-center justify-between shrink-0">
          <div className="flex items-center gap-2">
            <h2 className="text-lg font-bold text-gray-900 m-0">Filters</h2>
            {activeFiltersCount > 0 && (
              <span className="px-2 py-0.5 rounded-full bg-[#0E8A44]/15 text-[#0E8A44] text-xs font-bold">
                {activeFiltersCount} active
              </span>
            )}
          </div>
          <button
            type="button"
            onClick={() => setMobileFilterOpen(false)}
            className="w-8 h-8 rounded-lg bg-gray-100 text-gray-600 hover:text-gray-900 flex items-center justify-center font-bold"
            aria-label="Close filters"
          >
            ✕
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {/* Dual Range Price Slider */}
          <div>
            <h3 className="text-sm font-bold text-gray-900 mb-3">Filter By Price</h3>
            <div className="flq-range-slider-wrap">
              <div className="flq-range-track" />
              <div
                className="flq-range-highlight"
                style={{
                  left: `calc(9px + ${minPercent * 0.01} * (100% - 18px))`,
                  width: `calc(${Math.max(0, maxPercent - minPercent) * 0.01} * (100% - 18px))`,
                }}
              />
              <input
                type="range"
                min={minPriceBound}
                max={maxPriceBound}
                value={priceMin}
                onChange={(e) => {
                  const val = Math.min(Number(e.target.value), priceMax - 50);
                  setPriceMin(val);
                }}
                className="flq-thumb flq-thumb-left"
                aria-label="Minimum price"
              />
              <input
                type="range"
                min={minPriceBound}
                max={maxPriceBound}
                value={priceMax}
                onChange={(e) => {
                  const val = Math.max(Number(e.target.value), priceMin + 50);
                  setPriceMax(val);
                }}
                className="flq-thumb flq-thumb-right"
                aria-label="Maximum price"
              />
            </div>

            <div className="flex items-center justify-between text-xs text-gray-600 mb-3">
              <span>Price: <strong>৳{priceMin}</strong></span>
              <span>—</span>
              <span><strong>৳{priceMax}</strong></span>
            </div>

            <div className="flex items-center gap-2">
              <div className="flq-price-input-box flex-1">
                <span className="flq-price-prefix">৳</span>
                <input
                  type="number"
                  value={priceMin}
                  onChange={(e) => setPriceMin(Number(e.target.value))}
                  className="flq-price-input"
                  placeholder="Min"
                />
              </div>
              <span className="text-gray-400 font-bold">-</span>
              <div className="flq-price-input-box flex-1">
                <span className="flq-price-prefix">৳</span>
                <input
                  type="number"
                  value={priceMax}
                  onChange={(e) => setPriceMax(Number(e.target.value))}
                  className="flq-price-input"
                  placeholder="Max"
                />
              </div>
            </div>
          </div>

          {/* Stock Status */}
          <div>
            <h3 className="text-sm font-bold text-gray-900 mb-3">Stock Status</h3>
            <div className="space-y-2.5">
              <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={onSaleOnly}
                  onChange={(e) => {
                    setOnSaleOnly(e.target.checked);
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 accent-[#0E8A44] rounded"
                />
                <span>On sale only</span>
              </label>
              <label className="flex items-center gap-2.5 text-sm text-gray-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={inStockOnly}
                  onChange={(e) => {
                    setInStockOnly(e.target.checked);
                    setCurrentPage(1);
                  }}
                  className="w-4 h-4 accent-[#0E8A44] rounded"
                />
                <span>In stock</span>
              </label>
            </div>
          </div>
        </div>

        {/* Drawer Footer Actions */}
        <div className="p-4 border-t border-gray-100 flex items-center gap-3 bg-gray-50/80">
          <button
            type="button"
            onClick={() => {
              handleClearFilters();
              setMobileFilterOpen(false);
            }}
            className="flex-1 py-2.5 px-3 rounded-xl border border-solid border-gray-300 bg-white text-gray-700 text-sm font-semibold hover:bg-gray-100 transition-colors"
          >
            Clear All
          </button>
          <button
            type="button"
            onClick={() => {
              handleApplyPriceFilter();
              setMobileFilterOpen(false);
            }}
            className="flex-1 py-2.5 px-3 rounded-xl bg-[#0E8A44] text-white text-sm font-bold shadow-md hover:bg-[#0A6E36] transition-colors"
          >
            Apply Filters
          </button>
        </div>
      </aside>

      {/* Scoped CSS Styles for Shop / All Products */}
      <style>{`
        .flq-shop-page {
          background: #F8FAF9;
          min-height: calc(100vh - 120px);
          padding-top: 28px;
          padding-bottom: 64px;
        }
        .hp-container {
          max-width: 1400px;
          margin-left: auto;
          margin-right: auto;
          padding-left: 24px;
          padding-right: 24px;
          box-sizing: border-box;
          width: 100%;
        }
        .flq-shop-layout {
          display: grid;
          grid-template-columns: 270px 1fr;
          gap: 28px;
          align-items: flex-start;
        }

        /* Sidebar Filter Card */
        .flq-shop-sidebar {
          position: sticky;
          top: 80px;
        }
        .flq-filter-card {
          background: #FFFFFF;
          border-radius: 12px;
          border: 1px solid #EAEAEA;
          padding: 22px 20px;
          box-shadow: 0 2px 10px rgba(0, 0, 0, 0.03);
        }
        .flq-filter-heading {
          font-size: 1.15rem;
          font-weight: 800;
          color: #1A1A1A;
          margin: 0 0 14px;
          letter-spacing: -0.01em;
        }
        .flq-filter-divider {
          height: 1px;
          background: #EFEFEF;
          margin: 16px 0;
        }
        .flq-filter-subheading {
          font-size: 0.94rem;
          font-weight: 700;
          color: #1A1A1A;
          margin: 0 0 14px;
        }

        /* Dual Range Slider */
        .flq-range-slider-wrap {
          position: relative;
          height: 28px;
          margin-bottom: 16px;
          display: flex;
          align-items: center;
        }
        .flq-range-track {
          position: absolute;
          left: 9px;
          right: 9px;
          height: 6px;
          background: #E5E7EB;
          border-radius: 999px;
          top: 50%;
          transform: translateY(-50%);
          z-index: 10;
        }
        .flq-range-highlight {
          position: absolute;
          height: 6px;
          background: #0E8A44;
          border-radius: 999px;
          top: 50%;
          transform: translateY(-50%);
          pointer-events: none;
          z-index: 11;
        }
        .flq-thumb {
          position: absolute;
          left: 0;
          right: 0;
          width: 100%;
          height: 6px;
          background: transparent !important;
          pointer-events: none;
          -webkit-appearance: none;
          appearance: none;
          top: 50%;
          transform: translateY(-50%);
          margin: 0;
          padding: 0;
          border: none;
          outline: none;
        }
        .flq-thumb.flq-thumb-left {
          z-index: 20;
        }
        .flq-thumb.flq-thumb-right {
          z-index: 21;
        }
        .flq-thumb::-webkit-slider-runnable-track {
          -webkit-appearance: none;
          background: transparent !important;
          border: none !important;
          height: 6px;
        }
        .flq-thumb::-moz-range-track {
          background: transparent !important;
          border: none !important;
          height: 6px;
        }
        .flq-thumb::-webkit-slider-thumb {
          pointer-events: auto;
          -webkit-appearance: none;
          appearance: none;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #0E8A44;
          border: 2.5px solid #FFFFFF;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
          cursor: pointer;
          position: relative;
          z-index: 30;
          transition: transform 0.15s ease;
          margin-top: -6px;
        }
        .flq-thumb::-webkit-slider-thumb:hover {
          transform: scale(1.18);
        }
        .flq-thumb::-moz-range-thumb {
          pointer-events: auto;
          width: 18px;
          height: 18px;
          border-radius: 50%;
          background: #0E8A44;
          border: 2.5px solid #FFFFFF;
          box-shadow: 0 2px 6px rgba(0, 0, 0, 0.28);
          cursor: pointer;
          position: relative;
          z-index: 30;
        }

        /* Price Inputs */
        .flq-price-inputs-row {
          display: flex;
          align-items: center;
          gap: 8px;
          margin-bottom: 14px;
        }
        .flq-price-input-box {
          flex: 1;
          display: flex;
          align-items: center;
          background: #FFFFFF;
          border: 1px solid #D1D5DB;
          border-radius: 6px;
          padding: 6px 10px;
        }
        .flq-price-prefix {
          font-size: 0.85rem;
          color: #6B7280;
          font-weight: 600;
          margin-right: 4px;
        }
        .flq-price-input {
          width: 100%;
          border: none;
          outline: none;
          font-size: 0.88rem;
          color: #1A1A1A;
          font-weight: 600;
          padding: 0;
          background: transparent;
        }
        .flq-price-dash {
          color: #888888;
          font-weight: 600;
        }

        /* Buttons in Filter Card */
        .flq-btn-filter-apply {
          width: 100%;
          padding: 9px 12px;
          border-radius: 6px;
          background: #0E8A44;
          border: none;
          color: #FFFFFF;
          font-size: 0.88rem;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.2s ease, transform 0.15s ease;
        }
        .flq-btn-filter-apply:hover {
          background: #0A6E36;
          transform: translateY(-1px);
        }
        .flq-checkbox-group {
          display: flex;
          flex-direction: column;
          gap: 10px;
          margin-bottom: 16px;
        }
        .flq-checkbox-label {
          display: flex;
          align-items: center;
          gap: 9px;
          font-size: 0.88rem;
          color: #444444;
          cursor: pointer;
          user-select: none;
        }
        .flq-checkbox {
          width: 16px;
          height: 16px;
          accent-color: #0E8A44;
          cursor: pointer;
        }
        .flq-btn-filter-clear {
          width: 100%;
          padding: 8px 12px;
          border-radius: 6px;
          background: #F3F4F6;
          border: 1px solid #E5E7EB;
          color: #555555;
          font-size: 0.84rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          cursor: pointer;
          transition: background 0.2s ease;
        }
        .flq-btn-filter-clear:hover {
          background: #E5E7EB;
          color: #1A1A1A;
        }

        /* Top Bar */
        @media (max-width: 1023px) {
          .flq-shop-topbar {
            display: none !important;
          }
        }
        @media (min-width: 1024px) {
          .flq-shop-topbar {
            display: flex;
            align-items: center;
            justify-content: space-between;
            margin-bottom: 20px;
          }
        }
        .flq-shop-title {
          font-size: clamp(1.4rem, 2.5vw, 1.85rem);
          font-weight: 800;
          color: #111827;
          margin: 0;
          letter-spacing: -0.02em;
        }
        .flq-sort-box {
          display: flex;
          align-items: center;
          gap: 8px;
          background: #FFFFFF;
          border: 1px solid #E5E7EB;
          border-radius: 8px;
          padding: 6px 12px;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.04);
        }
        .flq-sort-select {
          border: none;
          outline: none;
          background: transparent;
          font-size: 0.86rem;
          color: #333333;
          font-weight: 600;
          cursor: pointer;
        }

        /* 4-Column Product Grid */
        .flq-products-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 18px;
          margin-bottom: 36px;
        }
        .flq-card {
          position: relative;
          background: #FFFFFF;
          border-radius: 10px;
          border: 1px solid #EFEFEF;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
          box-shadow: 0 1px 3px rgba(0, 0, 0, 0.03);
        }
        .flq-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.06);
          border-color: #D2EADC;
        }
        .flq-discount-badge {
          position: absolute;
          top: 10px;
          left: 10px;
          background: #DC2626;
          color: #FFFFFF;
          font-size: 0.74rem;
          font-weight: 800;
          padding: 2.5px 8px;
          border-radius: 999px;
          z-index: 4;
          box-shadow: 0 2px 6px rgba(220, 38, 38, 0.35);
          line-height: 1.2;
          pointer-events: none;
        }
        .flq-card-img-anchor {
          display: block;
          width: 100%;
          aspect-ratio: 1;
          background: #F8FAF9;
          overflow: hidden;
          position: relative;
        }
        .flq-card-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.3s ease;
        }
        .flq-card:hover .flq-card-img {
          transform: scale(1.05);
        }
        .flq-card-no-img {
          width: 100%;
          height: 100%;
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          color: #999999;
          font-size: 0.78rem;
        }
        .flq-card-body {
          padding: 12px 14px 14px;
          display: flex;
          flex-direction: column;
          flex: 1;
          gap: 2px;
        }
        .flq-card-title {
          height: 44px;
          display: flex;
          align-items: center;
          margin: 0 0 2px;
        }
        .flq-card-title-text {
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
          width: 100%;
          font-size: 16px;
          font-weight: 700;
          line-height: 1.35;
          color: #111827;
        }
        @media (min-width: 640px) {
          .flq-card-title-text {
            font-size: 17px;
          }
        }
        .flq-card-meta {
          font-size: 13px;
          font-weight: 500;
          color: #4B5563;
          margin-top: 2px;
          margin-bottom: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
          display: block;
        }
        @media (min-width: 640px) {
          .flq-card-meta {
            font-size: 14px;
          }
        }
        .flq-card-price-row {
          display: flex;
          align-items: baseline;
          gap: 8px;
          margin-top: 2px;
          margin-bottom: 8px;
        }
        .flq-price-original {
          font-size: 0.88rem;
          color: #888888;
          text-decoration: line-through;
        }
        .flq-price-final {
          font-size: 1.15rem;
          font-weight: 800;
          color: #0E8A44;
        }
        .flq-price-final.plain {
          color: #111827;
        }
        .flq-card-btn-stack {
          display: flex;
          flex-direction: column;
          gap: 6px;
          margin-top: auto;
        }
        .flq-btn-addtocart {
          width: 100%;
          padding: 8px 10px;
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
        .flq-btn-addtocart:hover {
          background: #E4F3EA;
          border-color: #0A6E36;
          color: #0A6E36;
          transform: translateY(-1px);
        }
        .flq-btn-buynow {
          width: 100%;
          padding: 8px 10px;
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
        .flq-btn-buynow::before {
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
        .flq-btn-buynow:hover {
          background: linear-gradient(135deg, #0A6E36 0%, #08552A 100%);
          transform: translateY(-1px);
          box-shadow: 0 5px 14px rgba(14, 138, 68, 0.4);
        }
        .flq-btn-buynow:active {
          transform: scale(0.97);
        }
        @keyframes btn-shimmer-sweep {
          0% { transform: translateX(-150%) skewX(-20deg); }
          35%, 100% { transform: translateX(250%) skewX(-20deg); }
        }

        /* Numbered Pagination */
        .flq-pagination-bar {
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 6px;
          margin-top: 28px;
        }
        .flq-page-nav-btn, .flq-page-num-btn {
          min-width: 38px;
          height: 38px;
          padding: 0 10px;
          border-radius: 6px;
          border: 1px solid #E5E7EB;
          background: #FFFFFF;
          color: #333333;
          font-size: 0.9rem;
          font-weight: 600;
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: all 0.15s ease;
        }
        .flq-page-nav-btn:hover:not(:disabled), .flq-page-num-btn:hover {
          border-color: #0E8A44;
          color: #0E8A44;
        }
        .flq-page-num-btn.active {
          background: #0E8A44;
          border-color: #0E8A44;
          color: #FFFFFF;
          font-weight: 700;
        }
        .flq-page-nav-btn:disabled {
          opacity: 0.4;
          cursor: not-allowed;
        }

        /* Loading & Empty states */
        .flq-shop-loading, .flq-shop-empty {
          text-align: center;
          padding: 56px 20px;
          color: #666666;
          background: #FFFFFF;
          border-radius: 12px;
          border: 1px solid #EAEAEA;
        }
        .flq-spinner {
          width: 36px;
          height: 36px;
          border: 3px solid #EAEAEA;
          border-top-color: #0E8A44;
          border-radius: 50%;
          animation: flq-spin 0.8s linear infinite;
          margin: 0 auto 14px;
        }
        @keyframes flq-spin {
          to { transform: rotate(360deg); }
        }

        /* Responsive */
        @media (max-width: 1100px) {
          .flq-products-grid {
            grid-template-columns: repeat(3, 1fr);
            gap: 14px;
          }
        }
        @media (max-width: 860px) {
          .flq-shop-layout {
            grid-template-columns: 1fr;
            gap: 20px;
          }
          .flq-shop-sidebar {
            position: static;
          }
          .flq-products-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
          }
        }
        @media (max-width: 480px) {
          .flq-shop-page {
            padding-top: 16px;
          }
          .flq-products-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 8px;
          }
          .flq-card-body {
            padding: 10px 8px 8px;
            gap: 2px;
          }
          .flq-card-title {
            height: 44px;
            display: flex;
            align-items: center;
          }
          .flq-card-title-text {
            font-size: 15px;
            font-weight: 700;
          }
          .flq-card-meta {
            font-size: 13px;
            font-weight: 500;
          }
          .flq-price-final {
            font-size: 1.05rem;
          }
          .flq-btn-addtocart, .flq-btn-buynow {
            font-size: 0.8rem;
            padding: 7px 6px;
          }
        }
      `}</style>
    </div>
  );
}

export default function AllProductsPage() {
  return (
    <Suspense
      fallback={
        <PageLoadingState label="দোকানের পণ্য লোড হচ্ছে..." minHeight="min-h-[60vh]" />
      }
    >
      <AllProductsContent />
    </Suspense>
  );
}
