'use client';

import { useLayoutEffect, useRef, useState } from 'react';
import { SESSION_UNLOCK_KEY } from '@/lib/auth-constants';

/**
 * Ensures connect asks for the password every time it is opened in a new tab,
 * window, or restored browser session — not just when the cookie expires.
 * Reloading or moving between / and /settings in the same tab keeps it unlocked.
 */
export default function StrictSessionGuard({ children }: { children: React.ReactNode }) {
  const [unlocked, setUnlocked] = useState(false);
  const redirecting = useRef(false);

  useLayoutEffect(() => {
    let isTabUnlocked = false;
    try {
      isTabUnlocked = sessionStorage.getItem(SESSION_UNLOCK_KEY) === '1';
    } catch {
      isTabUnlocked = false;
    }

    if (isTabUnlocked) {
      setUnlocked(true);
      return;
    }

    if (redirecting.current) return;
    redirecting.current = true;

    fetch('/api/session', { method: 'DELETE', cache: 'no-store' })
      .catch(() => undefined)
      .finally(() => {
        window.location.replace('/login');
      });
  }, []);

  if (!unlocked) {
    return (
      <main className="centered">
        <p className="subtle">Checking session…</p>
      </main>
    );
  }

  return <>{children}</>;
}
