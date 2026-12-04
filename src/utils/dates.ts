/**
 * Small date helpers that the rest of the app shares.
 *
 * We stick to the built-in Date object instead of pulling in a date library.
 * The app only needs a few simple operations, so a library would be overkill.
 */

/**
 * Returns a new date that's `days` days after the given one. Negative numbers
 * go backward. The original date isn't changed.
 *
 * @param date - The starting date.
 * @param days - How many days to move.
 * @returns A new Date object.
 */
export function addDays(date: Date, days: number): Date {
  const copy = new Date(date);
  copy.setDate(copy.getDate() + days);
  return copy;
}

/**
 * Formats a date as "YYYY-MM-DD" in the user's local time zone.
 *
 * `toISOString()` would give us UTC, which can land on the wrong day in the
 * evening, so we build the string ourselves from the local parts.
 *
 * @param date - The date to format.
 * @returns The date as a "YYYY-MM-DD" string.
 */
export function toLocalIsoDate(date: Date): string {
  const year = date.getFullYear();
  // getMonth() counts from 0, so January is 0. Add 1 to get the normal number.
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

/**
 * Turns a start and end time into something friendly like
 * "Sat, Dec 5, 9:00 AM – 12:00 PM".
 *
 * @param start - When it starts.
 * @param end - When it ends.
 * @param locale - Which locale to format for. Defaults to US English.
 * @returns A readable time range.
 */
export function formatTimeRange(start: Date, end: Date, locale = 'en-US'): string {
  const day = start.toLocaleDateString(locale, {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const time = (d: Date): string =>
    d.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  return `${day}, ${time(start)} – ${time(end)}`;
}

/**
 * Formats a date as "YYYY-MM-DDTHH:mm" in local time, the same format events
 * use for their start and end times.
 *
 * @param date - The date to format.
 * @returns The date and time as a string.
 */
export function toLocalIsoDateTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${toLocalIsoDate(date)}T${hours}:${minutes}`;
}

/**
 * Formats when a message was sent, the way chat apps do: just the time if it
 * was today, "Yesterday", the weekday if it was this past week, and the date
 * if it was longer ago.
 *
 * @param sentAt - When it was sent.
 * @param now - The current time. Tests pass in a fixed one.
 * @param locale - Which locale to format for.
 * @returns Something like "3:45 PM", "Yesterday", "Mon", or "Nov 20".
 */
export function formatMessageTime(sentAt: Date, now: Date = new Date(), locale = 'en-US'): string {
  // Compare calendar days (midnight to midnight), not 24-hour stretches.
  const startOfDay = (d: Date): number =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate()).getTime();
  const daysAgo = Math.round((startOfDay(now) - startOfDay(sentAt)) / 86_400_000);

  if (daysAgo <= 0) {
    return sentAt.toLocaleTimeString(locale, { hour: 'numeric', minute: '2-digit' });
  }
  if (daysAgo === 1) {
    return 'Yesterday';
  }
  if (daysAgo < 7) {
    return sentAt.toLocaleDateString(locale, { weekday: 'short' });
  }
  return sentAt.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
}
