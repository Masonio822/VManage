/**
 * The core data types for the app.
 *
 * These are *our* shapes for the data, not FullCalendar's. The calendar module
 * converts them into whatever FullCalendar wants, so the rest of the app never
 * has to care which calendar library we use.
 *
 * Dates are stored as ISO 8601 strings (like "2026-12-05T09:00") instead of
 * Date objects. Strings save cleanly to IndexedDB and JSON, which matters for
 * export/import later.
 */

/** Someone who volunteers with the organization. */
export interface Volunteer {
  /** Unique ID for this volunteer. */
  id: string;
  /** Full name, shown on rosters and sign-up lists. */
  name: string;
  /** Contact email. */
  email: string;
  /** Optional phone number. */
  phone?: string;
  /** Things this person is good at or interested in (e.g. "cooking", "tutoring"). */
  skills: string[];
}

/** The kinds of service activities an organization might run. */
export type EventCategory = 'food' | 'environment' | 'education' | 'health' | 'community' | 'other';

/** A community service activity that shows up on the calendar. */
export interface VolunteerEvent {
  /** Unique ID for this event. */
  id: string;
  /** Short name shown on the calendar, like "Food Bank Sorting". */
  title: string;
  /** Longer details about what volunteers will be doing. */
  description: string;
  /** Where it happens. */
  location: string;
  /** Start date and time, as an ISO string. */
  start: string;
  /** End date and time, as an ISO string. */
  end: string;
  /** What kind of activity this is. Used for color coding. */
  category: EventCategory;
  /**
   * How many volunteers are needed. Sign-ups past this number get blocked.
   * 0 means "not set yet" (no limit), which only happens for events imported
   * from another calendar app.
   */
  capacity: number;
  /**
   * Skills that would help at this event, like "Cooking" or "First aid".
   * Optional, because events made before this field existed don't have it.
   */
  skills?: string[];
  /**
   * When the organizer marked the event as done and logged everyone's hours,
   * as an ISO string. Missing until then.
   */
  completedAt?: string;
}

/** A record that a volunteer signed up for an event. */
export interface SignUp {
  /** Unique ID for this sign-up. */
  id: string;
  /** The volunteer who signed up. */
  volunteerId: string;
  /** The event they signed up for. */
  eventId: string;
  /** When they signed up, as an ISO string. */
  signedUpAt: string;
}

/** Service hours a volunteer logged for an event. */
export interface HourLog {
  /** Unique ID for this log entry. */
  id: string;
  /** Who did the work. */
  volunteerId: string;
  /** Which event the hours were for. */
  eventId: string;
  /** How many hours they put in. */
  hours: number;
  /** Optional note from whoever logged it. */
  note?: string;
}

/** Who wrote a message: the organization (the person using this app) or the volunteer. */
export type MessageSender = 'organizer' | 'volunteer';

/** One message in the conversation between the organization and a volunteer. */
export interface Message {
  /** Unique ID for this message. */
  id: string;
  /** Which volunteer the conversation is with. */
  volunteerId: string;
  /** Who wrote it. */
  sender: MessageSender;
  /** What it says. */
  text: string;
  /** When it was sent, as an ISO string. */
  sentAt: string;
  /** Whether the organizer has seen it yet. Messages they sent count as read. */
  read: boolean;
  /**
   * Set when the message is an invitation to an event. The chat shows it as a
   * card with the event's details instead of a plain bubble.
   */
  eventId?: string;
}
