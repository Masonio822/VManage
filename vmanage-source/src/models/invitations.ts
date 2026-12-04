/**
 * Logic for inviting volunteers to events: building invite messages, working
 * out who can still be invited, and checking whether a volunteer can be
 * signed up when they say yes.
 */
import type { Message, SignUp, Volunteer, VolunteerEvent } from './types';

/** Longest personal note that can go with an invite. */
export const MAX_INVITE_NOTE_LENGTH = 500;

/** Where a volunteer stands with one event. */
export type InviteStatus = 'signed-up' | 'invited' | 'available';

/** One row in the "Request volunteers" list. */
export interface InviteCandidate {
  volunteer: Volunteer;
  status: InviteStatus;
}

/**
 * Lists every volunteer with where they stand for one event. People who can
 * be invited come first, then people already invited (they can be nudged
 * again), then people already signed up. Each group is A to Z.
 *
 * @param eventId - The event people are being invited to.
 * @param volunteers - Everyone.
 * @param signUps - All sign-ups.
 * @param messages - All messages, to spot invites already sent.
 * @returns Everyone, with their status.
 */
export function listInviteCandidates(
  eventId: string,
  volunteers: Volunteer[],
  signUps: SignUp[],
  messages: Message[],
): InviteCandidate[] {
  const signedUp = new Set(signUps.filter((s) => s.eventId === eventId).map((s) => s.volunteerId));
  const invited = new Set(messages.filter((m) => m.eventId === eventId).map((m) => m.volunteerId));
  const order: Record<InviteStatus, number> = { available: 0, invited: 1, 'signed-up': 2 };

  return volunteers
    .map((volunteer): InviteCandidate => {
      let status: InviteStatus = 'available';
      if (signedUp.has(volunteer.id)) {
        status = 'signed-up';
      } else if (invited.has(volunteer.id)) {
        status = 'invited';
      }
      return { volunteer, status };
    })
    .sort(
      (a, b) =>
        order[a.status] - order[b.status] || a.volunteer.name.localeCompare(b.volunteer.name),
    );
}

/**
 * Builds the default invite text, like "You're invited to help with Park
 * Cleanup on Sat, Dec 6 at 8:30 AM. Can you make it?"
 *
 * @param event - The event.
 * @returns The message text.
 */
export function defaultInviteText(event: VolunteerEvent): string {
  const start = new Date(event.start);
  const day = start.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
  });
  const time = start.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
  return `You're invited to help with ${event.title} on ${day} at ${time}. Can you make it?`;
}

/**
 * Builds an invite message for one volunteer.
 *
 * @param event - The event they're invited to.
 * @param volunteerId - Who it's for.
 * @param id - The new message's ID.
 * @param note - An optional personal note. If blank, the default text is used.
 * @param now - When it's being sent.
 * @returns The message, ready to save.
 */
export function buildInviteMessage(
  event: VolunteerEvent,
  volunteerId: string,
  id: string,
  note = '',
  now: Date = new Date(),
): Message {
  return {
    id,
    volunteerId,
    sender: 'organizer',
    text: note.trim() || defaultInviteText(event),
    sentAt: now.toISOString(),
    read: true,
    eventId: event.id,
  };
}

/**
 * Checks the "Request volunteers" form before invites go out.
 *
 * @param event - The event, or undefined if it was deleted in the meantime.
 * @param selectedIds - Who was ticked.
 * @param note - The optional personal note.
 * @param now - The current time.
 * @returns Nothing wrong, or a message saying what is.
 */
export function validateInviteRequest(
  event: VolunteerEvent | undefined,
  selectedIds: string[],
  note: string,
  now: Date = new Date(),
): { ok: true } | { ok: false; error: string } {
  if (!event) {
    return { ok: false, error: 'That event no longer exists.' };
  }
  if (new Date(event.start) <= now) {
    return { ok: false, error: 'This event has already started, so invites can’t be sent.' };
  }
  if (selectedIds.length === 0) {
    return { ok: false, error: 'Pick at least one volunteer to invite.' };
  }
  if (note.trim().length > MAX_INVITE_NOTE_LENGTH) {
    return { ok: false, error: `Keep the note under ${MAX_INVITE_NOTE_LENGTH} characters.` };
  }
  return { ok: true };
}

/** Why a volunteer couldn't be marked as going. */
export type AcceptProblem = 'already' | 'full' | 'past';

/**
 * Checks whether a volunteer can be signed up for an event, for when they
 * reply "yes" to an invite and the organizer marks them as going.
 *
 * @param event - The event.
 * @param volunteerId - Who said yes.
 * @param signUps - All sign-ups.
 * @param now - The current time.
 * @returns OK, or which problem is in the way.
 */
export function checkCanAccept(
  event: VolunteerEvent,
  volunteerId: string,
  signUps: SignUp[],
  now: Date = new Date(),
): { ok: true } | { ok: false; problem: AcceptProblem } {
  const forEvent = signUps.filter((s) => s.eventId === event.id);
  if (forEvent.some((s) => s.volunteerId === volunteerId)) {
    return { ok: false, problem: 'already' };
  }
  if (new Date(event.end) <= now) {
    return { ok: false, problem: 'past' };
  }
  // A capacity of 0 means it hasn't been set, so there's no limit to hit.
  if (event.capacity > 0 && forEvent.length >= event.capacity) {
    return { ok: false, problem: 'full' };
  }
  return { ok: true };
}

/**
 * Lists events a volunteer can be invited to from a chat: ones that haven't
 * started yet, soonest first.
 *
 * @param events - All events.
 * @param now - The current time.
 * @returns Upcoming events in date order.
 */
export function upcomingEvents(events: VolunteerEvent[], now: Date = new Date()): VolunteerEvent[] {
  return events
    .filter((event) => new Date(event.start) > now)
    .sort((a, b) => a.start.localeCompare(b.start));
}

/**
 * Checks whether a volunteer matches the search box and skill filter in the
 * Request volunteers pop-up. The search looks at their name, email, and
 * skills, and every word typed has to match. Capital letters don't matter.
 *
 * @param volunteer - The volunteer to check.
 * @param query - Text typed in the search box.
 * @param skill - A skill from the dropdown, or '' for "All skills".
 * @returns Whether they should be shown.
 */
export function matchesVolunteerSearch(
  volunteer: Volunteer,
  query: string,
  skill: string,
): boolean {
  const skills = volunteer.skills.map((s) => s.toLowerCase());
  if (skill && !skills.includes(skill.toLowerCase())) {
    return false;
  }
  const haystack = [volunteer.name, volunteer.email, ...skills].join(' ').toLowerCase();
  return query
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .every((word) => haystack.includes(word));
}

/**
 * Finds which of the event's needed skills a volunteer has, so the pop-up can
 * point out people who'd be a good fit.
 *
 * @param volunteer - The volunteer.
 * @param event - The event they might be invited to.
 * @returns The skills they have that the event needs (empty if none).
 */
export function matchingSkills(volunteer: Volunteer, event: VolunteerEvent): string[] {
  const needed = new Set((event.skills ?? []).map((s) => s.toLowerCase()));
  return volunteer.skills.filter((s) => needed.has(s.toLowerCase()));
}
