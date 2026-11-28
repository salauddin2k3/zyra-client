'use client';

import { useState } from 'react';
import { usePathname } from 'next/navigation';
import { CartProvider } from './lib/cart';
import Header from './components/Header';
import Footer from './components/Footer';
import CartDrawer from './components/CartDrawer';
import FloatingCartButton from './components/FloatingCartButton';
import FloatingWhatsApp from './components/FloatingWhatsApp';
import AnalyticsListener from './components/AnalyticsListener';

const DASHBOARD_PREFIXES = ['/admin', '/moderator'];

export default function ClientLayout({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const isDashboard = DASHBOARD_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
  );
  const isLandingPage = Boolean(
    pathname && (pathname === '/landing' || pathname.startsWith('/landing/')),
  );
  const [cartDrawerOpen, setCartDrawerOpen] = useState(false);

  return (
    <CartProvider>
      <AnalyticsListener />
      {!isDashboard && !isLandingPage && <Header />}
      <main className="flex-1 w-full" style={{ flex: 1 }}>{children}</main>
      {!isDashboard && !isLandingPage && <Footer />}
      {!isDashboard && (
        <>
          <FloatingWhatsApp />
          <FloatingCartButton onClick={() => setCartDrawerOpen(true)} />
          <CartDrawer open={cartDrawerOpen} onClose={() => setCartDrawerOpen(false)} />
        </>
      )}
    </CartProvider>
  );
}
