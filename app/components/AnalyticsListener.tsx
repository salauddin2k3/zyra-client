'use client';

import { useEffect, useRef, Suspense } from 'react';
import { usePathname, useSearchParams } from 'next/navigation';
import { trackPageView, trackSearch } from '../lib/analytics';

const DASHBOARD_PREFIXES = ['/admin', '/moderator'];

function AnalyticsListenerContent() {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const lastUrlRef = useRef<string | null>(null);

  useEffect(() => {
    const isDashboard = DASHBOARD_PREFIXES.some(
      (prefix) => pathname === prefix || pathname.startsWith(prefix + '/'),
    );

    if (isDashboard) return;

    const queryString = searchParams?.toString();
    const currentUrl = queryString ? `${pathname}?${queryString}` : pathname;

    // Prevent duplicate firing for the exact same URL
    if (lastUrlRef.current === currentUrl) return;
    lastUrlRef.current = currentUrl;

    trackPageView(currentUrl);

    // Track search event if query param 'q' exists
    const query = searchParams?.get('q');
    if (query) {
      trackSearch(query);
    }
  }, [pathname, searchParams]);

  return null;
}

export default function AnalyticsListener() {
  return (
    <Suspense fallback={null}>
      <AnalyticsListenerContent />
    </Suspense>
  );
}

