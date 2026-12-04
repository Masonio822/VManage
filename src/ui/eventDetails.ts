import { CATEGORY_LABELS } from '../models/eventValidation';
import type { VolunteerEvent } from '../models/types';
import { formatTimeRange } from '../utils/dates';

/** What the Edit and Delete buttons in the details panel should do. */
export interface EventDetailsActions {
  onEdit: (event: VolunteerEvent) => void;
  onDelete: (event: VolunteerEvent) => void;
  /** Opens the "Request volunteers" pop-up for this event. */
  onRequestVolunteers: (event: VolunteerEvent) => void;
}

/**
 * Makes a paragraph with the given class and text.
 *
 * @param className - CSS class for styling.
 * @param text - What it says.
 * @returns The new element.
 */
function paragraph(className: string, text: string): HTMLParagraphElement {
  const element = document.createElement('p');
  element.className = className;
  element.textContent = text;
  return element;
}

/**
 * Makes a small button for the details panel.
 *
 * @param label - What the button says.
 * @param className - CSS class for styling.
 * @param onClick - What happens when it's clicked.
 * @returns The new button.
 */
function actionButton(label: string, className: string, onClick: () => void): HTMLButtonElement {
  const button = document.createElement('button');
  button.type = 'button';
  button.className = className;
  button.textContent = label;
  button.addEventListener('click', onClick);
  return button;
}

/**
 * Fills the side panel with the details of one event, plus Edit and Delete buttons.
 *
 * We build the elements with `textContent` instead of writing an HTML string.
 * That way, if an event title ever contains something like `<script>`, it shows
 * up as plain text instead of running.
 *
 * @param panel - The element to put the details in. Its old contents get replaced.
 * @param event - The event to show.
 * @param actions - What the Edit and Delete buttons do.
 */
export function showEventDetails(
  panel: HTMLElement,
  event: VolunteerEvent,
  actions: EventDetailsActions,
): void {
  const heading = document.createElement('h2');
  heading.textContent = event.title;

  const details: HTMLElement[] = [
    heading,
    paragraph('details-meta', formatTimeRange(new Date(event.start), new Date(event.end))),
    paragraph('details-meta', CATEGORY_LABELS[event.category]),
  ];
  // Location and description are optional, so only show them if they're filled in.
  if (event.location) {
    details.push(paragraph('details-meta', event.location));
  }
  details.push(
    paragraph(
      'details-meta',
      // Imported events may not have a number yet. Editing the event sets one.
      `Volunteers needed: ${event.capacity > 0 ? event.capacity : 'not set yet (click Edit to add)'}`,
    ),
  );
  if (event.skills && event.skills.length > 0) {
    details.push(paragraph('details-meta', `Skills needed: ${event.skills.join(', ')}`));
  }
  if (event.description) {
    details.push(paragraph('details-description', event.description));
  }

  const buttons = document.createElement('div');
  buttons.className = 'details-actions';
  buttons.append(
    actionButton('Edit', 'button-secondary', () => actions.onEdit(event)),
    actionButton('Delete', 'button-danger', () => actions.onDelete(event)),
  );

  // Inviting only makes sense before the event starts.
  const request =
    new Date(event.start) > new Date()
      ? actionButton('Request volunteers', 'button-primary details-request', () =>
          actions.onRequestVolunteers(event),
        )
      : paragraph('details-meta details-past', 'This event has already started.');

  panel.replaceChildren(...details, request, buttons);
}

/**
 * Puts the details panel back to its "nothing picked" message.
 *
 * @param panel - The details panel.
 */
export function showEmptyDetails(panel: HTMLElement): void {
  panel.replaceChildren(paragraph('details-empty', 'Click an event to see its details.'));
}
