'use client';

import React from 'react';
import type { TierPrice } from './TierPricingEditor';

interface TierPricingSelectorProps {
  tiers: TierPrice[];
  selectedTierId: string | null;
  onSelectTier: (tier: TierPrice) => void;
  basePrice?: number;
  theme?: 'light' | 'dark';
}

function formatTaka(amount: number): string {
  return `৳${Number(amount || 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export default function TierPricingSelector({
  tiers,
  selectedTierId,
  onSelectTier,
  theme = 'light',
}: TierPricingSelectorProps) {
  if (!tiers || tiers.length === 0) return null;

  const isDark = theme === 'dark';

  return (
    <div className="tier-pricing-selector" style={{ marginBottom: 18 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <label
          style={{
            fontWeight: 800,
            fontSize: '0.88rem',
            color: isDark ? '#f1f5f9' : '#0f172a',
            textTransform: 'uppercase',
            letterSpacing: '0.5px',
            display: 'flex',
            alignItems: 'center',
            gap: 6,
          }}
        >
          <span>🎁</span> প্যাকেজ অফার বেছে নিন (Select Offer):
        </label>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
        {tiers.map((tier) => {
          const isSelected = selectedTierId === tier.id;
          const savings = tier.originalPrice && tier.originalPrice > tier.price ? tier.originalPrice - tier.price : 0;
          const unitPrice = tier.quantity > 0 ? tier.price / tier.quantity : tier.price;

          return (
            <div
              key={tier.id}
              onClick={() => onSelectTier(tier)}
              style={{
                border: isSelected
                  ? isDark
                    ? '2px solid #38bdf8'
                    : '2px solid var(--color-accent, #2563eb)'
                  : isDark
                  ? '1px solid rgba(255, 255, 255, 0.12)'
                  : '1px solid #e2e8f0',
                borderRadius: 12,
                background: isSelected
                  ? isDark
                    ? 'rgba(56, 189, 248, 0.08)'
                    : 'rgba(37, 99, 235, 0.04)'
                  : isDark
                  ? 'rgba(255, 255, 255, 0.03)'
                  : '#ffffff',
                padding: '12px 16px',
                cursor: 'pointer',
                transition: 'all 0.2s ease',
                position: 'relative',
                boxShadow: isSelected
                  ? isDark
                    ? '0 0 15px rgba(56, 189, 248, 0.15)'
                    : '0 4px 12px rgba(37, 99, 235, 0.08)'
                  : 'none',
              }}
            >
              {/* Badge Text */}
              {tier.badgeText && (
                <span
                  style={{
                    position: 'absolute',
                    top: -9,
                    right: 14,
                    background: isSelected ? '#dc2626' : '#ef4444',
                    color: '#ffffff',
                    fontSize: '0.68rem',
                    fontWeight: 800,
                    padding: '2px 8px',
                    borderRadius: 12,
                    boxShadow: '0 2px 6px rgba(220, 38, 38, 0.3)',
                    letterSpacing: '0.3px',
                  }}
                >
                  🔥 {tier.badgeText}
                </span>
              )}

              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
                {/* Left: Radio & Title */}
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <div
                    style={{
                      width: 20,
                      height: 20,
                      borderRadius: '50%',
                      border: isSelected
                        ? isDark
                          ? '2px solid #38bdf8'
                          : '2px solid var(--color-accent, #2563eb)'
                        : isDark
                        ? '2px solid rgba(255, 255, 255, 0.3)'
                        : '2px solid #cbd5e1',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      flexShrink: 0,
                      background: isSelected
                        ? isDark
                          ? '#38bdf8'
                          : 'var(--color-accent, #2563eb)'
                        : 'transparent',
                      transition: 'all 0.15s ease',
                    }}
                  >
                    {isSelected && (
                      <div
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: '50%',
                          background: '#ffffff',
                        }}
                      />
                    )}
                  </div>

                  <div>
                    <div
                      style={{
                        fontWeight: 800,
                        fontSize: '0.92rem',
                        color: isDark ? '#f8fafc' : '#0f172a',
                      }}
                    >
                      {tier.title}
                    </div>

                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 2, flexWrap: 'wrap' }}>
                      <span style={{ fontSize: '0.75rem', color: isDark ? '#94a3b8' : '#64748b' }}>
                        প্রতি পিস: <strong>{formatTaka(unitPrice)}</strong>
                      </span>
                      {tier.freeDelivery && (
                        <span
                          style={{
                            fontSize: '0.72rem',
                            fontWeight: 700,
                            color: '#16a34a',
                            background: isDark ? 'rgba(22, 163, 74, 0.15)' : '#dcfce7',
                            padding: '1px 6px',
                            borderRadius: 6,
                          }}
                        >
                          🚚 ফ্রি ডেলিভারি
                        </span>
                      )}
                    </div>
                  </div>
                </div>

                {/* Right: Price & Savings */}
                <div style={{ textAlign: 'right', flexShrink: 0 }}>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, justifyContent: 'flex-end' }}>
                    {tier.originalPrice && tier.originalPrice > tier.price && (
                      <span
                        style={{
                          textDecoration: 'line-through',
                          fontSize: '0.8rem',
                          color: isDark ? '#64748b' : '#94a3b8',
                        }}
                      >
                        {formatTaka(tier.originalPrice)}
                      </span>
                    )}
                    <span
                      style={{
                        fontSize: '1.15rem',
                        fontWeight: 900,
                        color: isSelected
                          ? isDark
                            ? '#38bdf8'
                            : 'var(--color-accent, #2563eb)'
                          : isDark
                          ? '#f1f5f9'
                          : '#0f172a',
                      }}
                    >
                      {formatTaka(tier.price)}
                    </span>
                  </div>

                  {savings > 0 && (
                    <div style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: 700, marginTop: 1 }}>
                      সাশ্রয় {formatTaka(savings)}
                    </div>
                  )}
                </div>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

