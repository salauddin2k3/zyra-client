'use client';

import { useCart } from '../lib/cart';
import Link from 'next/link';
import { useState, useEffect } from 'react';
import { trackViewCart, trackRemoveFromCart } from '../lib/analytics';
import SafeImage from '../components/SafeImage';

function formatTaka(amount: number | string): string {
  return `\u09F3${(Number(amount) || 0).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export default function CartPage() {
  const { items, updateQuantity, removeItem, clearCart, itemCount, subtotal, clearBuyNow } = useCart();
  const [isClearing, setIsClearing] = useState(false);

  useEffect(() => {
    if (items.length > 0) {
      trackViewCart(
        items.map((i) => ({
          id: i.productId,
          name: i.name,
          price: Number(i.unitPrice) || 0,
          quantity: i.quantity,
        })),
        subtotal,
      );
    }
  }, []);

  const handleRemove = (item: typeof items[0]) => {
    removeItem(item.productId, item.variantId);
    trackRemoveFromCart({
      id: item.productId,
      name: item.name,
      price: Number(item.unitPrice) || 0,
      quantity: item.quantity,
    });
  };

  const handleProceedToCheckout = () => {
    clearBuyNow();
  };

  if (items.length === 0) {
    return (
      <main className="container page-content" style={{ padding: 'var(--space-2xl) 0', maxWidth: 800, margin: '0 auto' }}>
        <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-md)' }}>Shopping Cart</h1>
        <p style={{ color: 'var(--color-text-muted)', marginBottom: '1.5rem' }}>Your cart is empty.</p>
        <Link href="/all-products" style={{ color: 'var(--color-accent)', textDecoration: 'underline' }}>
          Continue Shopping
        </Link>
      </main>
    );
  }

  const handleClear = () => {
    setIsClearing(true);
    clearCart();
  };

  return (
    <main className="container page-content" style={{ padding: 'var(--space-2xl) 0', maxWidth: 800, margin: '0 auto' }}>
      <h1 style={{ fontSize: '1.5rem', marginBottom: 'var(--space-md)' }}>Shopping Cart ({itemCount} items)</h1>

      <div style={{ marginBottom: '1rem' }}>
        <button
          onClick={handleClear}
          disabled={isClearing}
          style={{ color: 'var(--color-danger)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.9rem' }}
        >
          Clear Cart
        </button>
      </div>

      <div className="table-wrap">
      <table style={{ width: '100%', borderCollapse: 'collapse' }}>
        <thead>
          <tr style={{ borderBottom: '2px solid var(--color-border)', textAlign: 'left' }}>
            <th style={{ padding: '0.75rem 0.5rem' }}>Product</th>
            <th style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }}>Qty</th>
            <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>Unit Price</th>
            <th style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>Total</th>
            <th style={{ padding: '0.75rem 0.5rem' }}></th>
          </tr>
        </thead>
        <tbody>
          {items.map((item) => {
            const discountedPrice = item.unitPrice * (1 - item.discountPercent / 100);
            const lineTotal = discountedPrice * item.quantity;
            const hasDash = item.name.includes(' - ');
            const mainName = hasDash ? item.name.split(' - ')[0] : item.name;
            const variantInfo = hasDash ? item.name.substring(item.name.indexOf(' - ') + 3) : null;

            return (
              <tr key={`${item.productId}-${item.variantId ?? 'none'}`} style={{ borderBottom: '1px solid var(--color-border)' }}>
                <td style={{ padding: '0.75rem 0.5rem' }}>
                  <Link href={`/product/${item.slug}`} style={{ textDecoration: 'none', color: 'inherit' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                      {item.image ? (
                        <SafeImage
                          src={item.image}
                          alt={item.name}
                          style={{ width: 56, height: 56, objectFit: 'cover', borderRadius: 'var(--radius-sm)', border: '1px solid var(--color-border)' }}
                        />
                      ) : (
                        <div style={{ width: 56, height: 56, background: 'var(--color-surface)', borderRadius: 'var(--radius-sm)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>No img</div>
                      )}
                      <div>
                        <strong style={{ fontSize: '0.95rem' }}>{mainName}</strong>
                        {variantInfo && (
                          <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
                            Variant: {variantInfo}
                          </div>
                        )}
                        {item.discountPercent > 0 && (
                          <span style={{ color: 'var(--color-accent)', fontSize: '0.8rem', fontWeight: 600 }}>
                            -{item.discountPercent}%
                          </span>
                        )}
                      </div>
                    </div>
                  </Link>
                </td>
                <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }}>
                  <div style={{ display: 'inline-flex', alignItems: 'center', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', overflow: 'hidden' }}>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity - 1, item.variantId)}
                      disabled={item.quantity <= 1}
                      style={{ width: 32, height: 32, border: 'none', background: 'none', cursor: item.quantity <= 1 ? 'not-allowed' : 'pointer', fontSize: '1rem', opacity: item.quantity <= 1 ? 0.35 : 1 }}
                    >
                      -
                    </button>
                    <span style={{ minWidth: 32, textAlign: 'center', fontSize: '0.9rem', fontWeight: 600, borderLeft: '1px solid var(--color-border)', borderRight: '1px solid var(--color-border)', lineHeight: '32px' }}>
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      onClick={() => updateQuantity(item.productId, item.quantity + 1, item.variantId)}
                      disabled={item.quantity >= 99}
                      style={{ width: 32, height: 32, border: 'none', background: 'none', cursor: item.quantity >= 99 ? 'not-allowed' : 'pointer', fontSize: '1rem', opacity: item.quantity >= 99 ? 0.35 : 1 }}
                    >
                      +
                    </button>
                  </div>
                </td>
                <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right' }}>
                  {item.discountPercent > 0 && (
                    <div style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)', fontSize: '0.82rem' }}>
                      {formatTaka(item.unitPrice)}
                    </div>
                  )}
                  <div style={{ fontWeight: 600 }}>{formatTaka(discountedPrice)}</div>
                </td>
                <td style={{ padding: '0.75rem 0.5rem', textAlign: 'right', fontWeight: 700, color: 'var(--color-accent)' }}>
                  {formatTaka(lineTotal)}
                </td>
                <td style={{ padding: '0.75rem 0.5rem', textAlign: 'center' }}>
                  <button
                    onClick={() => handleRemove(item)}
                    style={{ color: 'var(--color-danger)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem' }}
                  >
                    Remove
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      </div>

      <div style={{ marginTop: '1.5rem', textAlign: 'right' }}>
        <div style={{ fontSize: '1.15rem', marginBottom: '1.25rem' }}>
          <strong>Subtotal: {formatTaka(subtotal)}</strong>
        </div>
        <div style={{ display: 'flex', gap: '1rem', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <Link
            href="/all-products"
            style={{
              padding: '12px 24px',
              border: '1px solid var(--color-border)',
              borderRadius: 'var(--radius-md)',
              textDecoration: 'none',
              color: 'var(--color-text)',
              fontSize: '0.95rem',
              fontWeight: 500,
            }}
          >
            Continue Shopping
          </Link>
          <Link
            href="/checkout"
            onClick={handleProceedToCheckout}
            style={{
              padding: '12px 28px',
              background: 'var(--color-accent)',
              color: '#fff',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              textDecoration: 'none',
              fontSize: '1rem',
              fontWeight: 600,
              boxShadow: 'var(--shadow-sm)',
            }}
          >
            Proceed to Checkout
          </Link>
        </div>
      </div>
    </main>
  );
}
