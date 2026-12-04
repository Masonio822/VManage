import { describe, expect, it } from 'vitest';
import type { EventFormValues } from './eventValidation';
import { toFormValues, validateEvent } from './eventValidation';

/** A form filled in correctly. Tests break one thing at a time. */
function goodValues(): EventFormValues {
  return {
    title: '  Park Cleanup  ',
    category: 'environment',
    start: '2026-12-05T09:00',
    end: '2026-12-05T12:00',
    location: ' Riverside Park ',
    capacity: '10',
    description: 'Gloves provided.',
    skills: 'Gardening, heavy lifting',
  };
}

describe('validateEvent', () => {
  it('builds an event from good values and trims extra spaces', () => {
    const result = validateEvent(goodValues(), 'e1');
    expect(result).toEqual({
      ok: true,
      event: {
        id: 'e1',
        title: 'Park Cleanup',
        category: 'environment',
        start: '2026-12-05T09:00',
        end: '2026-12-05T12:00',
        location: 'Riverside Park',
        capacity: 10,
        description: 'Gloves provided.',
        skills: ['Gardening', 'heavy lifting'],
      },
    });
  });

  it('limits how many skills an event can need', () => {
    const result = validateEvent({ ...goodValues(), skills: 'a,b,c,d,e,f,g,h,i' }, 'e1');
    expect(!result.ok && result.errors.skills).toBeTruthy();
  });

  it('allows an event to run over several days', () => {
    const result = validateEvent({ ...goodValues(), end: '2026-12-07T12:00' }, 'e1');
    expect(result.ok).toBe(true);
  });

  it('requires a title', () => {
    const result = validateEvent({ ...goodValues(), title: '   ' }, 'e1');
    expect(result.ok).toBe(false);
    expect(!result.ok && result.errors.title).toBeTruthy();
  });

  it('rejects a title that is too long', () => {
    const result = validateEvent({ ...goodValues(), title: 'x'.repeat(81) }, 'e1');
    expect(!result.ok && result.errors.title).toMatch(/80/);
  });

  it('rejects an unknown category', () => {
    const result = validateEvent({ ...goodValues(), category: 'parade' }, 'e1');
    expect(!result.ok && result.errors.category).toBeTruthy();
  });

  it('requires both times', () => {
    const result = validateEvent({ ...goodValues(), start: '', end: '' }, 'e1');
    expect(!result.ok && result.errors.start).toBeTruthy();
    expect(!result.ok && result.errors.end).toBeTruthy();
  });

  it('rejects an end time that is not after the start', () => {
    const same = validateEvent({ ...goodValues(), end: '2026-12-05T09:00' }, 'e1');
    expect(!same.ok && same.errors.end).toMatch(/end after it starts/);

    const before = validateEvent({ ...goodValues(), end: '2026-12-04T09:00' }, 'e1');
    expect(before.ok).toBe(false);
  });

  it.each(['', '0', '-3', '2.5', 'ten'])('rejects a capacity of "%s"', (capacity) => {
    const result = validateEvent({ ...goodValues(), capacity }, 'e1');
    expect(!result.ok && result.errors.capacity).toBeTruthy();
  });

  it('reports every problem at once', () => {
    const result = validateEvent({ ...goodValues(), title: '', capacity: '' }, 'e1');
    expect(!result.ok && Object.keys(result.errors).sort()).toEqual(['capacity', 'title']);
  });
});

describe('toFormValues', () => {
  it('turns an event back into form values that validate the same', () => {
    const first = validateEvent(goodValues(), 'e1');
    if (!first.ok) throw new Error('expected good values to pass');

    const again = validateEvent(toFormValues(first.event), 'e1');
    expect(again).toEqual(first);
  });

  it('drops seconds so the date inputs accept the value', () => {
    const first = validateEvent(goodValues(), 'e1');
    if (!first.ok) throw new Error('expected good values to pass');

    const values = toFormValues({ ...first.event, start: '2026-12-05T09:00:30' });
    expect(values.start).toBe('2026-12-05T09:00');
  });
});
