'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { AuthProvider, useAuth } from '../lib/auth';
import { PageLoadingState } from '../components/LoadingComponents';
import {
  LayoutDashboard,
  Package,
  FolderTree,
  Boxes,
  SlidersHorizontal,
  Globe,
  ShoppingCart,
  PhoneCall,
  Users,
  Truck,
  Settings,
  ExternalLink,
  LogOut,
  Menu,
  X,
} from 'lucide-react';

const NAV_ITEMS = [
  { href: '/admin', label: 'Dashboard', icon: LayoutDashboard, permission: null },
  { href: '/admin/products', label: 'Products', icon: Package, permission: 'PRODUCTS_VIEW' },
  { href: '/admin/categories', label: 'Categories', icon: FolderTree, permission: 'CATEGORIES_VIEW' },
  { href: '/admin/combos', label: 'Combos', icon: Boxes, permission: 'PRODUCTS_VIEW' },
  { href: '/admin/hero', label: 'Hero Slides', icon: SlidersHorizontal, permission: 'HERO_VIEW' },
  { href: '/admin/landing-pages', label: 'Landing Pages', icon: Globe, permission: 'LANDING_PAGES_VIEW' },
  { href: '/admin/orders', label: 'Orders', icon: ShoppingCart, permission: 'ORDERS_VIEW' },
  { href: '/admin/leads', label: 'Incomplete Orders', icon: PhoneCall, permission: 'LEADS_VIEW' },
  { href: '/admin/moderators', label: 'Moderators', icon: Users, permission: 'MODERATORS_VIEW' },
  { href: '/admin/delivery', label: 'Delivery Settings', icon: Truck, permission: 'DELIVERY_SETTINGS_VIEW' },
  { href: '/admin/settings', label: 'Account Settings', icon: Settings, permission: null },
];

function AdminShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout, hasPermission } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isAuthPage = pathname === '/admin/login' || pathname === '/admin/change-password';

  useEffect(() => {
    if (loading || isAuthPage) return;
    if (!user) {
      router.push('/admin/login');
    } else if (user.role === 'moderator') {
      router.replace('/moderator');
    } else if (user.role !== 'admin') {
      router.push('/admin/login');
    } else if (user.mustChangePassword && pathname !== '/admin/change-password') {
      router.push('/admin/change-password');
    }
  }, [loading, user, isAuthPage, pathname, router]);

  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  if (loading) {
    return <PageLoadingState label="Loading Admin Panel..." minHeight="min-h-screen" />;
  }

  if (isAuthPage) {
    return <>{children}</>;
  }

  if (!user || user.role !== 'admin' || user.mustChangePassword) {
    return <PageLoadingState label="Redirecting..." minHeight="min-h-screen" />;
  }

  const visibleNavItems = NAV_ITEMS.filter((item) => !item.permission || hasPermission(item.permission));

  return (
    <div className="app-layout">
      {/* Mobile Top Header (< lg) - Fixed at top while scrolling */}
      <header className="fixed top-0 left-0 right-0 z-30 flex items-center justify-between bg-white px-4 py-3 border-b-2 border-[#0E8A44]/20 shadow-xs lg:hidden">
        <Link href="/admin" className="flex items-center gap-2.5 text-decoration-none">
          <div className="w-9 h-9 rounded-full overflow-hidden shrink-0 ring-2 ring-[#0E8A44]/30 p-0.5 bg-white flex items-center justify-center shadow-xs">
            <img
              src="/logo2.png"
              alt="Zyra Demo Store"
              className="w-full h-full rounded-full object-cover"
            />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <span className="text-slate-900 font-bold text-base leading-tight">
                Zyra Demo Store
              </span>
              <span className="bg-[#0E8A44] text-white text-[10px] font-bold uppercase px-2 py-0.5 rounded-full leading-none">
                ADMIN
              </span>
            </div>
            <span className="text-xs text-slate-500 block leading-tight mt-0.5">
              {user.name || 'Administrator'}
            </span>
          </div>
        </Link>
        <a
          href="/"
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full bg-[#0E8A44] hover:bg-[#0A6E36] text-white text-xs font-semibold px-3.5 py-2 shadow-sm inline-flex items-center gap-1.5 transition-colors no-underline"
        >
          <span>View Store ↗</span>
        </a>
      </header>

      {/* Light Translucent Glass Backdrop (< lg) - z-40 below drawer z-50 */}
      {sidebarOpen && (
        <div
          onClick={() => setSidebarOpen(false)}
          className="fixed inset-0 bg-white/40 backdrop-blur-[2px] z-40 lg:hidden transition-all duration-200"
        />
      )}

      {/* Navigation Drawer / Persistent Desktop Sidebar (z-50) */}
      <aside className={`app-sidebar${sidebarOpen ? ' open' : ''}`} style={{
        width: 260,
        background: '#111827',
        borderRight: '1px solid #1F2937',
        color: '#fff',
        padding: '16px 0 12px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        position: 'sticky',
        top: 0,
        height: '100vh',
        maxHeight: '100vh',
        overflow: 'hidden',
        zIndex: 50,
      }}>
        {/* Brand & User Header */}
        <div style={{ padding: '0 16px 14px', marginBottom: 10, borderBottom: '1px solid #1F2937', flexShrink: 0 }}>
          <div className="flex items-center justify-between">
            <Link
              href="/"
              onClick={() => setSidebarOpen(false)}
              style={{ display: 'inline-flex', alignItems: 'center', gap: 10, textDecoration: 'none' }}
            >
              <div style={{
                width: 36,
                height: 36,
                borderRadius: '50%',
                background: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                overflow: 'hidden',
                flexShrink: 0,
                boxShadow: '0 2px 6px rgba(0,0,0,0.2)',
              }}>
                <img
                  src="/logo2.png"
                  alt="Zyra Demo Store"
                  style={{ width: '100%', height: '100%', objectFit: 'contain', display: 'block' }}
                />
              </div>
              <span style={{ fontSize: '1.1rem', fontWeight: 800, color: '#FFFFFF', letterSpacing: '-0.01em' }}>
                Zyra Demo Store
              </span>
            </Link>
            {/* Clean White × Close Icon */}
            <button
              type="button"
              onClick={() => setSidebarOpen(false)}
              className="lg:hidden text-white hover:text-emerald-300 bg-transparent border-0 p-1 cursor-pointer transition-colors"
              aria-label="Close menu"
            >
              <X size={22} strokeWidth={2.4} />
            </button>
          </div>
          <div style={{ marginTop: 6, paddingLeft: 2 }}>
            <h2 style={{ fontSize: '1.05rem', fontWeight: 700, color: '#FFFFFF', margin: 0 }}>
              Admin Panel
            </h2>
            <p style={{ fontSize: '0.82rem', margin: '2px 0 0', color: '#94A3B8', fontWeight: 500 }}>
              {user.name || 'Administrator'}
            </p>
          </div>
        </div>

        {/* Scrollable Navigation Items */}
        <nav style={{
          display: 'flex',
          flexDirection: 'column',
          gap: 3,
          padding: '0 10px',
          flex: 1,
          overflowY: 'auto',
          scrollbarWidth: 'thin',
        }}>
          {visibleNavItems.map((item) => {
            const isActive = pathname === item.href || (item.href !== '/admin' && pathname.startsWith(item.href));
            const Icon = item.icon;
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={() => setSidebarOpen(false)}
                className={`admin-nav-item ${isActive ? 'active' : ''}`}
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: 11,
                  padding: '9.5px 12px',
                  borderRadius: 8,
                  color: isActive ? '#FFFFFF' : '#CBD5E1',
                  background: isActive ? 'rgba(14, 138, 68, 0.15)' : 'transparent',
                  textDecoration: 'none',
                  fontSize: '15px',
                  fontWeight: isActive ? 600 : 500,
                  transition: 'all 0.15s ease',
                  borderLeft: isActive ? '4px solid #0E8A44' : '4px solid transparent',
                  cursor: 'pointer',
                  zIndex: 2,
                }}
              >
                <Icon
                  size={18}
                  strokeWidth={isActive ? 2.2 : 1.9}
                  className="nav-icon"
                  style={{
                    flexShrink: 0,
                    color: isActive ? '#16A34A' : '#94A3B8',
                    transition: 'color 0.15s ease',
                  }}
                />
                <span>{item.label}</span>
              </Link>
            );
          })}
        </nav>

        {/* Pinned Bottom Actions */}
        <div style={{
          padding: '12px 14px 4px',
          marginTop: 'auto',
          borderTop: '1px solid #1F2937',
          flexShrink: 0,
          background: '#111827',
        }}>
          <a
            href="/"
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => setSidebarOpen(false)}
            className="admin-footer-btn"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              width: '100%',
              padding: '9px 12px',
              background: 'rgba(30, 41, 59, 0.9)',
              color: '#E2E8F0',
              border: '1px solid #334155',
              borderRadius: 8,
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              textAlign: 'center',
              textDecoration: 'none',
              marginBottom: 8,
              transition: 'all 0.15s ease',
            }}
          >
            <ExternalLink size={16} />
            <span>View Store</span>
          </a>
          <button
            onClick={() => {
              setSidebarOpen(false);
              logout().then(() => router.push('/admin/login'));
            }}
            className="admin-logout-btn"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 8,
              width: '100%',
              padding: '9px 12px',
              background: 'rgba(239, 68, 68, 0.12)',
              color: '#FCA5A5',
              border: '1px solid rgba(239, 68, 68, 0.25)',
              borderRadius: 8,
              fontSize: '14px',
              fontWeight: 600,
              cursor: 'pointer',
              transition: 'all 0.15s ease',
            }}
          >
            <LogOut size={16} />
            <span>Logout</span>
          </button>
        </div>
      </aside>

      <main className="app-main pt-16 lg:pt-0">
        {children}
      </main>

      {/* Soft Light-Grey Mobile Bottom Navigation Bar (< lg) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-40 bg-slate-100/95 backdrop-blur-md border-t border-slate-200 px-3 py-1.5 flex items-center justify-around shadow-[0_-4px_16px_rgba(0,0,0,0.06)]">
        <Link
          href="/admin"
          onClick={() => setSidebarOpen(false)}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] transition-colors ${
            pathname === '/admin' ? 'text-[#0E8A44] font-semibold' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <LayoutDashboard size={20} strokeWidth={pathname === '/admin' ? 2.3 : 1.8} />
          <span className="mt-1">Dashboard</span>
        </Link>
        <Link
          href="/admin/orders"
          onClick={() => setSidebarOpen(false)}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] transition-colors ${
            pathname.startsWith('/admin/orders') ? 'text-[#0E8A44] font-semibold' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <ShoppingCart size={20} strokeWidth={pathname.startsWith('/admin/orders') ? 2.3 : 1.8} />
          <span className="mt-1">Orders</span>
        </Link>
        <Link
          href="/admin/products"
          onClick={() => setSidebarOpen(false)}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] transition-colors ${
            pathname.startsWith('/admin/products') ? 'text-[#0E8A44] font-semibold' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Package size={20} strokeWidth={pathname.startsWith('/admin/products') ? 2.3 : 1.8} />
          <span className="mt-1">Products</span>
        </Link>
        <Link
          href="/admin/leads"
          onClick={() => setSidebarOpen(false)}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] transition-colors ${
            pathname.startsWith('/admin/leads') ? 'text-[#0E8A44] font-semibold' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <PhoneCall size={20} strokeWidth={pathname.startsWith('/admin/leads') ? 2.3 : 1.8} />
          <span className="mt-1">Leads</span>
        </Link>
        <button
          type="button"
          onClick={() => setSidebarOpen((prev) => !prev)}
          className={`flex flex-col items-center justify-center py-1 px-2 rounded-lg text-[11px] transition-colors cursor-pointer bg-transparent border-0 ${
            sidebarOpen ? 'text-[#0E8A44] font-semibold' : 'text-slate-500 hover:text-slate-700'
          }`}
        >
          <Menu size={20} strokeWidth={sidebarOpen ? 2.3 : 1.8} />
          <span className="mt-1">Menu</span>
        </button>
      </nav>

      <style>{`
        @media (max-width: 1023px) {
          .app-layout {
            display: flex !important;
            flex-direction: column !important;
            width: 100% !important;
            max-width: 100vw !important;
            min-width: 0 !important;
            overflow-x: hidden !important;
          }
          .app-sidebar {
            position: fixed !important;
            top: 0 !important;
            bottom: 0 !important;
            left: 0 !important;
            z-index: 50 !important;
            transform: translateX(-100%) !important;
            transition: transform 0.25s ease-in-out !important;
            margin: 0 !important;
          }
          .app-sidebar.open {
            transform: translateX(0) !important;
          }
          .app-sidebar-toggle,
          .app-sidebar-overlay {
            display: none !important;
          }
          .app-main {
            width: 100% !important;
            max-width: 100vw !important;
            margin: 0 !important;
            padding: 72px 14px 96px !important;
            min-width: 0 !important;
            overflow-x: hidden !important;
          }
        }
        .admin-nav-item:hover {
          background: rgba(30, 41, 59, 0.8) !important;
          color: #FFFFFF !important;
          transform: translateX(2px);
        }
        .admin-nav-item:hover .nav-icon {
          color: #FFFFFF !important;
        }
        .admin-nav-item.active .nav-icon {
          color: #16A34A !important;
        }
        .admin-nav-item:focus-visible {
          outline: 2px solid #0E8A44;
          outline-offset: -2px;
        }
        .admin-footer-btn:hover {
          background: #334155 !important;
          color: #FFFFFF !important;
        }
        .admin-logout-btn:hover {
          background: rgba(239, 68, 68, 0.22) !important;
          color: #FFFFFF !important;
        }
        @media (prefers-reduced-motion: reduce) {
          .admin-nav-item, .admin-footer-btn, .admin-logout-btn { transition: none !important; }
        }
      `}</style>
    </div>
  );
}

export default function AdminLayout({ children }: { children: React.ReactNode }) {
  return (
    <AuthProvider>
      <AdminShell>{children}</AdminShell>
    </AuthProvider>
  );
}
