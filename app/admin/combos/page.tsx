'use client';

import { useEffect, useState, useCallback } from 'react';
import { useRouter } from 'next/navigation';
import toast from 'react-hot-toast';
import { apiFetch } from '../../lib/api';
import { AdminTableSkeleton } from '../../components/LoadingComponents';

interface Combo {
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
  products: Array<{ product: { name: string; images: Array<{ url: string }> } }>;
  images: Array<{ url: string }>;
}

function formatTaka(amount: number): string {
  return `\u09F3${Number(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

export default function AdminCombosPage() {
  const router = useRouter();
  const [combos, setCombos] = useState<Combo[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const fetchCombos = useCallback(async () => {
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (search) params.set('search', search);
      if (statusFilter) params.set('status', statusFilter);
      const res = await apiFetch<{ items: Combo[] }>(`/api/admin/combos?${params}`);
      setCombos(res.items);
    } catch {} finally {
      setLoading(false);
    }
  }, [search, statusFilter]);

  useEffect(() => {
    fetchCombos();
  }, [fetchCombos]);

  const handleDelete = async (id: string, name: string) => {
    if (!confirm(`Delete combo "${name}"?`)) return;
    try {
      await apiFetch(`/api/admin/combos/${id}`, { method: 'DELETE' });
      toast.success('Combo deleted.');
      fetchCombos();
    } catch {
      toast.error('Failed to delete combo.');
    }
  };

  const handleStatusToggle = async (id: string, currentStatus: string) => {
    try {
      await apiFetch(`/api/admin/combos/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status: currentStatus === 'active' ? 'inactive' : 'active' }),
      });
      toast.success('Combo status updated.');
      fetchCombos();
    } catch {
      toast.error('Failed to update status.');
    }
  };

  if (loading) {
    return (
      <div className="space-y-4">
        <div className="flex justify-between items-center mb-6">
          <h1 className="text-2xl font-bold text-gray-900">Combos</h1>
          <div className="w-32 h-9 bg-gray-200/80 rounded animate-pulse" />
        </div>
        <AdminTableSkeleton rows={6} columns={5} />
      </div>
    );
  }

  return (
    <div>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-lg)', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        <h1 style={{ fontSize: '1.5rem' }}>Combos</h1>
        <button onClick={() => router.push('/admin/combos/create')} style={{ padding: '8px 16px', background: 'var(--color-accent)', color: '#fff', border: 'none', borderRadius: 'var(--radius-sm)', fontWeight: 600 }}>
          Create Combo
        </button>
      </div>

      <div style={{ display: 'flex', gap: 'var(--space-md)', marginBottom: 'var(--space-lg)', alignItems: 'center' }}>
        <input value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Search combos..." style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', maxWidth: 300, width: '100%' }} />
        <select value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)} style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}>
          <option value="">All Status</option>
          <option value="active">Active</option>
          <option value="inactive">Inactive</option>
        </select>
      </div>

      <div style={{ background: '#fff', borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
        {/* Mobile Stacked Cards (< lg) */}
        <div className="lg:hidden space-y-3 p-3">
          {combos.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">No combos found</div>
          ) : (
            combos.map((c) => {
              const hasDiscount = c.discountEnabled;
              const isOutOfStock = c.stock === 0;

              return (
                <div
                  key={c.id}
                  className="rounded-xl border border-gray-200 bg-white p-3.5 shadow-sm space-y-3"
                >
                  {/* Top Row: Thumbnail + Title + SKU */}
                  <div className="flex items-start gap-3">
                    <div className="w-14 h-14 rounded-lg bg-gray-100 overflow-hidden shrink-0 border border-gray-200 flex items-center justify-center">
                      {c.images[0] ? (
                        <img src={c.images[0].url} alt={c.name} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                      ) : (
                        <span className="text-xl">🎁</span>
                      )}
                    </div>
                    <div className="min-w-0 flex-1">
                      <h3 className="font-bold text-sm text-gray-900 truncate">{c.name}</h3>
                      <p className="text-xs text-gray-500 mt-0.5">{c.products.length} products included</p>
                      <p className="text-[11px] font-mono text-gray-400 mt-0.5">SKU: {c.sku}</p>
                    </div>
                  </div>

                  {/* Second Row: Price & Stock/Status pills */}
                  <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-gray-100">
                    <div>
                      {hasDiscount && (
                        <div className="flex items-center gap-1.5 text-xs text-gray-400">
                          <span className="line-through">{formatTaka(c.regularPrice)}</span>
                        </div>
                      )}
                      <span className="font-extrabold text-base text-[#0E8A44]">
                        {formatTaka(c.finalPrice)}
                      </span>
                    </div>

                    <div className="flex items-center gap-2">
                      <span
                        style={{ border: isOutOfStock ? '1px solid #fca5a5' : '1px solid rgba(14, 138, 68, 0.35)' }}
                        className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold border border-solid ${
                          isOutOfStock ? 'bg-red-50 text-red-700' : 'bg-emerald-50 text-[#0E8A44]'
                        }`}
                      >
                        <span className={`w-1.5 h-1.5 rounded-full ${isOutOfStock ? 'bg-red-500' : 'bg-[#0E8A44]'}`} />
                        <span>{isOutOfStock ? 'Out of Stock' : `Stock: ${c.stock}`}</span>
                      </span>
                      <span
                        style={{ border: '1px solid #cbd5e1' }}
                        className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border border-solid ${
                          c.status === 'active' ? 'bg-emerald-50 text-emerald-700' : 'bg-gray-100 text-gray-600'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                  </div>

                  {/* Third Row: Action Buttons */}
                  <div className="flex items-center gap-2 pt-2 border-t border-gray-100">
                    <button
                      type="button"
                      onClick={() => router.push(`/admin/combos/create?edit=${c.id}`)}
                      style={{ border: '1px solid #0E8A44' }}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-emerald-50 text-[#0E8A44] text-xs font-bold border border-solid shadow-sm hover:bg-emerald-100 transition-colors text-center"
                    >
                      Edit
                    </button>
                    <button
                      type="button"
                      onClick={() => handleStatusToggle(c.id, c.status)}
                      style={{ border: '1px solid #cbd5e1' }}
                      className="flex-1 py-1.5 px-3 rounded-lg bg-white text-gray-700 text-xs font-semibold border border-solid shadow-sm hover:bg-gray-50 transition-colors text-center"
                    >
                      {c.status === 'active' ? 'Deactivate' : 'Activate'}
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDelete(c.id, c.name)}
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
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Combo</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>SKU</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Products</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Price</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Stock</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Status</th>
              <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {combos.length === 0 && (
              <tr><td colSpan={7} style={{ padding: 40, textAlign: 'center', color: 'var(--color-text-muted)' }}>No combos found</td></tr>
            )}
            {combos.map((c) => (
              <tr key={c.id} style={{ borderBottom: '1px solid var(--color-border)' }}>
                <td style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    {c.images[0] && <img src={c.images[0].url} alt="" style={{ width: 40, height: 40, objectFit: 'cover', borderRadius: 4 }} />}
                    <div>
                      <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{c.name}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>{c.products.length} products</div>
                    </div>
                  </div>
                </td>
                <td style={{ padding: '10px 12px', fontSize: '0.85rem' }}>{c.sku}</td>
                <td style={{ padding: '10px 12px', fontSize: '0.8rem' }}>
                  {c.products.slice(0, 3).map((p, i) => (
                    <div key={i} style={{ whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: 200 }}>
                      {p.product.name}
                    </div>
                  ))}
                  {c.products.length > 3 && <span style={{ fontSize: '0.75rem', color: 'var(--color-text-muted)' }}>+{c.products.length - 3} more</span>}
                </td>
                <td style={{ padding: '10px 12px' }}>
                  {c.discountEnabled && <span style={{ textDecoration: 'line-through', color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>{formatTaka(c.regularPrice)}</span>}
                  <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{formatTaka(c.finalPrice)}</div>
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <span
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 6,
                      padding: '3px 8px',
                      borderRadius: 12,
                      fontSize: '0.75rem',
                      fontWeight: 600,
                      background: c.stock === 0 ? '#fee2e2' : c.stock <= 5 ? '#fef3c7' : '#dcfce7',
                      color: c.stock === 0 ? '#991b1b' : c.stock <= 5 ? '#92400e' : '#166534',
                    }}
                  >
                    <span style={{ width: 6, height: 6, borderRadius: '50%', background: c.stock === 0 ? '#ef4444' : c.stock <= 5 ? '#f59e0b' : '#22c55e' }} />
                    <span>{c.stock === 0 ? 'Out of Stock (0)' : `In Stock: ${c.stock}`}</span>
                  </span>
                </td>
                <td style={{ padding: '10px 12px' }}>
                  <span style={{ padding: '2px 8px', borderRadius: 12, fontSize: '0.75rem', background: c.status === 'active' ? 'rgba(40,167,69,0.1)' : 'rgba(108,117,125,0.1)', color: c.status === 'active' ? 'var(--color-success)' : 'var(--color-text-muted)' }}>
                    {c.status}
                  </span>
                </td>
                <td style={{ padding: '10px 12px', display: 'flex', gap: 6 }}>
                  <button onClick={() => router.push(`/admin/combos/create?edit=${c.id}`)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer', fontWeight: 600, color: 'var(--color-accent)' }}>
                    Edit
                  </button>
                  <button onClick={() => handleStatusToggle(c.id, c.status)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
                    {c.status === 'active' ? 'Deactivate' : 'Activate'}
                  </button>
                  <button onClick={() => handleDelete(c.id, c.name)} style={{ padding: '4px 8px', fontSize: '0.8rem', border: '1px solid var(--color-danger)', color: 'var(--color-danger)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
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