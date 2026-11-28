'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, useCallback } from 'react';
import { apiFetch } from '../lib/api';
import { formatTaka } from '../lib/money';
import { useCart } from '../lib/cart';
import toast from 'react-hot-toast';
import { trackViewItemList, trackSelectItem, trackAddToCart } from '../lib/analytics';
import SafeImage from '../components/SafeImage';
import { ProductGridSkeleton } from '../components/LoadingComponents';

interface Combo {
  id: string;
  name: string;
  sku: string;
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

function ComboCard({ combo }: { combo: Combo }) {
  const router = useRouter();
  const { addItem, setBuyNow } = useCart();

  const image = combo.images?.[0];
  const finalPrice = Number(combo.finalPrice) > 0
    ? Number(combo.finalPrice)
    : combo.discountEnabled
    ? Number(combo.regularPrice) * (1 - combo.discountPercent / 100)
    : Number(combo.regularPrice);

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

    trackAddToCart({
      id: combo.id,
      name: combo.name,
      price: finalPrice,
      quantity: 1,
      category: 'Combo Offers',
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
      className="flq-combo-card"
      onClick={() => {
        trackSelectItem(
          {
            id: combo.id,
            name: combo.name,
            price: finalPrice,
            category: 'Combo Offers',
          },
          'Combo Offers',
          'combo_offers',
        );
        router.push(`/combos/${combo.slug}`);
      }}
      style={{ cursor: 'pointer' }}
    >
      <div className="flq-combo-img-wrap">
        {combo.discountEnabled && combo.discountPercent > 0 && (
          <span className="flq-combo-discount-badge">
            -{combo.discountPercent}%
          </span>
        )}
        <span className="flq-combo-pill-tag">Combo</span>

        {image ? (
          <SafeImage
            src={image.url}
            alt={combo.name}
            className="flq-combo-card-img"
          />
        ) : (
          <div className="flq-combo-no-img">
            <span style={{ fontSize: '2rem' }}>🎁</span>
            <span>No Image</span>
          </div>
        )}
      </div>

      <div className="flq-combo-card-body">
        <h3 className="flq-combo-card-title">
          <span className="flq-combo-card-title-text">{combo.name}</span>
        </h3>
        <p className="flq-combo-card-meta">
          {combo.products && combo.products.length > 0
            ? combo.products.slice(0, 3).map((p) => p.product.name).join(' + ') +
              (combo.products.length > 3 ? ` +${combo.products.length - 3} more` : '')
            : 'Curated Bundle'}
        </p>

        <div className="flq-combo-price-row">
          {combo.discountEnabled && (
            <span className="flq-combo-price-old">
              {formatTaka(combo.regularPrice)}
            </span>
          )}
          <span className="flq-combo-price-final">
            {formatTaka(finalPrice)}
          </span>
        </div>

        {/* Dual Stacked Action Buttons */}
        <div className="flq-combo-btn-stack">
          <button
            type="button"
            onClick={handleAddToCart}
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
            onClick={handleBuyNow}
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
}

export default function ComboOffersPage() {
  const [combos, setCombos] = useState<Combo[]>([]);
  const [loading, setLoading] = useState(true);

  const fetchCombos = useCallback(async () => {
    try {
      const res = await apiFetch<{ items: Combo[] }>('/api/combos?status=active&limit=50');
      const items = res.items || [];
      setCombos(items);
      if (items.length > 0) {
        trackViewItemList(
          items.map((c) => ({
            id: c.id,
            name: c.name,
            price: Number(c.finalPrice) || Number(c.regularPrice) || 0,
            category: 'Combo Offers',
          })),
          'Combo Offers',
          'combo_offers',
        );
      }
    } catch {
      setCombos([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchCombos();
  }, [fetchCombos]);

  return (
    <div className="flq-combos-page">
      <div className="hp-container">
        <div className="flq-combos-header">
          <div>
            <h1 className="flq-combos-title">Combo Offers</h1>
            <p className="flq-combos-subtitle">
              Exclusive money-saving bundles curated for your daily lifestyle and wellness
            </p>
          </div>
        </div>

        {loading ? (
          <div className="flq-combos-grid">
            <ProductGridSkeleton count={6} />
          </div>
        ) : combos.length === 0 ? (
          <div className="flq-combos-empty">
            <span style={{ fontSize: '2.5rem' }}>🎁</span>
            <h3>No combo offers available at the moment</h3>
            <p>Check back soon for exciting bundle deals!</p>
            <Link href="/all-products" className="flq-combos-back-btn">
              Explore All Products
            </Link>
          </div>
        ) : (
          <div className="flq-combos-grid">
            {combos.map((combo) => (
              <ComboCard key={combo.id} combo={combo} />
            ))}
          </div>
        )}
      </div>

      <style>{`
        .flq-combos-page {
          background: #F8FAF9;
          min-height: calc(100vh - 120px);
          padding-top: 36px;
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
        .flq-combos-header {
          margin-bottom: 28px;
        }
        .flq-combos-title {
          font-size: clamp(1.4rem, 2.5vw, 1.85rem);
          font-weight: 800;
          color: #111827;
          margin: 0 0 6px;
          letter-spacing: -0.02em;
        }
        .flq-combos-subtitle {
          font-size: 0.98rem;
          color: #4B5563;
          font-weight: 500;
          margin: 0;
        }

        /* 4-Column Grid */
        .flq-combos-grid {
          display: grid;
          grid-template-columns: repeat(4, 1fr);
          gap: 20px;
        }

        .flq-combo-card {
          position: relative;
          background: #FFFFFF;
          border-radius: 12px;
          border: 1px solid #EFEFEF;
          overflow: hidden;
          display: flex;
          flex-direction: column;
          transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.03);
        }
        .flq-combo-card:hover {
          transform: translateY(-4px);
          box-shadow: 0 10px 24px rgba(0, 0, 0, 0.08);
          border-color: #D2EADC;
        }

        .flq-combo-img-wrap {
          position: relative;
          width: 100%;
          aspect-ratio: 1;
          background: #F8FAF9;
          overflow: hidden;
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .flq-combo-card-img {
          width: 100%;
          height: 100%;
          object-fit: cover;
          transition: transform 0.35s ease;
        }
        .flq-combo-card:hover .flq-combo-card-img {
          transform: scale(1.06);
        }
        .flq-combo-no-img {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          gap: 4px;
          color: #999999;
          font-size: 0.8rem;
        }

        /* Discount Badge: Pill at top-left */
        .flq-combo-discount-badge {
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
        }
        .flq-combo-pill-tag {
          position: absolute;
          top: 10px;
          right: 10px;
          background: #0E8A44;
          color: #FFFFFF;
          font-size: 0.72rem;
          font-weight: 800;
          padding: 2.5px 8px;
          border-radius: 999px;
          z-index: 4;
          box-shadow: 0 2px 6px rgba(14, 138, 68, 0.35);
        }

        .flq-combo-card-body {
          padding: 12px 14px 14px;
          display: flex;
          flex-direction: column;
          flex: 1;
          gap: 2px;
        }
        .flq-combo-card-title {
          height: 44px;
          display: flex;
          align-items: center;
          margin: 0 0 2px;
        }
        .flq-combo-card-title-text {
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
          .flq-combo-card-title-text {
            font-size: 17px;
          }
        }
        .flq-combo-card-meta {
          font-size: 13px;
          font-weight: 500;
          color: #4B5563;
          margin: 2px 0 4px;
          line-height: 1.35;
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        @media (min-width: 640px) {
          .flq-combo-card-meta {
            font-size: 14px;
          }
        }
          display: -webkit-box;
          -webkit-line-clamp: 2;
          -webkit-box-orient: vertical;
          overflow: hidden;
        }
        .flq-combo-price-row {
          display: flex;
          align-items: baseline;
          gap: 8px;
          margin-top: 2px;
          margin-bottom: 8px;
        }
        .flq-combo-price-old {
          font-size: 0.88rem;
          color: #888888;
          text-decoration: line-through;
        }
        .flq-combo-price-final {
          font-size: 1.15rem;
          font-weight: 800;
          color: #0E8A44;
        }

        /* Dual Buttons */
        .flq-combo-btn-stack {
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

        /* States */
        .flq-combos-loading, .flq-combos-empty {
          text-align: center;
          padding: 64px 20px;
          background: #FFFFFF;
          border-radius: 12px;
          border: 1px solid #EAEAEA;
          color: #666666;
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
        .flq-combos-back-btn {
          display: inline-block;
          margin-top: 16px;
          padding: 9px 20px;
          background: #0E8A44;
          color: #FFFFFF;
          border-radius: 6px;
          font-weight: 700;
          font-size: 0.88rem;
          text-decoration: none;
          transition: background 0.2s;
        }
        .flq-combos-back-btn:hover {
          background: #0A6E36;
        }

        /* Responsive */
        @media (max-width: 1100px) {
          .flq-combos-grid {
            grid-template-columns: repeat(3, 1fr);
            gap: 16px;
          }
        }
        @media (max-width: 768px) {
          .flq-combos-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 12px;
          }
        }
        @media (max-width: 480px) {
          .flq-combos-page {
            padding-top: 20px;
          }
          .flq-combos-grid {
            grid-template-columns: repeat(2, 1fr);
            gap: 8px;
          }
          .flq-combo-card-body {
            padding: 10px 8px 8px;
            gap: 2px;
          }
          .flq-combo-card-title {
            height: 44px;
            display: flex;
            align-items: center;
          }
          .flq-combo-card-title-text {
            font-size: 15px;
            font-weight: 700;
          }
          .flq-combo-card-meta {
            font-size: 13px;
            font-weight: 500;
          }
          .flq-combo-price-final {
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
