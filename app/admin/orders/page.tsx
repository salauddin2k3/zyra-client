'use client';

import { useEffect, useState, useCallback, useRef } from 'react';
import toast from 'react-hot-toast';
import { apiFetch } from '../../lib/api';
import ConfirmModal from '../../components/ConfirmModal';
import PhoneActions from '../../components/PhoneActions';
import OrderGuardBadge, { type FraudReport } from '../../components/OrderGuardBadge';
import { AdminTableSkeleton } from '../../components/LoadingComponents';

interface OrderItem {
  id: string;
  productName: string;
  quantity: number;
  unitPrice: number;
  discountPercent: number;
  lineTotal: number;
  sku: string;
}

interface OrderHistory {
  toStatus: string;
  createdAt: string;
  actorRole: string | null;
  note: string | null;
}

interface Order {
  id: string;
  orderNumber: string;
  trackingCode: string;
  customerName: string;
  customerPhone: string;
  districtArea: string | null;
  deliveryLocation: string | null;
  deliveryMethod: string | null;
  address: string;
  note: string | null;
  subtotal?: number;
  deliveryCharge?: number;
  total: number;
  status: string;
  paymentStatus: string;
  version: number;
  createdAt: string;
  items: OrderItem[];
  history: OrderHistory[];
  internalNote: string | null;
  consignmentId: string | null;
  steadfastTrackingCode: string | null;
}

function formatTaka(amount: number): string {
  return `৳${Number(amount).toFixed(2).replace(/\B(?=(\d{3})+(?!\d))/g, ',')}`;
}

const STATUS_CONFIG: Record<string, { label: string; bnLabel: string; color: string; bg: string }> = {
  Pending: { label: 'Pending', bnLabel: 'অপেক্ষমাণ', color: '#b45309', bg: '#fef3c7' },
  OnHold: { label: 'On Hold', bnLabel: 'হোল্ড', color: '#c2410c', bg: '#ffedd5' },
  Confirmed: { label: 'Confirmed', bnLabel: 'নিশ্চিত', color: '#0369a1', bg: '#e0f2fe' },
  Shipped: { label: 'Shipped', bnLabel: 'শিপড', color: '#6d28d9', bg: '#ede9fe' },
  Delivered: { label: 'Delivered', bnLabel: 'ডেলিভার্ড', color: '#15803d', bg: '#dcfce7' },
  Cancelled: { label: 'Cancelled', bnLabel: 'বাতিল', color: '#4b5563', bg: '#f3f4f6' },
  Returned: { label: 'Returned', bnLabel: 'রিটার্ন', color: '#b91c1c', bg: '#fee2e2' },
};

const STATUS_ALIAS: Record<string, string> = {
  New: 'Pending',
  Connected: 'Confirmed',
  NotConnected: 'Pending',
  CourierSubmitted: 'Shipped',
  InProgress: 'Shipped',
};

function canonicalStatus(status: string): string {
  return STATUS_ALIAS[status] || status;
}

const CANONICAL_STATUSES = ['Pending', 'OnHold', 'Confirmed', 'Shipped', 'Delivered', 'Cancelled', 'Returned'];

type DateFilter = 'all' | 'today' | 'yesterday' | 'custom';
type SortOption = 'createdAt_desc' | 'createdAt_asc' | 'total_desc' | 'total_asc' | 'status_asc';

const BD_TZ_OFFSET = -360;

function getBDDateParts(): { year: number; month: number; day: number } {
  const now = new Date();
  const utcMs = now.getTime() + now.getTimezoneOffset() * 60_000;
  const bdMs = utcMs - BD_TZ_OFFSET * 60_000;
  const bd = new Date(bdMs);
  return { year: bd.getFullYear(), month: bd.getMonth(), day: bd.getDate() };
}

function getTodayStr(): string {
  const { year, month, day } = getBDDateParts();
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

function getYesterdayStr(): string {
  const { year, month, day } = getBDDateParts();
  const d = new Date(year, month, day - 1);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function addDaysStr(days: number): string {
  const { year, month, day } = getBDDateParts();
  const d = new Date(year, month, day + days);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function extractHoldMeta(internalNote: string | null): { followUpDate: string | null; reason: string | null } {
  if (!internalNote) return { followUpDate: null, reason: null };
  const lines = internalNote.split('\n').map((l) => l.trim()).filter(Boolean);
  const holdLine = lines.find((l) => l.startsWith('[OnHold]')) || null;
  if (!holdLine) {
    return { followUpDate: null, reason: lines[0] || null };
  }
  const dateMatch = holdLine.match(/\[Follow-up:\s*(\d{4}-\d{2}-\d{2})\]/i);
  const followUpDate = dateMatch ? dateMatch[1] : null;
  const reason =
    holdLine
      .replace(/^\[OnHold\]\s*/i, '')
      .replace(/\[Follow-up:\s*[^\]]+\]\s*/i, '')
      .trim() || null;
  return { followUpDate, reason };
}

function generateBarcodeSvg(text: string, width: number, height: number): string {
  let hash = 0;
  for (let i = 0; i < text.length; i++) {
    hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
  }
  const bars: string[] = [];
  const barCount = 40;
  let seed = Math.abs(hash);
  for (let i = 0; i < barCount; i++) {
    seed = (seed * 1103515245 + 12345) & 0x7fffffff;
    const w = (seed % 2) + 1;
    const bw = (w * width) / (barCount * 2);
    const x = (i * width) / barCount;
    bars.push(`<rect x="${x}" y="0" width="${bw}" height="${height}" fill="#000"/>`);
  }
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height + 14}" viewBox="0 0 ${width} ${height + 14}">${bars.join('')}<text x="${width / 2}" y="${height + 12}" text-anchor="middle" font-size="8" font-family="monospace" fill="#000">${text}</text></svg>`;
}

const btnBase: React.CSSProperties = {
  padding: '6px 14px',
  fontSize: '0.8rem',
  borderRadius: 'var(--radius-sm)',
  border: '1px solid var(--color-border)',
  background: '#fff',
  cursor: 'pointer',
  fontWeight: 500,
  transition: 'all 0.15s ease',
};

const btnActive: React.CSSProperties = {
  ...btnBase,
  background: 'var(--color-accent)',
  color: '#fff',
  borderColor: 'var(--color-accent)',
};

function buildExcelContent(filteredOrders: Order[]): string {
  const header = ['Order #', 'Date', 'Customer Name', 'Phone', 'Address', 'District', 'Items', 'Qty', 'Total', 'Status', 'Payment'];
  const rows = filteredOrders.map((o) => [
    o.orderNumber,
    new Date(o.createdAt).toLocaleString(),
    o.customerName,
    o.customerPhone,
    o.address,
    o.districtArea || '',
    o.items.map((i) => i.productName).join('; '),
    o.items.reduce((sum, i) => sum + i.quantity, 0).toString(),
    Number(o.total).toFixed(2),
    canonicalStatus(o.status),
    o.paymentStatus || 'Pending',
  ]);
  return [header, ...rows].map((row) => row.map((cell) => `"${String(cell).replace(/"/g, '""')}"`).join(',')).join('\n');
}

function downloadCsv(filename: string, content: string) {
  const blob = new Blob(['\ufeff' + content], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<Order[]>([]);
  const [initialLoading, setInitialLoading] = useState(true);
  const [filterLoading, setFilterLoading] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [dateFilter, setDateFilter] = useState<DateFilter>('all');
  const [customFrom, setCustomFrom] = useState('');
  const [customTo, setCustomTo] = useState('');
  const [sortBy, setSortBy] = useState<SortOption>('createdAt_desc');
  const [selectedIds, setSelectedIds] = useState<Set<string>>(new Set());
  const [showBulkPrint, setShowBulkPrint] = useState(false);
  const requestIdRef = useRef(0);

  // 350ms Debounce: decouple typing from API calls to protect pool and avoid query spam
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // Status counts for top filter tabs
  const [statusCounts, setStatusCounts] = useState<Record<string, number>>({
    all: 0,
    Pending: 0,
    OnHold: 0,
    Confirmed: 0,
    Shipped: 0,
    Delivered: 0,
    Cancelled: 0,
    Returned: 0,
  });

  // Action states
  const [bulkUpdating, setBulkUpdating] = useState(false);
  const [updatingOrderId, setUpdatingOrderId] = useState<string | null>(null);
  const [fraudReports, setFraudReports] = useState<Record<string, FraudReport>>({});
  const [fraudLoadingMap, setFraudLoadingMap] = useState<Record<string, boolean>>({});

  // Hold Modal state
  const [holdTarget, setHoldTarget] = useState<{
    orderId: string;
    orderNumber: string;
    customerName: string;
    version: number;
  } | null>(null);
  const [holdNote, setHoldNote] = useState('');
  const [holdFollowUpDate, setHoldFollowUpDate] = useState('');
  const [holdError, setHoldError] = useState('');
  const [holdSaving, setHoldSaving] = useState(false);

  // Details modal
  const [selectedOrder, setSelectedOrder] = useState<Order | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState(false);
  const [customerForm, setCustomerForm] = useState({
    customerName: '',
    customerPhone: '',
    districtArea: '',
    address: '',
  });
  const [customerSaving, setCustomerSaving] = useState(false);
  const [customerError, setCustomerError] = useState('');
  const [editItems, setEditItems] = useState<Array<{ id?: string; productName: string; quantity: number; unitPrice: number; lineTotal: number; sku?: string }>>([]);
  const [editDeliveryCharge, setEditDeliveryCharge] = useState<number>(0);
  const [editTotal, setEditTotal] = useState<number>(0);
  const [internalNote, setInternalNote] = useState('');
  const [noteSaving, setNoteSaving] = useState(false);
  const [pendingStatus, setPendingStatus] = useState<{ orderId: string; toStatus: string; version: number } | null>(null);
  const [statusChanging, setStatusChanging] = useState(false);
  const [steadfastLoading, setSteadfastLoading] = useState(false);
  const [bulkSteadfastSending, setBulkSteadfastSending] = useState(false);
  const [syncingCourier, setSyncingCourier] = useState(false);

  const showToast = useCallback((message: string, type: 'success' | 'error' = 'success') => {
    if (type === 'error') {
      toast.error(message);
    } else {
      toast.success(message);
    }
  }, []);

  const fetchCounts = useCallback(async () => {
    try {
      const params = new URLSearchParams({ tzOffset: String(BD_TZ_OFFSET) });
      if (dateFilter === 'today') {
        params.set('from', getTodayStr());
        params.set('to', getTodayStr());
      } else if (dateFilter === 'yesterday') {
        params.set('from', getYesterdayStr());
        params.set('to', getYesterdayStr());
      } else if (dateFilter === 'custom') {
        if (customFrom) params.set('from', customFrom);
        if (customTo) params.set('to', customTo);
      }
      const res = await apiFetch<Record<string, number>>(`/api/admin/orders/counts?${params}`);
      setStatusCounts(res);
    } catch {}
  }, [dateFilter, customFrom, customTo]);

  const fetchOrders = useCallback(async (isFilterChange = false) => {
    const thisRequestId = ++requestIdRef.current;
    const trimmedSearch = debouncedSearch.trim();

    if (isFilterChange || trimmedSearch) {
      setFilterLoading(true);
    }
    try {
      const params = new URLSearchParams({ limit: '100', tzOffset: String(BD_TZ_OFFSET) });

      if (trimmedSearch) {
        // Global search across all statuses and dates
        params.set('search', trimmedSearch);
      } else {
        if (statusFilter) params.set('status', statusFilter);
        if (dateFilter === 'today') {
          params.set('from', getTodayStr());
          params.set('to', getTodayStr());
        } else if (dateFilter === 'yesterday') {
          params.set('from', getYesterdayStr());
          params.set('to', getYesterdayStr());
        } else if (dateFilter === 'custom') {
          if (customFrom) params.set('from', customFrom);
          if (customTo) params.set('to', customTo);
        }
      }

      params.set('sort', sortBy);
      const res = await apiFetch<{ items: Order[] }>(`/api/admin/orders?${params}`);

      // Race condition guard: ignore out-of-order stale responses
      if (thisRequestId !== requestIdRef.current) {
        return;
      }

      setOrders(res.items);
      setSelectedIds(new Set());

      // Fetch Order Guard reports in a single protected batch query
      const phones = Array.from(new Set((res.items || []).map((o) => o.customerPhone).filter(Boolean)));
      if (phones.length > 0) {
        apiFetch<{ reports: Record<string, FraudReport> }>('/api/admin/fraud/batch', {
          method: 'POST',
          body: JSON.stringify({ phones }),
        })
          .then((data) => {
            if (data?.reports) {
              setFraudReports((prev) => ({ ...prev, ...data.reports }));
            }
          })
          .catch(() => {});
      }
    } catch (err) {
      console.error('Failed to fetch orders:', err);
      showToast('অর্ডার লোড করতে সমস্যা হয়েছে', 'error');
    } finally {
      if (thisRequestId === requestIdRef.current) {
        setInitialLoading(false);
        setFilterLoading(false);
      }
    }
  }, [debouncedSearch, statusFilter, dateFilter, customFrom, customTo, sortBy]);

  useEffect(() => {
    fetchOrders(false);
    fetchCounts();
  }, [fetchOrders, fetchCounts]);

  const handleRefreshFraud = useCallback(
    async (phone: string) => {
      if (!phone) return;
      setFraudLoadingMap((prev) => ({ ...prev, [phone]: true }));
      try {
        const res = await apiFetch<FraudReport>(`/api/admin/fraud/check?phone=${encodeURIComponent(phone)}&refresh=true`);
        if (res) {
          setFraudReports((prev) => ({ ...prev, [phone]: res }));
          showToast(`Order Guard: ${res.successRate}% delivery rate for ${phone}`);
        }
      } catch {
        showToast(`Could not check Order Guard for ${phone}`, 'error');
      } finally {
        setFraudLoadingMap((prev) => ({ ...prev, [phone]: false }));
      }
    },
    [showToast],
  );

  useEffect(() => {
    if (selectedOrder?.customerPhone && !fraudReports[selectedOrder.customerPhone]) {
      apiFetch<FraudReport>(`/api/admin/fraud/check?phone=${encodeURIComponent(selectedOrder.customerPhone)}`)
        .then((res) => {
          if (res) {
            setFraudReports((prev) => ({ ...prev, [selectedOrder.customerPhone]: res }));
          }
        })
        .catch(() => {});
    }
  }, [selectedOrder?.customerPhone, fraudReports]);

  const openHoldModal = useCallback(
    (order: { id: string; orderNumber: string; customerName: string; version: number }) => {
      setHoldNote('');
      setHoldFollowUpDate('');
      setHoldError('');
      setHoldTarget({
        orderId: order.id,
        orderNumber: order.orderNumber,
        customerName: order.customerName,
        version: order.version,
      });
    },
    [],
  );

  const confirmHoldOrder = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!holdTarget || holdSaving) return;

    const cleanNote = holdNote.trim();
    if (!cleanNote) {
      setHoldError('অনুগ্রহ করে হোল্ড করার কারণ লিখুন');
      return;
    }

    setHoldSaving(true);
    setHoldError('');
    try {
      const updated = await apiFetch<Order>(`/api/admin/orders/${holdTarget.orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({
          status: 'OnHold',
          toStatus: 'OnHold',
          note: cleanNote,
          followUpDate: holdFollowUpDate || undefined,
          version: holdTarget.version,
        }),
      });

      setOrders((prev) =>
        prev.map((o) =>
          o.id === holdTarget.orderId
            ? {
                ...o,
                status: updated.status,
                version: updated.version,
                internalNote: updated.internalNote,
                history: updated.history ?? o.history,
              }
            : o,
        ),
      );
      if (selectedOrder && selectedOrder.id === holdTarget.orderId) {
        setSelectedOrder((prev) =>
          prev
            ? {
                ...prev,
                status: updated.status,
                version: updated.version,
                internalNote: updated.internalNote,
                history: updated.history ?? prev.history,
              }
            : updated,
        );
        setInternalNote(updated.internalNote || '');
      }

      const orderNum = holdTarget.orderNumber;
      setHoldTarget(null);
      fetchCounts();
      fetchOrders(true);
      showToast(`⏸ অর্ডার ${orderNum} সফলভাবে On Hold করা হয়েছে`);
    } catch (err) {
      setHoldError(err instanceof Error ? err.message : 'অর্ডার হোল্ড করতে ব্যর্থ হয়েছে');
    } finally {
      setHoldSaving(false);
    }
  };

  // Quick 1-click status change from table row dropdown or quick button
  const handleQuickStatusChange = async (orderId: string, toStatus: string, version: number) => {
    if (toStatus === 'OnHold') {
      const targetOrder =
        orders.find((o) => o.id === orderId) ||
        (selectedOrder && selectedOrder.id === orderId ? selectedOrder : null);
      openHoldModal({
        id: orderId,
        orderNumber: targetOrder?.orderNumber || '',
        customerName: targetOrder?.customerName || '',
        version,
      });
      return;
    }

    setUpdatingOrderId(orderId);
    try {
      const updated = await apiFetch<Order>(`/api/admin/orders/${orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ toStatus, version, note: 'Quick status update' }),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, status: updated.status, version: updated.version } : o)),
      );
      if (selectedOrder && selectedOrder.id === orderId) {
        setSelectedOrder((prev) => (prev ? { ...prev, status: updated.status, version: updated.version } : updated));
      }
      fetchCounts();
      fetchOrders(true);
      showToast(`অর্ডার স্ট্যাটাস সফলভাবে "${toStatus}" করা হয়েছে!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'স্ট্যাটাস আপডেট ব্যর্থ হয়েছে', 'error');
      fetchOrders(true);
    } finally {
      setUpdatingOrderId(null);
    }
  };

  // Bulk status update for all selected orders
  const handleBulkStatusChange = async (targetStatus: string) => {
    if (selectedIds.size === 0) return;
    const count = selectedIds.size;
    setBulkUpdating(true);
    try {
      const res = await apiFetch<{ success: boolean; count: number; updatedIds: string[] }>('/api/admin/orders/bulk-status', {
        method: 'PATCH',
        body: JSON.stringify({
          orderIds: Array.from(selectedIds),
          status: targetStatus,
          note: `Bulk update to ${targetStatus}`,
        }),
      });

      setOrders((prev) =>
        prev.map((o) =>
          selectedIds.has(o.id)
            ? { ...o, status: targetStatus, version: o.version + 1 }
            : o,
        ),
      );

      setSelectedIds(new Set());
      fetchCounts();
      showToast(`সফলভাবে ${res.count || count} টি অর্ডার "${targetStatus}" করা হয়েছে!`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'বাল্ক স্ট্যাটাস আপডেট ব্যর্থ হয়েছে', 'error');
      fetchOrders(true);
    } finally {
      setBulkUpdating(false);
    }
  };

  const handleViewOrder = async (orderId: string) => {
    setDetailLoading(true);
    try {
      const order = await apiFetch<Order>(`/api/admin/orders/${orderId}`);
      setSelectedOrder(order);
      setInternalNote(order.internalNote || '');
    } catch {
      showToast('Failed to load order details', 'error');
    } finally {
      setDetailLoading(false);
    }
  };

  const handleStatusChange = async (orderId: string, toStatus: string, version: number) => {
    if (toStatus === 'OnHold') {
      const targetOrder =
        (selectedOrder && selectedOrder.id === orderId ? selectedOrder : null) ||
        orders.find((o) => o.id === orderId);
      openHoldModal({
        id: orderId,
        orderNumber: targetOrder?.orderNumber || '',
        customerName: targetOrder?.customerName || '',
        version,
      });
      return;
    }
    setPendingStatus({ orderId, toStatus, version });
  };

  const confirmStatusChange = async () => {
    if (!pendingStatus) return;
    setStatusChanging(true);
    try {
      const updated = await apiFetch<Order>(`/api/admin/orders/${pendingStatus.orderId}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ toStatus: pendingStatus.toStatus, version: pendingStatus.version, note: '' }),
      });
      setPendingStatus(null);
      if (selectedOrder) {
        setSelectedOrder((prev) => (prev ? { ...prev, status: updated.status, version: updated.version } : updated));
      }
      setOrders((prev) =>
        prev.map((o) => (o.id === pendingStatus.orderId ? { ...o, status: updated.status, version: updated.version } : o)),
      );
      fetchCounts();
      showToast(`Status updated to "${pendingStatus.toStatus}"`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to update status', 'error');
    } finally {
      setStatusChanging(false);
    }
  };

  const handleSaveNote = async (orderId: string) => {
    setNoteSaving(true);
    try {
      await apiFetch(`/api/admin/orders/${orderId}/notes`, {
        method: 'POST',
        body: JSON.stringify({ content: internalNote }),
      });
      setOrders((prev) =>
        prev.map((o) => (o.id === orderId ? { ...o, internalNote } : o)),
      );
      showToast('Internal note saved');
    } catch {
      showToast('Failed to save note', 'error');
    } finally {
      setNoteSaving(false);
    }
  };

  const handleSendToSteadfast = async (order: Order) => {
    if (steadfastLoading) return;
    setSteadfastLoading(true);
    try {
      const result = await apiFetch<{
        success: boolean;
        consignmentId: string;
        steadfastTrackingCode: string;
        status: string;
      }>(`/api/admin/orders/${order.id}/send-to-steadfast`, { method: 'POST' });

      // Optimistically update local state so button switches to tracking view
      setSelectedOrder((prev) =>
        prev
          ? {
              ...prev,
              consignmentId: result.consignmentId,
              steadfastTrackingCode: result.steadfastTrackingCode,
              status: result.status,
            }
          : prev,
      );
      setOrders((prev) =>
        prev.map((o) =>
          o.id === order.id
            ? { ...o, consignmentId: result.consignmentId, steadfastTrackingCode: result.steadfastTrackingCode, status: result.status }
            : o,
        ),
      );
      showToast(`✅ Sent to Steadfast — Consignment: ${result.consignmentId}, Tracking: ${result.steadfastTrackingCode}`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Failed to send to Steadfast', 'error');
    } finally {
      setSteadfastLoading(false);
    }
  };

  const startEditCustomer = (order: Order) => {
    setCustomerForm({
      customerName: order.customerName,
      customerPhone: order.customerPhone,
      districtArea: order.districtArea || '',
      address: order.address,
    });
    const itemsCopy = (order.items || []).map((it) => ({
      id: it.id,
      productName: it.productName,
      quantity: it.quantity,
      unitPrice: Number(it.unitPrice) || 0,
      lineTotal: Number(it.lineTotal) || ((Number(it.unitPrice) || 0) * it.quantity),
      sku: it.sku,
    }));
    setEditItems(itemsCopy);
    const deliv = Number(order.deliveryCharge) || 0;
    setEditDeliveryCharge(deliv);
    setEditTotal(Number(order.total) || 0);
    setCustomerError('');
    setEditingCustomer(true);
  };

  const handleItemPriceChange = (index: number, newPrice: number) => {
    setEditItems((prev) => {
      const updated = [...prev];
      const validPrice = Math.max(0, isNaN(newPrice) ? 0 : newPrice);
      const it = { ...updated[index], unitPrice: validPrice };
      it.lineTotal = it.unitPrice * it.quantity;
      updated[index] = it;
      const newSub = updated.reduce((sum, item) => sum + item.lineTotal, 0);
      setEditTotal(newSub + editDeliveryCharge);
      return updated;
    });
  };

  const handleItemQtyChange = (index: number, newQty: number) => {
    setEditItems((prev) => {
      const updated = [...prev];
      const validQty = Math.max(1, isNaN(newQty) ? 1 : Math.floor(newQty));
      const it = { ...updated[index], quantity: validQty };
      it.lineTotal = it.unitPrice * it.quantity;
      updated[index] = it;
      const newSub = updated.reduce((sum, item) => sum + item.lineTotal, 0);
      setEditTotal(newSub + editDeliveryCharge);
      return updated;
    });
  };

  const handleDeliveryChargeChange = (newCharge: number) => {
    const charge = Math.max(0, isNaN(newCharge) ? 0 : newCharge);
    setEditDeliveryCharge(charge);
    const sub = editItems.reduce((sum, item) => sum + item.lineTotal, 0);
    setEditTotal(sub + charge);
  };

  const handleTotalChange = (newTotal: number) => {
    setEditTotal(Math.max(0, isNaN(newTotal) ? 0 : newTotal));
  };

  const handleSaveCustomer = async () => {
    if (!selectedOrder) return;
    setCustomerSaving(true);
    setCustomerError('');
    try {
      const payload = {
        ...customerForm,
        deliveryCharge: editDeliveryCharge,
        total: editTotal,
        totalAmount: editTotal,
        items: editItems.map((it) => ({
          id: it.id,
          unitPrice: it.unitPrice,
          quantity: it.quantity,
        })),
      };

      const updated = await apiFetch<Order>(`/api/admin/orders/${selectedOrder.id}/customer`, {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setSelectedOrder((prev) => (prev ? { ...prev, ...updated } : updated));
      setOrders((prev) =>
        prev.map((o) =>
          o.id === selectedOrder.id
            ? {
                ...o,
                customerName: updated.customerName,
                customerPhone: updated.customerPhone,
                address: updated.address,
                districtArea: updated.districtArea,
                deliveryCharge: updated.deliveryCharge,
                total: Number(updated.total),
                items: updated.items || o.items,
              }
            : o,
        ),
      );
      setEditingCustomer(false);
      showToast('Order details updated successfully');
    } catch (err) {
      setCustomerError(err instanceof Error ? err.message : 'Failed to update order details');
    } finally {
      setCustomerSaving(false);
    }
  };

  const toggleSelectAll = () => {
    if (selectedIds.size === orders.length) {
      setSelectedIds(new Set());
    } else {
      setSelectedIds(new Set(orders.map((o) => o.id)));
    }
  };

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectedOrders = orders.filter((o) => selectedIds.has(o.id));
  const eligibleForSteadfast = selectedOrders.filter(
    (o) => (o.status === 'Confirmed' || o.status === 'Connected') && !o.consignmentId,
  );

  const handleBulkSendToSteadfast = async () => {
    if (bulkSteadfastSending || selectedIds.size === 0) return;

    if (eligibleForSteadfast.length === 0) {
      showToast('নির্বাচিত অর্ডারের মধ্যে কোনো নিশ্চিত (Confirmed) ও আনডিসপ্যাচড অর্ডার নেই!', 'error');
      return;
    }

    setBulkSteadfastSending(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        total: number;
        dispatched: number;
        failed: number;
        message?: string;
        results: Array<{
          orderId: string;
          orderNumber: string;
          status: 'success' | 'failed' | 'skipped';
          consignmentId?: string;
          trackingCode?: string;
          error?: string;
          reason?: string;
        }>;
      }>('/api/admin/orders/bulk-send-to-steadfast', {
        method: 'POST',
        body: JSON.stringify({ orderIds: eligibleForSteadfast.map((o) => o.id) }),
      });

      if (res.dispatched > 0) {
        showToast(
          `সফলভাবে ${res.dispatched} টি পার্সেল স্টেডফাস্টে পাঠানো হয়েছে!${res.failed > 0 ? ` (${res.failed} টি ব্যর্থ)` : ''}`,
          res.failed > 0 ? 'error' : 'success',
        );
      } else {
        showToast(res.message || `কোনো অর্ডার পাঠানো সম্ভব হয়নি (${res.failed} টি ব্যর্থ)`, 'error');
      }

      setSelectedIds(new Set());
      fetchCounts();
      fetchOrders(true);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'স্টেডফাস্টে পাঠাতে ব্যর্থ হয়েছে', 'error');
    } finally {
      setBulkSteadfastSending(false);
    }
  };

  const handleSyncCourierStatus = async () => {
    if (syncingCourier) return;
    setSyncingCourier(true);
    try {
      const res = await apiFetch<{
        success: boolean;
        scanned: number;
        updated: number;
        delivered: number;
        returned: number;
        noted: number;
        unchanged: number;
        failed: number;
      }>('/api/admin/courier/steadfast/sync', { method: 'POST' });

      if (res.scanned === 0) {
        showToast('সিঙ্ক করার মতো কোনো সক্রিয় কুরিয়ার অর্ডার নেই');
      } else if (res.updated > 0) {
        const parts: string[] = [];
        if (res.delivered > 0) parts.push(`Delivered: ${res.delivered}`);
        if (res.returned > 0) parts.push(`Returned: ${res.returned}`);
        if (res.noted > 0) parts.push(`Updated: ${res.noted}`);
        const detail = parts.length > 0 ? ` (${parts.join(', ')})` : '';
        const failDetail = res.failed > 0 ? ` — ${res.failed} টি ব্যর্থ` : '';
        showToast(
          `✅ ${res.updated} টি অর্ডার সিঙ্ক হয়েছে${detail}${failDetail}`,
          res.failed > 0 ? 'error' : 'success',
        );
      } else if (res.failed > 0) {
        showToast(
          `⚠️ ${res.scanned} টি অর্ডারের মধ্যে ${res.failed} টি সিঙ্ক করতে ব্যর্থ হয়েছে`,
          'error',
        );
      } else {
        showToast(`✓ ${res.scanned} টি অর্ডার চেক করা হয়েছে — সব স্ট্যাটাস আপ-টু-ডেট রয়েছে`);
      }

      fetchCounts();
      fetchOrders(true);
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'কুরিয়ার স্ট্যাটাস সিঙ্ক করতে ব্যর্থ হয়েছে',
        'error',
      );
    } finally {
      setSyncingCourier(false);
    }
  };

  const printLabels = (orderList: Array<Order | {
    orderNumber: string;
    trackingCode: string;
    customerName: string;
    customerPhone: string;
    districtArea: string | null;
    address: string;
    total: number;
    createdAt: string;
    paymentStatus: string;
    items: Array<{ productName: string; quantity: number; unitPrice: number }>;
    consignmentId?: string | null;
    steadfastTrackingCode?: string | null;
  }>) => {
    const iframe = document.createElement('iframe');
    iframe.style.display = 'none';
    document.body.appendChild(iframe);
    const doc = iframe.contentDocument || iframe.contentWindow?.document;
    if (!doc) {
      document.body.removeChild(iframe);
      return;
    }

    const escapeHtml = (str: unknown): string => {
      if (!str) return '';
      return String(str)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
    };

    const barcodeSvg = (text: string) => {
      let hash = 0;
      for (let i = 0; i < text.length; i++) hash = ((hash << 5) - hash + text.charCodeAt(i)) | 0;
      const bars: string[] = [];
      let seed = Math.abs(hash) || 123456789;
      const totalSlots = 56;
      const svgWidth = 260;
      const barHeight = 32;
      const slotWidth = svgWidth / totalSlots;

      for (let i = 0; i < totalSlots; i++) {
        seed = (seed * 1103515245 + 12345) & 0x7fffffff;
        if (i < 2 || i > totalSlots - 3) continue;
        const isBar = (seed % 3) !== 0;
        if (isBar) {
          const isWide = (seed % 5) === 0 && i < totalSlots - 4;
          const w = isWide ? slotWidth * 1.8 : slotWidth * 0.9;
          const x = i * slotWidth;
          bars.push(`<rect x="${x.toFixed(1)}" y="0" width="${w.toFixed(1)}" height="${barHeight}" fill="#000000"/>`);
        }
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" width="100%" height="${barHeight}" viewBox="0 0 ${svgWidth} ${barHeight}" preserveAspectRatio="none" style="display:block;background:#ffffff;margin:0 auto;">${bars.join('')}</svg>`;
    };

    const labelHtml = (o: typeof orderList[0]) => {
      const cid = (o as any).consignmentId || (o as any).consignment_id || null;
      const barcodeValue = cid ? String(cid) : o.orderNumber;
      const cidLabel = cid ? 'Steadfast CID' : (o.trackingCode ? 'Tracking' : 'Order ID');
      const cidDisplay = cid ? String(cid) : (o.trackingCode || o.orderNumber);

      const orderNumberDisplay = o.orderNumber.startsWith('#') ? o.orderNumber : `#${o.orderNumber}`;
      const orderDate = new Date(o.createdAt).toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
      });

      // Full address formatting
      const addressBase = (o.address || '').trim();
      const district = (o.districtArea || '').trim();
      const hasDistrict = district && !addressBase.toLowerCase().includes(district.toLowerCase());
      const fullAddress = hasDistrict ? `${addressBase}, ${district}` : addressBase;

      // Item metrics
      const totalItemQty = (o.items || []).reduce((sum, item) => sum + (Number(item.quantity) || 1), 0);
      const itemsSubtotal = (o.items || []).reduce((sum, item) => sum + (Number(item.unitPrice) || 0) * (Number(item.quantity) || 1), 0);
      const formattedTotal = formatTaka(o.total);
      const formattedItemsSubtotal = formatTaka(itemsSubtotal || o.total);

      // Multi-item formatting
      const itemsList = o.items || [];
      let itemsContentHtml = '';

      if (itemsList.length <= 1) {
        const singleItem = itemsList[0];
        const itemName = singleItem ? singleItem.productName : 'Product Item';
        const itemQty = singleItem ? singleItem.quantity : 1;
        itemsContentHtml = `
          <div style="display:flex;justify-content:space-between;align-items:flex-start;gap:6px;">
            <div style="font-size:10px;line-height:1.25;color:#000000;flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
              <span style="font-weight:700;">ITEMS (${totalItemQty}):</span> <span style="font-weight:400;">${escapeHtml(itemName)} ×${itemQty}</span>
            </div>
            <div style="font-size:11px;font-weight:700;color:#000000;flex-shrink:0;line-height:1.2;">
              ${formattedItemsSubtotal}
            </div>
          </div>
        `;
      } else {
        const maxShown = 2;
        const visibleItems = itemsList.slice(0, maxShown);
        const remainingCount = itemsList.length - maxShown;

        const renderedItems = visibleItems.map(item => `
          <div style="font-size:${itemsList.length > 2 ? '9px' : '9.5px'};font-weight:400;color:#000000;line-height:1.2;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">
            ${escapeHtml(item.productName)} <span style="font-weight:600;">×${item.quantity}</span>
          </div>
        `).join('');

        const moreNotice = remainingCount > 0 ? `
          <div style="font-size:8.5px;font-weight:700;color:#000000;line-height:1.15;margin-top:0.5px;">
            +${remainingCount} more product${remainingCount > 1 ? 's' : ''}
          </div>
        ` : '';

        itemsContentHtml = `
          <div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:1.5px;">
              <div style="font-size:10px;font-weight:700;color:#000000;line-height:1.2;">
                ITEMS (${totalItemQty}):
              </div>
              <div style="font-size:11px;font-weight:700;color:#000000;flex-shrink:0;line-height:1.2;">
                ${formattedItemsSubtotal}
              </div>
            </div>
            <div style="min-width:0;">
              ${renderedItems}
              ${moreNotice}
            </div>
          </div>
        `;
      }

      return `
        <div style="width:3in;height:3in;max-width:3in;max-height:3in;min-width:3in;min-height:3in;background:#ffffff;color:#000000;padding:10px;display:flex;flex-direction:column;justify-content:space-between;overflow:hidden;box-sizing:border-box;border:none;margin:0;font-family:Arial,Helvetica,sans-serif;-webkit-print-color-adjust:exact;print-color-adjust:exact;">
          
          <!-- Top Section: Header & Recipient -->
          <div>
            <!-- Header Row -->
            <div style="display:flex;justify-content:space-between;align-items:flex-start;line-height:1;">
              <div style="font-size:18px;font-weight:900;letter-spacing:-0.5px;text-transform:uppercase;color:#000000;line-height:1;margin:0;">
                ZYRA DEMO STORE
              </div>
              <div style="font-size:13.5px;font-weight:800;color:#000000;line-height:1;text-align:right;">
                ${escapeHtml(orderNumberDisplay)}
              </div>
            </div>

            <!-- SHIP TO Section -->
            <div style="margin-top:6px;">
              <div style="font-size:9px;font-weight:700;text-transform:uppercase;color:#000000;line-height:1.1;letter-spacing:0.5px;margin-bottom:2px;">
                SHIP TO:
              </div>
              <div style="font-size:12px;font-weight:800;color:#000000;line-height:1.2;">
                ${escapeHtml(o.customerName)}
              </div>
              <div style="font-size:11px;font-weight:600;color:#000000;line-height:1.2;margin-top:1px;">
                ${escapeHtml(o.customerPhone)}
              </div>
              <div style="font-size:10px;font-weight:400;color:#000000;line-height:1.25;margin-top:1.5px;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden;">
                ${escapeHtml(fullAddress)}
              </div>
            </div>
          </div>

          <!-- Middle Section: Items -->
          <div>
            <div style="border-top:1px dashed #000000;margin:3px 0 4px 0;"></div>
            ${itemsContentHtml}
            <div style="border-top:1px dashed #000000;margin:4px 0 3px 0;"></div>
          </div>

          <!-- Bottom Section: COD Row & Barcode -->
          <div>
            <!-- COD & Courier Row -->
            <div style="display:flex;justify-content:space-between;align-items:flex-end;">
              <div style="font-size:12px;font-weight:800;color:#000000;line-height:1.2;">
                TOTAL COD: ${formattedTotal}
              </div>
              <div style="font-size:9.5px;color:#000000;line-height:1.2;text-align:right;">
                <div><span style="font-weight:700;">Date:</span> <span style="font-weight:400;">${orderDate}</span></div>
                <div style="margin-top:1px;"><span style="font-weight:700;">${escapeHtml(cidLabel)}:</span> <span style="font-weight:400;">${escapeHtml(cidDisplay)}</span></div>
              </div>
            </div>

            <!-- Barcode -->
            <div style="margin-top:4px;">
              ${barcodeSvg(barcodeValue)}
              <div style="font-size:10px;font-weight:400;color:#000000;letter-spacing:0.18em;text-align:center;font-family:monospace;margin-top:1.5px;line-height:1;">
                ${escapeHtml(barcodeValue)}
              </div>
            </div>
          </div>

        </div>
      `;
    };

    doc.open();
    doc.write(
      `<!DOCTYPE html><html><head><meta charset="utf-8"/><title>Shipping Label</title><style>@page{size:3in 3in;margin:0;}@media print{html,body{margin:0!important;padding:0!important;background:#ffffff!important;-webkit-print-color-adjust:exact!important;print-color-adjust:exact!important;}.label-page{page-break-after:always;break-after:page;page-break-inside:avoid;break-inside:avoid;margin:0!important;padding:0!important;width:3in!important;height:3in!important;max-width:3in!important;max-height:3in!important;overflow:hidden!important;border:none!important;}}html,body{margin:0;padding:0;background:#ffffff;-webkit-print-color-adjust:exact;print-color-adjust:exact;}</style></head><body style="margin:0;padding:0;background:#ffffff;">${orderList.map((o) => `<div class="label-page">${labelHtml(o)}</div>`).join('')}</body></html>`,
    );
    doc.close();
    setTimeout(() => {
      iframe.contentWindow?.print();
      setTimeout(() => document.body.removeChild(iframe), 1000);
    }, 400);
  };

  const handleExport = () => {
    const dataToExport = selectedIds.size > 0 ? selectedOrders : orders;
    const csv = buildExcelContent(dataToExport);
    const date = new Date().toISOString().slice(0, 10);
    downloadCsv(`orders-${date}.csv`, csv);
  };

  const handlePrintSingle = (order: Order) => {
    printLabels([order]);
  };

  const handleBulkPrint = () => {
    if (selectedOrders.length === 0) return;
    printLabels(selectedOrders);
    setShowBulkPrint(false);
  };

  const FILTER_TABS = [
    { key: '', label: 'All', bn: 'সবগুলো', count: statusCounts.all ?? orders.length },
    { key: 'Pending', label: 'Pending', bn: 'অপেক্ষমাণ', count: statusCounts.Pending ?? 0 },
    { key: 'OnHold', label: 'On Hold', bn: 'হোল্ড', count: statusCounts.OnHold ?? statusCounts.onHold ?? 0 },
    { key: 'Confirmed', label: 'Confirmed', bn: 'নিশ্চিত', count: statusCounts.Confirmed ?? 0 },
    { key: 'Shipped', label: 'Shipped', bn: 'শিপড', count: statusCounts.Shipped ?? 0 },
    { key: 'Delivered', label: 'Delivered', bn: 'ডেলিভার্ড', count: statusCounts.Delivered ?? 0 },
    { key: 'Cancelled', label: 'Cancelled', bn: 'বাতিল', count: statusCounts.Cancelled ?? 0 },
    { key: 'Returned', label: 'Returned', bn: 'রিটার্ন', count: statusCounts.Returned ?? 0 },
  ];

  if (initialLoading) {
    return (
      <div className="space-y-4">
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>Orders Management</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            অর্ডার ট্র্যাকিং, ফোন ভেরিফিকেশন ও স্ট্যাটাস ব্যবস্থাপনা
          </p>
        </div>
        <AdminTableSkeleton rows={8} columns={7} />
      </div>
    );
  }

  return (
    <div style={{ position: 'relative', paddingBottom: selectedIds.size > 0 ? 80 : 20 }}>
      {/* Header Bar */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)', flexWrap: 'wrap', gap: 'var(--space-sm)' }}>
        <div>
          <h1 style={{ fontSize: '1.5rem', fontWeight: 800, margin: 0, color: '#0f172a' }}>Orders Management</h1>
          <p style={{ margin: '4px 0 0 0', fontSize: '0.82rem', color: '#64748b' }}>
            অর্ডার ট্র্যাকিং, ফোন ভেরিফিকেশন ও স্ট্যাটাস ব্যবস্থাপনা
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          {selectedIds.size > 0 && (
            <>
              <button
                type="button"
                onClick={handleBulkSendToSteadfast}
                disabled={bulkSteadfastSending}
                style={{
                  ...btnBase,
                  background: '#4f46e5',
                  color: '#fff',
                  borderColor: '#4338ca',
                  fontWeight: 600,
                  display: 'flex',
                  alignItems: 'center',
                  gap: 6,
                  cursor: bulkSteadfastSending ? 'not-allowed' : 'pointer',
                }}
              >
                {bulkSteadfastSending ? (
                  <>
                    <span style={{ display: 'inline-block', width: 12, height: 12, border: '2px solid #fff', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
                    <span>Sending to Steadfast...</span>
                  </>
                ) : (
                  <>
                    <span>🚚</span>
                    <span>Send to Steadfast ({eligibleForSteadfast.length})</span>
                  </>
                )}
              </button>
              <button onClick={() => setShowBulkPrint(true)} style={{ ...btnBase, background: '#10b981', color: '#fff', borderColor: '#10b981' }}>
                Print Labels ({selectedIds.size})
              </button>
            </>
          )}
          <button
            type="button"
            onClick={handleSyncCourierStatus}
            disabled={syncingCourier}
            style={{
              ...btnBase,
              background: syncingCourier ? '#e2e8f0' : '#0f766e',
              color: syncingCourier ? '#475569' : '#fff',
              borderColor: syncingCourier ? '#cbd5e1' : '#0d9488',
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
              cursor: syncingCourier ? 'not-allowed' : 'pointer',
            }}
          >
            {syncingCourier ? (
              <>
                <span style={{ display: 'inline-block', width: 12, height: 12, border: '2px solid #475569', borderTopColor: 'transparent', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
                <span>সিঙ্ক হচ্ছে...</span>
              </>
            ) : (
              <span>🔄 সিঙ্ক কুরিয়ার স্ট্যাটাস</span>
            )}
          </button>
          <button onClick={handleExport} style={{ ...btnBase, background: 'var(--color-accent)', color: '#fff', borderColor: 'var(--color-accent)' }}>
            Export {selectedIds.size > 0 ? `Selected (${selectedIds.size})` : 'All'} to CSV
          </button>
        </div>
      </div>

      {/* Mobile (< lg) Filter Dropdowns */}
      <div className="lg:hidden space-y-2.5 mb-3.5">
        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Status Filter</label>
          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-800 shadow-sm"
          >
            {FILTER_TABS.map((tab) => (
              <option key={tab.key} value={tab.key}>
                {tab.label} ({tab.bn}) — {tab.count}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label className="block text-xs font-bold text-gray-700 mb-1">Date Range</label>
          <select
            value={dateFilter}
            onChange={(e) => setDateFilter(e.target.value as DateFilter)}
            className="w-full rounded-lg border border-gray-300 bg-white px-3 py-2.5 text-sm font-medium text-gray-800 shadow-sm"
          >
            <option value="all">All Dates</option>
            <option value="today">Today</option>
            <option value="yesterday">Yesterday</option>
            <option value="custom">Custom Range</option>
          </select>
          {dateFilter === 'custom' && (
            <div className="flex items-center gap-2 mt-2">
              <input
                type="date"
                value={customFrom}
                onChange={(e) => setCustomFrom(e.target.value)}
                className="flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
              />
              <span className="text-xs text-gray-500 font-bold">to</span>
              <input
                type="date"
                value={customTo}
                onChange={(e) => setCustomTo(e.target.value)}
                className="flex-1 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs"
              />
            </div>
          )}
        </div>
      </div>

      {/* Top Filter Tabs with live badge counts (Desktop lg:) */}
      <div
        className="hidden lg:flex"
        style={{
          gap: 6,
          overflowX: 'auto',
          paddingBottom: 8,
          marginBottom: 14,
          borderBottom: '1px solid #e2e8f0',
        }}
      >
        {FILTER_TABS.map((tab) => {
          const isActive = statusFilter === tab.key;
          const statusInfo = STATUS_CONFIG[tab.key];
          return (
            <button
              key={tab.key}
              type="button"
              onClick={() => setStatusFilter(tab.key)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 8,
                padding: '8px 14px',
                borderRadius: '10px',
                fontSize: '0.82rem',
                fontWeight: isActive ? 700 : 500,
                border: isActive ? '1px solid #0f172a' : '1px solid #e2e8f0',
                background: isActive ? '#0f172a' : '#fff',
                color: isActive ? '#fff' : '#475569',
                cursor: 'pointer',
                whiteSpace: 'nowrap',
                transition: 'all 0.15s ease',
                boxShadow: isActive ? '0 2px 4px rgba(0,0,0,0.08)' : 'none',
              }}
            >
              <span>{tab.label}</span>
              <span style={{ fontSize: '0.72rem', opacity: 0.85 }}>({tab.bn})</span>
              <span
                style={{
                  fontSize: '0.72rem',
                  padding: '2px 7px',
                  borderRadius: 12,
                  background: isActive
                    ? 'rgba(255,255,255,0.22)'
                    : statusInfo
                    ? statusInfo.bg
                    : '#f1f5f9',
                  color: isActive
                    ? '#fff'
                    : statusInfo
                    ? statusInfo.color
                    : '#475569',
                  fontWeight: 700,
                }}
              >
                {tab.count}
              </span>
            </button>
          );
        })}
      </div>

      {/* Filter and Search Bar */}
      <div style={{ background: '#fff', padding: 'var(--space-md)', borderRadius: 'var(--radius-md)', boxShadow: 'var(--shadow-sm)', marginBottom: 'var(--space-md)' }}>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap', marginBottom: 10 }}>
          <div style={{ position: 'relative', maxWidth: 320, width: '100%' }}>
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="Search by customer name, phone, order #..."
              style={{
                padding: '8px 12px',
                paddingRight: searchInput ? 30 : 12,
                border: '1px solid var(--color-border)',
                borderRadius: 'var(--radius-sm)',
                width: '100%',
                fontSize: '0.85rem',
              }}
            />
            {searchInput && (
              <button
                type="button"
                onClick={() => {
                  setSearchInput('');
                  setDebouncedSearch('');
                }}
                title="Clear Search"
                style={{
                  position: 'absolute',
                  right: 8,
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                }}
              >
                ✕
              </button>
            )}
          </div>

          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            style={{ padding: '8px 12px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', fontSize: '0.85rem' }}
          >
            <option value="createdAt_desc">Newest First (নতুন আগে)</option>
            <option value="createdAt_asc">Oldest First (পুরাতন আগে)</option>
            <option value="total_desc">Highest Total (সর্বোচ্চ মূল্য)</option>
            <option value="total_asc">Lowest Total (সর্বনিম্ন মূল্য)</option>
            <option value="status_asc">Status A-Z</option>
          </select>
        </div>

        <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <div className="hidden lg:flex items-center gap-2">
            <span style={{ fontSize: '0.8rem', fontWeight: 600, color: 'var(--color-text-muted)' }}>Date:</span>
            {(['all', 'today', 'yesterday', 'custom'] as DateFilter[]).map((f) => (
              <button key={f} onClick={() => setDateFilter(f)} style={dateFilter === f ? btnActive : btnBase}>
                {f === 'all' ? 'All Dates' : f === 'today' ? 'Today' : f === 'yesterday' ? 'Yesterday' : 'Custom Range'}
              </button>
            ))}
            {dateFilter === 'custom' && (
              <>
                <input
                  type="date"
                  value={customFrom}
                  onChange={(e) => setCustomFrom(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
                />
                <span style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)' }}>to</span>
                <input
                  type="date"
                  value={customTo}
                  onChange={(e) => setCustomTo(e.target.value)}
                  style={{ padding: '5px 8px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)' }}
                />
              </>
            )}
          </div>
          <span style={{ marginLeft: 'auto', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
            Showing {orders.length} order{orders.length !== 1 ? 's' : ''}
            {debouncedSearch.trim() && (
              <span style={{ color: 'var(--color-accent)', fontWeight: 600, marginLeft: 4 }}>
                (Search: &quot;{debouncedSearch.trim()}&quot;)
              </span>
            )}
          </span>
        </div>
      </div>

      {/* Orders Table */}
      <div style={{ position: 'relative', background: '#fff', borderRadius: 'var(--radius-md)', overflow: 'hidden', boxShadow: 'var(--shadow-sm)' }}>
        {filterLoading && (
          <div style={{ position: 'absolute', inset: 0, background: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10, borderRadius: 'var(--radius-md)' }}>
            <span style={{ display: 'inline-block', width: 20, height: 20, border: '2px solid var(--color-border)', borderTopColor: 'var(--color-accent)', borderRadius: '50%', animation: 'spin 0.6s linear infinite' }} />
          </div>
        )}
        {/* Mobile Stacked Cards (< lg) */}
        <div className="lg:hidden space-y-3 p-3">
          {orders.length === 0 ? (
            <div className="text-center py-8 text-gray-500 text-sm">
              {searchInput ? 'No orders match your search criteria' : 'কোন অর্ডার পাওয়া যায়নি (No orders found)'}
            </div>
          ) : (
            orders.map((o) => {
              const isSelected = selectedIds.has(o.id);
              const currentCanonical = canonicalStatus(o.status);
              const isUpdatingThis = updatingOrderId === o.id;

              return (
                <div
                  key={o.id}
                  onClick={() => toggleSelect(o.id)}
                  className={`rounded-xl border p-3.5 shadow-sm transition-all duration-150 cursor-pointer ${
                    isSelected
                      ? 'bg-[#0E8A44] text-white border-[#0E8A44]'
                      : 'bg-white text-gray-900 border-gray-200 hover:border-[#0E8A44]/60 hover:bg-[#0E8A44]/[0.04] active:border-[#0E8A44] active:bg-[#0E8A44]/[0.08] active:scale-[0.995]'
                  }`}
                >
                  {/* Top Row: Checkbox, Order #, Total */}
                  <div className="flex items-center justify-between gap-2 pb-2.5 border-b border-gray-100/60 mb-2.5">
                    <div className="flex items-center gap-2.5 min-w-0" onClick={(e) => e.stopPropagation()}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(o.id)}
                        className="w-4 h-4 rounded text-[#0E8A44] focus:ring-[#0E8A44] cursor-pointer"
                      />
                      <span className={`font-extrabold text-sm ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                        #{o.orderNumber}
                      </span>
                    </div>
                    <div className="text-right">
                      <span className={`font-bold text-base ${isSelected ? 'text-white' : 'text-[#0E8A44]'}`}>
                        {formatTaka(o.total)}
                      </span>
                    </div>
                  </div>

                  {/* Customer Details */}
                  <div className="mb-2 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className={`font-semibold text-sm ${isSelected ? 'text-white' : 'text-gray-900'}`}>
                        {o.customerName}
                      </span>
                      <span className={`text-xs ${isSelected ? 'text-emerald-100' : 'text-gray-500'}`}>
                        {new Date(o.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                      </span>
                    </div>
                    <div className="flex items-center gap-2 flex-wrap" onClick={(e) => e.stopPropagation()}>
                      <span className={`text-xs ${isSelected ? 'text-emerald-100' : 'text-gray-600'}`}>
                        {o.customerPhone}
                      </span>
                      <PhoneActions phone={o.customerPhone} />
                      <OrderGuardBadge
                        phone={o.customerPhone}
                        stats={fraudReports[o.customerPhone]}
                        loading={Boolean(fraudLoadingMap[o.customerPhone])}
                        onRefresh={() => handleRefreshFraud(o.customerPhone)}
                      />
                    </div>
                    <p className={`text-xs truncate ${isSelected ? 'text-emerald-100' : 'text-gray-500'}`}>
                      {o.address} {o.districtArea ? `(${o.districtArea})` : ''}
                    </p>
                  </div>

                  {/* Items summary */}
                  <div className={`text-xs p-2 rounded-lg mb-3 ${isSelected ? 'bg-emerald-900/40 text-emerald-50' : 'bg-gray-50 text-gray-700'}`}>
                    {(o.items || []).map((i) => `${i.productName} x${i.quantity}`).join(', ')}
                  </div>

                  {/* Status Dropdown & Action Buttons Row */}
                  <div className="flex items-center justify-between flex-wrap gap-2 pt-2 border-t border-gray-100/60" onClick={(e) => e.stopPropagation()}>
                    <div className="flex items-center gap-2">
                      <select
                        value={currentCanonical}
                        onChange={(e) => handleQuickStatusChange(o.id, e.target.value, o.version)}
                        disabled={isUpdatingThis}
                        style={{ border: '1px solid #cbd5e1' }}
                        className="px-2.5 py-1.5 rounded-lg text-xs font-bold border border-solid bg-white text-gray-800 shadow-sm cursor-pointer outline-none"
                      >
                        {CANONICAL_STATUSES.map((st) => (
                          <option key={st} value={st}>
                            {st} ({STATUS_CONFIG[st]?.bnLabel})
                          </option>
                        ))}
                      </select>
                    </div>

                    <div className="flex items-center gap-1.5 flex-wrap">
                      {currentCanonical === 'OnHold' && (
                        <button
                          type="button"
                          onClick={() => handleQuickStatusChange(o.id, 'Confirmed', o.version)}
                          disabled={isUpdatingThis}
                          style={{ border: '1px solid #0284c7' }}
                          className="px-2.5 py-1 rounded-md bg-[#0284c7] text-white text-xs font-bold shadow-sm"
                        >
                          Confirm
                        </button>
                      )}
                      {(currentCanonical === 'Pending' || currentCanonical === 'Confirmed') && (
                        <button
                          type="button"
                          onClick={() => openHoldModal(o)}
                          disabled={isUpdatingThis}
                          style={{ border: '1px solid #fdba74' }}
                          className="px-2.5 py-1 rounded-md bg-amber-50 text-amber-800 text-xs font-medium border border-solid shadow-sm"
                        >
                          Hold
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleViewOrder(o.id)}
                        disabled={detailLoading}
                        style={{ border: '1px solid #cbd5e1' }}
                        className="px-2.5 py-1 rounded-md bg-white text-gray-700 text-xs font-medium border border-solid shadow-sm hover:bg-gray-50"
                      >
                        View
                      </button>
                      <button
                        type="button"
                        onClick={() => handlePrintSingle(o)}
                        style={{ border: '1px solid #cbd5e1' }}
                        className="px-2.5 py-1 rounded-md bg-white text-gray-700 text-xs font-medium border border-solid shadow-sm hover:bg-gray-50"
                      >
                        Print
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Desktop Table (Hidden on Mobile) */}
        <div className="hidden lg:block table-wrap">
          <table style={{ width: '100%', borderCollapse: 'collapse' }}>
            <thead>
              <tr style={{ borderBottom: '2px solid var(--color-border)', textAlign: 'left', background: '#f8fafc' }}>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem', width: 38 }}>
                  <input
                    type="checkbox"
                    checked={orders.length > 0 && selectedIds.size === orders.length}
                    onChange={toggleSelectAll}
                    style={{ cursor: 'pointer', width: 16, height: 16 }}
                    title="Select All Orders"
                  />
                </th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Order #</th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Customer & Phone</th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Order Guard Report</th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Items</th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Total</th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Status (1-Click Change)</th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Date</th>
                <th style={{ padding: '10px 12px', fontSize: '0.85rem' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {orders.map((o) => {
                const currentCanonical = canonicalStatus(o.status);
                const statusStyle = STATUS_CONFIG[currentCanonical] || { color: '#475569', bg: '#f1f5f9', bnLabel: o.status };
                const isSelected = selectedIds.has(o.id);
                const isUpdatingThis = updatingOrderId === o.id;
                const holdMeta = currentCanonical === 'OnHold' ? extractHoldMeta(o.internalNote) : null;
                const todayStr = holdMeta?.followUpDate ? getTodayStr() : '';
                const isFollowUpDue = Boolean(holdMeta?.followUpDate && holdMeta.followUpDate <= todayStr);
                const isFollowUpOverdue = Boolean(holdMeta?.followUpDate && holdMeta.followUpDate < todayStr);

                return (
                  <tr
                    key={o.id}
                    style={{
                      borderBottom: '1px solid var(--color-border)',
                      background: isSelected
                        ? 'rgba(3, 105, 161, 0.05)'
                        : isFollowUpDue
                        ? 'rgba(255, 237, 213, 0.35)'
                        : undefined,
                      transition: 'background 0.15s ease',
                    }}
                  >
                    <td style={{ padding: '10px 12px' }}>
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleSelect(o.id)}
                        style={{ cursor: 'pointer', width: 16, height: 16 }}
                      />
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.88rem', color: '#0f172a' }}>
                      {o.orderNumber}
                      {o.trackingCode && (
                        <div style={{ fontSize: '0.72rem', color: '#64748b', fontWeight: 400 }}>
                          Track: {o.trackingCode}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ fontSize: '0.88rem', fontWeight: 600 }}>{o.customerName}</div>
                      <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center' }}>
                        {o.customerPhone}
                        <PhoneActions phone={o.customerPhone} />
                      </div>
                      {o.districtArea && (
                        <div style={{ fontSize: '0.74rem', color: '#64748b' }}>📍 {o.districtArea}</div>
                      )}
                      {currentCanonical === 'OnHold' && (holdMeta?.followUpDate || holdMeta?.reason) && (
                        <div
                          style={{
                            marginTop: 6,
                            padding: '5px 8px',
                            borderRadius: 6,
                            background: isFollowUpDue ? '#fee2e2' : '#fff7ed',
                            border: `1px solid ${isFollowUpDue ? '#fca5a5' : '#fdba74'}`,
                            fontSize: '0.76rem',
                            lineHeight: 1.35,
                          }}
                        >
                          {holdMeta.followUpDate && (
                            <div
                              style={{
                                fontWeight: 700,
                                color: isFollowUpDue ? '#b91c1c' : '#c2410c',
                                marginBottom: holdMeta.reason ? 2 : 0,
                              }}
                            >
                              {isFollowUpOverdue
                                ? `⚠️ ওভারডিউ ফলোআপ: ${holdMeta.followUpDate}`
                                : holdMeta.followUpDate === todayStr
                                ? `🔔 আজ কল দিন (${holdMeta.followUpDate})`
                                : `📅 ফলোআপ: ${holdMeta.followUpDate}`}
                            </div>
                          )}
                          {holdMeta.reason && (
                            <div style={{ color: '#431407', fontWeight: 500 }}>
                              ⏸ {holdMeta.reason}
                            </div>
                          )}
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <OrderGuardBadge
                        phone={o.customerPhone}
                        stats={fraudReports[o.customerPhone]}
                        loading={Boolean(fraudLoadingMap[o.customerPhone])}
                        onRefresh={() => handleRefreshFraud(o.customerPhone)}
                      />
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '0.84rem' }}>
                      {(o.items || []).map((i) => `${i.productName} x${i.quantity}`).join(', ')}
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: 700, fontSize: '0.9rem', color: '#0f172a' }}>
                      {formatTaka(o.total)}
                    </td>
                    {/* Quick 1-click status dropdown */}
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ position: 'relative', display: 'inline-block' }}>
                        <select
                          value={currentCanonical}
                          onChange={(e) => handleQuickStatusChange(o.id, e.target.value, o.version)}
                          disabled={isUpdatingThis}
                          style={{
                            padding: '4px 8px',
                            borderRadius: '8px',
                            fontSize: '0.78rem',
                            fontWeight: 700,
                            background: statusStyle.bg,
                            color: statusStyle.color,
                            border: `1px solid ${statusStyle.color}40`,
                            cursor: isUpdatingThis ? 'wait' : 'pointer',
                            outline: 'none',
                          }}
                          title="Click to update status"
                        >
                          {CANONICAL_STATUSES.map((st) => (
                            <option key={st} value={st} style={{ background: '#fff', color: '#0f172a', fontWeight: 500 }}>
                              {st} ({STATUS_CONFIG[st]?.bnLabel})
                            </option>
                          ))}
                        </select>
                        {isUpdatingThis && (
                          <span
                            style={{
                              position: 'absolute',
                              right: -18,
                              top: '50%',
                              transform: 'translateY(-50%)',
                              display: 'inline-block',
                              width: 12,
                              height: 12,
                              border: '2px solid #ccc',
                              borderTopColor: statusStyle.color,
                              borderRadius: '50%',
                              animation: 'spin 0.6s linear infinite',
                            }}
                          />
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px', fontSize: '0.8rem', color: 'var(--color-text-muted)', whiteSpace: 'nowrap' }}>
                      {new Date(o.createdAt).toLocaleDateString('en-US', { month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' })}
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', alignItems: 'center' }}>
                        {currentCanonical === 'OnHold' && (
                          <button
                            type="button"
                            onClick={() => handleQuickStatusChange(o.id, 'Confirmed', o.version)}
                            disabled={isUpdatingThis}
                            style={{
                              padding: '4px 10px',
                              fontSize: '0.78rem',
                              border: 'none',
                              borderRadius: 4,
                              background: '#0369a1',
                              color: '#fff',
                              cursor: isUpdatingThis ? 'wait' : 'pointer',
                              fontWeight: 700,
                            }}
                            title="সরাসরি কনফার্ম করুন"
                          >
                            ✓ Confirm
                          </button>
                        )}
                        {(currentCanonical === 'Pending' || currentCanonical === 'Confirmed') && (
                          <button
                            type="button"
                            onClick={() => openHoldModal(o)}
                            disabled={isUpdatingThis}
                            style={{
                              padding: '4px 9px',
                              fontSize: '0.78rem',
                              border: '1px solid #fdba74',
                              borderRadius: 4,
                              background: '#ffedd5',
                              color: '#c2410c',
                              cursor: 'pointer',
                              fontWeight: 600,
                            }}
                            title="হোল্ড ও ফলোআপ তারিখ সেট করুন"
                          >
                            ⏸ Hold
                          </button>
                        )}
                        <button
                          onClick={() => handleViewOrder(o.id)}
                          disabled={detailLoading}
                          style={{ padding: '4px 10px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: detailLoading ? 'wait' : 'pointer', fontWeight: 500 }}
                        >
                          View
                        </button>
                        <button
                          onClick={() => handlePrintSingle(o)}
                          style={{ padding: '4px 10px', fontSize: '0.8rem', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}
                          title="Print 3x3 label"
                        >
                          Print
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
              {orders.length === 0 && (
                <tr>
                  <td colSpan={8} style={{ padding: 30, textAlign: 'center', color: 'var(--color-text-muted)' }}>
                    কোন অর্ডার পাওয়া যায়নি (No orders found)
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Floating Bulk Action Bar */}
      {selectedIds.size > 0 && (
        <div
          className="bottom-[74px] lg:bottom-6"
          style={{
            position: 'fixed',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 150,
            background: '#0f172a',
            color: '#fff',
            padding: '10px 18px',
            borderRadius: '14px',
            boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.4), 0 8px 10px -6px rgba(0, 0, 0, 0.3)',
            border: '1px solid rgba(255, 255, 255, 0.1)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
            maxWidth: '92vw',
            flexWrap: 'wrap',
            animation: 'fadeIn 0.2s ease-out',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, paddingRight: 8, borderRight: '1px solid rgba(255, 255, 255, 0.15)' }}>
            <span style={{ fontWeight: 800, fontSize: '0.9rem', color: '#38bdf8' }}>
              {selectedIds.size}
            </span>
            <span style={{ fontSize: '0.82rem', color: '#cbd5e1' }}>অর্ডার নির্বাচিত</span>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => handleBulkStatusChange('Confirmed')}
              disabled={bulkUpdating}
              style={{
                padding: '6px 14px',
                fontSize: '0.8rem',
                borderRadius: 8,
                background: '#0284c7',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: bulkUpdating ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>✓</span> Mark as Confirmed
            </button>

            <button
              type="button"
              onClick={() => handleBulkStatusChange('Shipped')}
              disabled={bulkUpdating}
              style={{
                padding: '6px 14px',
                fontSize: '0.8rem',
                borderRadius: 8,
                background: '#7c3aed',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: bulkUpdating ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>📦</span> Mark as Shipped
            </button>

            <button
              type="button"
              onClick={() => handleBulkStatusChange('Delivered')}
              disabled={bulkUpdating}
              style={{
                padding: '6px 14px',
                fontSize: '0.8rem',
                borderRadius: 8,
                background: '#16a34a',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: bulkUpdating ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>🚚</span> Mark as Delivered
            </button>

            <button
              type="button"
              onClick={() => handleBulkStatusChange('Cancelled')}
              disabled={bulkUpdating}
              style={{
                padding: '6px 14px',
                fontSize: '0.8rem',
                borderRadius: 8,
                background: '#dc2626',
                color: '#fff',
                border: 'none',
                fontWeight: 600,
                cursor: bulkUpdating ? 'not-allowed' : 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <span>✕</span> Cancel Selected
            </button>

            <button
              type="button"
              onClick={() => setShowBulkPrint(true)}
              style={{
                padding: '6px 12px',
                fontSize: '0.8rem',
                borderRadius: 8,
                background: 'rgba(255, 255, 255, 0.12)',
                color: '#fff',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                fontWeight: 500,
                cursor: 'pointer',
              }}
            >
              🖨️ Print Labels
            </button>

            <button
              type="button"
              onClick={() => setSelectedIds(new Set())}
              style={{
                padding: '6px 10px',
                fontSize: '0.78rem',
                borderRadius: 8,
                background: 'transparent',
                color: '#94a3b8',
                border: 'none',
                cursor: 'pointer',
              }}
            >
              বাতিল (Clear)
            </button>
          </div>
        </div>
      )}

      <style>{`
        @keyframes spin { to { transform: rotate(360deg); } }
        @keyframes fadeIn { from { opacity: 0; transform: translateY(-6px); } to { opacity: 1; transform: translateY(0); } }
      `}</style>

      {/* Selected Order Details Modal */}
      {selectedOrder && (
        <div
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 200,
          }}
          onClick={() => setSelectedOrder(null)}
        >
          <div
            style={{
              background: '#fff',
              borderRadius: 'var(--radius-lg)',
              padding: 'var(--space-xl)',
              maxWidth: 620,
              width: '90%',
              maxHeight: '84vh',
              overflow: 'auto',
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 'var(--space-md)' }}>
              <div>
                <h2 style={{ fontSize: '1.25rem', fontWeight: 800, margin: 0 }}>Order {selectedOrder.orderNumber}</h2>
                {selectedOrder.trackingCode && (
                  <div style={{ fontSize: '0.78rem', color: 'var(--color-text-muted)' }}>Tracking: {selectedOrder.trackingCode}</div>
                )}
              </div>
              <button onClick={() => handlePrintSingle(selectedOrder)} style={{ ...btnBase, fontSize: '0.8rem' }}>
                Print Label
              </button>
            </div>

            {/* Customer & Order Details card */}
            <div style={{ background: '#f8fafc', padding: '12px 14px', borderRadius: 'var(--radius-md)', border: '1px solid var(--color-border)', marginBottom: 'var(--space-md)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: 0, color: 'var(--color-text-main, #333)' }}>Customer & Order Details</h3>
                {!editingCustomer ? (
                  <button
                    type="button"
                    onClick={() => startEditCustomer(selectedOrder)}
                    style={{ padding: '4px 12px', fontSize: '0.78rem', background: 'var(--color-primary)', color: '#fff', border: 'none', borderRadius: 4, cursor: 'pointer', fontWeight: 600 }}
                  >
                    Edit Order Details
                  </button>
                ) : null}
              </div>

              {editingCustomer ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                    1. Customer Information
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 2 }}>Customer Name *</label>
                    <input
                      value={customerForm.customerName}
                      onChange={(e) => setCustomerForm({ ...customerForm, customerName: e.target.value })}
                      style={{ width: '100%', padding: '6px 10px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.85rem' }}
                    />
                  </div>
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 8 }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 2 }}>Phone Number *</label>
                      <input
                        value={customerForm.customerPhone}
                        onChange={(e) => setCustomerForm({ ...customerForm, customerPhone: e.target.value })}
                        placeholder="01XXXXXXXXX"
                        style={{ width: '100%', padding: '6px 10px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.85rem' }}
                      />
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 2 }}>District / Area (Optional)</label>
                      <input
                        value={customerForm.districtArea}
                        onChange={(e) => setCustomerForm({ ...customerForm, districtArea: e.target.value })}
                        placeholder="e.g. Dhaka, Mirpur"
                        style={{ width: '100%', padding: '6px 10px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.85rem' }}
                      />
                    </div>
                  </div>
                  <div>
                    <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 2 }}>Full Delivery Address *</label>
                    <textarea
                      value={customerForm.address}
                      onChange={(e) => setCustomerForm({ ...customerForm, address: e.target.value })}
                      rows={2}
                      style={{ width: '100%', padding: '6px 10px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.85rem', resize: 'vertical' }}
                    />
                  </div>

                  <div style={{ borderTop: '1px solid var(--color-border)', paddingTop: 10 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <div style={{ fontSize: '0.8rem', fontWeight: 700, color: '#475569', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                        2. Edit Items, Pricing & Total
                      </div>
                      <span style={{ fontSize: '0.72rem', color: 'var(--color-text-muted)' }}>Live recalculation active</span>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8, background: '#ffffff', padding: 10, borderRadius: 6, border: '1px solid #e2e8f0' }}>
                      {editItems.map((it, i) => (
                        <div key={i} style={{ display: 'grid', gridTemplateColumns: 'minmax(120px, 2fr) 70px 100px 90px', gap: 8, alignItems: 'center', fontSize: '0.82rem', borderBottom: i < editItems.length - 1 ? '1px dashed #e2e8f0' : 'none', paddingBottom: 8 }}>
                          <div>
                            <div style={{ fontWeight: 600 }}>{it.productName}</div>
                            {it.sku && <div style={{ fontSize: '0.72rem', color: '#64748b' }}>SKU: {it.sku}</div>}
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', marginBottom: 2 }}>Qty</label>
                            <input
                              type="number"
                              min="1"
                              value={it.quantity}
                              onChange={(e) => handleItemQtyChange(i, parseInt(e.target.value, 10))}
                              style={{ width: '100%', padding: '4px 6px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.8rem' }}
                            />
                          </div>
                          <div>
                            <label style={{ display: 'block', fontSize: '0.68rem', color: '#64748b', marginBottom: 2 }}>Price (৳)</label>
                            <input
                              type="number"
                              min="0"
                              step="any"
                              value={it.unitPrice}
                              onChange={(e) => handleItemPriceChange(i, parseFloat(e.target.value))}
                              style={{ width: '100%', padding: '4px 6px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.8rem', fontWeight: 600 }}
                            />
                          </div>
                          <div style={{ textAlign: 'right' }}>
                            <div style={{ fontSize: '0.68rem', color: '#64748b', marginBottom: 2 }}>Line Total</div>
                            <div style={{ fontWeight: 700, color: 'var(--color-accent)' }}>{formatTaka(it.lineTotal)}</div>
                          </div>
                        </div>
                      ))}

                      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10, marginTop: 6, paddingTop: 8, borderTop: '1px solid #e2e8f0' }}>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 600, marginBottom: 2 }}>Delivery Charge (৳)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={editDeliveryCharge}
                            onChange={(e) => handleDeliveryChargeChange(parseFloat(e.target.value))}
                            style={{ width: '100%', padding: '6px 8px', border: '1px solid var(--color-border)', borderRadius: 4, fontSize: '0.85rem' }}
                          />
                        </div>
                        <div>
                          <label style={{ display: 'block', fontSize: '0.75rem', fontWeight: 700, marginBottom: 2, color: 'var(--color-accent)' }}>Total Amount (৳)</label>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={editTotal}
                            onChange={(e) => handleTotalChange(parseFloat(e.target.value))}
                            style={{ width: '100%', padding: '6px 8px', border: '2px solid var(--color-accent)', borderRadius: 4, fontSize: '0.92rem', fontWeight: 800, color: 'var(--color-accent)' }}
                          />
                        </div>
                      </div>
                      <div style={{ fontSize: '0.72rem', color: '#64748b', fontStyle: 'italic', marginTop: 2 }}>
                        Formula: Total = (Product Price × Quantity) + Delivery Charge. You can adjust the product unit price, delivery charge, or customize the Total directly.
                      </div>
                    </div>
                  </div>

                  {customerError && (
                    <div style={{ color: 'var(--color-danger)', fontSize: '0.75rem', fontWeight: 600 }}>{customerError}</div>
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                    <button
                      type="button"
                      onClick={handleSaveCustomer}
                      disabled={customerSaving}
                      style={{ padding: '7px 16px', fontSize: '0.82rem', background: 'var(--color-success)', color: '#fff', border: 'none', borderRadius: 4, cursor: customerSaving ? 'not-allowed' : 'pointer', fontWeight: 700 }}
                    >
                      {customerSaving ? 'Saving...' : 'Save Order Details'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingCustomer(false)}
                      disabled={customerSaving}
                      style={{ padding: '7px 14px', fontSize: '0.82rem', background: '#fff', color: '#333', border: '1px solid #ccc', borderRadius: 4, cursor: 'pointer' }}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '8px 16px', fontSize: '0.85rem' }}>
                  <div><strong>Customer:</strong> {selectedOrder.customerName}</div>
                  <div><strong>Phone:</strong> {selectedOrder.customerPhone} <PhoneActions phone={selectedOrder.customerPhone} /></div>
                  <div style={{ gridColumn: '1 / -1' }}><strong>Address:</strong> {selectedOrder.address}</div>
                  {selectedOrder.districtArea && <div><strong>District/Area:</strong> {selectedOrder.districtArea}</div>}
                </div>
              )}
              {/* Order Guard Fraud Report Card */}
              <OrderGuardBadge
                phone={selectedOrder.customerPhone}
                stats={fraudReports[selectedOrder.customerPhone]}
                loading={Boolean(fraudLoadingMap[selectedOrder.customerPhone])}
                onRefresh={() => handleRefreshFraud(selectedOrder.customerPhone)}
                showModalCard
              />
            </div>

            <div className="grid-2" style={{ gap: 'var(--space-md)', marginBottom: 'var(--space-lg)' }}>
              <div>
                <strong>Total:</strong> <span style={{ fontSize: '1.05rem', fontWeight: 800, color: 'var(--color-accent)' }}>{formatTaka(selectedOrder.total)}</span>
                {selectedOrder.deliveryCharge !== undefined && (
                  <div style={{ fontSize: '0.8rem', color: 'var(--color-text-muted)', marginTop: 2 }}>
                    (Delivery Charge: {formatTaka(selectedOrder.deliveryCharge)})
                  </div>
                )}
              </div>
              <div>
                <strong>Status:</strong>{' '}
                <span
                  style={{
                    padding: '3px 8px',
                    borderRadius: 6,
                    fontSize: '0.78rem',
                    fontWeight: 700,
                    background: STATUS_CONFIG[canonicalStatus(selectedOrder.status)]?.bg || '#f1f5f9',
                    color: STATUS_CONFIG[canonicalStatus(selectedOrder.status)]?.color || '#333',
                  }}
                >
                  {canonicalStatus(selectedOrder.status)} ({STATUS_CONFIG[canonicalStatus(selectedOrder.status)]?.bnLabel})
                </span>
              </div>
              <div>
                <strong>Payment:</strong>{' '}
                {selectedOrder.paymentStatus === 'PaidOnDelivery'
                  ? 'Paid (COD)'
                  : (selectedOrder.paymentStatus || 'Pending')}
              </div>
              <div><strong>Order Date:</strong> {new Date(selectedOrder.createdAt).toLocaleString()}</div>
            </div>

            <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-sm)' }}>Items</h3>
            {(selectedOrder.items || []).map((item, i) => (
              <div key={i} style={{ padding: '4px 0', fontSize: '0.9rem', display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #e2e8f0' }}>
                <span>
                  {item.productName} x {item.quantity}{' '}
                  <span style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>
                    (@ {formatTaka(item.unitPrice)})
                  </span>{' '}
                  {item.sku && <span style={{ color: 'var(--color-text-muted)', fontSize: '0.8rem' }}>({item.sku})</span>}
                </span>
                <span style={{ fontWeight: 600 }}>{formatTaka(item.lineTotal)}</span>
              </div>
            ))}

            {/* Steadfast Courier Dispatch */}
            <div
              style={{
                marginTop: 'var(--space-md)',
                padding: '12px 14px',
                borderRadius: 'var(--radius-md)',
                border: '1px solid #c7d2fe',
                background: '#eef2ff',
              }}
            >
              <h3 style={{ fontSize: '0.95rem', fontWeight: 700, margin: '0 0 10px', color: '#3730a3' }}>
                🚚 Steadfast Courier
              </h3>
              {selectedOrder.consignmentId ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                  <div style={{ fontSize: '0.82rem', color: '#374151' }}>
                    <strong>Consignment ID:</strong>{' '}
                    <span style={{ fontFamily: 'monospace', background: '#e0e7ff', padding: '1px 6px', borderRadius: 4 }}>
                      {selectedOrder.consignmentId}
                    </span>
                  </div>
                  {selectedOrder.steadfastTrackingCode && (
                    <div style={{ fontSize: '0.82rem', color: '#374151' }}>
                      <strong>Tracking Code:</strong>{' '}
                      <span style={{ fontFamily: 'monospace', background: '#e0e7ff', padding: '1px 6px', borderRadius: 4 }}>
                        {selectedOrder.steadfastTrackingCode}
                      </span>
                    </div>
                  )}
                  <div style={{ fontSize: '0.75rem', color: '#6366f1', marginTop: 4, fontWeight: 600 }}>
                    ✓ Already dispatched to Steadfast
                  </div>
                </div>
              ) : (
                <div>
                  <div style={{ fontSize: '0.8rem', color: '#4b5563', marginBottom: 8 }}>
                    COD Amount: <strong>{formatTaka(selectedOrder.total)}</strong> · {selectedOrder.customerPhone}
                  </div>
                  <button
                    type="button"
                    disabled={steadfastLoading}
                    onClick={() => handleSendToSteadfast(selectedOrder)}
                    style={{
                      padding: '8px 18px',
                      fontSize: '0.85rem',
                      fontWeight: 700,
                      background: steadfastLoading ? '#a5b4fc' : '#4f46e5',
                      color: '#fff',
                      border: 'none',
                      borderRadius: 6,
                      cursor: steadfastLoading ? 'not-allowed' : 'pointer',
                      transition: 'background 0.15s',
                    }}
                  >
                    {steadfastLoading ? '⏳ Sending...' : '📦 Send to Steadfast'}
                  </button>
                </div>
              )}
            </div>

            <h3 style={{ fontSize: '1rem', marginTop: 'var(--space-md)', marginBottom: 'var(--space-sm)' }}>Internal Note</h3>
            <textarea
              value={internalNote}
              onChange={(e) => setInternalNote(e.target.value)}
              placeholder="Add internal staff note..."
              rows={3}
              style={{ width: '100%', padding: '8px', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', resize: 'vertical', marginBottom: 'var(--space-sm)' }}
            />
            <button onClick={() => handleSaveNote(selectedOrder.id)} disabled={noteSaving} style={{ padding: '6px 12px', fontSize: '0.8rem', background: 'var(--color-primary)', color: '#fff', border: 'none', borderRadius: 4, marginBottom: 'var(--space-lg)', cursor: 'pointer' }}>
              {noteSaving ? 'Saving...' : 'Save Note'}
            </button>

            <h3 style={{ fontSize: '1rem', marginBottom: 'var(--space-sm)' }}>Status History</h3>
            {(selectedOrder.history || []).map((h, i) => (
              <div key={i} style={{ padding: '4px 0', fontSize: '0.82rem', color: 'var(--color-text-muted)' }}>
                <strong>{canonicalStatus(h.toStatus)}</strong> - {new Date(h.createdAt).toLocaleString()}
                {h.note && ` — ${h.note}`}
              </div>
            ))}

            <h3 style={{ fontSize: '1rem', marginTop: 'var(--space-md)', marginBottom: 'var(--space-sm)' }}>Move Status</h3>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
              {CANONICAL_STATUSES.filter((s) => s !== canonicalStatus(selectedOrder.status)).map((s) => (
                <button
                  key={s}
                  onClick={() => handleStatusChange(selectedOrder.id, s, selectedOrder.version)}
                  style={{
                    padding: '6px 12px',
                    fontSize: '0.8rem',
                    background: STATUS_CONFIG[s]?.bg || '#f1f5f9',
                    color: STATUS_CONFIG[s]?.color || '#333',
                    border: `1px solid ${STATUS_CONFIG[s]?.color || '#ccc'}40`,
                    borderRadius: 6,
                    cursor: 'pointer',
                    fontWeight: 600,
                  }}
                >
                  Move to {s}
                </button>
              ))}
            </div>

            <button onClick={() => setSelectedOrder(null)} style={{ marginTop: 'var(--space-lg)', padding: '8px 16px', border: '1px solid var(--color-border)', borderRadius: 4, background: '#fff', cursor: 'pointer' }}>
              Close
            </button>
          </div>
        </div>
      )}

      {/* Hold Reason & Follow-up Modal */}
      {holdTarget && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 350,
            background: 'rgba(15, 23, 42, 0.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
          onClick={() => {
            if (!holdSaving) setHoldTarget(null);
          }}
        >
          <form
            onSubmit={confirmHoldOrder}
            onClick={(e) => e.stopPropagation()}
            style={{
              background: '#fff',
              borderRadius: 'var(--radius-lg)',
              padding: '22px 24px',
              maxWidth: 460,
              width: '100%',
              boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.25)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 12 }}>
              <h2 style={{ fontSize: '1.1rem', fontWeight: 800, margin: 0, color: '#9a3412' }}>
                ⏸ অর্ডার হোল্ড করুন (Mark On Hold)
              </h2>
              <button
                type="button"
                disabled={holdSaving}
                onClick={() => setHoldTarget(null)}
                style={{ border: 'none', background: 'none', fontSize: '1.1rem', cursor: 'pointer', color: '#64748b' }}
              >
                ✕
              </button>
            </div>

            <div
              style={{
                padding: '8px 10px',
                background: '#fff7ed',
                border: '1px solid #fed7aa',
                borderRadius: 6,
                fontSize: '0.84rem',
                marginBottom: 14,
                color: '#7c2d12',
              }}
            >
              অর্ডার: <strong>{holdTarget.orderNumber || holdTarget.orderId}</strong>
              {holdTarget.customerName ? ` — ${holdTarget.customerName}` : ''}
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: 6, color: '#0f172a' }}>
                হোল্ডের কারণ (Hold Note / Reason) <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <textarea
                value={holdNote}
                onChange={(e) => {
                  setHoldNote(e.target.value);
                  if (holdError) setHoldError('');
                }}
                placeholder="যেমন: ৩ দিন পর পাঠাতে বলেছে / বেতন পাওয়ার পর নেবে / বর্তমানে ভ্রমণে আছেন..."
                rows={3}
                autoFocus
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  fontSize: '0.88rem',
                  border: `1px solid ${holdError ? '#ef4444' : 'var(--color-border)'}`,
                  borderRadius: 'var(--radius-sm)',
                  resize: 'vertical',
                  boxSizing: 'border-box',
                }}
              />
            </div>

            <div style={{ marginBottom: 14 }}>
              <label style={{ display: 'block', fontSize: '0.85rem', fontWeight: 700, marginBottom: 6, color: '#0f172a' }}>
                ফলোআপ তারিখ (Follow-up Date)
              </label>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
                <input
                  type="date"
                  value={holdFollowUpDate}
                  min={getTodayStr()}
                  onChange={(e) => setHoldFollowUpDate(e.target.value)}
                  style={{
                    padding: '7px 10px',
                    fontSize: '0.85rem',
                    border: '1px solid var(--color-border)',
                    borderRadius: 'var(--radius-sm)',
                    flex: '1 1 160px',
                  }}
                />
                <button
                  type="button"
                  onClick={() => setHoldFollowUpDate(addDaysStr(1))}
                  style={{ ...btnBase, padding: '5px 9px', fontSize: '0.75rem' }}
                >
                  আগামীকাল
                </button>
                <button
                  type="button"
                  onClick={() => setHoldFollowUpDate(addDaysStr(3))}
                  style={{ ...btnBase, padding: '5px 9px', fontSize: '0.75rem' }}
                >
                  ৩ দিন পর
                </button>
                <button
                  type="button"
                  onClick={() => setHoldFollowUpDate(addDaysStr(7))}
                  style={{ ...btnBase, padding: '5px 9px', fontSize: '0.75rem' }}
                >
                  ৭ দিন পর
                </button>
              </div>
            </div>

            {holdError && (
              <div style={{ fontSize: '0.82rem', color: '#dc2626', fontWeight: 600, marginBottom: 12 }}>
                ⚠️ {holdError}
              </div>
            )}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 16 }}>
              <button
                type="button"
                disabled={holdSaving}
                onClick={() => setHoldTarget(null)}
                style={{ ...btnBase, padding: '8px 16px' }}
              >
                বাতিল (Cancel)
              </button>
              <button
                type="submit"
                disabled={holdSaving}
                style={{
                  ...btnBase,
                  padding: '8px 18px',
                  background: holdSaving ? '#fdba74' : '#ea580c',
                  color: '#fff',
                  borderColor: '#c2410c',
                  fontWeight: 700,
                  cursor: holdSaving ? 'not-allowed' : 'pointer',
                }}
              >
                {holdSaving ? 'সেভ হচ্ছে...' : 'হোল্ড করুন (Confirm Hold)'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Confirmation Modal */}
      {pendingStatus && (
        <ConfirmModal
          open={!!pendingStatus}
          title="Confirm Status Change"
          description={`Change order status to "${pendingStatus.toStatus}"?`}
          confirmLabel="Confirm"
          confirmColor="var(--color-accent)"
          loading={statusChanging}
          loadingLabel="Updating..."
          onConfirm={confirmStatusChange}
          onCancel={() => {
            if (!statusChanging) setPendingStatus(null);
          }}
        />
      )}

      {/* Bulk Print Modal */}
      {showBulkPrint && (
        <div style={{ position: 'fixed', inset: 0, zIndex: 300, background: 'rgba(0,0,0,0.5)', display: 'flex', alignItems: 'center', justifyContent: 'center' }} onClick={() => setShowBulkPrint(false)}>
          <div style={{ background: '#fff', borderRadius: 'var(--radius-lg)', padding: 'var(--space-xl)', maxWidth: 440, width: '90%' }} onClick={(e) => e.stopPropagation()}>
            <h2 style={{ fontSize: '1.15rem', marginBottom: 'var(--space-sm)', fontWeight: 800 }}>Print Shipping Labels</h2>
            <p style={{ fontSize: '0.9rem', color: 'var(--color-text-muted)', marginBottom: 'var(--space-md)' }}>
              Print shipping labels for {selectedOrders.length} selected order{selectedOrders.length !== 1 ? 's' : ''}. Each label is 3×3 inches with barcodes.
            </p>
            <div style={{ maxHeight: 200, overflow: 'auto', marginBottom: 'var(--space-md)', border: '1px solid var(--color-border)', borderRadius: 'var(--radius-sm)', padding: 8 }}>
              {selectedOrders.map((o) => (
                <div key={o.id} style={{ padding: '4px 0', fontSize: '0.85rem', borderBottom: '1px solid var(--color-border)' }}>
                  <strong>{o.orderNumber}</strong> — {o.customerName} ({o.customerPhone})
                </div>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button onClick={() => setShowBulkPrint(false)} style={{ ...btnBase }}>Cancel</button>
              <button onClick={handleBulkPrint} style={{ ...btnBase, background: '#10b981', color: '#fff', borderColor: '#10b981' }}>
                Print {selectedOrders.length} Label{selectedOrders.length !== 1 ? 's' : ''}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
