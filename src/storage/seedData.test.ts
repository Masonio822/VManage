import { describe, expect, it } from 'vitest';
import { toFormValues, validateEvent } from '../models/eventValidation';
import { buildSampleData, buildSampleEvents } from './seedData';

describe('buildSampleEvents', () => {
  const today = new Date(2026, 11, 2);
  const samples = buildSampleEvents(today);

  it('gives every sample its own ID', () => {
    const ids = samples.map((e) => e.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('keeps the original four samples first, with the same IDs', () => {
    expect(samples.slice(0, 4).map((e) => `${e.id} ${e.title}`)).toEqual([
      'sample-1 Food Bank Sorting',
      'sample-2 Park Cleanup',
      'sample-3 After-School Tutoring',
      'sample-4 Blood Drive Check-In',
    ]);
  });

  it('places events relative to today', () => {
    expect(samples[0]?.start).toBe('2026-12-03T09:00');
  });

  it('only contains events that would pass the event form', () => {
    for (const event of samples) {
      // The form doesn't handle "completed", so leave that out of the comparison.
      expect(validateEvent(toFormValues(event), event.id)).toEqual({
        ok: true,
        event: { ...event, completedAt: undefined },
      });
    }
  });

  it('leaves only the newest past event waiting to be wrapped up', () => {
    const waiting = samples.filter((e) => !e.completedAt && new Date(e.end) < today);
    expect(waiting.map((e) => e.title)).toEqual(['Senior Center Game Night']);
  });

  it('never puts two samples on the same day', () => {
    const days = samples.map((e) => e.start.slice(0, 10));
    expect(new Set(days).size).toBe(days.length);
  });
});

describe('buildSampleData', () => {
  const data = buildSampleData(new Date(2026, 11, 2));
  const eventIds = new Set(data.events?.map((e) => e.id));
  const volunteerIds = new Set(data.volunteers?.map((v) => v.id));

  it('only links sign-ups to volunteers and events that exist', () => {
    for (const signUp of data.signUps ?? []) {
      expect(volunteerIds.has(signUp.volunteerId)).toBe(true);
      expect(eventIds.has(signUp.eventId)).toBe(true);
    }
  });

  it('only logs hours for volunteers who signed up for that event', () => {
    const pairs = new Set(data.signUps?.map((s) => `${s.volunteerId} ${s.eventId}`));
    for (const log of data.hourLogs ?? []) {
      expect(pairs.has(`${log.volunteerId} ${log.eventId}`)).toBe(true);
    }
  });

  it('only sends sample messages to volunteers who exist', () => {
    for (const message of data.messages ?? []) {
      expect(volunteerIds.has(message.volunteerId)).toBe(true);
    }
  });

  it('never signs a volunteer up for the same event twice', () => {
    const pairs = data.signUps?.map((s) => `${s.volunteerId} ${s.eventId}`) ?? [];
    expect(new Set(pairs).size).toBe(pairs.length);
  });
});
