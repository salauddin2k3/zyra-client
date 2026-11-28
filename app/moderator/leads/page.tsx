'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';

export default function ModeratorLeadsRedirect() {
  const router = useRouter();

  useEffect(() => {
    router.replace('/moderator/incomplete-orders');
  }, [router]);

  return null;
}
