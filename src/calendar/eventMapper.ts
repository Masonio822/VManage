import type { EventInput } from '@fullcalendar/core';
import type { EventCategory, VolunteerEvent } from '../models/types';

/**
 * The color each category gets on the calendar. Keeping these in one place
 * means the calendar and any legend we add later always match.
 */
export const CATEGORY_COLORS: Record<EventCategory, string> = {
  food: '#d9480f',
  environment: '#2b8a3e',
  education: '#1971c2',
  health: '#c2255c',
  community: '#7048e8',
  other: '#495057',
};

/**
 * Converts one of our volunteer events into the format FullCalendar expects.
 *
 * We tuck the original event into `extendedProps` so that when someone clicks
 * an event on the calendar, we can get our full object back without looking it
 * up again.
 *
 * @param event - The volunteer event to convert.
 * @returns An event object FullCalendar can draw.
 */
export function toCalendarEvent(event: VolunteerEvent): EventInput {
  const color = CATEGORY_COLORS[event.category];
  return {
    id: event.id,
    title: event.title,
    start: event.start,
    end: event.end,
    backgroundColor: color,
    borderColor: color,
    extendedProps: { volunteerEvent: event },
  };
}

/**
 * Converts a whole list of volunteer events at once.
 *
 * @param events - The volunteer events to convert.
 * @returns The same events in FullCalendar's format, in the same order.
 */
export function toCalendarEvents(events: VolunteerEvent[]): EventInput[] {
  return events.map(toCalendarEvent);
}
