/**
 * Low-level helpers for reading and writing the iCalendar (.ics) format.
 *
 * iCalendar is the standard calendar file format (RFC 5545). Google Calendar,
 * Outlook, and Apple Calendar can all open it. A file is just lines of text
 * like `SUMMARY:Park Cleanup`, grouped into blocks with `BEGIN:` and `END:`.
 *
 * There are a few rules that make it trickier than it looks, and this file
 * handles all of them so the rest of the app doesn't have to:
 *
 * - Commas, semicolons, backslashes, and line breaks in text must be escaped.
 * - Lines longer than 75 bytes get "folded" onto the next line, which starts
 *   with a space.
 * - Dates are written like `20261205T090000` instead of `2026-12-05T09:00`.
 * - Lines end with CRLF (`\r\n`), the Windows-style line break.
 */

/** The line break iCalendar requires. */
export const CRLF = '\r\n';

/** Longest a line can be, in bytes, before it has to be folded. */
const MAX_LINE_BYTES = 75;

/** One parsed line, like `ATTENDEE;CN=Sam:mailto:sam@example.com`. */
export interface ContentLine {
  /** The property name, upper-cased, like `ATTENDEE`. */
  name: string;
  /** Extra settings before the colon, like `{ CN: 'Sam' }`. Keys are upper-cased. */
  params: Record<string, string>;
  /** Everything after the first unquoted colon, still escaped. */
  value: string;
}

/**
 * Escapes text so it's safe to put in an iCalendar value.
 *
 * @param text - Plain text.
 * @returns The escaped text.
 */
export function escapeText(text: string): string {
  // Backslashes go first, or we'd end up escaping the escapes we just added.
  return text
    .replace(/\\/g, '\\\\')
    .replace(/;/g, '\\;')
    .replace(/,/g, '\\,')
    .replace(/\r?\n/g, '\\n');
}

/**
 * Undoes `escapeText`, turning an iCalendar value back into plain text.
 *
 * @param text - Escaped text from a file.
 * @returns The plain text.
 */
export function unescapeText(text: string): string {
  // One pass with a callback, so "\\n" (an escaped backslash then an n) isn't
  // mistaken for a line break.
  return text.replace(/\\([\\;,nN])/g, (_match, char: string) =>
    char === 'n' || char === 'N' ? '\n' : char,
  );
}

/**
 * Formats a parameter value, adding quotes if it contains characters that would
 * otherwise confuse a reader (colons, semicolons, or commas). Double quotes
 * aren't allowed inside parameters at all, so they're swapped for single ones.
 *
 * @param value - The parameter value.
 * @returns The value, quoted if needed.
 */
export function formatParam(value: string): string {
  const safe = value.replace(/"/g, "'").replace(/[\r\n]+/g, ' ');
  return /[:;,]/.test(safe) ? `"${safe}"` : safe;
}

/**
 * Splits a long line into 75-byte pieces, with each extra piece starting on a
 * new line with a space. We count bytes, not characters, because that's what
 * the standard says, and letters like "é" take two bytes.
 *
 * @param line - One unfolded line.
 * @returns The line, folded if it was too long.
 */
export function foldLine(line: string): string {
  const encoder = new TextEncoder();
  const pieces: string[] = [];
  let current = '';
  let currentBytes = 0;

  // Array.from splits by real characters, so emoji never get cut in half.
  for (const char of Array.from(line)) {
    const charBytes = encoder.encode(char).length;
    // Continuation lines start with a space, which uses up one of their 75 bytes.
    const limit = pieces.length === 0 ? MAX_LINE_BYTES : MAX_LINE_BYTES - 1;
    if (currentBytes + charBytes > limit) {
      pieces.push(current);
      current = '';
      currentBytes = 0;
    }
    current += char;
    currentBytes += charBytes;
  }
  pieces.push(current);

  return pieces.join(`${CRLF} `);
}

/**
 * Undoes line folding and splits the file into its lines. Accepts both CRLF
 * and plain LF line breaks, since files get edited on all kinds of computers.
 *
 * @param text - The whole file.
 * @returns Each unfolded, non-empty line.
 */
export function unfoldLines(text: string): string[] {
  return text
    .replace(/\r?\n[ \t]/g, '')
    .split(/\r?\n/)
    .filter((line) => line.trim() !== '');
}

/**
 * Splits one line into its name, parameters, and value.
 *
 * For example, `ATTENDEE;CN="Lee, Sam":mailto:sam@example.com` becomes
 * `{ name: 'ATTENDEE', params: { CN: 'Lee, Sam' }, value: 'mailto:sam@example.com' }`.
 *
 * @param line - One unfolded line.
 * @returns The parsed pieces, or `undefined` if the line isn't valid.
 */
export function parseContentLine(line: string): ContentLine | undefined {
  // The name runs until the first ";" (parameters follow) or ":" (value follows).
  const nameMatch = /^([A-Za-z0-9-]+)/.exec(line);
  if (!nameMatch?.[1]) {
    return undefined;
  }

  const name = nameMatch[1].toUpperCase();
  const params: Record<string, string> = {};
  let i = nameMatch[1].length;

  // Read parameters one at a time. A value in quotes can contain ":" and ";".
  while (line[i] === ';') {
    i += 1;
    const equals = line.indexOf('=', i);
    if (equals === -1) {
      return undefined;
    }
    const paramName = line.slice(i, equals).toUpperCase();
    i = equals + 1;

    let paramValue: string;
    if (line[i] === '"') {
      const closingQuote = line.indexOf('"', i + 1);
      if (closingQuote === -1) {
        return undefined;
      }
      paramValue = line.slice(i + 1, closingQuote);
      i = closingQuote + 1;
    } else {
      const end = line.slice(i).search(/[;:]/);
      if (end === -1) {
        return undefined;
      }
      paramValue = line.slice(i, i + end);
      i += end;
    }
    params[paramName] = paramValue;
  }

  if (line[i] !== ':') {
    return undefined;
  }
  return { name, params, value: line.slice(i + 1) };
}

/** Pads a number to two digits, like 7 → "07". */
const pad = (n: number): string => String(n).padStart(2, '0');

/**
 * Turns one of our local date-time strings (like `2026-12-05T09:00`) into an
 * iCalendar "floating" time (like `20261205T090000`). Floating means "9 AM
 * wherever you are," which is how our events work: no time zones.
 *
 * @param isoLocal - A date-time string in our format.
 * @returns The iCalendar version.
 */
export function toICalDateTime(isoLocal: string): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})(?::(\d{2}))?/.exec(isoLocal);
  if (match) {
    const [, year, month, day, hour, minute, second = '00'] = match;
    return `${year}${month}${day}T${hour}${minute}${second}`;
  }
  // Not in our usual format, so let Date figure it out and write it in UTC.
  return toICalUtc(new Date(isoLocal));
}

/**
 * Formats a moment in time as an iCalendar UTC time, like `20261205T140000Z`.
 * Used for timestamps such as when a backup was made.
 *
 * @param date - The moment to format.
 * @returns The iCalendar UTC version.
 */
export function toICalUtc(date: Date): string {
  return (
    `${date.getUTCFullYear()}${pad(date.getUTCMonth() + 1)}${pad(date.getUTCDate())}` +
    `T${pad(date.getUTCHours())}${pad(date.getUTCMinutes())}${pad(date.getUTCSeconds())}Z`
  );
}

/**
 * Reads an iCalendar date or date-time and turns it into our local format
 * (`2026-12-05T09:00`). Handles the three styles calendar apps write:
 *
 * - `20261205T090000` (floating): used as-is.
 * - `20261205T140000Z` (UTC): converted to this computer's local time.
 * - `20261205` (a whole day): treated as starting at midnight.
 *
 * Times with a `TZID` parameter are read as if they were floating. That's right
 * whenever the file came from the same time zone, which covers nearly every
 * case for a local nonprofit.
 *
 * @param value - The date from the file.
 * @returns Our local date-time string, or `undefined` if it couldn't be read.
 */
export function fromICalDateTime(value: string): string | undefined {
  const match = /^(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2})(\d{2})(Z)?)?$/.exec(value.trim());
  if (!match) {
    return undefined;
  }
  const [, year, month, day, hour = '00', minute = '00', second = '00', utc] = match;

  let local: Date;
  if (utc) {
    local = new Date(
      Date.UTC(Number(year), Number(month) - 1, Number(day), +hour, +minute, +second),
    );
  } else {
    local = new Date(Number(year), Number(month) - 1, Number(day), +hour, +minute, +second);
  }
  if (Number.isNaN(local.getTime())) {
    return undefined;
  }

  const date = `${local.getFullYear()}-${pad(local.getMonth() + 1)}-${pad(local.getDate())}`;
  const time = `${pad(local.getHours())}:${pad(local.getMinutes())}`;
  // Only include seconds when there are some, to match how we store times.
  const seconds = local.getSeconds() ? `:${pad(local.getSeconds())}` : '';
  return `${date}T${time}${seconds}`;
}
