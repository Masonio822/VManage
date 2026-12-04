// fake-indexeddb gives Node an in-memory IndexedDB, so these tests can run
// without a browser. Importing "auto" sets it up as the global `indexedDB`.
import 'fake-indexeddb/auto';
import { afterEach, describe, expect, it } from 'vitest';
import type { SignUp, VolunteerEvent } from '../models/types';
import { AppStorage } from './database';

/** A plain example event the tests can tweak as needed. */
const event: VolunteerEvent = {
  id: 'e1',
  title: 'Park Cleanup',
  description: 'Pick up litter.',
  location: 'Riverside Park',
  start: '2026-12-05T09:00',
  end: '2026-12-05T12:00',
  category: 'environment',
  capacity: 10,
};

/** Builds a sign-up linking a volunteer to an event. */
const signUp = (id: string, volunteerId: string, eventId: string): SignUp => ({
  id,
  volunteerId,
  eventId,
  signedUpAt: '2026-12-01T10:00:00.000Z',
});

// Each test gets its own database name so they can't see each other's data.
let testCount = 0;
let storage: AppStorage | undefined;

/** Opens a fresh, empty (or seeded) database for one test. */
async function freshStorage(seedEvents: VolunteerEvent[] = []): Promise<AppStorage> {
  testCount += 1;
  storage = await AppStorage.open({ name: `test-db-${testCount}`, seed: { events: seedEvents } });
  return storage;
}

afterEach(() => {
  storage?.close();
  storage = undefined;
});

describe('AppStorage', () => {
  it('adds the seed events when the database is brand new', async () => {
    const db = await freshStorage([event]);
    expect(await db.getAll('events')).toEqual([event]);
  });

  it('does not add the seed events again on later opens', async () => {
    const first = await freshStorage([event]);
    await first.remove('events', 'e1');
    first.close();

    // Same name as before, so this reopens the existing database.
    const reopened = await AppStorage.open({
      name: `test-db-${testCount}`,
      seed: { events: [event] },
    });
    storage = reopened;
    expect(await reopened.getAll('events')).toEqual([]);
  });

  it('adds only the missing samples when upgrading from an older version', async () => {
    testCount += 1;
    const name = `test-db-${testCount}`;

    // Build a version 1 database by hand, holding one of the samples.
    await new Promise<void>((resolve, reject) => {
      const request = indexedDB.open(name, 1);
      request.onupgradeneeded = () => {
        const db = request.result;
        db.createObjectStore('volunteers', { keyPath: 'id' });
        db.createObjectStore('events', { keyPath: 'id' }).put({ ...event, title: 'Moved by user' });
        for (const store of ['signUps', 'hourLogs']) {
          const created = db.createObjectStore(store, { keyPath: 'id' });
          created.createIndex('volunteerId', 'volunteerId');
          created.createIndex('eventId', 'eventId');
        }
      };
      request.onsuccess = () => {
        request.result.close();
        resolve();
      };
      request.onerror = () => reject(request.error);
    });

    storage = await AppStorage.open({ name, seed: { events: [event, { ...event, id: 'e2' }] } });
    const events = await storage.getAll('events');
    // The user's copy of e1 is left alone, and the new e2 is added.
    expect(events.map((e) => `${e.id} ${e.title}`)).toEqual([
      'e1 Moved by user',
      'e2 Park Cleanup',
    ]);
  });

  it('saves a record and reads it back by ID', async () => {
    const db = await freshStorage();
    await db.put('events', event);
    expect(await db.get('events', 'e1')).toEqual(event);
  });

  it('replaces a record when one with the same ID is saved again', async () => {
    const db = await freshStorage();
    await db.put('events', event);
    await db.put('events', { ...event, title: 'Beach Cleanup' });

    const all = await db.getAll('events');
    expect(all).toHaveLength(1);
    expect(all[0]?.title).toBe('Beach Cleanup');
  });

  it('returns undefined for an ID that does not exist', async () => {
    const db = await freshStorage();
    expect(await db.get('volunteers', 'nobody')).toBeUndefined();
  });

  it('deletes a record', async () => {
    const db = await freshStorage();
    await db.put('events', event);
    await db.remove('events', 'e1');
    expect(await db.getAll('events')).toEqual([]);
  });

  it('finds sign-ups by event and by volunteer', async () => {
    const db = await freshStorage();
    await db.put('signUps', signUp('s1', 'v1', 'e1'));
    await db.put('signUps', signUp('s2', 'v2', 'e1'));
    await db.put('signUps', signUp('s3', 'v1', 'e2'));

    const forEvent = await db.getAllBy('signUps', 'eventId', 'e1');
    expect(forEvent.map((s) => s.id).sort()).toEqual(['s1', 's2']);

    const forVolunteer = await db.getAllBy('signUps', 'volunteerId', 'v1');
    expect(forVolunteer.map((s) => s.id).sort()).toEqual(['s1', 's3']);
  });

  it('deletes an event along with its sign-ups and hours, and nothing else', async () => {
    const db = await freshStorage();
    await db.put('events', event);
    await db.put('events', { ...event, id: 'e2' });
    await db.put('signUps', signUp('s1', 'v1', 'e1'));
    await db.put('signUps', signUp('s2', 'v2', 'e1'));
    await db.put('signUps', signUp('s3', 'v1', 'e2'));
    await db.put('hourLogs', { id: 'h1', volunteerId: 'v1', eventId: 'e1', hours: 2 });

    await db.deleteEvent('e1');

    expect((await db.getAll('events')).map((e) => e.id)).toEqual(['e2']);
    expect((await db.getAll('signUps')).map((s) => s.id)).toEqual(['s3']);
    expect(await db.getAll('hourLogs')).toEqual([]);
  });

  it('deletes a volunteer along with their sign-ups and hours, and nothing else', async () => {
    const db = await freshStorage();
    await db.put('volunteers', { id: 'v1', name: 'Sam', email: 's@x.org', skills: [] });
    await db.put('volunteers', { id: 'v2', name: 'Jo', email: 'j@x.org', skills: [] });
    await db.put('signUps', signUp('s1', 'v1', 'e1'));
    await db.put('signUps', signUp('s2', 'v2', 'e1'));
    await db.put('hourLogs', { id: 'h1', volunteerId: 'v1', eventId: 'e1', hours: 2 });
    await db.put('hourLogs', { id: 'h2', volunteerId: 'v2', eventId: 'e1', hours: 1 });

    await db.put('messages', {
      id: 'm1',
      volunteerId: 'v1',
      sender: 'volunteer',
      text: 'Hi!',
      sentAt: '2026-12-01T10:00:00Z',
      read: false,
    });

    await db.deleteVolunteer('v1');

    expect((await db.getAll('volunteers')).map((v) => v.id)).toEqual(['v2']);
    expect((await db.getAll('signUps')).map((s) => s.id)).toEqual(['s2']);
    expect((await db.getAll('hourLogs')).map((h) => h.id)).toEqual(['h2']);
    expect(await db.getAll('messages')).toEqual([]);
  });

  it('completes an event and replaces its hours', async () => {
    const db = await freshStorage();
    await db.put('events', event);
    await db.put('hourLogs', { id: 'old', volunteerId: 'v1', eventId: 'e1', hours: 9 });
    await db.put('hourLogs', { id: 'other', volunteerId: 'v1', eventId: 'e2', hours: 1 });

    let count = 0;
    const when = new Date('2026-12-05T13:00:00Z');
    await db.completeEvent(event, [{ volunteerId: 'v1', hours: 3 }], () => `new-${++count}`, when);

    expect((await db.get('events', 'e1'))?.completedAt).toBe(when.toISOString());
    const logs = await db.getAll('hourLogs');
    expect(logs.map((l) => `${l.id} ${l.eventId} ${l.hours}`).sort()).toEqual([
      'new-1 e1 3',
      'other e2 1',
    ]);
  });

  it('marks only that conversation as read', async () => {
    const db = await freshStorage();
    const base = { sender: 'volunteer' as const, text: 'Hi', sentAt: '2026-12-01T10:00:00Z' };
    await db.put('messages', { ...base, id: 'm1', volunteerId: 'v1', read: false });
    await db.put('messages', { ...base, id: 'm2', volunteerId: 'v2', read: false });

    await db.markConversationRead('v1');

    expect((await db.get('messages', 'm1'))?.read).toBe(true);
    expect((await db.get('messages', 'm2'))?.read).toBe(false);
  });

  it('exports everything and imports it into another database', async () => {
    const source = await freshStorage();
    await source.put('events', event);
    await source.put('volunteers', { id: 'v1', name: 'Sam', email: 'sam@example.com', skills: [] });
    await source.put('signUps', signUp('s1', 'v1', 'e1'));
    await source.put('hourLogs', { id: 'h1', volunteerId: 'v1', eventId: 'e1', hours: 3 });
    const backup = await source.exportData();
    source.close();

    // The target starts with a different event, which the import should wipe out.
    const target = await freshStorage([{ ...event, id: 'old' }]);
    await target.importData(backup);

    expect(await target.getAll('events')).toEqual([event]);
    expect(await target.getAll('volunteers')).toHaveLength(1);
    expect(await target.getAll('signUps')).toHaveLength(1);
    expect(await target.getAll('hourLogs')).toHaveLength(1);
  });
});
