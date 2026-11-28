'use client';

import { useRouter } from 'next/navigation';
import Link from 'next/link';
import { useCallback, useEffect, useRef, useState } from 'react';
import { useCart, CartItem } from '../lib/cart';
import toast from 'react-hot-toast';
import { trackBeginCheckout, trackAddShippingInfo, trackAddPaymentInfo } from '../lib/analytics';
import SafeImage from '../components/SafeImage';
import { Trash2 } from 'lucide-react';
import { BrandedSpinner, ButtonSpinner } from '../components/LoadingComponents';

function formatTaka(amount: number | string): string {
  return `\u09F3${(Number(amount) || 0).toFixed(0).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

function toBengaliNumber(num: number | string): string {
  const bengaliDigits = ['০', '১', '২', '৩', '৪', '৫', '৬', '৭', '৮', '৯'];
  return String(num).replace(/\d/g, (d) => bengaliDigits[Number(d)] ?? d);
}

const API_BASE = typeof window !== 'undefined' ? (process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000') : '';

interface DeliverySettings {
  insideDhakaNormal: number;
  dhakaSubNormal: number;
  outsideDhakaNormal: number;
  insideDhakaExpress: number;
  expressEnabled: boolean;
}

function getOrCreateSessionId(): string {
  if (typeof window === 'undefined') return '';
  return crypto.randomUUID();
}

export default function CheckoutPage() {
  const router = useRouter();
  const {
    items,
    clearCart,
    buyNowItems,
    updateBuyNowQuantity,
    removeBuyNowItem,
    clearBuyNow,
    updateQuantity,
    removeItem,
  } = useCart();
  const [form, setForm] = useState({ name: '', phone: '', districtArea: '', address: '', note: '' });
  const [deliveryLocation, setDeliveryLocation] = useState<'inside_dhaka' | 'dhaka_sub' | 'outside_dhaka'>('inside_dhaka');
  const [deliveryMethod, setDeliveryMethod] = useState<'normal' | 'express'>('normal');
  const [deliverySettings, setDeliverySettings] = useState<DeliverySettings | null>(null);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState('');
  const [saving, setSaving] = useState(false);
  const sessionIdRef = useRef('');
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const [mounted, setMounted] = useState(false);
  const [isBuyNow, setIsBuyNow] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (typeof window !== 'undefined') {
      const hasBuyNowParam = new URLSearchParams(window.location.search).get('buyNow') === '1';
      if (hasBuyNowParam && buyNowItems.length > 0) {
        setIsBuyNow(true);
      } else {
        setIsBuyNow(false);
        // Clear stale buy now items so user's real cart items take priority
        if (buyNowItems.length > 0) {
          clearBuyNow();
        }
      }
    }
  }, [buyNowItems.length, clearBuyNow]);

  const checkoutItems: CartItem[] = (isBuyNow && buyNowItems.length > 0) ? buyNowItems : items;
  const checkoutSubtotal = checkoutItems.reduce(
    (sum, i) => sum + (Number(i.unitPrice) || 0) * i.quantity,
    0,
  );

  const handleUpdateQuantity = (item: CartItem, newQty: number) => {
    if (isBuyNow && buyNowItems.length > 0) {
      updateBuyNowQuantity(newQty, item.productId, item.variantId);
    } else {
      updateQuantity(item.productId, newQty, item.variantId);
    }
  };

  const handleRemoveItem = (item: CartItem) => {
    if (isBuyNow && buyNowItems.length > 0) {
      removeBuyNowItem(item.productId, item.variantId);
    } else {
      removeItem(item.productId, item.variantId);
    }
  };

  useEffect(() => {
    sessionIdRef.current = getOrCreateSessionId();
    setIdempotencyKey(crypto.randomUUID());
  }, []);

  useEffect(() => {
    fetch(`${API_BASE}/api/delivery`)
      .then((r) => r.json())
      .then((data: DeliverySettings) => setDeliverySettings(data))
      .catch(() => {});
  }, []);

  const hasFreeDelivery = checkoutItems.some((i) => i.freeDelivery === true);

  // Check if any items have custom delivery charge enabled
  const customDeliveryItems = checkoutItems.filter(
    (i) => i.hasCustomDelivery && i.customDeliveryCharge
  );

  const zoneCharges = (() => {
    if (customDeliveryItems.length > 0) {
      let maxInside = 0;
      let maxSub = 0;
      let maxOutside = 0;
      for (const it of customDeliveryItems) {
        const c = it.customDeliveryCharge!;
        if (Number(c.insideDhaka ?? 0) > maxInside) maxInside = Number(c.insideDhaka ?? 0);
        if (Number(c.subDhaka ?? 0) > maxSub) maxSub = Number(c.subDhaka ?? 0);
        if (Number(c.outsideDhaka ?? 0) > maxOutside) maxOutside = Number(c.outsideDhaka ?? 0);
      }
      return {
        inside: maxInside,
        sub: maxSub,
        outside: maxOutside,
      };
    }
    return {
      inside: deliverySettings ? deliverySettings.insideDhakaNormal : 60,
      sub: deliverySettings ? deliverySettings.dhakaSubNormal : 80,
      outside: deliverySettings ? deliverySettings.outsideDhakaNormal : 120,
    };
  })();

  const deliveryCharge = (() => {
    if (hasFreeDelivery) return 0;
    if (customDeliveryItems.length > 0) {
      if (deliveryLocation === 'outside_dhaka') return zoneCharges.outside;
      if (deliveryLocation === 'dhaka_sub') return zoneCharges.sub;
      return zoneCharges.inside;
    }
    if (!deliverySettings) return 0;
    if (deliveryLocation === 'outside_dhaka') return deliverySettings.outsideDhakaNormal;
    if (deliveryLocation === 'dhaka_sub') return deliverySettings.dhakaSubNormal;
    if (deliveryMethod === 'express' && deliverySettings.expressEnabled) return deliverySettings.insideDhakaExpress;
    return deliverySettings.insideDhakaNormal;
  })();

  const orderTotal = checkoutSubtotal + deliveryCharge;

  const hasTrackedBeginRef = useRef(false);
  useEffect(() => {
    if (!hasTrackedBeginRef.current && checkoutItems.length > 0 && deliverySettings !== null) {
      hasTrackedBeginRef.current = true;
      trackBeginCheckout(
        checkoutItems.map((i) => ({
          id: i.productId,
          name: i.name,
          price: Number(i.unitPrice) || 0,
          quantity: i.quantity,
        })),
        orderTotal,
      );
    }
  }, [checkoutItems.length, orderTotal, deliverySettings]);

  const lastShippingTierRef = useRef<string | null>(null);
  useEffect(() => {
    if (!deliverySettings || checkoutItems.length === 0) return;
    const currentTier = `${deliveryLocation}_${deliveryMethod}`;
    if (lastShippingTierRef.current === currentTier) return;
    lastShippingTierRef.current = currentTier;

    trackAddShippingInfo(
      checkoutItems.map((i) => ({
        id: i.productId,
        name: i.name,
        price: Number(i.unitPrice) || 0,
        quantity: i.quantity,
      })),
      orderTotal,
      currentTier,
    );
  }, [deliverySettings, deliveryLocation, deliveryMethod, checkoutItems.length, orderTotal]);

  const autosave = useCallback(async (fieldOverrides?: Record<string, unknown>) => {
    if (!sessionIdRef.current || checkoutItems.length === 0) return;
    setSaving(true);
    try {
      await fetch(`${API_BASE}/api/checkout`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({
          sessionId: sessionIdRef.current,
          name: form.name,
          phone: form.phone,
          districtArea: form.districtArea,
          address: form.address,
          note: form.note,
          deliveryMethod,
          ...fieldOverrides,
          items: checkoutItems.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            tierId: item.tierId,
            name: item.name,
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent,
            quantity: item.quantity,
          })),
        }),
      });
    } catch {
      // silently fail autosave
    } finally {
      setSaving(false);
    }
  }, [checkoutItems, form.name, form.phone, form.districtArea, form.address, form.note, deliveryMethod]);

  const handleChange = (field: keyof typeof form, value: string) => {
    setForm((prev) => {
      const next = { ...prev, [field]: value };
      if (debounceRef.current) clearTimeout(debounceRef.current);
      debounceRef.current = setTimeout(() => {
        autosave({ [field]: value });
      }, 3000);
      return next;
    });
    setErrors((prev) => { const next = { ...prev }; delete next[field]; return next; });
  };

  const handlePhoneChange = (inputVal: string) => {
    // Check if user entered any non-English numeric characters (letters, symbols, or Bengali digits ০-৯)
    const hasInvalidChars = /[^0-9+]/.test(inputVal) || /[\u09E6-\u09EF]/.test(inputVal);
    // Strictly strip non-English numeric characters
    let sanitized = inputVal.replace(/[^0-9+]/g, '');
    if (sanitized.startsWith('+')) {
      sanitized = '+' + sanitized.slice(1).replace(/\+/g, '');
    } else {
      sanitized = sanitized.replace(/\+/g, '');
    }

    handleChange('phone', sanitized);

    if (hasInvalidChars) {
      setErrors((prev) => ({
        ...prev,
        phone: 'দয়া করে শুধুমাত্র ইংরেজি সংখ্যায় সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)',
      }));
    }
  };

  const handleBlur = (field: keyof typeof form) => {
    if (debounceRef.current) clearTimeout(debounceRef.current);
    autosave({ [field]: form[field] });
  };

  const handleDeliveryLocationChange = (loc: 'inside_dhaka' | 'dhaka_sub' | 'outside_dhaka') => {
    setDeliveryLocation(loc);
    if (loc === 'outside_dhaka' || loc === 'dhaka_sub') {
      setDeliveryMethod('normal');
    }
    autosave({ deliveryLocation: loc, deliveryMethod: (loc === 'outside_dhaka' || loc === 'dhaka_sub') ? 'normal' : deliveryMethod });
  };

  const handleDeliveryMethodChange = (method: 'normal' | 'express') => {
    setDeliveryMethod(method);
    autosave({ deliveryMethod: method });
  };

  const validate = () => {
    const errs: Record<string, string> = {};
    if (!form.name.trim()) errs.name = 'আপনার পুরো নাম লিখুন';
    if (form.name.length > 120) errs.name = 'নাম সর্বোচ্চ ১২০ অক্ষরের হতে পারে';
    
    const cleanPhone = form.phone.trim();
    if (!cleanPhone) {
      errs.phone = 'দয়া করে শুধুমাত্র ইংরেজি সংখ্যায় সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)';
    } else if (!/^(\+8801|8801|01)[3-9]\d{8}$/.test(cleanPhone)) {
      errs.phone = 'দয়া করে শুধুমাত্র ইংরেজি সংখ্যায় সঠিক মোবাইল নম্বর লিখুন (যেমন: 017XXXXXXXX)';
    }

    if (!form.address.trim()) errs.address = 'আপনার সম্পূর্ণ ঠিকানা লিখুন';
    if (form.address.length > 500) errs.address = 'ঠিকানা সর্বোচ্চ ৫০০ অক্ষরের হতে পারে';
    if (form.note.length > 1000) errs.note = 'নির্দেশনা সর্বোচ্চ ১০০০ অক্ষরের হতে পারে';
    setErrors(errs);
    return Object.keys(errs).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (checkoutItems.length === 0) {
      toast.error('আপনার কার্ট খালি, অনুগ্রহ করে পণ্য যোগ করুন', { id: 'checkout-validation' });
      return;
    }

    const isValid = validate();
    if (!isValid) {
      toast.error('দয়া করে আপনার নাম, সঠিক মোবাইল নম্বর এবং সম্পূর্ণ ঠিকানা লিখুন', { id: 'checkout-validation' });
      return;
    }

    trackAddPaymentInfo(
      checkoutItems.map((i) => ({
        id: i.productId,
        name: i.name,
        price: Number(i.unitPrice) || 0,
        quantity: i.quantity,
      })),
      orderTotal,
      'COD',
    );

    setSubmitting(true);
    try {
      const res = await fetch(`${API_BASE}/api/orders`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Idempotency-Key': idempotencyKey,
        },
        credentials: 'include',
        body: JSON.stringify({
          name: form.name,
          phone: form.phone,
          districtArea: form.districtArea,
          address: form.address,
          note: form.note,
          deliveryLocation,
          deliveryMethod,
          sessionId: sessionIdRef.current,
          items: checkoutItems.map((item) => ({
            productId: item.productId,
            variantId: item.variantId,
            tierId: item.tierId,
            name: item.name,
            unitPrice: item.unitPrice,
            discountPercent: item.discountPercent,
            quantity: item.quantity,
          })),
        }),
      });

      if (!res.ok) {
        const body = await res.json().catch(() => null);
        throw new Error(body?.message ?? body?.error?.message ?? 'অর্ডার সম্পন্ন করা যায়নি। পুনরায় চেষ্টা করুন।');
      }

      const order = await res.json();
      try {
        const enrichedOrder = {
          ...order,
          items: (order.items || []).map((oi: any) => {
            const matchedItem = checkoutItems.find(
              (ci) => ci.productId === oi.productId && (ci.variantId ? ci.variantId === oi.variantId : true),
            );
            return {
              ...oi,
              category: (matchedItem as any)?.category,
              variantName: (matchedItem as any)?.variant,
            };
          }),
        };
        sessionStorage.setItem('ecomm_last_order', JSON.stringify(enrichedOrder));
      } catch {}

      if (isBuyNow) {
        clearBuyNow();
      } else {
        clearCart();
      }
      localStorage.removeItem('ecomm_checkout_session');
      toast.success('অর্ডার সফলভাবে সম্পন্ন হয়েছে!');
      router.push(`/confirmation?orderNumber=${order.orderNumber}&trackingCode=${order.trackingCode}`);
    } catch (err) {
      setErrors({ submit: err instanceof Error ? err.message : 'অর্ডার সম্পন্ন করা যায়নি। পুনরায় চেষ্টা করুন।' });
    } finally {
      setSubmitting(false);
    }
  };

  const whatsappUrl = (() => {
    const storeNumber = process.env.NEXT_PUBLIC_WHATSAPP_NUMBER || '8801700000000';
    let text = 'হ্যালো, আমি Zyra Demo Store থেকে অর্ডার করতে চাই।\n';

    if (checkoutItems.length > 0) {
      text += '\n📦 পণ্যের বিবরণ:';
      checkoutItems.forEach((item, index) => {
        const itemTotal = (Number(item.unitPrice) || 0) * item.quantity;
        text += `\n${index + 1}. ${item.name} - ${item.quantity}টি x ৳${Number(item.unitPrice) || 0} = ৳${itemTotal}`;
      });
      if (hasFreeDelivery) {
        text += '\n🚚 ডেলিভারি চার্জ: ফ্রি (৳০)';
      } else if (deliveryCharge > 0) {
        text += `\n🚚 ডেলিভারি চার্জ: ৳${deliveryCharge}`;
      }
      text += `\n💰 সর্বমোট: ৳${orderTotal}`;
    }

    if (form.name.trim() || form.phone.trim() || form.address.trim()) {
      text += '\n\n📋 কাস্টমার তথ্য:';
      if (form.name.trim()) text += `\n👤 নাম: ${form.name.trim()}`;
      if (form.phone.trim()) text += `\n📞 ফোন: ${form.phone.trim()}`;
      if (form.address.trim()) text += `\n📍 ঠিকানা: ${form.address.trim()}`;
      if (form.districtArea.trim()) text += `\n🏙️ জেলা/এলাকা: ${form.districtArea.trim()}`;
      if (form.note.trim()) text += `\n📝 নোট: ${form.note.trim()}`;
    }

    return `https://wa.me/${storeNumber}?text=${encodeURIComponent(text)}`;
  })();

  if (!mounted) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F4F8F5] via-[#EAF4ED] to-[#F2F7F4] relative overflow-hidden py-8 sm:py-12 px-4 sm:px-6">
        {/* Ambient background mint glows for subtle glass elevation */}
        <div className="absolute top-0 -left-20 w-96 h-96 bg-[#0E8A44]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 -right-20 w-[420px] h-[420px] bg-[#25D366]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="max-w-6xl mx-auto relative z-10 flex items-center justify-center min-h-[60vh]">
          <BrandedSpinner size="lg" label="চেকআউট প্রস্তুত হচ্ছে..." />
        </div>
      </div>
    );
  }

  if (checkoutItems.length === 0) {
    return (
      <div className="min-h-screen bg-gradient-to-br from-[#F4F8F5] via-[#EAF4ED] to-[#F2F7F4] relative overflow-hidden py-8 sm:py-12 px-4 sm:px-6">
        {/* Ambient background mint glows for subtle glass elevation */}
        <div className="absolute top-0 -left-20 w-96 h-96 bg-[#0E8A44]/10 rounded-full blur-3xl pointer-events-none" />
        <div className="absolute bottom-0 -right-20 w-[420px] h-[420px] bg-[#25D366]/10 rounded-full blur-3xl pointer-events-none" />

        <div className="max-w-6xl mx-auto relative z-10 flex items-center justify-center min-h-[60vh]">
          <div className="max-w-md w-full bg-white/90 backdrop-blur-md border border-[#0E8A44]/15 rounded-2xl shadow-[0_12px_36px_-10px_rgba(14,138,68,0.12)] p-8 text-center">
            <div className="w-16 h-16 bg-[#E8F5EE] text-[#0E8A44] rounded-2xl mx-auto flex items-center justify-center text-3xl mb-4 shadow-sm">
              🛒
            </div>
            <h2 className="text-xl font-extrabold text-gray-900">আপনার কার্ট বর্তমানে খালি</h2>
            <p className="text-gray-500 text-sm mt-2">চেকআউট করার আগে অনুগ্রহ করে কিছু পণ্য যোগ করুন।</p>
            <Link
              href="/all-products"
              className="inline-flex items-center gap-2 mt-6 px-6 py-2.5 bg-[#0E8A44] hover:bg-[#0A6E36] text-white rounded-xl font-bold text-sm shadow-md transition-all duration-200"
            >
              সব পণ্য দেখুন →
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-gradient-to-br from-[#F4F8F5] via-[#EAF4ED] to-[#F2F7F4] relative overflow-hidden py-8 sm:py-12 px-4 sm:px-6">
      {/* Ambient background mint glows for subtle glass elevation */}
      <div className="absolute top-0 -left-20 w-96 h-96 bg-[#0E8A44]/10 rounded-full blur-3xl pointer-events-none" />
      <div className="absolute bottom-0 -right-20 w-[420px] h-[420px] bg-[#25D366]/10 rounded-full blur-3xl pointer-events-none" />

      <div className="max-w-6xl mx-auto relative z-10">
        {/* Page Header */}
        <div className="flex items-center justify-between mb-6 sm:mb-8">
          <div className="flex items-center gap-3.5">
            <div className="w-12 h-12 rounded-xl bg-[#0E8A44] text-white flex items-center justify-center shadow-md shrink-0">
              <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
                <path d="M6 2L3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                <line x1="3" y1="6" x2="21" y2="6" />
                <path d="M16 10a4 4 0 0 1-8 0" />
              </svg>
            </div>
            <div>
              <h1 className="text-xl sm:text-2xl font-black text-gray-900 tracking-tight leading-snug">
                {isBuyNow ? 'ক্যাশ অন ডেলিভারিতে অর্ডার করুন' : 'চেকআউট'}
              </h1>
              <p className="text-xs sm:text-sm text-gray-600 font-medium">নিচের তথ্যগুলো পূরণ করে আপনার অর্ডার সম্পন্ন করুন</p>
            </div>
          </div>
          {saving && (
            <span className="inline-flex items-center gap-1.5 px-3 py-1 bg-[#E8F5EE] text-[#0E8A44] border border-[#0E8A44]/25 rounded-full text-xs font-semibold shadow-sm">
              <span className="w-2 h-2 rounded-full bg-[#0E8A44] animate-pulse" />
              সংরক্ষণ হচ্ছে...
            </span>
          )}
        </div>

        {/* Two-Column Split Layout */}
        <form onSubmit={handleSubmit}>
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
            {/* LEFT COLUMN: Customer & Delivery Details (lg:col-span-7) */}
            <div className="lg:col-span-7 bg-white/95 backdrop-blur-md border border-[#0E8A44]/15 rounded-2xl shadow-[0_12px_36px_-10px_rgba(14,138,68,0.12)] p-6 sm:p-7 space-y-6 transition-all duration-300">
              <div className="space-y-4">
                <div className="flex items-center gap-3 pb-3 border-b border-gray-100 mb-4">
                  <span className="w-8 h-8 bg-[#0E8A44] text-white font-bold flex items-center justify-center rounded-lg shadow-sm shrink-0 text-base">১</span>
                  <h2 className="text-xl font-bold text-gray-900">ডেলিভারির তথ্য ও ঠিকানা</h2>
                </div>

                {/* Full Name */}
                <div>
                  <label className="block text-[16px] font-semibold text-gray-800 mb-2">
                    আপনার পুরো নাম লিখুন <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2" />
                        <circle cx="12" cy="7" r="4" />
                      </svg>
                    </div>
                    <input
                      type="text"
                      value={form.name ?? ''}
                      onChange={(e) => handleChange('name', e.target.value)}
                      onBlur={() => handleBlur('name')}
                      placeholder="ex.: Anis.."
                      className={`w-full pl-10 pr-4 py-3 bg-white text-gray-900 placeholder:text-gray-400 text-sm font-medium rounded-xl border transition-all duration-200 outline-none ${
                        errors.name
                          ? 'border-red-500 focus:ring-4 focus:ring-red-100'
                          : 'border-gray-300 focus:border-[#0E8A44] focus:ring-4 focus:ring-[#0E8A44]/10'
                      }`}
                    />
                  </div>
                  {errors.name && <p className="text-xs text-red-600 font-semibold mt-1.5 flex items-center gap-1">⚠ {errors.name}</p>}
                </div>

                {/* Phone */}
                <div>
                  <label className="block text-[16px] font-semibold text-gray-800 mb-2">
                    মোবাইল নম্বর লিখুন <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute inset-y-0 left-0 pl-3.5 flex items-center pointer-events-none text-gray-400">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M22 16.92v3a2 2 0 0 1-2.18 2 19.79 19.79 0 0 1-8.63-3.07 19.5 19.5 0 0 1-6-6 19.79 19.79 0 0 1-3.07-8.67A2 2 0 0 1 4.11 2h3a2 2 0 0 1 2 1.72 12.84 12.84 0 0 0 .7 2.81 2 2 0 0 1-.45 2.11L8.09 9.91a16 16 0 0 0 6 6l1.27-1.27a2 2 0 0 1 2.11-.45 12.84 12.84 0 0 0 2.81.7A2 2 0 0 1 22 16.92z" />
                      </svg>
                    </div>
                    <input
                      type="tel"
                      value={form.phone ?? ''}
                      onChange={(e) => handlePhoneChange(e.target.value)}
                      onBlur={() => handleBlur('phone')}
                      placeholder="যেমন: 017XXXXXXXX"
                      className={`w-full pl-10 pr-4 py-3 bg-white text-gray-900 placeholder:text-gray-400 text-sm font-medium rounded-xl border transition-all duration-200 outline-none ${
                        errors.phone
                          ? 'border-red-500 focus:ring-4 focus:ring-red-100'
                          : 'border-gray-300 focus:border-[#0E8A44] focus:ring-4 focus:ring-[#0E8A44]/10'
                      }`}
                    />
                  </div>
                  {errors.phone && <p className="text-xs text-red-600 font-semibold mt-1.5 flex items-center gap-1">⚠ {errors.phone}</p>}
                </div>

                {/* Address */}
                <div>
                  <label className="block text-[16px] font-semibold text-gray-800 mb-2">
                    সম্পূর্ণ ঠিকানা লিখুন <span className="text-red-500">*</span>
                  </label>
                  <div className="relative">
                    <div className="absolute top-3.5 left-3.5 flex items-start pointer-events-none text-gray-400">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 10c0 7-9 13-9 13s-9-6-9-13a9 9 0 0 1 18 0z" />
                        <circle cx="12" cy="10" r="3" />
                      </svg>
                    </div>
                    <textarea
                      rows={3}
                      value={form.address ?? ''}
                      onChange={(e) => handleChange('address', e.target.value)}
                      onBlur={() => handleBlur('address')}
                      placeholder="বাসা নং, রোড নং, এলাকা/থানা, জেলা"
                      className={`w-full pl-10 pr-4 py-3 bg-white text-gray-900 placeholder:text-gray-400 text-sm font-medium rounded-xl border transition-all duration-200 outline-none resize-y ${
                        errors.address
                          ? 'border-red-500 focus:ring-4 focus:ring-red-100'
                          : 'border-gray-300 focus:border-[#0E8A44] focus:ring-4 focus:ring-[#0E8A44]/10'
                      }`}
                    />
                  </div>
                  {errors.address && <p className="text-xs text-red-600 font-semibold mt-1.5 flex items-center gap-1">⚠ {errors.address}</p>}
                </div>

                {/* Optional Note */}
                <div>
                  <label className="block text-[16px] font-semibold text-gray-800 mb-2">
                    বিশেষ কোনো নির্দেশনা (ঐচ্ছিক)
                  </label>
                  <div className="relative">
                    <div className="absolute top-3.5 left-3.5 flex items-start pointer-events-none text-gray-400">
                      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                        <path d="M21 15a2 2 0 0 1-2 2H7l-4 4V5a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2z" />
                      </svg>
                    </div>
                    <textarea
                      rows={2}
                      value={form.note ?? ''}
                      onChange={(e) => handleChange('note', e.target.value)}
                      onBlur={() => handleBlur('note')}
                      placeholder="ডেলিভারি সংক্রান্ত কোনো বিশেষ নির্দেশনা থাকলে লিখুন (ঐচ্ছিক)"
                      className={`w-full pl-10 pr-4 py-3 bg-white text-gray-900 placeholder:text-gray-400 text-sm font-medium rounded-xl border transition-all duration-200 outline-none resize-y ${
                        errors.note
                          ? 'border-red-500 focus:ring-4 focus:ring-red-100'
                          : 'border-gray-300 focus:border-[#0E8A44] focus:ring-4 focus:ring-[#0E8A44]/10'
                      }`}
                    />
                  </div>
                  {errors.note && <p className="text-xs text-red-600 font-semibold mt-1.5 flex items-center gap-1">⚠ {errors.note}</p>}
                </div>

                {/* Delivery Area Selection */}
                <div className="pt-2">
                  <div className="flex items-center gap-3 pb-3 mb-4 border-b border-gray-100">
                    <span className="w-8 h-8 bg-[#0E8A44] text-white font-bold flex items-center justify-center rounded-lg shadow-sm shrink-0 text-base">২</span>
                    <h2 className="text-xl font-bold text-gray-900">
                      ডেলিভারি এরিয়া বেছে নিন <span className="text-red-500">*</span>
                    </h2>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    {/* Inside Dhaka */}
                    <label
                      onClick={() => handleDeliveryLocationChange('inside_dhaka')}
                      className={`relative flex flex-col justify-between p-3.5 rounded-xl cursor-pointer transition-all duration-200 ${
                        deliveryLocation === 'inside_dhaka'
                          ? 'border-2 border-[#0E8A44] bg-[#D8EFE2] shadow-sm -translate-y-0.5'
                          : 'border border-gray-300 bg-[#F8FAF9] hover:border-[#0E8A44] hover:bg-white hover:-translate-y-0.5 hover:shadow-md'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-extrabold text-sm text-gray-900">ঢাকার ভেতরে</span>
                        <input
                          type="radio"
                          name="deliveryLocation"
                          value="inside_dhaka"
                          checked={deliveryLocation === 'inside_dhaka'}
                          onChange={() => handleDeliveryLocationChange('inside_dhaka')}
                          className="w-4 h-4 text-[#0E8A44] focus:ring-[#0E8A44] accent-[#0E8A44]"
                        />
                      </div>
                      <div className="text-sm font-semibold text-gray-700">
                        ডেলিভারি চার্জ: <strong className="text-[#0E8A44] font-bold">{hasFreeDelivery ? 'ফ্রি' : formatTaka(zoneCharges.inside)}</strong>
                      </div>
                    </label>

                    {/* Dhaka Sub */}
                    <label
                      onClick={() => handleDeliveryLocationChange('dhaka_sub')}
                      className={`relative flex flex-col justify-between p-3.5 rounded-xl cursor-pointer transition-all duration-200 ${
                        deliveryLocation === 'dhaka_sub'
                          ? 'border-2 border-[#0E8A44] bg-[#D8EFE2] shadow-sm -translate-y-0.5'
                          : 'border border-gray-300 bg-[#F8FAF9] hover:border-[#0E8A44] hover:bg-white hover:-translate-y-0.5 hover:shadow-md'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-extrabold text-sm text-gray-900">ঢাকার আশেপাশে (সাব-এরিয়া)</span>
                        <input
                          type="radio"
                          name="deliveryLocation"
                          value="dhaka_sub"
                          checked={deliveryLocation === 'dhaka_sub'}
                          onChange={() => handleDeliveryLocationChange('dhaka_sub')}
                          className="w-4 h-4 text-[#0E8A44] focus:ring-[#0E8A44] accent-[#0E8A44]"
                        />
                      </div>
                      <div className="text-sm font-semibold text-gray-700">
                        ডেলিভারি চার্জ: <strong className="text-[#0E8A44] font-bold">{hasFreeDelivery ? 'ফ্রি' : formatTaka(zoneCharges.sub)}</strong>
                      </div>
                    </label>

                    {/* Outside Dhaka */}
                    <label
                      onClick={() => handleDeliveryLocationChange('outside_dhaka')}
                      className={`relative flex flex-col justify-between p-3.5 rounded-xl cursor-pointer transition-all duration-200 ${
                        deliveryLocation === 'outside_dhaka'
                          ? 'border-2 border-[#0E8A44] bg-[#D8EFE2] shadow-sm -translate-y-0.5'
                          : 'border border-gray-300 bg-[#F8FAF9] hover:border-[#0E8A44] hover:bg-white hover:-translate-y-0.5 hover:shadow-md'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 mb-1">
                        <span className="font-extrabold text-sm text-gray-900">ঢাকার বাইরে</span>
                        <input
                          type="radio"
                          name="deliveryLocation"
                          value="outside_dhaka"
                          checked={deliveryLocation === 'outside_dhaka'}
                          onChange={() => handleDeliveryLocationChange('outside_dhaka')}
                          className="w-4 h-4 text-[#0E8A44] focus:ring-[#0E8A44] accent-[#0E8A44]"
                        />
                      </div>
                      <div className="text-sm font-semibold text-gray-700">
                        ডেলিভারি চার্জ: <strong className="text-[#0E8A44] font-bold">{hasFreeDelivery ? 'ফ্রি' : formatTaka(zoneCharges.outside)}</strong>
                      </div>
                    </label>
                  </div>

                  {/* Express delivery if enabled */}
                  {deliveryLocation === 'inside_dhaka' && deliverySettings?.expressEnabled && (
                    <div className="mt-4 pt-3 border-t border-gray-100">
                      <label className="block text-xs font-bold text-gray-800 uppercase tracking-wider mb-2">ডেলিভারি পদ্ধতি</label>
                      <div className="flex gap-2.5 flex-wrap">
                        <label className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border cursor-pointer text-xs font-bold transition-all ${
                          deliveryMethod === 'normal' ? 'border-[#0E8A44] bg-[#E8F5EE] text-[#0E8A44]' : 'border-gray-200 bg-gray-50 text-gray-700'
                        }`}>
                          <input type="radio" name="deliveryMethod" value="normal" checked={deliveryMethod === 'normal'} onChange={() => handleDeliveryMethodChange('normal')} className="accent-[#0E8A44]" />
                          <span>সাধারণ ডেলিভারি ({formatTaka(deliverySettings.insideDhakaNormal)})</span>
                        </label>
                        <label className={`flex items-center gap-2 px-3.5 py-2 rounded-lg border cursor-pointer text-xs font-bold transition-all ${
                          deliveryMethod === 'express' ? 'border-[#0E8A44] bg-[#E8F5EE] text-[#0E8A44]' : 'border-gray-200 bg-gray-50 text-gray-700'
                        }`}>
                          <input type="radio" name="deliveryMethod" value="express" checked={deliveryMethod === 'express'} onChange={() => handleDeliveryMethodChange('express')} className="accent-[#0E8A44]" />
                          <span>এক্সপ্রেস দ্রুত ডেলিভারি ({formatTaka(deliverySettings.insideDhakaExpress)})</span>
                        </label>
                      </div>
                    </div>
                  )}

                  {deliveryLocation === 'inside_dhaka' && !deliverySettings?.expressEnabled && (
                    <p className="text-sm font-medium text-gray-600 mt-3 flex items-center gap-1.5">
                      • আপাতত এক্সপ্রেস ডেলিভারি চালু নেই।
                    </p>
                  )}
                </div>
              </div>
            </div>

            {/* RIGHT COLUMN: Balanced Order Summary & Actions (lg:col-span-5) */}
            <div className="lg:col-span-5 lg:sticky lg:top-24 h-fit bg-white/95 backdrop-blur-md border border-[#0E8A44]/15 rounded-2xl shadow-[0_12px_36px_-10px_rgba(14,138,68,0.12)] p-5 sm:p-6 space-y-4 transition-all duration-300">
              <div>
                {/* Header */}
                <div className="flex items-center justify-between pb-3.5 mb-3 border-b border-gray-100">
                  <div className="flex items-center gap-3">
                    <span className="w-8 h-8 bg-[#0E8A44] text-white font-bold flex items-center justify-center rounded-lg shadow-sm shrink-0 text-base">৩</span>
                    <h2 className="text-xl font-bold text-gray-900">অর্ডারের বিবরণ</h2>
                  </div>
                  <span className="text-sm font-bold px-3.5 py-1.5 rounded-full bg-[#E4F3EA] text-[#0E8A44] border border-[#0E8A44]/20 shadow-2xs">
                    {toBengaliNumber(checkoutItems.length)}টি পণ্য
                  </span>
                </div>

                {/* Dedicated Scrollable Product List (max-h 300px) */}
                <div className="max-h-[300px] overflow-y-auto pr-1 space-y-2.5 custom-cart-scrollbar">
                  {checkoutItems.map((item) => {
                    const unitPrice = Number(item.unitPrice) || 0;
                    const lineTotal = unitPrice * item.quantity;
                    const hasDash = item.name.includes(' - ');
                    const mainName = hasDash ? item.name.split(' - ')[0] : item.name;
                    const variantInfo = hasDash ? item.name.substring(item.name.indexOf(' - ') + 3) : null;

                    return (
                      <div
                        key={`${item.productId}-${item.variantId ?? 'none'}`}
                        className="border border-gray-300 bg-[#F8FAF9] rounded-xl p-3.5 transition-all duration-200 hover:border-[#0E8A44] hover:bg-white hover:-translate-y-0.5 hover:shadow-md"
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-2.5 min-w-0 flex-1">
                            {item.image ? (
                              <SafeImage
                                src={item.image}
                                alt={item.name}
                                style={{ width: 48, height: 48, objectFit: 'cover' }}
                                className="rounded-lg border border-gray-200 shrink-0 bg-white"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-lg bg-gray-100 flex items-center justify-center text-lg shrink-0">📦</div>
                            )}
                            <div className="min-w-0 flex-1">
                              <h4 className="font-semibold text-[15px] text-gray-900 truncate leading-snug">
                                {mainName}
                              </h4>
                              {variantInfo && (
                                <p className="text-[11px] text-gray-500 font-medium truncate mt-0.5">
                                  ভ্যারিয়েন্ট: {variantInfo}
                                </p>
                              )}
                              <p className="text-sm text-gray-700 font-semibold mt-0.5">
                                {formatTaka(unitPrice)} প্রতিটি
                              </p>
                            </div>
                          </div>

                          <div className="text-right shrink-0">
                            <div className="font-extrabold text-sm text-[#0E8A44]">
                              {formatTaka(lineTotal)}
                            </div>
                            <button
                              type="button"
                              onClick={() => handleRemoveItem(item)}
                              title="মুছে ফেলুন"
                              aria-label="মুছে ফেলুন"
                              className="border-0 bg-transparent shadow-none p-1 text-red-500 hover:text-red-600 hover:scale-110 transition-transform cursor-pointer mt-1 block ml-auto"
                            >
                              <Trash2 className="w-5 h-5" />
                            </button>
                          </div>
                        </div>

                        {/* Quantity Controls */}
                        <div className="flex items-center justify-start gap-3 mt-2.5 pt-2 border-t border-gray-100">
                          <span className="text-sm font-semibold text-gray-700">পরিমাণ:</span>
                          <div className="inline-flex items-center border border-gray-300 rounded-lg overflow-hidden bg-white shadow-2xs">
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantity(item, item.quantity - 1)}
                              disabled={item.quantity <= 1}
                              className="w-8 h-8 flex items-center justify-center text-gray-700 hover:bg-[#E4F3EA] hover:text-[#0E8A44] disabled:opacity-30 disabled:hover:bg-transparent text-lg font-bold transition-colors border-none bg-transparent cursor-pointer"
                            >
                              -
                            </button>
                            <span className="w-9 text-center text-base font-bold text-gray-900 border-x border-gray-200 leading-8 select-none">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleUpdateQuantity(item, item.quantity + 1)}
                              disabled={item.quantity >= 99}
                              className="w-8 h-8 flex items-center justify-center text-gray-700 hover:bg-[#E4F3EA] hover:text-[#0E8A44] disabled:opacity-30 disabled:hover:bg-transparent text-lg font-bold transition-colors border-none bg-transparent cursor-pointer"
                            >
                              +
                            </button>
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>

                {/* Totals Breakdown */}
                <div className="mt-4 pt-3.5 border-t border-gray-100 space-y-2">
                  <div className="flex justify-between text-sm text-gray-600 font-medium">
                    <span>সাবটোটাল</span>
                    <span className="font-bold text-gray-900">{formatTaka(checkoutSubtotal)}</span>
                  </div>
                  <div className="flex justify-between text-sm text-gray-600 font-medium">
                    <span>ডেলিভারি চার্জ</span>
                    <span className={`font-bold ${hasFreeDelivery ? 'text-[#0E8A44]' : 'text-gray-900'}`}>
                      {hasFreeDelivery ? '৳০ (ফ্রি ডেলিভারি)' : formatTaka(deliveryCharge)}
                    </span>
                  </div>

                  {/* সর্বমোট Highlight Box */}
                  <div className="bg-[#E4F3EA]/75 border border-[#0E8A44]/20 rounded-xl px-4 py-3 flex items-center justify-between mt-3 shadow-sm">
                    <span className="font-extrabold text-base text-gray-900">সর্বমোট</span>
                    <span className="font-black text-xl text-[#0E8A44] tracking-tight">{formatTaka(orderTotal)}</span>
                  </div>

                  {/* Cash on Delivery Confirmation Pill */}
                  <div className="flex items-center gap-2 p-2.5 bg-[#EAF5EF] border border-[#0E8A44]/25 rounded-xl mt-2 text-xs text-[#0E8A44] font-bold">
                    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" className="shrink-0 text-[#0E8A44]">
                      <polyline points="20 6 9 17 4 12" />
                    </svg>
                    <span>পেমেন্ট পদ্ধতি: ক্যাশ অন ডেলিভারি (পণ্য হাতে পেয়ে মূল্য পরিশোধ)</span>
                  </div>
                </div>

                {errors.submit && (
                  <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-600 font-bold flex items-center gap-2 mt-3">
                    <span>⚠</span>
                    <span>{errors.submit}</span>
                  </div>
                )}
              </div>

              {/* Action Buttons & Trust Badges */}
              <div className="mt-4 pt-2">
                {/* Primary Order Button with Shimmer Sweep */}
                <button
                  type="submit"
                  disabled={submitting}
                  className="checkout-submit-btn w-full py-3.5 px-6 bg-[#0E8A44] hover:bg-[#0A6E36] active:scale-[0.98] text-white font-black text-base sm:text-lg rounded-xl shadow-[0_8px_24px_-4px_rgba(14,138,68,0.42)] flex items-center justify-center gap-2.5 transition-all duration-200 cursor-pointer disabled:opacity-75 disabled:cursor-not-allowed"
                >
                  {submitting ? (
                    <>
                      <ButtonSpinner />
                      <span>অর্ডার প্রক্রিয়াধীন...</span>
                    </>
                  ) : (
                    <>
                      <span className="text-xl">🛒</span>
                      <span>অর্ডার নিশ্চিত করুন (ক্যাশ অন ডেলিভারি)</span>
                    </>
                  )}
                </button>

                {/* অথবা Divider */}
                <div className="flex items-center gap-3 my-3 text-xs text-gray-400 font-bold uppercase tracking-wider">
                  <div className="flex-1 h-px bg-gray-200" />
                  <span>অথবা</span>
                  <div className="flex-1 h-px bg-gray-200" />
                </div>

                {/* WhatsApp Order Button */}
                <a
                  href={whatsappUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="checkout-whatsapp-btn w-full py-3 px-5 bg-[#25D366] hover:bg-[#1EBE5D] active:scale-[0.98] text-white font-extrabold text-sm sm:text-base rounded-xl shadow-[0_6px_20px_-4px_rgba(37,211,102,0.38)] flex items-center justify-center gap-2.5 transition-all duration-200 text-center"
                >
                  <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                    <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413z" />
                  </svg>
                  <span>WhatsApp-এ অর্ডার করুন</span>
                </a>

                {/* 3 Compact Trust Badges */}
                <div className="grid grid-cols-3 gap-2 w-full pt-3.5 mt-3 border-t border-gray-100">
                  <div className="px-2 py-2.5 text-center border border-gray-200/80 bg-gray-50/80 rounded-xl flex flex-col items-center justify-center">
                    <span className="text-lg leading-none">🛡️</span>
                    <span className="text-xs font-semibold text-gray-700 mt-1.5 leading-tight text-center">১০০% খাঁটি পণ্য</span>
                  </div>
                  <div className="px-2 py-2.5 text-center border border-gray-200/80 bg-gray-50/80 rounded-xl flex flex-col items-center justify-center">
                    <span className="text-lg leading-none">💵</span>
                    <span className="text-xs font-semibold text-gray-700 mt-1.5 leading-tight text-center">হাতে পেয়ে পরিশোধ</span>
                  </div>
                  <div className="px-2 py-2.5 text-center border border-gray-200/80 bg-gray-50/80 rounded-xl flex flex-col items-center justify-center">
                    <span className="text-lg leading-none">⚡</span>
                    <span className="text-xs font-semibold text-gray-700 mt-1.5 leading-tight text-center">দ্রুত ডেলিভারি</span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </form>
      </div>

      <style>{`
        input[type="text"], input[type="tel"], textarea {
          border: 1px solid #d1d5db !important;
          border-style: solid !important;
          box-shadow: none !important;
        }
        input[type="text"]:focus, input[type="tel"]:focus, textarea:focus {
          border-color: #0E8A44 !important;
          box-shadow: 0 0 0 4px rgba(14, 138, 68, 0.12) !important;
        }
        .checkout-submit-btn {
          position: relative;
          overflow: hidden;
          will-change: transform, box-shadow;
          transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s ease, background-color 0.2s ease;
        }
        .checkout-submit-btn:hover:not(:disabled) {
          transform: translateY(-2px);
          box-shadow: 0 12px 28px -4px rgba(14, 138, 68, 0.55) !important;
        }
        .checkout-submit-btn::after {
          content: '';
          position: absolute;
          top: -60%;
          left: -120%;
          width: 60%;
          height: 220%;
          background: linear-gradient(
            90deg,
            rgba(255, 255, 255, 0) 0%,
            rgba(255, 255, 255, 0.2) 20%,
            rgba(255, 255, 255, 0.65) 50%,
            rgba(255, 255, 255, 0.2) 80%,
            rgba(255, 255, 255, 0) 100%
          );
          transform: rotate(25deg);
          pointer-events: none;
          animation: checkoutShimmer 2.8s ease-in-out infinite;
        }
        .checkout-whatsapp-btn {
          position: relative;
          overflow: hidden;
          will-change: transform, box-shadow;
          transition: transform 0.2s cubic-bezier(0.4, 0, 0.2, 1), box-shadow 0.2s ease, background-color 0.2s ease;
        }
        .checkout-whatsapp-btn:hover {
          transform: translateY(-2px);
          box-shadow: 0 10px 24px -2px rgba(37, 211, 102, 0.55) !important;
        }
        .custom-cart-scrollbar::-webkit-scrollbar {
          width: 5px;
        }
        .custom-cart-scrollbar::-webkit-scrollbar-track {
          background: #f1f5f3;
          border-radius: 999px;
        }
        .custom-cart-scrollbar::-webkit-scrollbar-thumb {
          background: #c3e2cf;
          border-radius: 999px;
        }
        .custom-cart-scrollbar::-webkit-scrollbar-thumb:hover {
          background: #0E8A44;
        }
        @keyframes checkoutShimmer {
          0% {
            left: -120%;
          }
          35% {
            left: 220%;
          }
          100% {
            left: 220%;
          }
        }
        @media (prefers-reduced-motion: reduce) {
          .checkout-submit-btn,
          .checkout-whatsapp-btn {
            animation: none !important;
            transition: none !important;
          }
          .checkout-submit-btn::after {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}
