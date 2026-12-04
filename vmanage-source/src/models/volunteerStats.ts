/**
 * Adds up what each volunteer has done, for the Volunteers page.
 */
import type { HourLog, SignUp, Volunteer, VolunteerEvent } from './types';

/** One volunteer plus their totals. */
export interface VolunteerSummary {
  volunteer: Volunteer;
  /** How many events they've signed up for, past and future. */
  eventsSignedUp: number;
  /** How many of those haven't happened yet. */
  upcomingEvents: number;
  /** Every hour they've logged, added together. */
  totalHours: number;
}

/**
 * Builds a summary for every volunteer, sorted by name.
 *
 * We loop over the sign-ups and hours once each and add them to the right
 * volunteer, instead of searching the whole list for every volunteer. It
 * doesn't matter much for a small group, but it keeps the page quick even with
 * hundreds of volunteers.
 *
 * @param volunteers - Everyone to summarize.
 * @param signUps - All sign-ups.
 * @param hourLogs - All logged hours.
 * @param events - All events, used to tell which sign-ups are still upcoming.
 * @param now - The current time. Tests pass in a fixed one.
 * @returns One summary per volunteer, A to Z by name.
 */
export function summarizeVolunteers(
  volunteers: Volunteer[],
  signUps: SignUp[],
  hourLogs: HourLog[],
  events: VolunteerEvent[],
  now: Date = new Date(),
): VolunteerSummary[] {
  const summaries = new Map<string, VolunteerSummary>(
    volunteers.map((volunteer) => [
      volunteer.id,
      { volunteer, eventsSignedUp: 0, upcomingEvents: 0, totalHours: 0 },
    ]),
  );
  const eventStarts = new Map(events.map((event) => [event.id, new Date(event.start)]));

  for (const signUp of signUps) {
    const summary = summaries.get(signUp.volunteerId);
    if (!summary) {
      continue; // Sign-up for someone who isn't in the list anymore.
    }
    summary.eventsSignedUp += 1;
    const start = eventStarts.get(signUp.eventId);
    if (start && start > now) {
      summary.upcomingEvents += 1;
    }
  }

  for (const log of hourLogs) {
    const summary = summaries.get(log.volunteerId);
    if (summary) {
      summary.totalHours += log.hours;
    }
  }

  return [...summaries.values()].sort((a, b) => a.volunteer.name.localeCompare(b.volunteer.name));
}

/** One event in a volunteer's history. */
export interface VolunteerHistoryEntry {
  event: VolunteerEvent;
  /** Hours they logged for this event (0 if none yet). */
  hours: number;
  /** Whether the event hasn't started yet. */
  upcoming: boolean;
}

/**
 * Lists every event one volunteer signed up for, with the hours they logged
 * for each. Upcoming events come first (soonest at the top), then past events
 * (most recent at the top), since those are the ones people usually want.
 *
 * Hours logged for an event they never signed up for are still counted, so no
 * hours go missing from the list.
 *
 * @param volunteerId - Whose history to build.
 * @param signUps - All sign-ups.
 * @param hourLogs - All logged hours.
 * @param events - All events.
 * @param now - The current time. Tests pass in a fixed one.
 * @returns Their events, upcoming first.
 */
export function getVolunteerHistory(
  volunteerId: string,
  signUps: SignUp[],
  hourLogs: HourLog[],
  events: VolunteerEvent[],
  now: Date = new Date(),
): VolunteerHistoryEntry[] {
  const eventsById = new Map(events.map((event) => [event.id, event]));

  // Hours for each event this person worked.
  const hoursByEvent = new Map<string, number>();
  for (const log of hourLogs) {
    if (log.volunteerId === volunteerId) {
      hoursByEvent.set(log.eventId, (hoursByEvent.get(log.eventId) ?? 0) + log.hours);
    }
  }

  // Every event they're tied to, either by signing up or by logging hours.
  // A Set keeps an event from showing up twice.
  const eventIds = new Set<string>(hoursByEvent.keys());
  for (const signUp of signUps) {
    if (signUp.volunteerId === volunteerId) {
      eventIds.add(signUp.eventId);
    }
  }

  const entries: VolunteerHistoryEntry[] = [];
  for (const id of eventIds) {
    const event = eventsById.get(id);
    if (event) {
      entries.push({
        event,
        hours: hoursByEvent.get(id) ?? 0,
        upcoming: new Date(event.start) > now,
      });
    }
  }

  return entries.sort((a, b) => {
    if (a.upcoming !== b.upcoming) {
      return a.upcoming ? -1 : 1;
    }
    const difference = new Date(a.event.start).getTime() - new Date(b.event.start).getTime();
    // Upcoming: soonest first. Past: most recent first.
    return a.upcoming ? difference : -difference;
  });
}
