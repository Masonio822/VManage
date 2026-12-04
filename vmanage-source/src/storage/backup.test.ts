import { describe, expect, it } from 'vitest';
import type { BackupData } from './backup';
import { BACKUP_FORMAT_VERSION, parseBackup, serializeBackup } from './backup';

/** A small but complete backup, with some text that's awkward for .ics on purpose. */
function sampleData(): BackupData {
  return {
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: '2026-12-02T20:00:00.000Z',
    volunteers: [
      {
        id: 'v1',
        name: 'Lee, Sam "Sammy"',
        email: 'sam@example.com',
        phone: '555-0100',
        skills: ['cooking', 'driving; long trips'],
      },
      // A volunteer who hasn't signed up for anything still has to come back.
      { id: 'v2', name: 'Jo', email: '', skills: [] },
    ],
    events: [
      {
        id: 'e1',
        title: 'Food Bank Sorting, Round 2',
        description: 'Bring gloves; water.\nWe start on time!\\',
        location: '123 Main St, Room B',
        start: '2026-12-05T09:00',
        end: '2026-12-05T12:30',
        category: 'food',
        capacity: 10,
        skills: ['Cooking', 'Lifting, carrying'],
        completedAt: '2026-12-05T13:00:00.000Z',
      },
      {
        id: 'e2',
        title: 'Tutoring 📚',
        description: 'x'.repeat(200),
        location: 'Library',
        start: '2026-12-08T15:30',
        end: '2026-12-08T17:00',
        category: 'education',
        capacity: 0,
      },
    ],
    signUps: [
      { id: 's1', volunteerId: 'v1', eventId: 'e1', signedUpAt: '2026-12-01T10:00:00.000Z' },
    ],
    hourLogs: [
      { id: 'h1', volunteerId: 'v1', eventId: 'e1', hours: 3.5, note: 'Stayed late, thanks!' },
      { id: 'h2', volunteerId: 'v1', eventId: 'e2', hours: 1.5 },
    ],
    messages: [
      {
        id: 'm1',
        volunteerId: 'v1',
        sender: 'organizer',
        text: 'Thanks, Sam! See you Saturday; bring gloves.\nParking is out back.',
        sentAt: '2026-12-01T15:00:00.000Z',
        read: true,
      },
    ],
  };
}

describe('serializeBackup', () => {
  it('writes a valid-looking calendar file with CRLF line breaks', () => {
    const text = serializeBackup(sampleData());
    expect(text.startsWith('BEGIN:VCALENDAR\r\nVERSION:2.0\r\n')).toBe(true);
    expect(text.endsWith('END:VCALENDAR\r\n')).toBe(true);
    expect(text.match(/BEGIN:VEVENT/g)).toHaveLength(2);
  });

  it('writes sign-ups as attendees so other calendar apps show them', () => {
    const text = serializeBackup(sampleData()).replace(/\r\n /g, '');
    expect(text).toContain('mailto:sam@example.com');
    expect(text).toMatch(/ATTENDEE;CN="Lee, Sam 'Sammy'"/);
  });

  it('keeps every line within 75 bytes', () => {
    const encoder = new TextEncoder();
    for (const line of serializeBackup(sampleData()).split('\r\n')) {
      expect(encoder.encode(line).length).toBeLessThanOrEqual(75);
    }
  });
});

describe('parseBackup', () => {
  it('gets back exactly what was exported', () => {
    const original = sampleData();
    const result = parseBackup(serializeBackup(original));
    expect(result.volunteers).toEqual(original.volunteers);
    expect(result.events).toEqual(original.events);
    expect(result.signUps).toEqual(original.signUps);
    expect(result.hourLogs).toEqual(original.hourLogs);
    expect(result.messages).toEqual(original.messages);
  });

  it('reads a plain .ics file from another calendar app', () => {
    // Roughly what Google Calendar exports: UTC times, a reminder block inside
    // the event, a whole-day event, and a folded line.
    const file = [
      'BEGIN:VCALENDAR',
      'PRODID:-//Google Inc//Google Calendar 70.9054//EN',
      'VERSION:2.0',
      'BEGIN:VEVENT',
      'DTSTART:20261210T140000Z',
      'DTEND:20261210T160000Z',
      'UID:abc123@google.com',
      'SUMMARY:Coat Drive',
      'DESCRIPTION:Collect winter coats for the shelter. Please bring',
      '  extras.',
      'CATEGORIES:Community',
      'BEGIN:VALARM',
      'ACTION:DISPLAY',
      'DESCRIPTION:This is a reminder and should be ignored',
      'END:VALARM',
      'END:VEVENT',
      'BEGIN:VEVENT',
      'DTSTART;VALUE=DATE:20261212',
      'UID:allday@google.com',
      'SUMMARY:Supply Pickup',
      'END:VEVENT',
      'END:VCALENDAR',
    ].join('\r\n');

    const result = parseBackup(file);
    expect(result.events).toHaveLength(2);

    const [coatDrive, pickup] = result.events;
    expect(coatDrive?.title).toBe('Coat Drive');
    expect(coatDrive?.description).toBe(
      'Collect winter coats for the shelter. Please bring extras.',
    );
    expect(coatDrive?.category).toBe('community');
    expect(coatDrive?.capacity).toBe(0);
    expect(pickup?.start).toBe('2026-12-12T00:00');
    // No end time given, so it gets one hour.
    expect(pickup?.end).toBe('2026-12-12T01:00');
    expect(result.volunteers).toEqual([]);
    expect(result.messages).toEqual([]);
  });

  it('rejects a file that is not a calendar', () => {
    expect(() => parseBackup('{"events": []}')).toThrow(/isn't a calendar/);
  });

  it('rejects a backup from a different format version', () => {
    const text = serializeBackup(sampleData()).replace(
      'X-VC-FORMAT-VERSION:1',
      'X-VC-FORMAT-VERSION:99',
    );
    expect(() => parseBackup(text)).toThrow(/different version/);
  });

  it('rejects a file that is cut off', () => {
    const text = serializeBackup(sampleData());
    expect(() => parseBackup(text.slice(0, text.indexOf('END:VEVENT')))).toThrow(/cut off/);
  });

  it('points at the first bad event', () => {
    const text =
      'BEGIN:VCALENDAR\r\nBEGIN:VEVENT\r\nSUMMARY:No dates\r\nEND:VEVENT\r\nEND:VCALENDAR';
    expect(() => parseBackup(text)).toThrow('Event #1');
  });

  it('rejects a broken volunteer line', () => {
    const text = serializeBackup(sampleData()).replace(/X-VC-VOLUNTEER:.*/, 'X-VC-VOLUNTEER:{oops');
    expect(() => parseBackup(text)).toThrow('Volunteer #1');
  });

  it('rejects negative hours', () => {
    const data = sampleData();
    data.hourLogs = [{ id: 'h1', volunteerId: 'v1', eventId: 'e1', hours: -2 }];
    expect(() => parseBackup(serializeBackup(data))).toThrow('Hour log #1');
  });
});
