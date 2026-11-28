import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import LandingClient, { type LandingPageData } from './LandingClient';
import { generateLandingMetadata, API_BASE, SITE_URL } from '../../lib/metadata';

export const dynamic = 'force-dynamic';
export const revalidate = 0;

interface PageProps {
  params: Promise<{ slug: string }>;
}

export async function generateMetadata({ params }: PageProps): Promise<Metadata> {
  return generateLandingMetadata({ params });
}

export default async function Page({ params }: PageProps) {
  const { slug } = await params;
  let cleanSlug = slug;
  try {
    cleanSlug = decodeURIComponent(slug).trim();
  } catch {
    cleanSlug = slug?.trim() || '';
  }

  let initialPage: LandingPageData | null = null;
  try {
    const res = await fetch(`${API_BASE}/api/landing/${encodeURIComponent(cleanSlug)}`, {
      headers: { Origin: SITE_URL },
      cache: 'no-store',
    });
    if (res.status === 404) {
      notFound();
    }
    if (res.ok) {
      initialPage = await res.json();
    }
  } catch (err: any) {
    if (err?.digest?.includes('NEXT_NOT_FOUND')) {
      throw err;
    }
  }

  if (!initialPage) {
    notFound();
  }

  return <LandingClient initialPage={initialPage} initialSlug={cleanSlug} />;
}
