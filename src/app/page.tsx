import { cookies } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import ActivityFeed from '@/components/ActivityFeed';
import AutoSync from '@/components/AutoSync';
import ChatPanel from '@/components/ChatPanel';
import GoalTracker from '@/components/GoalTracker';
import HeadToHead from '@/components/HeadToHead';
import PersonCard from '@/components/PersonCard';
import StrictSessionGuard from '@/components/StrictSessionGuard';
import Toolbar from '@/components/Toolbar';
import WeeklyRecap from '@/components/WeeklyRecap';
import { authState, ME_COOKIE, type AuthState } from '@/lib/auth';
import { formatFullDay } from '@/lib/date';
import { computeWeeklyWinner } from '@/lib/metrics';
import { getDashboardData, SYNC_TTL_MS } from '@/lib/sync';
import { normalizeWindow } from '@/lib/window';

export const dynamic = 'force-dynamic';

function SetupError({ message }: { message: string }) {
  return (
    <main className="centered">
      <div className="card panel">
        <h1>connect can&apos;t reach its database</h1>
        <p>{message}</p>
        <p className="subtle">
          Set <code>DATABASE_URL</code> to a Postgres connection string (Neon and Supabase both have a free tier), then
          reload. Locally you can leave it unset and the app will keep its data in <code>.data/connect.json</code>.
        </p>
      </div>
    </main>
  );
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const sp = await searchParams;
  const raw = Array.isArray(sp.window) ? sp.window[0] : sp.window;
  const windowDays = normalizeWindow(raw);

  let state: AuthState | null = null;
  let data: Awaited<ReturnType<typeof getDashboardData>> | null = null;
  let setupError: string | null = null;

  try {
    state = await authState();
    if (state === 'ok') data = await getDashboardData(windowDays);
  } catch (err) {
    setupError = err instanceof Error ? err.message : String(err);
  }

  if (setupError) return <SetupError message={setupError} />;

  // redirect() signals via a thrown value — keep it outside the try above.
  if (state !== 'ok' || !data) redirect('/login');
  if (data.people.length === 0) redirect('/settings');

  const isStale = !data.lastSync || Date.now() - new Date(data.lastSync).getTime() >= SYNC_TTL_MS;
  const me = (await cookies()).get(ME_COOKIE)?.value ?? null;
  const meIsValid = data.people.some((p) => p.person.id === me);
  const weeklyWinner = computeWeeklyWinner(data.people);

  return (
    <StrictSessionGuard>
      <AutoSync needsSync={isStale} />
      <main className="shell">
        <Toolbar
          people={data.people.map((p) => ({ id: p.person.id, name: p.person.name, slot: p.person.slot }))}
          me={meIsValid ? me : null}
          windowDays={data.windowDays}
          lastSync={data.lastSync}
          dateLabel={formatFullDay(data.today)}
          timezone={data.timezone}
        />

        <div className="dashboard">
          {(!data.githubPrecise || data.storeKind === 'file' || data.people.length === 1) && (
            <div className="notices">
              {!data.githubPrecise && (
                <div className="notice" data-tone="warning">
                  <span className="notice-icon" aria-hidden="true">
                    !
                  </span>
                  <span>
                    <strong>GitHub history is approximate.</strong> Add <code>GITHUB_TOKEN</code> for the exact
                    contribution calendar across a full year.
                  </span>
                </div>
              )}

              {data.storeKind === 'file' && (
                <div className="notice">
                  <span className="notice-icon" aria-hidden="true">
                    i
                  </span>
                  <span>
                    Local mode — data is stored in <code>.data/connect.json</code>. Set <code>DATABASE_URL</code> before
                    deploying.
                  </span>
                </div>
              )}

              {data.people.length === 1 && (
                <div className="notice">
                  <span className="notice-icon" aria-hidden="true">
                    i
                  </span>
                  <span>
                    Only one person is set up. <Link href="/settings">Add the second</Link> to unlock head-to-head
                    comparison.
                  </span>
                </div>
              )}
            </div>
          )}

          <section className="section-group" id="cards" tabIndex={-1} aria-label="Overview">
            <h2 className="group-label">Overview</h2>
            <div className="person-grid">
              {data.people.map((view) => (
                <PersonCard
                  key={view.person.id}
                  view={view}
                  me={meIsValid ? me : null}
                  isWeeklyWinner={weeklyWinner.winnerId === view.person.id}
                />
              ))}
            </div>
          </section>

          <div className="section-group">
            <h2 className="group-label">Weekly summary</h2>
            <div className="group-stack">
              <WeeklyRecap people={data.people} today={data.today} />
              <HeadToHead people={data.people} />
            </div>
          </div>

          <div className="section-group">
            <h2 className="group-label">Daily workspace</h2>
            <div className="group-stack">
              <GoalTracker
                people={data.people}
                today={data.today}
                timezone={data.timezone}
                me={meIsValid ? me : null}
              />
              <ChatPanel
                people={data.people}
                initialMessages={data.messages}
                today={data.today}
                timezone={data.timezone}
                me={meIsValid ? me : null}
              />
            </div>
          </div>

          <div className="section-group">
            <h2 className="group-label">Updates</h2>
            <div className="group-stack">
              <ActivityFeed people={data.people} />
            </div>
          </div>
        </div>
      </main>
    </StrictSessionGuard>
  );
}
