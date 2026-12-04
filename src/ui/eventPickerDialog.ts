/**
 * The "Invite to an event" pop-up, opened from the + menu in a chat. It lists
 * upcoming events and sends an invite to whichever one is picked.
 */
import { CATEGORY_COLORS } from '../calendar/eventMapper';
import type { InviteStatus } from '../models/invitations';
import type { Volunteer, VolunteerEvent } from '../models/types';
import { formatTimeRange } from '../utils/dates';
import { element } from './volunteerCards';

/** One event in the picker, plus where this volunteer stands with it. */
export interface PickableEvent {
  event: VolunteerEvent;
  status: InviteStatus;
}

/** What the rest of the app can do with the picker. */
export interface EventPicker {
  /** Opens the picker for one volunteer. */
  open: (volunteer: Volunteer, events: PickableEvent[]) => void;
}

/**
 * Hooks up the event picker.
 *
 * @param dialog - The `<dialog>` from index.html.
 * @param subtitle - The line that says who the invite is for.
 * @param list - Where the events go.
 * @param onPick - Called with the chosen event.
 * @returns A function for opening it.
 */
export function setUpEventPicker(
  dialog: HTMLDialogElement,
  subtitle: HTMLElement,
  list: HTMLElement,
  onPick: (event: VolunteerEvent) => void,
): EventPicker {
  dialog.querySelector('[data-action="close"]')?.addEventListener('click', () => dialog.close());

  /** Builds one event button. */
  function buildRow({ event, status }: PickableEvent): HTMLElement {
    const item = element('li', 'picker-item');
    const button = element('button', 'picker-button');
    button.type = 'button';
    // Can't invite someone to an event they're already signed up for.
    button.disabled = status === 'signed-up';
    button.addEventListener('click', () => {
      dialog.close();
      onPick(event);
    });

    const dot = element('span', 'picker-dot');
    dot.style.backgroundColor = CATEGORY_COLORS[event.category];
    const text = element('span', 'picker-text');
    text.append(
      element('span', 'picker-title', event.title),
      element('span', 'picker-meta', formatTimeRange(new Date(event.start), new Date(event.end))),
    );
    button.append(dot, text);
    if (status === 'signed-up') {
      button.append(element('span', 'request-status request-status-signed-up', 'Signed up'));
    } else if (status === 'invited') {
      button.append(element('span', 'request-status request-status-invited', 'Invited'));
    }

    item.append(button);
    return item;
  }

  return {
    open: (volunteer, events) => {
      subtitle.textContent = `Send ${volunteer.name} an invite to one of these upcoming events.`;
      list.replaceChildren(
        ...(events.length > 0
          ? events.map(buildRow)
          : [
              element(
                'li',
                'request-empty',
                'There are no upcoming events. Add one on the Calendar first.',
              ),
            ]),
      );
      dialog.showModal();
    },
  };
}
