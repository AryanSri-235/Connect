import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import { requireAuth } from '@/lib/apiAuth';
import { ME_COOKIE } from '@/lib/auth';
import { getStore } from '@/lib/store';
import { MAX_CHAT_MESSAGE } from '@/lib/types';

async function currentPersonId(): Promise<string | null> {
  const id = (await cookies()).get(ME_COOKIE)?.value;
  if (!id) return null;
  const people = await getStore().listPeople();
  return people.some((p) => p.id === id) ? id : null;
}

const notYou = () =>
  NextResponse.json({ error: 'Pick who you are in the top bar before sending messages.' }, { status: 403 });

const NO_STORE = { headers: { 'Cache-Control': 'no-store' } };

export async function GET() {
  const denied = await requireAuth();
  if (denied) return denied;

  try {
    const messages = await getStore().getMessages();
    return NextResponse.json({ messages }, NO_STORE);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500, ...NO_STORE });
  }
}

export async function POST(request: Request) {
  const denied = await requireAuth();
  if (denied) return denied;

  const me = await currentPersonId();
  if (!me) return notYou();

  const body = (await request.json().catch(() => ({}))) as { body?: unknown };
  const text = typeof body.body === 'string' ? body.body.trim() : '';

  if (!text) return NextResponse.json({ error: 'Write a message first.' }, { status: 400, ...NO_STORE });
  if (text.length > MAX_CHAT_MESSAGE) {
    return NextResponse.json(
      { error: `Messages must be ${MAX_CHAT_MESSAGE} characters or fewer.` },
      { status: 400, ...NO_STORE },
    );
  }

  try {
    const message = await getStore().addMessage(me, text);
    return NextResponse.json({ ok: true, message }, NO_STORE);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500, ...NO_STORE });
  }
}

export async function DELETE(request: Request) {
  const denied = await requireAuth();
  if (denied) return denied;

  const me = await currentPersonId();
  if (!me) return notYou();

  const id = new URL(request.url).searchParams.get('id') ?? '';
  if (!id) return NextResponse.json({ error: 'id is required' }, { status: 400, ...NO_STORE });

  try {
    const removed = await getStore().deleteMessage(id, me);
    if (!removed) return NextResponse.json({ error: 'That message is not yours to delete.' }, { status: 403, ...NO_STORE });
    return NextResponse.json({ ok: true }, NO_STORE);
  } catch (err) {
    return NextResponse.json({ error: err instanceof Error ? err.message : String(err) }, { status: 500, ...NO_STORE });
  }
}
