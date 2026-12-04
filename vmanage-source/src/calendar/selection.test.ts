import { describe, expect, it } from 'vitest';
import { nextHourRange, timesForSelection } from './selection';

describe('timesForSelection', () => {
  it('uses exact times picked in the week view', () => {
    const result = timesForSelection(
      new Date(2026, 11, 5, 13, 30),
      new Date(2026, 11, 5, 15, 0),
      false,
    );
    expect(result).toEqual({ start: '2026-12-05T13:30', end: '2026-12-05T15:00' });
  });

  it('turns one picked day into 9 to 10 AM', () => {
    // FullCalendar hands back midnight of the *next* day as the end.
    const result = timesForSelection(new Date(2026, 11, 5), new Date(2026, 11, 6), true);
    expect(result).toEqual({ start: '2026-12-05T09:00', end: '2026-12-05T10:00' });
  });

  it('runs several picked days from 9 AM on the first to 5 PM on the last', () => {
    const result = timesForSelection(new Date(2026, 11, 5), new Date(2026, 11, 8), true);
    expect(result).toEqual({ start: '2026-12-05T09:00', end: '2026-12-07T17:00' });
  });
});

describe('nextHourRange', () => {
  it('starts at the next full hour and lasts one hour', () => {
    expect(nextHourRange(new Date(2026, 11, 5, 14, 20))).toEqual({
      start: '2026-12-05T15:00',
      end: '2026-12-05T16:00',
    });
  });

  it('rolls over to the next day late at night', () => {
    expect(nextHourRange(new Date(2026, 11, 5, 23, 10))).toEqual({
      start: '2026-12-06T00:00',
      end: '2026-12-06T01:00',
    });
  });
});
