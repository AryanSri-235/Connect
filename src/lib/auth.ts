import { cookies } from 'next/headers';
import { getStore } from './store';

export const AUTH_COOKIE = 'connect_auth';
export const ME_COOKIE = 'connect_me';
export { SESSION_UNLOCK_KEY } from './auth-constants';
const PASSWORD_HASH_KEY = 'password_hash';

export const MIN_PASSWORD_LENGTH = 6;
/** Hard server-side lifetime for a login cookie (no silent renewal). */
export const SESSION_TTL_MS = 60 * 60 * 1000;

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function equalConstantTime(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * The shared password's hash. APP_PASSWORD wins when set (the deploy-time way);
 * otherwise it's whatever the pair chose on first run, stored hashed in the DB.
 * Null means nobody has set one yet.
 */
export async function getPasswordHash(): Promise<string | null> {
  const fromEnv = process.env.APP_PASSWORD?.trim();
  if (fromEnv) return sha256Hex(fromEnv);
  return getStore().getMeta(PASSWORD_HASH_KEY);
}

export async function setPassword(password: string): Promise<string> {
  const hash = await sha256Hex(password);
  await getStore().setMeta(PASSWORD_HASH_KEY, hash);
  return hash;
}

async function signIssuedAt(issuedAt: string, passwordHash: string): Promise<string> {
  return sha256Hex(`connect:v2:${issuedAt}:${passwordHash}`);
}

/**
 * The session cookie carries an issued-at timestamp signed against the password
 * hash, never the password itself. Changing the password or letting the TTL
 * lapse immediately invalidates every active cookie.
 */
export async function sessionTokenFor(passwordHash: string, issuedAt = Date.now()): Promise<string> {
  const ts = String(issuedAt);
  const sig = await signIssuedAt(ts, passwordHash);
  return `${ts}.${sig}`;
}

async function isValidSessionToken(token: string, passwordHash: string): Promise<boolean> {
  const dot = token.indexOf('.');
  if (dot <= 0) return false;
  const ts = token.slice(0, dot);
  const sig = token.slice(dot + 1);
  if (!/^\d+$/.test(ts) || !sig) return false;

  const issuedAt = Number(ts);
  const age = Date.now() - issuedAt;
  if (!Number.isFinite(issuedAt) || age < -60_000 || age > SESSION_TTL_MS) return false;

  const expected = await signIssuedAt(ts, passwordHash);
  return equalConstantTime(sig, expected);
}

export async function matchesPassword(candidate: string, passwordHash: string): Promise<boolean> {
  return equalConstantTime(await sha256Hex(candidate), passwordHash);
}

export type AuthState = 'needs-setup' | 'unauthenticated' | 'ok';

/**
 * Both people share one password, so this answers "is this browser allowed in",
 * not "who is this". Identity is a separate, non-security preference (ME_COOKIE).
 */
export async function authState(): Promise<AuthState> {
  const hash = await getPasswordHash();
  if (!hash) return 'needs-setup';

  const cookie = (await cookies()).get(AUTH_COOKIE)?.value;
  if (!cookie) return 'unauthenticated';

  return (await isValidSessionToken(cookie, hash)) ? 'ok' : 'unauthenticated';
}

/**
 * Strict session-only cookie: no maxAge/expires so closing the browser drops
 * it, SameSite=Strict to block cross-site sends, plus a hard server-side TTL.
 */
export const SESSION_COOKIE_OPTIONS = {
  httpOnly: true,
  sameSite: 'strict',
  secure: process.env.NODE_ENV === 'production',
  path: '/',
} as const;
