'use client';

import { useEffect, useState, useRef, Suspense } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import toast from 'react-hot-toast';
import { apiFetch } from '../../../lib/api';
import { calculateDisplayMRP, roundHalfUp } from '../../../lib/money';
import { checkImageQuality, validateSquareImage } from '../../../lib/imageUtils';
import { generateSlug } from '../../../lib/slug';
import { AdminFormSkeleton } from '../../../components/LoadingComponents';

interface Product {
  id: string;
  name: string;
  sku: string;
  slug: string;
  regularPrice: number;
  finalPrice: number;
  discountPercent: number;
  discountEnabled: boolean;
  stock: number;
  status: string;
  category: { id: string; name: string };
  images: Array<{ id: string; url: string; sortOrder: number }>;
}

interface ComboProduct {
  productId: string;
  quantity: number;
  product: Product;
}

interface ImageItem {
  file?: File;
  preview: string;
  serverUrl?: string;
  uploading?: boolean;
  error?: string;
  sortOrder: number;
  width?: number;
  height?: number;
  verified?: boolean;
  lowRes?: boolean;
}

function formatTaka(amount: number | string): string {
  const num = (Number(amount) || 0).toFixed(2);
  const parts = num.split('.');
  let integerPart = parts[0];
  let result = '';
  while (integerPart.length > 3) {
    result = ',' + integerPart.slice(-3) + result;
    integerPart = integerPart.slice(0, -3);
  }
  result = integerPart + result;
  return '\u09F3' + result + (parts[1] ? '.' + parts[1] : '');
}

function generateSKU(): string {
  const timestamp = Date.now().toString(36).toUpperCase();
  const random = Math.random().toString(36).substring(2, 6).toUpperCase();
  return 'CMB-' + timestamp + '-' + random;
}

function ComboFormContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const editId = searchParams.get('edit') || searchParams.get('id');
  const isEditing = Boolean(editId);

  const [products, setProducts] = useState<Product[]>([]);
  const [filteredProducts, setFilteredProducts] = useState<Product[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [selectedProducts, setSelectedProducts] = useState<ComboProduct[]>([]);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);

  const [form, setForm] = useState({
    name: '',
    sku: generateSKU(),
    slug: '',
    regularPrice: '',
    discountPercent: '0',
    discountEnabled: false,
    stock: '0',
    trackInventory: true,
    lowStockThreshold: '5',
    status: 'active' as 'active' | 'inactive',
    hasCustomDelivery: false,
    customInsideDhaka: '60',
    customSubDhaka: '80',
    customOutsideDhaka: '120',
  });

  const [images, setImages] = useState<ImageItem[]>([]);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // Fetch all available products
  const fetchProducts = async () => {
    try {
      const res = await apiFetch<{ items: Product[] }>('/api/admin/products?limit=200&status=active');
      setProducts(res.items || []);
      setFilteredProducts(res.items || []);
      return res.items || [];
    } catch {
      return [];
    }
  };

  // If in edit mode, fetch existing combo data
  useEffect(() => {
    let active = true;

    const init = async () => {
      setLoading(true);
      const allProducts = await fetchProducts();

      if (editId) {
        try {
          const combo = await apiFetch<any>(`/api/admin/combos/${editId}`);
          if (!active) return;
          if (combo) {
            const editSellingPrice = combo.discountEnabled && combo.finalPrice !== undefined && Number(combo.finalPrice) > 0
              ? String(combo.finalPrice)
              : String(combo.regularPrice ?? '');

            setForm({
              name: combo.name || '',
              sku: combo.sku || '',
              slug: combo.slug || '',
              regularPrice: editSellingPrice,
              discountPercent: combo.discountPercent != null ? String(combo.discountPercent) : '0',
              discountEnabled: Boolean(combo.discountEnabled),
              stock: combo.stock != null ? String(combo.stock) : '0',
              trackInventory: combo.trackInventory ?? true,
              lowStockThreshold: combo.lowStockThreshold != null ? String(combo.lowStockThreshold) : '5',
              status: (combo.status as 'active' | 'inactive') || 'active',
              hasCustomDelivery: Boolean(combo.hasCustomDelivery),
              customInsideDhaka: combo.customDeliveryCharge?.insideDhaka !== undefined ? String(combo.customDeliveryCharge.insideDhaka) : '60',
              customSubDhaka: combo.customDeliveryCharge?.subDhaka !== undefined ? String(combo.customDeliveryCharge.subDhaka) : '80',
              customOutsideDhaka: combo.customDeliveryCharge?.outsideDhaka !== undefined ? String(combo.customDeliveryCharge.outsideDhaka) : '120',
            });
            setSlugTouched(true);

            // Populate selected products
            if (combo.products && Array.isArray(combo.products)) {
              const mapped: ComboProduct[] = combo.products.map((cp: any) => {
                const matched = allProducts.find((p) => p.id === cp.productId) || cp.product;
                return {
                  productId: cp.productId,
                  quantity: cp.quantity || 1,
                  product: matched || cp.product,
                };
              });
              setSelectedProducts(mapped);
            }

            // Populate existing images
            if (combo.images && Array.isArray(combo.images) && combo.images.length > 0) {
              const loadedImages: ImageItem[] = combo.images.map((img: any, i: number) => ({
                preview: img.url,
                serverUrl: img.url,
                sortOrder: i,
                verified: true,
              }));
              setImages(loadedImages);
            }
          }
        } catch (err) {
          toast.error(err instanceof Error ? err.message : 'Failed to load combo');
        }
      }

      if (active) setLoading(false);
    };

    init();

    return () => {
      active = false;
    };
  }, [editId]);

  // Search filter for products
  useEffect(() => {
    if (!search.trim()) {
      setFilteredProducts(products);
    } else {
      const term = search.toLowerCase();
      setFilteredProducts(
        products.filter(
          (p) =>
            p.name.toLowerCase().includes(term) ||
            p.sku.toLowerCase().includes(term) ||
            p.category?.name?.toLowerCase().includes(term)
        )
      );
    }
  }, [search, products]);

  // Handle image upload to server media endpoint
  const uploadSingleImage = async (file: File): Promise<{ url: string; width?: number; height?: number } | null> => {
    const formData = new FormData();
    formData.append('file', file);
    formData.append('productId', '');
    const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
    const res = await fetch(API_BASE + '/api/admin/media', {
      method: 'POST',
      credentials: 'include',
      body: formData,
    });
    if (!res.ok) {
      const body = await res.json().catch(() => null);
      throw new Error(body?.message || 'Upload failed');
    }
    const data = await res.json();
    return data;
  };

  const handleImageAdd = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    const maxImages = 8;
    const currentCount = images.length;
    const availableSlots = maxImages - currentCount;

    if (availableSlots <= 0) {
      toast.error('Maximum 8 images allowed per combo', { id: 'combo-images-limit' });
      return;
    }

    const selectedFiles = Array.from(files).slice(0, availableSlots);

    for (const file of selectedFiles) {
      if (!file.type.startsWith('image/')) {
        toast.error('Please select valid image files only', { id: 'combo-image-type' });
        continue;
      }

      // Strict pre-upload square aspect ratio & 15MB file size validation
      const check = await validateSquareImage(file, { label: '800 × 800 px', minDimension: 400 });
      if (!check.valid) {
        toast.error(check.error || 'Invalid image', { id: 'combo-image-validation' });
        setError(check.error || 'Invalid image');
        continue;
      }

      const previewUrl = URL.createObjectURL(file);
      const newIndex = images.length;

      // Add temporary placeholder
      const tempItem: ImageItem = {
        file,
        preview: previewUrl,
        uploading: true,
        sortOrder: newIndex,
      };

      setImages((prev) => [...prev, tempItem]);

      // Check preview quality
      checkImageQuality(previewUrl, 400).then((q) => {
        setImages((prev) =>
          prev.map((img) =>
            img.preview === previewUrl
              ? { ...img, width: q.width, height: q.height, lowRes: q.lowRes }
              : img
          )
        );
      }).catch(() => {});

      // Upload to server
      try {
        const uploadResult = await uploadSingleImage(file);
        if (uploadResult?.url) {
          const q = await checkImageQuality(uploadResult.url, 400).catch(() => null);
          setImages((prev) =>
            prev.map((img) =>
              img.preview === previewUrl
                ? {
                    ...img,
                    serverUrl: uploadResult.url,
                    uploading: false,
                    verified: true,
                    width: q?.width ?? img.width,
                    height: q?.height ?? img.height,
                    lowRes: q?.lowRes ?? img.lowRes,
                  }
                : img
            )
          );
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Upload failed';
        setImages((prev) =>
          prev.map((img) =>
            img.preview === previewUrl ? { ...img, uploading: false, error: msg } : img
          )
        );
        toast.error(`Failed to upload ${file.name}: ${msg}`);
      }
    }
  };

  const handleImageRemove = (index: number) => {
    setImages((prev) => {
      const updated = prev.filter((_, i) => i !== index);
      return updated.map((img, i) => ({ ...img, sortOrder: i }));
    });
  };

  const handleMoveImage = (from: number, to: number) => {
    if (to < 0 || to >= images.length) return;
    setImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next.map((img, i) => ({ ...img, sortOrder: i }));
    });
  };

  const isProductSelected = (productId: string) =>
    selectedProducts.some((sp) => sp.productId === productId);

  const addProduct = (product: Product) => {
    if (isProductSelected(product.id)) return;
    setSelectedProducts((prev) => [...prev, { productId: product.id, quantity: 1, product }]);
  };

  const removeProduct = (productId: string) => {
    setSelectedProducts((prev) => prev.filter((sp) => sp.productId !== productId));
  };

  const updateQuantity = (productId: string, quantity: number) => {
    if (quantity < 1) return;
    setSelectedProducts((prev) =>
      prev.map((sp) => (sp.productId === productId ? { ...sp, quantity } : sp))
    );
  };

  const handleNameChange = (value: string) => {
    setForm((prev) => {
      const next = { ...prev, name: value };
      if (!slugTouched) {
        next.slug = generateSlug(value, prev.sku);
      }
      return next;
    });
  };

  const handleSkuChange = (sku: string) => {
    setForm((prev) => {
      const next = { ...prev, sku };
      if (!slugTouched) {
        next.slug = generateSlug(prev.name, sku);
      }
      return next;
    });
  };

  const totalProductPrice = selectedProducts.reduce(
    (sum, sp) => sum + (sp.product.finalPrice || sp.product.regularPrice || 0) * sp.quantity,
    0
  );

  const computedDiscount = parseInt(form.discountPercent) || 0;
  const isDiscountActive = form.discountEnabled && computedDiscount > 0;
  const enteredPrice = parseFloat(form.regularPrice) || 0;
  const computedMRP = isDiscountActive ? calculateDisplayMRP(enteredPrice, computedDiscount) : enteredPrice;
  const finalPrice = enteredPrice;

  const validateForm = (): boolean => {
    setError('');
    if (!form.name.trim()) {
      setError('Combo name is required');
      return false;
    }
    if (!form.sku.trim()) {
      setError('SKU is required');
      return false;
    }
    if (selectedProducts.length < 2) {
      setError('At least 2 products are required for a combo');
      return false;
    }
    if (!form.regularPrice || parseFloat(form.regularPrice) <= 0) {
      setError('Combo selling price must be greater than 0');
      return false;
    }
    if (form.discountEnabled && (computedDiscount < 0 || computedDiscount > 100)) {
      setError('Discount must be between 0 and 100');
      return false;
    }
    const uploading = images.some((img) => img.uploading);
    if (uploading) {
      setError('Please wait for all images to finish uploading');
      return false;
    }
    return true;
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;

    setSubmitting(true);
    try {
      // Map valid uploaded images
      const validImages = images
        .filter((img) => img.serverUrl || (img.preview && !img.file))
        .map((img, i) => ({
          url: img.serverUrl || img.preview,
          sortOrder: i,
        }));

      const payload = {
        name: form.name.trim(),
        sku: form.sku.trim(),
        slug: form.slug.trim() || generateSlug(form.name, 'combo'),
        regularPrice: isDiscountActive ? computedMRP : enteredPrice,
        finalPrice: enteredPrice,
        discountEnabled: isDiscountActive,
        discountPercent: isDiscountActive ? computedDiscount : 0,
        stock: parseInt(form.stock) || 0,
        trackInventory: form.trackInventory,
        lowStockThreshold: parseInt(form.lowStockThreshold) || 5,
        status: form.status,
        hasCustomDelivery: form.hasCustomDelivery,
        customDeliveryCharge: form.hasCustomDelivery ? {
          insideDhaka: parseFloat(form.customInsideDhaka) || 60,
          subDhaka: parseFloat(form.customSubDhaka) || 80,
          outsideDhaka: parseFloat(form.customOutsideDhaka) || 120,
        } : null,
        images: validImages,
        imageUrl: validImages[0]?.url || '',
        products: selectedProducts.map((sp) => ({
          productId: sp.productId,
          quantity: sp.quantity,
        })),
      };

      if (isEditing && editId) {
        await apiFetch(`/api/admin/combos/${editId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
        toast.success('Combo updated successfully.');
      } else {
        await apiFetch('/api/admin/combos', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        toast.success('Combo created successfully.');
      }

      router.push('/admin/combos');
    } catch (err) {
      const msg = err instanceof Error ? err.message : isEditing ? 'Failed to update combo' : 'Failed to create combo';
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) return <AdminFormSkeleton title="Loading combo details..." />;

  return (
    <div className="w-full max-w-full min-w-0 overflow-x-hidden">
      <div className="w-full max-w-full min-w-0 flex justify-between items-center mb-6 flex-wrap gap-3">
        <h1 className="text-xl sm:text-2xl font-bold text-gray-900 m-0">{isEditing ? 'Edit Combo' : 'Create Combo'}</h1>
        <div className="flex gap-2">
          <button
            onClick={() => router.push('/admin/combos')}
            style={{ border: '1px solid #cbd5e1' }}
            className="px-4 py-2 rounded-lg bg-white border border-solid border-gray-300 text-gray-700 text-sm font-semibold shadow-sm hover:bg-gray-50 transition-colors"
          >
            Back to Combos
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 w-full max-w-full min-w-0" style={{ alignItems: 'start' }}>
        <div className="w-full max-w-full min-w-0 box-border bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200">
          <h2 style={{ fontSize: '1.1rem', marginBottom: 'var(--space-md)' }}>Combo Information</h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 mb-4">
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Name *</label>
              <input
                value={form.name}
                onChange={(e) => handleNameChange(e.target.value)}
                placeholder="e.g. Royal Oud + Watch Combo"
                required
                style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>SKU *</label>
              <input
                value={form.sku}
                onChange={(e) => handleSkuChange(e.target.value)}
                required
                style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Slug (English URL)</label>
              <input
                value={form.slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setForm({ ...form, slug: e.target.value });
                }}
                placeholder="auto-generated-english-slug"
                style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Selling Price (৳) *</label>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.regularPrice}
                  onChange={(e) => setForm({ ...form, regularPrice: e.target.value })}
                  placeholder="e.g. 550"
                  required
                  style={{ flex: 1, padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
                />
                <span style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                  (Sum: {formatTaka(totalProductPrice)})
                </span>
              </div>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Discount %</label>
              <input
                type="number"
                min="0"
                max="100"
                value={form.discountPercent}
                onChange={(e) => setForm({ ...form, discountPercent: e.target.value })}
                placeholder="0"
                style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
              />
              <span style={{ fontSize: '0.75rem', color: isDiscountActive ? 'var(--color-accent)' : 'var(--color-text-muted)', display: 'block', marginTop: 3, fontWeight: isDiscountActive ? 600 : 400 }}>
                {isDiscountActive ? `Calculated MRP: ${formatTaka(computedMRP)}` : 'MRP = Selling Price'}
              </span>
            </div>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer', marginTop: 24 }}>
                <input
                  type="checkbox"
                  checked={form.discountEnabled}
                  onChange={(e) => setForm({ ...form, discountEnabled: e.target.checked })}
                />
                Enable Discount
              </label>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Stock</label>
              <input
                type="number"
                min="0"
                value={form.stock}
                onChange={(e) => setForm({ ...form, stock: e.target.value })}
                style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem', marginTop: 24 }}>
                <input
                  type="checkbox"
                  checked={form.trackInventory}
                  onChange={(e) => setForm({ ...form, trackInventory: e.target.checked })}
                />
                Track Inventory
              </label>
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Low Stock Threshold</label>
              <input
                type="number"
                min="0"
                value={form.lowStockThreshold}
                onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
              />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Status</label>
              <select
                value={form.status}
                onChange={(e) => setForm({ ...form, status: e.target.value as 'active' | 'inactive' })}
                style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
              >
                <option value="active">Active</option>
                <option value="inactive">Inactive</option>
              </select>
            </div>
          </div>

          {/* Custom Delivery Charge (Override Central Delivery Settings) */}
          <div style={{ marginBottom: 'var(--space-md)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-md)', background: form.hasCustomDelivery ? '#F0FDF4' : 'transparent', transition: 'all 0.2s ease' }}>
            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.9rem', fontWeight: 600, cursor: 'pointer', color: '#111827' }}>
              <input
                type="checkbox"
                checked={form.hasCustomDelivery}
                onChange={(e) => setForm({ ...form, hasCustomDelivery: e.target.checked })}
                style={{ width: 16, height: 16, accentColor: '#0E8A44' }}
              />
              <span>Custom Delivery Charge (Override Central Delivery Settings)</span>
            </label>
            <p style={{ fontSize: '0.8rem', color: '#6B7280', margin: '4px 0 0 24px' }}>
              {form.hasCustomDelivery
                ? 'এই কম্বো অফারের জন্য নির্দিষ্ট ডেলিভারি চার্জ নির্ধারণ করুন।'
                : 'আনচেক থাকলে সেন্ট্রাল ডেলিভারি সেটিংসের চার্জ প্রযোজ্য হবে।'}
            </p>

            {form.hasCustomDelivery && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mt-3 pt-3 border-t border-gray-200">
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    ঢাকার ভেতরে (Inside Dhaka) ৳
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.customInsideDhaka}
                    onChange={(e) => setForm({ ...form, customInsideDhaka: e.target.value })}
                    placeholder="60"
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    ঢাকা সাব-এরিয়া (Dhaka Sub-Area) ৳
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.customSubDhaka}
                    onChange={(e) => setForm({ ...form, customSubDhaka: e.target.value })}
                    placeholder="80"
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: 600, color: '#374151', marginBottom: 4 }}>
                    ঢাকার বাইরে (Outside Dhaka) ৳
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.customOutsideDhaka}
                    onChange={(e) => setForm({ ...form, customOutsideDhaka: e.target.value })}
                    placeholder="120"
                    style={{ width: '100%', boxSizing: 'border-box', padding: '7px 10px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}
                  />
                </div>
              </div>
            )}
          </div>

          {/* Multi-Image Upload Section (Up to 8 Images) */}
          <div style={{ marginBottom: 'var(--space-md)' }}>
            <label style={{ display: 'block', marginBottom: 6, fontWeight: 600, fontSize: '0.85rem' }}>
              Combo Images ({images.length} / 8)
            </label>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 8 }}>
              {images.map((item, index) => (
                <div
                  key={index}
                  style={{
                    position: 'relative',
                    width: 96,
                    height: 96,
                    border: '1px solid var(--color-border)',
                    borderRadius: 6,
                    overflow: 'hidden',
                    background: '#f8f9fa',
                  }}
                >
                  <img
                    src={item.preview}
                    alt=""
                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                  />

                  {/* Cover Badge on first image */}
                  {index === 0 && (
                    <span
                      style={{
                        position: 'absolute',
                        top: 3,
                        left: 3,
                        background: 'rgba(0,0,0,0.75)',
                        color: '#fff',
                        fontSize: '0.6rem',
                        padding: '1px 5px',
                        borderRadius: 3,
                        fontWeight: 700,
                        zIndex: 3,
                        letterSpacing: '0.5px',
                      }}
                    >
                      Cover
                    </span>
                  )}

                  {/* Verified Checkmark / Resolution Badge */}
                  {item.verified && !item.uploading && !item.error && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 3,
                        left: 3,
                        background: item.lowRes ? '#f59e0b' : '#0E8A44',
                        color: '#fff',
                        fontSize: '0.58rem',
                        padding: '1px 5px',
                        borderRadius: 3,
                        fontWeight: 700,
                        display: 'flex',
                        alignItems: 'center',
                        gap: 2,
                        zIndex: 3,
                        boxShadow: '0 1px 3px rgba(0,0,0,0.3)',
                      }}
                      title={
                        item.lowRes
                          ? `Low Resolution: ${item.width}×${item.height}px (Recommended: 800×800px)`
                          : `Verified & Ready: ${item.width ? `${item.width}×${item.height}px` : 'Server Verified'}`
                      }
                    >
                      {item.lowRes ? `⚠ ${item.width}×${item.height}` : `✓ ${item.width ? `${item.width}px` : 'Ready'}`}
                    </span>
                  )}

                  {/* Uploading Overlay */}
                  {item.uploading && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'rgba(0,0,0,0.65)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        fontSize: '0.7rem',
                        fontWeight: 600,
                        zIndex: 4,
                      }}
                    >
                      Uploading...
                    </div>
                  )}

                  {/* Error Overlay */}
                  {item.error && (
                    <div
                      style={{
                        position: 'absolute',
                        inset: 0,
                        background: 'rgba(220,53,69,0.85)',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        color: '#fff',
                        fontSize: '0.6rem',
                        padding: 2,
                        textAlign: 'center',
                        zIndex: 4,
                      }}
                    >
                      {item.error}
                    </div>
                  )}

                  {/* Remove Button */}
                  <button
                    type="button"
                    onClick={() => handleImageRemove(index)}
                    style={{
                      position: 'absolute',
                      top: 3,
                      right: 3,
                      width: 20,
                      height: 20,
                      fontSize: '0.75rem',
                      background: 'rgba(220,53,69,0.9)',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 3,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      fontWeight: 700,
                      zIndex: 5,
                    }}
                    title="Remove Image"
                  >
                    ×
                  </button>

                  {/* Reorder Buttons */}
                  <div
                    style={{
                      position: 'absolute',
                      bottom: 3,
                      right: 3,
                      display: 'flex',
                      gap: 2,
                      zIndex: 3,
                    }}
                  >
                    {index > 0 && (
                      <button
                        type="button"
                        onClick={() => handleMoveImage(index, index - 1)}
                        style={{
                          background: 'rgba(0,0,0,0.65)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 3,
                          padding: '1px 4px',
                          fontSize: '0.65rem',
                          cursor: 'pointer',
                        }}
                        title="Move Left"
                      >
                        ←
                      </button>
                    )}
                    {index < images.length - 1 && (
                      <button
                        type="button"
                        onClick={() => handleMoveImage(index, index + 1)}
                        style={{
                          background: 'rgba(0,0,0,0.65)',
                          color: '#fff',
                          border: 'none',
                          borderRadius: 3,
                          padding: '1px 4px',
                          fontSize: '0.65rem',
                          cursor: 'pointer',
                        }}
                        title="Move Right"
                      >
                        →
                      </button>
                    )}
                  </div>
                </div>
              ))}

              {/* Add Image Button */}
              {images.length < 8 && (
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  style={{
                    width: 96,
                    height: 96,
                    border: '2px dashed var(--color-border)',
                    borderRadius: 6,
                    background: '#fafafa',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    color: 'var(--color-text-muted)',
                  }}
                  title="Upload image"
                >
                  <span style={{ fontSize: '1.5rem', lineHeight: 1 }}>+</span>
                  <span style={{ fontSize: '0.7rem', fontWeight: 600 }}>Add Image</span>
                </button>
              )}

              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/png,image/webp"
                hidden
                onChange={(e) => {
                  handleImageAdd(e.target.files);
                  e.target.value = '';
                }}
              />
            </div>

            {/* Recommended Size & Limit Note */}
            <p
              style={{
                fontSize: '0.78rem',
                color: '#166534',
                background: '#E8F5EE',
                border: '1px solid #c6e6d4',
                padding: '6px 10px',
                borderRadius: 6,
                margin: '6px 0 0',
                display: 'inline-block',
                fontWeight: 600,
              }}
            >
              Recommended size: 800 × 800 px (1:1 Square) • Max: 15MB per image (JPG, PNG, WebP) • Up to 8 images
            </p>
          </div>

          {error && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-md)', fontSize: '0.9rem' }}>{error}</p>}

          <div style={{ marginBottom: 'var(--space-md)', padding: 'var(--space-md)', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
            <h3 style={{ fontSize: '1rem', fontWeight: 600, marginBottom: 'var(--space-sm)' }}>Price Summary</h3>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>Sum of Products</span>
              <strong>{formatTaka(totalProductPrice)}</strong>
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
              <span>Selling Price</span>
              <strong>{formatTaka(enteredPrice)}</strong>
            </div>
            {isDiscountActive && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, color: 'var(--color-text-muted)' }}>
                <span>Original MRP (Struck-through)</span>
                <span style={{ textDecoration: 'line-through' }}>{formatTaka(computedMRP)}</span>
              </div>
            )}
            {isDiscountActive && (
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4, color: 'var(--color-danger)' }}>
                <span>Discount Applied</span>
                <strong>{computedDiscount}% OFF</strong>
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'space-between', paddingTop: 8, borderTop: '1px solid var(--color-border)', fontSize: '1.1rem', fontWeight: 700 }}>
              <span>Customer Pays</span>
              <span style={{ color: 'var(--color-success)' }}>{formatTaka(enteredPrice)}</span>
            </div>
          </div>

          <button
            onClick={handleSubmit}
            disabled={submitting}
            style={{
              width: '100%',
              padding: '12px',
              background: 'var(--color-success)',
              color: '#fff',
              border: 'none',
              borderRadius: 'var(--radius-md)',
              fontSize: '1rem',
              fontWeight: 600,
              cursor: submitting ? 'not-allowed' : 'pointer',
              opacity: submitting ? 0.7 : 1,
            }}
          >
            {submitting ? (isEditing ? 'Saving...' : 'Creating...') : (isEditing ? 'Save Changes' : 'Create Combo')}
          </button>
        </div>

        {/* Product Selection */}
        <div className="w-full max-w-full min-w-0 box-border bg-white p-4 sm:p-6 rounded-xl shadow-sm border border-gray-200">
          <h2 style={{ fontSize: '1.1rem', marginBottom: 'var(--space-md)' }}>Select Products (Min 2)</h2>

          <div style={{ marginBottom: 'var(--space-md)' }}>
            <input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search products by name, SKU, or category..."
              style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
            />
          </div>

          <div style={{ maxHeight: 400, overflowY: 'auto', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
            {filteredProducts.length === 0 ? (
              <p style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>No products found</p>
            ) : (
              filteredProducts.map((p) => (
                <div
                  key={p.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: 'var(--space-sm) var(--space-md)',
                    borderBottom: '1px solid var(--color-border)',
                    background: isProductSelected(p.id) ? 'rgba(0,123,255,0.05)' : 'transparent',
                  }}
                >
                  {p.images?.[0] && <img src={p.images[0].url} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />}
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ fontWeight: 600, fontSize: '0.9rem', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{p.name}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                      SKU: {p.sku} | {p.category?.name || 'Category'}
                    </div>
                    <div style={{ fontSize: '0.75rem', display: 'flex', gap: 12, marginTop: 2 }}>
                      <span style={{ color: p.stock === 0 ? 'var(--color-danger)' : p.stock <= 5 ? 'var(--color-warning)' : 'var(--color-success)' }}>
                        Stock: {p.stock}
                      </span>
                      <span>{formatTaka(p.finalPrice || p.regularPrice)}</span>
                    </div>
                  </div>
                  {isProductSelected(p.id) ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <button
                        type="button"
                        onClick={() => {
                          const sp = selectedProducts.find((s) => s.productId === p.id);
                          if (sp && sp.quantity > 1) updateQuantity(p.id, sp.quantity - 1);
                        }}
                        style={{ width: 28, height: 28, border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}
                      >
                        −
                      </button>
                      <span style={{ minWidth: 30, textAlign: 'center', fontWeight: 600 }}>
                        {selectedProducts.find((s) => s.productId === p.id)?.quantity ?? 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => updateQuantity(p.id, (selectedProducts.find((s) => s.productId === p.id)?.quantity ?? 1) + 1)}
                        style={{ width: 28, height: 28, border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}
                      >
                        +
                      </button>
                      <button
                        type="button"
                        onClick={() => removeProduct(p.id)}
                        style={{ width: 28, height: 28, border: '1px solid var(--color-danger)', color: 'var(--color-danger)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}
                      >
                        ×
                      </button>
                    </div>
                  ) : (
                    <button
                      type="button"
                      onClick={() => addProduct(p)}
                      style={{ padding: '6px 12px', background: 'var(--color-accent)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontSize: '0.8rem', cursor: 'pointer' }}
                    >
                      Add
                    </button>
                  )}
                </div>
              ))
            )}
          </div>

          {selectedProducts.length > 0 && (
            <div style={{ marginTop: 'var(--space-md)', padding: 'var(--space-md)', background: 'var(--color-surface)', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: 'var(--space-sm)' }}>Selected Products ({selectedProducts.length})</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 200, overflowY: 'auto' }}>
                {selectedProducts.map((sp) => (
                  <div
                    key={sp.productId}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      padding: 'var(--space-xs) 0',
                      borderBottom: '1px solid var(--color-border)',
                    }}
                  >
                    {sp.product.images?.[0] && <img src={sp.product.images[0].url} alt="" style={{ width: 32, height: 32, objectFit: 'cover', borderRadius: 4 }} />}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.85rem', fontWeight: 500, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{sp.product.name}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>
                        {formatTaka(sp.product.finalPrice || sp.product.regularPrice)} × {sp.quantity} = {formatTaka((sp.product.finalPrice || sp.product.regularPrice) * sp.quantity)}
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => removeProduct(sp.productId)}
                      style={{ padding: '2px 8px', fontSize: '0.7rem', background: 'var(--color-danger)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', cursor: 'pointer' }}
                    >
                      Remove
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

export default function CreateComboPage() {
  return (
    <Suspense fallback={<AdminFormSkeleton title="Loading combo details..." />}>
      <ComboFormContent />
    </Suspense>
  );
}
