/**
 * Works out sensible start and end times when someone picks days or times on
 * the calendar to add an event.
 */
import { addDays, toLocalIsoDateTime } from '../utils/dates';

/** Start and end times, ready to drop into the event form. */
export interface TimeRange {
  start: string;
  end: string;
}

/** Hour (24-hour clock) that new events start at when only a day was picked. */
const DEFAULT_START_HOUR = 9;

/**
 * Turns a calendar selection into start and end times for a new event.
 *
 * In the week view, people drag over actual times, so we use those as-is. In
 * the month view, they pick whole days, and an event running from midnight to
 * midnight isn't what anyone means. So we start it at 9 AM and give it an hour
 * (or, if they picked several days, run it until 5 PM on the last day).
 *
 * @param start - Where the selection starts.
 * @param end - Where it ends. For whole days, FullCalendar gives midnight *after* the last day.
 * @param allDay - Whether whole days were picked instead of times.
 * @returns The times to fill the form with.
 */
export function timesForSelection(start: Date, end: Date, allDay: boolean): TimeRange {
  if (!allDay) {
    return { start: toLocalIsoDateTime(start), end: toLocalIsoDateTime(end) };
  }

  const firstDay = new Date(start);
  firstDay.setHours(DEFAULT_START_HOUR, 0, 0, 0);

  // FullCalendar's end is exclusive, so the last picked day is the one before it.
  const lastDay = addDays(end, -1);
  const pickedOneDay = lastDay.toDateString() === start.toDateString();

  const finish = new Date(pickedOneDay ? firstDay : lastDay);
  if (pickedOneDay) {
    finish.setHours(DEFAULT_START_HOUR + 1, 0, 0, 0);
  } else {
    finish.setHours(17, 0, 0, 0);
  }

  return { start: toLocalIsoDateTime(firstDay), end: toLocalIsoDateTime(finish) };
}

/**
 * Picks times for a new event when nobody picked anything on the calendar
 * (they just pressed "Add event"): the next full hour from now, for one hour.
 *
 * @param now - The current time. Tests pass in a fixed one.
 * @returns The times to fill the form with.
 */
export function nextHourRange(now: Date = new Date()): TimeRange {
  const start = new Date(now);
  start.setHours(start.getHours() + 1, 0, 0, 0);
  const end = new Date(start);
  end.setHours(end.getHours() + 1);
  return { start: toLocalIsoDateTime(start), end: toLocalIsoDateTime(end) };
}
