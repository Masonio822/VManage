/**
 * Draws the Volunteers page: one card per volunteer. Clicking a card opens
 * that person's details (see volunteerDetails.ts).
 *
 * The small building blocks here (avatar, skill tags, stats) are exported so
 * the details pop-up can reuse them and look the same.
 */
import type { Volunteer } from '../models/types';
import type { VolunteerSummary } from '../models/volunteerStats';
import { getInitials, pluralize } from '../utils/text';

/**
 * Makes an element with a class and some text. Saves a lot of repetition
 * when building cards.
 *
 * @param tag - Which element to make, like "p" or "span".
 * @param className - CSS class for styling.
 * @param text - What it says.
 * @returns The new element.
 */
export function element<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className: string,
  text = '',
): HTMLElementTagNameMap[K] {
  const created = document.createElement(tag);
  created.className = className;
  created.textContent = text;
  return created;
}

/** Avatar background colors. All dark enough for white letters to be easy to read. */
const AVATAR_COLORS = [
  '#1971c2',
  '#2b8a3e',
  '#c2255c',
  '#7048e8',
  '#d9480f',
  '#0c8599',
  '#5f3dc4',
  '#a61e4d',
];

/**
 * Picks a color for someone's avatar based on their ID. The same person always
 * gets the same color, and different people usually get different ones.
 *
 * @param id - The volunteer's ID.
 * @returns A CSS color.
 */
function avatarColor(id: string): string {
  // Turn the ID into a number by adding up its character codes, then use that
  // number to pick from the list.
  let total = 0;
  for (const char of id) {
    total += char.charCodeAt(0);
  }
  return AVATAR_COLORS[total % AVATAR_COLORS.length] ?? '#1971c2';
}

/**
 * Makes the colored circle with someone's initials.
 *
 * @param volunteer - Whose avatar it is.
 * @param className - Extra class for sizing, like "volunteer-avatar-large".
 * @returns The avatar element.
 */
export function buildAvatar(volunteer: Volunteer, className = ''): HTMLElement {
  const avatar = element(
    'div',
    `volunteer-avatar ${className}`.trim(),
    getInitials(volunteer.name),
  );
  avatar.style.backgroundColor = avatarColor(volunteer.id);
  avatar.setAttribute('aria-hidden', 'true'); // The name right next to it says the same thing.
  return avatar;
}

/**
 * Makes the row of skill tags.
 *
 * @param skills - The volunteer's skills.
 * @returns A list of tags, or a "No skills listed" tag if there are none.
 */
export function buildSkillTags(skills: string[]): HTMLElement {
  const list = element('ul', 'volunteer-skills');
  list.setAttribute('aria-label', 'Skills');
  if (skills.length === 0) {
    list.append(element('li', 'skill-tag skill-tag-empty', 'No skills listed'));
  }
  for (const skill of skills) {
    list.append(element('li', 'skill-tag', skill));
  }
  return list;
}

/**
 * Makes the three numbers: hours, events, and upcoming events.
 *
 * @param summary - The volunteer's totals.
 * @returns The stats row.
 */
export function buildStats(summary: VolunteerSummary): HTMLElement {
  const stats = element('dl', 'volunteer-stats');
  const addStat = (value: string, label: string): void => {
    const stat = element('div', 'volunteer-stat');
    // HTML wants the label (<dt>) before the value (<dd>). CSS flips them on
    // screen so the big number sits on top.
    stat.append(element('dt', 'stat-label', label), element('dd', 'stat-value', value));
    stats.append(stat);
  };
  addStat(formatHours(summary.totalHours), 'Hours');
  addStat(String(summary.eventsSignedUp), summary.eventsSignedUp === 1 ? 'Event' : 'Events');
  addStat(String(summary.upcomingEvents), 'Upcoming');
  return stats;
}

/**
 * Shows hours with at most one decimal place, like 3 or 2.5.
 *
 * @param hours - The number of hours.
 * @returns The hours as text.
 */
export function formatHours(hours: number): string {
  return String(Math.round(hours * 10) / 10);
}

/**
 * Builds the card for one volunteer. The whole card is a button, so it works
 * with a mouse, a keyboard (Tab then Enter), and screen readers.
 *
 * @param summary - The volunteer and their totals.
 * @param onSelect - What to do when the card is clicked.
 * @returns The finished card.
 */
function buildCard(summary: VolunteerSummary, onSelect: () => void): HTMLElement {
  const { volunteer } = summary;
  const card = element('button', 'volunteer-card');
  card.type = 'button';
  card.setAttribute('aria-haspopup', 'dialog');
  card.addEventListener('click', onSelect);

  // Top: avatar, then name and contact info.
  const header = element('div', 'volunteer-card-header');
  const nameBlock = element('div', 'volunteer-name-block');
  nameBlock.append(element('h3', 'volunteer-name', volunteer.name));
  // Plain text here, since a link can't sit inside a button. The email is a
  // real link in the details pop-up.
  if (volunteer.email) {
    nameBlock.append(element('p', 'volunteer-contact', volunteer.email));
  }
  if (volunteer.phone) {
    nameBlock.append(element('p', 'volunteer-contact', volunteer.phone));
  }
  header.append(buildAvatar(volunteer), nameBlock);

  card.append(header, buildSkillTags(volunteer.skills), buildStats(summary));
  return card;
}

/**
 * Fills the Volunteers page with a card for every volunteer.
 *
 * @param container - Where the cards go. Its old contents get replaced.
 * @param countElement - Where to show how many volunteers there are.
 * @param summaries - The volunteers to show, in order.
 * @param onSelect - Called with a volunteer's summary when their card is clicked.
 */
export function renderVolunteerCards(
  container: HTMLElement,
  countElement: HTMLElement,
  summaries: VolunteerSummary[],
  onSelect: (summary: VolunteerSummary) => void,
): void {
  countElement.textContent = pluralize(summaries.length, 'volunteer');

  if (summaries.length === 0) {
    container.replaceChildren(
      element(
        'p',
        'volunteers-empty',
        'No volunteers yet. Once people are added, they show up here.',
      ),
    );
    return;
  }

  container.replaceChildren(...summaries.map((s) => buildCard(s, () => onSelect(s))));
}
