'use client';

import { useEffect, useState, useRef } from 'react';
import toast from 'react-hot-toast';
import { apiFetch } from '../../lib/api';
import { generateSlug } from '../../lib/slug';
import { checkImageQuality, validateSquareImage } from '../../lib/imageUtils';
import { AdminTableSkeleton } from '../../components/LoadingComponents';

interface Category {
  id: string;
  name: string;
  slug: string;
  status: string;
  imageUrl: string | null;
  parentCategoryId: string | null;
}

export default function AdminCategoriesPage() {
  const [categories, setCategories] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [showCreate, setShowCreate] = useState(false);
  const [form, setForm] = useState({ name: '', slug: '', parentCategoryId: '', imageUrl: '' });
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editForm, setEditForm] = useState({ name: '', slug: '', parentCategoryId: '', imageUrl: '' });
  const [deleteTarget, setDeleteTarget] = useState<Category | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [pageError, setPageError] = useState<string | null>(null);

  const [createImageMeta, setCreateImageMeta] = useState<{ width: number; height: number; lowRes: boolean; verified: boolean } | null>(null);
  const [editImageMeta, setEditImageMeta] = useState<{ width: number; height: number; lowRes: boolean; verified: boolean } | null>(null);
  const [uploadingImage, setUploadingImage] = useState(false);
  const createFileRef = useRef<HTMLInputElement>(null);
  const editFileRef = useRef<HTMLInputElement>(null);

  const fetchCategories = async () => {
    try {
      const res = await apiFetch<{ items: Category[] }>('/api/admin/categories?limit=100');
      setCategories(res.items);
    } catch {} finally { setLoading(false); }
  };

  useEffect(() => { fetchCategories(); }, []);

  const handleNameChange = (name: string, isEdit = false) => {
    if (isEdit) {
      setEditForm((prev) => {
        const auto = generateSlug(prev.name, 'category');
        const shouldUpdate = !prev.slug || prev.slug === auto;
        return {
          ...prev,
          name,
          slug: shouldUpdate ? generateSlug(name, 'category') : prev.slug,
        };
      });
    } else {
      setForm((prev) => {
        const auto = generateSlug(prev.name, 'category');
        const shouldUpdate = !prev.slug || prev.slug === auto;
        return {
          ...prev,
          name,
          slug: shouldUpdate ? generateSlug(name, 'category') : prev.slug,
        };
      });
    }
  };

  const uploadCategoryImage = async (file: File): Promise<string | null> => {
    const check = await validateSquareImage(file, { label: '500 × 500 px', minDimension: 300 });
    if (!check.valid) {
      toast.error(check.error || 'Invalid category image', { id: 'category-image-validation' });
      return null;
    }
    setUploadingImage(true);
    try {
      const formData = new FormData();
      formData.append('file', file);
      const API_BASE = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:5000';
      const res = await fetch(`${API_BASE}/api/admin/media`, {
        method: 'POST',
        credentials: 'include',
        body: formData,
      });
      if (!res.ok) throw new Error('Upload failed');
      const data = await res.json();
      return data.url;
    } catch {
      toast.error('Failed to upload category image', { id: 'category-upload-error' });
      return null;
    } finally {
      setUploadingImage(false);
    }
  };

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      await apiFetch('/api/admin/categories', {
        method: 'POST',
        body: JSON.stringify({
          name: form.name,
          slug: form.slug || undefined,
          imageUrl: form.imageUrl || undefined,
          parentCategoryId: form.parentCategoryId || null,
        }),
      });
      setForm({ name: '', slug: '', parentCategoryId: '', imageUrl: '' });
      setCreateImageMeta(null);
      setShowCreate(false);
      fetchCategories();
      toast.success('Category created successfully');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed to create category'); }
  };

  const handleStatusToggle = async (id: string, currentStatus: string) => {
    try {
      await apiFetch(`/api/admin/categories/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: currentStatus === 'active' ? 'inactive' : 'active' }),
      });
      fetchCategories();
      toast.success('Category status updated');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed to update status'); }
  };

  const handleEdit = (cat: Category) => {
    setEditingId(cat.id);
    setEditForm({
      name: cat.name,
      slug: cat.slug,
      parentCategoryId: cat.parentCategoryId || '',
      imageUrl: cat.imageUrl || '',
    });
    if (cat.imageUrl) {
      checkImageQuality(cat.imageUrl, 400).then((q) => {
        setEditImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
      });
    } else {
      setEditImageMeta(null);
    }
  };

  const handleUpdate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingId) return;
    try {
      await apiFetch(`/api/admin/categories/${editingId}`, {
        method: 'PATCH',
        body: JSON.stringify({
          name: editForm.name,
          slug: editForm.slug || undefined,
          imageUrl: editForm.imageUrl || null,
          parentCategoryId: editForm.parentCategoryId || null,
        }),
      });
      setEditingId(null);
      fetchCategories();
      toast.success('Category updated successfully');
    } catch (err) { toast.error(err instanceof Error ? err.message : 'Failed to update category'); }
  };

  const handleDeleteClick = (cat: Category) => {
    setPageError(null);
    setDeleteTarget(cat);
  };

  const handleDeleteConfirm = async () => {
    if (!deleteTarget) return;
    setDeleting(true);
    setPageError(null);
    try {
      await apiFetch(`/api/admin/categories/${deleteTarget.id}`, { method: 'DELETE' });
      setDeleteTarget(null);
      fetchCategories();
    } catch (err) {
      setPageError(err instanceof Error ? err.message : 'Failed to delete category');
    } finally {
      setDeleting(false);
    }
  };

  const parentCategories = categories.filter((c) => !c.parentCategoryId);

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Categories</h1>
          <div className="w-28 h-9 bg-gray-200/80 rounded animate-pulse" />
        </div>
        <AdminTableSkeleton rows={6} columns={4} />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Categories</h1>
        <button onClick={() => setShowCreate(!showCreate)} style={{ padding: '8px 16px', background: 'var(--color-accent)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600 }}>
          {showCreate ? 'Cancel' : 'Add Category'}
        </button>
      </div>

      {showCreate && (
        <form onSubmit={handleCreate} style={{ background: '#fff', padding: 'var(--space-lg)', borderRadius: 'var(--radius-md)', marginBottom: 'var(--space-lg)', boxShadow: 'var(--shadow-sm)' }}>
          <div className="grid-2" style={{ gap: 'var(--space-md)', marginBottom: 'var(--space-md)' }}>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Name *</label>
              <input value={form.name} onChange={(e) => handleNameChange(e.target.value, false)} required style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }} />
            </div>
            <div>
              <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Slug (English auto-generated)</label>
              <input value={form.slug} onChange={(e) => setForm({ ...form, slug: e.target.value })} placeholder="e.g. organic-honey" style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }} />
            </div>
          </div>
          <div style={{ marginBottom: 'var(--space-md)' }}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Parent Category (leave empty for top-level)</label>
            <select
              value={form.parentCategoryId}
              onChange={(e) => setForm({ ...form, parentCategoryId: e.target.value })}
              style={{ width: '100%', padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
            >
              <option value="">None (Top-level category)</option>
              {parentCategories.map((c) => (
                <option key={c.id} value={c.id}>{c.name}</option>
              ))}
            </select>
          </div>

          <div style={{ marginBottom: 'var(--space-md)' }}>
            <label style={{ display: 'block', marginBottom: 4, fontWeight: 600, fontSize: '0.85rem' }}>Category Image</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <input
                ref={createFileRef}
                type="file"
                accept="image/jpeg,image/png,image/webp"
                style={{ display: 'none' }}
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = await uploadCategoryImage(file);
                  if (url) {
                    setForm((prev) => ({ ...prev, imageUrl: url }));
                    checkImageQuality(url, 400).then((q) => {
                      setCreateImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
                    });
                  }
                  e.target.value = '';
                }}
              />
              <button
                type="button"
                onClick={() => createFileRef.current?.click()}
                disabled={uploadingImage}
                style={{ padding: '8px 16px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', background: '#fff', cursor: uploadingImage ? 'not-allowed' : 'pointer', fontWeight: 600, fontSize: '0.85rem' }}
              >
                {uploadingImage ? 'Uploading...' : 'Upload Image'}
              </button>
              {form.imageUrl && (
                <div style={{ position: 'relative', width: 64, height: 64, borderRadius: 6, overflow: 'hidden', border: '1px solid var(--color-border)', background: '#f5f5f5' }}>
                  <img src={form.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                  {createImageMeta?.verified && (
                    <span
                      style={{ position: 'absolute', bottom: 2, left: 2, background: createImageMeta.lowRes ? '#f59e0b' : '#0E8A44', color: '#fff', fontSize: '0.55rem', padding: '1px 4px', borderRadius: 2, fontWeight: 700 }}
                      title={`Verified: ${createImageMeta.width}×${createImageMeta.height}px`}
                    >
                      {createImageMeta.lowRes ? `⚠` : `✓ ${createImageMeta.width}px`}
                    </span>
                  )}
                  <button type="button" onClick={() => { setForm({ ...form, imageUrl: '' }); setCreateImageMeta(null); }} style={{ position: 'absolute', top: 2, right: 2, background: 'rgba(220,53,69,0.9)', color: '#fff', border: 'none', borderRadius: 2, width: 16, height: 16, cursor: 'pointer', fontSize: '0.65rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                </div>
              )}
            </div>
            <p style={{ fontSize: '0.78rem', color: '#166534', background: '#E8F5EE', border: '1px solid #c6e6d4', padding: '6px 10px', borderRadius: 6, margin: '6px 0 0', display: 'inline-block', fontWeight: 600 }}>
              Recommended size: 500 × 500 px (1:1 Square) • Max: 15MB
            </p>
          </div>

          <button type="submit" style={{ padding: '8px 16px', background: 'var(--color-success)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600 }}>Create Category</button>
        </form>
      )}

      {pageError && (
        <div style={{ background: 'rgba(220,53,69,0.08)', border: '1px solid rgba(220,53,69,0.3)', borderRadius: 'var(--radius-md)', padding: '10px 14px', marginBottom: 'var(--space-lg)', color: 'var(--color-danger)', fontSize: '0.85rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
          <span>{pageError}</span>
          <button onClick={() => setPageError(null)} style={{ background: 'none', border: 'none', color: 'var(--color-danger)', cursor: 'pointer', fontSize: '1rem', padding: '0 4px', fontWeight: 700 }}>×</button>
        </div>
      )}

      <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
        <div className="table-wrap">
        <table style={{ width: '100%', borderCollapse: 'collapse' }}>
          <thead>
            <tr style={{ borderBottom: '2px solid var(--color-border)', textAlign: 'left' }}>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Image</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Name</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Slug</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Parent</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Status</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {categories.map((c) => {
              const parent = c.parentCategoryId ? categories.find((p) => p.id === c.parentCategoryId) : null;
              const isEditing = editingId === c.id;
              if (isEditing) {
                return (
                  <tr key={c.id} style={{ borderBottom: '1px solid var(--color-border)', background: 'var(--color-surface)' }}>
                    <td colSpan={6} style={{ padding: '12px' }}>
                      <form onSubmit={handleUpdate} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                        <div style={{ display: 'flex', gap: 8, alignItems: 'flex-end', flexWrap: 'wrap' }}>
                          <div style={{ flex: 1, minWidth: 140 }}>
                            <label style={{ display: 'block', marginBottom: 2, fontSize: '0.75rem', fontWeight: 600 }}>Name</label>
                            <input value={editForm.name} onChange={(e) => handleNameChange(e.target.value, true)} required style={{ width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem' }} />
                          </div>
                          <div style={{ flex: 1, minWidth: 140 }}>
                            <label style={{ display: 'block', marginBottom: 2, fontSize: '0.75rem', fontWeight: 600 }}>Slug</label>
                            <input value={editForm.slug} onChange={(e) => setEditForm({ ...editForm, slug: e.target.value })} style={{ width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem' }} />
                          </div>
                          <div style={{ flex: 1, minWidth: 140 }}>
                            <label style={{ display: 'block', marginBottom: 2, fontSize: '0.75rem', fontWeight: 600 }}>Parent</label>
                            <select value={editForm.parentCategoryId} onChange={(e) => setEditForm({ ...editForm, parentCategoryId: e.target.value })} style={{ width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem' }}>
                              <option value="">None (Top-level)</option>
                              {parentCategories.filter((p) => p.id !== c.id).map((p) => (
                                <option key={p.id} value={p.id}>{p.name}</option>
                              ))}
                            </select>
                          </div>
                        </div>

                        <div>
                          <label style={{ display: 'block', marginBottom: 2, fontSize: '0.75rem', fontWeight: 600 }}>Category Image</label>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
                            <input
                              ref={editFileRef}
                              type="file"
                              accept="image/jpeg,image/png,image/webp"
                              style={{ display: 'none' }}
                              onChange={async (e) => {
                                const file = e.target.files?.[0];
                                if (!file) return;
                                const url = await uploadCategoryImage(file);
                                if (url) {
                                  setEditForm((prev) => ({ ...prev, imageUrl: url }));
                                  checkImageQuality(url, 400).then((q) => {
                                    setEditImageMeta({ width: q.width, height: q.height, lowRes: q.lowRes, verified: !q.error });
                                  });
                                }
                                e.target.value = '';
                              }}
                            />
                            <button
                              type="button"
                              onClick={() => editFileRef.current?.click()}
                              disabled={uploadingImage}
                              style={{ padding: '6px 12px', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', fontSize: '0.8rem', cursor: uploadingImage ? 'not-allowed' : 'pointer' }}
                            >
                              {uploadingImage ? 'Uploading...' : 'Change Image'}
                            </button>
                            {editForm.imageUrl && (
                              <div style={{ position: 'relative', width: 48, height: 48, borderRadius: 4, overflow: 'hidden', border: '1px solid var(--color-border)', background: '#f5f5f5' }}>
                                <img src={editForm.imageUrl} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                {editImageMeta?.verified && (
                                  <span style={{ position: 'absolute', bottom: 1, left: 1, background: editImageMeta.lowRes ? '#f59e0b' : '#0E8A44', color: '#fff', fontSize: '0.5rem', padding: '1px 3px', borderRadius: 2, fontWeight: 700 }}>✓</span>
                                )}
                                <button type="button" onClick={() => { setEditForm({ ...editForm, imageUrl: '' }); setEditImageMeta(null); }} style={{ position: 'absolute', top: 1, right: 1, background: 'rgba(220,53,69,0.9)', color: '#fff', border: 'none', borderRadius: 2, width: 14, height: 14, cursor: 'pointer', fontSize: '0.6rem', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>×</button>
                              </div>
                            )}
                            <span style={{ fontSize: '0.75rem', color: '#166534', background: '#E8F5EE', padding: '4px 8px', borderRadius: 4, fontWeight: 600 }}>
                              Recommended: 500 × 500 px • Max 15MB
                            </span>
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 6, marginTop: 4 }}>
                          <button type="submit" style={{ padding: '6px 14px', background: 'var(--color-success)', color: '#fff', border: 'none', borderRadius: 4, fontSize: '0.8rem', fontWeight: 600, cursor: 'pointer' }}>Save Changes</button>
                          <button type="button" onClick={() => setEditingId(null)} style={{ padding: '6px 14px', background: '#fff', color: 'var(--color-text)', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.8rem', cursor: 'pointer' }}>Cancel</button>
                        </div>
                      </form>
                    </td>
                  </tr>
                );
              }
              return (
                <tr key={c.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                  <td style={{ padding: '10px 12px', width: 60 }}>
                    {c.imageUrl ? (
                      <img src={c.imageUrl} alt="" style={{ width: 42, height: 42, objectFit: 'cover', borderRadius: 4, border: '1px solid var(--color-border)' }} />
                    ) : (
                      <div style={{ width: 42, height: 42, background: 'var(--color-surface)', borderRadius: 4, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.65rem', color: 'var(--color-text-muted)' }}>No img</div>
                    )}
                  </td>
                  <td style={{ padding: '10px 12px', fontWeight: 600, paddingLeft: c.parentCategoryId ? 28 : 12 }}>
                    {c.name}
                  </td>
                  <td style={{ padding: '10px 12px', color: 'var(--color-text-muted)', fontSize: '0.85rem' }}>{c.slug}</td>
                  <td style={{ padding: '10px 12px', fontSize: '0.85rem', color: 'var(--color-text-muted)' }}>
                    {parent ? parent.name : '—'}
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: '0.75rem', background: c.status === 'active' ? 'rgba(40,167,69,0.1)' : 'rgba(108,117,125,0.1)', color: c.status === 'active' ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                      {c.status}
                    </span>
                  </td>
                  <td style={{ padding: '10px 12px' }}>
                    <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                      <button onClick={() => handleEdit(c)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                        Edit
                      </button>
                      <button onClick={() => handleStatusToggle(c.id, c.status)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                        {c.status === 'active' ? 'Deactivate' : 'Activate'}
                      </button>
                      <button onClick={() => handleDeleteClick(c)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-danger)', borderRadius: 4, background: '#fff', color: 'var(--color-danger)', cursor: 'pointer' }}>
                        Delete
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        </div>
      </div>

      {deleteTarget && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
          <div onClick={() => !deleting && setDeleteTarget(null)} style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.4)' }} />
          <div style={{ position: 'relative', background: '#fff', borderRadius: 'var(--radius-md)', padding: '24px', width: '100%', maxWidth: 420, boxShadow: '0 8px 30px rgba(0,0,0,0.15)', zIndex: 1 }}>
            <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Delete Category</h3>
            <p style={{ margin: '12px 0 0', fontSize: '0.9rem', lineHeight: 1.5, color: 'var(--color-text)' }}>
              Are you sure you want to delete <strong>{deleteTarget.name}</strong>?
            </p>
            <p style={{ margin: '8px 0 0', fontSize: '0.8rem', lineHeight: 1.5, color: 'var(--color-text-muted)' }}>
              Products in this category will be moved to &quot;Uncategorized&quot;. Subcategories will become top-level categories. This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 20 }}>
              <button
                onClick={() => setDeleteTarget(null)}
                disabled={deleting}
                style={{ padding: '8px 16px', fontSize: '0.85rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', background: '#fff', cursor: deleting ? 'not-allowed' : 'pointer', opacity: deleting ? 0.6 : 1 }}
              >
                Cancel
              </button>
              <button
                onClick={handleDeleteConfirm}
                disabled={deleting}
                style={{ padding: '8px 16px', fontSize: '0.85rem', border: 'none', borderRadius: 'var(--radius-sm)', background: 'var(--color-danger)', color: '#fff', fontWeight: 600, cursor: deleting ? 'not-allowed' : 'pointer', opacity: deleting ? 0.7 : 1 }}
              >
                {deleting ? 'Deleting...' : 'Delete'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
