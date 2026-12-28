'use client';

import { useState } from 'react';
import { SESSION_UNLOCK_KEY } from '@/lib/auth-constants';

export default function LoginForm({ needsSetup }: { needsSetup: boolean }) {
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [status, setStatus] = useState<'idle' | 'checking' | 'opening'>('idle');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (status !== 'idle') return;
    setError(null);
    setStatus('checking');

    try {
      const res = await fetch('/api/session', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify(needsSetup ? { password, confirm } : { password }),
      });
      const body = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(body.error ?? 'Sign-in failed');
      try {
        sessionStorage.setItem(SESSION_UNLOCK_KEY, '1');
      } catch {
        // Ignore storage errors (e.g. restricted browsing modes).
      }
      setStatus('opening');
      window.location.replace('/');
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
      setStatus('idle');
    }
  }

  const pending = status !== 'idle';

  return (
    <form className="card panel" onSubmit={submit}>
      <div className="brand" style={{ marginBottom: 14 }}>
        <span className="dot" aria-hidden="true" />
        <span className="dot" aria-hidden="true" />
        <h1>connect</h1>
      </div>

      {needsSetup ? (
        <p>
          Nobody has set a password yet. Choose one now and share it with the person you&apos;re tracking alongside —
          you&apos;ll both use it every time you open connect.
        </p>
      ) : (
        <p>Enter the shared password to unlock connect for this visit.</p>
      )}

      <div className="form-grid">
        <div className="field">
          <label htmlFor="password">{needsSetup ? 'Choose a password' : 'Password'}</label>
          <div className="password-wrap">
            <input
              id="password"
              name="password"
              className="input"
              type={showPassword ? 'text' : 'password'}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              autoFocus
              required
              autoComplete={needsSetup ? 'new-password' : 'current-password'}
              enterKeyHint={needsSetup ? 'next' : 'done'}
            />
            <button
              type="button"
              className="password-toggle"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? 'Hide password' : 'Show password'}
              aria-pressed={showPassword}
            >
              {showPassword ? 'Hide' : 'Show'}
            </button>
          </div>
          {needsSetup && <span className="field-hint">At least 6 characters. Stored hashed, never in plain text.</span>}
        </div>

        {needsSetup && (
          <div className="field">
            <label htmlFor="confirm-password">Confirm password</label>
            <input
              id="confirm-password"
              name="confirm"
              className="input"
              type={showPassword ? 'text' : 'password'}
              value={confirm}
              onChange={(e) => setConfirm(e.target.value)}
              required
              autoComplete="new-password"
              enterKeyHint="done"
            />
          </div>
        )}

        {error && (
          <p className="error-text" role="alert">
            {error}
          </p>
        )}

        <button className="btn btn-primary" type="submit" disabled={pending || !password}>
          {status === 'checking'
            ? 'Checking…'
            : status === 'opening'
              ? 'Opening…'
              : needsSetup
                ? 'Set password and sign in'
                : 'Sign in'}
        </button>
      </div>
    </form>
  );
}
