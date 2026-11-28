'use client';

import { useEffect, useState, useCallback } from 'react';
import Link from 'next/link';
import { apiFetch } from '../lib/api';
import {
  AreaChart, Area, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  PieChart, Pie, Cell,
  LineChart, Line,
  BarChart, Bar,
} from 'recharts';
import {
  DollarSign,
  Calendar,
  ShoppingCart,
  Percent,
  PackageCheck,
  Clock,
  ShoppingBag,
  Boxes,
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Truck,
  XCircle,
} from 'lucide-react';

const STATUS_COLORS: Record<string, string> = {
  DELIVERED: '#0E8A44',
  Delivered: '#0E8A44',
  delivered: '#0E8A44',

  CONFIRMED: '#2563EB',
  Confirmed: '#2563EB',
  confirmed: '#2563EB',

  COURIER_SUBMITTED: '#7C3AED',
  CourierSubmitted: '#7C3AED',
  courier_submitted: '#7C3AED',

  PENDING: '#F59E0B',
  Pending: '#F59E0B',
  pending: '#F59E0B',

  RETURNED: '#F97316',
  Returned: '#F97316',
  returned: '#F97316',

  CANCELLED: '#EF4444',
  Cancelled: '#EF4444',
  cancelled: '#EF4444',

  IN_PROGRESS: '#06B6D4',
  InProgress: '#06B6D4',

  ON_HOLD: '#E11D48',
  OnHold: '#E11D48',

  NEW: '#3B82F6',
  New: '#3B82F6',
};

function getStatusColor(status: string): string {
  if (STATUS_COLORS[status]) return STATUS_COLORS[status];
  const normalized = status.toUpperCase().replace(/\s+/g, '_');
  return STATUS_COLORS[normalized] || '#6B7280';
}

function formatStatusLabel(status: string): string {
  const map: Record<string, string> = {
    DELIVERED: 'Delivered',
    Delivered: 'Delivered',
    CONFIRMED: 'Confirmed',
    Confirmed: 'Confirmed',
    COURIER_SUBMITTED: 'Courier Submitted',
    CourierSubmitted: 'Courier Submitted',
    PENDING: 'Pending',
    Pending: 'Pending',
    RETURNED: 'Returned',
    Returned: 'Returned',
    CANCELLED: 'Cancelled',
    Cancelled: 'Cancelled',
    IN_PROGRESS: 'In Progress',
    InProgress: 'In Progress',
    ON_HOLD: 'On Hold',
    OnHold: 'On Hold',
    NEW: 'New',
    New: 'New',
  };
  return map[status] || status;
}

function formatTaka(amount: number): string {
  return `৳${Number(amount || 0).toLocaleString('en-BD', { minimumFractionDigits: 0, maximumFractionDigits: 0 })}`;
}

function formatDate(dateStr: string): string {
  try {
    const d = new Date(dateStr);
    return d.toLocaleDateString('en-BD', { month: 'short', day: 'numeric' });
  } catch {
    return dateStr;
  }
}

interface DashboardData {
  summary: {
    totalOrders: number;
    todayOrders: number;
    pendingOrders: number;
    deliveredOrders: number;
    cancelledOrders: number;
    returnedOrders: number;
    totalProducts: number;
    activeProducts: number;
    totalCategories: number;
    totalRevenue: number;
    todayRevenue: number;
    lowStockProducts?: number;
  };
  ordersByStatus: Array<{ status: string; count: number }>;
  revenueByDay: Array<{ date: string; revenue: number; orders: number }>;
  topProducts: Array<{ name: string; totalSold: number; revenue: number; category: string }>;
  categoryPerformance: Array<{ category: string; productCount: number; totalSold: number; revenue: number }>;
  recentOrders: Array<{
    id: string;
    orderNumber: string;
    customerName: string;
    customerPhone: string;
    total: number;
    status: string;
    deliveryMethod: string | null;
    createdAt: string;
    items: Array<{ productName: string; quantity: number }>;
  }>;
}

type Period = '7' | '30' | '90';

function SkeletonCard() {
  return (
    <div style={{
      background: '#fff',
      borderRadius: 12,
      border: '1px solid #E5E7EB',
      padding: '16px 18px',
      display: 'flex',
      alignItems: 'center',
      gap: 14,
    }}>
      <div style={{
        width: 44,
        height: 44,
        borderRadius: 10,
        background: 'linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)',
        backgroundSize: '200% 100%',
        animation: 'shimmer 1.5s infinite',
      }} />
      <div style={{ flex: 1 }}>
        <div style={{
          width: '50%',
          height: 12,
          marginBottom: 8,
          borderRadius: 4,
          background: 'linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)',
          backgroundSize: '200% 100%',
          animation: 'shimmer 1.5s infinite',
        }} />
        <div style={{
          width: '75%',
          height: 22,
          borderRadius: 4,
          background: 'linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)',
          backgroundSize: '200% 100%',
          animation: 'shimmer 1.5s infinite',
        }} />
      </div>
    </div>
  );
}

function SkeletonChart() {
  return (
    <div style={{
      background: '#fff',
      borderRadius: 12,
      border: '1px solid #E5E7EB',
      padding: '20px',
    }}>
      <div style={{
        width: '35%',
        height: 16,
        marginBottom: 16,
        borderRadius: 4,
        background: 'linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)',
        backgroundSize: '200% 100%',
        animation: 'shimmer 1.5s infinite',
      }} />
      <div style={{
        width: '100%',
        height: 220,
        borderRadius: 8,
        background: 'linear-gradient(90deg, #f0f0f0 25%, #e8e8e8 50%, #f0f0f0 75%)',
        backgroundSize: '200% 100%',
        animation: 'shimmer 1.5s infinite',
      }} />
    </div>
  );
}

export default function AdminDashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [period, setPeriod] = useState<Period>('7');

  const fetchData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const result = await apiFetch<DashboardData>(
        `/api/admin/analytics?period=${period}`,
      );
      setData(result);
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : 'Failed to load dashboard';
      setError(message);
    } finally {
      setLoading(false);
    }
  }, [period]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const summary = data?.summary;

  const totalRevenue = summary?.totalRevenue ?? 0;
  const todayRevenue = summary?.todayRevenue ?? 0;
  const totalOrders = summary?.totalOrders ?? 0;
  const deliveredOrders = summary?.deliveredOrders ?? 0;
  const returnedOrders = summary?.returnedOrders ?? 0;
  const cancelledOrders = summary?.cancelledOrders ?? 0;
  const pendingOrders = summary?.pendingOrders ?? 0;
  const activeProducts = summary?.activeProducts ?? 0;
  const lowStockCount = summary?.lowStockProducts ?? 0;

  const confirmedOrders = (data?.ordersByStatus || []).find(
    (o) => o.status.toLowerCase() === 'confirmed'
  )?.count ?? 0;

  const courierOrders = (data?.ordersByStatus || []).find(
    (o) => o.status.toLowerCase().includes('courier')
  )?.count ?? 0;

  // Average Order Value (AOV): Total Revenue / valid orders
  const validOrderCount = deliveredOrders > 0 ? deliveredOrders : (totalOrders - cancelledOrders);
  const aov = validOrderCount > 0 ? Math.round(totalRevenue / validOrderCount) : 0;

  // Delivery Success Rate (%): Delivered / (Delivered + Returned + Cancelled)
  const concludedOrders = deliveredOrders + returnedOrders + cancelledOrders;
  const deliverySuccessRate = concludedOrders > 0
    ? ((deliveredOrders / concludedOrders) * 100).toFixed(1)
    : totalOrders > 0
    ? ((deliveredOrders / totalOrders) * 100).toFixed(1)
    : '100.0';

  const totalStatusOrders = (data?.ordersByStatus || []).reduce((sum, item) => sum + item.count, 0);

  const summaryCards = [
    {
      label: 'Total Revenue',
      sublabel: 'মোট লাইফটাইম আয়',
      value: summary ? formatTaka(totalRevenue) : '৳0',
      color: '#0E8A44',
      icon: DollarSign,
    },
    {
      label: "Today's Revenue",
      sublabel: 'আজকের মোট বিক্রি',
      value: summary ? formatTaka(todayRevenue) : '৳0',
      color: '#10B981',
      icon: Calendar,
    },
    {
      label: "Today's Orders",
      sublabel: 'আজকের নতুন অর্ডার',
      value: summary?.todayOrders ?? 0,
      color: '#2563EB',
      icon: ShoppingCart,
    },
    {
      label: 'Average Order Value (AOV)',
      sublabel: 'গড় অর্ডার মূল্য',
      value: formatTaka(aov),
      color: '#059669',
      icon: Percent,
    },
    {
      label: 'Delivery Success Rate',
      sublabel: 'সফল ডেলিভারি অনুপাত',
      value: `${deliverySuccessRate}%`,
      color: '#0E8A44',
      icon: PackageCheck,
    },
    {
      label: 'Delivered Orders',
      sublabel: 'সফলভাবে পৌঁছেছে',
      value: deliveredOrders,
      color: '#16A34A',
      icon: PackageCheck,
    },
    {
      label: 'Pending Orders',
      sublabel: 'প্রসেসিং অপেক্ষমাণ',
      value: pendingOrders,
      color: '#F59E0B',
      icon: Clock,
    },
    {
      label: 'Total Orders',
      sublabel: 'সর্বমোট অর্ডার সংখ্যা',
      value: totalOrders,
      color: '#6366F1',
      icon: ShoppingBag,
    },
    {
      label: 'Active Products',
      sublabel: 'লাইভ সক্রিয় পণ্য',
      value: activeProducts,
      color: '#8B5CF6',
      icon: Boxes,
    },
    {
      label: 'Stock Alerts',
      sublabel: 'কম বা শূন্য স্টক পণ্য',
      value: lowStockCount,
      color: '#EF4444',
      icon: AlertTriangle,
    },
  ];

  const activeCards = summaryCards;

  return (
    <>
      <style>{`
        @keyframes shimmer {
          0% { background-position: 200% 0; }
          100% { background-position: -200% 0; }
        }
      `}</style>
      <div className="admin-fade-in w-full max-w-full min-w-0 overflow-x-hidden p-3 sm:p-5 lg:p-7 mx-auto" style={{ maxWidth: 1440 }}>
        {/* Page Header */}
        <div className="w-full max-w-full min-w-0 mb-6 flex flex-col sm:flex-row justify-between items-start sm:items-center gap-3">
          <div className="min-w-0">
            <h1 className="text-xl sm:text-2xl lg:text-[1.75rem] font-extrabold text-gray-900 tracking-tight m-0">
              Dashboard Overview
            </h1>
            <p className="text-xs sm:text-sm text-gray-500 font-medium mt-1">
              Real-time analytics and performance metrics for Zyra Demo Store
            </p>
          </div>
          <div className="w-full sm:w-auto overflow-x-auto">
            <div className="inline-flex w-full sm:w-auto justify-between bg-white border border-gray-200 rounded-xl p-1 gap-1 shadow-sm">
              {(['7', '30', '90'] as Period[]).map((p) => {
                const active = period === p;
                return (
                  <button
                    key={p}
                    onClick={() => setPeriod(p)}
                    className={`flex-1 sm:flex-initial px-3.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                      active ? 'bg-[#0E8A44] text-white shadow-sm' : 'text-gray-600 hover:bg-gray-50'
                    }`}
                  >
                    Last {p} Days
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        {error && (
          <div style={{
            background: '#FEF2F2',
            border: '1px solid #F87171',
            borderRadius: 12,
            padding: '16px 20px',
            color: '#B91C1C',
            marginBottom: 24,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: 12,
          }}>
            <div>
              <p style={{ margin: 0, fontWeight: 700, fontSize: '0.95rem' }}>Failed to load dashboard data</p>
              <p style={{ margin: '2px 0 0', fontSize: '0.85rem' }}>{error}</p>
            </div>
            <button
              onClick={fetchData}
              style={{
                padding: '7px 16px',
                background: '#EF4444',
                color: '#fff',
                border: 'none',
                borderRadius: 8,
                fontSize: '13px',
                fontWeight: 600,
                cursor: 'pointer',
              }}
            >
              Retry
            </button>
          </div>
        )}

        {/* 10 High-Value KPI Summary Cards Grid */}
        <div className="w-full max-w-full min-w-0 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 xl:grid-cols-5 gap-3.5 sm:gap-4 mb-7">
          {loading
            ? Array.from({ length: 10 }).map((_, i) => <SkeletonCard key={i} />)
            : activeCards.map((card) => (
                <div
                  key={card.label}
                  className="admin-card-interactive"
                  style={{
                    background: '#FFFFFF',
                    borderRadius: 12,
                    border: '1px solid #E5E7EB',
                    padding: '16px 18px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: 14,
                    boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
                    position: 'relative',
                    overflow: 'hidden',
                  }}
                >
                  <div style={{
                    width: 44,
                    height: 44,
                    borderRadius: 10,
                    background: `${card.color}15`,
                    color: card.color,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}>
                    <card.icon size={22} strokeWidth={2.2} />
                  </div>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <p style={{
                      fontSize: '11px',
                      fontWeight: 700,
                      color: '#6B7280',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      margin: 0,
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {card.label}
                    </p>
                    <p style={{
                      fontSize: '22px',
                      fontWeight: 800,
                      color: '#111827',
                      margin: '2px 0 0',
                      lineHeight: 1.2,
                      letterSpacing: '-0.02em',
                    }}>
                      {card.value}
                    </p>
                    <p style={{
                      fontSize: '11.5px',
                      fontWeight: 500,
                      color: '#9CA3AF',
                      margin: '2px 0 0',
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                    }}>
                      {card.sublabel}
                    </p>
                  </div>
                </div>
              ))}
        </div>

        {/* Charts Section */}
        {/* Admin Charts Row 1: Revenue Trend + Color-Coded Orders by Status Donut */}
        <div className="w-full max-w-full min-w-0 grid grid-cols-1 lg:grid-cols-2 gap-5 mb-7">
              {/* Revenue Trend Area Chart */}
              <div className="admin-card-interactive" style={{
                background: '#FFFFFF',
                borderRadius: 12,
                border: '1px solid #E5E7EB',
                padding: '22px 24px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 }}>
                  <div>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#111827', margin: 0 }}>Revenue Trend</h2>
                    <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '2px 0 0' }}>Daily sales revenue performance</p>
                  </div>
                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#0E8A44', background: '#E8F5EE', padding: '3px 10px', borderRadius: 20 }}>
                    Period: {period}D
                  </span>
                </div>

                {loading ? (
                  <SkeletonChart />
                ) : data?.revenueByDay && data.revenueByDay.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <AreaChart data={data.revenueByDay} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
                      <defs>
                        <linearGradient id="revenueGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="0%" stopColor="#0E8A44" stopOpacity={0.35} />
                          <stop offset="100%" stopColor="#0E8A44" stopOpacity={0.02} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={formatDate}
                        tick={{ fontSize: 12, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 12, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => `৳${v >= 1000 ? `${(v / 1000).toFixed(0)}k` : v}`}
                      />
                      <Tooltip
                        formatter={(value) => [formatTaka(Number(value)), 'Revenue']}
                        labelFormatter={(label) => formatDate(String(label))}
                        contentStyle={{
                          borderRadius: 10,
                          border: '1px solid #E5E7EB',
                          boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                          fontSize: '0.85rem',
                          fontWeight: 600,
                          backgroundColor: '#fff',
                        }}
                      />
                      <Area
                        type="monotone"
                        dataKey="revenue"
                        stroke="#0E8A44"
                        strokeWidth={2.5}
                        fill="url(#revenueGrad)"
                      />
                    </AreaChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 260, color: '#9CA3AF', fontSize: '0.9rem' }}>
                    No revenue data available for this period
                  </div>
                )}
              </div>

              {/* Color-Coded Orders by Status Donut Chart */}
              <div className="admin-card-interactive" style={{
                background: '#FFFFFF',
                borderRadius: 12,
                border: '1px solid #E5E7EB',
                padding: '22px 24px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
                  <div>
                    <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#111827', margin: 0 }}>Orders by Status</h2>
                    <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '2px 0 0' }}>Distribution of active and completed orders</p>
                  </div>
                  <span style={{ fontSize: '12px', fontWeight: 700, color: '#111827', background: '#F3F4F6', padding: '3px 10px', borderRadius: 20 }}>
                    Total: {totalStatusOrders}
                  </span>
                </div>

                {loading ? (
                  <SkeletonChart />
                ) : data?.ordersByStatus && data.ordersByStatus.length > 0 ? (
                  <>
                    <ResponsiveContainer width="100%" height={210}>
                      <PieChart>
                        <Pie
                          data={data.ordersByStatus}
                          cx="50%"
                          cy="50%"
                          innerRadius={55}
                          outerRadius={85}
                          dataKey="count"
                          nameKey="status"
                          paddingAngle={3}
                        >
                          {data.ordersByStatus.map((entry, index) => (
                            <Cell
                              key={`cell-${index}`}
                              fill={getStatusColor(entry.status)}
                              stroke="#FFFFFF"
                              strokeWidth={2}
                            />
                          ))}
                        </Pie>
                        <Tooltip
                          formatter={(value, name) => {
                            const count = Number(value) || 0;
                            const pct = totalStatusOrders > 0 ? ((count / totalStatusOrders) * 100).toFixed(1) : 0;
                            return [`${count} orders (${pct}%)`, formatStatusLabel(String(name))];
                          }}
                          contentStyle={{
                            borderRadius: 10,
                            border: '1px solid #E5E7EB',
                            boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                            fontSize: '0.85rem',
                            fontWeight: 600,
                            backgroundColor: '#fff',
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>

                    {/* Status Badges with Exact Counts & Percentages */}
                    <div style={{
                      display: 'flex',
                      flexWrap: 'wrap',
                      gap: 8,
                      marginTop: 10,
                      paddingTop: 12,
                      borderTop: '1px solid #F3F4F6',
                    }}>
                      {data.ordersByStatus.map((entry) => {
                        const color = getStatusColor(entry.status);
                        const pct = totalStatusOrders > 0 ? ((entry.count / totalStatusOrders) * 100).toFixed(1) : 0;
                        return (
                          <div
                            key={entry.status}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              background: '#F9FAFB',
                              border: '1px solid #E5E7EB',
                              padding: '4px 10px',
                              borderRadius: 20,
                              fontSize: '12px',
                            }}
                          >
                            <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, flexShrink: 0 }} />
                            <span style={{ fontWeight: 600, color: '#374151' }}>{formatStatusLabel(entry.status)}:</span>
                            <span style={{ fontWeight: 700, color: '#111827' }}>{entry.count}</span>
                            <span style={{ color: '#6B7280', fontSize: '11px' }}>({pct}%)</span>
                          </div>
                        );
                      })}
                    </div>
                  </>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 260, color: '#9CA3AF', fontSize: '0.9rem' }}>
                    No status data available
                  </div>
                )}
              </div>
            </div>

            {/* Admin Charts Row 2: Order Trend + Top Products */}
            <div className="w-full max-w-full min-w-0 grid grid-cols-1 lg:grid-cols-2 gap-5 mb-7">
              {/* Order Trend Line Chart */}
              <div className="admin-card-interactive" style={{
                background: '#FFFFFF',
                borderRadius: 12,
                border: '1px solid #E5E7EB',
                padding: '22px 24px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              }}>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#111827', margin: 0, marginBottom: 4 }}>
                  Order Volume Trend
                </h2>
                <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '0 0 18px' }}>Daily order count activity</p>

                {loading ? (
                  <SkeletonChart />
                ) : data?.revenueByDay && data.revenueByDay.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <LineChart data={data.revenueByDay} margin={{ top: 5, right: 10, left: 10, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" />
                      <XAxis
                        dataKey="date"
                        tickFormatter={formatDate}
                        tick={{ fontSize: 12, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                      />
                      <YAxis
                        tick={{ fontSize: 12, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <Tooltip
                        formatter={(value) => [`${value} orders`, 'Orders Placed']}
                        labelFormatter={(label) => formatDate(String(label))}
                        contentStyle={{
                          borderRadius: 10,
                          border: '1px solid #E5E7EB',
                          boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                          fontSize: '0.85rem',
                          fontWeight: 600,
                          backgroundColor: '#fff',
                        }}
                      />
                      <Line
                        type="monotone"
                        dataKey="orders"
                        stroke="#2563EB"
                        strokeWidth={2.5}
                        dot={{ r: 3.5, fill: '#2563EB', strokeWidth: 2, stroke: '#fff' }}
                        activeDot={{ r: 6, fill: '#1D4ED8' }}
                      />
                    </LineChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 260, color: '#9CA3AF', fontSize: '0.9rem' }}>
                    No order trend data available
                  </div>
                )}
              </div>

              {/* Top Products Horizontal Bar Chart */}
              <div className="admin-card-interactive" style={{
                background: '#FFFFFF',
                borderRadius: 12,
                border: '1px solid #E5E7EB',
                padding: '22px 24px',
                boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
              }}>
                <h2 style={{ fontSize: '1.1rem', fontWeight: 700, color: '#111827', margin: 0, marginBottom: 4 }}>
                  Top Selling Products
                </h2>
                <p style={{ fontSize: '0.85rem', color: '#6B7280', margin: '0 0 18px' }}>By units sold in selected period</p>

                {loading ? (
                  <SkeletonChart />
                ) : data?.topProducts && data.topProducts.length > 0 ? (
                  <ResponsiveContainer width="100%" height={260}>
                    <BarChart
                      data={data.topProducts.slice(0, 5)}
                      layout="vertical"
                      margin={{ top: 0, right: 10, left: 0, bottom: 0 }}
                    >
                      <CartesianGrid strokeDasharray="3 3" stroke="#F3F4F6" horizontal={false} />
                      <XAxis
                        type="number"
                        tick={{ fontSize: 12, fill: '#6B7280' }}
                        axisLine={false}
                        tickLine={false}
                        allowDecimals={false}
                      />
                      <YAxis
                        type="category"
                        dataKey="name"
                        tick={{ fontSize: 12, fill: '#374151', fontWeight: 500 }}
                        axisLine={false}
                        tickLine={false}
                        width={130}
                      />
                      <Tooltip
                        formatter={(value, name) => {
                          if (name === 'totalSold') return [`${value} units`, 'Quantity Sold'];
                          if (name === 'revenue') return [formatTaka(Number(value)), 'Total Revenue'];
                          return [value, name];
                        }}
                        contentStyle={{
                          borderRadius: 10,
                          border: '1px solid #E5E7EB',
                          boxShadow: '0 8px 24px rgba(0,0,0,0.12)',
                          fontSize: '0.85rem',
                          fontWeight: 600,
                          backgroundColor: '#fff',
                        }}
                      />
                      <Bar dataKey="totalSold" fill="#0E8A44" radius={[0, 6, 6, 0]} barSize={20} />
                    </BarChart>
                  </ResponsiveContainer>
                ) : (
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: 260, color: '#9CA3AF', fontSize: '0.9rem' }}>
                    No product sales data available
                  </div>
                )}
              </div>
            </div>

        {/* Category Performance */}
        <div className="w-full max-w-full min-w-0 mb-7">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', margin: 0 }}>
              Category Performance
            </h2>
          </div>

          <div className="admin-card-interactive w-full max-w-full min-w-0" style={{
            background: '#FFFFFF',
            borderRadius: 12,
            border: '1px solid #E5E7EB',
            overflow: 'hidden',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}>
            {loading ? (
              <SkeletonChart />
            ) : data?.categoryPerformance && data.categoryPerformance.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                      <th style={{ textAlign: 'left', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Category
                      </th>
                      <th style={{ textAlign: 'right', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Products
                      </th>
                      <th style={{ textAlign: 'right', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Units Sold
                      </th>
                      <th style={{ textAlign: 'right', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                        Revenue
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.categoryPerformance.map((cat, idx) => (
                      <tr
                        key={cat.category}
                        style={{
                          borderBottom: idx < data.categoryPerformance.length - 1 ? '1px solid #F3F4F6' : 'none',
                          transition: 'background 0.15s ease',
                        }}
                      >
                        <td style={{ padding: '14px 18px', fontWeight: 600, color: '#111827', fontSize: '14.5px' }}>
                          {cat.category}
                        </td>
                        <td style={{ textAlign: 'right', padding: '14px 18px', color: '#4B5563', fontSize: '14.5px', fontWeight: 500 }}>
                          {cat.productCount}
                        </td>
                        <td style={{ textAlign: 'right', padding: '14px 18px', color: '#4B5563', fontSize: '14.5px', fontWeight: 600 }}>
                          {cat.totalSold}
                        </td>
                        <td style={{ textAlign: 'right', padding: '14px 18px', color: '#0E8A44', fontSize: '15px', fontWeight: 700 }}>
                          {formatTaka(cat.revenue)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>No category data available</div>
            )}
          </div>
        </div>

        {/* Recent Orders */}
        <div className="w-full max-w-full min-w-0 mb-7">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 }}>
            <h2 style={{ fontSize: '1.2rem', fontWeight: 800, color: '#111827', margin: 0 }}>
              Recent Orders
            </h2>
            <Link
              href="/admin/orders"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
                color: '#0E8A44',
                fontSize: '14px',
                fontWeight: 700,
                textDecoration: 'none',
              }}
            >
              <span>View All Orders</span>
              <ArrowRight size={16} />
            </Link>
          </div>

          <div className="admin-card-interactive w-full max-w-full min-w-0" style={{
            background: '#FFFFFF',
            borderRadius: 12,
            border: '1px solid #E5E7EB',
            overflow: 'hidden',
            boxShadow: '0 1px 3px rgba(0,0,0,0.03)',
          }}>
            {loading ? (
              <SkeletonChart />
            ) : data?.recentOrders && data.recentOrders.length > 0 ? (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#F9FAFB', borderBottom: '1px solid #E5E7EB' }}>
                      <th style={{ textAlign: 'left', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Order #</th>
                      <th style={{ textAlign: 'left', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Customer</th>
                      <th style={{ textAlign: 'left', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Items</th>
                      
                      <th style={{ textAlign: 'left', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Status</th>
                      <th style={{ textAlign: 'left', padding: '12px 18px', fontSize: '12px', fontWeight: 700, color: '#4B5563', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.recentOrders.slice(0, 8).map((order, idx) => {
                      const statusColor = getStatusColor(order.status);
                      return (
                        <tr
                          key={order.id}
                          style={{
                            borderBottom: idx < data.recentOrders.length - 1 ? '1px solid #F3F4F6' : 'none',
                            transition: 'background 0.15s ease',
                          }}
                        >
                          <td style={{ padding: '14px 18px', fontWeight: 700, color: '#111827', fontSize: '14.5px' }}>
                            <Link href={`/admin/orders?search=${order.orderNumber}`} style={{ color: '#0E8A44', textDecoration: 'none' }}>
                              #{order.orderNumber}
                            </Link>
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <div style={{ fontWeight: 600, color: '#111827', fontSize: '14.5px' }}>{order.customerName}</div>
                            <div style={{ fontSize: '12.5px', color: '#6B7280', marginTop: 1 }}>{order.customerPhone}</div>
                          </td>
                          <td style={{ padding: '14px 18px', maxWidth: 220 }}>
                            <div style={{ fontSize: '13px', color: '#4B5563', lineHeight: 1.4 }}>
                              {order.items.map((it) => `${it.productName} ×${it.quantity}`).join(', ')}
                            </div>
                          </td>
                          <td style={{ textAlign: 'right', padding: '14px 18px', fontWeight: 700, color: '#111827', fontSize: '15px' }}>
                            {formatTaka(order.total)}
                          </td>
                          <td style={{ padding: '14px 18px' }}>
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 6,
                              padding: '3px 10px',
                              borderRadius: 20,
                              fontSize: '12px',
                              fontWeight: 700,
                              color: statusColor,
                              background: `${statusColor}18`,
                              border: `1px solid ${statusColor}35`,
                            }}>
                              <span style={{ width: 6, height: 6, borderRadius: '50%', background: statusColor }} />
                              {formatStatusLabel(order.status)}
                            </span>
                          </td>
                          <td style={{ padding: '14px 18px', color: '#6B7280', fontSize: '13px', fontWeight: 500 }}>
                            {new Date(order.createdAt).toLocaleDateString('en-BD', {
                              month: 'short',
                              day: 'numeric',
                              year: 'numeric',
                            })}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              <div style={{ padding: 40, textAlign: 'center', color: '#9CA3AF' }}>No recent orders found</div>
            )}
          </div>
        </div>
      </div>
    </>
  );
}
