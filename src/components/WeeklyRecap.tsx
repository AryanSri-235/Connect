'use client';

import { useState } from 'react';
import { getCalendarWeekDays, formatDay, type Day } from '@/lib/date';
import { num } from '@/lib/format';
import { computeWeeklyWinner, sumWindow } from '@/lib/metrics';
import type { DailyStat, PersonView } from '@/lib/types';
import SectionHeader from './SectionHeader';

type WeekMode = 'this-week' | 'last-week';

export default function WeeklyRecap({
  people,
  today,
}: {
  people: PersonView[];
  today: Day;
}) {
  const [mode, setMode] = useState<WeekMode>('this-week');
  const [collapsed, setCollapsed] = useState(false);

  if (people.length === 0) return null;

  const selectedDays = getCalendarWeekDays(today, mode === 'this-week' ? 0 : -1);
  const rangeLabel = `${formatDay(selectedDays[0])} – ${formatDay(selectedDays[6])}`;
  const modeLabel = mode === 'this-week' ? `This week · ${rangeLabel}` : `Last week · ${rangeLabel}`;

  const weeklyWinner = computeWeeklyWinner(people, selectedDays);
  const winnerPerson = people.find((p) => p.person.id === weeklyWinner.winnerId);

  return (
    <section className="card weekly-recap" id="weekly-recap" tabIndex={-1} data-collapsed={collapsed}>
      <SectionHeader
        title="Weekly recap"
        subtitle={modeLabel}
        collapsed={collapsed}
        onToggle={() => setCollapsed((v) => !v)}
        actions={
          <div className="segmented" role="group" aria-label="Recap timeframe">
            <button
              type="button"
              aria-pressed={mode === 'this-week'}
              onClick={() => setMode('this-week')}
            >
              This week
            </button>
            <button
              type="button"
              aria-pressed={mode === 'last-week'}
              onClick={() => setMode('last-week')}
            >
              Last week
            </button>
          </div>
        }
      />

      {!collapsed && (
        <>
          <div className="recap-banner" data-winner={Boolean(winnerPerson)}>
            {winnerPerson ? (
              <div className="winner-spotlight">
                <span className="crown-badge">Leading</span>
                <div className="winner-copy">
                  <span className="winner-title">{winnerPerson.person.name}</span>
                  <span className="winner-subtitle">ahead for {rangeLabel}</span>
                </div>
              </div>
            ) : weeklyWinner.isTie ? (
              <div className="winner-spotlight">
                <span className="badge">Tied</span>
                <div className="winner-copy">
                  <span className="winner-subtitle">Equal consistency and output for {rangeLabel}</span>
                </div>
              </div>
            ) : (
              <div className="winner-spotlight">
                <span className="badge">In progress</span>
                <div className="winner-copy">
                  <span className="winner-subtitle">Log goals and contributions to take the lead</span>
                </div>
              </div>
            )}
          </div>

          <div className="recap-grid">
            {people.map((view) => {
              const { person, days, streak } = view;
              const byDay = new Map<Day, DailyStat>(days.map((s) => [s.day, s]));
              const weekStats = sumWindow(byDay, person, selectedDays);
              const isWinner = person.id === weeklyWinner.winnerId;
              const pct = Math.round((weekStats.daysMet / 7) * 100);
              const totalPoints = weekStats.github + weekStats.leetcode;
              const isPerfect = weekStats.daysMet === 7;

              return (
                <div key={person.id} className="recap-card" data-slot={person.slot}>
                  <div className="recap-card-head">
                    <span className="swatch" aria-hidden="true" />
                    <span className="recap-person-name">{person.name}</span>
                    {isWinner && <span className="crown-badge-sm">Lead</span>}
                  </div>

                  <div className="recap-metrics">
                    <div className="recap-metric-item">
                      <div className="meter-head">
                        <span className="recap-label">Goal consistency</span>
                        <span className="count">{weekStats.daysMet} / 7 days</span>
                      </div>
                      <div className="meter-track">
                        <div className="meter-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>

                    <div className="recap-stats-row">
                      <div>
                        <span className="subtle">GitHub</span>
                        <div className="stat-num">{num(weekStats.github)}</div>
                      </div>
                      <div>
                        <span className="subtle">LeetCode</span>
                        <div className="stat-num">{num(weekStats.leetcode)}</div>
                      </div>
                      <div>
                        <span className="subtle">Combined</span>
                        <div className="stat-num">{num(totalPoints)}</div>
                      </div>
                    </div>

                    {(isPerfect || streak.current >= 3 || totalPoints > 15) && (
                      <div className="recap-badges">
                        {isPerfect && (
                          <span className="badge" data-tone="good">
                            Perfect week
                          </span>
                        )}
                        {streak.current >= 3 && (
                          <span className="badge" data-tone="good">
                            {streak.current}-day streak
                          </span>
                        )}
                        {totalPoints > 15 && <span className="badge">High velocity</span>}
                      </div>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </>
      )}
    </section>
  );
}
