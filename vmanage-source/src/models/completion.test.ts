import { describe, expect, it } from 'vitest';
import {
  defaultHourEntries,
  endedSinceLastVisit,
  eventLengthHours,
  eventsNeedingWrapUp,
  validateHourEntries,
} from './completion';
import type { HourLog, SignUp, VolunteerEvent } from './types';

const now = new Date(2026, 11, 2, 12, 0);

const event = (id: string, start: string, end: string, completedAt?: string): VolunteerEvent => ({
  id,
  title: id,
  description: '',
  location: '',
  start,
  end,
  category: 'food',
  capacity: 5,
  ...(completedAt ? { completedAt } : {}),
});

const threeHours = event('e1', '2026-11-28T09:00', '2026-11-28T12:00');

describe('eventsNeedingWrapUp', () => {
  it('lists finished events not yet completed, newest first', () => {
    const result = eventsNeedingWrapUp(
      [
        threeHours,
        event('older', '2026-11-20T09:00', '2026-11-20T10:00'),
        event('done', '2026-11-25T09:00', '2026-11-25T10:00', '2026-11-25T12:00:00Z'),
        event('future', '2026-12-10T09:00', '2026-12-10T10:00'),
        event('running', '2026-12-02T11:00', '2026-12-02T13:00'),
      ],
      now,
    );
    expect(result.map((e) => e.id)).toEqual(['e1', 'older']);
  });
});

describe('endedSinceLastVisit', () => {
  it('is true for events that ended after the last visit', () => {
    expect(endedSinceLastVisit(threeHours, new Date(2026, 10, 27))).toBe(true);
    expect(endedSinceLastVisit(threeHours, new Date(2026, 10, 29))).toBe(false);
  });

  it('treats everything as new on the very first visit', () => {
    expect(endedSinceLastVisit(threeHours, undefined)).toBe(true);
  });
});

describe('eventLengthHours', () => {
  it('rounds to the nearest quarter hour', () => {
    expect(eventLengthHours(threeHours)).toBe(3);
    expect(eventLengthHours(event('x', '2026-11-28T09:00', '2026-11-28T10:20'))).toBe(1.25);
  });
});

describe('defaultHourEntries', () => {
  const signUps: SignUp[] = [
    { id: 's1', volunteerId: 'v1', eventId: 'e1', signedUpAt: '' },
    { id: 's2', volunteerId: 'v2', eventId: 'e1', signedUpAt: '' },
    { id: 's3', volunteerId: 'v3', eventId: 'other', signedUpAt: '' },
  ];
  const logs: HourLog[] = [
    { id: 'h1', volunteerId: 'v2', eventId: 'e1', hours: 1.5 },
    { id: 'h2', volunteerId: 'v4', eventId: 'e1', hours: 2 },
  ];

  it('uses logged hours when there are some, otherwise the event length', () => {
    expect(defaultHourEntries(threeHours, signUps, logs)).toEqual([
      { volunteerId: 'v1', hours: '3' },
      { volunteerId: 'v2', hours: '1.5' },
      // Logged hours without a sign-up (a walk-in) still show up.
      { volunteerId: 'v4', hours: '2' },
    ]);
  });
});

describe('validateHourEntries', () => {
  it('keeps people with hours and drops blanks and zeros', () => {
    const result = validateHourEntries(
      [
        { volunteerId: 'v1', hours: '2.5' },
        { volunteerId: 'v2', hours: '' },
        { volunteerId: 'v3', hours: '0' },
      ],
      threeHours,
    );
    expect(result).toEqual({ ok: true, hours: [{ volunteerId: 'v1', hours: 2.5 }] });
  });

  it('rounds to the nearest quarter hour', () => {
    const result = validateHourEntries([{ volunteerId: 'v1', hours: '1.1' }], threeHours);
    expect(result.ok && result.hours[0]?.hours).toBe(1);
  });

  it.each(['abc', '-1'])('rejects "%s"', (hours) => {
    const result = validateHourEntries([{ volunteerId: 'v1', hours }], threeHours);
    expect(!result.ok && result.errors.v1).toMatch(/number of hours/);
  });

  it('rejects more hours than the event lasted', () => {
    const result = validateHourEntries([{ volunteerId: 'v1', hours: '4' }], threeHours);
    expect(!result.ok && result.errors.v1).toMatch(/3 hours long/);
  });
});
