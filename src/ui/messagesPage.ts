/**
 * The Messages page, laid out like a chat app's inbox: a list of
 * conversations on the left (newest first, with unread dots) and the open
 * conversation on the right, with a box to type in at the bottom.
 *
 * There's no server, so "sending" saves the message to this computer. It
 * works as the organization's log of what it has said to each volunteer.
 *
 * The + button next to the typing box opens a small menu (like Discord's)
 * with "Invite to an event". Invites show up in the chat as cards with the
 * event's details and a button to mark the volunteer as going once they say yes.
 */
import {
  buildConversationList,
  getConversation,
  searchConversations,
  validateMessage,
} from '../models/conversations';
import type { ConversationSummary } from '../models/conversations';
import { CATEGORY_LABELS } from '../models/eventValidation';
import {
  buildInviteMessage,
  checkCanAccept,
  listInviteCandidates,
  upcomingEvents,
} from '../models/invitations';
import type { Message, SignUp, Volunteer, VolunteerEvent } from '../models/types';
import type { AppStorage } from '../storage/database';
import { formatMessageTime, formatTimeRange } from '../utils/dates';
import { createId } from '../utils/ids';
import { describeFill } from '../utils/text';
import { setUpEventPicker } from './eventPickerDialog';
import { buildAvatar, element } from './volunteerCards';

/** The page elements the Messages page needs. */
export interface MessagesPageOptions {
  storage: AppStorage;
  /** The conversation list on the left. */
  list: HTMLElement;
  /** The search box above the list. */
  search: HTMLInputElement;
  /** Shown when no conversation is open. */
  emptyState: HTMLElement;
  /** Holds the open conversation (header, messages, and typing box). */
  chatView: HTMLElement;
  /** Top of the open conversation: who it's with. */
  chatHeader: HTMLElement;
  /** Where the message bubbles go. */
  thread: HTMLElement;
  /** The typing box form. */
  form: HTMLFormElement;
  /** The text box inside the form. */
  input: HTMLTextAreaElement;
  /** Where to show a problem with the message, like "Type a message first." */
  errorElement: HTMLElement;
  /** The + button next to the typing box. */
  plusButton: HTMLButtonElement;
  /** The little menu the + button opens. */
  plusMenu: HTMLElement;
  /** The "Invite to an event" pop-up and its parts. */
  pickerDialog: HTMLDialogElement;
  pickerSubtitle: HTMLElement;
  pickerList: HTMLElement;
  /** Called whenever the number of unread messages might have changed. */
  onUnreadChange: (count: number) => void;
  /** Called after a volunteer is marked as going, so other pages can update. */
  onSignUpAdded: () => void;
}

/** What the rest of the app can do with the Messages page. */
export interface MessagesPage {
  /** Loads the page, opening one volunteer's conversation if an ID is given. */
  show: (volunteerId?: string) => Promise<void>;
  /** Re-counts unread messages (for the menu badge) without drawing the page. */
  refreshUnread: () => Promise<void>;
}

/**
 * Turns a date into a label for the line between days in a chat, like
 * "Today", "Yesterday", or "Mon, Nov 30".
 *
 * @param date - Any time on that day.
 * @param now - The current time.
 * @returns The label.
 */
function dayLabel(date: Date, now: Date = new Date()): string {
  const label = formatMessageTime(date, now);
  // formatMessageTime gives a clock time for today, so swap that for "Today".
  if (date.toDateString() === now.toDateString()) {
    return 'Today';
  }
  if (label === 'Yesterday') {
    return label;
  }
  return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' });
}

/**
 * Sets up the Messages page.
 *
 * @param options - The page elements and storage.
 * @returns Functions for showing the page.
 */
export function setUpMessagesPage(options: MessagesPageOptions): MessagesPage {
  const { storage, list, search, emptyState, chatView, chatHeader, thread, form, input } = options;
  const { errorElement, onUnreadChange, plusButton, plusMenu } = options;

  // Which conversation is open, if any.
  let openId: string | undefined;
  // The latest data from storage, so typing in the search box doesn't have to reload it.
  let rows: ConversationSummary[] = [];
  let messages: Message[] = [];
  let events: VolunteerEvent[] = [];
  let signUps: SignUp[] = [];

  /** Reloads volunteers and messages from storage. */
  async function load(): Promise<void> {
    const [volunteers, allMessages, allEvents, allSignUps] = await Promise.all([
      storage.getAll('volunteers'),
      storage.getAll('messages'),
      storage.getAll('events'),
      storage.getAll('signUps'),
    ]);
    messages = allMessages;
    events = allEvents;
    signUps = allSignUps;
    rows = buildConversationList(volunteers, messages);
    onUnreadChange(rows.reduce((total, row) => total + row.unreadCount, 0));
  }

  /** Builds one row of the conversation list. */
  function buildRow(row: ConversationSummary): HTMLElement {
    const { volunteer, lastMessage, unreadCount } = row;
    const item = element('li', 'conversation-item');
    const button = element('button', 'conversation-button');
    button.type = 'button';
    if (volunteer.id === openId) {
      button.setAttribute('aria-current', 'true');
    }
    if (unreadCount > 0) {
      button.classList.add('is-unread');
    }
    button.addEventListener('click', () => void openConversation(volunteer.id));

    const text = element('div', 'conversation-text');
    text.append(element('p', 'conversation-name', volunteer.name));

    // Preview of the last message, like Instagram: "You: ..." if we sent it,
    // then when it was sent. The time sits in its own span so it never gets
    // cut off when a long preview is shortened with "...".
    const preview = element('p', 'conversation-preview');
    if (lastMessage) {
      const who = lastMessage.sender === 'organizer' ? 'You: ' : '';
      preview.append(
        element('span', 'preview-text', `${who}${lastMessage.text}`),
        element('span', 'preview-time', `· ${formatMessageTime(new Date(lastMessage.sentAt))}`),
      );
    } else {
      preview.append(element('span', 'preview-text', 'No messages yet. Say hi!'));
    }
    text.append(preview);

    button.append(buildAvatar(volunteer), text);
    if (unreadCount > 0) {
      const dot = element('span', 'unread-dot');
      // The dot is just a color, so screen readers get words instead.
      dot.setAttribute('aria-label', `${unreadCount} unread`);
      dot.setAttribute('role', 'img');
      button.append(dot);
    }

    item.append(button);
    return item;
  }

  /** Draws the conversation list, filtered by the search box. */
  function renderList(): void {
    const visible = searchConversations(rows, search.value);
    if (visible.length === 0) {
      // Different message for "nobody to talk to" versus "search found nobody".
      const message =
        rows.length === 0
          ? 'No volunteers yet. Add some on the Volunteers page.'
          : 'No one matches that search.';
      list.replaceChildren(element('li', 'conversation-empty', message));
      return;
    }
    list.replaceChildren(...visible.map(buildRow));
  }

  /** Builds the header of the open conversation. */
  function renderHeader(volunteer: Volunteer): void {
    const text = element('div', 'chat-header-text');
    text.append(
      element('p', 'chat-header-name', volunteer.name),
      element('p', 'chat-header-contact', volunteer.email),
    );
    chatHeader.replaceChildren(buildAvatar(volunteer, 'volunteer-avatar-small'), text);
  }

  /** Draws the message bubbles, with a label each time the day changes. */
  function renderThread(volunteerId: string): void {
    const conversation = getConversation(volunteerId, messages);
    if (conversation.length === 0) {
      thread.replaceChildren(
        element('p', 'chat-start', 'This is the start of your conversation. Send a message below.'),
      );
      return;
    }

    const pieces: HTMLElement[] = [];
    let lastDay = '';
    for (const message of conversation) {
      const sentAt = new Date(message.sentAt);
      const day = sentAt.toDateString();
      if (day !== lastDay) {
        pieces.push(element('p', 'chat-day', dayLabel(sentAt)));
        lastDay = day;
      }
      const mine = message.sender === 'organizer';
      const bubble = element(
        'div',
        `bubble ${mine ? 'bubble-mine' : 'bubble-theirs'}`,
        message.text,
      );
      // Hovering a bubble shows exactly when it was sent.
      bubble.title = sentAt.toLocaleString('en-US');
      pieces.push(bubble);
      if (message.eventId) {
        pieces.push(buildInviteCard(message.eventId, volunteerId));
      }
    }
    thread.replaceChildren(...pieces);
    // Jump to the newest message, like any chat app.
    thread.scrollTop = thread.scrollHeight;
  }

  /**
   * Builds the card that goes under an invite message: the event's details,
   * how full it is, and either a "Mark as going" button or where things stand.
   *
   * @param eventId - The event the invite is for.
   * @param volunteerId - Who was invited.
   * @returns The card.
   */
  function buildInviteCard(eventId: string, volunteerId: string): HTMLElement {
    const card = element('div', 'invite-card');
    const event = events.find((e) => e.id === eventId);
    if (!event) {
      card.append(element('p', 'invite-meta', 'This event was deleted.'));
      return card;
    }

    const taken = signUps.filter((s) => s.eventId === event.id).length;
    card.append(
      element('p', 'invite-label', 'Event invite'),
      element('p', 'invite-title', event.title),
      element('p', 'invite-meta', formatTimeRange(new Date(event.start), new Date(event.end))),
      element(
        'p',
        'invite-meta',
        [CATEGORY_LABELS[event.category], event.location].filter(Boolean).join(' · '),
      ),
      element('p', 'invite-meta', describeFill(taken, event.capacity)),
    );

    // The volunteer answers outside the app (by text, email, in person), so
    // the organizer clicks this once they say yes. It creates their sign-up.
    const check = checkCanAccept(event, volunteerId, signUps);
    if (check.ok) {
      const button = element('button', 'invite-accept', 'Mark as going');
      button.type = 'button';
      button.addEventListener('click', () => void acceptInvite(event, volunteerId));
      card.append(button);
    } else {
      const notes = {
        already: '✓ Signed up',
        full: 'This event is full',
        past: 'This event is over',
      } as const;
      card.append(element('p', `invite-state invite-state-${check.problem}`, notes[check.problem]));
    }
    return card;
  }

  /** Signs a volunteer up for an event after they accept an invite. */
  async function acceptInvite(event: VolunteerEvent, volunteerId: string): Promise<void> {
    // Check again with fresh data, in case something changed since the card was drawn.
    await load();
    if (!checkCanAccept(event, volunteerId, signUps).ok) {
      renderThread(volunteerId);
      return;
    }
    try {
      await storage.put('signUps', {
        id: createId(),
        volunteerId,
        eventId: event.id,
        signedUpAt: new Date().toISOString(),
      });
      await load();
      renderThread(volunteerId);
      options.onSignUpAdded();
    } catch (error) {
      console.error(error);
      errorElement.textContent = "Couldn't save the sign-up. Please try again.";
    }
  }

  /** Sends an invite for one event to whoever's chat is open. */
  async function sendInvite(event: VolunteerEvent): Promise<void> {
    if (!openId) {
      return;
    }
    try {
      await storage.put('messages', buildInviteMessage(event, openId, createId()));
      await load();
      renderList();
      renderThread(openId);
    } catch (error) {
      console.error(error);
      errorElement.textContent = "Couldn't send the invite. Please try again.";
    }
  }

  const picker = setUpEventPicker(
    options.pickerDialog,
    options.pickerSubtitle,
    options.pickerList,
    (event) => void sendInvite(event),
  );

  /** Whether the + menu is showing. */
  const isPlusMenuOpen = (): boolean => !plusMenu.hidden;

  /** Opens or closes the + menu. */
  function setPlusMenuOpen(open: boolean): void {
    plusMenu.hidden = !open;
    plusButton.setAttribute('aria-expanded', String(open));
    if (open) {
      plusMenu.querySelector<HTMLElement>('[role="menuitem"]')?.focus();
    }
  }

  plusButton.addEventListener('click', () => setPlusMenuOpen(!isPlusMenuOpen()));
  // Clicking anywhere else closes the menu.
  document.addEventListener('click', (event) => {
    const wrapper = plusMenu.parentElement;
    if (isPlusMenuOpen() && event.target instanceof Node && !wrapper?.contains(event.target)) {
      setPlusMenuOpen(false);
    }
  });
  plusMenu.addEventListener('keydown', (event) => {
    if (event.key === 'Escape') {
      setPlusMenuOpen(false);
      plusButton.focus();
    }
  });

  plusMenu.querySelector('[data-action="invite"]')?.addEventListener('click', () => {
    setPlusMenuOpen(false);
    const row = rows.find((r) => r.volunteer.id === openId);
    if (!row) {
      return;
    }
    // Show upcoming events, marking ones they're already invited to or signed up for.
    const pickable = upcomingEvents(events).map((event) => {
      const [candidate] = listInviteCandidates(event.id, [row.volunteer], signUps, messages);
      return { event, status: candidate?.status ?? 'available' };
    });
    picker.open(row.volunteer, pickable);
  });

  /** Opens one conversation and marks its messages as read. */
  async function openConversation(volunteerId: string): Promise<void> {
    const row = rows.find((r) => r.volunteer.id === volunteerId);
    if (!row) {
      return; // Unknown or deleted volunteer, so leave things as they are.
    }
    openId = volunteerId;
    // Keep the address in sync so a refresh reopens this chat. replaceState
    // doesn't add a back-button step for every chat clicked.
    history.replaceState(null, '', `#messages/${encodeURIComponent(volunteerId)}`);

    if (row.unreadCount > 0) {
      await storage.markConversationRead(volunteerId);
      await load();
    }

    emptyState.hidden = true;
    chatView.hidden = false;
    errorElement.textContent = '';
    renderHeader(row.volunteer);
    renderList();
    renderThread(volunteerId);
    input.focus();
  }

  /** Makes the typing box grow with its text, up to a limit set in CSS. */
  function resizeInput(): void {
    input.style.height = 'auto';
    input.style.height = `${input.scrollHeight}px`;
  }

  form.addEventListener('submit', async (event) => {
    event.preventDefault();
    if (!openId) {
      return;
    }
    const result = validateMessage(input.value);
    if (!result.ok) {
      errorElement.textContent = result.error;
      return;
    }

    try {
      await storage.put('messages', {
        id: createId(),
        volunteerId: openId,
        sender: 'organizer',
        text: result.text,
        sentAt: new Date().toISOString(),
        read: true,
      });
      input.value = '';
      resizeInput();
      errorElement.textContent = '';
      await load();
      renderList();
      renderThread(openId);
    } catch (error) {
      console.error(error);
      errorElement.textContent = "Couldn't send the message. Please try again.";
    }
  });

  // Enter sends, Shift+Enter makes a new line (the same as most chat apps).
  input.addEventListener('keydown', (event) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault();
      form.requestSubmit();
    }
  });
  input.addEventListener('input', () => {
    resizeInput();
    errorElement.textContent = '';
  });

  search.addEventListener('input', renderList);

  return {
    show: async (volunteerId) => {
      await load();
      // If the open conversation's volunteer was deleted, close it.
      if (openId && !rows.some((r) => r.volunteer.id === openId)) {
        openId = undefined;
      }
      const target = volunteerId ?? openId;
      if (target && rows.some((r) => r.volunteer.id === target)) {
        await openConversation(target);
      } else {
        openId = undefined;
        emptyState.hidden = false;
        chatView.hidden = true;
        renderList();
      }
    },
    refreshUnread: load,
  };
}
