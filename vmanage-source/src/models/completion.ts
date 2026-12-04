/**
 * Wrapping up events after they happen: finding events that ended but haven't
 * been marked complete, and checking the hours entered for each volunteer.
 */
import type { HourLog, SignUp, VolunteerEvent } from './types';

/** Most hours one person can log for a single event, as a sanity check. */
export const MAX_HOURS_PER_LOG = 24;

/** One volunteer's line on the "wrap up this event" form. */
export interface HourEntry {
  volunteerId: string;
  /** What was typed in their hours box. Blank or 0 means they didn't come. */
  hours: string;
}

/**
 * Lists events that are over but haven't been marked complete yet, most
 * recent first. These are the ones the dashboard asks about.
 *
 * @param events - All events.
 * @param now - The current time.
 * @returns Events waiting to be wrapped up.
 */
export function eventsNeedingWrapUp(
  events: VolunteerEvent[],
  now: Date = new Date(),
): VolunteerEvent[] {
  return events
    .filter((event) => !event.completedAt && new Date(event.end) <= now)
    .sort((a, b) => b.end.localeCompare(a.end));
}

/**
 * Checks whether an event finished since the app was last opened, so the
 * dashboard can mark it as new.
 *
 * @param event - The event.
 * @param lastVisit - When the app was last opened, or undefined if never.
 * @returns Whether it ended after that.
 */
export function endedSinceLastVisit(event: VolunteerEvent, lastVisit: Date | undefined): boolean {
  return lastVisit === undefined || new Date(event.end) > lastVisit;
}

/**
 * How long an event ran, in hours, rounded to the nearest quarter hour.
 *
 * @param event - The event.
 * @returns Its length in hours.
 */
export function eventLengthHours(event: VolunteerEvent): number {
  const ms = new Date(event.end).getTime() - new Date(event.start).getTime();
  return Math.round((ms / 3_600_000) * 4) / 4;
}

/**
 * Works out what to put in each volunteer's hours box when the wrap-up form
 * opens: whatever they already logged, or else the full length of the event
 * (most people stay the whole time, so this saves typing).
 *
 * @param event - The event being wrapped up.
 * @param signUps - All sign-ups.
 * @param hourLogs - All hour logs.
 * @returns One entry per person who signed up or already has hours logged.
 */
export function defaultHourEntries(
  event: VolunteerEvent,
  signUps: SignUp[],
  hourLogs: HourLog[],
): HourEntry[] {
  const logged = new Map<string, number>();
  for (const log of hourLogs) {
    if (log.eventId === event.id) {
      logged.set(log.volunteerId, (logged.get(log.volunteerId) ?? 0) + log.hours);
    }
  }
  const ids = new Set<string>([
    ...signUps.filter((s) => s.eventId === event.id).map((s) => s.volunteerId),
    ...logged.keys(),
  ]);
  return [...ids].map((volunteerId) => ({
    volunteerId,
    hours: String(logged.get(volunteerId) ?? eventLengthHours(event)),
  }));
}

/**
 * Checks the hours typed on the wrap-up form.
 *
 * Each box must be blank or a number from 0 up to the length of the event
 * (you can't volunteer 6 hours at a 3-hour event), and never more than 24.
 *
 * @param entries - What was typed for each volunteer.
 * @param event - The event being wrapped up.
 * @returns The hours to save (people with 0 are left out), or an error per volunteer.
 */
export function validateHourEntries(
  entries: HourEntry[],
  event: VolunteerEvent,
):
  | { ok: true; hours: { volunteerId: string; hours: number }[] }
  | { ok: false; errors: Record<string, string> } {
  const limit = Math.min(Math.max(eventLengthHours(event), 0.25), MAX_HOURS_PER_LOG);
  const errors: Record<string, string> = {};
  const hours: { volunteerId: string; hours: number }[] = [];

  for (const entry of entries) {
    const text = entry.hours.trim();
    if (text === '') {
      continue; // Blank means they didn't come.
    }
    const value = Number(text);
    if (!Number.isFinite(value) || value < 0) {
      errors[entry.volunteerId] = 'Enter a number of hours, like 2 or 2.5.';
    } else if (value > limit) {
      errors[entry.volunteerId] = `The event was ${limit} hours long, so log ${limit} or less.`;
    } else if (value > 0) {
      // Round to the nearest quarter hour so totals stay tidy.
      hours.push({ volunteerId: entry.volunteerId, hours: Math.round(value * 4) / 4 });
    }
  }

  return Object.keys(errors).length > 0 ? { ok: false, errors } : { ok: true, hours };
}
