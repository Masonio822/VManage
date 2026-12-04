/**
 * The Dashboard: the first page people see. It's one long column of big
 * panels, top to bottom:
 *
 * 1. A VManage welcome banner with a few headline numbers.
 * 2. Events to wrap up: events that are over but not marked complete. Each one
 *    has a small form to log everyone's hours and mark it done.
 * 3. Upcoming events, with how full each one is.
 * 4. New messages from volunteers.
 */
import { CATEGORY_COLORS } from '../calendar/eventMapper';
import { buildConversationList } from '../models/conversations';
import type { HourEntry } from '../models/completion';
import {
  defaultHourEntries,
  endedSinceLastVisit,
  eventLengthHours,
  eventsNeedingWrapUp,
  validateHourEntries,
} from '../models/completion';
import { upcomingEvents } from '../models/invitations';
import type { Volunteer, VolunteerEvent } from '../models/types';
import type { AppStorage } from '../storage/database';
import { formatMessageTime, formatTimeRange } from '../utils/dates';
import { createId } from '../utils/ids';
import { describeFill, pluralize } from '../utils/text';
import { buildAvatar, element, formatHours } from './volunteerCards';

/** How many upcoming events the dashboard lists. */
const UPCOMING_LIMIT = 5;

/** What the dashboard needs. */
export interface DashboardOptions {
  storage: AppStorage;
  /** When the app was last opened, for the "New" tags. */
  lastVisit: Date | undefined;
  stats: HTMLElement;
  wrapUp: HTMLElement;
  upcoming: HTMLElement;
  messages: HTMLElement;
  /**
   * Opens the "Add people who helped" pop-up and resolves with who was picked.
   *
   * @param excludeIds - People already on the card.
   */
  pickHelpers: (excludeIds: string[]) => Promise<Volunteer[]>;
  /** Called after an event is wrapped up, with a message for the status line. */
  onEventCompleted: (message: string) => void;
}

/**
 * Makes a link that looks like a button.
 *
 * @param text - What it says.
 * @param href - Where it goes, like "#calendar".
 * @param className - CSS class.
 * @returns The link.
 */
function linkButton(text: string, href: string, className: string): HTMLAnchorElement {
  const link = element('a', className, text);
  link.href = href;
  return link;
}

/**
 * Sets up the dashboard.
 *
 * @param options - Storage, page elements, and callbacks.
 * @returns A function that reloads and redraws it.
 */
export function setUpDashboard(options: DashboardOptions): { show: () => Promise<void> } {
  const { storage, lastVisit } = options;

  /**
   * Builds the wrap-up form for one finished event: a row per volunteer with
   * an hours box, a way to add someone who showed up without signing up, and
   * a button to save and mark it complete.
   */
  function buildWrapUpCard(
    event: VolunteerEvent,
    entries: HourEntry[],
    volunteers: Volunteer[],
  ): HTMLElement {
    const card = element('form', 'wrap-card');
    card.noValidate = true;
    const byId = new Map(volunteers.map((v) => [v.id, v]));

    // Header: color dot, title, date, and a "New" tag if it ended since last visit.
    const header = element('div', 'wrap-header');
    const dot = element('span', 'picker-dot');
    dot.style.backgroundColor = CATEGORY_COLORS[event.category];
    const titleBlock = element('div', 'wrap-title-block');
    titleBlock.append(
      element('h3', 'wrap-title', event.title),
      element(
        'p',
        'wrap-meta',
        `${formatTimeRange(new Date(event.start), new Date(event.end))} · ${eventLengthHours(event)} hrs long`,
      ),
    );
    header.append(dot, titleBlock);
    if (endedSinceLastVisit(event, lastVisit)) {
      header.append(element('span', 'request-status request-status-fit', 'New since last visit'));
    }

    const rows = element('ul', 'wrap-rows');
    const help = element(
      'p',
      'wrap-help',
      'How many hours did each person put in? Leave it blank or 0 if they didn’t come.',
    );

    /** Adds one volunteer's row with an hours box. */
    const addRow = (entry: HourEntry): void => {
      const volunteer = byId.get(entry.volunteerId);
      if (!volunteer) {
        return; // They were deleted.
      }
      const row = element('li', 'wrap-row');
      row.dataset.id = volunteer.id;
      const label = element('label', 'wrap-label');
      const input = element('input', 'wrap-hours');
      input.type = 'number';
      input.min = '0';
      input.step = '0.25';
      input.inputMode = 'decimal';
      input.value = entry.hours;
      input.setAttribute('aria-label', `Hours for ${volunteer.name}`);
      label.append(
        buildAvatar(volunteer, 'volunteer-avatar-small'),
        element('span', 'wrap-name', volunteer.name),
        input,
        element('span', 'wrap-unit', 'hrs'),
      );
      row.append(label, element('small', 'field-error wrap-error'));
      rows.append(row);
    };
    entries.forEach(addRow);

    // Button that opens a checkbox list for adding people who helped but
    // didn't sign up (walk-ins), including brand-new volunteers.
    const addButton = element('button', 'button-secondary wrap-add', '+ Add people who helped');
    addButton.type = 'button';
    addButton.addEventListener('click', async () => {
      const listed = [...rows.querySelectorAll<HTMLElement>('.wrap-row')].map(
        (row) => row.dataset.id ?? '',
      );
      for (const helper of await options.pickHelpers(listed)) {
        byId.set(helper.id, helper);
        addRow({ volunteerId: helper.id, hours: String(eventLengthHours(event)) });
      }
      if (rows.children.length > 0) {
        help.textContent =
          'How many hours did each person put in? Leave it blank or 0 if they didn’t come.';
      }
    });

    const formError = element('p', 'field-error');
    formError.setAttribute('role', 'alert');
    const save = element('button', 'button-primary', 'Mark complete & save hours');
    save.type = 'submit';
    const actions = element('div', 'wrap-actions');
    actions.append(addButton, save);

    card.addEventListener('submit', async (submitEvent) => {
      submitEvent.preventDefault();
      const typed: HourEntry[] = [...rows.querySelectorAll<HTMLElement>('.wrap-row')].map(
        (row) => ({
          volunteerId: row.dataset.id ?? '',
          hours: row.querySelector<HTMLInputElement>('.wrap-hours')?.value ?? '',
        }),
      );
      const result = validateHourEntries(typed, event);

      // Show each person's problem (or clear it) under their row.
      for (const row of rows.querySelectorAll<HTMLElement>('.wrap-row')) {
        const message = !result.ok ? (result.errors[row.dataset.id ?? ''] ?? '') : '';
        const errorSpot = row.querySelector('.wrap-error');
        if (errorSpot) {
          errorSpot.textContent = message;
        }
        row.querySelector('.wrap-hours')?.setAttribute('aria-invalid', String(message !== ''));
      }
      if (!result.ok) {
        formError.textContent = 'Fix the hours marked in red, then try again.';
        return;
      }

      try {
        await storage.completeEvent(event, result.hours, createId);
        const total = result.hours.reduce((sum, h) => sum + h.hours, 0);
        options.onEventCompleted(
          `Marked "${event.title}" complete and logged ${formatHours(total)} hours for ${pluralize(result.hours.length, 'volunteer')}.`,
        );
        await render();
      } catch (error) {
        console.error(error);
        formError.textContent = "Couldn't save. Please try again.";
      }
    });

    card.append(header, help, rows, actions, formError);
    if (entries.length === 0) {
      help.textContent =
        'Nobody signed up for this one. Add anyone who helped, or just mark it complete.';
    }
    return card;
  }

  /** Builds one upcoming event row with a "how full" bar. */
  function buildUpcomingRow(event: VolunteerEvent, filled: number): HTMLElement {
    const start = new Date(event.start);
    const row = element('a', 'dash-event');
    // Opens the event on the calendar with its details showing.
    row.href = `#calendar/${encodeURIComponent(event.id)}`;

    // A little calendar-page block: "DEC" over "5".
    const date = element('div', 'dash-date');
    date.style.borderTopColor = CATEGORY_COLORS[event.category];
    date.append(
      element('span', 'dash-date-month', start.toLocaleDateString('en-US', { month: 'short' })),
      element('span', 'dash-date-day', String(start.getDate())),
    );

    const info = element('div', 'dash-event-info');
    info.append(
      element('p', 'dash-event-title', event.title),
      element('p', 'wrap-meta', formatTimeRange(start, new Date(event.end))),
    );

    const fill = element('div', 'dash-fill');
    const bar = element('div', 'leader-bar');
    const barFill = element('div', 'leader-bar-fill');
    barFill.style.width = `${Math.min(filled / Math.max(event.capacity, 1), 1) * 100}%`;
    bar.append(barFill);
    fill.append(element('span', 'dash-fill-text', describeFill(filled, event.capacity)), bar);

    row.append(date, info, fill);
    return row;
  }

  /** Reloads everything and redraws all four panels. */
  async function render(): Promise<void> {
    const [volunteers, events, signUps, hourLogs, messages] = await Promise.all([
      storage.getAll('volunteers'),
      storage.getAll('events'),
      storage.getAll('signUps'),
      storage.getAll('hourLogs'),
      storage.getAll('messages'),
    ]);
    const now = new Date();

    // 1. Headline numbers in the banner.
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1);
    const eventStarts = new Map(events.map((e) => [e.id, new Date(e.start)]));
    const hoursThisMonth = hourLogs
      .filter((log) => {
        const start = eventStarts.get(log.eventId);
        return start !== undefined && start >= monthStart && start <= now;
      })
      .reduce((sum, log) => sum + log.hours, 0);
    const upcoming = upcomingEvents(events, now);
    const totalHours = hourLogs.reduce((sum, log) => sum + log.hours, 0);
    const stat = (value: string, label: string): HTMLElement => {
      const box = element('div', 'dash-stat');
      box.append(element('p', 'dash-stat-value', value), element('p', 'dash-stat-label', label));
      return box;
    };
    options.stats.replaceChildren(
      stat(String(volunteers.length), 'Volunteers'),
      stat(String(upcoming.length), 'Upcoming events'),
      stat(formatHours(hoursThisMonth), 'Hours this month'),
      stat(formatHours(totalHours), 'Hours all time'),
    );

    // 2. Events to wrap up.
    const toWrapUp = eventsNeedingWrapUp(events, now);
    options.wrapUp.replaceChildren(
      ...(toWrapUp.length > 0
        ? toWrapUp.map((event) =>
            buildWrapUpCard(event, defaultHourEntries(event, signUps, hourLogs), volunteers),
          )
        : [
            element(
              'p',
              'report-empty',
              'You’re all caught up. Events show up here after they end.',
            ),
          ]),
    );

    // 3. Upcoming events.
    const counts = new Map<string, number>();
    for (const signUp of signUps) {
      counts.set(signUp.eventId, (counts.get(signUp.eventId) ?? 0) + 1);
    }
    const next = upcoming.slice(0, UPCOMING_LIMIT);
    options.upcoming.replaceChildren(
      ...(next.length > 0
        ? next.map((event) => buildUpcomingRow(event, counts.get(event.id) ?? 0))
        : [element('p', 'report-empty', 'Nothing on the calendar yet.')]),
      linkButton('See the full calendar →', '#calendar', 'dash-more'),
    );

    // 4. New messages.
    const unread = buildConversationList(volunteers, messages).filter((row) => row.unreadCount > 0);
    const unreadTotal = unread.reduce((sum, row) => sum + row.unreadCount, 0);
    const pieces: HTMLElement[] = [];
    const summary = element('p', 'dash-unread');
    summary.append(
      element('span', 'dash-unread-count', String(unreadTotal)),
      element('span', '', unreadTotal === 1 ? ' new message' : ' new messages'),
    );
    pieces.push(summary);
    if (unread.length === 0) {
      pieces.push(element('p', 'report-empty', 'You’re all caught up on messages.'));
    }
    for (const row of unread) {
      // Preview their newest unread message, not just the newest message
      // (which might be one we sent after it).
      const newestUnread = messages
        .filter((m) => m.volunteerId === row.volunteer.id && !m.read)
        .sort((a, b) => b.sentAt.localeCompare(a.sentAt))[0];
      const link = element('a', 'dash-message');
      link.href = `#messages/${encodeURIComponent(row.volunteer.id)}`;
      const text = element('div', 'conversation-text');
      text.append(
        element('p', 'conversation-name', row.volunteer.name),
        element('p', 'preview-text', newestUnread?.text ?? ''),
      );
      link.append(
        buildAvatar(row.volunteer, 'volunteer-avatar-small'),
        text,
        element(
          'span',
          'preview-time',
          newestUnread ? formatMessageTime(new Date(newestUnread.sentAt)) : '',
        ),
        element('span', 'unread-dot'),
      );
      pieces.push(link);
    }
    pieces.push(linkButton('Open Messages →', '#messages', 'dash-more'));
    options.messages.replaceChildren(...pieces);
  }

  return { show: render };
}
