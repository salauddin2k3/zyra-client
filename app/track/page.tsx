'use client';

import { Suspense, useEffect, useState, useCallback, useRef } from 'react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';

interface MilestoneItem {
  key: string;
  label: string;
  labelBn: string;
  completed: boolean;
  current: boolean;
  date: string | null;
}

interface OrderItem {
  name: string;
  quantity: number;
  unitPrice?: number;
  lineTotal: number;
}

interface OrderDetail {
  orderNumber: string;
  trackingCode?: string;
  date: string;
  items: OrderItem[];
  total: number;
  currentStatus: string;
  customerStatus: string;
  milestones?: MilestoneItem[];
  isCancelled?: boolean;
  isReturned?: boolean;
  timeline?: Array<{ status: string; customerStatus: string; date: string }>;
}

interface TrackingResponse {
  found: boolean;
  multiple?: boolean;
  orders?: OrderDetail[];
  orderNumber?: string;
  trackingCode?: string;
  date?: string;
  items?: OrderItem[];
  total?: number;
  currentStatus?: string;
  customerStatus?: string;
  milestones?: MilestoneItem[];
  isCancelled?: boolean;
  isReturned?: boolean;
  timeline?: Array<{ status: string; customerStatus: string; date: string }>;
}

function formatTaka(amount: number): string {
  const formattedNumber = Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formattedNumber}\u09F3`;
}

function formatDate(dateInput?: string): string {
  if (!dateInput) return '';
  try {
    return new Date(dateInput).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return dateInput;
  }
}

function MilestoneTracker({
  milestones,
  isCancelled,
  isReturned,
}: {
  milestones?: MilestoneItem[];
  isCancelled?: boolean;
  isReturned?: boolean;
  currentStatus: string;
}) {
  if (isCancelled) {
    return (
      <div
        style={{
          padding: '12px 16px',
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          borderRadius: 10,
          color: '#991b1b',
          margin: '16px 0',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <span style={{ fontSize: '1.25rem' }}>⚠️</span>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>অর্ডারটি বাতিল করা হয়েছে (Cancelled)</div>
          <div style={{ fontSize: '0.8rem', color: '#b91c1c' }}>
            যেকোনো অনুসন্ধানের জন্য আমাদের WhatsApp সাপোর্টে যোগাযোগ করুন।
          </div>
        </div>
      </div>
    );
  }

  if (isReturned) {
    return (
      <div
        style={{
          padding: '12px 16px',
          backgroundColor: '#fffbeb',
          border: '1px solid #fde68a',
          borderRadius: 10,
          color: '#92400e',
          margin: '16px 0',
          display: 'flex',
          alignItems: 'center',
          gap: 10,
        }}
      >
        <span style={{ fontSize: '1.25rem' }}>↩️</span>
        <div>
          <div style={{ fontWeight: 700, fontSize: '0.92rem' }}>অর্ডারটি ফেরত এসেছে (Returned)</div>
          <div style={{ fontSize: '0.8rem', color: '#b45309' }}>
            কুরিয়ার সার্ভিস কর্তৃক পার্সেলটি ফেরত পাঠানো হয়েছে।
          </div>
        </div>
      </div>
    );
  }

  if (!milestones || milestones.length === 0) return null;

  return (
    <div style={{ margin: '22px 0 16px', padding: '0 4px' }}>
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: 6,
          position: 'relative',
        }}
      >
        {milestones.map((m, idx) => {
          const isDone = m.completed;
          const isCurr = m.current;

          return (
            <div
              key={m.key}
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                textAlign: 'center',
                position: 'relative',
              }}
            >
              {/* Connector line between steps */}
              {idx > 0 && (
                <div
                  style={{
                    position: 'absolute',
                    top: 13,
                    right: '50%',
                    width: '100%',
                    height: 3,
                    backgroundColor: isDone ? '#16a34a' : '#e5e7eb',
                    zIndex: 0,
                  }}
                />
              )}

              {/* Step indicator circle */}
              <div
                style={{
                  width: 28,
                  height: 28,
                  borderRadius: '50%',
                  backgroundColor: isDone ? '#16a34a' : isCurr ? '#2563eb' : '#f3f4f6',
                  color: isDone || isCurr ? '#ffffff' : '#9ca3af',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  zIndex: 1,
                  boxShadow: isCurr
                    ? '0 0 0 4px rgba(37, 99, 235, 0.2)'
                    : isDone
                      ? '0 2px 6px rgba(22, 163, 74, 0.3)'
                      : 'none',
                  border: isDone || isCurr ? 'none' : '2px solid #d1d5db',
                  marginBottom: 6,
                  transition: 'all 0.2s ease',
                }}
              >
                {isDone ? '✓' : idx + 1}
              </div>

              {/* Bengali step title */}
              <div
                style={{
                  fontSize: '0.76rem',
                  fontWeight: isCurr || isDone ? 700 : 500,
                  color: isCurr ? '#2563eb' : isDone ? '#15803d' : '#6b7280',
                  lineHeight: 1.25,
                }}
              >
                {m.labelBn}
              </div>

              {/* Date if completed */}
              {m.date && (
                <div
                  style={{
                    fontSize: '0.68rem',
                    color: '#9ca3af',
                    marginTop: 3,
                  }}
                >
                  {new Date(m.date).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric',
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function OrderCard({ order }: { order: OrderDetail }) {
  const storeWhatsapp = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '8801700000000';
  const whatsappUrl = `https://wa.me/${storeWhatsapp}?text=${encodeURIComponent(
    `হ্যালো, আমার অর্ডার #${order.orderNumber} সম্পর্কে জানতে চাচ্ছি।`
  )}`;

  return (
    <div
      style={{
        backgroundColor: '#ffffff',
        border: '1px solid #e5e7eb',
        borderRadius: 16,
        padding: '20px 18px',
        marginBottom: 20,
        boxShadow: '0 2px 10px rgba(0, 0, 0, 0.04)',
      }}
    >
      {/* Header with Order # and Status Badge */}
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          flexWrap: 'wrap',
          gap: 10,
          borderBottom: '1px solid #f3f4f6',
          paddingBottom: 12,
        }}
      >
        <div>
          <div
            style={{
              fontSize: '1.05rem',
              fontWeight: 800,
              color: '#111827',
              fontFamily: 'monospace',
            }}
          >
            অর্ডার #{order.orderNumber}
          </div>
          <div style={{ fontSize: '0.82rem', color: '#6b7280', marginTop: 2 }}>
            অর্ডারের তারিখ: {formatDate(order.date)}
          </div>
          {order.trackingCode && (
            <div style={{ fontSize: '0.78rem', color: '#9ca3af', marginTop: 1 }}>
              ট্র্যাকিং কোড: <span style={{ userSelect: 'all' }}>{order.trackingCode}</span>
            </div>
          )}
        </div>

        <span
          style={{
            padding: '5px 12px',
            borderRadius: 20,
            fontSize: '0.82rem',
            fontWeight: 700,
            backgroundColor:
              order.currentStatus === 'Delivered'
                ? '#dcfce7'
                : order.currentStatus === 'Cancelled'
                  ? '#fee2e2'
                  : order.currentStatus === 'Shipped'
                    ? '#e0e7ff'
                    : '#fef3c7',
            color:
              order.currentStatus === 'Delivered'
                ? '#166534'
                : order.currentStatus === 'Cancelled'
                  ? '#991b1b'
                  : order.currentStatus === 'Shipped'
                    ? '#3730a3'
                    : '#92400e',
          }}
        >
          {order.customerStatus || order.currentStatus}
        </span>
      </div>

      {/* 4-Step Milestone Progress Bar */}
      <MilestoneTracker
        milestones={order.milestones}
        isCancelled={order.isCancelled}
        isReturned={order.isReturned}
        currentStatus={order.currentStatus}
      />

      {/* Items List */}
      {order.items && order.items.length > 0 && (
        <div
          style={{
            backgroundColor: '#f9fafb',
            borderRadius: 12,
            padding: '12px 14px',
            margin: '14px 0',
          }}
        >
          <div
            style={{
              fontSize: '0.82rem',
              fontWeight: 700,
              color: '#4b5563',
              marginBottom: 8,
              textTransform: 'uppercase',
              letterSpacing: '0.04em',
            }}
          >
            অর্ডারের পণ্যসমূহ ({order.items.length})
          </div>
          {order.items.map((item, i) => (
            <div
              key={i}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                fontSize: '0.88rem',
                padding: '4px 0',
                color: '#1f2937',
              }}
            >
              <span>
                {item.name} <strong style={{ color: '#6b7280' }}>× {item.quantity}</strong>
              </span>
              <span style={{ fontWeight: 600 }}>{formatTaka(item.lineTotal)}</span>
            </div>
          ))}

          <div
            style={{
              borderTop: '1px dashed #d1d5db',
              marginTop: 8,
              paddingTop: 8,
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              fontWeight: 800,
              fontSize: '0.96rem',
              color: '#111827',
            }}
          >
            <span>মোট মূল্য (Total)</span>
            <span style={{ color: '#111827' }}>{formatTaka(order.total)}</span>
          </div>
        </div>
      )}

      {/* WhatsApp Help Button */}
      <div style={{ marginTop: 12 }}>
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 6,
            fontSize: '0.84rem',
            fontWeight: 600,
            color: '#15803d',
            textDecoration: 'none',
            padding: '6px 10px',
            borderRadius: 8,
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
          }}
        >
          <span>💬</span>
          <span>এই অর্ডার নিয়ে WhatsApp-এ কথা বলুন</span>
        </a>
      </div>
    </div>
  );
}

function TrackOrderContent() {
  const searchParams = useSearchParams();
  const urlOrderNumber = searchParams.get('orderNumber') || '';
  const urlPhone = searchParams.get('phone') || '';
  const urlTrackingCode = searchParams.get('trackingCode') || '';

  const [phone, setPhone] = useState(urlPhone);
  const [orderNumber, setOrderNumber] = useState(urlOrderNumber || urlTrackingCode);
  const [result, setResult] = useState<TrackingResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const initialSearchDoneRef = useRef(false);

  const executeTrack = useCallback(
    async (searchPhone?: string, searchCode?: string) => {
      const p = (searchPhone ?? phone).trim();
      const c = (searchCode ?? orderNumber).trim();

      if (!p && !c) {
        setError('অনুগ্রহ করে মোবাইল নম্বর অথবা অর্ডার নম্বর/ট্র্যাকিং কোড দিন');
        return;
      }

      setError('');
      setResult(null);
      setLoading(true);

      try {
        const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
        const payload: Record<string, string> = {};

        if (p) payload.phone = p;
        if (c) {
          payload.orderNumber = c;
          payload.trackingCode = c;
          payload.trackingId = c;
        }

        const res = await fetch(`${API_BASE}/api/track`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload),
        });

        const data = await res.json();
        if (!res.ok && data.error) {
          setError(data.error.message || 'অর্ডার খুঁজে পাওয়া যায়নি। অনুগ্রহ করে সঠিক তথ্য দিন।');
        } else if (data.error) {
          setError(data.error.message);
        } else {
          setResult(data);
        }
      } catch {
        setError('অর্ডার ট্র্যাকিং সার্ভিসের সাথে সংযোগ করা যায়নি। কিছুক্ষণ পর আবার চেষ্টা করুন।');
      } finally {
        setLoading(false);
      }
    },
    [phone, orderNumber]
  );

  // Auto-search on page load if query params are present in URL
  useEffect(() => {
    if (initialSearchDoneRef.current) return;
    if (urlOrderNumber || urlPhone || urlTrackingCode) {
      initialSearchDoneRef.current = true;
      executeTrack(urlPhone, urlOrderNumber || urlTrackingCode);
    }
  }, [urlOrderNumber, urlPhone, urlTrackingCode, executeTrack]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    executeTrack();
  };

  return (
    <div
      style={{
        maxWidth: 640,
        margin: '0 auto',
        padding: '32px 16px 48px',
        fontFamily: 'inherit',
      }}
    >
      {/* Page Header */}
      <div style={{ textAlign: 'center', marginBottom: 24 }}>
        <h1
          style={{
            fontSize: '1.45rem',
            fontWeight: 800,
            color: '#111827',
            marginBottom: 6,
          }}
        >
          অর্ডার ট্র্যাক করুন (Track Your Order)
        </h1>
        <p style={{ color: '#6b7280', fontSize: '0.92rem' }}>
          আপনার মোবাইল নম্বর অথবা অর্ডার নম্বরের যেকোনো একটি দিয়ে অর্ডারের বর্তমান অবস্থা দেখুন।
        </p>
      </div>

      {/* Flexible Search Box (Phone OR Order Number) */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 16,
          border: '1px solid #e5e7eb',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.05)',
          padding: '24px 20px',
          marginBottom: 28,
        }}
      >
        <form onSubmit={handleSubmit}>
          {/* Field 1: Phone Number */}
          <div style={{ marginBottom: 14 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 600,
                fontSize: '0.92rem',
                color: '#1f2937',
                marginBottom: 6,
              }}
            >
              <span>📱</span> মোবাইল নম্বর (Phone Number)
            </label>
            <input
              type="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="01XXXXXXXXX"
              style={{
                width: '100%',
                padding: '12px 14px',
                border: '1.5px solid #d1d5db',
                borderRadius: 10,
                fontSize: '0.98rem',
                outline: 'none',
                transition: 'border-color 0.2s ease',
              }}
            />
          </div>

          {/* Divider: অথবা (OR) */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 12,
              margin: '16px 0',
            }}
          >
            <div style={{ flex: 1, height: 1, backgroundColor: '#e5e7eb' }} />
            <span
              style={{
                fontSize: '0.8rem',
                fontWeight: 700,
                color: '#9ca3af',
                letterSpacing: '0.04em',
              }}
            >
              — অথবা (OR) —
            </span>
            <div style={{ flex: 1, height: 1, backgroundColor: '#e5e7eb' }} />
          </div>

          {/* Field 2: Order Number or Tracking Code */}
          <div style={{ marginBottom: 18 }}>
            <label
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontWeight: 600,
                fontSize: '0.92rem',
                color: '#1f2937',
                marginBottom: 6,
              }}
            >
              <span>📦</span> অর্ডার নম্বর অথবা ট্র্যাকিং কোড (Order ID / Tracking Code)
            </label>
            <input
              type="text"
              value={orderNumber}
              onChange={(e) => setOrderNumber(e.target.value)}
              placeholder="#100001 বা TRK-XXXXX"
              style={{
                width: '100%',
                padding: '12px 14px',
                border: '1.5px solid #d1d5db',
                borderRadius: 10,
                fontSize: '0.98rem',
                outline: 'none',
                transition: 'border-color 0.2s ease',
              }}
            />
          </div>

          {/* Error Message */}
          {error && (
            <div
              style={{
                color: '#b91c1c',
                backgroundColor: '#fef2f2',
                border: '1px solid #fecaca',
                padding: '10px 14px',
                borderRadius: 10,
                fontSize: '0.88rem',
                marginBottom: 14,
              }}
            >
              {error}
            </div>
          )}

          {/* Submit Button */}
          <button
            type="submit"
            disabled={loading}
            style={{
              width: '100%',
              padding: '13px 20px',
              backgroundColor: '#111827',
              color: '#ffffff',
              border: 'none',
              borderRadius: 12,
              fontSize: '1rem',
              fontWeight: 700,
              cursor: loading ? 'not-allowed' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              boxShadow: '0 4px 14px rgba(17, 24, 39, 0.2)',
              transition: 'background-color 0.15s ease',
            }}
          >
            {loading ? (
              <>
                <span>⏳</span>
                <span>অর্ডার খোঁজা হচ্ছে...</span>
              </>
            ) : (
              <>
                <span>🔍</span>
                <span>অর্ডার ট্র্যাক করুন (Track Order)</span>
              </>
            )}
          </button>
        </form>
      </div>

      {/* Results Section */}
      {result && !result.found && (
        <div
          style={{
            textAlign: 'center',
            padding: '28px 20px',
            backgroundColor: '#ffffff',
            borderRadius: 16,
            border: '1px solid #e5e7eb',
            color: '#6b7280',
          }}
        >
          <div style={{ fontSize: '2rem', marginBottom: 8 }}>🔍</div>
          <h3 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#1f2937', marginBottom: 4 }}>
            কোনো অর্ডার পাওয়া যায়নি
          </h3>
          <p style={{ fontSize: '0.88rem', color: '#6b7280', maxWidth: 380, margin: '0 auto' }}>
            অনুগ্রহ করে আপনার সঠিক মোবাইল নম্বর অথবা অর্ডার নম্বরটি দিয়ে আবার চেষ্টা করুন।
          </p>
        </div>
      )}

      {/* Multiple Orders Found (e.g. searching by Phone Number) */}
      {result && result.found && result.multiple && result.orders && (
        <div>
          <div
            style={{
              fontSize: '0.98rem',
              fontWeight: 700,
              color: '#374151',
              marginBottom: 14,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <span>📋</span>
            <span>মোট {result.orders.length}টি অর্ডার পাওয়া গেছে:</span>
          </div>

          {result.orders.map((order, i) => (
            <OrderCard key={i} order={order} />
          ))}
        </div>
      )}

      {/* Single Order Found */}
      {result && result.found && !result.multiple && result.orderNumber && (
        <div>
          <OrderCard
            order={{
              orderNumber: result.orderNumber,
              trackingCode: result.trackingCode,
              date: result.date || new Date().toISOString(),
              items: result.items || [],
              total: result.total || 0,
              currentStatus: result.currentStatus || 'Pending',
              customerStatus: result.customerStatus || 'অপেক্ষমাণ',
              milestones: result.milestones,
              isCancelled: result.isCancelled,
              isReturned: result.isReturned,
              timeline: result.timeline,
            }}
          />
        </div>
      )}

      {/* Navigation Links */}
      <div
        style={{
          marginTop: 28,
          display: 'flex',
          justifyContent: 'center',
          gap: 16,
          fontSize: '0.92rem',
        }}
      >
        <Link
          href="/"
          style={{
            color: '#4b5563',
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
          }}
        >
          <span>🏠</span> হোমে ফিরে যান
        </Link>
        <span style={{ color: '#d1d5db' }}>|</span>
        <a
          href={`https://wa.me/${process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '8801700000000'}`}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            color: '#15803d',
            textDecoration: 'none',
            display: 'flex',
            alignItems: 'center',
            gap: 4,
            fontWeight: 600,
          }}
        >
          <span>💬</span> WhatsApp সাপোর্ট
        </a>
      </div>
    </div>
  );
}

export default function TrackOrderPage() {
  return (
    <Suspense
      fallback={
        <div
          className="container"
          style={{
            padding: '48px 16px',
            textAlign: 'center',
            color: '#6b7280',
          }}
        >
          <p>ট্র্যাকিং পেজ লোড হচ্ছে...</p>
        </div>
      }
    >
      <TrackOrderContent />
    </Suspense>
  );
}
