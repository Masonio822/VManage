/**
 * The pop-up form for adding and editing volunteers. It works the same way as the event
 * form (see eventForm.ts): a `<dialog>` in index.html, checked by
 * volunteerValidation.ts before anything is saved.
 */
import type { VolunteerFormField, VolunteerFormValues } from '../models/volunteerValidation';
import { toVolunteerFormValues, validateVolunteer } from '../models/volunteerValidation';
import type { Volunteer } from '../models/types';
import { createId } from '../utils/ids';

/** Every field in the form, in the order they appear. */
const FIELDS: VolunteerFormField[] = ['name', 'email', 'phone', 'skills'];

/** What the rest of the app can do with the form. */
export interface VolunteerForm {
  /**
   * Opens an empty form for a new volunteer.
   *
   * @param onClosed - Optional. Called when the form closes, with the new
   *   volunteer if one was saved (or undefined if it was cancelled).
   */
  openForAdd: (onClosed?: (created: Volunteer | undefined) => void) => void;
  /** Opens the form filled in with an existing volunteer, to change them. */
  openForEdit: (volunteer: Volunteer) => void;
}

/** What the form needs to be set up. */
export interface VolunteerFormOptions {
  /** The `<dialog>` element the form lives in. */
  dialog: HTMLDialogElement;
  /** The `<form>` inside it. */
  form: HTMLFormElement;
  /** The heading at the top, which says "Add volunteer" or "Edit volunteer". */
  heading: HTMLElement;
  /** The save button, whose label changes to match. */
  submitButton: HTMLButtonElement;
  /** Gets everyone already saved, so the form can catch a repeated email. */
  getExisting: () => Promise<Volunteer[]>;
  /**
   * Called with the finished volunteer when the user saves. Should save it and
   * throw if that fails, so the form can stay open and say so.
   */
  onSave: (volunteer: Volunteer, isNew: boolean) => Promise<void>;
}

/**
 * Finds a form field by its name.
 *
 * @param form - The form to look in.
 * @param name - The field's `name` attribute.
 * @returns The input or textarea.
 */
function fieldElement(
  form: HTMLFormElement,
  name: VolunteerFormField,
): HTMLInputElement | HTMLTextAreaElement {
  const element = form.elements.namedItem(name);
  if (element instanceof HTMLInputElement || element instanceof HTMLTextAreaElement) {
    return element;
  }
  throw new Error(`The volunteer form is missing its "${name}" field.`);
}

/**
 * Hooks up the volunteer form and returns a function to open it.
 *
 * @param options - The page elements and what to do on save.
 * @returns Functions for opening the form.
 */
export function setUpVolunteerForm(options: VolunteerFormOptions): VolunteerForm {
  const { dialog, form, heading, submitButton, getExisting, onSave } = options;

  // The ID of the volunteer being edited, or undefined when adding someone new.
  let editingId: string | undefined;
  // Whoever opened the form for adding and wants to know how it went.
  let whenClosed: ((created: Volunteer | undefined) => void) | undefined;
  // The volunteer saved this time, if any.
  let savedVolunteer: Volunteer | undefined;

  // Tell whoever's waiting what happened, however the form was closed.
  dialog.addEventListener('close', () => {
    whenClosed?.(savedVolunteer);
    whenClosed = undefined;
  });

  /**
   * Shows an error message under each field that has one, and clears the rest.
   *
   * @param errors - Messages by field name. Fields left out get cleared.
   */
  function showErrors(errors: Partial<Record<VolunteerFormField | 'form', string>>): void {
    for (const name of [...FIELDS, 'form'] as const) {
      const message = errors[name] ?? '';
      const target = form.querySelector<HTMLElement>(`[data-error-for="${name}"]`);
      if (target) {
        target.textContent = message;
      }
      if (name !== 'form') {
        fieldElement(form, name).setAttribute('aria-invalid', String(message !== ''));
      }
    }
  }

  /** Reads what's currently typed in the form. */
  function readValues(): VolunteerFormValues {
    const values = {} as VolunteerFormValues;
    for (const name of FIELDS) {
      values[name] = fieldElement(form, name).value;
    }
    return values;
  }

  form.addEventListener('submit', async (submitEvent) => {
    // Stop the browser from reloading the page or closing the dialog on its own.
    submitEvent.preventDefault();

    try {
      const isNew = editingId === undefined;
      const result = validateVolunteer(readValues(), editingId ?? createId(), await getExisting());
      if (!result.ok) {
        showErrors(result.errors);
        // Jump to the first field with a problem so it's easy to fix.
        const firstBad = FIELDS.find((name) => result.errors[name]);
        if (firstBad) {
          fieldElement(form, firstBad).focus();
        }
        return;
      }

      await onSave(result.volunteer, isNew);
      savedVolunteer = result.volunteer;
      dialog.close();
    } catch (error) {
      console.error(error);
      showErrors({ form: "Couldn't save the volunteer. Please try again." });
    }
  });

  form.querySelector('[data-action="cancel"]')?.addEventListener('click', () => dialog.close());

  /**
   * Fills the form, sets the labels for adding or editing, and opens it.
   *
   * @param values - What to put in the boxes.
   * @param mode - Whether this is a new volunteer or an existing one.
   */
  function open(values: VolunteerFormValues, mode: 'add' | 'edit'): void {
    for (const name of FIELDS) {
      fieldElement(form, name).value = values[name];
    }
    heading.textContent = mode === 'add' ? 'Add volunteer' : 'Edit volunteer';
    submitButton.textContent = mode === 'add' ? 'Add volunteer' : 'Save changes';
    showErrors({});
    dialog.showModal();
    fieldElement(form, 'name').focus();
  }

  return {
    openForAdd: (onClosed) => {
      editingId = undefined;
      savedVolunteer = undefined;
      whenClosed = onClosed;
      open({ name: '', email: '', phone: '', skills: '' }, 'add');
    },
    openForEdit: (volunteer) => {
      editingId = volunteer.id;
      savedVolunteer = undefined;
      whenClosed = undefined;
      open(toVolunteerFormValues(volunteer), 'edit');
    },
  };
}
