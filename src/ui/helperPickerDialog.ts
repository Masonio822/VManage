/**
 * The "Add people who helped" pop-up on the Dashboard's wrap-up cards. It
 * lists volunteers with checkboxes (like Request volunteers) so several
 * walk-ins can be added at once, and has a "New volunteer" button for someone
 * who isn't in the app yet.
 */
import { matchesVolunteerSearch } from '../models/invitations';
import type { Volunteer } from '../models/types';
import { pluralize } from '../utils/text';
import { buildAvatar, element } from './volunteerCards';

/** What the pop-up needs. */
export interface HelperPickerOptions {
  dialog: HTMLDialogElement;
  form: HTMLFormElement;
  search: HTMLInputElement;
  list: HTMLElement;
  countElement: HTMLElement;
  submitButton: HTMLButtonElement;
  newVolunteerButton: HTMLButtonElement;
  /** Loads the current list of volunteers. */
  getVolunteers: () => Promise<Volunteer[]>;
  /**
   * Opens the "Add volunteer" form. Resolves with the new volunteer once
   * they're saved, or undefined if the form was cancelled.
   */
  createVolunteer: () => Promise<Volunteer | undefined>;
}

/** What the rest of the app can do with the pop-up. */
export interface HelperPicker {
  /**
   * Opens the pop-up and waits for the user.
   *
   * @param excludeIds - People already on the wrap-up list, so they're left out.
   * @returns The people picked (empty if cancelled).
   */
  pick: (excludeIds: string[]) => Promise<Volunteer[]>;
}

/**
 * Hooks up the "Add people who helped" pop-up.
 *
 * @param options - The page elements and data functions.
 * @returns A function that opens it and resolves with who was picked.
 */
export function setUpHelperPicker(options: HelperPickerOptions): HelperPicker {
  const { dialog, form, search, list, countElement, submitButton } = options;
  let volunteers: Volunteer[] = [];
  let excluded = new Set<string>();
  // Who's ticked. Kept separately so ticks survive redrawing the list.
  let picked = new Set<string>();
  // Called with the result when the pop-up closes.
  let finish: ((result: Volunteer[]) => void) | undefined;

  /** Updates the "2 selected" line and the add button. */
  function updateCount(): void {
    countElement.textContent = `${picked.size} selected`;
    submitButton.textContent =
      picked.size > 0 ? `Add ${pluralize(picked.size, 'person', 'people')}` : 'Add';
    submitButton.disabled = picked.size === 0;
  }

  /** Draws the list, filtered by the search box. */
  function renderList(): void {
    const shown = volunteers
      .filter((v) => !excluded.has(v.id) && matchesVolunteerSearch(v, search.value, ''))
      .sort((a, b) => a.name.localeCompare(b.name));

    if (shown.length === 0) {
      list.replaceChildren(
        element(
          'li',
          'request-empty',
          search.value.trim() ? 'No volunteers match.' : 'Everyone is already on the list.',
        ),
      );
      return;
    }

    list.replaceChildren(
      ...shown.map((volunteer) => {
        const item = element('li', 'request-item');
        const label = element('label', 'request-label');
        const box = element('input', 'request-checkbox');
        box.type = 'checkbox';
        box.checked = picked.has(volunteer.id);
        box.addEventListener('change', () => {
          if (box.checked) {
            picked.add(volunteer.id);
          } else {
            picked.delete(volunteer.id);
          }
          updateCount();
        });
        const text = element('span', 'request-text');
        text.append(element('span', 'request-name', volunteer.name));
        if (volunteer.skills.length > 0) {
          text.append(element('span', 'request-skills', volunteer.skills.join(', ')));
        }
        label.append(box, buildAvatar(volunteer, 'volunteer-avatar-small'), text);
        item.append(label);
        return item;
      }),
    );
  }

  /** Closes the pop-up and hands back the result. */
  function close(result: Volunteer[]): void {
    finish?.(result);
    finish = undefined;
    dialog.close();
  }

  search.addEventListener('input', renderList);

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    close(volunteers.filter((v) => picked.has(v.id)));
  });
  form.querySelector('[data-action="cancel"]')?.addEventListener('click', () => close([]));
  // Escape closes the dialog on its own, which counts as cancelling.
  dialog.addEventListener('close', () => {
    finish?.([]);
    finish = undefined;
  });

  options.newVolunteerButton.addEventListener('click', async () => {
    const created = await options.createVolunteer();
    if (created) {
      // Reload so they're in the list, then tick them and clear the search
      // so they're easy to see.
      volunteers = await options.getVolunteers();
      picked.add(created.id);
      search.value = '';
      renderList();
      updateCount();
    }
  });

  return {
    pick: async (excludeIds) => {
      volunteers = await options.getVolunteers();
      excluded = new Set(excludeIds);
      picked = new Set();
      search.value = '';
      renderList();
      updateCount();
      dialog.showModal();
      search.focus();
      return new Promise((resolve) => {
        finish = resolve;
      });
    },
  };
}
