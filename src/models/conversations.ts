/**
 * Logic for the Messages page: building the conversation list and checking
 * new messages. No DOM code here, so it's all easy to unit test.
 */
import type { Message, Volunteer } from './types';

/** Longest message we allow, so one message can't swamp the chat. */
export const MAX_MESSAGE_LENGTH = 1000;

/** One row in the conversation list on the left side of the Messages page. */
export interface ConversationSummary {
  volunteer: Volunteer;
  /** Their most recent message, or undefined if nobody has written yet. */
  lastMessage?: Message;
  /** How many of their messages the organizer hasn't read. */
  unreadCount: number;
}

/**
 * Builds the conversation list, the way Instagram does it: whoever has the
 * newest message is at the top. People nobody has messaged yet go at the
 * bottom in A to Z order, so you can still start a chat with them.
 *
 * @param volunteers - Everyone who could be messaged.
 * @param messages - Every message.
 * @returns One row per volunteer, newest conversation first.
 */
export function buildConversationList(
  volunteers: Volunteer[],
  messages: Message[],
): ConversationSummary[] {
  const rows = new Map<string, ConversationSummary>(
    volunteers.map((volunteer) => [volunteer.id, { volunteer, unreadCount: 0 }]),
  );

  for (const message of messages) {
    const row = rows.get(message.volunteerId);
    if (!row) {
      continue; // A message for someone who's been deleted.
    }
    if (!row.lastMessage || message.sentAt > row.lastMessage.sentAt) {
      row.lastMessage = message;
    }
    if (!message.read) {
      row.unreadCount += 1;
    }
  }

  return [...rows.values()].sort((a, b) => {
    // ISO timestamps sort correctly as plain text, so we can compare them directly.
    if (a.lastMessage && b.lastMessage) {
      return b.lastMessage.sentAt.localeCompare(a.lastMessage.sentAt);
    }
    if (a.lastMessage) return -1;
    if (b.lastMessage) return 1;
    return a.volunteer.name.localeCompare(b.volunteer.name);
  });
}

/**
 * Gets one conversation's messages, oldest first (the order a chat reads in).
 *
 * @param volunteerId - Whose conversation.
 * @param messages - Every message.
 * @returns Their messages in the order they were sent.
 */
export function getConversation(volunteerId: string, messages: Message[]): Message[] {
  return messages
    .filter((message) => message.volunteerId === volunteerId)
    .sort((a, b) => a.sentAt.localeCompare(b.sentAt));
}

/**
 * Filters the conversation list by a search box, matching names (ignoring
 * capital letters).
 *
 * @param rows - The full list.
 * @param query - What was typed in the search box.
 * @returns The rows whose name contains the search text.
 */
export function searchConversations(
  rows: ConversationSummary[],
  query: string,
): ConversationSummary[] {
  const text = query.trim().toLowerCase();
  if (text === '') {
    return rows;
  }
  return rows.filter((row) => row.volunteer.name.toLowerCase().includes(text));
}

/**
 * Checks a message before it's sent.
 *
 * @param text - What was typed.
 * @returns The cleaned-up text, or an error message for the user.
 */
export function validateMessage(
  text: string,
): { ok: true; text: string } | { ok: false; error: string } {
  const trimmed = text.trim();
  if (trimmed === '') {
    return { ok: false, error: 'Type a message first.' };
  }
  if (trimmed.length > MAX_MESSAGE_LENGTH) {
    return {
      ok: false,
      error: `Messages can be up to ${MAX_MESSAGE_LENGTH} characters. This one is ${trimmed.length}.`,
    };
  }
  return { ok: true, text: trimmed };
}
