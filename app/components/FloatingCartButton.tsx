'use client';

import { useState, useEffect, useRef, useCallback } from 'react';
import { useCart } from '../lib/cart';

interface FloatingCartButtonProps {
  onClick: () => void;
}

export default function FloatingCartButton({ onClick }: FloatingCartButtonProps) {
  const { itemCount } = useCart();
  const [mounted, setMounted] = useState(false);
  const [position, setPosition] = useState<{ x: number; y: number } | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const buttonRef = useRef<HTMLButtonElement | null>(null);
  const dragRef = useRef<{
    startX: number;
    startY: number;
    initialLeft: number;
    initialTop: number;
    hasMoved: boolean;
  } | null>(null);
  const justDraggedRef = useRef(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  // Clamp position to visible viewport boundaries
  const clampPosition = useCallback((x: number, y: number): { x: number; y: number } => {
    const rect = buttonRef.current?.getBoundingClientRect();
    const btnSize = rect?.width || 54;
    const minMargin = 8;

    const maxX = Math.max(minMargin, window.innerWidth - btnSize - minMargin);
    const maxY = Math.max(minMargin, window.innerHeight - btnSize - minMargin);

    return {
      x: Math.max(minMargin, Math.min(maxX, x)),
      y: Math.max(minMargin, Math.min(maxY, y)),
    };
  }, []);

  // Re-clamp position on window resize
  useEffect(() => {
    if (!mounted) return;
    const handleResize = () => {
      setPosition((prev) => (prev ? clampPosition(prev.x, prev.y) : null));
    };
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, [mounted, clampPosition]);

  // Pointer / Mouse / Touch Drag Handlers
  const handleDragStart = (clientX: number, clientY: number) => {
    if (!buttonRef.current) return;
    const rect = buttonRef.current.getBoundingClientRect();
    dragRef.current = {
      startX: clientX,
      startY: clientY,
      initialLeft: rect.left,
      initialTop: rect.top,
      hasMoved: false,
    };
  };

  const handleDragMove = useCallback((clientX: number, clientY: number, e?: TouchEvent | MouseEvent) => {
    if (!dragRef.current) return;

    const dx = clientX - dragRef.current.startX;
    const dy = clientY - dragRef.current.startY;
    const distance = Math.hypot(dx, dy);

    // Threshold of 5px to distinguish intentional drag from a tap/click
    if (!dragRef.current.hasMoved && distance > 5) {
      dragRef.current.hasMoved = true;
      setIsDragging(true);
    }

    if (dragRef.current.hasMoved) {
      if (e && e.cancelable) {
        e.preventDefault();
      }
      const targetX = dragRef.current.initialLeft + dx;
      const targetY = dragRef.current.initialTop + dy;
      setPosition(clampPosition(targetX, targetY));
    }
  }, [clampPosition]);

  const handleDragEnd = useCallback(() => {
    if (dragRef.current?.hasMoved) {
      justDraggedRef.current = true;
      setTimeout(() => {
        justDraggedRef.current = false;
      }, 160);
    }
    dragRef.current = null;
    setIsDragging(false);
  }, []);

  // Global Mouse Listeners for drag
  useEffect(() => {
    const onMouseMove = (e: MouseEvent) => {
      if (dragRef.current) {
        handleDragMove(e.clientX, e.clientY, e);
      }
    };
    const onMouseUp = () => {
      if (dragRef.current) {
        handleDragEnd();
      }
    };

    window.addEventListener('mousemove', onMouseMove);
    window.addEventListener('mouseup', onMouseUp);
    return () => {
      window.removeEventListener('mousemove', onMouseMove);
      window.removeEventListener('mouseup', onMouseUp);
    };
  }, [handleDragMove, handleDragEnd]);

  // Global Touch Listeners for mobile drag
  useEffect(() => {
    const onTouchMove = (e: TouchEvent) => {
      if (dragRef.current && e.touches.length > 0) {
        const touch = e.touches[0];
        handleDragMove(touch.clientX, touch.clientY, e);
      }
    };
    const onTouchEnd = () => {
      if (dragRef.current) {
        handleDragEnd();
      }
    };

    window.addEventListener('touchmove', onTouchMove, { passive: false });
    window.addEventListener('touchend', onTouchEnd);
    window.addEventListener('touchcancel', onTouchEnd);
    return () => {
      window.removeEventListener('touchmove', onTouchMove);
      window.removeEventListener('touchend', onTouchEnd);
      window.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [handleDragMove, handleDragEnd]);

  // Click handler with drag safety
  const handleClick = (e: React.MouseEvent) => {
    if (justDraggedRef.current || dragRef.current?.hasMoved) {
      e.preventDefault();
      e.stopPropagation();
      return;
    }
    onClick();
  };

  if (!mounted) return null;

  // Default initial position: neatly stacked above WhatsApp (bottom 80px, right 20px)
  const positionStyle: React.CSSProperties = position
    ? {
        position: 'fixed',
        left: `${position.x}px`,
        top: `${position.y}px`,
        bottom: 'auto',
        right: 'auto',
      }
    : {
        position: 'fixed',
        bottom: '80px',
        right: '20px',
      };

  return (
    <button
      ref={buttonRef}
      type="button"
      onClick={handleClick}
      onMouseDown={(e) => {
        if (e.button === 0) handleDragStart(e.clientX, e.clientY);
      }}
      onTouchStart={(e) => {
        if (e.touches.length > 0) handleDragStart(e.touches[0].clientX, e.touches[0].clientY);
      }}
      className="circular-fab-cart-btn"
      aria-label={`Open shopping cart with ${itemCount} items`}
      style={{
        ...positionStyle,
        zIndex: 900,
        width: 52,
        height: 52,
        borderRadius: '50%',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 0,
        background: 'rgba(15, 23, 42, 0.92)',
        backdropFilter: 'blur(12px)',
        WebkitBackdropFilter: 'blur(12px)',
        border: '1.5px solid rgba(255, 255, 255, 0.22)',
        boxShadow: isDragging
          ? '0 16px 36px rgba(0, 0, 0, 0.5), 0 0 0 2.5px rgba(56, 189, 248, 0.6)'
          : '0 8px 24px rgba(0, 0, 0, 0.38), inset 0 1px 1px rgba(255, 255, 255, 0.2)',
        cursor: isDragging ? 'grabbing' : 'grab',
        userSelect: 'none',
        WebkitUserSelect: 'none',
        touchAction: 'none',
        transform: isDragging ? 'scale(1.08)' : 'scale(1)',
        transition: isDragging
          ? 'transform 0.12s ease, box-shadow 0.12s ease'
          : 'transform 0.2s cubic-bezier(0.16, 1, 0.3, 1), box-shadow 0.2s ease, background 0.2s ease',
      }}
    >
      {/* Centered Shopping Cart Icon with Badge Container */}
      <div
        style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          width: 24,
          height: 24,
          color: '#ffffff',
        }}
      >
        <svg
          width="23"
          height="23"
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

        {/* Small Dynamic Item Count Badge */}
        <span
          style={{
            position: 'absolute',
            top: -7,
            right: -9,
            backgroundColor: itemCount > 0 ? '#ef4444' : '#64748b',
            color: '#ffffff',
            borderRadius: 9999,
            padding: '1px 5px',
            fontSize: '0.62rem',
            fontWeight: 800,
            lineHeight: 1.2,
            minWidth: 16,
            height: 16,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 2px 6px rgba(0, 0, 0, 0.35)',
            border: '1.5px solid #0f172a',
          }}
        >
          {itemCount}
        </span>
      </div>

      <style>{`
        .circular-fab-cart-btn:hover {
          background: rgba(15, 23, 42, 0.98);
          transform: scale(1.06);
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.45), 0 0 0 1px rgba(255, 255, 255, 0.3);
        }
        .circular-fab-cart-btn:active {
          transform: scale(0.96);
        }
        .circular-fab-cart-btn:focus-visible {
          outline: 2px solid #38bdf8;
          outline-offset: 2px;
        }
        @media (prefers-reduced-motion: reduce) {
          .circular-fab-cart-btn {
            transition: none !important;
          }
        }
      `}</style>
    </button>
  );
}
