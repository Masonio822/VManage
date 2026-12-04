import { describe, expect, it } from 'vitest';
import {
  MAX_INVITE_NOTE_LENGTH,
  buildInviteMessage,
  checkCanAccept,
  defaultInviteText,
  listInviteCandidates,
  matchesVolunteerSearch,
  matchingSkills,
  upcomingEvents,
  validateInviteRequest,
} from './invitations';
import type { Message, SignUp, Volunteer, VolunteerEvent } from './types';

const now = new Date(2026, 11, 2, 12, 0);

const event = (id: string, start: string, capacity = 3): VolunteerEvent => ({
  id,
  title: 'Park Cleanup',
  description: '',
  location: '',
  start,
  end: start.replace('T08:30', 'T11:30'),
  category: 'environment',
  capacity,
});

const volunteer = (id: string, name: string): Volunteer => ({ id, name, email: '', skills: [] });

const signUp = (volunteerId: string, eventId: string): SignUp => ({
  id: `${volunteerId}-${eventId}`,
  volunteerId,
  eventId,
  signedUpAt: '2026-11-01T00:00:00Z',
});

const future = event('e1', '2026-12-05T08:30');

describe('listInviteCandidates', () => {
  it('puts available people first, then invited, then signed up, each A to Z', () => {
    const invite: Message = buildInviteMessage(future, 'v2', 'm1', '', now);
    const result = listInviteCandidates(
      'e1',
      [
        volunteer('v1', 'Zoe'),
        volunteer('v2', 'Maya'),
        volunteer('v3', 'Adam'),
        volunteer('v4', 'Bo'),
      ],
      [signUp('v1', 'e1'), signUp('v4', 'other')],
      [invite],
    );
    expect(result.map((c) => `${c.volunteer.name} ${c.status}`)).toEqual([
      'Adam available',
      'Bo available',
      'Maya invited',
      'Zoe signed-up',
    ]);
  });
});

describe('buildInviteMessage', () => {
  it('uses the default text when there is no note', () => {
    const message = buildInviteMessage(future, 'v1', 'm1', '  ', now);
    expect(message.text).toBe(defaultInviteText(future));
    expect(message.text).toContain('Sat, Dec 5 at 8:30 AM');
    expect(message).toMatchObject({ eventId: 'e1', sender: 'organizer', read: true });
  });

  it('uses the personal note when there is one', () => {
    expect(buildInviteMessage(future, 'v1', 'm1', ' We need you! ', now).text).toBe('We need you!');
  });
});

describe('validateInviteRequest', () => {
  it('accepts a future event with someone picked', () => {
    expect(validateInviteRequest(future, ['v1'], '', now)).toEqual({ ok: true });
  });

  it('needs at least one volunteer', () => {
    const result = validateInviteRequest(future, [], '', now);
    expect(!result.ok && result.error).toMatch(/at least one/);
  });

  it('refuses events that already started', () => {
    const result = validateInviteRequest(event('old', '2026-11-20T08:30'), ['v1'], '', now);
    expect(!result.ok && result.error).toMatch(/already started/);
  });

  it('refuses a deleted event', () => {
    expect(validateInviteRequest(undefined, ['v1'], '', now).ok).toBe(false);
  });

  it('limits the note length', () => {
    const note = 'x'.repeat(MAX_INVITE_NOTE_LENGTH + 1);
    expect(validateInviteRequest(future, ['v1'], note, now).ok).toBe(false);
  });
});

describe('checkCanAccept', () => {
  it('allows someone new while there is room', () => {
    expect(checkCanAccept(future, 'v1', [], now)).toEqual({ ok: true });
  });

  it('spots someone who is already signed up', () => {
    expect(checkCanAccept(future, 'v1', [signUp('v1', 'e1')], now)).toEqual({
      ok: false,
      problem: 'already',
    });
  });

  it('refuses when the event is full', () => {
    const full = event('e1', '2026-12-05T08:30', 1);
    expect(checkCanAccept(full, 'v2', [signUp('v1', 'e1')], now)).toEqual({
      ok: false,
      problem: 'full',
    });
  });

  it('has no limit when capacity is not set', () => {
    const noLimit = event('e1', '2026-12-05T08:30', 0);
    expect(checkCanAccept(noLimit, 'v2', [signUp('v1', 'e1')], now)).toEqual({ ok: true });
  });

  it('refuses events that are over', () => {
    expect(checkCanAccept(event('old', '2026-11-20T08:30'), 'v1', [], now)).toEqual({
      ok: false,
      problem: 'past',
    });
  });
});

describe('upcomingEvents', () => {
  it('keeps only future events, soonest first', () => {
    const result = upcomingEvents(
      [event('later', '2026-12-20T08:30'), event('past', '2026-11-01T08:30'), future],
      now,
    );
    expect(result.map((e) => e.id)).toEqual(['e1', 'later']);
  });
});

describe('matchesVolunteerSearch', () => {
  const sam: Volunteer = {
    id: 'v1',
    name: 'Sam Lee',
    email: 'sam@example.com',
    skills: ['Cooking', 'First aid'],
  };

  it('matches name, email, or skills, ignoring capitals', () => {
    expect(matchesVolunteerSearch(sam, 'LEE', '')).toBe(true);
    expect(matchesVolunteerSearch(sam, 'example', '')).toBe(true);
    expect(matchesVolunteerSearch(sam, 'first', '')).toBe(true);
    expect(matchesVolunteerSearch(sam, 'jordan', '')).toBe(false);
  });

  it('needs every word to match', () => {
    expect(matchesVolunteerSearch(sam, 'sam cooking', '')).toBe(true);
    expect(matchesVolunteerSearch(sam, 'sam driving', '')).toBe(false);
  });

  it('filters by exact skill, ignoring capitals', () => {
    expect(matchesVolunteerSearch(sam, '', 'first AID')).toBe(true);
    expect(matchesVolunteerSearch(sam, '', 'First')).toBe(false);
  });
});

describe('matchingSkills', () => {
  it('lists the needed skills the volunteer has', () => {
    const sam = volunteer('v1', 'Sam');
    sam.skills = ['cooking', 'Driving'];
    const meal = { ...future, skills: ['Cooking', 'Event setup'] };
    expect(matchingSkills(sam, meal)).toEqual(['cooking']);
  });

  it('is empty when the event lists no skills', () => {
    expect(matchingSkills(volunteer('v1', 'Sam'), future)).toEqual([]);
  });
});
