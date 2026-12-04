/**
 * Searching events (for the Calendar page's search bar) and listing every
 * known skill (for the skill filter in the Request volunteers pop-up).
 */
import { CATEGORY_LABELS } from './eventValidation';
import type { Volunteer, VolunteerEvent } from './types';

/**
 * Keeps only the events that match the calendar's search bar.
 *
 * The search checks the title, location, description, and category. Every
 * word typed has to show up somewhere, so "park sat" won't match unless both
 * words do. Everything ignores capital letters.
 *
 * @param events - All events.
 * @param query - Text typed in the search bar.
 * @returns The matching events, in the same order.
 */
export function filterEvents(events: VolunteerEvent[], query: string): VolunteerEvent[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) {
    return events;
  }
  return events.filter((event) => {
    // One big lowercase string of everything searchable about the event.
    const haystack = [
      event.title,
      event.location,
      event.description,
      CATEGORY_LABELS[event.category],
    ]
      .join(' ')
      .toLowerCase();
    return words.every((word) => haystack.includes(word));
  });
}

/**
 * Builds the list of skills for a skill dropdown: every skill any
 * volunteer has or any event needs, A to Z, with no repeats ("cooking" and
 * "Cooking" count as one, and the first spelling seen is kept).
 *
 * @param volunteers - All volunteers.
 * @param events - All events.
 * @returns The skills for the dropdown.
 */
export function listSkillOptions(volunteers: Volunteer[], events: VolunteerEvent[]): string[] {
  const byKey = new Map<string, string>();
  const allSkills = [
    ...events.flatMap((event) => event.skills ?? []),
    ...volunteers.flatMap((volunteer) => volunteer.skills),
  ];
  for (const skill of allSkills) {
    const key = skill.toLowerCase();
    if (!byKey.has(key)) {
      byKey.set(key, skill);
    }
  }
  return [...byKey.values()].sort((a, b) => a.localeCompare(b));
}
