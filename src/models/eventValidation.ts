/**
 * Checks what someone typed into the event form and turns it into a
 * `VolunteerEvent`.
 *
 * This lives apart from the form itself so it can be unit tested without a
 * browser, and so the same rules apply no matter where events get created.
 */
import type { EventCategory, VolunteerEvent } from './types';
import { MAX_SKILLS, parseSkills } from './volunteerValidation';

/** Every category, in the order the form's dropdown lists them. */
export const EVENT_CATEGORIES: readonly EventCategory[] = [
  'food',
  'environment',
  'education',
  'health',
  'community',
  'other',
];

/** Friendly names for each category, for dropdowns and labels. */
export const CATEGORY_LABELS: Record<EventCategory, string> = {
  food: 'Food & hunger',
  environment: 'Environment',
  education: 'Education',
  health: 'Health',
  community: 'Community',
  other: 'Other',
};

/**
 * The raw values from the form. Everything is a string, because that's what
 * form inputs give back, even for numbers and dates.
 */
export interface EventFormValues {
  title: string;
  category: string;
  /** From a datetime-local input, like "2026-12-05T09:00". */
  start: string;
  /** From a datetime-local input, like "2026-12-05T12:00". */
  end: string;
  location: string;
  capacity: string;
  /** Skills needed, separated by commas, like "Cooking, Driving". */
  skills: string;
  description: string;
}

/** Which form fields can have an error message. */
export type EventFormField = keyof EventFormValues;

/** What `validateEvent` hands back: either a finished event, or what's wrong. */
export type EventValidationResult =
  | { ok: true; event: VolunteerEvent }
  | { ok: false; errors: Partial<Record<EventFormField, string>> };

/** Longest title we allow. Long enough for real names, short enough to fit on the calendar. */
export const MAX_TITLE_LENGTH = 80;

/** A date-time from a datetime-local input. Seconds are optional. */
const DATE_TIME_PATTERN = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2})?$/;

/**
 * Checks the form values. If everything's fine, builds the event. If not,
 * returns a message for each field that needs fixing, so the form can show
 * them all at once instead of one at a time.
 *
 * @param values - What was typed into the form.
 * @param id - The ID to give the event (a new one when adding, the old one when editing).
 * @returns The event, or the error messages.
 */
export function validateEvent(values: EventFormValues, id: string): EventValidationResult {
  const errors: Partial<Record<EventFormField, string>> = {};

  const title = values.title.trim();
  if (title === '') {
    errors.title = 'Give the event a name.';
  } else if (title.length > MAX_TITLE_LENGTH) {
    errors.title = `Keep the name under ${MAX_TITLE_LENGTH} characters.`;
  }

  const category = EVENT_CATEGORIES.find((c) => c === values.category);
  if (!category) {
    errors.category = 'Pick a category.';
  }

  const startOk = DATE_TIME_PATTERN.test(values.start);
  const endOk = DATE_TIME_PATTERN.test(values.end);
  if (!startOk) {
    errors.start = 'Pick a start date and time.';
  }
  if (!endOk) {
    errors.end = 'Pick an end date and time.';
  }
  // Only compare the times if both are filled in, or the message would be confusing.
  if (startOk && endOk && new Date(values.end) <= new Date(values.start)) {
    errors.end = 'The event has to end after it starts.';
  }

  // Number('') is 0, so check for an empty box separately.
  const capacityText = values.capacity.trim();
  const capacity = Number(capacityText);
  if (capacityText === '' || !Number.isInteger(capacity) || capacity < 1) {
    errors.capacity = 'Enter how many volunteers are needed (1 or more).';
  }

  const skills = parseSkills(values.skills);
  if (skills.length > MAX_SKILLS) {
    errors.skills = `List up to ${MAX_SKILLS} skills.`;
  }

  if (Object.keys(errors).length > 0 || !category) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    event: {
      id,
      title,
      category,
      start: values.start,
      end: values.end,
      location: values.location.trim(),
      capacity,
      description: values.description.trim(),
      skills,
    },
  };
}

/**
 * Turns an existing event back into form values, for editing.
 *
 * @param event - The event being edited.
 * @returns The values to fill the form with.
 */
export function toFormValues(event: VolunteerEvent): EventFormValues {
  return {
    title: event.title,
    category: event.category,
    // datetime-local inputs only take "YYYY-MM-DDTHH:mm", so trim any seconds.
    start: event.start.slice(0, 16),
    end: event.end.slice(0, 16),
    location: event.location,
    capacity: String(event.capacity),
    description: event.description,
    skills: (event.skills ?? []).join(', '),
  };
}
