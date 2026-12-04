import { describe, expect, it } from 'vitest';
import {
  escapeText,
  foldLine,
  formatParam,
  fromICalDateTime,
  parseContentLine,
  toICalDateTime,
  toICalUtc,
  unescapeText,
  unfoldLines,
} from './icalFormat';

describe('escapeText / unescapeText', () => {
  it('escapes commas, semicolons, backslashes, and line breaks', () => {
    expect(escapeText('a,b;c\\d\ne')).toBe('a\\,b\\;c\\\\d\\ne');
  });

  it('gets the original text back', () => {
    const tricky = 'Bring: gloves, bags; water\nC:\\path\\n (not a newline)';
    expect(unescapeText(escapeText(tricky))).toBe(tricky);
  });

  it('reads a capital \\N as a line break too', () => {
    expect(unescapeText('one\\Ntwo')).toBe('one\ntwo');
  });
});

describe('formatParam', () => {
  it('leaves simple values alone', () => {
    expect(formatParam('Sam')).toBe('Sam');
  });

  it('quotes values with special characters', () => {
    expect(formatParam('Lee, Sam')).toBe('"Lee, Sam"');
  });

  it('swaps double quotes for single quotes', () => {
    expect(formatParam('Sam "The Helper" Lee')).toBe("Sam 'The Helper' Lee");
  });
});

describe('foldLine / unfoldLines', () => {
  it('leaves short lines alone', () => {
    expect(foldLine('SUMMARY:Short')).toBe('SUMMARY:Short');
  });

  it('keeps every folded piece within 75 bytes', () => {
    const line = `DESCRIPTION:${'é'.repeat(100)}`;
    const pieces = foldLine(line).split('\r\n');
    expect(pieces.length).toBeGreaterThan(1);
    for (const piece of pieces) {
      expect(new TextEncoder().encode(piece).length).toBeLessThanOrEqual(75);
    }
  });

  it('unfolds back to the original line', () => {
    const line = `DESCRIPTION:${'word '.repeat(40)}🙂 done`;
    expect(unfoldLines(foldLine(line))).toEqual([line]);
  });

  it('handles files with plain LF line breaks', () => {
    expect(unfoldLines('A:1\nB:2\n wrapped\n')).toEqual(['A:1', 'B:2wrapped']);
  });
});

describe('parseContentLine', () => {
  it('reads a simple line', () => {
    expect(parseContentLine('SUMMARY:Park Cleanup')).toEqual({
      name: 'SUMMARY',
      params: {},
      value: 'Park Cleanup',
    });
  });

  it('reads quoted parameters that contain colons and commas', () => {
    const line = parseContentLine(
      'ATTENDEE;CN="Lee, Sam";X-AT="2026-12-01T10:00:00Z":mailto:a@b.c',
    );
    expect(line?.params).toEqual({ CN: 'Lee, Sam', 'X-AT': '2026-12-01T10:00:00Z' });
    expect(line?.value).toBe('mailto:a@b.c');
  });

  it('upper-cases names', () => {
    expect(parseContentLine('summary;value=text:Hi')?.name).toBe('SUMMARY');
  });

  it('rejects lines with no value', () => {
    expect(parseContentLine('NOT A LINE')).toBeUndefined();
  });
});

describe('dates', () => {
  it('writes our local times as floating times', () => {
    expect(toICalDateTime('2026-12-05T09:00')).toBe('20261205T090000');
  });

  it('writes UTC timestamps with a Z', () => {
    expect(toICalUtc(new Date(Date.UTC(2026, 11, 5, 14, 30, 5)))).toBe('20261205T143005Z');
  });

  it('reads floating times back the same', () => {
    expect(fromICalDateTime('20261205T090000')).toBe('2026-12-05T09:00');
  });

  it('reads whole-day dates as midnight', () => {
    expect(fromICalDateTime('20261205')).toBe('2026-12-05T00:00');
  });

  it('converts UTC times to local time', () => {
    const expected = new Date(Date.UTC(2026, 11, 5, 14, 0));
    const result = fromICalDateTime('20261205T140000Z');
    expect(result && new Date(result).getTime()).toBe(expected.getTime());
  });

  it('returns undefined for garbage', () => {
    expect(fromICalDateTime('next tuesday')).toBeUndefined();
  });
});
