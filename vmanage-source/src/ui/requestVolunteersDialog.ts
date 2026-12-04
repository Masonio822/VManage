/**
 * The "Request volunteers" pop-up, opened from an event's side panel. It lists
 * every volunteer with a checkbox, shows who's already invited or signed up,
 * and sends each picked person an invite message.
 *
 * A search box and skill dropdown narrow the list down. Volunteers who have a
 * skill the event needs get a "Good fit" tag so they're easy to spot.
 */
import type { InviteCandidate, InviteStatus } from '../models/invitations';
import {
  matchesVolunteerSearch,
  matchingSkills,
  validateInviteRequest,
} from '../models/invitations';
import type { VolunteerEvent } from '../models/types';
import { formatTimeRange } from '../utils/dates';
import { pluralize } from '../utils/text';
import { buildAvatar, element } from './volunteerCards';

/** What each status says on its little tag. */
const STATUS_LABELS: Record<InviteStatus, string> = {
  available: '',
  invited: 'Invited',
  'signed-up': 'Signed up',
};

/** What the pop-up needs to be set up. */
export interface RequestVolunteersOptions {
  dialog: HTMLDialogElement;
  form: HTMLFormElement;
  /** Line under the heading that names the event. */
  eventLine: HTMLElement;
  /** Where the checkbox list goes. */
  list: HTMLElement;
  /** Search box above the list. */
  search: HTMLInputElement;
  /** The "Select all" / "Unselect all" checkbox and its label text. */
  selectAll: HTMLInputElement;
  selectAllLabel: HTMLElement;
  /** Skill dropdown above the list. */
  skillSelect: HTMLSelectElement;
  /** Shows how many are ticked. */
  countElement: HTMLElement;
  /** The note box. */
  note: HTMLTextAreaElement;
  /** The send button, whose label shows how many invites will go out. */
  submitButton: HTMLButtonElement;
  /** Where to show what's wrong, like "Pick at least one volunteer." */
  errorElement: HTMLElement;
  /** Sends the invites. Should throw if saving fails. */
  onSend: (event: VolunteerEvent, volunteerIds: string[], note: string) => Promise<void>;
}

/** What the rest of the app can do with the pop-up. */
export interface RequestVolunteersDialog {
  /**
   * Opens the pop-up for one event.
   *
   * @param event - The event to invite people to.
   * @param candidates - Every volunteer and where they stand.
   * @param skills - Every known skill, for the dropdown.
   */
  open: (event: VolunteerEvent, candidates: InviteCandidate[], skills: string[]) => void;
}

/**
 * Hooks up the "Request volunteers" pop-up.
 *
 * @param options - The page elements and what to do on send.
 * @returns A function for opening it.
 */
export function setUpRequestVolunteers(options: RequestVolunteersOptions): RequestVolunteersDialog {
  const { dialog, form, eventLine, list, countElement, note, submitButton, errorElement } = options;
  const { search, skillSelect, selectAll, selectAllLabel } = options;
  let currentEvent: VolunteerEvent | undefined;
  let candidates: InviteCandidate[] = [];

  /** Hides the rows that don't match the search box and skill dropdown. */
  function applyFilters(): void {
    let shown = 0;
    for (const row of list.querySelectorAll<HTMLElement>('.request-item[data-id]')) {
      const candidate = candidates.find((c) => c.volunteer.id === row.dataset.id);
      const match = candidate
        ? matchesVolunteerSearch(candidate.volunteer, search.value, skillSelect.value)
        : false;
      row.hidden = !match;
      if (match) {
        shown += 1;
      }
    }
    list.querySelector('.request-no-match')?.remove();
    if (shown === 0 && candidates.length > 0) {
      list.append(element('li', 'request-empty request-no-match', 'No volunteers match.'));
    }
    // Different people are showing now, so "Select all" may need to change.
    syncSelectAll();
  }

  search.addEventListener('input', applyFilters);
  skillSelect.addEventListener('change', applyFilters);

  /** Every checkbox that can be ticked (not the disabled "signed up" ones). */
  const checkboxes = (): HTMLInputElement[] =>
    [...list.querySelectorAll<HTMLInputElement>('input[type="checkbox"]')].filter(
      (box) => !box.disabled,
    );

  /** The IDs of everyone ticked. */
  const selectedIds = (): string[] =>
    checkboxes()
      .filter((box) => box.checked)
      .map((box) => box.value);

  /** Updates the "3 selected" line and the send button's label. */
  function updateCount(): void {
    const count = selectedIds().length;
    countElement.textContent = `${count} selected`;
    submitButton.textContent = count > 0 ? `Send ${pluralize(count, 'invite')}` : 'Send invites';
    errorElement.textContent = '';
    syncSelectAll();
  }

  /**
   * The boxes "Select all" works on: people who are shown, can be invited,
   * and haven't been invited yet (so nobody gets a second invite by accident).
   */
  function selectableBoxes(): HTMLInputElement[] {
    return checkboxes().filter((box) => {
      const row = box.closest<HTMLElement>('.request-item');
      return row !== null && !row.hidden && !row.querySelector('.request-status-invited');
    });
  }

  /**
   * Makes the "Select all" box match the list: checked (and labeled "Unselect
   * all") when everyone it covers is ticked, half-checked when only some are.
   */
  function syncSelectAll(): void {
    const boxes = selectableBoxes();
    const ticked = boxes.filter((box) => box.checked).length;
    const all = boxes.length > 0 && ticked === boxes.length;
    selectAll.checked = all;
    // The "–" look that says "some, but not all".
    selectAll.indeterminate = ticked > 0 && !all;
    selectAll.disabled = boxes.length === 0;
    selectAllLabel.textContent = all ? 'Unselect all' : 'Select all';
  }

  /** Builds one row: checkbox, avatar, name, skills, and status tag. */
  function buildRow({ volunteer, status }: InviteCandidate, event: VolunteerEvent): HTMLElement {
    const item = element('li', 'request-item');
    item.dataset.id = volunteer.id;
    // Wrapping everything in a <label> means clicking anywhere on the row
    // ticks the box.
    const label = element('label', 'request-label');
    const box = element('input', 'request-checkbox');
    box.type = 'checkbox';
    box.value = volunteer.id;
    box.disabled = status === 'signed-up';
    box.addEventListener('change', updateCount);

    const text = element('span', 'request-text');
    text.append(element('span', 'request-name', volunteer.name));
    if (volunteer.skills.length > 0) {
      text.append(element('span', 'request-skills', volunteer.skills.join(', ')));
    }

    label.append(box, buildAvatar(volunteer, 'volunteer-avatar-small'), text);
    // Point out people with a skill this event needs.
    const fits = matchingSkills(volunteer, event);
    if (fits.length > 0 && status !== 'signed-up') {
      const tag = element('span', 'request-status request-status-fit', 'Good fit');
      tag.title = `Has: ${fits.join(', ')}`;
      label.append(tag);
    }
    if (status !== 'available') {
      label.append(
        element('span', `request-status request-status-${status}`, STATUS_LABELS[status]),
      );
    }
    item.append(label);
    return item;
  }

  selectAll.addEventListener('change', () => {
    // The browser has already flipped the box, so its new state says what to do.
    for (const box of selectableBoxes()) {
      box.checked = selectAll.checked;
    }
    updateCount();
  });

  form.querySelector('[data-action="cancel"]')?.addEventListener('click', () => dialog.close());

  form.addEventListener('submit', async (submitEvent) => {
    submitEvent.preventDefault();
    const ids = selectedIds();
    const check = validateInviteRequest(currentEvent, ids, note.value);
    if (!check.ok || !currentEvent) {
      errorElement.textContent = check.ok ? 'That event no longer exists.' : check.error;
      return;
    }
    try {
      await options.onSend(currentEvent, ids, note.value);
      dialog.close();
    } catch (error) {
      console.error(error);
      errorElement.textContent = "Couldn't send the invites. Please try again.";
    }
  });

  return {
    open: (event, allCandidates, skills) => {
      currentEvent = event;
      candidates = allCandidates;
      search.value = '';
      skillSelect.replaceChildren(
        new Option('All skills', ''),
        ...skills.map((skill) => new Option(skill, skill)),
      );
      eventLine.textContent = `${event.title} · ${formatTimeRange(new Date(event.start), new Date(event.end))}`;
      note.value = '';
      list.replaceChildren(...candidates.map((candidate) => buildRow(candidate, event)));
      if (candidates.length === 0) {
        list.replaceChildren(element('li', 'request-empty', 'There are no volunteers yet.'));
      }
      updateCount();
      dialog.showModal();
    },
  };
}
