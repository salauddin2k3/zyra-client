'use client';

import { useEffect, useState, useRef } from 'react';
import toast from 'react-hot-toast';
import { apiFetch } from '../../lib/api';
import { checkImageQuality, validateHeroImage } from '../../lib/imageUtils';
import { AdminTableSkeleton } from '../../components/LoadingComponents';

const MAX_SLIDES = 10;

interface HeroSlide {
  id: string;
  title: string;
  subtitle: string;
  imageUrl: string | null;
  ctaEnabled: boolean;
  ctaText: string;
  ctaUrl: string;
  sortOrder: number;
  active: boolean;
  showOverlay?: boolean;
  ctaPosition?: 'bottom-left' | 'bottom-right';
  slot?: 'main' | 'top_right' | 'bottom_right';
}

const emptySlide: Omit<HeroSlide, 'id' | 'sortOrder'> = {
  title: '',
  subtitle: '',
  imageUrl: '',
  ctaEnabled: false,
  ctaText: '',
  ctaUrl: '',
  active: true,
  showOverlay: false,
  ctaPosition: 'bottom-left',
  slot: 'main',
};

export default function AdminHeroPage() {
  const [slides, setSlides] = useState<HeroSlide[]>([]);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState<string | null>(null);
  const [form, setForm] = useState(emptySlide);
  const [saving, setSaving] = useState(false);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [imageMeta, setImageMeta] = useState<{ width: number; height: number; lowRes: boolean; verified: boolean } | null>(null);
  const [error, setError] = useState('');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const fetchSlides = async () => {
    try {
      const res = await apiFetch<{ items: HeroSlide[] }>('/api/admin/hero');
      setSlides(res.items);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchSlides(); }, []);

  const atLimit = slides.length >= MAX_SLIDES && !editing;

  const handleSave = async () => {
    setSaving(true);
    setError('');
    try {
      const payload: Record<string, unknown> = {
        title: form.title || '',
        subtitle: form.subtitle || '',
        imageUrl: form.imageUrl || null,
        ctaEnabled: form.ctaEnabled,
        ctaText: form.ctaEnabled ? form.ctaText : null,
        ctaUrl: form.ctaEnabled ? form.ctaUrl : null,
        active: form.active,
        showOverlay: !!form.showOverlay,
        ctaPosition: form.ctaPosition || 'bottom-left',
      };
      if (editing) {
        await apiFetch(`/api/admin/hero/${editing}`, { method: 'PATCH', body: JSON.stringify(payload) });
      } else {
        await apiFetch('/api/admin/hero', { method: 'POST', body: JSON.stringify(payload) });
      }
      setEditing(null);
      setForm(emptySlide);
      fetchSlides();
      toast.success(editing ? 'Slide updated!' : 'Slide created!');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save');
    } finally { setSaving(false); }
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Client-side size validation (15MB limit)
    const MAX_CLIENT_SIZE = 15 * 1024 * 1024;
    if (file.size > MAX_CLIENT_SIZE) {
      const msg = 'File size exceeds 15MB limit. Please upload an image under 15MB.';
      toast.error(msg, { id: 'hero-size-limit' });
      setError(msg);
      e.target.value = '';
      return;
    }

    // Client-side format validation
    if (!file.type.startsWith('image/')) {
      const msg = 'Unsupported file format. Please upload JPG, PNG, or WebP.';
      toast.error(msg, { id: 'hero-format-limit' });
      setError(msg);
      e.target.value = '';
      return;
    }

    // Strict slot-specific aspect ratio and dimension validation
    const slotValidation = await validateHeroImage(file, form.slot || 'main');
    if (!slotValidation.valid) {
      toast.error(slotValidation.error || 'Invalid banner dimensions', { id: 'hero-dimensions-limit' });
      setError(slotValidation.error || 'Invalid banner dimensions');
      e.target.value = '';
      return;
    }

    setUploadingImage(true);
    setError('');
    const formData = new FormData();
    formData.append('file', file);
    try {
      const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
      const res = await fetch(`${API_BASE}/api/admin/hero-upload`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });

      if (!res.ok) {
        const errData = await res.json().catch(() => null);
        const errMsg = errData?.error?.message || errData?.message || `Upload failed (Status ${res.status})`;
        throw new Error(errMsg);
      }

      const data = await res.json();
      setForm((prev) => ({ ...prev, imageUrl: data.url }));
      try {
        const minDim = form.slot === 'main' ? 1000 : 400;
        const q = await checkImageQuality(data.url, minDim);
        setImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
      } catch {
        setImageMeta(null);
      }
      toast.success('Hero banner image uploaded successfully!');
    } catch (err: any) {
      const msg = err?.message || 'Upload failed. Please check the image and try again.';
      toast.error(msg);
      setError(msg);
    } finally {
      setUploadingImage(false);
      e.target.value = '';
    }
  };

  const handleDelete = async (id: string, title: string) => {
    if (!confirm(`Delete slide "${title}"?`)) return;
    try {
      await apiFetch(`/api/admin/hero/${id}`, { method: 'DELETE' });
      fetchSlides();
      toast.success('Slide deleted!');
    } catch { toast.error('Failed to delete'); }
  };

  const handleReorder = async (fromIndex: number, toIndex: number) => {
    if (toIndex < 0 || toIndex >= slides.length) return;
    const newSlides = [...slides];
    const [moved] = newSlides.splice(fromIndex, 1);
    newSlides.splice(toIndex, 0, moved);
    setSlides(newSlides);
    try {
      await apiFetch('/api/admin/hero/reorder', {
        method: 'PUT',
        body: JSON.stringify({ slideIds: newSlides.map((s) => s.id) }),
      });
    } catch { fetchSlides(); }
  };

  const handleToggleActive = async (id: string, current: boolean) => {
    try {
      await apiFetch(`/api/admin/hero/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ active: !current }),
      });
      fetchSlides();
    } catch { toast.error('Failed to update'); }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Hero Slides</h1>
          <div className="w-32 h-9 bg-gray-200/80 rounded animate-pulse" />
        </div>
        <AdminTableSkeleton rows={4} columns={5} />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem' }}>Hero Slides</h1>
          <p style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', marginTop: 4 }}>{slides.length} of {MAX_SLIDES} slides used</p>
        </div>
        <button
          onClick={() => { setEditing(null); setForm(emptySlide); setImageMeta(null); }}
          disabled={atLimit}
          style={{ padding: '8px 16px', background: atLimit ? 'var(--color-text-muted)' : 'var(--color-accent)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600, opacity: atLimit ? 0.5 : 1, cursor: atLimit ? 'not-allowed' : 'pointer' }}
        >
          Add Slide
        </button>
      </div>

      <div style={{ background: '#fff', padding: 'var(--space-lg)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)', marginBottom: 'var(--space-lg)' }}>
        <h2 style={{ fontSize: '1.1rem', marginBottom: 'var(--space-md)' }}>{editing ? 'Edit Slide' : 'New Slide'}</h2>

        <div style={{ marginBottom: 'var(--space-md)' }}>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>
            Slide Placement / Slot *
          </label>
          <select
            value={form.slot || 'main'}
            onChange={(e) => {
              const newSlot = e.target.value as 'main' | 'top_right' | 'bottom_right';
              setForm({ ...form, slot: newSlot });
              if (form.imageUrl) {
                const minDim = newSlot === 'main' ? 1000 : 400;
                checkImageQuality(form.imageUrl, minDim).then((q) => {
                  setImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
                });
              }
            }}
            style={{ width: '100%', maxWidth: 440, padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', background: '#fff', fontSize: '0.88rem', fontWeight: 600 }}
          >
            <option value="main">Main Hero Slider (Left - 1400 × 600 px)</option>
            <option value="top_right">Top-Right Promo Banner (600 × 290 px)</option>
            <option value="bottom_right">Bottom-Right Promo Banner (600 × 290 px)</option>
          </select>
        </div>

        <div className="grid-2" style={{ gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Title (Optional)</label>
            <input value={form.title} onChange={(e) => setForm({ ...form, title: e.target.value })} placeholder="Leave blank for image-only banner" style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }} />
          </div>
          <div>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Subtitle (Optional)</label>
            <input value={form.subtitle} onChange={(e) => setForm({ ...form, subtitle: e.target.value })} placeholder="Optional description text" style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }} />
          </div>
        </div>

        <div style={{ marginBottom: 'var(--space-md)' }}>
          <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Image</label>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={uploadingImage}
              style={{
                padding: '8px 16px',
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                background: '#fff',
                cursor: uploadingImage ? 'not-allowed' : 'pointer',
                opacity: uploadingImage ? 0.6 : 1,
                fontWeight: 600,
                fontSize: '0.85rem',
              }}
            >
              {uploadingImage ? 'Uploading...' : 'Upload Image'}
            </button>
            <span style={{ fontSize: '0.78rem', color: '#166534', background: '#E8F5EE', border: '1px solid #c6e6d4', padding: '6px 10px', borderRadius: 6, fontWeight: 600 }}>
              {form.slot === 'main'
                ? 'Recommended size: 1400 × 600 px (Aspect Ratio 21:9) • Max: 15MB (JPG, PNG, WebP)'
                : 'Recommended size: 600 × 290 px (Aspect Ratio ~2:1) • Max: 15MB (JPG, PNG, WebP)'}
            </span>
            <input ref={fileInputRef} type="file" accept="image/jpeg,image/png,image/webp,image/jpg" hidden onChange={handleImageUpload} />
            {form.imageUrl && (
              <div style={{ display: 'inline-flex', alignItems: 'center', gap: 10 }}>
                <div style={{ position: 'relative', width: 140, height: 60, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--color-border)', background: '#f5f5f5' }}>
                  <img src={form.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  {imageMeta?.verified && (
                    <span
                      style={{
                        position: 'absolute',
                        bottom: 3,
                        left: 3,
                        background: imageMeta.lowRes ? '#f59e0b' : '#0E8A44',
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
                      title={imageMeta.lowRes ? `Low Resolution: ${imageMeta.width}×${imageMeta.height}px` : `Verified & Ready: ${imageMeta.width}×${imageMeta.height}px`}
                    >
                      {imageMeta.lowRes ? `⚠ ${imageMeta.width}×${imageMeta.height}` : `✓ ${imageMeta.width}×${imageMeta.height}px`}
                    </span>
                  )}
                </div>
                <button type="button" onClick={() => { setForm({ ...form, imageUrl: '' }); setImageMeta(null); }} style={{ color: 'var(--color-danger)', background: 'none', border: 'none', cursor: 'pointer', fontSize: '0.85rem' }}>Remove</button>
              </div>
            )}
          </div>
        </div>

        <div style={{ marginBottom: 'var(--space-md)', padding: '12px', background: 'var(--color-surface)', borderRadius: 'var(--radius-sm)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.showOverlay}
              onChange={(e) => setForm({ ...form, showOverlay: e.target.checked })}
              style={{ width: 16, height: 16, accentColor: 'var(--color-accent)' }}
            />
            <span>Show dark overlay shadow behind text</span>
          </label>
          <p style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)', marginLeft: 24, marginTop: 4 }}>
            Unchecked by default. Leave unchecked for crisp, unobstructed pre-designed banners. Enable only if adding plain photos with white text on top.
          </p>
        </div>

        <div style={{ marginBottom: 'var(--space-md)', padding: '12px', background: 'var(--color-surface)', borderRadius: 'var(--radius-sm)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.85rem', fontWeight: 600, cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={form.ctaEnabled}
              onChange={(e) => setForm({ ...form, ctaEnabled: e.target.checked, ctaText: e.target.checked ? form.ctaText : '', ctaUrl: e.target.checked ? form.ctaUrl : '' })}
              style={{ width: 16, height: 16 }}
            />
            Enable CTA Button
          </label>
          {form.ctaEnabled && (
            <div className="grid-2" style={{ gap: 'var(--space-md)', marginTop: 'var(--space-sm)' }}>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Button Text *</label>
                <input value={form.ctaText} onChange={(e) => setForm({ ...form, ctaText: e.target.value })} placeholder="e.g. Shop Now" style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem' }} />
              </div>
              <div>
                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Button URL *</label>
                <input value={form.ctaUrl} onChange={(e) => setForm({ ...form, ctaUrl: e.target.value })} placeholder="https://..." style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem' }} />
              </div>
              <div style={{ gridColumn: 'span 2' }}>
                <label style={{ display: 'block', marginBottom: 4, fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>Button Position</label>
                <select
                  value={form.ctaPosition || 'bottom-left'}
                  onChange={(e) => setForm({ ...form, ctaPosition: e.target.value as 'bottom-left' | 'bottom-right' })}
                  style={{ width: '100%', maxWidth: 280, padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem', background: '#fff' }}
                >
                  <option value="bottom-left">Bottom-Left Corner (Recommended)</option>
                  <option value="bottom-right">Bottom-Right Corner</option>
                </select>
              </div>
            </div>
          )}
        </div>

        <div style={{ marginBottom: 'var(--space-md)' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.85rem' }}>
            <input type="checkbox" checked={form.active} onChange={(e) => setForm({ ...form, active: e.target.checked })} /> Active
          </label>
        </div>

        {error && <p style={{ color: 'var(--color-danger)', marginBottom: 'var(--space-md)', fontSize: '0.9rem' }}>{error}</p>}

        <div style={{ display: 'flex', gap: 8 }}>
          <button
            onClick={handleSave}
            disabled={saving || (!form.imageUrl && !form.title.trim())}
            style={{
              padding: '10px 20px',
              background: 'var(--color-success)',
              color: '#fff',
              border: 'none',
              borderRadius: 'var(--radius-sm)',
              fontWeight: 600,
              opacity: saving || (!form.imageUrl && !form.title.trim()) ? 0.5 : 1,
              cursor: saving || (!form.imageUrl && !form.title.trim()) ? 'not-allowed' : 'pointer'
            }}
          >
            {saving ? 'Saving...' : editing ? 'Update' : 'Create'}
          </button>
          {editing && (
            <button onClick={() => { setEditing(null); setForm(emptySlide); }} style={{ padding: '10px 20px', background: 'var(--color-text-muted)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)' }}>
              Cancel
            </button>
          )}
        </div>
      </div>

      <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
        <div className="table-wrap">
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid var(--color-border)', textAlign: 'left' }}>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>#</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Image</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Slot</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Title</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>CTA</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Status</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {slides.length === 0 && (
              <tr><td colSpan={7} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>No slides yet</td></tr>
            )}
            {slides.map((s, i) => (
              <tr key={s.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                <td style={{ padding: '10px 12px', fontSize: '0.8rem', color: 'var(--color-text-muted)', fontWeight: 600 }}>{i + 1}</td>
                <td style={{ padding: '10px 12px' }}>
                  {s.imageUrl ? (
                    <img src={s.imageUrl} alt="" style={{ width: 80, height: 45, objectFit: 'cover', borderRadius: 4 }} />
                  ) : (
                    <div style={{ width: 80, height: 45, background: 'var(--color-surface)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.7rem', color: 'var(--color-text-muted)' }}>No img</div>
                  )}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <span
                    style={{
                      padding: '3px 8px',
                      borderRadius: 12,
                      fontSize: '0.72rem',
                      fontWeight: 700,
                      background:
                        s.slot === 'top_right'
                          ? '#f3e8ff'
                          : s.slot === 'bottom_right'
                          ? '#ffedd5'
                          : '#e0f2fe',
                      color:
                        s.slot === 'top_right'
                          ? '#6b21a8'
                          : s.slot === 'bottom_right'
                          ? '#c2410c'
                          : '#0369a1',
                    }}
                  >
                    {s.slot === 'top_right'
                      ? 'Top-Right'
                      : s.slot === 'bottom_right'
                      ? 'Bottom-Right'
                      : 'Main Slider'}
                  </span>
                </td>
                <td style={{ padding: '10px 12px' }}>
                  {s.title ? (
                    <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{s.title}</div>
                  ) : (
                    <div style={{ fontSize: '0.85rem', color: 'var(--color-text-muted)', fontStyle: 'italic' }}>— (Image only)</div>
                  )}
                  {s.subtitle && <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{s.subtitle}</div>}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  {s.ctaEnabled ? (
                    <div>
                      <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: '0.75rem', background: 'rgba(40,167,69,0.1)', color: 'var(--color-success)', fontWeight: 600 }}>
                        {s.ctaText || 'CTA'}
                      </span>
                      <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', marginTop: 2 }}>{s.ctaPosition || 'bottom-left'}</div>
                    </div>
                  ) : (
                    <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>—</span>
                  )}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: '0.75rem', background: s.active ? 'rgba(40,167,69,0.1)' : 'rgba(108,117,125,0.1)', color: s.active ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                    {s.active ? 'Active' : 'Hidden'}
                  </span>
                  {s.showOverlay && (
                    <div style={{ fontSize: '0.7rem', color: 'var(--color-text-muted)', marginTop: 2 }}>+ overlay</div>
                  )}
                </td>
                <td style={{ padding: '10px 12px', display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {i > 0 && <button onClick={() => handleReorder(i, i - 1)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>Up</button>}
                  {i < slides.length - 1 && <button onClick={() => handleReorder(i, i + 1)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>Down</button>}
                  <button onClick={() => handleToggleActive(s.id, s.active)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                    {s.active ? 'Hide' : 'Show'}
                  </button>
                  <button
                    onClick={() => {
                      setEditing(s.id);
                      setForm({
                        title: s.title || '',
                        subtitle: s.subtitle || '',
                        imageUrl: s.imageUrl || '',
                        ctaEnabled: s.ctaEnabled,
                        ctaText: s.ctaText || '',
                        ctaUrl: s.ctaUrl || '',
                        active: s.active,
                        showOverlay: !!s.showOverlay,
                        ctaPosition: s.ctaPosition || 'bottom-left',
                        slot: s.slot || 'main',
                      });
                      if (s.imageUrl) {
                        const minDim = s.slot === 'main' ? 1000 : 400;
                        checkImageQuality(s.imageUrl, minDim).then((q) => {
                          setImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
                        });
                      } else {
                        setImageMeta(null);
                      }
                    }}
                    style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-accent)', color: 'var(--color-accent)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}
                  >
                    Edit
                  </button>
                  <button onClick={() => handleDelete(s.id, s.title || 'Untitled Banner')} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-danger)', color: 'var(--color-danger)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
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
