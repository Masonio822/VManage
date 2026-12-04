/**
 * Makes a new unique ID for a record, like "3f6c1d2e-8b4a-4c1e-9f0a-2d7b5e6c9a10".
 *
 * `crypto.randomUUID()` is built into every modern browser (and Node), and the
 * chance of two IDs ever matching is so small it isn't worth worrying about.
 *
 * @returns A new random ID.
 */
export function createId(): string {
  return crypto.randomUUID();
}
