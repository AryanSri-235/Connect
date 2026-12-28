git'use client';

import { useTransition } from 'react';
import { SESSION_UNLOCK_KEY } from '@/lib/auth-constants';

export default function SignOutButton({ label = 'Lock', className = 'btn btn-sm' }: { label?: string; className?: string }) {
  const [pending, startTransition] = useTransition();

  return (
    <button
      className={className}
      type="button"
      disabled={pending}
      onClick={() =>
        startTransition(async () => {
          try {
            sessionStorage.removeItem(SESSION_UNLOCK_KEY);
          } catch {
            // Ignore storage errors.
          }
          await fetch('/api/session', { method: 'DELETE', cache: 'no-store' });
          window.location.replace('/login');
        })
      }
    >
      {pending ? 'Locking…' : label}
    </button>
  );
}
