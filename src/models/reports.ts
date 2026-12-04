/**
 * The math behind the Reports page: picking a date range, then adding up
 * hours into a leaderboard, totals, and chart data.
 *
 * Hours count toward the date of the event they were logged for. Everything
 * here is plain data in, plain data out, so it's all unit tested.
 */
import { EVENT_CATEGORIES } from './eventValidation';
import type { EventCategory, HourLog, SignUp, Volunteer, VolunteerEvent } from './types';

/** The quick date range choices in the Reports filter. */
export type RangePreset = 'all' | 'month' | '30' | '90' | 'year' | 'custom';

/** A date range. Either end can be open (undefined means "no limit"). */
export interface DateRange {
  from?: Date;
  to?: Date;
}

/** What the leaderboard ranks people by. */
export type LeaderboardMetric = 'hours' | 'events';

/**
 * Turns the date range dropdown (and the custom date boxes) into actual dates.
 *
 * @param preset - Which choice is picked in the dropdown.
 * @param now - Today. Tests pass in a fixed date.
 * @param customFrom - The "From" box, like "2026-11-01" (only used for custom).
 * @param customTo - The "To" box (only used for custom).
 * @returns The range, or an error message if the custom dates don't make sense.
 */
export function resolveDateRange(
  preset: RangePreset,
  now: Date = new Date(),
  customFrom = '',
  customTo = '',
): { ok: true; range: DateRange } | { ok: false; error: string } {
  const startOfDay = (d: Date): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate());
  const endOfDay = (d: Date): Date =>
    new Date(d.getFullYear(), d.getMonth(), d.getDate(), 23, 59, 59, 999);
  const daysBack = (days: number): Date => {
    const d = startOfDay(now);
    d.setDate(d.getDate() - days);
    return d;
  };

  switch (preset) {
    case 'all':
      return { ok: true, range: {} };
    case 'month':
      return {
        ok: true,
        range: { from: new Date(now.getFullYear(), now.getMonth(), 1), to: endOfDay(now) },
      };
    case '30':
      return { ok: true, range: { from: daysBack(30), to: endOfDay(now) } };
    case '90':
      return { ok: true, range: { from: daysBack(90), to: endOfDay(now) } };
    case 'year':
      return { ok: true, range: { from: new Date(now.getFullYear(), 0, 1), to: endOfDay(now) } };
    case 'custom': {
      // Date boxes give "YYYY-MM-DD". Adding "T00:00" makes JavaScript read it
      // as local time instead of UTC.
      const from = customFrom ? new Date(`${customFrom}T00:00`) : undefined;
      const to = customTo ? endOfDay(new Date(`${customTo}T00:00`)) : undefined;
      if ((from && Number.isNaN(from.getTime())) || (to && Number.isNaN(to.getTime()))) {
        return { ok: false, error: 'Enter real dates for the custom range.' };
      }
      if (from && to && from > to) {
        return { ok: false, error: 'The "From" date has to be on or before the "To" date.' };
      }
      return { ok: true, range: { from, to } };
    }
  }
}

/**
 * Checks whether a date falls inside a range.
 *
 * @param date - The date to check.
 * @param range - The range. Open ends always pass.
 * @returns Whether it's inside.
 */
export function isInRange(date: Date, range: DateRange): boolean {
  return (!range.from || date >= range.from) && (!range.to || date <= range.to);
}

/**
 * Keeps only the hour logs for events in the date range and category.
 *
 * @param hourLogs - All logged hours.
 * @param events - All events (to look up each log's date and category).
 * @param range - The date range.
 * @param category - A category, or '' for all of them.
 * @returns The logs that count for this report.
 */
export function filterHourLogs(
  hourLogs: HourLog[],
  events: VolunteerEvent[],
  range: DateRange,
  category: EventCategory | '',
): HourLog[] {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  return hourLogs.filter((log) => {
    const event = eventsById.get(log.eventId);
    if (!event) {
      return false;
    }
    if (category && event.category !== category) {
      return false;
    }
    return isInRange(new Date(event.start), range);
  });
}

/** One row of the leaderboard. */
export interface LeaderboardRow {
  rank: number;
  volunteer: Volunteer;
  hours: number;
  /** How many different events they logged hours for. */
  events: number;
}

/**
 * Ranks volunteers by hours (or by number of events). People with nothing in
 * this report are left off. Ties share a rank, the way sports tables do it
 * (1, 2, 2, 4), and are listed A to Z.
 *
 * @param volunteers - Everyone.
 * @param logs - The hour logs for this report (already filtered).
 * @param metric - What to rank by.
 * @returns The leaderboard, best first.
 */
export function buildLeaderboard(
  volunteers: Volunteer[],
  logs: HourLog[],
  metric: LeaderboardMetric = 'hours',
): LeaderboardRow[] {
  const totals = new Map<string, { hours: number; events: Set<string> }>();
  for (const log of logs) {
    const total = totals.get(log.volunteerId) ?? { hours: 0, events: new Set<string>() };
    total.hours += log.hours;
    total.events.add(log.eventId);
    totals.set(log.volunteerId, total);
  }

  const rows = volunteers
    .filter((volunteer) => totals.has(volunteer.id))
    .map((volunteer) => {
      const total = totals.get(volunteer.id);
      return { volunteer, hours: total?.hours ?? 0, events: total?.events.size ?? 0 };
    })
    .sort((a, b) => b[metric] - a[metric] || a.volunteer.name.localeCompare(b.volunteer.name));

  // Give out ranks. Someone tied with the person above them gets the same rank.
  const ranked: LeaderboardRow[] = [];
  rows.forEach((row, index) => {
    const above = ranked[index - 1];
    const rank = above && rows[index - 1]?.[metric] === row[metric] ? above.rank : index + 1;
    ranked.push({ rank, ...row });
  });
  return ranked;
}

/** The big numbers at the top of the Reports page. */
export interface ReportTotals {
  totalHours: number;
  /** How many different volunteers logged hours. */
  volunteersServed: number;
  /** How many different events had hours logged. */
  eventsServed: number;
  /** Total hours divided by volunteers served (0 if nobody served). */
  averageHours: number;
}

/**
 * Adds up the headline numbers.
 *
 * @param logs - The hour logs for this report (already filtered).
 * @returns The totals.
 */
export function summarizeHours(logs: HourLog[]): ReportTotals {
  const totalHours = logs.reduce((sum, log) => sum + log.hours, 0);
  const volunteersServed = new Set(logs.map((log) => log.volunteerId)).size;
  return {
    totalHours,
    volunteersServed,
    eventsServed: new Set(logs.map((log) => log.eventId)).size,
    averageHours: volunteersServed === 0 ? 0 : totalHours / volunteersServed,
  };
}

/**
 * Totals hours for every category, biggest first. Categories with no hours
 * are included (as 0) so the chart always shows the full picture.
 *
 * @param logs - The hour logs for this report.
 * @param events - All events.
 * @returns One entry per category.
 */
export function hoursByCategory(
  logs: HourLog[],
  events: VolunteerEvent[],
): { category: EventCategory; hours: number }[] {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const totals = new Map<EventCategory, number>(EVENT_CATEGORIES.map((c) => [c, 0]));
  for (const log of logs) {
    const event = eventsById.get(log.eventId);
    if (event) {
      totals.set(event.category, (totals.get(event.category) ?? 0) + log.hours);
    }
  }
  return [...totals.entries()]
    .map(([category, hours]) => ({ category, hours }))
    .sort((a, b) => b.hours - a.hours);
}

/**
 * Totals hours per month, for the bar chart. Every month from the first to
 * the last one with hours is included, even quiet ones, so gaps show up.
 *
 * @param logs - The hour logs for this report.
 * @param events - All events.
 * @returns One entry per month in order, like { key: '2026-11', label: 'Nov 2026', hours: 12 }.
 */
export function hoursByMonth(
  logs: HourLog[],
  events: VolunteerEvent[],
): { key: string; label: string; hours: number }[] {
  const eventsById = new Map(events.map((event) => [event.id, event]));
  const totals = new Map<string, number>();
  for (const log of logs) {
    const event = eventsById.get(log.eventId);
    if (event) {
      // "2026-11" sorts correctly as text, which keeps the months in order.
      const key = event.start.slice(0, 7);
      totals.set(key, (totals.get(key) ?? 0) + log.hours);
    }
  }
  if (totals.size === 0) {
    return [];
  }

  const keys = [...totals.keys()].sort();
  const [firstYear, firstMonth] = (keys[0] ?? '').split('-').map(Number);
  const last = keys[keys.length - 1] ?? '';
  const months: { key: string; label: string; hours: number }[] = [];
  // Walk month by month from the first to the last, filling gaps with 0.
  const cursor = new Date(firstYear ?? 2000, (firstMonth ?? 1) - 1, 1);
  for (;;) {
    const key = `${cursor.getFullYear()}-${String(cursor.getMonth() + 1).padStart(2, '0')}`;
    months.push({
      key,
      label: cursor.toLocaleDateString('en-US', { month: 'short', year: 'numeric' }),
      hours: totals.get(key) ?? 0,
    });
    if (key >= last) {
      break;
    }
    cursor.setMonth(cursor.getMonth() + 1);
  }
  return months;
}

/** An upcoming event that still needs people. */
export interface OpenEvent {
  event: VolunteerEvent;
  filled: number;
  spotsLeft: number;
}

/**
 * Lists upcoming events that aren't full yet, emptiest first (by how full
 * they are, not raw numbers), then soonest first.
 *
 * @param events - All events.
 * @param signUps - All sign-ups.
 * @param category - Only this category, or '' for all.
 * @param now - The current time.
 * @returns The events that need volunteers.
 */
export function eventsNeedingVolunteers(
  events: VolunteerEvent[],
  signUps: SignUp[],
  category: EventCategory | '' = '',
  now: Date = new Date(),
): OpenEvent[] {
  const counts = new Map<string, number>();
  for (const signUp of signUps) {
    counts.set(signUp.eventId, (counts.get(signUp.eventId) ?? 0) + 1);
  }
  return (
    events
      // Events with no capacity set (0) can't be "unfilled", so they're skipped.
      .filter(
        (event) =>
          event.capacity > 0 &&
          new Date(event.start) > now &&
          (!category || event.category === category),
      )
      .map((event) => {
        const filled = counts.get(event.id) ?? 0;
        return { event, filled, spotsLeft: Math.max(event.capacity - filled, 0) };
      })
      .filter((row) => row.spotsLeft > 0)
      .sort(
        (a, b) =>
          a.filled / a.event.capacity - b.filled / b.event.capacity ||
          a.event.start.localeCompare(b.event.start),
      )
  );
}
