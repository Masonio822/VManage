import { describe, expect, it } from 'vitest';
import type { HourLog, SignUp, Volunteer, VolunteerEvent } from './types';
import { getVolunteerHistory, summarizeVolunteers } from './volunteerStats';

const volunteer = (id: string, name: string): Volunteer => ({ id, name, email: '', skills: [] });

const event = (id: string, start: string): VolunteerEvent => ({
  id,
  title: id,
  description: '',
  location: '',
  start,
  end: start,
  category: 'other',
  capacity: 5,
});

const signUp = (volunteerId: string, eventId: string): SignUp => ({
  id: `${volunteerId}-${eventId}`,
  volunteerId,
  eventId,
  signedUpAt: '2026-11-01T00:00:00Z',
});

const hours = (volunteerId: string, amount: number): HourLog => ({
  id: `${volunteerId}-${amount}`,
  volunteerId,
  eventId: 'past',
  hours: amount,
});

describe('summarizeVolunteers', () => {
  const now = new Date(2026, 11, 2, 12, 0);
  const events = [event('past', '2026-11-20T09:00'), event('future', '2026-12-10T09:00')];

  it('counts sign-ups, upcoming events, and hours for each person', () => {
    const [summary] = summarizeVolunteers(
      [volunteer('v1', 'Maya')],
      [signUp('v1', 'past'), signUp('v1', 'future')],
      [hours('v1', 3), hours('v1', 1.5)],
      events,
      now,
    );
    expect(summary).toMatchObject({ eventsSignedUp: 2, upcomingEvents: 1, totalHours: 4.5 });
  });

  it('gives zeros to someone who has not done anything yet', () => {
    const [summary] = summarizeVolunteers([volunteer('v1', 'Maya')], [], [], events, now);
    expect(summary).toMatchObject({ eventsSignedUp: 0, upcomingEvents: 0, totalHours: 0 });
  });

  it('sorts people by name', () => {
    const result = summarizeVolunteers(
      [volunteer('v1', 'Zoe'), volunteer('v2', 'adam'), volunteer('v3', 'Maya')],
      [],
      [],
      events,
      now,
    );
    expect(result.map((s) => s.volunteer.name)).toEqual(['adam', 'Maya', 'Zoe']);
  });

  it('ignores records for volunteers who are not in the list', () => {
    const result = summarizeVolunteers(
      [volunteer('v1', 'Maya')],
      [signUp('gone', 'past')],
      [hours('gone', 2)],
      events,
      now,
    );
    expect(result).toHaveLength(1);
    expect(result[0]?.totalHours).toBe(0);
  });
});

describe('getVolunteerHistory', () => {
  const now = new Date(2026, 11, 2, 12, 0);
  const events = [
    event('old', '2026-10-01T09:00'),
    event('recent', '2026-11-25T09:00'),
    event('soon', '2026-12-05T09:00'),
    event('later', '2026-12-20T09:00'),
  ];

  it('lists upcoming events soonest first, then past events newest first', () => {
    const history = getVolunteerHistory(
      'v1',
      ['old', 'later', 'recent', 'soon'].map((id) => signUp('v1', id)),
      [],
      events,
      now,
    );
    expect(history.map((h) => `${h.event.id} ${h.upcoming}`)).toEqual([
      'soon true',
      'later true',
      'recent false',
      'old false',
    ]);
  });

  it('adds up hours per event and leaves out other volunteers', () => {
    const logs: HourLog[] = [
      { id: 'h1', volunteerId: 'v1', eventId: 'recent', hours: 2 },
      { id: 'h2', volunteerId: 'v1', eventId: 'recent', hours: 1.5 },
      { id: 'h3', volunteerId: 'v2', eventId: 'recent', hours: 9 },
    ];
    const history = getVolunteerHistory('v1', [signUp('v1', 'recent')], logs, events, now);
    expect(history).toHaveLength(1);
    expect(history[0]?.hours).toBe(3.5);
  });

  it('includes events with logged hours even without a sign-up', () => {
    const logs: HourLog[] = [{ id: 'h1', volunteerId: 'v1', eventId: 'old', hours: 2 }];
    const history = getVolunteerHistory('v1', [], logs, events, now);
    expect(history.map((h) => h.event.id)).toEqual(['old']);
  });

  it('skips sign-ups for events that no longer exist', () => {
    expect(getVolunteerHistory('v1', [signUp('v1', 'deleted')], [], events, now)).toEqual([]);
  });
});
