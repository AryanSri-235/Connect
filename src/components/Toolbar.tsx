'use client';

import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useEffect, useRef, useState, useTransition } from 'react';
import { WINDOW_LABEL, WINDOW_OPTIONS } from '@/lib/window';
import SignOutButton from './SignOutButton';

interface Props {
  people: { id: string; name: string; slot: number }[];
  me: string | null;
  windowDays: number;
  lastSync: string | null;
  dateLabel: string;
  timezone: string;
}

type Theme = 'light' | 'dark' | 'system';

const NAV_ITEMS = [
  { href: '#cards', id: 'cards', label: 'Overview' },
  { href: '#weekly-recap', id: 'weekly-recap', label: 'Recap' },
  { href: '#head-to-head', id: 'head-to-head', label: 'Compare' },
  { href: '#goals', id: 'goals', label: 'Goals' },
  { href: '#chat', id: 'chat', label: 'Chat' },
  { href: '#activity', id: 'activity', label: 'Activity' },
] as const;

function formatSyncTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: timezone,
  }).format(new Date(iso));
}

export default function Toolbar({ people, me, windowDays, lastSync, dateLabel, timezone }: Props) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [pending, startTransition] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>('system');
  const navRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const stored = localStorage.getItem('connect-theme');
    if (stored === 'light' || stored === 'dark') setTheme(stored);
  }, []);

  // Keep aria-current in sync with native scrollspy, or fall back to IntersectionObserver.
  useEffect(() => {
    const nav = navRef.current;
    if (!nav) return;

    const links = Array.from(nav.querySelectorAll<HTMLAnchorElement>('a[href^="#"]'));
    if (links.length === 0) return;

    const supportsScrollTargetGroup =
      typeof CSS !== 'undefined' && CSS.supports?.('scroll-target-group', 'auto');

    if (supportsScrollTargetGroup) {
      const syncAria = () => {
        const current = nav.querySelector('a:target-current');
        links.forEach((link) => {
          if (link === current) {
            link.setAttribute('aria-current', 'true');
          } else {
            link.removeAttribute('aria-current');
          }
        });
      };
      syncAria();
      document.addEventListener('scrollend', syncAria, { passive: true });
      return () => document.removeEventListener('scrollend', syncAria);
    }

    const targets = NAV_ITEMS.map((item) => document.getElementById(item.id)).filter(
      (el): el is HTMLElement => el !== null,
    );
    if (targets.length === 0) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const visible = entries.find((e) => e.isIntersecting);
        if (!visible) return;
        const id = visible.target.id;
        links.forEach((link) => {
          const isActive = link.getAttribute('href') === `#${id}`;
          link.classList.toggle('target-current', isActive);
          if (isActive) {
            link.setAttribute('aria-current', 'true');
          } else {
            link.removeAttribute('aria-current');
          }
        });
      },
      { rootMargin: '-35% 0px -55% 0px', threshold: 0 },
    );

    targets.forEach((el) => observer.observe(el));
    return () => observer.disconnect();
  }, []);

  function applyTheme(next: Theme) {
    setTheme(next);
    if (next === 'system') {
      localStorage.removeItem('connect-theme');
      document.documentElement.removeAttribute('data-theme');
    } else {
      localStorage.setItem('connect-theme', next);
      document.documentElement.setAttribute('data-theme', next);
    }
  }

  function setWindow(days: number) {
    const next = new URLSearchParams(params.toString());
    next.set('window', String(days));
    router.push(`${pathname}?${next.toString()}`);
  }

  function selectMe(id: string) {
    startTransition(async () => {
      await fetch('/api/me', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ personId: id }),
      });
      router.refresh();
    });
  }

  function refresh() {
    setError(null);
    startTransition(async () => {
      try {
        const res = await fetch('/api/refresh', { method: 'POST' });
        const body = (await res.json().catch(() => ({}))) as { error?: string };
        if (!res.ok) throw new Error(body.error ?? `Refresh failed (${res.status})`);
        router.refresh();
      } catch (err) {
        setError(err instanceof Error ? err.message : String(err));
      }
    });
  }

  const syncedLabel = lastSync ? `Synced ${formatSyncTime(lastSync, timezone)}` : 'Not synced yet';
  const nextTheme: Theme = theme === 'dark' ? 'light' : theme === 'light' ? 'system' : 'dark';
  const themeLabel = theme === 'system' ? 'Auto' : theme === 'dark' ? 'Dark' : 'Light';

  return (
    <>
      <header className="navbar-container">
        <div className="topbar">
          <a href="#cards" className="brand" aria-label="connect home">
            <span className="dot" aria-hidden="true" />
            <span className="dot" aria-hidden="true" />
            <span className="brand-name">connect</span>
          </a>

          <nav ref={navRef} className="nav-links" aria-label="Dashboard sections">
            {NAV_ITEMS.map((item) => (
              <a key={item.id} href={item.href} className="nav-link">
                {item.label}
              </a>
            ))}
          </nav>

          <div className="nav-controls">
            <label className="sr-only" htmlFor="whoami">
              Who are you?
            </label>
            <select
              id="whoami"
              className="input nav-select"
              value={me ?? ''}
              onChange={(e) => selectMe(e.target.value)}
              disabled={pending}
            >
              <option value="">I am…</option>
              {people.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>

            <button className="btn btn-primary btn-sm" type="button" onClick={refresh} disabled={pending}>
              {pending ? 'Syncing…' : 'Sync'}
            </button>

            <SignOutButton label="Lock" />
          </div>
        </div>
      </header>

      <div className="subbar" role="region" aria-label="Dashboard options">
        <div className="subbar-meta">
          <span className="subbar-date">{dateLabel}</span>
          <span className="subtle">· {syncedLabel}</span>
          <span className="subtle">· {timezone}</span>
        </div>

        <div className="subbar-actions">
          <div className="segmented" role="group" aria-label="Time range">
            {WINDOW_OPTIONS.map((d) => (
              <button key={d} type="button" aria-pressed={windowDays === d} onClick={() => setWindow(d)}>
                {WINDOW_LABEL[d]}
              </button>
            ))}
          </div>

          <button
            className="btn btn-sm"
            type="button"
            onClick={() => applyTheme(nextTheme)}
            title={`Theme: ${themeLabel}. Click to switch.`}
          >
            {themeLabel}
          </button>

          <Link className="btn btn-sm" href="/settings">
            Settings
          </Link>
        </div>
      </div>

      {error && (
        <div className="notice" data-tone="critical" style={{ marginBottom: 16 }}>
          <span className="notice-icon" aria-hidden="true">
            !
          </span>
          <span>{error}</span>
        </div>
      )}
    </>
  );
}
