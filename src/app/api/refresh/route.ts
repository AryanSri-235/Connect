import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/apiAuth';
import { syncAll, syncIfStale } from '@/lib/sync';

export const maxDuration = 60;

export async function POST(request: Request) {
  const denied = await requireAuth();
  if (denied) return denied;

  const body = (await request.json().catch(() => ({}))) as { ifStale?: unknown };

  try {
    if (body.ifStale === true) {
      const synced = await syncIfStale();
      return NextResponse.json({ ok: true, skipped: !synced });
    }

    const report = await syncAll();
    const warnings = report.people.flatMap((p) => p.errors.map((e) => `${p.name} — ${e.message}`));
    return NextResponse.json({ ok: true, syncedAt: report.syncedAt, warnings, skipped: false });
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500 });
  }
}
