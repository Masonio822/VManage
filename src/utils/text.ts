/**
 * Small text helpers for things shown on screen.
 */

/**
 * Gets someone's initials for an avatar circle, like "Maya Thompson" → "MT".
 * Uses the first and last words, so middle names don't make it too long.
 *
 * @param name - The person's full name.
 * @returns One or two capital letters, or "?" if the name is blank.
 */
export function getInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  const first = words[0];
  if (!first) {
    return '?';
  }
  const last = words.length > 1 ? words[words.length - 1] : undefined;
  return `${first.charAt(0)}${last?.charAt(0) ?? ''}`.toUpperCase();
}

/**
 * Puts a number together with a word, making the word plural when needed:
 * "1 event", "3 events", "0 events".
 *
 * @param count - How many.
 * @param singular - The word for one, like "event".
 * @param plural - The word for more than one. Defaults to adding an "s".
 * @returns The number and the right form of the word.
 */
export function pluralize(count: number, singular: string, plural = `${singular}s`): string {
  return `${count} ${count === 1 ? singular : plural}`;
}

/**
 * Describes how full an event is, like "3 of 12 signed up". Events imported
 * without a capacity (0) just say how many signed up.
 *
 * @param filled - How many signed up.
 * @param capacity - How many are needed (0 if not set).
 * @returns The description.
 */
export function describeFill(filled: number, capacity: number): string {
  return capacity > 0 ? `${filled} of ${capacity} signed up` : `${filled} signed up (no limit set)`;
}
