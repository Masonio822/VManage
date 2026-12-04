import { describe, expect, it } from 'vitest';
import { addDays, formatMessageTime, formatTimeRange, toLocalIsoDate } from './dates';

describe('addDays', () => {
  it('moves forward across a month boundary', () => {
    const result = addDays(new Date(2026, 0, 30), 3);
    expect(toLocalIsoDate(result)).toBe('2026-02-02');
  });

  it('moves backward with a negative number', () => {
    const result = addDays(new Date(2026, 2, 1), -1);
    expect(toLocalIsoDate(result)).toBe('2026-02-28');
  });

  it('does not change the date it was given', () => {
    const original = new Date(2026, 5, 15);
    addDays(original, 10);
    expect(toLocalIsoDate(original)).toBe('2026-06-15');
  });
});

describe('toLocalIsoDate', () => {
  it('pads single-digit months and days with a zero', () => {
    expect(toLocalIsoDate(new Date(2026, 2, 7))).toBe('2026-03-07');
  });
});

describe('formatTimeRange', () => {
  it('shows the day once and both times', () => {
    const start = new Date(2026, 11, 5, 9, 0);
    const end = new Date(2026, 11, 5, 12, 0);
    expect(formatTimeRange(start, end)).toBe('Sat, Dec 5, 9:00 AM – 12:00 PM');
  });
});

describe('formatMessageTime', () => {
  const now = new Date(2026, 11, 2, 15, 0); // Wed, Dec 2

  it('shows just the time for today', () => {
    expect(formatMessageTime(new Date(2026, 11, 2, 9, 5), now)).toBe('9:05 AM');
  });

  it('says Yesterday for yesterday, even late at night', () => {
    expect(formatMessageTime(new Date(2026, 11, 1, 23, 59), now)).toBe('Yesterday');
  });

  it('shows the weekday within the past week', () => {
    expect(formatMessageTime(new Date(2026, 10, 29, 12, 0), now)).toBe('Sun');
  });

  it('shows the date for anything older', () => {
    expect(formatMessageTime(new Date(2026, 10, 20, 12, 0), now)).toBe('Nov 20');
  });
});
