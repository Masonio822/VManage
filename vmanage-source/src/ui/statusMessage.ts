/**
 * A small message line for telling the user what just happened, like
 * "Backup saved" or "That file isn't a valid backup."
 */

/** Whether the message is good news or a problem. Changes its color. */
export type StatusKind = 'success' | 'error';

/** How long a message stays up before clearing itself, in milliseconds. */
const MESSAGE_DURATION_MS = 5000;

/** Timer for clearing the current message, so a new message can cancel it. */
let clearTimer: ReturnType<typeof setTimeout> | undefined;

/**
 * Shows a message in the status line, then clears it after a few seconds.
 *
 * The element has `role="status"` in index.html, so screen readers announce
 * the message too.
 *
 * @param element - The status line element.
 * @param text - What to say.
 * @param kind - Good news or a problem.
 */
export function showStatus(element: HTMLElement, text: string, kind: StatusKind): void {
  element.textContent = text;
  element.dataset.kind = kind;

  // If an older message was about to clear itself, don't let it wipe this one.
  clearTimeout(clearTimer);
  clearTimer = setTimeout(() => {
    element.textContent = '';
    delete element.dataset.kind;
  }, MESSAGE_DURATION_MS);
}
