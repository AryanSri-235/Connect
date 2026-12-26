'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, dayOf, formatDay, type Day } from '@/lib/date';
import { SESSION_UNLOCK_KEY } from '@/lib/auth-constants';
import { MAX_CHAT_MESSAGE, type ChatMessage, type PersonView } from '@/lib/types';

interface Props {
  people: PersonView[];
  initialMessages: ChatMessage[];
  today: Day;
  timezone: string;
  me: string | null;
}

const POLL_INTERVAL_MS = 4000;

function formatClock(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat('en-GB', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
    timeZone: timezone,
  }).format(new Date(iso));
}

function formatDayLabel(day: Day, today: Day): string {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  return formatDay(day);
}

function isNearBottom(el: HTMLElement): boolean {
  return el.scrollHeight - el.scrollTop - el.clientHeight < 72;
}

export default function ChatPanel({ people, initialMessages, today, timezone, me }: Props) {
  const [collapsed, setCollapsed] = useState(false);
  const [messages, setMessages] = useState<ChatMessage[]>(initialMessages);
  const [draft, setDraft] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [unread, setUnread] = useState(0);
  const [showJump, setShowJump] = useState(false);

  const threadRef = useRef<HTMLDivElement>(null);
  const latestRef = useRef<HTMLLIElement>(null);
  const stickToBottomRef = useRef(true);
  const lastSeenIdRef = useRef<string | null>(initialMessages.at(-1)?.id ?? null);
  const collapsedRef = useRef(collapsed);
  collapsedRef.current = collapsed;

  const peopleById = useMemo(
    () => new Map(people.map((p) => [p.person.id, p.person])),
    [people],
  );

  // Fallback for browsers without CSS `scroll-initial-target`.
  useEffect(() => {
    if (collapsed) return;
    const thread = threadRef.current;
    if (!thread) return;
    const supportsInitialTarget = typeof CSS !== 'undefined' && CSS.supports?.('scroll-initial-target', 'nearest');
    if (!supportsInitialTarget) {
      thread.scrollTop = thread.scrollHeight;
    }
    stickToBottomRef.current = true;
    setShowJump(false);
  }, [collapsed]);

  // Keep scrolled to bottom when new messages arrive if the user is already there.
  useEffect(() => {
    if (collapsed) return;
    const thread = threadRef.current;
    if (!thread) return;
    if (stickToBottomRef.current) {
      thread.scrollTop = thread.scrollHeight;
      setShowJump(false);
    } else if (messages.length > 0) {
      setShowJump(true);
    }
  }, [messages.length, collapsed]);

  // Poll for partner messages while the tab is visible.
  useEffect(() => {
    let active = true;

    async function poll() {
      if (document.visibilityState !== 'visible') return;
      try {
        const res = await fetch('/api/chat', { cache: 'no-store' });
        if (res.status === 401) {
          try {
            sessionStorage.removeItem(SESSION_UNLOCK_KEY);
          } catch {
            // Ignore storage errors.
          }
          window.location.replace('/login');
          return;
        }
        if (!res.ok) return;
        const body = (await res.json()) as { messages?: ChatMessage[] };
        if (!active || !Array.isArray(body.messages)) return;

        const next = body.messages;
        setMessages((prev) => {
          const prevLast = prev.at(-1)?.id ?? null;
          const nextLast = next.at(-1)?.id ?? null;
          if (prev.length === next.length && prevLast === nextLast) return prev;

          if (collapsedRef.current) {
            const seenIdx = lastSeenIdRef.current
              ? next.findIndex((m) => m.id === lastSeenIdRef.current)
              : -1;
            const unseenCount = next.slice(seenIdx + 1).filter((m) => m.personId !== me).length;
            setUnread(unseenCount);
          } else {
            lastSeenIdRef.current = nextLast;
            setUnread(0);
          }
          return next;
        });
      } catch {
        // Keep last good render on transient network blips.
      }
    }

    const timer = window.setInterval(poll, POLL_INTERVAL_MS);
    const onVisibility = () => {
      if (document.visibilityState === 'visible') poll();
    };
    document.addEventListener('visibilitychange', onVisibility);

    return () => {
      active = false;
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [me]);

  function toggleCollapsed() {
    setCollapsed((prev) => {
      const next = !prev;
      if (!next) {
        lastSeenIdRef.current = messages.at(-1)?.id ?? null;
        setUnread(0);
      }
      return next;
    });
  }

  function handleThreadScroll() {
    const el = threadRef.current;
    if (!el) return;
    const near = isNearBottom(el);
    stickToBottomRef.current = near;
    if (near) setShowJump(false);
  }

  function jumpToLatest() {
    const el = threadRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    stickToBottomRef.current = true;
    setShowJump(false);
    latestRef.current?.focus({ preventScroll: true });
  }

  async function send() {
    const text = draft.trim();
    if (!text || !me || sending) return;

    setDraft('');
    setError(null);
    setSending(true);
    stickToBottomRef.current = true;

    const tempId = `temp-${Math.random().toString(36).slice(2)}`;
    const temp: ChatMessage = {
      id: tempId,
      personId: me,
      body: text,
      createdAt: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, temp]);

    try {
      const res = await fetch('/api/chat', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        cache: 'no-store',
        body: JSON.stringify({ body: text }),
      });
      if (res.status === 401) {
        try {
          sessionStorage.removeItem(SESSION_UNLOCK_KEY);
        } catch {
          // Ignore storage errors.
        }
        window.location.replace('/login');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { message?: ChatMessage; error?: string };
      if (!res.ok || !data.message) throw new Error(data.error ?? `Request failed (${res.status})`);
      const saved = data.message;
      setMessages((prev) => prev.map((m) => (m.id === tempId ? saved : m)));
      lastSeenIdRef.current = saved.id;
    } catch (err) {
      setMessages((prev) => prev.filter((m) => m.id !== tempId));
      setDraft(text);
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setSending(false);
    }
  }

  function onSubmit(e: React.FormEvent) {
    e.preventDefault();
    void send();
  }

  function onKeyDown(e: React.KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) {
      e.preventDefault();
      void send();
    }
  }

  async function remove(msg: ChatMessage) {
    const previous = messages;
    setMessages((prev) => prev.filter((m) => m.id !== msg.id));
    setError(null);
    try {
      const res = await fetch(`/api/chat?id=${encodeURIComponent(msg.id)}`, {
        method: 'DELETE',
        cache: 'no-store',
      });
      if (res.status === 401) {
        try {
          sessionStorage.removeItem(SESSION_UNLOCK_KEY);
        } catch {
          // Ignore storage errors.
        }
        window.location.replace('/login');
        return;
      }
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) throw new Error(data.error ?? `Delete failed (${res.status})`);
    } catch (err) {
      setMessages(previous);
      setError(err instanceof Error ? err.message : String(err));
    }
  }

  const partnerName = people.find((p) => p.person.id !== me)?.person.name;
  const placeholder = !me
    ? 'Pick who you are in the top bar first'
    : partnerName
      ? `Message ${partnerName}…`
      : 'Write a message…';

  return (
    <section className="card" id="chat" data-collapsed={collapsed}>
      <div className="section-head">
        <div className="section-title-wrap" onClick={toggleCollapsed}>
          <h2>Chat</h2>
          {collapsed && unread > 0 && <span className="chat-unread">{unread} new</span>}
          {collapsed && unread === 0 && <span className="subtle">(Collapsed)</span>}
        </div>
        <div className="spacer" />
        {!collapsed && !me && <span className="subtle">Pick who you are in the top bar to reply</span>}
        {!collapsed && me && messages.length > 0 && showJump && (
          <button type="button" className="collapse-btn" onClick={jumpToLatest}>
            Jump to latest
          </button>
        )}
        <button
          type="button"
          className="collapse-btn"
          onClick={toggleCollapsed}
          aria-expanded={!collapsed}
          title={collapsed ? 'Expand section' : 'Collapse section'}
        >
          {collapsed ? '▼ Expand' : '▲ Collapse'}
        </button>
      </div>

      {!collapsed && (
        <>
          {error && (
            <div className="notice" data-tone="critical" style={{ marginBottom: 12 }}>
              <span className="notice-icon" aria-hidden="true">
                !
              </span>
              <span>{error}</span>
            </div>
          )}

          <div
            ref={threadRef}
            className="chat-thread"
            onScroll={handleThreadScroll}
            role="log"
            aria-live="polite"
            aria-label="Conversation"
          >
            {messages.length === 0 ? (
              <p className="checkin-empty" style={{ textAlign: 'center', padding: '28px 12px' }}>
                No messages yet — say hi or drop a quick check-in note.
              </p>
            ) : (
              <ol className="chat-list">
                {messages.map((msg, i) => {
                  const sender = peopleById.get(msg.personId);
                  const mine = me !== null && msg.personId === me;
                  const msgDay = dayOf(new Date(msg.createdAt), timezone);
                  const prevDay = i > 0 ? dayOf(new Date(messages[i - 1].createdAt), timezone) : null;
                  const showDay = msgDay !== prevDay;
                  const isLatest = i === messages.length - 1;
                  const isTemp = msg.id.startsWith('temp-');

                  return (
                    <li
                      key={msg.id}
                      ref={isLatest ? latestRef : undefined}
                      tabIndex={isLatest ? -1 : undefined}
                      className={`chat-row ${isLatest ? 'chat-msg-latest' : ''}`}
                      data-mine={mine}
                      data-slot={sender?.slot ?? 0}
                    >
                      {showDay && (
                        <div className="chat-day" aria-label={formatDayLabel(msgDay, today)}>
                          <span>{formatDayLabel(msgDay, today)}</span>
                        </div>
                      )}
                      <div className="chat-bubble-wrap">
                        <div className="chat-bubble" data-mine={mine}>
                          <div className="chat-meta">
                            <span className="chat-sender">
                              <span className="swatch" aria-hidden="true" />
                              {sender?.name ?? 'Unknown'}
                            </span>
                            <time className="chat-time" dateTime={msg.createdAt}>
                              {formatClock(msg.createdAt, timezone)}
                            </time>
                          </div>
                          <p className="chat-body">{msg.body}</p>
                        </div>
                        {mine && !isTemp && (
                          <button
                            type="button"
                            className="chat-delete"
                            onClick={() => void remove(msg)}
                            aria-label="Delete message"
                          >
                            Delete
                          </button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ol>
            )}
          </div>

          <form className="chat-form" onSubmit={onSubmit}>
            <label htmlFor="chat-input" className="sr-only">
              Message
            </label>
            <textarea
              id="chat-input"
              className="input chat-input"
              rows={1}
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={onKeyDown}
              maxLength={MAX_CHAT_MESSAGE}
              placeholder={placeholder}
              disabled={!me || sending}
              enterKeyHint="send"
            />
            <button className="btn btn-primary" type="submit" disabled={!me || sending || !draft.trim()}>
              {sending ? 'Sending…' : 'Send'}
            </button>
          </form>
          {draft.length > MAX_CHAT_MESSAGE - 200 && (
            <p className="field-hint" style={{ textAlign: 'right', marginTop: 4 }}>
              {draft.length} / {MAX_CHAT_MESSAGE}
            </p>
          )}
        </>
      )}
    </section>
  );
}
