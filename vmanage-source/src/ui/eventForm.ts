/**
 * The pop-up form for adding and editing events.
 *
 * The form itself is written in index.html as a `<dialog>`. Browsers handle a
 * lot for us with `<dialog>`: it sits on top of the page, keeps keyboard focus
 * inside it, and closes when Escape is pressed.
 */
import type { TimeRange } from '../calendar/selection';
import type { EventFormField, EventFormValues } from '../models/eventValidation';
import {
  CATEGORY_LABELS,
  EVENT_CATEGORIES,
  toFormValues,
  validateEvent,
} from '../models/eventValidation';
import type { VolunteerEvent } from '../models/types';
import { createId } from '../utils/ids';

/** Every field in the form, in the order they appear. */
const FIELDS: EventFormField[] = [
  'title',
  'category',
  'start',
  'end',
  'location',
  'capacity',
  'skills',
  'description',
];

/** The category a brand-new event starts with. */
const DEFAULT_CATEGORY = 'community';

/** What the rest of the app can do with the form. */
export interface EventForm {
  /** Opens an empty form for a new event at the given times. */
  openForAdd: (range: TimeRange) => void;
  /** Opens the form filled in with an existing event, to change it. */
  openForEdit: (event: VolunteerEvent) => void;
}

/** What the form needs to be set up. */
export interface EventFormOptions {
  /** The `<dialog>` element the form lives in. */
  dialog: HTMLDialogElement;
  /** The `<form>` inside it. */
  form: HTMLFormElement;
  /** The heading at the top, which says "Add event" or "Edit event". */
  heading: HTMLElement;
  /**
   * Called with the finished event when the user saves. Should save it and
   * throw if that fails, so the form can stay open and say so.
   */
  onSave: (event: VolunteerEvent, isNew: boolean) => Promise<void>;
}

/**
 * Finds a form field by its name.
 *
 * @param form - The form to look in.
 * @param name - The field's `name` attribute.
 * @returns The input, select, or textarea.
 */
function fieldElement(
  form: HTMLFormElement,
  name: EventFormField,
): HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement {
  const element = form.elements.namedItem(name);
  if (
    element instanceof HTMLInputElement ||
    element instanceof HTMLSelectElement ||
    element instanceof HTMLTextAreaElement
  ) {
    return element;
  }
  throw new Error(`The event form is missing its "${name}" field.`);
}

/**
 * Hooks up the event form and returns functions to open it.
 *
 * @param options - The page elements and what to do on save.
 * @returns Functions for opening the form to add or edit.
 */
export function setUpEventForm(options: EventFormOptions): EventForm {
  const { dialog, form, heading, onSave } = options;

  // The ID of the event being edited, or undefined when adding a new one.
  let editingId: string | undefined;

  // Fill the category dropdown from the same list the validation uses, so the
  // two can never get out of sync.
  const categorySelect = fieldElement(form, 'category');
  categorySelect.replaceChildren(
    ...EVENT_CATEGORIES.map((category) => new Option(CATEGORY_LABELS[category], category)),
  );

  /** The spot under each field where its error message goes. */
  const errorElement = (name: string): HTMLElement | null =>
    form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);

  /**
   * Shows an error message under each field that has one, and clears the rest.
   *
   * @param errors - Messages by field name. Fields left out get cleared.
   */
  function showErrors(errors: Partial<Record<EventFormField | 'form', string>>): void {
    for (const name of [...FIELDS, 'form'] as const) {
      const message = errors[name] ?? '';
      const target = errorElement(name);
      if (target) {
        target.textContent = message;
      }
      if (name !== 'form') {
        // Lets screen readers know which fields need fixing.
        fieldElement(form, name).setAttribute('aria-invalid', String(message !== ''));
      }
    }
  }

  /** Puts values into the form and opens it. */
  function open(values: EventFormValues, title: string): void {
    for (const name of FIELDS) {
      fieldElement(form, name).value = values[name];
    }
    showErrors({});
    heading.textContent = title;
    dialog.showModal();
    fieldElement(form, 'title').focus();
  }

  /** Reads what's currently typed in the form. */
  function readValues(): EventFormValues {
    const values = {} as EventFormValues;
    for (const name of FIELDS) {
      values[name] = fieldElement(form, name).value;
    }
    return values;
  }

  form.addEventListener('submit', async (submitEvent) => {
    // Stop the browser from reloading the page or closing the dialog on its own.
    submitEvent.preventDefault();

    const isNew = editingId === undefined;
    const result = validateEvent(readValues(), editingId ?? createId());

    if (!result.ok) {
      showErrors(result.errors);
      // Jump to the first field with a problem so it's easy to fix.
      const firstBad = FIELDS.find((name) => result.errors[name]);
      if (firstBad) {
        fieldElement(form, firstBad).focus();
      }
      return;
    }

    try {
      await onSave(result.event, isNew);
      dialog.close();
    } catch (error) {
      console.error(error);
      showErrors({ form: "Couldn't save the event. Please try again." });
    }
  });

  form.querySelector('[data-action="cancel"]')?.addEventListener('click', () => dialog.close());

  return {
    openForAdd: (range) => {
      editingId = undefined;
      open(
        {
          title: '',
          category: DEFAULT_CATEGORY,
          start: range.start,
          end: range.end,
          location: '',
          capacity: '',
          skills: '',
          description: '',
        },
        'Add event',
      );
    },
    openForEdit: (event) => {
      editingId = event.id;
      open(toFormValues(event), 'Edit event');
    },
  };
}
