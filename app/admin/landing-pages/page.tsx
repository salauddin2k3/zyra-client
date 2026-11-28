'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { apiFetch } from '../../lib/api';
import ConfirmModal from '../../components/ConfirmModal';
import SafeImage from '../../components/SafeImage';
import { resolveImageUrl } from '../../lib/imageUrl';
import { checkImageQuality } from '../../lib/imageUtils';
import { AdminTableSkeleton } from '../../components/LoadingComponents';

interface Product {
  id: string;
  name: string;
  slug: string;
  finalPrice: number;
  images: { url: string }[];
}

interface LandingPageItem {
  id: string;
  slug: string;
  title: string;
  subtitle: string | null;
  template: string;
  active: boolean;
  isPrewritten: boolean;
  heroImageUrl: string | null;
  metaDescription: string | null;
  impressions: number;
  conversions: number;
  product: Product | null;
  content: Record<string, unknown>;
  createdAt: string;
  publishedAt: string | null;
}

interface ContentSection {
  id: string;
  type: string;
  enabled: boolean;
  sortOrder: number;
  data: Record<string, unknown>;
}

interface HeaderConfig {
  showAnnouncement?: boolean;
  announcementText?: string;
  showHotline?: boolean;
  hotline?: string;
}

interface FooterConfig {
  showGuarantees?: boolean;
  copyrightText?: string;
}

const TEMPLATES = [
  {
    value: 'design_a',
    label: 'Template A: Conversion Showcase',
    badge: 'High-Converting D2C',
    desc: 'Split 2-column hero with soft radial spotlight for transparent cutouts, instant 1-click Order Widget, 4-point trust grid, reviews, and FAQ.',
    accent: 'var(--color-accent)',
  },
  {
    value: 'design_b',
    label: 'Template B: Problem / Solution',
    badge: 'Story & Transformation',
    desc: 'Bold headline typography, stats counter bar, "Ours vs Ordinary" comparison table, 3-step ordering process, and bottom order widget.',
    accent: '#f59e0b',
  },
  {
    value: 'design_c',
    label: 'Template C: Minimalist Luxe',
    badge: 'Dark Obsidian Canvas',
    desc: 'Atmospheric dark background (#090d16), metallic gradient text, luminous product halo glow, and floating glassmorphic checkout card.',
    accent: '#10b981',
  },
] as const;

const SECTION_TYPES = [
  { type: 'hero', label: 'Hero Section' },
  { type: 'benefits', label: 'Benefits' },
  { type: 'features', label: 'Features' },
  { type: 'testimonials', label: 'Testimonials' },
  { type: 'gallery', label: 'Product Gallery' },
  { type: 'cta', label: 'Call to Action' },
  { type: 'faq', label: 'FAQ' },
  { type: 'custom', label: 'Custom HTML' },
];

const emptySections: ContentSection[] = [
  { id: 'sec_hero', type: 'hero', enabled: true, sortOrder: 0, data: { heading: '', subheading: '', text: '' } },
  { id: 'sec_benefits', type: 'benefits', enabled: true, sortOrder: 1, data: { title: 'Why Choose This Product', items: ['100% Genuine Imported Quality', 'Cash on Delivery with Doorstep Verification', 'Fast Express Delivery Across Bangladesh'] } },
  { id: 'sec_features', type: 'features', enabled: true, sortOrder: 2, data: { title: 'Key Features & Specifications', items: ['Premium Grade Construction & Finishing', 'Ergonomic & Elegant Everyday Design', 'Safe & Tested Quality Standards'] } },
  { id: 'sec_testimonials', type: 'testimonials', enabled: true, sortOrder: 3, data: { title: 'What Our Customers Say', items: [{ name: 'Rahim Ahmed', text: 'Received the product within 48 hours in Dhaka. Quality matched the description perfectly!', rating: 5 }] } },
  { id: 'sec_cta', type: 'cta', enabled: true, sortOrder: 4, data: { heading: 'Order Now with Cash on Delivery', text: 'Special limited time pricing. Pay in cash when you receive the product.', buttonText: 'Order Cash on Delivery' } },
  { id: 'sec_faq', type: 'faq', enabled: true, sortOrder: 5, data: { title: 'Frequently Asked Questions', items: ['How fast is delivery?', 'Can I inspect the parcel before paying?', 'What is the return/replacement policy?'] } },
];

const defaultHeaderConfig: HeaderConfig = {
  showAnnouncement: true,
  announcementText: 'Cash on Delivery Available Across Bangladesh 🇧🇩 · 100% Authentic Quality',
  showHotline: true,
  hotline: '+880 1700-000000',
};

const defaultFooterConfig: FooterConfig = {
  showGuarantees: true,
  copyrightText: '© 2026 Zyra Demo Store. All Rights Reserved.',
};

const btnBase: React.CSSProperties = {
  padding: '6px 14px',
  fontSize: '0.8rem',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--color-border)',
  background: '#fff',
  cursor: 'pointer',
  fontWeight: 500,
};

const inputStyle: React.CSSProperties = {
  width: '100%',
  padding: '8px 12px',
  border: '1px solid var(--color-border)',
  borderRadius: 'var(--radius-sm)',
  fontSize: '0.85rem',
};

const labelStyle: React.CSSProperties = {
  display: 'block',
  marginBottom: 4,
  fontWeight: 600,
  fontSize: '0.85rem',
};

export default function AdminLandingPagesPage() {
  const [pages, setPages] = useState<LandingPageItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [products, setProducts] = useState<Product[]>([]);
  const [editingPage, setEditingPage] = useState<LandingPageItem | null>(null);
  const [showCreate, setShowCreate] = useState(false);
  const [pending, setPending] = useState<{ type: string; data?: LandingPageItem } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [imageMeta, setImageMeta] = useState<{ width: number; height: number; lowRes: boolean; verified: boolean } | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  const [form, setForm] = useState({
    title: '',
    slug: '',
    subtitle: '',
    productId: '',
    template: 'design_a' as 'design_a' | 'design_b' | 'design_c',
    heroImageUrl: '',
    metaDescription: '',
    active: false,
  });

  const [headerConfig, setHeaderConfig] = useState<HeaderConfig>(defaultHeaderConfig);
  const [footerConfig, setFooterConfig] = useState<FooterConfig>(defaultFooterConfig);
  const [sections, setSections] = useState<ContentSection[]>(emptySections);
  const [formErrors, setFormErrors] = useState<Record<string, string>>({});
  const [activeTab, setActiveTab] = useState<'basic' | 'content' | 'header_footer' | 'seo'>('basic');

  const fetchPages = async () => {
    try {
      const res = await apiFetch<{ items: LandingPageItem[] }>('/api/admin/landing-pages?limit=100');
      setPages(res.items);
    } catch {
      toast.error('Failed to load landing pages');
    } finally {
      setLoading(false);
    }
  };

  const fetchProducts = async () => {
    try {
      const res = await apiFetch<{ items: Product[] }>('/api/admin/products?limit=200&status=active');
      setProducts(res.items);
    } catch {}
  };

  useEffect(() => {
    fetchPages();
    fetchProducts();
  }, []);

  const resetForm = () => {
    setForm({
      title: '',
      slug: '',
      subtitle: '',
      productId: '',
      template: 'design_a',
      heroImageUrl: '',
      metaDescription: '',
      active: false,
    });
    setImageMeta(null);
    setHeaderConfig(defaultHeaderConfig);
    setFooterConfig(defaultFooterConfig);
    setSections(emptySections);
    setFormErrors({});
    setEditingPage(null);
    setActiveTab('basic');
  };

  const validateForm = useCallback((): boolean => {
    const errs: Record<string, string> = {};
    if (!form.title.trim()) errs.title = 'Title is required';
    if (!form.productId) errs.productId = 'A product must be linked';
    setFormErrors(errs);
    return Object.keys(errs).length === 0;
  }, [form]);

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setUploading(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const res = await fetch(
        `${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000'}/api/admin/landing-page-upload`,
        {
          method: 'POST',
          credentials: 'include',
          body: formData,
        },
      );
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      setForm((f) => ({ ...f, heroImageUrl: data.url }));
      try {
        const q = await checkImageQuality(data.url, 400);
        setImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
      } catch {
        setImageMeta(null);
      }
      toast.success('Hero cutout image uploaded & verified');
    } catch {
      toast.error('Image upload failed');
    } finally {
      setUploading(false);
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  const openEditor = (page?: LandingPageItem) => {
    if (page) {
      setEditingPage(page);
      const pageContent = (page.content as Record<string, unknown>) || {};
      const contentSections = (pageContent?.sections as ContentSection[]) || emptySections;
      const pageHeaderConfig = (pageContent?.headerConfig as HeaderConfig) || defaultHeaderConfig;
      const pageFooterConfig = (pageContent?.footerConfig as FooterConfig) || defaultFooterConfig;

      setForm({
        title: page.title,
        slug: page.slug,
        subtitle: page.subtitle || '',
        productId: page.product?.id || '',
        template: (page.template as 'design_a' | 'design_b' | 'design_c') || 'design_a',
        heroImageUrl: page.heroImageUrl || '',
        metaDescription: page.metaDescription || '',
        active: page.active,
      });
      if (page.heroImageUrl) {
        checkImageQuality(page.heroImageUrl, 400).then((q) => {
          setImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
        });
      } else {
        setImageMeta(null);
      }
      setHeaderConfig(pageHeaderConfig);
      setFooterConfig(pageFooterConfig);
      setSections(contentSections.length > 0 ? contentSections : emptySections);
    } else {
      resetForm();
    }
    setActiveTab('basic');
    setShowCreate(true);
  };

  const handleSubmit = async () => {
    if (!validateForm()) return;
    setProcessing(true);
    try {
      const body = {
        ...form,
        productId: form.productId || null,
        heroImageUrl: form.heroImageUrl || null,
        metaDescription: form.metaDescription || null,
        slug: form.slug || undefined,
        sections,
        content: {
          sections,
          headerConfig,
          footerConfig,
        },
      };

      if (editingPage) {
        await apiFetch(`/api/admin/landing-pages/${editingPage.id}`, { method: 'PATCH', body: JSON.stringify(body) });
        toast.success('Landing page updated successfully');
      } else {
        await apiFetch('/api/admin/landing-pages', { method: 'POST', body: JSON.stringify(body) });
        toast.success('Landing page created successfully');
      }
      setShowCreate(false);
      resetForm();
      fetchPages();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Save failed');
    } finally {
      setProcessing(false);
    }
  };

  const handleDelete = async (page: LandingPageItem) => {
    setPending({ type: 'delete', data: page });
  };

  const handleDuplicate = async (page: LandingPageItem) => {
    try {
      await apiFetch(`/api/admin/landing-pages/${page.id}/duplicate`, { method: 'POST' });
      toast.success('Landing page duplicated');
      fetchPages();
    } catch {
      toast.error('Failed to duplicate');
    }
  };

  const executeAction = async () => {
    if (!pending || processing) return;
    setProcessing(true);
    try {
      if (pending.type === 'delete' && pending.data) {
        await apiFetch(`/api/admin/landing-pages/${pending.data.id}`, { method: 'DELETE' });
        toast.success('Landing page deleted');
        fetchPages();
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Action failed');
    } finally {
      setProcessing(false);
      setPending(null);
    }
  };

  const updateSection = (index: number, data: Record<string, unknown>) => {
    setSections((prev) => prev.map((s, i) => (i === index ? { ...s, data } : s)));
  };

  const toggleSection = (index: number) => {
    setSections((prev) => prev.map((s, i) => (i === index ? { ...s, enabled: !s.enabled } : s)));
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Landing Pages</h1>
          <div className="w-36 h-9 bg-gray-200/80 rounded animate-pulse" />
        </div>
        <AdminTableSkeleton rows={5} columns={5} />
      </div>
    );
  }

  return (
    <div>
      <div
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: 'var(--space-lg)',
          flexWrap: 'wrap',
          gap: 'var(--space-sm)',
        }}
      >
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800 }}>Landing Page System</h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>
            Create conversion-focused product sales pages with custom templates and direct Cash on Delivery checkout.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={() => {
              resetForm();
              setShowCreate(!showCreate);
            }}
            style={{
              padding: '10px 18px',
              background: 'var(--color-accent)',
              color: '#fff',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 700,
              cursor: 'pointer',
            }}
          >
            {showCreate ? 'Close Editor' : '+ Create Landing Page'}
          </button>
        </div>
      </div>

      {showCreate && (
        <div
          style={{
            background: '#fff',
            borderRadius: 'var(--radius-md)',
            boxShadow: 'var(--shadow-sm)',
            marginBottom: 'var(--space-lg)',
            overflow: 'hidden',
            border: '1px solid var(--color-border)',
          }}
        >
          {/* Tabs Navigation */}
          <div style={{ display: 'flex', borderBottom: '2px solid var(--color-border)', background: '#fafafa' }}>
            {[
              { key: 'basic' as const, label: '1. Basic & Template' },
              { key: 'content' as const, label: '2. Content Sections' },
              { key: 'header_footer' as const, label: '3. Header & Footer' },
              { key: 'seo' as const, label: '4. SEO & Meta' },
            ].map((tab) => (
              <button
                key={tab.key}
                onClick={() => setActiveTab(tab.key)}
                style={{
                  flex: 1,
                  padding: '12px 14px',
                  border: 'none',
                  background: activeTab === tab.key ? '#fff' : 'transparent',
                  fontWeight: 700,
                  fontSize: '0.85rem',
                  cursor: 'pointer',
                  borderBottom: activeTab === tab.key ? '2px solid var(--color-accent)' : '2px solid transparent',
                  color: activeTab === tab.key ? 'var(--color-accent)' : 'var(--color-text)',
                }}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <div style={{ padding: 'var(--space-lg)' }}>
            {/* ── Basic Info & Template Tab ── */}
            {activeTab === 'basic' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                {/* Visual Template Selector */}
                <div>
                  <label style={{ ...labelStyle, fontSize: '0.9rem', marginBottom: 8 }}>Select Conversion Template *</label>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(280px, 1fr))', gap: 14 }}>
                    {TEMPLATES.map((t) => {
                      const isSelected = form.template === t.value;
                      return (
                        <div
                          key={t.value}
                          onClick={() => setForm({ ...form, template: t.value })}
                          style={{
                            border: isSelected ? '2px solid var(--color-accent)' : '1px solid var(--color-border)',
                            borderRadius: 'var(--radius-md)',
                            padding: 16,
                            cursor: 'pointer',
                            background: isSelected ? 'rgba(37,99,235,0.03)' : '#ffffff',
                            position: 'relative',
                            transition: 'all 0.15s ease',
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                            <span style={{ fontWeight: 800, fontSize: '0.95rem', color: isSelected ? 'var(--color-accent)' : 'inherit' }}>
                              {t.label}
                            </span>
                            <span
                              style={{
                                fontSize: '0.7rem',
                                padding: '2px 8px',
                                borderRadius: 9999,
                                background: isSelected ? 'var(--color-accent)' : '#f1f5f9',
                                color: isSelected ? '#ffffff' : '#475569',
                                fontWeight: 700,
                              }}
                            >
                              {t.badge}
                            </span>
                          </div>
                          <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', lineHeight: 1.45, margin: 0 }}>
                            {t.desc}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>

                <div className="grid-2" style={{ gap: 'var(--space-md)' }}>
                  <div>
                    <label style={labelStyle}>Headline / Title *</label>
                    <input
                      value={form.title}
                      onChange={(e) => setForm({ ...form, title: e.target.value })}
                      style={{ ...inputStyle, borderColor: formErrors.title ? 'var(--color-danger)' : 'var(--color-border)' }}
                      placeholder="e.g. Premium Wireless Earbuds with ANC"
                    />
                    {formErrors.title && <span style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}>{formErrors.title}</span>}
                  </div>
                  <div>
                    <label style={labelStyle}>URL Slug</label>
                    <input
                      value={form.slug}
                      onChange={(e) => setForm({ ...form, slug: e.target.value })}
                      style={inputStyle}
                      placeholder="leave empty to auto-generate from title"
                    />
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelStyle}>Supporting Subheadline</label>
                    <input
                      value={form.subtitle}
                      onChange={(e) => setForm({ ...form, subtitle: e.target.value })}
                      style={inputStyle}
                      placeholder="Crystal-clear acoustics and all-day comfort with active noise cancellation."
                    />
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelStyle}>Linked Product (For pricing, variants, and order completion) *</label>
                    <select
                      value={form.productId}
                      onChange={(e) => setForm({ ...form, productId: e.target.value })}
                      style={{ ...inputStyle, borderColor: formErrors.productId ? 'var(--color-danger)' : 'var(--color-border)' }}
                    >
                      <option value="">-- Select a product --</option>
                      {products.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} (৳{Number(p.finalPrice).toFixed(0)})
                        </option>
                      ))}
                    </select>
                    {formErrors.productId && (
                      <span style={{ color: 'var(--color-danger)', fontSize: '0.75rem' }}>{formErrors.productId}</span>
                    )}
                  </div>
                  <div style={{ gridColumn: 'span 2' }}>
                    <label style={labelStyle}>Hero Product Cutout Image (Transparent background PNG/WebP recommended)</label>
                    <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleImageUpload}
                        style={{ display: 'none' }}
                      />
                      <button
                        type="button"
                        onClick={() => fileInputRef.current?.click()}
                        disabled={uploading}
                        style={{ ...btnBase, padding: '8px 16px', fontWeight: 600 }}
                      >
                        {uploading ? 'Uploading...' : '📁 Upload Cutout Image'}
                      </button>
                      {form.heroImageUrl && (
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8, background: '#f8fafc', padding: '4px 10px', borderRadius: 8, border: '1px solid #e2e8f0' }}>
                          <div style={{ position: 'relative', width: 48, height: 48, borderRadius: 6, overflow: 'hidden', background: '#e2e8f0', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
                            <SafeImage src={form.heroImageUrl} alt="Hero preview" style={{ height: 48, width: 48, objectFit: 'contain' }} />
                            {imageMeta?.verified && (
                              <span
                                style={{
                                  position: 'absolute',
                                  bottom: 1,
                                  left: 1,
                                  background: imageMeta.lowRes ? '#f59e0b' : '#0E8A44',
                                  color: '#fff',
                                  fontSize: '0.52rem',
                                  padding: '1px 3px',
                                  borderRadius: 2,
                                  fontWeight: 700,
                                  display: 'flex',
                                  alignItems: 'center',
                                  zIndex: 3,
                                  boxShadow: '0 1px 2px rgba(0,0,0,0.3)',
                                }}
                                title={imageMeta.lowRes ? `Low Resolution: ${imageMeta.width}×${imageMeta.height}px` : `Verified: ${imageMeta.width}×${imageMeta.height}px`}
                              >
                                {imageMeta.lowRes ? `⚠` : `✓`}
                              </span>
                            )}
                          </div>
                          {imageMeta?.verified && (
                            <span style={{ fontSize: '0.75rem', fontWeight: 600, color: imageMeta.lowRes ? '#d97706' : '#15803d' }}>
                              {imageMeta.lowRes ? `⚠ Low Res (${imageMeta.width}×${imageMeta.height}px)` : `✓ Verified (${imageMeta.width}×${imageMeta.height}px)`}
                            </span>
                          )}
                          <button
                            type="button"
                            onClick={() => { setForm({ ...form, heroImageUrl: '' }); setImageMeta(null); }}
                            style={{ ...btnBase, fontSize: '0.75rem', color: 'var(--color-danger)' }}
                          >
                            Remove
                          </button>
                        </div>
                      )}
                    </div>
                    <p style={{ fontSize: '0.78rem', color: '#166534', background: '#E8F5EE', border: '1px solid #c6e6d4', padding: '6px 10px', borderRadius: 6, margin: '8px 0 0', display: 'inline-block', fontWeight: 600 }}>
                      Recommended size: 800 × 800 px (Cutout PNG/WebP) • Max: 15MB
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* ── Content Sections Tab ── */}
            {activeTab === 'content' && (
              <div>
                <h3 style={{ fontSize: '0.95rem', marginBottom: 'var(--space-sm)', fontWeight: 800 }}>Content Sections</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
                  Toggle sections on/off. Each section is designed to guide the customer down the high-converting purchase funnel.
                </p>

                {sections.map((sec, idx) => (
                  <div
                    key={sec.id}
                    style={{
                      border: '1px solid var(--color-border)',
                      borderRadius: 'var(--radius-sm)',
                      marginBottom: 10,
                      overflow: 'hidden',
                    }}
                  >
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '10px 14px',
                        background: sec.enabled ? '#ffffff' : '#f8fafc',
                        borderBottom: sec.enabled ? '1px solid var(--color-border)' : 'none',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() => toggleSection(idx)}
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 6,
                          border: '1px solid var(--color-border)',
                          background: sec.enabled ? 'var(--color-success)' : '#fff',
                          color: '#fff',
                          fontSize: '0.75rem',
                          cursor: 'pointer',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: 800,
                        }}
                      >
                        {sec.enabled ? '✓' : ''}
                      </button>
                      <span style={{ fontWeight: 700, fontSize: '0.85rem', opacity: sec.enabled ? 1 : 0.5 }}>
                        {SECTION_TYPES.find((s) => s.type === sec.type)?.label || sec.type}
                      </span>
                    </div>

                    {sec.enabled && (
                      <div style={{ padding: '14px' }}>
                        {sec.type === 'hero' && (
                          <div className="grid-2" style={{ gap: 10 }}>
                            <div>
                              <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Hero Headline Override</label>
                              <input
                                value={(sec.data.heading as string) || ''}
                                onChange={(e) => updateSection(idx, { ...sec.data, heading: e.target.value })}
                                style={{ ...inputStyle, fontSize: '0.8rem' }}
                                placeholder="Leave blank to use main page title"
                              />
                            </div>
                            <div>
                              <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Hero Subheading Override</label>
                              <input
                                value={(sec.data.subheading as string) || ''}
                                onChange={(e) => updateSection(idx, { ...sec.data, subheading: e.target.value })}
                                style={{ ...inputStyle, fontSize: '0.8rem' }}
                                placeholder="Supporting text"
                              />
                            </div>
                          </div>
                        )}

                        {(sec.type === 'benefits' || sec.type === 'features' || sec.type === 'faq') && (
                          <div>
                            <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Section Title</label>
                            <input
                              value={(sec.data.title as string) || ''}
                              onChange={(e) => updateSection(idx, { ...sec.data, title: e.target.value })}
                              style={{ ...inputStyle, fontSize: '0.8rem', marginBottom: 8 }}
                              placeholder="Section heading"
                            />
                            <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Items (one per line)</label>
                            <textarea
                              value={((sec.data.items as string[]) || []).join('\n')}
                              onChange={(e) =>
                                updateSection(idx, { ...sec.data, items: e.target.value.split('\n').filter(Boolean) })
                              }
                              rows={4}
                              style={{ ...inputStyle, fontSize: '0.8rem', resize: 'vertical' }}
                              placeholder={'Item 1\nItem 2\nItem 3'}
                            />
                          </div>
                        )}

                        {sec.type === 'testimonials' && (
                          <div>
                            <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Section Title</label>
                            <input
                              value={(sec.data.title as string) || ''}
                              onChange={(e) => updateSection(idx, { ...sec.data, title: e.target.value })}
                              style={{ ...inputStyle, fontSize: '0.8rem', marginBottom: 8 }}
                            />
                            <label style={{ ...labelStyle, fontSize: '0.75rem' }}>
                              Testimonials (JSON format: [{`{"name": "...", "text": "...", "rating": 5}`}])
                            </label>
                            <textarea
                              value={JSON.stringify(sec.data.items || [], null, 2)}
                              onChange={(e) => {
                                try {
                                  updateSection(idx, { ...sec.data, items: JSON.parse(e.target.value) });
                                } catch {}
                              }}
                              rows={4}
                              style={{ ...inputStyle, fontSize: '0.8rem', resize: 'vertical', fontFamily: 'monospace' }}
                            />
                          </div>
                        )}

                        {sec.type === 'cta' && (
                          <div className="grid-2" style={{ gap: 10 }}>
                            <div>
                              <label style={{ ...labelStyle, fontSize: '0.75rem' }}>CTA Heading</label>
                              <input
                                value={(sec.data.heading as string) || ''}
                                onChange={(e) => updateSection(idx, { ...sec.data, heading: e.target.value })}
                                style={{ ...inputStyle, fontSize: '0.8rem' }}
                              />
                            </div>
                            <div>
                              <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Button Text</label>
                              <input
                                value={(sec.data.buttonText as string) || ''}
                                onChange={(e) => updateSection(idx, { ...sec.data, buttonText: e.target.value })}
                                style={{ ...inputStyle, fontSize: '0.8rem' }}
                              />
                            </div>
                            <div style={{ gridColumn: 'span 2' }}>
                              <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Supporting Text</label>
                              <textarea
                                value={(sec.data.text as string) || ''}
                                onChange={(e) => updateSection(idx, { ...sec.data, text: e.target.value })}
                                rows={2}
                                style={{ ...inputStyle, fontSize: '0.8rem', resize: 'vertical' }}
                              />
                            </div>
                          </div>
                        )}

                        {sec.type === 'gallery' && (
                          <div>
                            <label style={{ ...labelStyle, fontSize: '0.75rem' }}>
                              Uses product images automatically. Add extra image URLs (one per line):
                            </label>
                            <textarea
                              value={((sec.data.urls as string[]) || []).join('\n')}
                              onChange={(e) =>
                                updateSection(idx, { ...sec.data, urls: e.target.value.split('\n').filter(Boolean) })
                              }
                              rows={3}
                              style={{ ...inputStyle, fontSize: '0.8rem', resize: 'vertical' }}
                              placeholder={'https://example.com/image1.jpg\nhttps://example.com/image2.jpg'}
                            />
                          </div>
                        )}

                        {sec.type === 'custom' && (
                          <div>
                            <label style={{ ...labelStyle, fontSize: '0.75rem' }}>Custom HTML Content</label>
                            <textarea
                              value={(sec.data.html as string) || ''}
                              onChange={(e) => updateSection(idx, { ...sec.data, html: e.target.value })}
                              rows={5}
                              style={{ ...inputStyle, fontSize: '0.8rem', resize: 'vertical', fontFamily: 'monospace' }}
                              placeholder="<p>Your custom HTML here</p>"
                            />
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                ))}
              </div>
            )}

            {/* ── Header & Footer Configuration Tab ── */}
            {activeTab === 'header_footer' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 'var(--space-md)' }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 800 }}>Modular Header & Footer Controls</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                  Configure the top announcement bar, customer service hotline, and trust seals rendered on the landing page.
                </p>

                <div style={{ padding: 16, border: '1px solid var(--color-border)', borderRadius: 12, background: '#fafafa' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: 12 }}>Top Header & Announcement Ribbon</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={headerConfig.showAnnouncement !== false}
                        onChange={(e) => setHeaderConfig({ ...headerConfig, showAnnouncement: e.target.checked })}
                      />
                      Show Top Announcement Ribbon
                    </label>
                    <div>
                      <label style={labelStyle}>Announcement Text</label>
                      <input
                        value={headerConfig.announcementText || ''}
                        onChange={(e) => setHeaderConfig({ ...headerConfig, announcementText: e.target.value })}
                        style={inputStyle}
                        placeholder="Cash on Delivery Available Across Bangladesh 🇧🇩 · 100% Authentic Quality"
                      />
                    </div>
                    <div className="grid-2" style={{ gap: 12 }}>
                      <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer', fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={headerConfig.showHotline !== false}
                          onChange={(e) => setHeaderConfig({ ...headerConfig, showHotline: e.target.checked })}
                        />
                        Show Support Hotline in Header
                      </label>
                      <input
                        value={headerConfig.hotline || ''}
                        onChange={(e) => setHeaderConfig({ ...headerConfig, hotline: e.target.value })}
                        style={inputStyle}
                        placeholder="+880 1700-000000"
                      />
                    </div>
                  </div>
                </div>

                <div style={{ padding: 16, border: '1px solid var(--color-border)', borderRadius: 12, background: '#fafafa' }}>
                  <h4 style={{ fontSize: '0.9rem', fontWeight: 700, marginBottom: 12 }}>Footer Trust Seals & Copyright</h4>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                    <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', cursor: 'pointer', fontWeight: 600 }}>
                      <input
                        type="checkbox"
                        checked={footerConfig.showGuarantees !== false}
                        onChange={(e) => setFooterConfig({ ...footerConfig, showGuarantees: e.target.checked })}
                      />
                      Show 4-Point Guarantee Badges in Footer
                    </label>
                    <div>
                      <label style={labelStyle}>Copyright Notice</label>
                      <input
                        value={footerConfig.copyrightText || ''}
                        onChange={(e) => setFooterConfig({ ...footerConfig, copyrightText: e.target.value })}
                        style={inputStyle}
                        placeholder="© 2026 Zyra Demo Store. All Rights Reserved."
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* ── SEO / Meta Tab ── */}
            {activeTab === 'seo' && (
              <div>
                <h3 style={{ fontSize: '0.95rem', marginBottom: 'var(--space-sm)', fontWeight: 800 }}>SEO & Social Meta</h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
                  Control how this landing page appears on Google search results, Facebook shares, and WhatsApp links.
                </p>
                <div style={{ maxWidth: 640 }}>
                  <div style={{ marginBottom: 'var(--space-md)' }}>
                    <label style={labelStyle}>Meta Description</label>
                    <textarea
                      value={form.metaDescription}
                      onChange={(e) => setForm({ ...form, metaDescription: e.target.value })}
                      rows={3}
                      style={inputStyle}
                      placeholder="Brief, persuasive description for search and social sharing (150-160 chars recommended)"
                      maxLength={500}
                    />
                    <p style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
                      {form.metaDescription.length}/500
                    </p>
                  </div>
                </div>
              </div>
            )}

            <div style={{ display: 'flex', gap: 12, marginTop: 'var(--space-lg)', alignItems: 'center', borderTop: '1px solid var(--color-border)', paddingTop: 16 }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer', fontSize: '0.85rem', fontWeight: 700 }}>
                <input
                  type="checkbox"
                  checked={form.active}
                  onChange={(e) => setForm({ ...form, active: e.target.checked })}
                />
                Publish Landing Page (Live on Storefront)
              </label>

              <div style={{ marginLeft: 'auto', display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  onClick={() => {
                    setPreviewUrl(`/landing/${form.slug || 'preview'}`);
                  }}
                  style={{ ...btnBase, padding: '8px 16px' }}
                >
                  Live Preview
                </button>
                <button
                  type="button"
                  onClick={handleSubmit}
                  disabled={processing}
                  style={{
                    padding: '8px 22px',
                    background: form.active ? 'var(--color-success)' : 'var(--color-accent)',
                    color: '#fff',
                    border: 'none',
                    borderRadius: 'var(--radius-sm)',
                    fontWeight: 700,
                    cursor: processing ? 'not-allowed' : 'pointer',
                  }}
                >
                  {processing ? 'Saving...' : editingPage ? 'Update Landing Page' : form.active ? 'Create & Publish' : 'Save as Draft'}
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Landing Pages Table */}
      <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)', border: '1px solid var(--color-border)' }}>
        <div className="table-wrap">
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--color-border)', textAlign: 'left', background: '#fafafa' }}>
                <th style={{ padding: '12px 14px', fontSize: '0.85rem' }}>Title & Offer</th>
                <th style={{ padding: '12px 14px', fontSize: '0.85rem' }}>URL Path</th>
                <th style={{ padding: '12px 14px', fontSize: '0.85rem' }}>Design Template</th>
                <th style={{ padding: '12px 14px', fontSize: '0.85rem' }}>Linked Product</th>
                <th style={{ padding: '12px 14px', fontSize: '0.85rem' }}>Status</th>
                <th style={{ padding: '12px 14px', fontSize: '0.85rem' }}>Conversions</th>
                <th style={{ padding: '12px 14px', fontSize: '0.85rem' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {pages.length === 0 ? (
                <tr>
                  <td colSpan={7} style={{ padding: 24, textAlign: 'center', color: 'var(--color-text-muted)' }}>
                    No landing pages yet. Click "+ Create Landing Page" to launch one.
                  </td>
                </tr>
              ) : (
                pages.map((p) => (
                  <tr key={p.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                    <td style={{ padding: '12px 14px', fontWeight: 600 }}>
                      {p.title}
                      {p.isPrewritten && (
                        <span
                          style={{
                            display: 'inline-block',
                            marginLeft: 6,
                            padding: '1px 6px',
                            borderRadius: 8,
                            fontSize: '0.65rem',
                            background: 'rgba(111,66,193,0.1)',
                            color: '#6f42c1',
                            fontWeight: 600,
                            verticalAlign: 'middle',
                          }}
                        >
                          Pre-written
                        </span>
                      )}
                    </td>
                    <td style={{ padding: '12px 14px', color: 'var(--color-text-muted)', fontFamily: 'monospace', fontSize: '0.8rem' }}>
                      /lp/{p.slug}
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          padding: '3px 10px',
                          borderRadius: 12,
                          fontSize: '0.75rem',
                          fontWeight: 700,
                          background:
                            p.template === 'design_c'
                              ? 'rgba(16,185,129,0.1)'
                              : p.template === 'design_b'
                              ? 'rgba(245,158,11,0.1)'
                              : 'rgba(37,99,235,0.1)',
                          color:
                            p.template === 'design_c'
                              ? '#059669'
                              : p.template === 'design_b'
                              ? '#d97706'
                              : 'var(--color-accent)',
                        }}
                      >
                        {TEMPLATES.find((t) => t.value === p.template)?.label || p.template}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '0.85rem' }}>{p.product?.name ?? '—'}</td>
                    <td style={{ padding: '12px 14px' }}>
                      <span
                        style={{
                          padding: '3px 8px',
                          borderRadius: 10,
                          fontSize: '0.75rem',
                          fontWeight: 600,
                          background: p.active ? 'rgba(40,167,69,0.1)' : 'rgba(108,117,125,0.1)',
                          color: p.active ? 'var(--color-success)' : 'var(--color-text-muted)',
                        }}
                      >
                        {p.active ? 'Published' : 'Draft'}
                      </span>
                    </td>
                    <td style={{ padding: '12px 14px', fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>
                      <strong>{p.conversions}</strong> orders / {p.impressions} views
                    </td>
                    <td style={{ padding: '12px 14px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button onClick={() => openEditor(p)} style={{ ...btnBase, fontSize: '0.75rem' }}>
                          Edit
                        </button>
                        {p.active && (
                          <a
                            href={`/landing/${p.slug}`}
                            target="_blank"
                            rel="noopener noreferrer"
                            style={{ ...btnBase, fontSize: '0.75rem', textDecoration: 'none' }}
                          >
                            View
                          </a>
                        )}
                        <button onClick={() => handleDuplicate(p)} style={{ ...btnBase, fontSize: '0.75rem' }}>
                          Duplicate
                        </button>
                        <button
                          onClick={() => handleDelete(p)}
                          style={{
                            ...btnBase,
                            fontSize: '0.75rem',
                            border: '1px solid var(--color-danger)',
                            color: 'var(--color-danger)',
                          }}
                        >
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>

      {previewUrl && (
        <div
          style={{ position: 'fixed', inset: 0, zIndex: 500, background: 'rgba(0,0,0,0.5)' }}
          onClick={() => setPreviewUrl(null)}
        >
          <div style={{ position: 'absolute', top: 12, right: 12, zIndex: 501 }}>
            <button
              onClick={() => setPreviewUrl(null)}
              style={{
                padding: '8px 16px',
                background: '#fff',
                border: 'none',
                borderRadius: 6,
                cursor: 'pointer',
                fontWeight: 700,
                boxShadow: '0 4px 12px rgba(0,0,0,0.2)',
              }}
            >
              Close Preview
            </button>
          </div>
          <iframe
            src={previewUrl}
            style={{ width: '100%', height: '100%', border: 'none', background: '#fff' }}
            title="Landing Page Preview"
          />
        </div>
      )}

      {pending && (
        <ConfirmModal
          open
          title="Delete Landing Page?"
          description={`Permanently remove "${pending.data?.title}". This cannot be undone.`}
          confirmLabel="Delete"
          confirmColor="var(--color-danger)"
          loading={processing}
          loadingLabel="Deleting..."
          onConfirm={executeAction}
          onCancel={() => {
            if (!processing) setPending(null);
          }}
          details={[{ label: 'Slug', value: pending.data?.slug ?? '' }]}
        />
      )}
    </div>
  );
}
