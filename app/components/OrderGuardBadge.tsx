'use client';

import React, { useState } from 'react';

export interface CourierBreakdown {
  id: string;
  name: string;
  total: number;
  delivered: number;
  cancelled: number;
  deliveryRate: number;
  cancellationRate: number;
  status: string;
}

export interface FraudReport {
  phone: string;
  total: number;      // ALL
  delivered: number;  // DLVD
  cancelled: number;  // CANCL
  successRate: number;
  hasRecords: boolean;
  source: 'hoorin' | 'local-fallback';
  updatedAt: string;
  summaryText?: string;
  couriers?: CourierBreakdown[];
}

interface OrderGuardBadgeProps {
  phone: string;
  stats?: FraudReport;
  loading?: boolean;
  onRefresh?: () => void;
  showModalCard?: boolean;
}

export default function OrderGuardBadge({
  phone,
  stats,
  loading = false,
  onRefresh,
  showModalCard = false,
}: OrderGuardBadgeProps) {
  const [showPopover, setShowPopover] = useState(false);

  if (loading) {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem', color: '#64748b' }}>
        <span
          style={{
            display: 'inline-block',
            width: 12,
            height: 12,
            border: '2px solid #94a3b8',
            borderTopColor: 'transparent',
            borderRadius: '50%',
            animation: 'spin 0.8s linear infinite',
          }}
        />
        <span>Checking...</span>
        <style>{`@keyframes spin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }`}</style>
      </div>
    );
  }

  if (!stats) {
    return (
      <div style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: '0.78rem' }}>
        <span style={{ color: '#94a3b8' }}>Unchecked</span>
        {onRefresh && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRefresh();
            }}
            title="Check with Hoorin Order Guard"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 2,
              fontSize: '0.85rem',
              color: '#3b82f6',
              display: 'inline-flex',
              alignItems: 'center',
            }}
          >
            🔍
          </button>
        )}
      </div>
    );
  }

  const { total, delivered, cancelled, successRate, hasRecords, source, summaryText, couriers } = stats;

  // Determine color scheme based on success rate
  let bg = '#f8fafc';
  let border = '#e2e8f0';
  let text = '#475569';
  let badgeLabel = 'New Customer';

  if (hasRecords) {
    if (successRate >= 75) {
      bg = '#ecfdf5';
      border = '#a7f3d0';
      text = '#047857';
      badgeLabel = `${successRate}% High`;
    } else if (successRate >= 50) {
      bg = '#fffbeb';
      border = '#fde68a';
      text = '#b45309';
      badgeLabel = `${successRate}% Moderate`;
    } else {
      bg = '#fff1f2';
      border = '#fecdd3';
      text = '#be123c';
      badgeLabel = `⚠️ ${successRate}% Low`;
    }
  }

  if (showModalCard) {
    return (
      <div
        style={{
          marginTop: 10,
          padding: '10px 14px',
          borderRadius: 8,
          background: bg,
          border: `1px solid ${border}`,
          fontSize: '0.82rem',
        }}
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontWeight: 700, color: text }}>
            <span>🛡️ Order Guard Fraud Report</span>
            <span
              style={{
                fontSize: '0.7rem',
                padding: '2px 6px',
                borderRadius: 4,
                background: source === 'hoorin' ? '#dbeafe' : '#f1f5f9',
                color: source === 'hoorin' ? '#1d4ed8' : '#475569',
                fontWeight: 600,
              }}
            >
              {source === 'hoorin' ? 'Hoorin Verified' : 'Local Store'}
            </span>
          </div>
          {onRefresh && (
            <button
              type="button"
              onClick={onRefresh}
              title="Refresh report from Hoorin"
              style={{
                padding: '3px 8px',
                fontSize: '0.72rem',
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: 4,
                cursor: 'pointer',
                fontWeight: 600,
                color: '#334155',
              }}
            >
              🔄 Refresh
            </button>
          )}
        </div>

        <div style={{ display: 'flex', gap: 16, alignItems: 'center', flexWrap: 'wrap' }}>
          <div>
            <strong>Delivery Rate:</strong>{' '}
            <span style={{ fontWeight: 800, color: text }}>
              {hasRecords ? `${successRate}%` : 'No Records'}
            </span>
          </div>
          <div>
            <strong>ALL:</strong> {total}
          </div>
          <div>
            <strong style={{ color: '#15803d' }}>DLVD:</strong> {delivered}
          </div>
          <div>
            <strong style={{ color: '#b91c1c' }}>CANCL:</strong> {cancelled}
          </div>
          {summaryText && (
            <div style={{ color: '#64748b', fontStyle: 'italic', fontSize: '0.78rem' }}>
              ({summaryText})
            </div>
          )}
        </div>

        {Array.isArray(couriers) && couriers.length > 0 && couriers.some((c) => c.total > 0) && (
          <div style={{ marginTop: 8, paddingTop: 6, borderTop: `1px dashed ${border}`, display: 'flex', gap: 12, flexWrap: 'wrap', fontSize: '0.75rem' }}>
            {couriers
              .filter((c) => c.total > 0)
              .map((c) => (
                <span key={c.id} style={{ background: '#fff', padding: '2px 6px', borderRadius: 4, border: '1px solid #e2e8f0' }}>
                  <strong>{c.name}:</strong> {c.delivered}/{c.total} dlvd ({c.deliveryRate}%)
                </span>
              ))}
          </div>
        )}
      </div>
    );
  }

  return (
    <div
      style={{ position: 'relative', display: 'inline-block' }}
      onMouseEnter={() => setShowPopover(true)}
      onMouseLeave={() => setShowPopover(false)}
    >
      <div
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          padding: '4px 8px',
          borderRadius: 6,
          background: bg,
          border: `1px solid ${border}`,
          fontSize: '0.78rem',
          lineHeight: 1.2,
          cursor: 'pointer',
          whiteSpace: 'nowrap',
        }}
      >
        <span style={{ fontWeight: 800, color: text }}>
          {hasRecords ? `${successRate}%` : 'New'}
        </span>
        <span style={{ color: '#64748b', fontSize: '0.72rem' }}>
          ({delivered}/{total})
        </span>
        <span
          style={{
            fontSize: '0.66rem',
            padding: '1px 4px',
            borderRadius: 3,
            background: source === 'hoorin' ? '#dbeafe' : '#e2e8f0',
            color: source === 'hoorin' ? '#1e40af' : '#475569',
            fontWeight: 700,
          }}
          title={source === 'hoorin' ? 'Verified by Hoorin Multi-Courier API' : 'Calculated from local store orders'}
        >
          {source === 'hoorin' ? 'Hoorin' : 'Local'}
        </span>
        {onRefresh && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onRefresh();
            }}
            title="Refresh from Hoorin Order Guard"
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              padding: 0,
              marginLeft: 2,
              fontSize: '0.75rem',
              color: '#64748b',
              lineHeight: 1,
            }}
          >
            🔄
          </button>
        )}
      </div>

      {/* Hover popover breakdown */}
      {showPopover && (
        <div
          style={{
            position: 'absolute',
            bottom: '100%',
            left: 0,
            marginBottom: 6,
            zIndex: 9999,
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: 8,
            padding: '10px 12px',
            boxShadow: '0 10px 25px -5px rgba(0, 0, 0, 0.15)',
            width: 240,
            fontSize: '0.78rem',
            color: '#1e293b',
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6, borderBottom: '1px solid #f1f5f9', paddingBottom: 4 }}>
            <span style={{ fontWeight: 700, color: '#0f172a' }}>🛡️ Order Guard Report</span>
            <span style={{ fontSize: '0.68rem', color: source === 'hoorin' ? '#2563eb' : '#64748b', fontWeight: 600 }}>
              {source === 'hoorin' ? 'Hoorin Network' : 'Store Fallback'}
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 4, marginBottom: 6 }}>
            <div><strong>ALL Parcels:</strong> {total}</div>
            <div><strong>Success Rate:</strong> <span style={{ color: text, fontWeight: 700 }}>{successRate}%</span></div>
            <div style={{ color: '#16a34a' }}><strong>Delivered:</strong> {delivered}</div>
            <div style={{ color: '#dc2626' }}><strong>Cancelled:</strong> {cancelled}</div>
          </div>

          {summaryText && (
            <div style={{ fontSize: '0.72rem', color: '#64748b', marginBottom: 6, fontStyle: 'italic' }}>
              {summaryText}
            </div>
          )}

          {Array.isArray(couriers) && couriers.length > 0 && couriers.some((c) => c.total > 0) && (
            <div style={{ borderTop: '1px solid #f1f5f9', paddingTop: 6 }}>
              <div style={{ fontSize: '0.7rem', fontWeight: 700, color: '#475569', marginBottom: 2 }}>Courier Breakdown:</div>
              {couriers
                .filter((c) => c.total > 0)
                .map((c) => (
                  <div key={c.id} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: '#334155' }}>
                    <span>{c.name}:</span>
                    <span>{c.delivered}/{c.total} ({c.deliveryRate}%)</span>
                  </div>
                ))}
            </div>
          )}

          <div style={{ marginTop: 6, paddingTop: 4, borderTop: '1px solid #f1f5f9', fontSize: '0.68rem', color: '#94a3b8', textAlign: 'right' }}>
            Updated: {new Date(stats.updatedAt).toLocaleDateString()}
          </div>
        </div>
      )}
    </div>
  );
}
