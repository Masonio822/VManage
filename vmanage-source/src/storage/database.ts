/**
 * The one place in the app that reads and writes saved data.
 *
 * Everything is kept in the browser's IndexedDB database, so it sticks around
 * after the page is closed and works with no internet connection. No other file
 * talks to IndexedDB directly. If we ever want to save data somewhere else (say,
 * a file on disk inside Electron), this is the only file that has to change.
 *
 * IndexedDB's built-in API is based on callbacks and events, which gets messy
 * fast. This module wraps it in promises so the rest of the app can just use
 * `await`.
 */
import type { HourLog, Message, SignUp, Volunteer, VolunteerEvent } from '../models/types';
import type { BackupData } from './backup';
import { BACKUP_FORMAT_VERSION } from './backup';

/** Name of the database in the browser. */
export const DB_NAME = 'volunteer-calendar';

/**
 * Version of the database layout. Bump this whenever a store or index is added,
 * and add the change to `upgradeDatabase` so existing users get it too.
 */
export const DB_VERSION = 9;

/**
 * Links each store name to the kind of record it holds. This is what lets
 * `storage.getAll('events')` come back typed as `VolunteerEvent[]` instead of
 * a list of who-knows-what.
 */
export interface StoreRecords {
  volunteers: Volunteer;
  events: VolunteerEvent;
  signUps: SignUp;
  hourLogs: HourLog;
  messages: Message;
}

/**
 * Starter records to save when the database is first made (or upgraded), so
 * the app has something to show. Any store can be left out.
 */
export type SeedData = { [S in StoreName]?: StoreRecords[S][] };

/** The names of every store (think of each one as a table). */
export type StoreName = keyof StoreRecords;

/** Every store, in one list, for the times we need to loop over all of them. */
export const STORE_NAMES: StoreName[] = ['volunteers', 'events', 'signUps', 'hourLogs', 'messages'];

/** Stores that link a volunteer to an event, so they can be looked up by either. */
export type LinkStoreName = 'signUps' | 'hourLogs';

/** The fields we can search link stores by. */
export type LinkIndex = 'volunteerId' | 'eventId';

/**
 * Turns a single IndexedDB request into a promise.
 *
 * @param request - The request to wait on.
 * @returns A promise for the request's result.
 */
function requestToPromise<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error('IndexedDB request failed.'));
  });
}

/**
 * Waits for a whole transaction to finish. A write isn't actually saved until
 * its transaction completes, so we wait on this instead of the single request.
 *
 * @param transaction - The transaction to wait on.
 * @returns A promise that resolves once everything in the transaction is saved.
 */
function transactionDone(transaction: IDBTransaction): Promise<void> {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = () => resolve();
    transaction.onerror = () => reject(transaction.error ?? new Error('Save failed.'));
    transaction.onabort = () => reject(transaction.error ?? new Error('Save was cancelled.'));
  });
}

/**
 * Saves each seed record whose ID isn't already in the store. Records that are
 * already there (maybe edited by the user) are left alone.
 *
 * @param transaction - The upgrade transaction.
 * @param store - Which store to fill.
 * @param records - The seed records for that store.
 */
function addMissing<S extends StoreName>(
  transaction: IDBTransaction,
  store: S,
  records: StoreRecords[S][] = [],
): void {
  const objectStore = transaction.objectStore(store);
  const request = objectStore.getAllKeys();
  request.onsuccess = () => {
    const existing = new Set(request.result);
    for (const record of records) {
      if (!existing.has(record.id)) {
        objectStore.put(record);
      }
    }
  };
}

/**
 * Builds or updates the database layout. The browser calls this only when the
 * database is brand new or when `DB_VERSION` goes up.
 *
 * Each version's step runs once. That's why the sample data steps don't bring
 * back samples the user deleted later: they never run again.
 *
 * @param db - The database being set up.
 * @param oldVersion - The version the user had before (0 if they had none).
 * @param transaction - The setup transaction, used to add the sample data.
 * @param seed - Sample records to add.
 */
function upgradeDatabase(
  db: IDBDatabase,
  oldVersion: number,
  transaction: IDBTransaction,
  seed: SeedData,
): void {
  // Version 1: the original four stores. Every record is looked up by its `id`.
  if (oldVersion < 1) {
    db.createObjectStore('volunteers', { keyPath: 'id' });
    db.createObjectStore('events', { keyPath: 'id' });

    // Sign-ups and hour logs get indexes so we can quickly answer questions
    // like "who signed up for this event?" or "what has this volunteer done?"
    for (const name of ['signUps', 'hourLogs'] as const) {
      const store = db.createObjectStore(name, { keyPath: 'id' });
      store.createIndex('volunteerId', 'volunteerId');
      store.createIndex('eventId', 'eventId');
    }
  }

  // Version 3: more sample events. A database made by an older version
  // already has the first few, so it only gets the ones it's missing.
  // (Version 2 was a development build that only existed for a few minutes,
  // so it gets this step too.)
  if (oldVersion < 3) {
    addMissing(transaction, 'events', seed.events);
  }

  // Version 5: sample volunteers, with a few sign-ups and logged hours, for
  // the Volunteers page. (Version 4 was another few-minute development build,
  // so it gets this step too.)
  if (oldVersion < 5) {
    addMissing(transaction, 'volunteers', seed.volunteers);
    addMissing(transaction, 'signUps', seed.signUps);
    addMissing(transaction, 'hourLogs', seed.hourLogs);
  }
  // Version 6: messages between the organization and each volunteer, looked
  // up by volunteer, plus a few sample conversations.
  if (oldVersion < 6) {
    db.createObjectStore('messages', { keyPath: 'id' }).createIndex('volunteerId', 'volunteerId');
    addMissing(transaction, 'messages', seed.messages);
  }
  // Version 7: events got an optional "skills needed" list. Sample events
  // saved before then get their skills filled in. Events people made
  // themselves are left alone.
  if (oldVersion < 7) {
    const events = transaction.objectStore('events');
    for (const sample of seed.events ?? []) {
      const request = events.get(sample.id);
      request.onsuccess = () => {
        const saved = request.result as VolunteerEvent | undefined;
        if (saved && saved.skills === undefined) {
          events.put({ ...saved, skills: sample.skills });
        }
      };
    }
  }
  // Version 8: more past sample events, with sign-ups and logged hours, so
  // the Reports page has some history to show.
  if (oldVersion < 8) {
    addMissing(transaction, 'events', seed.events);
    addMissing(transaction, 'signUps', seed.signUps);
    addMissing(transaction, 'hourLogs', seed.hourLogs);
  }
  // Version 9: events can be marked complete. Past sample events that already
  // have hours get marked complete, so only the newest one is left for the
  // dashboard to ask about.
  if (oldVersion < 9) {
    const events = transaction.objectStore('events');
    for (const sample of seed.events ?? []) {
      if (!sample.completedAt) {
        continue;
      }
      const request = events.get(sample.id);
      request.onsuccess = () => {
        const saved = request.result as VolunteerEvent | undefined;
        if (saved && !saved.completedAt) {
          events.put({ ...saved, completedAt: sample.completedAt });
        }
      };
    }
  }
  // Future layout changes go here as `if (oldVersion < 10) { ... }` and so on.
}

/**
 * The app's saved data. Get one with `AppStorage.open()`.
 *
 * @example
 * ```ts
 * const storage = await AppStorage.open();
 * const events = await storage.getAll('events');
 * await storage.put('volunteers', { id: 'v1', name: 'Sam', email: 'sam@example.com', skills: [] });
 * ```
 */
export class AppStorage {
  /** The open IndexedDB connection. */
  private readonly db: IDBDatabase;

  /**
   * Use `AppStorage.open()` instead. Opening a database is asynchronous, and a
   * constructor can't wait on anything.
   *
   * @param db - An already open database connection.
   */
  private constructor(db: IDBDatabase) {
    this.db = db;
    // If the app is open in another tab that needs to upgrade the database,
    // let go of it so that tab isn't stuck waiting on this one.
    this.db.onversionchange = () => this.db.close();
  }

  /**
   * Opens (or creates) the database.
   *
   * @param options.name - Database name. Tests pass their own so they don't share data.
   * @param options.seed - Sample records to add when the database is new or upgraded.
   * @returns The ready-to-use storage.
   */
  static async open(options: { name?: string; seed?: SeedData } = {}): Promise<AppStorage> {
    const { name = DB_NAME, seed = {} } = options;
    const request = indexedDB.open(name, DB_VERSION);

    request.onupgradeneeded = (event) => {
      // During an upgrade, `request.transaction` is always set, but the types
      // don't know that, so we check anyway.
      if (request.transaction) {
        upgradeDatabase(request.result, event.oldVersion, request.transaction, seed);
      }
    };

    const db = await requestToPromise(request);
    return new AppStorage(db);
  }

  /**
   * Gets every record in a store.
   *
   * @param store - Which store to read.
   * @returns All of its records.
   */
  async getAll<S extends StoreName>(store: S): Promise<StoreRecords[S][]> {
    const transaction = this.db.transaction(store, 'readonly');
    return requestToPromise(transaction.objectStore(store).getAll());
  }

  /**
   * Gets one record by its ID.
   *
   * @param store - Which store to look in.
   * @param id - The record's ID.
   * @returns The record, or `undefined` if there isn't one with that ID.
   */
  async get<S extends StoreName>(store: S, id: string): Promise<StoreRecords[S] | undefined> {
    const transaction = this.db.transaction(store, 'readonly');
    return requestToPromise(transaction.objectStore(store).get(id));
  }

  /**
   * Gets every sign-up or hour log for one volunteer or one event.
   *
   * @param store - `'signUps'` or `'hourLogs'`.
   * @param index - Whether to search by `'volunteerId'` or `'eventId'`.
   * @param id - The volunteer's or event's ID.
   * @returns The matching records.
   */
  async getAllBy<S extends LinkStoreName>(
    store: S,
    index: LinkIndex,
    id: string,
  ): Promise<StoreRecords[S][]> {
    const transaction = this.db.transaction(store, 'readonly');
    return requestToPromise(transaction.objectStore(store).index(index).getAll(id));
  }

  /**
   * Saves a record. If one with the same ID already exists, it gets replaced,
   * so this works for both adding and editing.
   *
   * @param store - Which store to save into.
   * @param record - The record to save.
   */
  async put<S extends StoreName>(store: S, record: StoreRecords[S]): Promise<void> {
    const transaction = this.db.transaction(store, 'readwrite');
    transaction.objectStore(store).put(record);
    await transactionDone(transaction);
  }

  /**
   * Deletes a record by its ID. Deleting something that isn't there is fine and
   * just does nothing.
   *
   * @param store - Which store to delete from.
   * @param id - The record's ID.
   */
  async remove(store: StoreName, id: string): Promise<void> {
    const transaction = this.db.transaction(store, 'readwrite');
    transaction.objectStore(store).delete(id);
    await transactionDone(transaction);
  }

  /**
   * Deletes an event along with every sign-up and hour log for it. Without
   * this, those records would be left pointing at an event that's gone.
   *
   * @param eventId - The event to delete.
   */
  async deleteEvent(eventId: string): Promise<void> {
    await this.deleteWithLinks('events', 'eventId', eventId);
  }

  /**
   * Deletes a volunteer along with all of their sign-ups, hour logs, and messages.
   *
   * @param volunteerId - The volunteer to delete.
   */
  async deleteVolunteer(volunteerId: string): Promise<void> {
    await this.deleteWithLinks('volunteers', 'volunteerId', volunteerId);
  }

  /**
   * Wraps up an event: marks it complete and replaces its logged hours with
   * the ones given. All in one transaction, so it either all saves or none of it.
   *
   * @param event - The event that happened.
   * @param hours - Hours for each volunteer who came. Anyone left out gets no hours.
   * @param makeId - Makes IDs for the new hour logs.
   * @param now - When it was marked complete.
   */
  async completeEvent(
    event: VolunteerEvent,
    hours: { volunteerId: string; hours: number }[],
    makeId: () => string,
    now: Date = new Date(),
  ): Promise<void> {
    const transaction = this.db.transaction(['events', 'hourLogs'], 'readwrite');
    const logs = transaction.objectStore('hourLogs');

    // Clear out any hours already logged for this event, then add the new ones.
    const request = logs.index('eventId').openCursor(event.id);
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        cursor.delete();
        cursor.continue();
        return;
      }
      // The cursor is done, so every old log is gone. Now save the new ones.
      for (const entry of hours) {
        logs.put({ id: makeId(), eventId: event.id, ...entry });
      }
    };
    transaction.objectStore('events').put({ ...event, completedAt: now.toISOString() });

    await transactionDone(transaction);
  }

  /**
   * Marks every message from one volunteer as read, for when the organizer
   * opens that conversation.
   *
   * @param volunteerId - Whose conversation was opened.
   */
  async markConversationRead(volunteerId: string): Promise<void> {
    const transaction = this.db.transaction('messages', 'readwrite');
    const request = transaction
      .objectStore('messages')
      .index('volunteerId')
      .openCursor(volunteerId);
    request.onsuccess = () => {
      const cursor = request.result;
      if (cursor) {
        const message = cursor.value as Message;
        if (!message.read) {
          cursor.update({ ...message, read: true });
        }
        cursor.continue();
      }
    };
    await transactionDone(transaction);
  }

  /**
   * Deletes one record plus every sign-up and hour log (and, for volunteers,
   * every message) that points at it.
   *
   * It's all one transaction, so either everything is deleted or nothing is.
   *
   * @param store - Where the main record lives ('events' or 'volunteers').
   * @param index - Which field in the sign-ups and hour logs points at it.
   * @param id - The main record's ID.
   */
  private async deleteWithLinks(
    store: 'events' | 'volunteers',
    index: LinkIndex,
    id: string,
  ): Promise<void> {
    // Volunteers also have messages. Events don't.
    const linkStores =
      store === 'volunteers'
        ? (['signUps', 'hourLogs', 'messages'] as const)
        : (['signUps', 'hourLogs'] as const);
    const transaction = this.db.transaction([store, ...linkStores], 'readwrite');
    transaction.objectStore(store).delete(id);

    for (const linkStore of linkStores) {
      // Walk through every linked record with a cursor and delete each one.
      const request = transaction.objectStore(linkStore).index(index).openCursor(id);
      request.onsuccess = () => {
        const cursor = request.result;
        if (cursor) {
          cursor.delete();
          cursor.continue();
        }
      };
    }

    await transactionDone(transaction);
  }

  /**
   * Copies everything that's saved into one plain object, ready to be turned
   * into a JSON backup file.
   *
   * @returns All saved data plus when it was exported.
   */
  async exportData(): Promise<BackupData> {
    // One read transaction across every store, so the snapshot is consistent.
    const transaction = this.db.transaction(STORE_NAMES, 'readonly');
    const read = <S extends StoreName>(store: S): Promise<StoreRecords[S][]> =>
      requestToPromise(transaction.objectStore(store).getAll());

    const [volunteers, events, signUps, hourLogs, messages] = await Promise.all([
      read('volunteers'),
      read('events'),
      read('signUps'),
      read('hourLogs'),
      read('messages'),
    ]);

    return {
      formatVersion: BACKUP_FORMAT_VERSION,
      exportedAt: new Date().toISOString(),
      volunteers,
      events,
      signUps,
      hourLogs,
      messages,
    };
  }

  /**
   * Replaces everything that's saved with the data from a backup.
   *
   * It all happens in one transaction. If anything goes wrong partway through,
   * nothing changes, so a bad import can't leave the app half-wiped.
   *
   * @param data - The backup to load. Check it with `parseBackup` first.
   */
  async importData(data: BackupData): Promise<void> {
    const transaction = this.db.transaction(STORE_NAMES, 'readwrite');

    for (const store of STORE_NAMES) {
      const objectStore = transaction.objectStore(store);
      objectStore.clear();
      for (const record of data[store]) {
        objectStore.put(record);
      }
    }

    await transactionDone(transaction);
  }

  /** Closes the database connection. Mostly useful for tests. */
  close(): void {
    this.db.close();
  }
}
