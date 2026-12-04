/**
 * Writing and reading backup files.
 *
 * Backups are iCalendar (.ics) files, the standard calendar format. That means
 * a backup isn't just for this app: it can be opened in Google Calendar,
 * Outlook, or Apple Calendar, and .ics files from those apps can be imported
 * here.
 *
 * The .ics format only has a built-in spot for events, so here's where
 * everything else goes:
 *
 * - **Events** are normal `VEVENT` blocks (title, time, place, description,
 *   category). Capacity goes in a custom `X-VC-CAPACITY` line.
 * - **Sign-ups** are `ATTENDEE` lines on their event. Other calendar apps show
 *   these as the guest list. Extra parameters hold our IDs.
 * - **Hours** are custom `X-VC-HOURS` lines on their event.
 * - **Volunteers** are custom `X-VC-VOLUNTEER` lines at the top of the file,
 *   since a volunteer doesn't have to be signed up for anything.
 * - **Messages** are custom `X-VC-MESSAGE` lines at the top of the file too.
 *
 * The standard says apps must skip `X-` lines they don't understand, so the
 * extra data never breaks other calendar apps. The "VC" stands for Volunteer
 * Calendar, the app's first name. It stays the same so older files still open.
 *
 * A file the user picked can't be trusted (it might be from another program,
 * hand-edited, or cut off), so everything read in is checked before it gets
 * anywhere near the database.
 */
import type {
  EventCategory,
  HourLog,
  Message,
  SignUp,
  Volunteer,
  VolunteerEvent,
} from '../models/types';
import { toLocalIsoDateTime } from '../utils/dates';
import type { ContentLine } from '../utils/icalFormat';
import {
  CRLF,
  escapeText,
  foldLine,
  formatParam,
  fromICalDateTime,
  parseContentLine,
  toICalDateTime,
  toICalUtc,
  unescapeText,
  unfoldLines,
} from '../utils/icalFormat';

/**
 * Version of our backup layout. If we change how data is stored in the file,
 * bump this so old files can be recognized and converted.
 */
export const BACKUP_FORMAT_VERSION = 1;

/** Identifies this app as the one that wrote the file (required by the standard). */
const PRODUCT_ID = '-//VManage//FBLA Coding and Programming//EN';

/** Names of our custom lines, kept together so reading and writing always match. */
const PROP = {
  formatVersion: 'X-VC-FORMAT-VERSION',
  volunteer: 'X-VC-VOLUNTEER',
  capacity: 'X-VC-CAPACITY',
  skills: 'X-VC-SKILLS',
  completed: 'X-VC-COMPLETED',
  hours: 'X-VC-HOURS',
  message: 'X-VC-MESSAGE',
} as const;

/** Names of our custom parameters on `ATTENDEE` lines. */
const PARAM = {
  signUpId: 'X-VC-SIGNUP-ID',
  volunteerId: 'X-VC-VOLUNTEER-ID',
  signedUpAt: 'X-VC-SIGNED-UP-AT',
} as const;

/** Everything the app has saved, in one object. */
export interface BackupData {
  /** Which backup layout this uses. */
  formatVersion: number;
  /** When the backup was made, as an ISO string. */
  exportedAt: string;
  volunteers: Volunteer[];
  events: VolunteerEvent[];
  signUps: SignUp[];
  hourLogs: HourLog[];
  messages: Message[];
}

/* ------------------------------------------------------------------------- */
/* Checking records                                                          */
/* ------------------------------------------------------------------------- */

/** Every allowed event category. */
const CATEGORIES: readonly EventCategory[] = [
  'food',
  'environment',
  'education',
  'health',
  'community',
  'other',
];

/** A plain object, as opposed to an array, null, or a primitive. */
type PlainObject = Record<string, unknown>;

/** @returns Whether the value is a non-null, non-array object. */
function isObject(value: unknown): value is PlainObject {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** @returns Whether the value is a string with something in it. */
function isFilledString(value: unknown): value is string {
  return typeof value === 'string' && value.trim() !== '';
}

/** @returns Whether the value is a string that parses as a real date. */
function isDateString(value: unknown): value is string {
  return typeof value === 'string' && !Number.isNaN(Date.parse(value));
}

/** @returns Whether the value is a number that isn't negative (and isn't NaN). */
function isNonNegativeNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0;
}

/** Checks one volunteer. */
function isVolunteer(value: unknown): value is Volunteer {
  return (
    isObject(value) &&
    isFilledString(value.id) &&
    isFilledString(value.name) &&
    typeof value.email === 'string' &&
    (value.phone === undefined || typeof value.phone === 'string') &&
    Array.isArray(value.skills) &&
    value.skills.every((skill) => typeof skill === 'string')
  );
}

/** Checks one event. */
function isVolunteerEvent(value: unknown): value is VolunteerEvent {
  return (
    isObject(value) &&
    isFilledString(value.id) &&
    isFilledString(value.title) &&
    typeof value.description === 'string' &&
    typeof value.location === 'string' &&
    isDateString(value.start) &&
    isDateString(value.end) &&
    CATEGORIES.includes(value.category as EventCategory) &&
    isNonNegativeNumber(value.capacity) &&
    (value.completedAt === undefined || isDateString(value.completedAt)) &&
    (value.skills === undefined ||
      (Array.isArray(value.skills) && value.skills.every((s) => typeof s === 'string')))
  );
}

/** Checks one sign-up. */
function isSignUp(value: unknown): value is SignUp {
  return (
    isObject(value) &&
    isFilledString(value.id) &&
    isFilledString(value.volunteerId) &&
    isFilledString(value.eventId) &&
    isDateString(value.signedUpAt)
  );
}

/** Checks one hour log. */
function isHourLog(value: unknown): value is HourLog {
  return (
    isObject(value) &&
    isFilledString(value.id) &&
    isFilledString(value.volunteerId) &&
    isFilledString(value.eventId) &&
    isNonNegativeNumber(value.hours) &&
    (value.note === undefined || typeof value.note === 'string')
  );
}

/** Checks one message. */
function isMessage(value: unknown): value is Message {
  return (
    isObject(value) &&
    isFilledString(value.id) &&
    isFilledString(value.volunteerId) &&
    (value.sender === 'organizer' || value.sender === 'volunteer') &&
    isFilledString(value.text) &&
    isDateString(value.sentAt) &&
    typeof value.read === 'boolean' &&
    (value.eventId === undefined || isFilledString(value.eventId))
  );
}

/**
 * Checks that every item in a list passes a check. Throws an error that points
 * at the first bad item, so the user knows what's wrong with their file.
 *
 * @param list - The items read from the file.
 * @param check - The check each item has to pass.
 * @param label - A friendly name for one item, used in the error message.
 * @returns The same list, now known to be the right type.
 */
function checkList<T>(list: unknown[], check: (value: unknown) => value is T, label: string): T[] {
  const badIndex = list.findIndex((item) => !check(item));
  if (badIndex !== -1) {
    throw new Error(`${label} #${badIndex + 1} in the file is missing information or is invalid.`);
  }
  return list as T[];
}

/* ------------------------------------------------------------------------- */
/* Writing                                                                   */
/* ------------------------------------------------------------------------- */

/**
 * Builds the `ATTENDEE` line for one sign-up.
 *
 * @param signUp - The sign-up.
 * @param volunteer - The volunteer who signed up, if we still have them.
 * @returns The finished line, before folding.
 */
function attendeeLine(signUp: SignUp, volunteer: Volunteer | undefined): string {
  const params = [
    `CN=${formatParam(volunteer?.name ?? 'Unknown volunteer')}`,
    'ROLE=REQ-PARTICIPANT',
    'PARTSTAT=ACCEPTED',
    `${PARAM.signUpId}=${formatParam(signUp.id)}`,
    `${PARAM.volunteerId}=${formatParam(signUp.volunteerId)}`,
    `${PARAM.signedUpAt}=${formatParam(signUp.signedUpAt)}`,
  ];
  // The value has to be an address of some kind. Email is what other apps expect.
  const address = volunteer?.email
    ? `mailto:${volunteer.email}`
    : `urn:x-vc:volunteer:${signUp.volunteerId}`;
  return `ATTENDEE;${params.join(';')}:${address}`;
}

/**
 * Turns all the saved data into the text of an .ics file.
 *
 * Sign-ups and hour logs are written inside their event, so any whose event no
 * longer exists get left out. They wouldn't mean anything without it.
 *
 * @param data - Everything to back up.
 * @returns The file's contents.
 */
export function serializeBackup(data: BackupData): string {
  const stamp = toICalUtc(new Date(data.exportedAt));
  const volunteersById = new Map(data.volunteers.map((v) => [v.id, v]));

  const lines: string[] = [
    'BEGIN:VCALENDAR',
    'VERSION:2.0',
    `PRODID:${PRODUCT_ID}`,
    'CALSCALE:GREGORIAN',
    // Calendar apps use this as the name when the file is imported.
    'X-WR-CALNAME:VManage',
    `${PROP.formatVersion}:${BACKUP_FORMAT_VERSION}`,
  ];

  // Volunteers are stored as JSON, since there's no standard place for them.
  for (const volunteer of data.volunteers) {
    lines.push(`${PROP.volunteer}:${escapeText(JSON.stringify(volunteer))}`);
  }

  // Same for messages.
  for (const message of data.messages) {
    lines.push(`${PROP.message}:${escapeText(JSON.stringify(message))}`);
  }

  for (const event of data.events) {
    lines.push(
      'BEGIN:VEVENT',
      `UID:${escapeText(event.id)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART:${toICalDateTime(event.start)}`,
      `DTEND:${toICalDateTime(event.end)}`,
      `SUMMARY:${escapeText(event.title)}`,
      `DESCRIPTION:${escapeText(event.description)}`,
      `LOCATION:${escapeText(event.location)}`,
      `CATEGORIES:${escapeText(event.category)}`,
      `${PROP.capacity}:${event.capacity}`,
    );
    // Skills needed, as JSON (only if the event has the field at all).
    if (event.skills) {
      lines.push(`${PROP.skills}:${escapeText(JSON.stringify(event.skills))}`);
    }
    if (event.completedAt) {
      lines.push(`${PROP.completed}:${event.completedAt}`);
    }

    for (const signUp of data.signUps.filter((s) => s.eventId === event.id)) {
      lines.push(attendeeLine(signUp, volunteersById.get(signUp.volunteerId)));
    }

    for (const log of data.hourLogs.filter((h) => h.eventId === event.id)) {
      // The event ID is left out because it's already the event this sits in.
      const { id, volunteerId, hours, note } = log;
      lines.push(`${PROP.hours}:${escapeText(JSON.stringify({ id, volunteerId, hours, note }))}`);
    }

    lines.push('END:VEVENT');
  }

  lines.push('END:VCALENDAR');
  return lines.map(foldLine).join(CRLF) + CRLF;
}

/* ------------------------------------------------------------------------- */
/* Reading                                                                   */
/* ------------------------------------------------------------------------- */

/**
 * Reads a JSON value that was stored in one of our custom lines. If it's broken,
 * returns `null` so the record check afterward reports it with a clear message.
 *
 * @param value - The escaped value from the file.
 * @returns Whatever the JSON held, or `null`.
 */
function readJson(value: string): unknown {
  try {
    return JSON.parse(unescapeText(value)) as unknown;
  } catch {
    return null;
  }
}

/**
 * Picks our category from a `CATEGORIES` line. Files from other apps may list
 * several categories or ones we don't have, so we take the first one we know
 * and fall back to "other".
 *
 * @param line - The `CATEGORIES` line, if the event had one.
 * @returns One of our categories.
 */
function readCategory(line: ContentLine | undefined): EventCategory {
  const names = line ? unescapeText(line.value).split(',') : [];
  for (const name of names) {
    const match = CATEGORIES.find((c) => c === name.trim().toLowerCase());
    if (match) {
      return match;
    }
  }
  return 'other';
}

/** What we pull out of one `VEVENT` block. */
interface ReadEvent {
  /** The event itself. Checked later, so it's still `unknown` here. */
  event: unknown;
  signUps: unknown[];
  hourLogs: unknown[];
}

/**
 * Turns the lines of one `VEVENT` block into an event plus its sign-ups and
 * hour logs.
 *
 * Events from other calendar apps won't have our extra lines, so they get
 * sensible defaults: capacity 0 (not set yet), and no sign-ups. Their guests
 * are skipped because we wouldn't have volunteer records to match them to. For
 * repeating events, only the first time is brought in.
 *
 * @param lines - Every line inside the block.
 * @param position - Which event this is in the file, for a made-up ID if needed.
 * @returns What was read.
 */
function readEvent(lines: ContentLine[], position: number): ReadEvent {
  const first = (name: string): ContentLine | undefined => lines.find((l) => l.name === name);
  const text = (name: string): string => {
    const line = first(name);
    return line ? unescapeText(line.value) : '';
  };

  const id = text('UID') || `imported-event-${position}`;
  const start = fromICalDateTime(first('DTSTART')?.value ?? '');
  const endLine = first('DTEND');
  let end = endLine ? fromICalDateTime(endLine.value) : undefined;
  // No end time given, so assume it runs an hour.
  if (start && !endLine) {
    end = toLocalIsoDateTime(new Date(new Date(start).getTime() + 60 * 60 * 1000));
  }

  const capacityText = first(PROP.capacity)?.value;
  const event = {
    id,
    title: text('SUMMARY') || 'Untitled event',
    description: text('DESCRIPTION'),
    location: text('LOCATION'),
    start,
    end,
    category: readCategory(first('CATEGORIES')),
    capacity: capacityText === undefined ? 0 : Number(capacityText),
    // Only add skills if the file has them, so events without any stay that way.
    ...(first(PROP.skills) ? { skills: readJson(first(PROP.skills)?.value ?? '') } : {}),
    ...(first(PROP.completed) ? { completedAt: first(PROP.completed)?.value } : {}),
  };

  const signUps = lines
    .filter((l) => l.name === 'ATTENDEE' && l.params[PARAM.signUpId])
    .map((l) => ({
      id: l.params[PARAM.signUpId],
      volunteerId: l.params[PARAM.volunteerId],
      eventId: id,
      signedUpAt: l.params[PARAM.signedUpAt],
    }));

  const hourLogs = lines
    .filter((l) => l.name === PROP.hours)
    .map((l) => {
      const log = readJson(l.value);
      return isObject(log) ? { ...log, eventId: id } : log;
    });

  return { event, signUps, hourLogs };
}

/**
 * Reads the text of an .ics file and makes sure it's usable.
 *
 * Works with backups from this app and with plain calendar files from other
 * apps (those just bring in events).
 *
 * @param text - The contents of the file.
 * @returns The checked data.
 * @throws An `Error` with a user-friendly message if the file can't be used.
 */
export function parseBackup(text: string): BackupData {
  const rawLines = unfoldLines(text);
  if (rawLines[0]?.trim().toUpperCase() !== 'BEGIN:VCALENDAR') {
    throw new Error("That file isn't a calendar (.ics) file.");
  }

  const volunteers: unknown[] = [];
  const messages: unknown[] = [];
  const events: unknown[] = [];
  const signUps: unknown[] = [];
  const hourLogs: unknown[] = [];

  // Blocks can sit inside each other (like a reminder inside an event), so we
  // keep a stack of which blocks we're in and only read lines that belong
  // directly to the calendar or to an event.
  const blocks: string[] = [];
  let eventLines: ContentLine[] = [];

  for (const raw of rawLines) {
    const line = parseContentLine(raw);
    if (!line) {
      continue; // Skip anything that isn't a proper line rather than giving up.
    }
    const current = blocks[blocks.length - 1];

    if (line.name === 'BEGIN') {
      blocks.push(line.value.toUpperCase());
      if (line.value.toUpperCase() === 'VEVENT') {
        eventLines = [];
      }
    } else if (line.name === 'END') {
      if (blocks.pop() === 'VEVENT') {
        const read = readEvent(eventLines, events.length + 1);
        events.push(read.event);
        signUps.push(...read.signUps);
        hourLogs.push(...read.hourLogs);
      }
    } else if (current === 'VEVENT') {
      eventLines.push(line);
    } else if (current === 'VCALENDAR') {
      if (line.name === PROP.formatVersion && Number(line.value) !== BACKUP_FORMAT_VERSION) {
        throw new Error(
          "That backup was made by a different version of this app and can't be read.",
        );
      }
      if (line.name === PROP.volunteer) {
        volunteers.push(readJson(line.value));
      }
      if (line.name === PROP.message) {
        messages.push(readJson(line.value));
      }
    }
  }

  if (blocks.length > 0) {
    throw new Error('That calendar file is cut off or damaged. It never finishes.');
  }

  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    volunteers: checkList(volunteers, isVolunteer, 'Volunteer'),
    events: checkList(events, isVolunteerEvent, 'Event'),
    signUps: checkList(signUps, isSignUp, 'Sign-up'),
    hourLogs: checkList(hourLogs, isHourLog, 'Hour log'),
    messages: checkList(messages, isMessage, 'Message'),
  };
}
