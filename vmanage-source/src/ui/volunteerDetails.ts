/**
 * The pop-up that opens when a volunteer's card is clicked. It shows their
 * contact info, skills, and totals, plus a collapsible list of every event
 * they've signed up for or worked.
 *
 * The collapsible list uses the built-in `<details>` and `<summary>` elements.
 * The browser handles opening and closing it (with the mouse or keyboard), so
 * there's no extra code needed for that.
 */
import { CATEGORY_LABELS } from '../models/eventValidation';
import type { Volunteer } from '../models/types';
import type { VolunteerHistoryEntry, VolunteerSummary } from '../models/volunteerStats';
import { formatTimeRange } from '../utils/dates';
import { buildAvatar, buildSkillTags, buildStats, element, formatHours } from './volunteerCards';

/**
 * Builds one row in the event list.
 *
 * @param entry - The event and this volunteer's hours for it.
 * @returns The list item.
 */
function buildHistoryItem(entry: VolunteerHistoryEntry): HTMLElement {
  const { event, hours, upcoming } = entry;
  const item = element('li', 'history-item');

  const main = element('div', 'history-main');
  main.append(
    element('p', 'history-title', event.title),
    element('p', 'history-meta', formatTimeRange(new Date(event.start), new Date(event.end))),
    // Location is optional, so leave it off (and its dot) when it's blank.
    element(
      'p',
      'history-meta',
      [CATEGORY_LABELS[event.category], event.location].filter(Boolean).join(' · '),
    ),
  );

  // On the right: "Upcoming" for future events, or the hours they worked.
  const side = upcoming
    ? element('span', 'history-badge history-badge-upcoming', 'Upcoming')
    : element(
        'span',
        'history-badge',
        hours > 0 ? `${formatHours(hours)} ${hours === 1 ? 'hr' : 'hrs'}` : 'No hours logged',
      );

  item.append(main, side);
  return item;
}

/** What the rest of the app can do with the details pop-up. */
export interface VolunteerDetails {
  /** Fills in and opens the pop-up for one volunteer. */
  show: (summary: VolunteerSummary, history: VolunteerHistoryEntry[]) => void;
}

/**
 * Hooks up the details pop-up.
 *
 * @param dialog - The `<dialog>` element from index.html.
 * @param content - The spot inside the dialog where the details go.
 * @param onEdit - Called with the volunteer when the edit (pencil) button is clicked.
 * @param onDelete - Called with the volunteer when the trash button is clicked.
 * @param onMessage - Called with the volunteer when the Message button is clicked.
 * @returns A function for opening it.
 */
export function setUpVolunteerDetails(
  dialog: HTMLDialogElement,
  content: HTMLElement,
  onEdit: (volunteer: Volunteer) => void,
  onDelete: (volunteer: Volunteer) => void,
  onMessage: (volunteer: Volunteer) => void,
): VolunteerDetails {
  // Whoever is showing right now, so the edit button knows who to edit.
  let current: Volunteer | undefined;

  dialog.querySelector('[data-action="edit"]')?.addEventListener('click', () => {
    if (current) {
      // Swap this pop-up for the edit form instead of stacking one on the other.
      dialog.close();
      onEdit(current);
    }
  });

  // Close button, plus closing when someone clicks the dark area around the
  // pop-up (a click on the dialog itself, outside its content, lands on the
  // dialog element).
  // Deleting asks first (in main.ts), so the pop-up stays open until that's confirmed.
  dialog.querySelector('[data-action="delete"]')?.addEventListener('click', () => {
    if (current) {
      onDelete(current);
    }
  });

  dialog.querySelector('[data-action="close"]')?.addEventListener('click', () => dialog.close());
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) {
      dialog.close();
    }
  });

  return {
    show: (summary, history) => {
      const { volunteer } = summary;
      current = volunteer;

      // Top: big avatar, name, and contact info.
      const header = element('div', 'details-header');
      const nameBlock = element('div', 'volunteer-name-block');
      const name = element('h2', 'volunteer-name');
      name.id = 'volunteer-details-name';
      name.textContent = volunteer.name;
      nameBlock.append(name);

      if (volunteer.email) {
        const email = element('a', 'volunteer-contact', volunteer.email);
        email.href = `mailto:${volunteer.email}`;
        nameBlock.append(email);
      }
      if (volunteer.phone) {
        const phone = element('a', 'volunteer-contact', volunteer.phone);
        // tel: links let phones (and some computers) dial the number directly.
        phone.href = `tel:${volunteer.phone.replace(/[^\d+]/g, '')}`;
        nameBlock.append(phone);
      }
      // Opens their conversation on the Messages page.
      const messageButton = element('button', 'button-primary details-message-button', 'Message');
      messageButton.type = 'button';
      messageButton.addEventListener('click', () => {
        dialog.close();
        onMessage(volunteer);
      });
      nameBlock.append(messageButton);

      header.append(buildAvatar(volunteer, 'volunteer-avatar-large'), nameBlock);

      // Collapsible list of their events. Starts closed so the pop-up stays short.
      const eventsSection = element('details', 'history');
      const summaryLine = element('summary', 'history-toggle', `Events (${history.length})`);
      eventsSection.append(summaryLine);

      if (history.length === 0) {
        eventsSection.append(
          element('p', 'history-empty', `${volunteer.name} hasn't signed up for any events yet.`),
        );
      } else {
        const list = element('ul', 'history-list');
        list.append(...history.map(buildHistoryItem));
        eventsSection.append(list);
      }

      const skillsHeading = element('h3', 'details-subheading', 'Skills');

      content.replaceChildren(
        header,
        buildStats(summary),
        skillsHeading,
        buildSkillTags(volunteer.skills),
        eventsSection,
      );
      dialog.showModal();
    },
  };
}
