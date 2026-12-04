/**
 * Checks what someone typed into the volunteer form and turns it into a
 * `Volunteer`.
 *
 * Like eventValidation.ts, this is kept apart from the form so it can be unit
 * tested without a browser.
 */
import type { Volunteer } from './types';

/** The raw values from the volunteer form. Everything is a string. */
export interface VolunteerFormValues {
  name: string;
  email: string;
  phone: string;
  /** Skills separated by commas, like "Cooking, Driving". */
  skills: string;
}

/** Which form fields can have an error message. */
export type VolunteerFormField = keyof VolunteerFormValues;

/** What `validateVolunteer` hands back: either a finished volunteer, or what's wrong. */
export type VolunteerValidationResult =
  | { ok: true; volunteer: Volunteer }
  | { ok: false; errors: Partial<Record<VolunteerFormField, string>> };

/** Longest name we allow. */
export const MAX_NAME_LENGTH = 60;

/** Most skills one person can list, so cards don't get swamped with tags. */
export const MAX_SKILLS = 8;

/**
 * A simple email check: something, then @, then something with a dot in it.
 * Fully checking an email address is famously complicated, and this catches
 * the typos that actually happen (a missing @ or a missing ".com").
 */
const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/**
 * Splits the skills box into a clean list: trims spaces, drops blanks, and
 * removes repeats (ignoring capital letters, so "cooking" and "Cooking" count
 * as the same skill).
 *
 * @param text - What was typed, like "Cooking, driving,, cooking".
 * @returns The skills, like ["Cooking", "driving"].
 */
export function parseSkills(text: string): string[] {
  const seen = new Set<string>();
  const skills: string[] = [];
  for (const raw of text.split(',')) {
    const skill = raw.trim();
    const key = skill.toLowerCase();
    if (skill !== '' && !seen.has(key)) {
      seen.add(key);
      skills.push(skill);
    }
  }
  return skills;
}

/**
 * Checks the form values. If everything's fine, builds the volunteer. If not,
 * returns a message for each field that needs fixing.
 *
 * @param values - What was typed into the form.
 * @param id - The ID to give the volunteer.
 * @param existing - Volunteers already saved, used to catch a repeated email.
 * @returns The volunteer, or the error messages.
 */
export function validateVolunteer(
  values: VolunteerFormValues,
  id: string,
  existing: Volunteer[] = [],
): VolunteerValidationResult {
  const errors: Partial<Record<VolunteerFormField, string>> = {};

  const name = values.name.trim().replace(/\s+/g, ' ');
  if (name === '') {
    errors.name = "Enter the volunteer's name.";
  } else if (name.length > MAX_NAME_LENGTH) {
    errors.name = `Keep the name under ${MAX_NAME_LENGTH} characters.`;
  }

  const email = values.email.trim();
  if (email === '') {
    errors.email = 'Enter an email so the volunteer can be contacted.';
  } else if (!EMAIL_PATTERN.test(email)) {
    errors.email = "That email doesn't look right. It should look like name@example.com.";
  } else if (existing.some((v) => v.id !== id && v.email.toLowerCase() === email.toLowerCase())) {
    errors.email = 'Someone already uses this email.';
  }

  // Phone is optional. If it's filled in, it needs enough digits to be a
  // real number, but any format is fine: (555) 123-4567, 555.123.4567, etc.
  const phone = values.phone.trim();
  const digits = phone.replace(/\D/g, '');
  if (phone !== '' && (digits.length < 7 || digits.length > 15 || /[^\d\s()+.-]/.test(phone))) {
    errors.phone = 'Enter a phone number like (555) 123-4567, or leave it blank.';
  }

  const skills = parseSkills(values.skills);
  if (skills.length > MAX_SKILLS) {
    errors.skills = `List up to ${MAX_SKILLS} skills.`;
  }

  if (Object.keys(errors).length > 0) {
    return { ok: false, errors };
  }

  return {
    ok: true,
    volunteer: {
      id,
      name,
      email,
      // Leave phone out entirely when it's blank, rather than saving "".
      ...(phone ? { phone } : {}),
      skills,
    },
  };
}

/**
 * Turns an existing volunteer back into form values, for editing.
 *
 * @param volunteer - The volunteer being edited.
 * @returns The values to fill the form with.
 */
export function toVolunteerFormValues(volunteer: Volunteer): VolunteerFormValues {
  return {
    name: volunteer.name,
    email: volunteer.email,
    phone: volunteer.phone ?? '',
    skills: volunteer.skills.join(', '),
  };
}
