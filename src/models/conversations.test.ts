import { describe, expect, it } from 'vitest';
import {
  MAX_MESSAGE_LENGTH,
  buildConversationList,
  getConversation,
  searchConversations,
  validateMessage,
} from './conversations';
import type { Message, Volunteer } from './types';

const volunteer = (id: string, name: string): Volunteer => ({ id, name, email: '', skills: [] });

const message = (
  id: string,
  volunteerId: string,
  sentAt: string,
  read = true,
  sender: Message['sender'] = 'volunteer',
): Message => ({ id, volunteerId, sender, text: id, sentAt, read });

const people = [volunteer('v1', 'Zoe'), volunteer('v2', 'Adam'), volunteer('v3', 'Maya')];

describe('buildConversationList', () => {
  it('puts the newest conversation first and people with no messages last, A to Z', () => {
    const rows = buildConversationList(people, [
      message('m1', 'v1', '2026-12-01T10:00:00Z'),
      message('m2', 'v3', '2026-12-02T10:00:00Z'),
    ]);
    expect(rows.map((r) => r.volunteer.name)).toEqual(['Maya', 'Zoe', 'Adam']);
  });

  it('keeps the latest message and counts unread ones', () => {
    const [row] = buildConversationList(
      [volunteer('v1', 'Zoe')],
      [
        message('old', 'v1', '2026-12-01T10:00:00Z', false),
        message('new', 'v1', '2026-12-02T10:00:00Z', false),
        message('seen', 'v1', '2026-11-30T10:00:00Z', true),
      ],
    );
    expect(row?.lastMessage?.id).toBe('new');
    expect(row?.unreadCount).toBe(2);
  });

  it('ignores messages for volunteers who are gone', () => {
    const rows = buildConversationList(people, [message('m1', 'deleted', '2026-12-01T10:00:00Z')]);
    expect(rows.every((r) => r.lastMessage === undefined)).toBe(true);
  });
});

describe('getConversation', () => {
  it('returns only that person, oldest first', () => {
    const result = getConversation('v1', [
      message('b', 'v1', '2026-12-02T10:00:00Z'),
      message('x', 'v2', '2026-12-01T10:00:00Z'),
      message('a', 'v1', '2026-12-01T10:00:00Z'),
    ]);
    expect(result.map((m) => m.id)).toEqual(['a', 'b']);
  });
});

describe('searchConversations', () => {
  const rows = buildConversationList(people, []);

  it('matches part of a name, ignoring capitals', () => {
    expect(searchConversations(rows, 'AY').map((r) => r.volunteer.name)).toEqual(['Maya']);
  });

  it('returns everyone for an empty search', () => {
    expect(searchConversations(rows, '  ')).toHaveLength(3);
  });
});

describe('validateMessage', () => {
  it('trims and accepts normal text', () => {
    expect(validateMessage('  See you Saturday!  ')).toEqual({
      ok: true,
      text: 'See you Saturday!',
    });
  });

  it('rejects an empty message', () => {
    expect(validateMessage('   \n ').ok).toBe(false);
  });

  it('rejects a message that is too long', () => {
    const result = validateMessage('x'.repeat(MAX_MESSAGE_LENGTH + 1));
    expect(!result.ok && result.error).toMatch(/up to/);
  });
});
