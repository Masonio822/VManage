import { describe, expect, it } from 'vitest';
import { PAGE_HEADERS, PAGES, hashDetail, pageFromHash } from './navigation';

describe('pageFromHash', () => {
  it.each([
    ['#volunteers', 'volunteers'],
    ['#/volunteers', 'volunteers'],
    ['#Calendar', 'calendar'],
    ['', 'dashboard'],
    ['#nope', 'dashboard'],
    ['#messages/volunteer-3', 'messages'],
  ])('reads "%s" as the %s page', (hash, expected) => {
    expect(pageFromHash(hash)).toBe(expected);
  });
});

describe('PAGE_HEADERS', () => {
  it('has a header for every page', () => {
    for (const page of PAGES) {
      expect(PAGE_HEADERS[page].title).not.toBe('');
    }
  });
});

describe('hashDetail', () => {
  it('reads the piece after the page name', () => {
    expect(hashDetail('#messages/volunteer-3')).toBe('volunteer-3');
  });

  it('decodes special characters', () => {
    expect(hashDetail('#messages/a%20b')).toBe('a b');
  });

  it('returns undefined when there is nothing after the page', () => {
    expect(hashDetail('#messages')).toBeUndefined();
  });
});
