'use client';

import { useEffect, useState, useRef, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { apiFetch } from '../../lib/api';
import { calculateDisplayMRP } from '../../lib/money';
import VariantEditor, { createEmptyVariantState, buildVariantPayloads, type VariantState } from '../../components/VariantEditor';
import { prepareFilesForUpload, prepareImageForUpload, checkImageQuality, validateSquareImage } from '../../lib/imageUtils';
import SafeImage from '../../components/SafeImage';
import TierPricingEditor, { type TierPrice } from '../../components/TierPricingEditor';
import { generateSlug } from '../../lib/slug';
import { AdminTableSkeleton } from '../../components/LoadingComponents';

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
  lowStockThreshold?: number;
  status: string;
  category: { id: string; name: string };
  images: Array<{ id: string; url: string; sortOrder: number }>;
  tierPricing?: TierPrice[] | null;
  hasCustomDelivery?: boolean;
  customDeliveryCharge?: {
    insideDhaka?: number;
    subDhaka?: number;
    outsideDhaka?: number;
  } | null;
}

interface Category {
  id: string;
  name: string;
  parentCategoryId: string | null;
  subcategories?: Category[];
}

function formatTaka(amount: number): string {
  return `\u09F3${Number(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

function generateProductSKU(): string {
  const ts = Date.now().toString(36).toUpperCase().slice(-5);
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `HM-${ts}-${rand}`;
}

const emptyForm = {
  name: '',
  sku: '',
  categoryId: '',
  subcategoryId: '',
  shortDescription: '',
  fullDescription: '',
  regularPrice: '',
  discountPercent: '0',
  stock: '0',
  trackInventory: true,
  lowStockThreshold: '5',
  featuredFlag: false,
  status: 'active' as 'active' | 'inactive',
  hasCustomDelivery: false,
  customInsideDhaka: '60',
  customSubDhaka: '80',
  customOutsideDhaka: '120',
};

interface ImageItem {
  file?: File;
  preview: string;
  serverId?: string;
  serverUrl?: string;
  uploading?: boolean;
  error?: string;
  sortOrder: number;
  width?: number;
  height?: number;
  verified?: boolean;
  lowRes?: boolean;
}

export default function AdminProductsPage() {
  const router = useRouter();
  const [products, setProducts] = useState<Product[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [mode, setMode] = useState<'list' | 'create' | 'edit'>('list');
  const [editingId, setEditingId] = useState<string | null>(null);
  const [form, setForm] = useState(emptyForm);
  const [images, setImages] = useState<ImageItem[]>([]);
  const [creating, setCreating] = useState(false);
  const [publishError, setPublishError] = useState('');
  const [variantState, setVariantState] = useState<VariantState>(createEmptyVariantState);
  const [existingVariants, setExistingVariants] = useState<any[]>([]);
  const [tierPricing, setTierPricing] = useState<TierPrice[]>([]);
  const [newSubcategoryName, setNewSubcategoryName] = useState('');
  const [creatingSubcategory, setCreatingSubcategory] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const editorRef = useRef<HTMLDivElement>(null);
  const editorInitializedRef = useRef(false);

  const fetchProducts = async () => {
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (search) params.set('search', search);
      if (categoryFilter) params.set('categoryId', categoryFilter);
      const res = await apiFetch<{ items: Product[] }>(`/api/admin/products?${params}`);
      setProducts(res.items);
    } catch {} finally { setLoading(false); }
  };

  const fetchCategories = async () => {
    try {
      const res = await apiFetch<{ items: Category[] }>('/api/admin/categories?limit=100');
      setCategories(res.items);
    } catch {}
  };

  useEffect(() => { fetchProducts(); }, [search, categoryFilter]);
  useEffect(() => { fetchCategories(); }, []);

  const editorInitedForRef = useRef<{ mode: string; id: string | null }>({ mode: '', id: null });
  useEffect(() => {
    const el = editorRef.current;
    if (!el) return;
    const key = `${mode}:${editingId ?? ''}`;
    if (editorInitedForRef.current.mode === key) return;
    editorInitedForRef.current = { mode, id: editingId };
    if (mode === 'create') {
      el.innerHTML = '';
      setForm((prev) => (prev.sku ? prev : { ...prev, sku: generateProductSKU() }));
    } else if (mode === 'edit') {
      el.innerHTML = form.fullDescription || '';
    }
  }, [mode, editingId]);

  const computedDiscount = parseInt(form.discountPercent) || 0;
  const enteredPrice = parseFloat(form.regularPrice) || 0;
  const computedMRP = calculateDisplayMRP(enteredPrice, computedDiscount);
  const computedFinalPrice = enteredPrice;

  const parentCategories = categories.filter((c) => c.parentCategoryId === null);
  const subcategories = categories.filter((c) => c.parentCategoryId === form.categoryId);

  const handleImageAdd = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setPublishError('');

    const maxSlots = 8 - images.length;
    if (maxSlots <= 0) {
      toast.error('Maximum 8 images allowed per product', { id: 'product-images-limit' });
      return;
    }

    const rawArray = Array.from(files).slice(0, maxSlots);
    const validFiles: File[] = [];

    for (const file of rawArray) {
      const check = await validateSquareImage(file, { label: '800 × 800 px', minDimension: 400 });
      if (!check.valid) {
        toast.error(check.error || 'Invalid image', { id: 'product-image-validation' });
        setPublishError(check.error || 'Invalid image');
        continue;
      }
      validFiles.push(file);
    }

    if (validFiles.length === 0) return;

    // Show immediate previews for strictly valid square files
    const placeholders: ImageItem[] = validFiles.map((file, i) => ({
      file,
      preview: URL.createObjectURL(file),
      sortOrder: images.length + i,
      uploading: true,
    }));
    setImages((prev) => [...prev, ...placeholders]);

    // Create a synthetic FileList-like container for validFiles
    const dt = new DataTransfer();
    validFiles.forEach((f) => dt.items.add(f));
    const { files: processed, errors } = await prepareFilesForUpload(dt.files);

    if (errors.length > 0) {
      setPublishError(errors.join('\n'));
    }

    setImages((prev) => {
      const updated = [...prev];
      const baseIndex = updated.length - validFiles.length;
      processed.forEach((pf, i) => {
        const idx = baseIndex + i;
        if (idx < updated.length) {
          if (updated[idx].preview) URL.revokeObjectURL(updated[idx].preview);
          const previewUrl = URL.createObjectURL(pf);
          updated[idx] = {
            ...updated[idx],
            file: pf,
            preview: previewUrl,
            uploading: false,
          };
          checkImageQuality(previewUrl, 400).then((q) => {
            setImages((curr) =>
              curr.map((img, ci) =>
                ci === idx
                  ? { ...img, width: q.width, height: q.height, verified: !q.error, lowRes: q.lowRes }
                  : img
              )
            );
          });
        }
      });
      for (let i = processed.length; i < validFiles.length; i++) {
        const idx = baseIndex + i;
        if (idx < updated.length) {
          updated[idx] = { ...updated[idx], uploading: false, error: 'Could not process image' };
        }
      }
      return updated;
    });
  };

  const handleImageRemove = (index: number) => {
    setImages((prev) => {
      const img = prev[index];
      if (img.preview && !img.serverUrl) URL.revokeObjectURL(img.preview);
      return prev.filter((_, i) => i !== index).map((img, i) => ({ ...img, sortOrder: i }));
    });
  };

  const handleImageReorder = (from: number, to: number) => {
    setImages((prev) => {
      const next = [...prev];
      const [moved] = next.splice(from, 1);
      next.splice(to, 0, moved);
      return next.map((img, i) => ({ ...img, sortOrder: i }));
    });
  };

  const handleCreateSubcategory = async () => {
    if (!form.categoryId) { setPublishError('Select a parent category first'); return; }
    if (!newSubcategoryName.trim()) { setPublishError('Subcategory name is required'); return; }
    setCreatingSubcategory(true);
    try {
      const created = await apiFetch<Category>('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({ name: newSubcategoryName.trim(), parentCategoryId: form.categoryId }),
      });
      setCategories((prev) => [...prev, created]);
      setForm((prev) => ({ ...prev, subcategoryId: created.id }));
      setNewSubcategoryName('');
    } catch (err) {
      setPublishError(err instanceof Error ? err.message : 'Failed to create subcategory');
    } finally {
      setCreatingSubcategory(false);
    }
  };

  const uploadImage = async (productId: string, item: ImageItem): Promise<boolean> => {
    if (!item.file) return true;
    setImages((prev) => prev.map((img, i) => i === item.sortOrder ? { ...img, uploading: true, error: undefined } : img));
    try {
      const formData = new FormData();
      formData.append('file', item.file);
      formData.append('productId', productId);
      const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
      const res = await fetch(`${API_BASE}/api/admin/media`, { method: 'POST', credentials: 'include', body: formData });
      if (!res.ok) {
        const body = await res.json().catch(() => null);
        // Backend wraps errors as { error: { code, message } }
        throw new Error(body?.error?.message ?? body?.message ?? `Upload failed (${res.status})`);
      }
      const data = await res.json();
      const q = await checkImageQuality(data.url, 400);
      setImages((prev) =>
        prev.map((img, i) =>
          i === item.sortOrder
            ? {
                ...img,
                serverId: data.id,
                serverUrl: data.url,
                uploading: false,
                width: q.width,
                height: q.height,
                verified: !q.error,
                lowRes: q.lowRes,
              }
            : img
        )
      );
      return true;
    } catch (err) {
      setImages((prev) => prev.map((img, i) => i === item.sortOrder ? { ...img, uploading: false, error: err instanceof Error ? err.message : 'Upload failed' } : img));
      return false;
    }
  };

  const handlePublish = async () => {
    setPublishError('');
    if (!form.name.trim()) { setPublishError('Product name is required'); return; }
    if (!form.sku.trim()) { setPublishError('SKU is required'); return; }
    if (!form.categoryId) { setPublishError('Category is required'); return; }
    if (!form.subcategoryId) { setPublishError('Subcategory is required'); return; }
    if (!form.regularPrice || parseFloat(form.regularPrice) <= 0) { setPublishError('Price must be greater than 0'); return; }

    setCreating(true);
    try {
      const rawVariantsPayload = buildVariantPayloads(form.sku, enteredPrice, variantState);
      const seenVariantSkus = new Set<string>();
      seenVariantSkus.add(form.sku.trim().toLowerCase());
      const variantsPayload = rawVariantsPayload.map((v, i) => {
        const cleanSku = (v.sku || `${form.sku}-V${i + 1}`).replace(/-+$/, '').trim();
        let candidate = cleanSku;
        let suffix = 1;
        while (seenVariantSkus.has(candidate.toLowerCase())) {
          candidate = `${cleanSku}-${suffix++}`;
        }
        seenVariantSkus.add(candidate.toLowerCase());
        return { ...v, sku: candidate };
      });

      const payload: any = {
        name: form.name,
        sku: form.sku,
        slug: generateSlug(form.name, form.sku),
        categoryId: form.subcategoryId,
        shortDescription: form.shortDescription,
        fullDescription: form.fullDescription,
        regularPrice: computedMRP,
        finalPrice: enteredPrice,
        discountEnabled: computedDiscount > 0,
        discountPercent: computedDiscount,
        stock: parseInt(form.stock) || 0,
        trackInventory: form.trackInventory,
        lowStockThreshold: parseInt(form.lowStockThreshold) || 5,
        featuredFlag: form.featuredFlag,
        status: form.status,
        tierPricing: tierPricing.length > 0 ? tierPricing : null,
        hasCustomDelivery: form.hasCustomDelivery,
        customDeliveryCharge: form.hasCustomDelivery ? {
          insideDhaka: parseFloat(form.customInsideDhaka) || 60,
          subDhaka: parseFloat(form.customSubDhaka) || 80,
          outsideDhaka: parseFloat(form.customOutsideDhaka) || 120,
        } : null,
      };

      let productId = mode === 'edit' && editingId ? editingId : null;

      if (mode === 'edit' && editingId) {
        payload.variants = variantsPayload.map((v, i) => {
          const existing = existingVariants.find(ev => ev.sku === v.sku);
          return { ...v, id: existing?.id };
        });
        await apiFetch(`/api/admin/products/${editingId}`, {
          method: 'PATCH',
          body: JSON.stringify(payload),
        });
      } else {
        payload.variants = variantsPayload;
        const product = await apiFetch<Product>('/api/admin/products', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        productId = product.id;
      }

      const fileImages = images.filter((img) => img.file && !img.serverUrl);
      if (fileImages.length > 0 && productId) {
        const uploadResults = await Promise.all(fileImages.map((img) => uploadImage(productId!, img)));
        const failedCount = uploadResults.filter((ok) => !ok).length;
        if (failedCount > 0) {
          // Product was saved but some images failed — do not reset or show success.
          setPublishError(
            `Product saved, but ${failedCount} image${failedCount > 1 ? 's' : ''} failed to upload. ` +
              'Check the highlighted images and try re-uploading them.',
          );
          toast.error(
            `Product saved, but ${failedCount} image${failedCount > 1 ? 's' : ''} failed to upload.`,
          );
          setCreating(false);
          return;
        }
      }

      setForm(emptyForm);
      setImages([]);
      setEditingId(null);
      setVariantState(createEmptyVariantState());
      setExistingVariants([]);
      setTierPricing([]);
      setMode('list');
      fetchProducts();
      toast.success(mode === 'edit' ? 'Product updated successfully.' : 'Product added successfully.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : mode === 'edit' ? 'Failed to update product' : 'Failed to create product';
      setPublishError(msg);
      toast.error(msg);
    } finally {
      setCreating(false);
    }
  };

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete "${name}"?\n\nIf this product has orders, it will be deactivated instead.`)) return;
    try {
      const res = await apiFetch<{ deleted: boolean; soft: boolean; message?: string }>(`/api/admin/products/${id}`, { method: 'DELETE' });
      if (res.soft) toast(res.message || 'Product deactivated (referenced by orders)');
      else toast.success('Product deleted.');
      fetchProducts();
    } catch { toast.error('Failed to delete product.'); }
  };

  const handleStatusToggle = async (id: string, currentStatus: string) => {
    try {
      await apiFetch(`/api/admin/products/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: currentStatus === 'active' ? 'inactive' : 'active' }),
      });
      toast.success('Product status updated.');
      fetchProducts();
    } catch { toast.error('Failed to update status.'); }
  };

  const handleStockAdjust = async (id: string, newStock: number) => {
    try {
      await apiFetch(`/api/admin/stock/${id}/stock`, {
        method: 'PATCH',
        body: JSON.stringify({ stock: newStock, reason: 'Admin adjustment' }),
      });
      toast.success('Stock updated.');
      fetchProducts();
    } catch { toast.error('Failed to update stock.'); }
  };

  const handleEdit = async (product: Product) => {
    try {
      const full = await apiFetch<any>(`/api/admin/products/${product.id}`);
      const subId = full.categoryId;
      const subCat = categories.find((c) => c.id === subId);
      const parentId = subCat?.parentCategoryId || '';
      const editSellingPrice = full.discountEnabled && full.finalPrice !== undefined && Number(full.finalPrice) > 0
        ? String(full.finalPrice)
        : String(full.regularPrice);
      setForm({
        name: full.name,
        sku: full.sku,
        categoryId: parentId,
        subcategoryId: subId,
        shortDescription: full.shortDescription || '',
        fullDescription: full.fullDescription || '',
        regularPrice: editSellingPrice,
        discountPercent: String(full.discountPercent || 0),
        stock: String(full.stock),
        trackInventory: full.trackInventory,
        lowStockThreshold: String(full.lowStockThreshold),
        featuredFlag: full.featuredFlag,
        status: full.status,
        hasCustomDelivery: Boolean(full.hasCustomDelivery),
        customInsideDhaka: full.customDeliveryCharge?.insideDhaka !== undefined ? String(full.customDeliveryCharge.insideDhaka) : '60',
        customSubDhaka: full.customDeliveryCharge?.subDhaka !== undefined ? String(full.customDeliveryCharge.subDhaka) : '80',
        customOutsideDhaka: full.customDeliveryCharge?.outsideDhaka !== undefined ? String(full.customDeliveryCharge.outsideDhaka) : '120',
      });
      const loadedImages = (full.images || []).map((img: any, i: number) => ({
        preview: img.url,
        serverId: img.id,
        serverUrl: img.url,
        sortOrder: img.sortOrder ?? i,
        verified: true,
      }));
      setImages(loadedImages);
      loadedImages.forEach((img: any, i: number) => {
        if (img.serverUrl) {
          checkImageQuality(img.serverUrl, 400).then((q) => {
            setImages((curr) =>
              curr.map((ci, cidx) =>
                cidx === i ? { ...ci, width: q.width, height: q.height, verified: !q.error, lowRes: q.lowRes } : ci
              )
            );
          });
        }
      });
      setTierPricing(Array.isArray(full.tierPricing) ? full.tierPricing : []);
      setEditingId(product.id);
      setMode('edit');
      await fetchVariantsIntoEditor(product.id, full.sku, parseFloat(editSellingPrice) || 0);
    } catch { toast.error('Failed to load product for editing'); }
  };

  const fetchVariantsIntoEditor = async (productId: string, baseSku: string, basePrice: number) => {
    try {
      const res = await apiFetch<{ items: any[] }>(`/api/admin/products/${productId}/variants`);
      const existingVariantsList = res.items || [];
      setExistingVariants(existingVariantsList);

      const knownSizeKeywords = ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'XXXL', '2XL', '3XL', 'FREE SIZE', 'ONE SIZE', 'STANDARD'];
      const isSizeIdentifier = (val: string) => {
        const upper = val.toUpperCase().trim();
        if (knownSizeKeywords.includes(upper)) return true;
        if (/^\d+(\s*(ML|GM|KG|PCS|PC|MM|CM|IN|INCH|OZ))?$/i.test(upper)) return true;
        if (upper.includes('SIZE')) return true;
        return false;
      };

      const sizes: { size: string; stock: number }[] = [];
      const colors: { name: string; sku: string; priceOverride: string; stock: number }[] = [];
      let otherSizeEnabled = false;
      let otherSizeLabel = '';

      for (const v of existingVariantsList) {
        const name: string = v.name || '';
        if (name.includes(' / ')) {
          const [sizePart, colorPart] = name.split(' / ').map((s: string) => s.trim());
          if (sizePart && !sizes.find(s => s.size.toLowerCase() === sizePart.toLowerCase())) {
            sizes.push({ size: sizePart, stock: v.stock || 0 });
          }
          if (colorPart && !colors.find(c => c.name.toLowerCase() === colorPart.toLowerCase())) {
            colors.push({ name: colorPart, sku: '', priceOverride: '', stock: v.stock || 0 });
          }
        } else if (isSizeIdentifier(name)) {
          if (!sizes.find(s => s.size.toLowerCase() === name.toLowerCase())) {
            sizes.push({ size: name, stock: v.stock || 0 });
          }
        } else {
          if (!colors.find(c => c.name.toLowerCase() === name.toLowerCase())) {
            colors.push({ name: name, sku: '', priceOverride: '', stock: v.stock || 0 });
          }
        }
      }

      setVariantState({ sizes, otherSizeEnabled, otherSizeLabel, colors });
    } catch {
      setExistingVariants([]);
      setVariantState(createEmptyVariantState());
    }
  };

  if (mode === 'create' || mode === 'edit') {
    const primaryImage = images.length > 0 ? images[0] : null;
    return (
      <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
          <h1 style={{ fontSize: '1.5rem' }}>{mode === 'edit' ? 'Edit Product' : 'Add Product'}</h1>
          <button onClick={() => { setMode('list'); setForm(emptyForm); setImages([]); setEditingId(null); setVariantState(createEmptyVariantState()); setExistingVariants([]); }} style={{ padding: '8px 16px', background: 'var(--color-text-muted)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)' }}>
            Back to List
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 items-start w-full">
          <div className="w-full min-w-0" style={{ background: '#fff', padding: 'var(--space-lg)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)' }}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 'var(--space-md)' }}>Product Editor</h2>

            <div style={{ marginBottom: 'var(--space-md)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <label style={{ fontWeight: 600, fontSize: '0.85rem' }}>Images ({images.length}/8)</label>
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>First image is Cover</span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, marginBottom: 8, alignItems: 'center' }}>
                {images.map((img, i) => (
                  <div key={i} style={{ position: 'relative', width: 90, height: 90, border: i === 0 ? '2px solid var(--color-accent)' : '1px solid var(--color-border)', borderRadius: 'var(--radius-md, 6px)', overflow: 'hidden', background: '#f5f5f5', boxShadow: 'var(--shadow-sm)' }}>
                    <SafeImage src={img.preview || img.serverUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                    {i === 0 && (
                      <span style={{ position: 'absolute', top: 3, left: 3, background: 'var(--color-accent)', color: '#fff', fontSize: '0.6rem', padding: '1px 5px', borderRadius: 3, fontWeight: 700 }}>Cover</span>
                    )}
                    {img.verified && !img.error && !img.uploading && (
                      <span
                        style={{
                          position: 'absolute',
                          bottom: 3,
                          left: 3,
                          background: img.lowRes ? '#f59e0b' : '#0E8A44',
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
                        title={img.lowRes ? `Low Resolution: ${img.width}×${img.height}px (Recommended: 800×800px)` : `Verified & Ready: ${img.width}×${img.height}px`}
                      >
                        {img.lowRes ? `⚠ ${img.width}×${img.height}` : `✓ ${img.width ? `${img.width}px` : 'Verified'}`}
                      </span>
                    )}
                    {img.uploading && (
                      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.65)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.65rem', gap: 4, padding: 2, textAlign: 'center' }}>
                        <div style={{ width: 14, height: 14, border: '2px solid #fff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }} />
                        <span>Processing...</span>
                      </div>
                    )}
                    {img.error && (
                      <div
                        onClick={() => toast.error(`Upload Error: ${img.error}`)}
                        style={{ position: 'absolute', inset: 0, background: 'rgba(220,53,69,0.88)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', color: '#fff', fontSize: '0.65rem', padding: 4, textAlign: 'center', cursor: 'pointer', fontWeight: 600 }}
                        title={img.error}
                      >
                        <span>Error!</span>
                        <span style={{ fontSize: '0.55rem', opacity: 0.9 }}>Tap info</span>
                      </div>
                    )}
                    <div style={{ position: 'absolute', top: 3, right: 3, display: 'flex', gap: 2 }}>
                      {i > 0 && (
                        <button type="button" onClick={() => handleImageReorder(i, i - 1)} aria-label="Move left" style={{ width: 22, height: 22, fontSize: '0.75rem', background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', borderRadius: 3, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
                          ←
                        </button>
                      )}
                      {i < images.length - 1 && (
                        <button type="button" onClick={() => handleImageReorder(i, i + 1)} aria-label="Move right" style={{ width: 22, height: 22, fontSize: '0.75rem', background: 'rgba(0,0,0,0.6)', color: '#fff', border: 'none', borderRadius: 3, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0 }}>
                          →
                        </button>
                      )}
                    </div>
                    <button type="button" onClick={() => handleImageRemove(i)} aria-label="Remove image" style={{ position: 'absolute', bottom: 3, right: 3, width: 22, height: 22, fontSize: '0.85rem', background: 'rgba(220,53,69,0.9)', color: '#fff', border: 'none', borderRadius: 3, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center', padding: 0, fontWeight: 700 }}>
                      ×
                    </button>
                  </div>
                ))}
                {images.length < 8 && (
                  <button
                    type="button"
                    onClick={() => fileInputRef.current?.click()}
                    style={{ width: 90, height: 90, border: '2px dashed var(--color-border)', borderRadius: 'var(--radius-md, 6px)', background: '#fafafa', cursor: 'pointer', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 4, color: 'var(--color-text-muted)', transition: 'border-color 0.2s', padding: 4 }}
                  >
                    <span style={{ fontSize: '1.4rem', lineHeight: 1 }}>+</span>
                    <span style={{ fontSize: '0.7rem', fontWeight: 600 }}>Add Image</span>
                  </button>
                )}
              </div>
              <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" multiple hidden onChange={(e) => { handleImageAdd(e.target.files); e.target.value = ''; }} />
              <p style={{ fontSize: '0.78rem', color: '#166534', background: '#E8F5EE', border: '1px solid #c6e6d4', padding: '6px 10px', borderRadius: 6, margin: '8px 0 0', display: 'inline-block', fontWeight: 600 }}>
                Recommended size: 800 × 800 px (1:1 Square) • Max: 15MB per image (JPG, PNG, WebP, HEIC) • Up to 8 images
              </p>
            </div>

            <div className="grid-2" style={{ gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Name *</label>
                <input value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>SKU *</label>
                <div style={{ display: 'flex', gap: 6 }}>
                  <input
                    value={form.sku}
                    onChange={(e) => setForm({ ...form, sku: e.target.value })}
                    required
                    placeholder="e.g. PRD-..."
                    style={{ flex: 1, minWidth: 0, padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
                  />
                  <button
                    type="button"
                    onClick={() => setForm((prev) => ({ ...prev, sku: generateProductSKU() }))}
                    style={{
                      padding: '6px 12px',
                      fontSize: '0.8rem',
                      fontWeight: 600,
                      background: '#E8F5EE',
                      color: '#0E8A44',
                      border: '1px solid #c6e6d4',
                      borderRadius: 'var(--radius-sm)',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                    title="Generate unique SKU"
                  >
                    ⚡ Auto SKU
                  </button>
                </div>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Category *</label>
                <select value={form.categoryId} onChange={(e) => setForm({ ...form, categoryId: e.target.value, subcategoryId: '' })} required style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
                  <option value="">Select category</option>
                  {parentCategories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                </select>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Subcategory *</label>
                <select value={form.subcategoryId} onChange={(e) => setForm({ ...form, subcategoryId: e.target.value })} required disabled={!form.categoryId} style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', opacity: form.categoryId ? 1 : 0.5 }}>
                  <option value="">Select subcategory</option>
                  {subcategories.map((c) => (<option key={c.id} value={c.id}>{c.name}</option>))}
                </select>
                {form.categoryId && (
                  <div style={{ display: 'flex', gap: 4, marginTop: 4 }}>
                    <input value={newSubcategoryName} onChange={(e) => setNewSubcategoryName(e.target.value)} placeholder="New subcategory name" onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCreateSubcategory(); } }} style={{ flex: 1, padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.8rem' }} />
                    <button type="button" onClick={handleCreateSubcategory} disabled={creatingSubcategory || !newSubcategoryName.trim()} style={{ padding: '6px 12px', background: 'var(--color-accent)', color: '#fff', border: 'none', borderRadius: 4, fontSize: '0.8rem', cursor: creatingSubcategory || !newSubcategoryName.trim() ? 'not-allowed' : 'pointer', opacity: creatingSubcategory || !newSubcategoryName.trim() ? 0.5 : 1 }}>
                      {creatingSubcategory ? '...' : 'Add'}
                    </button>
                  </div>
                )}
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Selling Price (৳) *</label>
                <input
                  type="number"
                  step="0.01"
                  min="0"
                  value={form.regularPrice}
                  onChange={(e) => setForm({ ...form, regularPrice: e.target.value })}
                  placeholder="e.g. 100"
                  required
                  style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
                />
                <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', display: 'block', marginTop: 3 }}>
                  Final checkout price customer pays
                </span>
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
                <span style={{ fontSize: '0.75rem', color: computedDiscount > 0 ? 'var(--color-accent)' : 'var(--color-text-muted)', display: 'block', marginTop: 3, fontWeight: computedDiscount > 0 ? 600 : 400 }}>
                  {computedDiscount > 0 ? `Calculated MRP: ${formatTaka(computedMRP)}` : 'MRP = Selling Price'}
                </span>
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Stock</label>
                <input type="number" min="0" value={form.stock} onChange={(e) => setForm({ ...form, stock: e.target.value })} style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }} />
              </div>
            </div>

            <div style={{ marginBottom: 'var(--space-md)' }}>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Short Description</label>
              <textarea value={form.shortDescription} onChange={(e) => setForm({ ...form, shortDescription: e.target.value })} rows={2} style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', resize: 'vertical' }} />
            </div>

            <div style={{ marginBottom: 'var(--space-md)' }}>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Full Description</label>
              <div style={{ display: 'flex', gap: 4, marginBottom: 4 }}>
                <button type="button" onClick={() => document.execCommand('bold')} style={{ padding: '4px 8px', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer', fontWeight: 700 }} title="Bold">B</button>
                <button type="button" onClick={() => document.execCommand('italic')} style={{ padding: '4px 8px', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer', fontStyle: 'italic' }} title="Italic">I</button>
                <button type="button" onClick={() => document.execCommand('insertUnorderedList')} style={{ padding: '4px 8px', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer', fontSize: '0.85rem' }} title="Bullet List">• List</button>
                <button type="button" onClick={() => document.execCommand('insertOrderedList')} style={{ padding: '4px 8px', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer', fontSize: '0.85rem' }} title="Numbered List">1. List</button>
                <button type="button" onClick={() => { const url = prompt('Link URL:'); if (url) document.execCommand('createLink', false, url); }} style={{ padding: '4px 8px', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer', fontSize: '0.85rem' }} title="Insert Link">Link</button>
              </div>
              <div
                ref={editorRef}
                contentEditable
                suppressHydrationWarning
                className="desc-editor"
                onInput={(e) => setForm({ ...form, fullDescription: e.currentTarget.innerHTML })}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    const sel = window.getSelection();
                    if (!sel || sel.rangeCount === 0) return;
                    let node: Node | null = sel.anchorNode;
                    while (node && node !== editorRef.current) {
                      if (node instanceof HTMLElement && node.tagName === 'LI') {
                        if (node.textContent?.trim() === '') {
                          e.preventDefault();
                          document.execCommand('outdent');
                          return;
                        }
                        return;
                      }
                      node = node.parentNode;
                    }
                  }
                }}
                style={{ width: '100%', minHeight: 120, padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', outline: 'none', lineHeight: 1.6 }}
              />
            </div>

            <div style={{ display: 'flex', gap: 'var(--space-lg)', marginBottom: 'var(--space-md)' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                <input type="checkbox" checked={form.featuredFlag} onChange={(e) => setForm({ ...form, featuredFlag: e.target.checked })} /> Featured
              </label>
              <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
                <input type="checkbox" checked={form.trackInventory} onChange={(e) => setForm({ ...form, trackInventory: e.target.checked })} /> Track Inventory
              </label>
            </div>

            <TierPricingEditor
              tiers={tierPricing}
              onChange={setTierPricing}
              basePrice={parseFloat(form.regularPrice) || 0}
            />

            <div style={{ marginBottom: 'var(--space-md)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 'var(--space-md)' }}>
              <h3 style={{ fontSize: '0.95rem', fontWeight: 600, marginBottom: 'var(--space-sm)' }}>Variants (Size, Color, etc.)</h3>
              <VariantEditor
                baseSku={form.sku}
                basePrice={parseFloat(form.regularPrice) || 0}
                value={variantState}
                onChange={setVariantState}
              />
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
                  ? 'এই পণ্যের জন্য আলাদা ডেলিভারি চার্জ নির্ধারণ করুন।'
                  : 'আনচেক থাকলে সেন্ট্রাল ডেলিভারি সেটিংসের চার্জ প্রযোজ্য হবে।'}
              </p>

              {form.hasCustomDelivery && (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: 12, marginTop: 12, paddingTop: 12, borderTop: '1px solid #E5E7EB' }}>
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
                      style={{ width: '100%', padding: '7px 10px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}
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
                      style={{ width: '100%', padding: '7px 10px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}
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
                      style={{ width: '100%', padding: '7px 10px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '13px' }}
                    />
                  </div>
                </div>
              )}
            </div>

            {publishError && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-md)', fontSize: '0.9rem' }}>{publishError}</p>}

            <button onClick={handlePublish} disabled={creating} style={{ width: '100%', padding: '12px', background: 'var(--color-success)', color: '#fff', border: 'none', borderRadius: 'var(--radius-md)', fontSize: '1rem', fontWeight: 600, cursor: creating ? 'not-allowed' : 'pointer', opacity: creating ? 0.7 : 1 }}>
              {creating ? (mode === 'edit' ? 'Updating...' : 'Publishing...') : (mode === 'edit' ? 'Update Product' : 'Publish Product')}
            </button>
          </div>

          <div className="w-full min-w-0 lg:sticky lg:top-6" style={{ background: '#fff', padding: 'var(--space-lg)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)', overflow: 'hidden' }}>
            <h2 style={{ fontSize: '1.1rem', marginBottom: 'var(--space-md)' }}>Live Preview</h2>
            <div style={{ border: '1px solid var(--color-border)', borderRadius: 'var(--radius-md)', overflow: 'hidden', width: '100%', minWidth: 0 }}>
              {primaryImage ? (
                <div style={{ width: '100%', aspectRatio: '1', overflow: 'hidden', background: '#F8FAF9', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                  <SafeImage src={primaryImage.preview || primaryImage.serverUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'contain' }} />
                </div>
              ) : (
                <div style={{ width: '100%', aspectRatio: '1', background: '#F8FAF9', display: 'flex', alignItems: 'center', justifyContent: 'center', color: 'var(--color-text-muted)' }}>No image</div>
              )}
              <div style={{ padding: 'var(--space-md)', width: '100%', minWidth: 0, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                {images.length > 1 && (
                  <div style={{ display: 'flex', gap: 4, marginBottom: 8, flexWrap: 'wrap' }}>
                    {images.slice(0, 5).map((img, i) => (
                      <SafeImage key={i} src={img.preview || img.serverUrl} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4, border: i === 0 ? '2px solid var(--color-accent)' : '1px solid var(--color-border)' }} />
                    ))}
                    {images.length > 5 && <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)', alignSelf: 'center' }}>+{images.length - 5}</span>}
                  </div>
                )}
                <h3 style={{ fontSize: '1.1rem', marginBottom: 4, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>{form.name || 'Product Name'}</h3>
                <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginBottom: 8, wordBreak: 'break-word', overflowWrap: 'anywhere' }}>
                  {form.subcategoryId ? categories.find((c) => c.id === form.subcategoryId)?.name || (form.categoryId ? categories.find((c) => c.id === form.categoryId)?.name || 'Category' : 'Category') : form.categoryId ? categories.find((c) => c.id === form.categoryId)?.name || 'Category' : 'Category'}
                </p>
                {form.shortDescription && <p style={{ fontSize: '0.85rem', marginBottom: 8, color: 'var(--color-text-muted)', wordBreak: 'break-word', overflowWrap: 'anywhere', whiteSpace: 'pre-line' }}>{form.shortDescription}</p>}
                {form.fullDescription && (
                  <div className="preview-desc" style={{ fontSize: '0.85rem', marginBottom: 8, lineHeight: 1.6, maxHeight: 200, overflowY: 'auto', wordBreak: 'break-word', overflowWrap: 'anywhere' }} dangerouslySetInnerHTML={{ __html: form.fullDescription }} />
                )}
                <div style={{ marginBottom: 8 }}>
                  {computedDiscount > 0 && <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)', fontSize: '0.85rem', marginRight: 8 }}>{formatTaka(computedMRP)}</span>}
                  <span style={{ fontWeight: 700, fontSize: '1.2rem' }}>{formatTaka(enteredPrice)}</span>
                  {computedDiscount > 0 && <span style={{ marginLeft: 8, padding: '2px 6px', background: 'rgba(220,53,69,0.1)', color: 'var(--color-danger)', borderRadius: 4, fontSize: '0.75rem', fontWeight: 600 }}>{computedDiscount}% OFF</span>}
                </div>
                <p style={{ fontSize: '0.8rem', color: (parseInt(form.stock) || 0) === 0 ? 'var(--color-danger)' : 'var(--color-success)' }}>
                  {(parseInt(form.stock) || 0) === 0 ? 'Out of Stock' : `In Stock: ${form.stock}`}
                </p>
                {form.featuredFlag && <span style={{ display: 'inline-block', marginTop: 8, padding: '2px 8px', background: 'rgba(0,123,255,0.1)', color: '#007bff', borderRadius: 4, fontSize: '0.75rem' }}>Featured</span>}
              </div>
            </div>
          </div>
        </div>
        <style>{`
          .preview-desc, .desc-editor {
            word-break: break-word !important;
            overflow-wrap: anywhere !important;
          }
          .preview-desc ul, .preview-desc ol { margin: 8px 0; padding-left: 24px; }
          .preview-desc ul { list-style-type: disc; }
          .preview-desc ol { list-style-type: decimal; }
          .preview-desc li { margin: 2px 0; }
          .preview-desc p { margin: 4px 0; }
          .desc-editor ul, .desc-editor ol { margin: 8px 0; padding-left: 24px; }
          .desc-editor ul { list-style-type: disc; }
          .desc-editor ol { list-style-type: decimal; }
          .desc-editor li { margin: 2px 0; }
        `}</style>
      </div>
    );
  }

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Products</h1>
          <div className="w-32 h-9 bg-gray-200/80 rounded animate-pulse" />
        </div>
        <AdminTableSkeleton rows={7} columns={6} />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Products</h1>
        <div style={{ display: 'flex', gap: 'var(--space-sm)' }}>
          <button onClick={() => router.push('/admin/combos')} style={{ padding: '8px 16px', background: '#6f42c1', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600 }}>
            Combo List
          </button>
          <button onClick={() => { setForm({ ...emptyForm, sku: generateProductSKU() }); setImages([]); setEditingId(null); setVariantState(createEmptyVariantState()); setExistingVariants([]); setMode('create'); }} style={{ padding: '8px 16px', background: 'var(--color-accent)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600 }}>
            Add Product
          </button>
        </div>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-md)', marginBottom: 'var(--space-lg)', alignItems: 'center' }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search products..." style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', maxWidth: 300, width: '100%' }} />
        <select value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)} style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
          <option value="">All Categories</option>
          {parentCategories.map((c) => (
            <option key={c.id} value={c.id}>{c.name}</option>
          ))}
        </select>
      </div>

      <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
        {/* Mobile Stacked Cards (< lg) */}
        <div className="lg:hidden space-y-3 p-3">
          {products.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">No products found</div>
          ) : (
            products.map((p) => {
              const hasDiscount = p.discountEnabled;
              const finalPrice = p.finalPrice ?? p.regularPrice;
              const isOutOfStock = p.stock === 0;

              return (
                <div
                  key={p.id}
                  className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-sm space-y-3 transition-all duration-150 hover:border-[#0E8A44]/60 hover:bg-[#0E8A44]/[0.04] active:border-[#0E8A44] active:bg-[#0E8A44]/[0.08] active:scale-[0.995]"
                >
                  {/* Top Row: Thumbnail + Title + SKU */}
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 rounded-lg bg-gray-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">
                      {p.images[0] ? (
                        <SafeImage src={p.images[0].url} alt={p.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span className="text-xl">📦</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm text-gray-900 truncate">{p.name}</h3>
                      <p className="text-xs text-gray-500 mt-0.5 truncate">{p.category?.name || 'Uncategorized'}</p>
                      <p className="text-[11px] font-mono text-gray-400 mt-0.5">SKU: {p.sku}</p>
                    </div>
                  </div>

                  {/* Second Row: Price & Stock/Status pills */}
                  <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-gray-100">
                    <div>
                      {hasDiscount && (
                        <div className="flex items-center gap-1.5 text-xs text-gray-400">
                          <span className="line-through">{formatTaka(p.regularPrice)}</span>
                          <span className="text-red-500 font-bold">-{p.discountPercent}%</span>
                        </div>
                      )}
                      <span className="font-extrabold text-base text-[#0E8A44]">
                        {formatTaka(finalPrice)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const val = prompt(`Set stock quantity for "${p.name}":`, String(p.stock));
                          if (val !== null) handleStockAdjust(p.id, parseInt(val) || 0);
                        }}
                        style={{ border: isOutOfStock ? '1px solid #fca5a5' : '1px solid rgba(14, 138, 68, 0.35)' }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border border-solid ${
                          isOutOfStock ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-[#0E8A44]'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isOutOfStock ? 'bg-red-500' : 'bg-[#0E8A44]'}`} />
                        <span>{isOutOfStock ? 'Out of Stock' : `Stock: ${p.stock}`}</span>
                      </button>
                      <span
                        style={{ border: '1px solid #cbd5e1' }}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border border-solid ${
                          p.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {p.status}
                      </span>
                    </div>
                  </div>

                  {/* Third Row: Action Buttons */}
                  <div className="flex items-center gap-1.5 pt-2 border-t border-gray-100 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleEdit(p)}
                      style={{ border: '1px solid #cbd5e1' }}
                      className="flex-1 min-w-[65px] py-1.5 px-2.5 rounded-lg bg-white text-gray-700 text-xs font-semibold border border-solid shadow-sm hover:bg-gray-50 transition-colors text-center"
                    >
                      Edit
                    </button>
                    <label
                      style={{ border: '1px solid #cbd5e1' }}
                      className="flex-1 min-w-[65px] py-1.5 px-2.5 rounded-lg bg-white text-gray-700 text-xs font-semibold border border-solid shadow-sm hover:bg-gray-50 transition-colors text-center cursor-pointer"
                    >
                      Image
                      <input
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                        hidden
                        onChange={async (e) => {
                          const raw = e.target.files?.[0];
                          if (!raw) return;
                          let file: File;
                          try {
                            file = await prepareImageForUpload(raw);
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Could not process image');
                            e.target.value = '';
                            return;
                          }
                          const formData = new FormData();
                          formData.append('file', file);
                          formData.append('productId', p.id);
                          try {
                            const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
                            const res = await fetch(`${API_BASE}/api/admin/media`, { method: 'POST', credentials: 'include', body: formData });
                            if (!res.ok) {
                              const body = await res.json().catch(() => null);
                              throw new Error(body?.error?.message ?? body?.message ?? `Upload failed (${res.status})`);
                            }
                            fetchProducts();
                          } catch (err) {
                            toast.error(err instanceof Error ? err.message : 'Upload failed');
                          }
                          e.target.value = '';
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => handleStatusToggle(p.id, p.status)}
                      style={{ border: '1px solid #cbd5e1' }}
                      className="flex-1 min-w-[80px] py-1.5 px-2.5 rounded-lg bg-white text-gray-700 text-xs font-semibold border border-solid shadow-sm hover:bg-gray-50 transition-colors text-center"
                    >
                      {p.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(p.id, p.name)}
                      style={{ border: '1px solid #fca5a5' }}
                      className="py-1.5 px-3 rounded-lg bg-red-50 text-red-600 text-xs font-semibold border border-solid shadow-sm hover:bg-red-100 transition-colors"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (hidden lg:block) */}
        <div className="hidden lg:block table-wrap">
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid var(--color-border)', textAlign: 'left' }}>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Product</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>SKU</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Price</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Stock</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Status</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {products.length === 0 && (
              <tr><td colSpan={6} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>No products found</td></tr>
            )}
            {products.map((p) => (
              <tr key={p.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                <td style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {p.images[0] && <SafeImage src={p.images[0].url} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{p.name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{p.category.name}</div>
                    </div>
                  </div>
                </td>
                <td style={{ padding: '10px 12px', fontSize: '0.85rem' }}>{p.sku}</td>
                <td style={{ padding: '10px 12px' }}>
                  {p.discountEnabled && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                      <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>{formatTaka(p.regularPrice)}</span>
                      <span style={{ fontSize: '0.7rem', color: 'var(--color-danger)', fontWeight: 600 }}>{p.discountPercent}% OFF</span>
                    </div>
                  )}
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{formatTaka(p.finalPrice ?? p.regularPrice)}</div>
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <button
                    type="button"
                    onClick={() => { const val = prompt(`Set stock quantity for "${p.name}":`, String(p.stock)); if (val !== null) handleStockAdjust(p.id, parseInt(val) || 0); }}
                    style={{
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '3px 8px',
                      borderRadius: 12,
                      border: 'none',
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      background: p.stock === 0 ? '#fee2e2' : p.stock <= (p.lowStockThreshold || 5) ? '#fef3c7' : '#dcfce7',
                      color: p.stock === 0 ? '#991b1b' : p.stock <= (p.lowStockThreshold || 5) ? '#92400e' : '#166534',
                    }}
                    title="Click to update stock quantity"
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: p.stock === 0 ? '#ef4444' : p.stock <= (p.lowStockThreshold || 5) ? '#f59e0b' : '#22c55e' }} />
                    <span>{p.stock === 0 ? 'Out of Stock (0)' : `In Stock: ${p.stock}`}</span>
                  </button>
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: '0.75rem', background: p.status === 'active' ? 'rgba(40,167,69,0.1)' : 'rgba(108,117,125,0.1)', color: p.status === 'active' ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                    {p.status}
                  </span>
                </td>
                <td style={{ padding: '10px 12px', display: 'flex', gap: 6 }}>
                  <button onClick={() => handleEdit(p)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                    Edit
                  </button>
                  <label style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                    Image
                    <input type="file" accept="image/jpeg,image/png,image/webp,image/heic,image/heif" hidden onChange={async (e) => {
                      const raw = e.target.files?.[0];
                      if (!raw) return;
                      let file: File;
                      try {
                        file = await prepareImageForUpload(raw);
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Could not process image');
                        e.target.value = '';
                        return;
                      }
                      const formData = new FormData();
                      formData.append('file', file);
                      formData.append('productId', p.id);
                      try {
                        const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
                        const res = await fetch(`${API_BASE}/api/admin/media`, { method: 'POST', credentials: 'include', body: formData });
                        if (!res.ok) {
                          const body = await res.json().catch(() => null);
                          throw new Error(body?.error?.message ?? body?.message ?? `Upload failed (${res.status})`);
                        }
                        fetchProducts();
                      } catch (err) {
                        toast.error(err instanceof Error ? err.message : 'Upload failed');
                      }
                      e.target.value = '';
                    }} />
                  </label>
                  <button onClick={() => handleStatusToggle(p.id, p.status)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                    {p.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
                  <button onClick={() => handleDelete(p.id, p.name)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-danger)', color: 'var(--color-danger)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                    Delete
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        </div>
      </div>
    </div>
  );
}
