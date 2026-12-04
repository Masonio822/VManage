import { Calendar } from '@fullcalendar/core';
import type { EventApi } from '@fullcalendar/core';
import dayGridPlugin from '@fullcalendar/daygrid';
import interactionPlugin from '@fullcalendar/interaction';
import listPlugin from '@fullcalendar/list';
import timeGridPlugin from '@fullcalendar/timegrid';
import type { VolunteerEvent } from '../models/types';
import { toLocalIsoDateTime } from '../utils/dates';
import { toCalendarEvents } from './eventMapper';
import type { TimeRange } from './selection';
import { timesForSelection } from './selection';

/** Options the rest of the app passes in when it sets up the calendar. */
export interface CalendarViewOptions {
  /** The volunteer events to show. */
  events: VolunteerEvent[];
  /** Called when someone clicks an event on the calendar. */
  onEventClick: (event: VolunteerEvent) => void;
  /** Called when someone clicks a day or drags over some times, to add an event there. */
  onTimeSelect: (range: TimeRange) => void;
  /**
   * Called when someone drags an event to a new time or stretches it. Should
   * save the change, and throw if that fails so the event can snap back.
   */
  onEventMoved: (event: VolunteerEvent) => Promise<void>;
}

/**
 * Gets our own event back out of a FullCalendar event.
 *
 * We tucked the original into `extendedProps` (see eventMapper). Its times can
 * be out of date, though: when someone drags an event, FullCalendar moves it
 * on screen but leaves our copy alone. So we always take the times from
 * FullCalendar, which knows where the event is right now.
 *
 * (We can't just update our copy after a drag. Changing an event from inside
 * FullCalendar's change handler counts as another change, which calls the
 * handler again, forever.)
 *
 * @param calendarEvent - The event FullCalendar handed us.
 * @returns Our event with up-to-date times, or `undefined` if it's missing anything.
 */
function readVolunteerEvent(calendarEvent: EventApi): VolunteerEvent | undefined {
  const original = calendarEvent.extendedProps.volunteerEvent as VolunteerEvent | undefined;
  const { start, end } = calendarEvent;
  if (!original || !start || !end) {
    return undefined;
  }
  return { ...original, start: toLocalIsoDateTime(start), end: toLocalIsoDateTime(end) };
}

/**
 * Creates the calendar inside the given element and draws it.
 *
 * This is the only file that sets up FullCalendar. Everything else in the app
 * works with our own `VolunteerEvent` type and hands it here.
 *
 * @param container - The element the calendar should fill.
 * @param options - The events to show and what to do when people interact with it.
 * @returns The FullCalendar instance, in case the caller needs to update it later.
 */
export function createCalendarView(container: HTMLElement, options: CalendarViewOptions): Calendar {
  const calendar = new Calendar(container, {
    plugins: [dayGridPlugin, timeGridPlugin, listPlugin, interactionPlugin],
    initialView: 'dayGridMonth',
    headerToolbar: {
      left: 'prev,next today',
      center: 'title',
      right: 'dayGridMonth,timeGridWeek,listMonth',
    },
    buttonText: {
      today: 'Today',
      month: 'Month',
      week: 'Week',
      list: 'List',
    },
    height: 'auto',
    events: toCalendarEvents(options.events),

    // Let people click or drag across days/times to add an event there,
    // and drag existing events around to reschedule them.
    selectable: true,
    editable: true,
    // Always keep an end time on events, so dragging never loses it.
    forceEventDuration: true,

    eventClick: (info) => {
      const volunteerEvent = readVolunteerEvent(info.event);
      if (volunteerEvent) {
        options.onEventClick(volunteerEvent);
      }
    },

    select: (info) => {
      options.onTimeSelect(timesForSelection(info.start, info.end, info.allDay));
      // Clear the highlight. The form pops up on top anyway.
      calendar.unselect();
    },

    // Dropping an event on a new day/time and stretching its end both work
    // the same way: copy the new times onto our event and save it.
    eventChange: (info) => {
      const moved = readVolunteerEvent(info.event);
      if (!moved) {
        info.revert();
        return;
      }
      // Save the new times. If that fails, snap the event back where it was.
      options.onEventMoved(moved).catch(() => info.revert());
    },
  });

  calendar.render();
  return calendar;
}

/**
 * Swaps out every event on the calendar for a new list. Used whenever saved
 * events change: adding, editing, deleting, or importing a backup.
 *
 * @param calendar - The calendar to update.
 * @param events - The full new list of events.
 */
export function replaceCalendarEvents(calendar: Calendar, events: VolunteerEvent[]): void {
  // batchRendering redraws once at the end instead of once per event.
  calendar.batchRendering(() => {
    calendar.removeAllEvents();
    for (const event of toCalendarEvents(events)) {
      calendar.addEvent(event);
    }
  });
}
