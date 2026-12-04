import { describe, expect, it } from 'vitest';
import type { VolunteerEvent } from '../models/types';
import { CATEGORY_COLORS, toCalendarEvent, toCalendarEvents } from './eventMapper';

/** A plain example event the tests can tweak as needed. */
const example: VolunteerEvent = {
  id: 'e1',
  title: 'Park Cleanup',
  description: 'Pick up litter.',
  location: 'Riverside Park',
  start: '2026-12-05T09:00',
  end: '2026-12-05T12:00',
  category: 'environment',
  capacity: 10,
};

describe('toCalendarEvent', () => {
  it('copies over the id, title, and times', () => {
    const result = toCalendarEvent(example);
    expect(result.id).toBe('e1');
    expect(result.title).toBe('Park Cleanup');
    expect(result.start).toBe('2026-12-05T09:00');
    expect(result.end).toBe('2026-12-05T12:00');
  });

  it('colors the event by its category', () => {
    const result = toCalendarEvent({ ...example, category: 'food' });
    expect(result.backgroundColor).toBe(CATEGORY_COLORS.food);
  });

  it('keeps the original event so click handlers can get it back', () => {
    const result = toCalendarEvent(example);
    expect(result.extendedProps?.volunteerEvent).toBe(example);
  });
});

describe('toCalendarEvents', () => {
  it('converts every event and keeps the order', () => {
    const second = { ...example, id: 'e2' };
    const result = toCalendarEvents([example, second]);
    expect(result.map((e) => e.id)).toEqual(['e1', 'e2']);
  });
});
