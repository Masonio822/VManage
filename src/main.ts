/**
 * Starting point for the app. Vite loads this file from index.html.
 *
 * It opens the saved data, builds the Calendar and Volunteers pages from it,
 * and connects the menu, buttons, event form, and details panel to each other.
 * As features get added, this is where they get wired up.
 */
import './styles.css';
import { createCalendarView, replaceCalendarEvents } from './calendar/calendarView';
import { nextHourRange } from './calendar/selection';
import type { Volunteer, VolunteerEvent } from './models/types';
import { filterEvents, listSkillOptions } from './models/eventSearch';
import { buildInviteMessage, listInviteCandidates } from './models/invitations';
import { getVolunteerHistory, summarizeVolunteers } from './models/volunteerStats';
import { AppStorage } from './storage/database';
import { buildSampleData } from './storage/seedData';
import { recordVisit } from './storage/visitTracker';
import { setUpBackupControls } from './ui/backupControls';
import { setUpDashboard } from './ui/dashboardPage';
import { setUpHelperPicker } from './ui/helperPickerDialog';
import { showEmptyDetails, showEventDetails } from './ui/eventDetails';
import { setUpEventForm } from './ui/eventForm';
import { setUpMessagesPage } from './ui/messagesPage';
import { setUpReportsPage } from './ui/reportsPage';
import { setUpRequestVolunteers } from './ui/requestVolunteersDialog';
import { setUpNavigation } from './ui/navigation';
import { renderVolunteerCards } from './ui/volunteerCards';
import { setUpVolunteerDetails } from './ui/volunteerDetails';
import { setUpVolunteerForm } from './ui/volunteerForm';
import { confirmAction } from './ui/confirmDialog';
import { showStatus } from './ui/statusMessage';
import { createId } from './utils/ids';
import { pluralize } from './utils/text';

/**
 * Looks up an element by ID and complains loudly if it isn't there. A missing
 * element means index.html and the code got out of sync, and it's better to
 * find that out right away than to get a confusing error later.
 *
 * @param id - The element's id attribute.
 * @param type - The kind of element we expect, like `HTMLButtonElement`.
 * @returns The element.
 */
function requireElement<T extends HTMLElement>(
  id: string,
  type: new () => T = HTMLElement as unknown as new () => T,
): T {
  const element = document.getElementById(id);
  if (!(element instanceof type)) {
    throw new Error(`Couldn't find #${id} in index.html, or it's the wrong kind of element.`);
  }
  return element;
}

/** Sets up the whole page. It's async because opening the database takes a moment. */
async function start(): Promise<void> {
  const calendarContainer = requireElement('calendar');
  const detailsPanel = requireElement('event-details');
  const statusElement = requireElement('status');

  let storage: AppStorage;
  try {
    // Sample events only get saved if this is the first time the app has run.
    storage = await AppStorage.open({ seed: buildSampleData() });
  } catch (error) {
    console.error(error);
    showStatus(
      statusElement,
      "Couldn't open saved data. Your browser may be blocking storage (private mode can do this).",
      'error',
    );
    return;
  }

  /** Redraws the calendar from whatever is saved right now. */
  const searchInput = requireElement('event-search', HTMLInputElement);
  const searchSummary = requireElement('search-summary');
  // Every saved event, before the search is applied.
  let allEvents: VolunteerEvent[] = [];

  /** Shows only the events that match the search bar. */
  const applyCalendarFilters = (): void => {
    const shown = filterEvents(allEvents, searchInput.value);
    replaceCalendarEvents(calendar, shown);

    // Say how many match, but only while a search is actually on.
    if (searchInput.value.trim() === '') {
      searchSummary.textContent = '';
    } else if (shown.length === 0) {
      searchSummary.textContent = 'No events match. Try a different search.';
    } else {
      searchSummary.textContent = `Showing ${shown.length} of ${pluralize(allEvents.length, 'event')}.`;
    }
  };

  /** Reloads events from storage and redraws the calendar with the search applied. */
  const refreshCalendar = async (): Promise<void> => {
    allEvents = await storage.getAll('events');
    applyCalendarFilters();
  };

  /** Shows an event in the details panel, with working Edit and Delete buttons. */
  const showDetails = (event: VolunteerEvent): void => {
    showEventDetails(detailsPanel, event, {
      onEdit: (toEdit) => eventForm.openForEdit(toEdit),
      onDelete: (toDelete) => void deleteEvent(toDelete),
      onRequestVolunteers: (toInvite) => void openRequestVolunteers(toInvite),
    });
  };

  /** Opens the "Request volunteers" pop-up with everyone's current status. */
  const openRequestVolunteers = async (event: VolunteerEvent): Promise<void> => {
    const [volunteers, signUps, messages, events] = await Promise.all([
      storage.getAll('volunteers'),
      storage.getAll('signUps'),
      storage.getAll('messages'),
      storage.getAll('events'),
    ]);
    requestVolunteers.open(
      event,
      listInviteCandidates(event.id, volunteers, signUps, messages),
      listSkillOptions(volunteers, events),
    );
  };

  const requestVolunteers = setUpRequestVolunteers({
    dialog: requireElement('request-dialog', HTMLDialogElement),
    form: requireElement('request-form', HTMLFormElement),
    eventLine: requireElement('request-event'),
    list: requireElement('request-list'),
    search: requireElement('request-search', HTMLInputElement),
    selectAll: requireElement('request-select-all', HTMLInputElement),
    selectAllLabel: requireElement('request-select-all-label'),
    skillSelect: requireElement('request-skill', HTMLSelectElement),
    countElement: requireElement('request-count'),
    note: requireElement('request-note', HTMLTextAreaElement),
    submitButton: requireElement('request-submit', HTMLButtonElement),
    errorElement: requireElement('request-error'),
    // Each picked volunteer gets their own invite message in their chat.
    onSend: async (event, volunteerIds, note) => {
      const now = new Date();
      for (const volunteerId of volunteerIds) {
        await storage.put(
          'messages',
          buildInviteMessage(event, volunteerId, createId(), note, now),
        );
      }
      showStatus(
        statusElement,
        `Sent ${pluralize(volunteerIds.length, 'invite')} for "${event.title}". See them in Messages.`,
        'success',
      );
    },
  });

  /** Asks to make sure, then deletes an event and everything tied to it. */
  const deleteEvent = async (event: VolunteerEvent): Promise<void> => {
    const confirmed = await confirmAction({
      title: `Delete "${event.title}"?`,
      message: 'Any sign-ups and logged hours for this event will be deleted too.',
      confirmLabel: 'Delete event',
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await storage.deleteEvent(event.id);
      await refreshCalendar();
      showEmptyDetails(detailsPanel);
      showStatus(statusElement, `Deleted "${event.title}".`, 'success');
    } catch (error) {
      console.error(error);
      showStatus(statusElement, "Couldn't delete the event. Please try again.", 'error');
    }
  };

  const eventForm = setUpEventForm({
    dialog: requireElement('event-dialog', HTMLDialogElement),
    form: requireElement('event-form', HTMLFormElement),
    heading: requireElement('event-dialog-title'),
    onSave: async (formEvent, isNew) => {
      // The form doesn't know about "completed", so keep that from the saved copy.
      const saved = isNew ? undefined : await storage.get('events', formEvent.id);
      const event = saved?.completedAt
        ? { ...formEvent, completedAt: saved.completedAt }
        : formEvent;
      await storage.put('events', event);
      await refreshCalendar();
      showDetails(event);
      showStatus(statusElement, isNew ? `Added "${event.title}".` : 'Changes saved.', 'success');
    },
  });

  const calendar = createCalendarView(calendarContainer, {
    events: await storage.getAll('events'),
    onEventClick: showDetails,
    onTimeSelect: (range) => eventForm.openForAdd(range),
    onEventMoved: async (event) => {
      try {
        await storage.put('events', event);
        // Keep our copy current too, so searching doesn't put it back where it was.
        allEvents = allEvents.map((saved) => (saved.id === event.id ? event : saved));
        showDetails(event);
        showStatus(statusElement, `Moved "${event.title}".`, 'success');
      } catch (error) {
        showStatus(statusElement, "Couldn't move the event. Please try again.", 'error');
        throw error; // Lets the calendar snap the event back.
      }
    },
  });

  // Filter as the user types.
  searchInput.addEventListener('input', applyCalendarFilters);
  await refreshCalendar();

  requireElement('add-event-button', HTMLButtonElement).addEventListener('click', () =>
    eventForm.openForAdd(nextHourRange()),
  );

  const volunteerCards = requireElement('volunteer-cards');
  const volunteerCount = requireElement('volunteer-count');

  /** Loads everything the Volunteers page needs, all at once. */
  const loadVolunteerData = async () => {
    const [volunteers, signUps, hourLogs, events] = await Promise.all([
      storage.getAll('volunteers'),
      storage.getAll('signUps'),
      storage.getAll('hourLogs'),
      storage.getAll('events'),
    ]);
    return {
      signUps,
      hourLogs,
      events,
      summaries: summarizeVolunteers(volunteers, signUps, hourLogs, events),
    };
  };

  /** Opens the details pop-up for one volunteer, with fresh numbers. */
  const openVolunteerDetails = async (volunteerId: string): Promise<void> => {
    const { summaries, signUps, hourLogs, events } = await loadVolunteerData();
    const summary = summaries.find((s) => s.volunteer.id === volunteerId);
    if (summary) {
      volunteerDetails.show(summary, getVolunteerHistory(volunteerId, signUps, hourLogs, events));
    }
  };

  /** Redraws the volunteer cards from whatever is saved right now. */
  const refreshVolunteers = async (): Promise<void> => {
    const { summaries } = await loadVolunteerData();
    renderVolunteerCards(
      volunteerCards,
      volunteerCount,
      summaries,
      (summary) =>
        // Clicking a card opens that person's details with their event history.
        void openVolunteerDetails(summary.volunteer.id),
    );
  };

  const volunteerForm = setUpVolunteerForm({
    dialog: requireElement('volunteer-dialog', HTMLDialogElement),
    form: requireElement('volunteer-form', HTMLFormElement),
    heading: requireElement('volunteer-dialog-title'),
    submitButton: requireElement('volunteer-submit', HTMLButtonElement),
    getExisting: () => storage.getAll('volunteers'),
    onSave: async (volunteer, isNew) => {
      await storage.put('volunteers', volunteer);
      await refreshVolunteers();
      if (isNew) {
        showStatus(statusElement, `Added ${volunteer.name}.`, 'success');
      } else {
        // Go back to their details so the changes are right there to see.
        await openVolunteerDetails(volunteer.id);
        showStatus(statusElement, 'Changes saved.', 'success');
      }
    },
  });

  const volunteerDetails = setUpVolunteerDetails(
    requireElement('volunteer-details-dialog', HTMLDialogElement),
    requireElement('volunteer-details-content'),
    (volunteer) => volunteerForm.openForEdit(volunteer),
    (volunteer) => void deleteVolunteer(volunteer),
    // Jump to the Messages page with this person's conversation open.
    (volunteer) => {
      location.hash = `#messages/${encodeURIComponent(volunteer.id)}`;
    },
  );

  const unreadBadge = requireElement('unread-badge');
  const messagesPage = setUpMessagesPage({
    storage,
    list: requireElement('conversation-list'),
    search: requireElement('conversation-search', HTMLInputElement),
    emptyState: requireElement('chat-empty'),
    chatView: requireElement('chat-view'),
    chatHeader: requireElement('chat-header'),
    thread: requireElement('chat-thread'),
    form: requireElement('chat-form', HTMLFormElement),
    input: requireElement('chat-input', HTMLTextAreaElement),
    errorElement: requireElement('chat-error'),
    plusButton: requireElement('chat-plus', HTMLButtonElement),
    plusMenu: requireElement('chat-plus-menu'),
    pickerDialog: requireElement('event-picker-dialog', HTMLDialogElement),
    pickerSubtitle: requireElement('event-picker-subtitle'),
    pickerList: requireElement('event-picker-list'),
    // Volunteer totals change when someone is marked as going.
    onSignUpAdded: () => void refreshVolunteers(),
    // Show how many unread messages there are next to "Messages" in the menu.
    onUnreadChange: (count) => {
      unreadBadge.textContent = String(count);
      unreadBadge.hidden = count === 0;
      unreadBadge.setAttribute('aria-label', `${count} unread`);
    },
  });
  void messagesPage.refreshUnread();

  /** Asks to make sure, then deletes a volunteer and everything tied to them. */
  const deleteVolunteer = async (volunteer: Volunteer): Promise<void> => {
    const confirmed = await confirmAction({
      title: `Delete ${volunteer.name}?`,
      message: 'Their sign-ups and logged hours will be deleted too.',
      confirmLabel: 'Delete volunteer',
      danger: true,
    });
    if (!confirmed) {
      return;
    }
    try {
      await storage.deleteVolunteer(volunteer.id);
      requireElement('volunteer-details-dialog', HTMLDialogElement).close();
      await Promise.all([refreshVolunteers(), messagesPage.refreshUnread()]);
      showStatus(statusElement, `Deleted ${volunteer.name}.`, 'success');
    } catch (error) {
      console.error(error);
      showStatus(statusElement, "Couldn't delete the volunteer. Please try again.", 'error');
    }
  };

  requireElement('add-volunteer-button', HTMLButtonElement).addEventListener('click', () =>
    volunteerForm.openForAdd(),
  );

  const reportsPage = setUpReportsPage({
    storage,
    rangeSelect: requireElement('report-range', HTMLSelectElement),
    customRange: requireElement('report-custom'),
    fromInput: requireElement('report-from', HTMLInputElement),
    toInput: requireElement('report-to', HTMLInputElement),
    categorySelect: requireElement('report-category', HTMLSelectElement),
    metricSelect: requireElement('report-metric', HTMLSelectElement),
    errorElement: requireElement('report-error'),
    summaryLine: requireElement('report-summary'),
    tiles: requireElement('report-tiles'),
    leaderboard: requireElement('report-leaderboard'),
    categoryChart: requireElement('report-categories'),
    monthChart: requireElement('report-months'),
    openEvents: requireElement('report-open'),
  });

  // The browser's own print dialog, using the print styles in styles.css.
  requireElement('print-report-button', HTMLButtonElement).addEventListener('click', () =>
    window.print(),
  );

  const helperPicker = setUpHelperPicker({
    dialog: requireElement('helper-dialog', HTMLDialogElement),
    form: requireElement('helper-form', HTMLFormElement),
    search: requireElement('helper-search', HTMLInputElement),
    list: requireElement('helper-list'),
    countElement: requireElement('helper-count'),
    submitButton: requireElement('helper-submit', HTMLButtonElement),
    newVolunteerButton: requireElement('helper-new', HTMLButtonElement),
    getVolunteers: () => storage.getAll('volunteers'),
    // Opens the normal Add volunteer form on top, and waits for it to close.
    createVolunteer: () =>
      new Promise((resolve) => {
        volunteerForm.openForAdd(resolve);
      }),
  });

  const dashboard = setUpDashboard({
    storage,
    pickHelpers: (excludeIds) => helperPicker.pick(excludeIds),
    // Remember this visit, and find out when the last one was.
    lastVisit: recordVisit(),
    stats: requireElement('dash-stats'),
    wrapUp: requireElement('dash-wrapup'),
    upcoming: requireElement('dash-upcoming'),
    messages: requireElement('dash-messages'),
    onEventCompleted: (message) => {
      showStatus(statusElement, message, 'success');
      // Hours changed, so the volunteer totals and calendar need fresh data.
      void refreshVolunteers();
      void refreshCalendar();
    },
  });

  setUpNavigation({
    menuButton: requireElement('menu-button', HTMLButtonElement),
    menu: requireElement('side-menu'),
    overlay: requireElement('menu-overlay'),
    titleElement: requireElement('page-title'),
    taglineElement: requireElement('page-tagline'),
    onPageShown: (page, detail) => {
      if (page === 'dashboard') {
        void dashboard.show();
      } else if (page === 'calendar') {
        // FullCalendar can't measure itself while it's hidden, so have it
        // redo its layout now that it's visible again.
        calendar.updateSize();
        // An address like #calendar/sample-3 (from the dashboard) jumps to
        // that event and shows its details.
        const target = detail ? allEvents.find((e) => e.id === detail) : undefined;
        if (target) {
          calendar.gotoDate(target.start);
          showDetails(target);
        }
      } else if (page === 'volunteers') {
        // Load fresh numbers every time, in case events or sign-ups changed.
        void refreshVolunteers();
      } else if (page === 'messages') {
        // `detail` is the volunteer ID from an address like #messages/volunteer-3.
        void messagesPage.show(detail);
      } else {
        // Reports always recalculate, since anything may have changed.
        void reportsPage.show();
      }
    },
  });

  setUpBackupControls({
    storage,
    exportButton: requireElement('export-button', HTMLButtonElement),
    importButton: requireElement('import-button', HTMLButtonElement),
    fileInput: requireElement('import-file', HTMLInputElement),
    statusElement,
    onImported: async () => {
      // The Messages page reloads itself whenever it's opened, so it only
      // needs its unread count updated here.
      await Promise.all([refreshCalendar(), refreshVolunteers(), messagesPage.refreshUnread()]);
      // Whatever was in the details panel might not exist anymore.
      showEmptyDetails(detailsPanel);
    },
  });
}

void start();
