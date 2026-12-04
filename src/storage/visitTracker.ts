/**
 * Remembers when the app was last opened, so the dashboard can point out
 * events that finished since then.
 *
 * This is one small timestamp that belongs to this browser rather than to the
 * organization's data, so it lives in localStorage instead of the IndexedDB
 * database (and isn't part of calendar export/import).
 */

/** The localStorage key it's saved under. */
const LAST_VISIT_KEY = 'vmanage-last-visit';

/**
 * Records this visit and returns when the previous one was.
 *
 * @param now - The time of this visit.
 * @returns The previous visit, or undefined if this is the first (or storage is blocked).
 */
export function recordVisit(now: Date = new Date()): Date | undefined {
  try {
    const saved = localStorage.getItem(LAST_VISIT_KEY);
    localStorage.setItem(LAST_VISIT_KEY, now.toISOString());
    const previous = saved ? new Date(saved) : undefined;
    return previous && !Number.isNaN(previous.getTime()) ? previous : undefined;
  } catch {
    // Some private browsing modes block localStorage. The dashboard still
    // works; it just can't tell what's new.
    return undefined;
  }
}
