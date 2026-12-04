import { describe, expect, it } from 'vitest';
import {
  buildLeaderboard,
  eventsNeedingVolunteers,
  filterHourLogs,
  hoursByCategory,
  hoursByMonth,
  isInRange,
  resolveDateRange,
  summarizeHours,
} from './reports';
import type { HourLog, SignUp, Volunteer, VolunteerEvent } from './types';

const now = new Date(2026, 11, 2, 12, 0); // Dec 2, 2026

const event = (
  id: string,
  start: string,
  category: VolunteerEvent['category'] = 'food',
  capacity = 4,
): VolunteerEvent => ({
  id,
  title: id,
  description: '',
  location: '',
  start,
  end: start,
  category,
  capacity,
});

const volunteer = (id: string, name: string): Volunteer => ({ id, name, email: '', skills: [] });

const log = (volunteerId: string, eventId: string, hours: number): HourLog => ({
  id: `${volunteerId}-${eventId}-${hours}`,
  volunteerId,
  eventId,
  hours,
});

const events = [
  event('sep', '2026-09-10T09:00', 'environment'),
  event('nov', '2026-11-20T09:00', 'food'),
  event('nov2', '2026-11-28T09:00', 'education'),
];

describe('resolveDateRange', () => {
  it('has no limits for all time', () => {
    expect(resolveDateRange('all', now)).toEqual({ ok: true, range: {} });
  });

  it('starts this month on the 1st', () => {
    const result = resolveDateRange('month', now);
    expect(result.ok && result.range.from).toEqual(new Date(2026, 11, 1));
  });

  it('goes back 30 days', () => {
    const result = resolveDateRange('30', now);
    expect(result.ok && result.range.from).toEqual(new Date(2026, 10, 2));
  });

  it('includes the whole last day of a custom range', () => {
    const result = resolveDateRange('custom', now, '2026-11-01', '2026-11-20');
    expect(result.ok && isInRange(new Date(2026, 10, 20, 21, 0), result.range)).toBe(true);
  });

  it('rejects a custom range that ends before it starts', () => {
    const result = resolveDateRange('custom', now, '2026-11-20', '2026-11-01');
    expect(!result.ok && result.error).toMatch(/on or before/);
  });

  it('allows a custom range with only one end', () => {
    const result = resolveDateRange('custom', now, '2026-11-01', '');
    expect(result.ok && result.range.to).toBeUndefined();
  });
});

describe('filterHourLogs', () => {
  const logs = [
    log('v1', 'sep', 2),
    log('v1', 'nov', 3),
    log('v2', 'nov2', 1),
    log('v2', 'gone', 9),
  ];

  it('drops hours for deleted events', () => {
    expect(filterHourLogs(logs, events, {}, '')).toHaveLength(3);
  });

  it('filters by the event date', () => {
    const range = { from: new Date(2026, 10, 1) };
    expect(filterHourLogs(logs, events, range, '').map((l) => l.eventId)).toEqual(['nov', 'nov2']);
  });

  it('filters by category', () => {
    expect(filterHourLogs(logs, events, {}, 'education').map((l) => l.eventId)).toEqual(['nov2']);
  });
});

describe('buildLeaderboard', () => {
  const people = [
    volunteer('v1', 'Zoe'),
    volunteer('v2', 'Adam'),
    volunteer('v3', 'Maya'),
    volunteer('v4', 'Bo'),
  ];
  const logs = [
    log('v1', 'sep', 2),
    log('v1', 'nov', 3),
    log('v2', 'nov', 5),
    log('v3', 'nov2', 1),
  ];

  it('ranks by hours, sharing ranks on ties, and leaves out people with nothing', () => {
    const rows = buildLeaderboard(people, logs);
    expect(rows.map((r) => `${r.rank} ${r.volunteer.name} ${r.hours}`)).toEqual([
      '1 Adam 5',
      '1 Zoe 5',
      '3 Maya 1',
    ]);
  });

  it('can rank by number of events instead', () => {
    const rows = buildLeaderboard(people, logs, 'events');
    expect(rows.map((r) => `${r.rank} ${r.volunteer.name} ${r.events}`)).toEqual([
      '1 Zoe 2',
      '2 Adam 1',
      '2 Maya 1',
    ]);
  });
});

describe('summarizeHours', () => {
  it('adds up hours, people, and events', () => {
    expect(summarizeHours([log('v1', 'a', 2), log('v1', 'b', 3), log('v2', 'a', 1)])).toEqual({
      totalHours: 6,
      volunteersServed: 2,
      eventsServed: 2,
      averageHours: 3,
    });
  });

  it('avoids dividing by zero when nobody served', () => {
    expect(summarizeHours([]).averageHours).toBe(0);
  });
});

describe('hoursByCategory', () => {
  it('includes every category, biggest first', () => {
    const result = hoursByCategory([log('v1', 'nov', 3), log('v2', 'sep', 1)], events);
    expect(result).toHaveLength(6);
    expect(result.slice(0, 2)).toEqual([
      { category: 'food', hours: 3 },
      { category: 'environment', hours: 1 },
    ]);
  });
});

describe('hoursByMonth', () => {
  it('fills in quiet months between the first and last', () => {
    const result = hoursByMonth(
      [log('v1', 'sep', 2), log('v1', 'nov', 3), log('v2', 'nov2', 1)],
      events,
    );
    expect(result.map((m) => `${m.label} ${m.hours}`)).toEqual([
      'Sep 2026 2',
      'Oct 2026 0',
      'Nov 2026 4',
    ]);
  });

  it('is empty when there are no hours', () => {
    expect(hoursByMonth([], events)).toEqual([]);
  });
});

describe('eventsNeedingVolunteers', () => {
  const upcoming = [
    event('half', '2026-12-10T09:00', 'food', 4),
    event('empty', '2026-12-20T09:00', 'health', 4),
    event('full', '2026-12-05T09:00', 'food', 1),
    event('past', '2026-11-01T09:00', 'food', 4),
  ];
  const signUps: SignUp[] = [
    { id: 's1', volunteerId: 'v1', eventId: 'half', signedUpAt: '' },
    { id: 's2', volunteerId: 'v2', eventId: 'half', signedUpAt: '' },
    { id: 's3', volunteerId: 'v1', eventId: 'full', signedUpAt: '' },
  ];

  it('lists upcoming events that are not full, emptiest first', () => {
    const result = eventsNeedingVolunteers(upcoming, signUps, '', now);
    expect(result.map((r) => `${r.event.id} ${r.filled} ${r.spotsLeft}`)).toEqual([
      'empty 0 4',
      'half 2 2',
    ]);
  });

  it('can be limited to one category', () => {
    const result = eventsNeedingVolunteers(upcoming, signUps, 'food', now);
    expect(result.map((r) => r.event.id)).toEqual(['half']);
  });
});
