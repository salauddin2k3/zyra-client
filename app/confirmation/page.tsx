'use client';

import Link from 'next/link';
import { Suspense, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'next/navigation';
import { trackPurchase } from '../lib/analytics';

function formatTaka(amount: number): string {
  const formattedNumber = Number(amount || 0).toLocaleString('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return `${formattedNumber}\u09F3`;
}

function formatDate(dateInput?: string | Date): string {
  try {
    const d = dateInput ? new Date(dateInput) : new Date();
    return d.toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  } catch {
    return new Date().toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'long',
      day: 'numeric',
    });
  }
}

interface OrderData {
  orderNumber: string;
  trackingCode?: string;
  total: number;
  date: string;
  paymentMethod: string;
  items?: Array<{
    productId?: string;
    productName?: string;
    quantity?: number;
    unitPrice?: number;
    lineTotal?: number;
  }>;
}

function ConfirmationContent() {
  const searchParams = useSearchParams();
  const orderNumber = searchParams.get('orderNumber') || '';
  const trackingCode = searchParams.get('trackingCode') || '';
  const hasAttemptedRef = useRef(false);

  // Initialize state synchronously from sessionStorage if available
  const [orderData, setOrderData] = useState<OrderData | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      const rawLastOrder = sessionStorage.getItem('ecomm_last_order');
      if (rawLastOrder) {
        const lastOrder = JSON.parse(rawLastOrder);
        if (lastOrder && (lastOrder.orderNumber === orderNumber || !orderNumber)) {
          return {
            orderNumber: lastOrder.orderNumber || orderNumber,
            trackingCode: lastOrder.trackingCode || trackingCode || undefined,
            total: Number(lastOrder.total) || 0,
            date: lastOrder.createdAt || new Date().toISOString(),
            paymentMethod: lastOrder.paymentMethod || 'Cash on delivery',
            items: lastOrder.items || [],
          };
        }
      }
    } catch {}
    return null;
  });

  // Analytics tracking trigger (100% intact and unaffected)
  useEffect(() => {
    if (!orderNumber || hasAttemptedRef.current) return;
    hasAttemptedRef.current = true;

    try {
      const rawLastOrder = sessionStorage.getItem('ecomm_last_order');
      if (rawLastOrder) {
        const lastOrder = JSON.parse(rawLastOrder);
        if (lastOrder && lastOrder.orderNumber === orderNumber && Number(lastOrder.total) > 0) {
          trackPurchase({
            orderNumber: lastOrder.orderNumber,
            trackingCode: lastOrder.trackingCode || trackingCode || undefined,
            total: Number(lastOrder.total) || 0,
            deliveryCharge: Number(lastOrder.deliveryCharge) || 0,
            items: (lastOrder.items || []).map((i: any) => ({
              productId: i.productId || i.id || 'unknown',
              productName: i.productName || i.name || 'Product',
              sku: i.sku,
              unitPrice: Number(i.unitPrice) || 0,
              quantity: Number(i.quantity) || 1,
              category: i.category,
              variantName: i.variantName,
            })),
          });

          // Ensure state captures the full order details before removing from sessionStorage
          setOrderData({
            orderNumber: lastOrder.orderNumber,
            trackingCode: lastOrder.trackingCode || trackingCode || undefined,
            total: Number(lastOrder.total) || 0,
            date: lastOrder.createdAt || new Date().toISOString(),
            paymentMethod: lastOrder.paymentMethod || 'Cash on delivery',
            items: lastOrder.items || [],
          });

          sessionStorage.removeItem('ecomm_last_order');
          return;
        }
      }
    } catch {
      // Fail silently
    }
  }, [orderNumber, trackingCode]);

  // Fallback: If user refreshed or arrived directly, fetch from tracking API to populate date & total
  useEffect(() => {
    if (orderNumber && (!orderData || orderData.total === 0)) {
      const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
      fetch(`${API_BASE}/api/track`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          orderNumber,
          trackingCode: trackingCode || undefined,
        }),
      })
        .then((res) => res.json())
        .then((data) => {
          if (data && data.found) {
            setOrderData((prev) => ({
              orderNumber: data.orderNumber || orderNumber,
              trackingCode: data.trackingCode || trackingCode || prev?.trackingCode,
              total: Number(data.total) || prev?.total || 0,
              date: data.date || prev?.date || new Date().toISOString(),
              paymentMethod: 'Cash on delivery',
              items: data.items || prev?.items || [],
            }));
          }
        })
        .catch(() => {});
    }
  }, [orderNumber, trackingCode, orderData]);

  const displayOrderNumber = orderData?.orderNumber || orderNumber || '---';
  const displayDate = formatDate(orderData?.date);
  const displayTotal = orderData?.total ? formatTaka(orderData.total) : '---';
  const displayTrackingCode = orderData?.trackingCode || trackingCode;

  const storeWhatsapp = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '8801700000000';
  const whatsappMessage = encodeURIComponent(
    `হ্যালো, আমি Zyra Demo Store থেকে অর্ডার করেছি। আমার অর্ডার নম্বর #${displayOrderNumber}। অর্ডারটির বর্তমান স্ট্যাটাস জানতে চাই।`
  );
  const whatsappUrl = `https://wa.me/${storeWhatsapp}?text=${whatsappMessage}`;

  return (
    <div
      style={{
        maxWidth: 580,
        margin: '0 auto',
        padding: '32px 16px 48px',
        fontFamily: 'inherit',
      }}
    >
      {/* 1. Top Hero Card (Light Cream / Warm Accent Background) */}
      <div
        style={{
          backgroundColor: '#fffdf5',
          border: '1px solid #f1e9d2',
          borderRadius: 18,
          padding: '32px 20px 28px',
          textAlign: 'center',
          boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
        }}
      >
        {/* Centered circular black/dark checkmark badge */}
        <div
          style={{
            width: 58,
            height: 58,
            borderRadius: '50%',
            backgroundColor: '#111827',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            margin: '0 auto 16px',
            boxShadow: '0 4px 14px rgba(17, 24, 39, 0.22)',
          }}
        >
          <svg
            width="28"
            height="28"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="3"
            strokeLinecap="round"
            strokeLinejoin="round"
          >
            <polyline points="20 6 9 17 4 12" />
          </svg>
        </div>

        {/* Celebratory text with confetti emojis */}
        <h2
          style={{
            fontSize: '1.65rem',
            fontWeight: 800,
            color: '#111827',
            marginBottom: 6,
            letterSpacing: '-0.01em',
          }}
        >
          🎉 ধন্যবাদ 🎉
        </h2>

        {/* Bold headline */}
        <h1
          style={{
            fontSize: '1.22rem',
            fontWeight: 700,
            color: '#1f2937',
            marginBottom: 8,
            lineHeight: 1.4,
          }}
        >
          আপনার অর্ডারটি গ্রহণ করা হয়েছে।
        </h1>

        {/* Subtitle in dark green accent */}
        <p
          style={{
            color: '#15803d',
            fontWeight: 600,
            fontSize: '0.98rem',
            lineHeight: 1.5,
            maxWidth: 440,
            margin: '0 auto',
          }}
        >
          ইনশাআল্লাহ, খুব শীঘ্রই আমরা আপনার সাথে যোগাযোগ করবো।
        </p>
      </div>

      {/* 2. Order Summary Card (Clean White Container with Light Borders) */}
      <div
        style={{
          backgroundColor: '#ffffff',
          borderRadius: 16,
          border: '1px solid #e5e7eb',
          boxShadow: '0 2px 12px rgba(0, 0, 0, 0.05)',
          padding: '24px 20px',
          marginTop: 20,
          textAlign: 'left',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            borderBottom: '1px solid #f3f4f6',
            paddingBottom: 12,
            marginBottom: 8,
          }}
        >
          <h3
            style={{
              fontSize: '1.05rem',
              fontWeight: 700,
              color: '#111827',
              margin: 0,
            }}
          >
            Your order has been received.
          </h3>
        </div>

        {/* Vertical summary list with dashed dividers */}
        <div>
          {/* Order number */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 0',
              borderBottom: '1px dashed #e5e7eb',
              fontSize: '0.95rem',
            }}
          >
            <span style={{ color: '#6b7280', fontWeight: 500 }}>Order number:</span>
            <strong style={{ color: '#111827', fontFamily: 'monospace', fontSize: '1rem' }}>
              #{displayOrderNumber}
            </strong>
          </div>

          {/* Date */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 0',
              borderBottom: '1px dashed #e5e7eb',
              fontSize: '0.95rem',
            }}
          >
            <span style={{ color: '#6b7280', fontWeight: 500 }}>Date:</span>
            <strong style={{ color: '#1f2937' }}>{displayDate}</strong>
          </div>

          {/* Total */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 0',
              borderBottom: '1px dashed #e5e7eb',
              fontSize: '0.95rem',
            }}
          >
            <span style={{ color: '#6b7280', fontWeight: 500 }}>Total:</span>
            <strong style={{ color: '#111827', fontSize: '1.15rem', fontWeight: 800 }}>
              {displayTotal}
            </strong>
          </div>

          {/* Payment method */}
          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '12px 0',
              fontSize: '0.95rem',
            }}
          >
            <span style={{ color: '#6b7280', fontWeight: 500 }}>Payment method:</span>
            <strong style={{ color: '#1f2937' }}>Cash on delivery / ক্যাশ অন ডেলিভারি</strong>
          </div>
        </div>

        {/* Subtext */}
        <p
          style={{
            fontSize: '0.85rem',
            color: '#6b7280',
            fontStyle: 'italic',
            marginTop: 10,
            paddingTop: 10,
            borderTop: '1px solid #f9fafb',
          }}
        >
          Pay with cash upon delivery.
        </p>
      </div>

      {/* Action Buttons (Home / WhatsApp Support / Track Order) */}
      <div
        style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 10,
          marginTop: 22,
        }}
      >
        {/* WhatsApp Support Button */}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: '13px 20px',
            backgroundColor: '#25D366',
            color: '#ffffff',
            borderRadius: 12,
            fontWeight: 700,
            fontSize: '0.98rem',
            textDecoration: 'none',
            boxShadow: '0 4px 14px rgba(37, 211, 102, 0.3)',
            transition: 'transform 0.15s ease',
          }}
        >
          <svg width="22" height="22" viewBox="0 0 24 24" fill="currentColor">
            <path d="M.057 24l1.687-6.163c-1.041-1.804-1.588-3.849-1.587-5.946.003-6.556 5.338-11.891 11.893-11.891 3.181.001 6.167 1.24 8.413 3.488 2.245 2.248 3.481 5.236 3.48 8.414-.003 6.557-5.338 11.892-11.893 11.892-1.99-.001-3.951-.5-5.688-1.448l-6.305 1.654zm6.597-3.807c1.676.995 3.276 1.591 5.392 1.592 5.448 0 9.886-4.434 9.889-9.885.002-5.462-4.415-9.89-9.881-9.892-5.452 0-9.887 4.434-9.889 9.884-.001 2.225.651 3.891 1.746 5.634l-.999 3.648 3.742-.981zm11.387-5.464c-.074-.124-.272-.198-.57-.347-.297-.149-1.758-.868-2.031-.967-.272-.099-.47-.149-.669.149-.198.297-.768.967-.941 1.165-.173.198-.347.223-.644.074-.297-.149-1.255-.462-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.297-.347.446-.521.151-.172.2-.296.3-.495.099-.198.05-.372-.025-.521-.075-.148-.669-1.611-.916-2.206-.242-.579-.487-.501-.669-.51l-.57-.01c-.198 0-.52.074-.792.372s-1.04 1.016-1.04 2.479 1.065 2.876 1.213 3.074c.149.198 2.095 3.2 5.076 4.487.709.306 1.263.489 1.694.626.712.226 1.36.194 1.872.118.571-.085 1.758-.719 2.006-1.413.248-.695.248-1.29.173-1.414z" />
          </svg>
          <span>WhatsApp Support (সরাসরি কথা বলুন)</span>
        </a>

        {/* Dual action buttons: Track Order and Home */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '1fr 1fr',
            gap: 10,
          }}
        >
          {/* Track Order */}
          <Link
            href={`/track?orderNumber=${encodeURIComponent(displayOrderNumber)}${displayTrackingCode ? `&trackingCode=${encodeURIComponent(displayTrackingCode)}` : ''}`}
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: '12px 14px',
              backgroundColor: '#111827',
              color: '#ffffff',
              borderRadius: 12,
              fontWeight: 600,
              fontSize: '0.92rem',
              textAlign: 'center',
              textDecoration: 'none',
              boxShadow: '0 2px 8px rgba(0,0,0,0.1)',
            }}
          >
            <span>🔍</span>
            <span>Track Order</span>
          </Link>

          {/* Home */}
          <Link
            href="/"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 6,
              padding: '12px 14px',
              backgroundColor: '#f3f4f6',
              color: '#1f2937',
              border: '1px solid #e5e7eb',
              borderRadius: 12,
              fontWeight: 600,
              fontSize: '0.92rem',
              textAlign: 'center',
              textDecoration: 'none',
            }}
          >
            <span>🏠</span>
            <span>Home</span>
          </Link>
        </div>
      </div>
    </div>
  );
}

export default function ConfirmationPage() {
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
          <p>অর্ডার তথ্য লোড হচ্ছে...</p>
        </div>
      }
    >
      <ConfirmationContent />
    </Suspense>
  );
}
