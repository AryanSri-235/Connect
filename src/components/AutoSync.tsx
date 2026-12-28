'use client';

import { useRouter } from 'next/navigation';
import { useEffect, useRef } from 'react';

/**
 * Triggers a stale provider sync in the background after the dashboard has
 * already rendered cached data, so logging in never blocks on GitHub/LeetCode.
 */
export default function AutoSync({ needsSync }: { needsSync: boolean }) {
  const router = useRouter();
  const started = useRef(false);

  useEffect(() => {
    if (!needsSync || started.current) return;
    started.current = true;

    let active = true;
    fetch('/api/refresh', {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ ifStale: true }),
      cache: 'no-store',
    })
      .then((res) => (res.ok ? res.json() : null))
      .then((body: { skipped?: boolean } | null) => {
        if (active && body && body.skipped === false) {
          router.refresh();
        }
      })
      .catch(() => {
        // Stale cached data is already visible; manual Sync button remains available.
      });

    return () => {
      active = false;
    };
  }, [needsSync, router]);

  return null;
}
