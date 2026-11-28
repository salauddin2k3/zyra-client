'use client';

import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';

export interface CartItem {
  productId: string;
  slug: string;
  name: string;
  unitPrice: number;
  discountPercent: number;
  quantity: number;
  image: string | null;
  stockSignal: 'in_stock' | 'low_stock' | 'out_of_stock';
  variantId?: string;
  tierId?: string;
  freeDelivery?: boolean;
  hasCustomDelivery?: boolean;
  customDeliveryCharge?: {
    insideDhaka?: number;
    subDhaka?: number;
    outsideDhaka?: number;
  } | null;
}

interface CartContextValue {
  items: CartItem[];
  addItem: (item: Omit<CartItem, 'quantity'> & { quantity?: number }) => void;
  addItems: (items: Array<Omit<CartItem, 'quantity'> & { quantity?: number }>) => void;
  updateQuantity: (productId: string, quantity: number, variantId?: string) => void;
  removeItem: (productId: string, variantId?: string) => void;
  clearCart: () => void;
  itemCount: number;
  subtotal: number;
  buyNowItem: CartItem | null;
  buyNowItems: CartItem[];
  setBuyNow: (
    itemOrItems:
      | (Omit<CartItem, 'quantity'> & { quantity?: number })
      | Array<Omit<CartItem, 'quantity'> & { quantity?: number }>,
  ) => void;
  updateBuyNowQuantity: (quantity: number, productId?: string, variantId?: string) => void;
  removeBuyNowItem: (productId: string, variantId?: string) => void;
  clearBuyNow: () => void;
}

const CartContext = createContext<CartContextValue | null>(null);

const STORAGE_KEY = 'ecomm_cart';
const BUY_NOW_STORAGE_KEY = 'ecomm_buy_now';

function loadCart(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item: unknown): item is CartItem =>
        typeof item === 'object' &&
        item !== null &&
        'productId' in item &&
        'quantity' in item,
    );
  } catch {
    return [];
  }
}

function saveCart(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(items));
  } catch {
    // storage full or unavailable — fail silently
  }
}

function loadBuyNow(): CartItem[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = sessionStorage.getItem(BUY_NOW_STORAGE_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item: unknown): item is CartItem =>
        typeof item === 'object' &&
        item !== null &&
        'productId' in item &&
        'quantity' in item,
    );
  } catch {
    return [];
  }
}

function saveBuyNow(items: CartItem[]): void {
  if (typeof window === 'undefined') return;
  try {
    if (items.length === 0) {
      sessionStorage.removeItem(BUY_NOW_STORAGE_KEY);
    } else {
      sessionStorage.setItem(BUY_NOW_STORAGE_KEY, JSON.stringify(items));
    }
  } catch {
    // storage full or unavailable — fail silently
  }
}

export function CartProvider({ children }: { children: React.ReactNode }) {
  const [items, setItems] = useState<CartItem[]>([]);
  const [buyNowItems, setBuyNowItems] = useState<CartItem[]>([]);
  const initialized = useRef(false);

  useEffect(() => {
    if (!initialized.current) {
      setItems(loadCart());
      setBuyNowItems(loadBuyNow());
      initialized.current = true;
    }
  }, []);

  useEffect(() => {
    if (initialized.current) {
      saveCart(items);
    }
  }, [items]);

  useEffect(() => {
    if (initialized.current) {
      saveBuyNow(buyNowItems);
    }
  }, [buyNowItems]);

  const addItems = useCallback(
    (newItems: Array<Omit<CartItem, 'quantity'> & { quantity?: number }>) => {
      if (!newItems || newItems.length === 0) return;
      setItems((prev) => {
        let updated = [...prev];
        for (const newItem of newItems) {
          const qty = newItem.quantity ?? 1;
          const existingIndex = updated.findIndex(
            (i) => i.productId === newItem.productId && i.variantId === newItem.variantId,
          );
          if (existingIndex >= 0) {
            const existing = updated[existingIndex];
            const newQty = Math.min(existing.quantity + qty, 99);
            updated[existingIndex] = { ...existing, quantity: newQty };
          } else {
            updated.push({ ...newItem, quantity: qty });
          }
        }
        return updated;
      });
    },
    [],
  );

  const addItem = useCallback(
    (newItem: Omit<CartItem, 'quantity'> & { quantity?: number }) => {
      addItems([newItem]);
    },
    [addItems],
  );

  const updateQuantity = useCallback((productId: string, quantity: number, variantId?: string) => {
    const clamped = Math.max(1, Math.min(quantity, 99));
    setItems((prev) =>
      prev.map((i) =>
        i.productId === productId && i.variantId === variantId ? { ...i, quantity: clamped } : i,
      ),
    );
  }, []);

  const removeItem = useCallback((productId: string, variantId?: string) => {
    setItems((prev) => prev.filter((i) => !(i.productId === productId && i.variantId === variantId)));
  }, []);

  const clearCart = useCallback(() => {
    setItems([]);
  }, []);

  const setBuyNow = useCallback(
    (
      itemOrItems:
        | (Omit<CartItem, 'quantity'> & { quantity?: number })
        | Array<Omit<CartItem, 'quantity'> & { quantity?: number }>,
    ) => {
      const list = Array.isArray(itemOrItems) ? itemOrItems : [itemOrItems];
      const normalized = list.map((item) => ({ ...item, quantity: item.quantity ?? 1 }));
      setBuyNowItems(normalized);
    },
    [],
  );

  const updateBuyNowQuantity = useCallback(
    (quantity: number, productId?: string, variantId?: string) => {
      const clamped = Math.max(1, Math.min(quantity, 99));
      setBuyNowItems((prev) => {
        if (productId) {
          return prev.map((i) =>
            i.productId === productId && i.variantId === variantId ? { ...i, quantity: clamped } : i,
          );
        }
        return prev.map((i, idx) => (idx === 0 ? { ...i, quantity: clamped } : i));
      });
    },
    [],
  );

  const removeBuyNowItem = useCallback((productId: string, variantId?: string) => {
    setBuyNowItems((prev) =>
      prev.filter((i) => !(i.productId === productId && i.variantId === variantId)),
    );
  }, []);

  const clearBuyNow = useCallback(() => {
    setBuyNowItems([]);
  }, []);

  const itemCount = items.reduce((sum, i) => sum + i.quantity, 0);

  const subtotal = items.reduce(
    (sum, i) => sum + (Number(i.unitPrice) || 0) * i.quantity,
    0,
  );

  const buyNowItem = buyNowItems[0] ?? null;

  return (
    <CartContext.Provider
      value={{
        items,
        addItem,
        addItems,
        updateQuantity,
        removeItem,
        clearCart,
        itemCount,
        subtotal,
        buyNowItem,
        buyNowItems,
        setBuyNow,
        updateBuyNowQuantity,
        removeBuyNowItem,
        clearBuyNow,
      }}
    >
      {children}
    </CartContext.Provider>
  );
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used within a CartProvider');
  }
  return ctx;
}
