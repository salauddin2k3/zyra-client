'use client';

import React from 'react';

export interface TierPrice {
  id: string;
  quantity: number;
  title: string;
  discountType: 'price' | 'percentage';
  price: number;
  originalPrice?: number;
  percentageOff?: number;
  badgeText?: string;
  freeDelivery: boolean;
}

interface TierPricingEditorProps {
  tiers: TierPrice[];
  onChange: (tiers: TierPrice[]) => void;
  basePrice: number;
}

function formatTaka(amount: number): string {
  return `৳${Number(amount || 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export default function TierPricingEditor({ tiers, onChange, basePrice }: TierPricingEditorProps) {
  const handleAddTier = () => {
    const nextQty = tiers.length > 0 ? Math.max(...tiers.map((t) => t.quantity)) + 1 : 1;
    const defaultPrice = basePrice > 0 ? Math.round(basePrice * nextQty * 0.9) : 0;
    const defaultMRP = basePrice > 0 ? Math.round(basePrice * nextQty) : 0;

    const newTier: TierPrice = {
      id: Math.random().toString(36).substring(2, 9),
      quantity: nextQty,
      title: `${nextQty} পিস ${nextQty > 1 ? '(স্পেশাল অফার)' : ''}`.trim(),
      discountType: 'price',
      price: defaultPrice,
      originalPrice: defaultMRP > defaultPrice ? defaultMRP : undefined,
      badgeText: nextQty === 2 ? 'সবচেয়ে জনপ্রিয়' : nextQty === 3 ? 'বেস্ট সেলার' : '',
      freeDelivery: nextQty >= 3,
    };
    onChange([...tiers, newTier]);
  };

  const handleUpdateTier = (index: number, patch: Partial<TierPrice>) => {
    const updated = [...tiers];
    updated[index] = { ...updated[index], ...patch };
    onChange(updated);
  };

  const handleRemoveTier = (index: number) => {
    onChange(tiers.filter((_, i) => i !== index));
  };

  const handleApplyPreset = () => {
    const p = basePrice > 0 ? basePrice : 500;
    const presetTiers: TierPrice[] = [
      {
        id: Math.random().toString(36).substring(2, 9),
        quantity: 1,
        title: '১ পিস (স্ট্যান্ডার্ড)',
        discountType: 'price',
        price: Math.round(p),
        originalPrice: Math.round(p * 1.15),
        badgeText: '',
        freeDelivery: false,
      },
      {
        id: Math.random().toString(36).substring(2, 9),
        quantity: 2,
        title: '২ পিস (ধামাকা অফার)',
        discountType: 'price',
        price: Math.round(p * 2 * 0.9), // 10% off
        originalPrice: Math.round(p * 2),
        percentageOff: 10,
        badgeText: 'সবচেয়ে জনপ্রিয়',
        freeDelivery: false,
      },
      {
        id: Math.random().toString(36).substring(2, 9),
        quantity: 3,
        title: '৩ পিস (মেগা সেভার)',
        discountType: 'price',
        price: Math.round(p * 3 * 0.8), // 20% off
        originalPrice: Math.round(p * 3),
        percentageOff: 20,
        badgeText: 'বেস্ট সেলার',
        freeDelivery: true,
      },
    ];
    onChange(presetTiers);
  };

  return (
    <div
      style={{
        border: '1px solid var(--color-border)',
        borderRadius: 'var(--radius-md, 8px)',
        padding: '16px',
        background: '#ffffff',
        marginBottom: 'var(--space-md, 16px)',
      }}
    >
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12, flexWrap: 'wrap', gap: 8 }}>
        <div>
          <h3 style={{ fontSize: '1rem', fontWeight: 700, margin: 0, color: 'var(--color-text, #0f172a)', display: 'flex', alignItems: 'center', gap: 8 }}>
            <span>📦</span> Quantity-Based Tier Pricing / Volume Discounts
          </h3>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.8rem', color: 'var(--color-text-muted, #64748b)' }}>
            ১ পিস, ২ পিস বা ৩ পিস অর্ডারে আকর্ষণীয় প্যাকেজ মূল্য এবং ফ্রি ডেলিভারি অফার দিন।
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            type="button"
            onClick={handleApplyPreset}
            style={{
              padding: '6px 12px',
              fontSize: '0.78rem',
              fontWeight: 600,
              background: '#f0fdf4',
              color: '#16a34a',
              border: '1px solid #bbf7d0',
              borderRadius: 6,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
            title="১ পিস, ২ পিস ও ৩ পিসের স্ট্যান্ডার্ড অফার যুক্ত করুন"
          >
            <span>⚡</span> Apply 1-2-3 Preset
          </button>
          <button
            type="button"
            onClick={handleAddTier}
            style={{
              padding: '6px 14px',
              fontSize: '0.78rem',
              fontWeight: 600,
              background: 'var(--color-accent, #2563eb)',
              color: '#fff',
              border: 'none',
              borderRadius: 6,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: 4,
            }}
          >
            <span>+</span> Add Tier
          </button>
        </div>
      </div>

      {tiers.length === 0 ? (
        <div
          style={{
            border: '2px dashed #e2e8f0',
            borderRadius: 8,
            padding: '24px 16px',
            textAlign: 'center',
            background: '#f8fafc',
          }}
        >
          <div style={{ fontSize: '1.8rem', marginBottom: 6 }}>🎁</div>
          <p style={{ margin: 0, fontSize: '0.85rem', fontWeight: 600, color: '#334155' }}>
            এখনও কোনো প্যাকেজ অফার সেট করা হয়নি
          </p>
          <p style={{ margin: '4px 0 14px 0', fontSize: '0.78rem', color: '#64748b' }}>
            গ্রাহকদের বেশি পরিমাণে কেনাকাটায় উৎসাহিত করতে ২ পিস বা ৩ পিসের আকর্ষণীয় অফার যুক্ত করুন।
          </p>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center' }}>
            <button
              type="button"
              onClick={handleApplyPreset}
              style={{
                padding: '7px 16px',
                fontSize: '0.82rem',
                fontWeight: 600,
                background: '#16a34a',
                color: '#fff',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              ⚡ Apply Popular 1-2-3 Preset
            </button>
            <button
              type="button"
              onClick={handleAddTier}
              style={{
                padding: '7px 16px',
                fontSize: '0.82rem',
                fontWeight: 600,
                background: '#fff',
                color: '#334155',
                border: '1px solid #cbd5e1',
                borderRadius: 6,
                cursor: 'pointer',
              }}
            >
              + Create Custom Tier
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {tiers.map((tier, idx) => (
            <div
              key={tier.id || idx}
              style={{
                border: '1px solid #e2e8f0',
                borderRadius: 8,
                padding: '12px 14px',
                background: '#f8fafc',
                position: 'relative',
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span
                    style={{
                      background: '#0f172a',
                      color: '#fff',
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      padding: '2px 8px',
                      borderRadius: 12,
                    }}
                  >
                    Tier #{idx + 1}
                  </span>
                  <span style={{ fontSize: '0.85rem', fontWeight: 700, color: '#1e293b' }}>
                    {tier.quantity} Unit{tier.quantity > 1 ? 's' : ''} Package
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => handleRemoveTier(idx)}
                  style={{
                    background: 'none',
                    border: 'none',
                    color: '#ef4444',
                    fontSize: '0.8rem',
                    fontWeight: 600,
                    cursor: 'pointer',
                    padding: '2px 6px',
                  }}
                  title="Remove this tier"
                >
                  ✕ Remove
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 10 }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 4, color: '#475569' }}>
                    Quantity (পিস) *
                  </label>
                  <input
                    type="number"
                    min="1"
                    value={tier.quantity}
                    onChange={(e) => handleUpdateTier(idx, { quantity: parseInt(e.target.value) || 1 })}
                    style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 4, color: '#475569' }}>
                    Title (শিরোনাম) *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. ২ পিস (ধামাকা অফার)"
                    value={tier.title}
                    onChange={(e) => handleUpdateTier(idx, { title: e.target.value })}
                    style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 4, color: '#475569' }}>
                    Package Price (বিক্রয় মূল্য ৳) *
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 850"
                    value={tier.price || ''}
                    onChange={(e) => handleUpdateTier(idx, { price: parseFloat(e.target.value) || 0 })}
                    style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff', fontWeight: 700 }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 4, color: '#475569' }}>
                    Original MRP (কাটা মূল্য ৳)
                  </label>
                  <input
                    type="number"
                    min="0"
                    step="1"
                    placeholder="e.g. 1000"
                    value={tier.originalPrice ?? ''}
                    onChange={(e) => handleUpdateTier(idx, { originalPrice: e.target.value ? parseFloat(e.target.value) : undefined })}
                    style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 4, color: '#475569' }}>
                    Badge Text (ব্যাজ/হাইলাইট)
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. সবচেয়ে জনপ্রিয়, বেস্ট সেলার"
                    value={tier.badgeText || ''}
                    onChange={(e) => handleUpdateTier(idx, { badgeText: e.target.value })}
                    style={{ width: '100%', padding: '6px 10px', fontSize: '0.85rem', border: '1px solid #cbd5e1', borderRadius: 6, background: '#fff' }}
                  />
                </div>
              </div>

              <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid #e2e8f0' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.82rem', fontWeight: 600, color: '#047857', cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={tier.freeDelivery}
                    onChange={(e) => handleUpdateTier(idx, { freeDelivery: e.target.checked })}
                    style={{ width: 16, height: 16, cursor: 'pointer' }}
                  />
                  <span>🚚 Free Delivery (এই প্যাকেজে ডেলিভারি চার্জ সম্পূর্ণ ফ্রি)</span>
                </label>

                {tier.price > 0 && tier.quantity > 0 && (
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>
                    Unit price: <strong>{formatTaka(tier.price / tier.quantity)}</strong> / pc
                  </span>
                )}
              </div>
            </div>
          ))}

          {/* Live Store Preview */}
          <div style={{ marginTop: 12, padding: 12, background: '#f1f5f9', borderRadius: 8 }}>
            <div style={{ fontSize: '0.75rem', fontWeight: 700, color: '#475569', marginBottom: 8, textTransform: 'uppercase' }}>
              👁️ Customer View Preview:
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
              {tiers.map((t, i) => (
                <div
                  key={t.id || i}
                  style={{
                    border: '2px solid var(--color-accent, #2563eb)',
                    borderRadius: 8,
                    padding: '10px 12px',
                    background: '#fff',
                    position: 'relative',
                  }}
                >
                  {t.badgeText && (
                    <span
                      style={{
                        position: 'absolute',
                        top: -8,
                        right: 8,
                        background: '#dc2626',
                        color: '#fff',
                        fontSize: '0.65rem',
                        fontWeight: 700,
                        padding: '1px 6px',
                        borderRadius: 10,
                      }}
                    >
                      {t.badgeText}
                    </span>
                  )}
                  <div style={{ fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>{t.title}</div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 6, marginTop: 4 }}>
                    <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--color-accent, #2563eb)' }}>
                      {formatTaka(t.price)}
                    </span>
                    {t.originalPrice && t.originalPrice > t.price && (
                      <span style={{ textDecoration: 'line-through', color: '#94a3b8', fontSize: '0.78rem' }}>
                        {formatTaka(t.originalPrice)}
                      </span>
                    )}
                  </div>
                  {t.freeDelivery && (
                    <div style={{ fontSize: '0.72rem', color: '#16a34a', fontWeight: 700, marginTop: 4 }}>
                      ✓ ফ্রি ডেলিভারি
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

