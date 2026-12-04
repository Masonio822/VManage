import { describe, expect, it } from 'vitest';
import { describeFill, getInitials, pluralize } from './text';

describe('getInitials', () => {
  it.each([
    ['Maya Thompson', 'MT'],
    ['maya', 'M'],
    ['Mary Ann de la Cruz', 'MC'],
    ['  extra   spaces  ', 'ES'],
    ['', '?'],
  ])('turns "%s" into "%s"', (name, expected) => {
    expect(getInitials(name)).toBe(expected);
  });
});

describe('pluralize', () => {
  it('uses the singular word for exactly one', () => {
    expect(pluralize(1, 'event')).toBe('1 event');
  });

  it('adds an s for zero or more than one', () => {
    expect(pluralize(0, 'event')).toBe('0 events');
    expect(pluralize(4, 'event')).toBe('4 events');
  });

  it('accepts an irregular plural', () => {
    expect(pluralize(2, 'person', 'people')).toBe('2 people');
  });
});

describe('describeFill', () => {
  it('shows filled out of capacity', () => {
    expect(describeFill(3, 12)).toBe('3 of 12 signed up');
  });

  it('handles events with no capacity set', () => {
    expect(describeFill(2, 0)).toBe('2 signed up (no limit set)');
  });
});
