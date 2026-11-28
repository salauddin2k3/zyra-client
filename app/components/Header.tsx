'use client';

import Link from 'next/link';
import { useState, useEffect, useRef, useCallback } from 'react';
import { useCart } from '../lib/cart';
import { apiFetch } from '../lib/api';

interface SubCategory {
  id: string;
  name: string;
  slug: string;
}

interface Category {
  id: string;
  name: string;
  slug: string;
  subcategories?: SubCategory[];
}

export default function Header() {
  const [menuOpen, setMenuOpen] = useState(false);
  const [trayOpen, setTrayOpen] = useState(false);
  const [categories, setCategories] = useState<Category[]>([]);
  const hoverTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const { itemCount } = useCart();

  useEffect(() => {
    apiFetch<{ items: Category[] }>('/api/categories?limit=60')
      .then((res) => setCategories(res.items || []))
      .catch(() => {});
  }, []);

  const handleMouseEnter = useCallback(() => {
    if (hoverTimeoutRef.current) {
      clearTimeout(hoverTimeoutRef.current);
      hoverTimeoutRef.current = null;
    }
    setTrayOpen(true);
  }, []);

  const handleMouseLeave = useCallback(() => {
    hoverTimeoutRef.current = setTimeout(() => {
      setTrayOpen(false);
    }, 180);
  }, []);

  return (
    <header className="flq-header">
      <div className="flq-header-container">
        {/* Left Side: Logo + Nav Links (Home, Combo Offer, All Product) */}
        <div className="flq-header-left">
          <Link href="/" className="flq-logo-link">
            <div className="flq-logo-box">
              <img
                src="/logo2.png"
                alt="Zyra Demo Store"
                className="flq-logo-img"
              />
            </div>
            <span className="flq-brand-name">Zyra Demo Store</span>
          </Link>

          <nav className="flq-desktop-nav">
            <Link href="/" className="flq-nav-item">
              Home
            </Link>
            <Link href="/combos" className="flq-nav-item">
              Combo Offer
            </Link>

            {/* All Product with Mega-Dropdown Category Tray */}
            <div
              className="flq-nav-allprod-wrapper"
              onMouseEnter={handleMouseEnter}
              onMouseLeave={handleMouseLeave}
            >
              <Link
                href="/all-products"
                className="flq-nav-item flq-nav-has-tray"
              >
                <span>All Product</span>
                <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" style={{ transition: 'transform 0.2s', transform: trayOpen ? 'rotate(180deg)' : 'none' }}>
                  <polyline points="6 9 12 15 18 9" />
                </svg>
              </Link>

              {/* Mega-Dropdown Category Tray on Hover */}
              {trayOpen && categories.length > 0 && (
                <div
                  className="flq-mega-tray"
                  onMouseEnter={handleMouseEnter}
                  onMouseLeave={handleMouseLeave}
                >
                  <div className="flq-mega-tray-header">
                    <div>
                      <h4 className="flq-tray-title">Shop by Category</h4>
                      <p className="flq-tray-sub">Browse all available categories & collections</p>
                    </div>
                    <Link
                      href="/all-products"
                      className="flq-tray-all-btn"
                      onClick={() => setTrayOpen(false)}
                    >
                      View All Products →
                    </Link>
                  </div>

                  <div className="flq-mega-tray-grid">
                    {categories.map((cat) => (
                      <div key={cat.id} className="flq-tray-cat-card">
                        <Link
                          href={`/all-products?category=${cat.slug}`}
                          className="flq-tray-cat-title"
                          onClick={() => setTrayOpen(false)}
                        >
                          <span>{cat.name}</span>
                          <span className="flq-cat-arrow">›</span>
                        </Link>
                        {cat.subcategories && cat.subcategories.length > 0 && (
                          <div className="flq-tray-sub-list">
                            {cat.subcategories.slice(0, 4).map((sub) => (
                              <Link
                                key={sub.id}
                                href={`/all-products?category=${sub.slug}`}
                                className="flq-tray-sub-link"
                                onClick={() => setTrayOpen(false)}
                              >
                                {sub.name}
                              </Link>
                            ))}
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          </nav>
        </div>

        {/* Right Side: ONLY Cart & Track Order with vertical text underneath */}
        <div className="flq-header-right">
          {/* Track Order */}
          <Link href="/track" className="flq-action-item" title="Track Order">
            <div className="flq-action-icon-box">
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <rect x="1" y="3" width="15" height="13" rx="1" />
                <polygon points="16 8 20 8 23 11 23 16 16 16 16 8" />
                <circle cx="5.5" cy="18.5" r="2.5" />
                <circle cx="18.5" cy="18.5" r="2.5" />
              </svg>
            </div>
            <span className="flq-action-title">Track Order</span>
          </Link>

          {/* Cart Icon */}
          <Link href="/cart" className="flq-action-item" title="Shopping Cart">
            <div className="flq-action-icon-box" style={{ position: 'relative' }}>
              <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
                <circle cx="9" cy="21" r="1" />
                <circle cx="20" cy="21" r="1" />
                <path d="M1 1h4l2.68 13.39a2 2 0 0 0 2 1.61h9.72a2 2 0 0 0 2-1.61L23 6H6" />
              </svg>
              {itemCount > 0 && (
                <span className="flq-cart-badge">
                  {itemCount}
                </span>
              )}
            </div>
            <span className="flq-action-title">Cart</span>
          </Link>

          {/* Mobile Menu Hamburger */}
          <button
            onClick={() => setMenuOpen(!menuOpen)}
            aria-label={menuOpen ? 'Close menu' : 'Open menu'}
            className="flq-mobile-hamburger"
          >
            {menuOpen ? (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="18" y1="6" x2="6" y2="18" />
                <line x1="6" y1="6" x2="18" y2="18" />
              </svg>
            ) : (
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <line x1="3" y1="12" x2="21" y2="12" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <line x1="3" y1="18" x2="21" y2="18" />
              </svg>
            )}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {menuOpen && (
        <div className="flq-mobile-drawer">
          <Link href="/" className="flq-mob-item" onClick={() => setMenuOpen(false)}>
            <span>Home</span>
            <span>›</span>
          </Link>
          <Link href="/combos" className="flq-mob-item" onClick={() => setMenuOpen(false)}>
            <span>Combo Offer</span>
            <span>›</span>
          </Link>
          <Link href="/all-products" className="flq-mob-item" onClick={() => setMenuOpen(false)}>
            <span>All Product</span>
            <span>›</span>
          </Link>
          <Link href="/track" className="flq-mob-item" onClick={() => setMenuOpen(false)}>
            <span>Track Order</span>
            <span>›</span>
          </Link>
          <Link href="/cart" className="flq-mob-item" onClick={() => setMenuOpen(false)}>
            <span style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span>Shopping Cart</span>
              {itemCount > 0 && <span className="flq-mob-badge">{itemCount}</span>}
            </span>
            <span>›</span>
          </Link>

          {categories.length > 0 && (
            <div style={{ padding: '16px 20px 8px' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#888888', textTransform: 'uppercase', letterSpacing: '0.05em', marginBottom: 8 }}>
                Categories
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {categories.map((c) => (
                  <Link
                    key={c.id}
                    href={`/all-products?category=${c.slug}`}
                    style={{
                      background: '#F8FAF9',
                      border: '1px solid #EAEAEA',
                      borderRadius: 6,
                      padding: '6px 12px',
                      fontSize: '0.82rem',
                      color: '#1A1A1A',
                      textDecoration: 'none',
                    }}
                    onClick={() => setMenuOpen(false)}
                  >
                    {c.name}
                  </Link>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      <style>{`
        .flq-header {
          position: sticky;
          top: 0;
          z-index: 100;
          background: #FFFFFF;
          border-bottom: 1px solid #EFEFEF;
          box-shadow: 0 1px 4px rgba(0, 0, 0, 0.02);
        }
        .flq-header-container {
          max-width: 1400px;
          margin: 0 auto;
          padding: 0 24px;
          height: 68px;
          display: flex;
          align-items: center;
          justify-content: space-between;
        }
        .flq-header-left {
          display: flex;
          align-items: center;
          gap: 36px;
        }
        .flq-logo-link {
          display: inline-flex;
          align-items: center;
          gap: 10px;
          text-decoration: none;
        }
        .flq-logo-box {
          width: 42px;
          height: 42px;
          border-radius: 50%;
          background: #FFFFFF;
          border: 1px solid #EAEAEA;
          display: flex;
          align-items: center;
          justify-content: center;
          overflow: hidden;
          flex-shrink: 0;
        }
        .flq-logo-img {
          width: 100%;
          height: 100%;
          object-fit: contain;
        }
        .flq-brand-name {
          font-weight: 800;
          font-size: 1.28rem;
          color: #0E8A44;
          letter-spacing: -0.02em;
        }
        .flq-desktop-nav {
          display: flex;
          align-items: center;
          gap: 26px;
        }
        .flq-nav-item {
          color: #1A1A1A;
          font-size: 0.94rem;
          font-weight: 600;
          text-decoration: none;
          position: relative;
          padding: 6px 2px;
          transition: color 0.2s ease;
          display: inline-flex;
          align-items: center;
          gap: 4px;
        }
        .flq-nav-item::after {
          content: '';
          position: absolute;
          left: 0;
          bottom: 0;
          width: 0%;
          height: 2px;
          background-color: #0E8A44;
          transition: width 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          border-radius: 2px;
        }
        .flq-nav-item:hover {
          color: #0E8A44;
        }
        .flq-nav-item:hover::after {
          width: 100%;
        }
        .flq-nav-allprod-wrapper {
          position: relative;
        }
        .flq-mega-tray {
          position: absolute;
          top: 100%;
          left: -40px;
          margin-top: 10px;
          width: 780px;
          max-width: 90vw;
          background: #FFFFFF;
          border: 1px solid #EAEAEA;
          border-radius: 12px;
          box-shadow: 0 16px 40px rgba(0, 0, 0, 0.1);
          padding: 24px;
          z-index: 200;
          animation: flqTrayFade 0.2s ease-out;
        }
        @keyframes flqTrayFade {
          from { opacity: 0; transform: translateY(6px); }
          to { opacity: 1; transform: translateY(0); }
        }
        .flq-mega-tray-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          border-bottom: 1px solid #EFEFEF;
          padding-bottom: 14px;
          margin-bottom: 18px;
        }
        .flq-tray-title {
          font-size: 1.05rem;
          font-weight: 800;
          color: #1A1A1A;
          margin: 0 0 2px 0;
        }
        .flq-tray-sub {
          font-size: 0.8rem;
          color: #777777;
          margin: 0;
        }
        .flq-tray-all-btn {
          font-size: 0.85rem;
          font-weight: 700;
          color: #0E8A44;
          text-decoration: none;
          transition: opacity 0.15s;
        }
        .flq-tray-all-btn:hover {
          opacity: 0.8;
        }
        .flq-mega-tray-grid {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 14px;
          max-height: 400px;
          overflow-y: auto;
          padding-right: 4px;
        }
        .flq-tray-cat-card {
          padding: 10px 12px;
          border-radius: 8px;
          background: #F8FAF9;
          border: 1px solid #EAEAEA;
          transition: border-color 0.15s, background 0.15s;
        }
        .flq-tray-cat-card:hover {
          border-color: #0E8A44;
          background: #E4F3EA;
        }
        .flq-tray-cat-title {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 0.88rem;
          font-weight: 700;
          color: #1A1A1A;
          text-decoration: none;
          transition: color 0.15s;
        }
        .flq-tray-cat-card:hover .flq-tray-cat-title {
          color: #0E8A44;
        }
        .flq-cat-arrow {
          font-size: 1.1rem;
          line-height: 1;
          color: #888888;
        }
        .flq-tray-sub-list {
          margin-top: 6px;
          display: flex;
          flex-direction: column;
          gap: 4px;
          border-top: 1px dashed rgba(0, 0, 0, 0.08);
          padding-top: 6px;
        }
        .flq-tray-sub-link {
          font-size: 0.78rem;
          color: #666666;
          text-decoration: none;
          transition: color 0.15s;
        }
        .flq-tray-sub-link:hover {
          color: #0E8A44;
        }
        .flq-header-right {
          display: flex;
          align-items: center;
          gap: 24px;
        }
        .flq-action-item {
          display: flex;
          flex-direction: column;
          align-items: center;
          justify-content: center;
          text-decoration: none;
          color: #1A1A1A;
          gap: 2px;
          transition: color 0.2s, transform 0.15s;
        }
        .flq-action-item:hover {
          color: #0E8A44;
          transform: translateY(-1px);
        }
        .flq-action-icon-box {
          display: flex;
          align-items: center;
          justify-content: center;
          color: inherit;
        }
        .flq-action-title {
          font-size: 0.72rem;
          font-weight: 600;
          color: inherit;
          line-height: 1;
        }
        .flq-cart-badge {
          position: absolute;
          top: -6px;
          right: -9px;
          background: #DC2626;
          color: #FFFFFF;
          border-radius: 999px;
          min-width: 18px;
          height: 18px;
          padding: 0 4px;
          display: flex;
          align-items: center;
          justify-content: center;
          font-size: 0.65rem;
          font-weight: 800;
          border: 2px solid #FFFFFF;
        }
        .flq-mobile-hamburger {
          display: none;
          background: none;
          border: none;
          color: #0E8A44;
          cursor: pointer;
          padding: 4px;
        }
        .flq-mobile-drawer {
          display: flex;
          flex-direction: column;
          background: #FFFFFF;
          border-top: 1px solid #EFEFEF;
          box-shadow: 0 12px 30px rgba(0, 0, 0, 0.08);
          padding: 8px 0 16px;
        }
        .flq-mob-item {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 12px 20px;
          font-size: 0.94rem;
          font-weight: 600;
          color: #1A1A1A;
          text-decoration: none;
          border-bottom: 1px solid #F5F5F5;
        }
        .flq-mob-item:hover {
          color: #0E8A44;
          background: #F8FAF9;
        }
        .flq-mob-badge {
          background: #DC2626;
          color: #FFFFFF;
          border-radius: 999px;
          padding: 2px 7px;
          font-size: 0.7rem;
          font-weight: 700;
        }
        @media (max-width: 768px) {
          .flq-desktop-nav {
            display: none;
          }
          .flq-mobile-hamburger {
            display: block;
          }
          .flq-header-left {
            gap: 16px;
          }
          .flq-brand-name {
            font-size: 1.15rem;
          }
          .flq-header-container {
            padding: 0 16px;
          }
        }
      `}</style>
    </header>
  );
}
