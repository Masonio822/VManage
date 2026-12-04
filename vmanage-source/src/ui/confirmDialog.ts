/**
 * An in-app "Are you sure?" pop-up, used instead of the browser's built-in
 * `confirm()` box. The built-in one looks different in every browser, can't be
 * styled, and freezes the whole page while it's open. This one matches the
 * rest of the app.
 *
 * The `<dialog>` lives in index.html. Its buttons sit in a `<form
 * method="dialog">`, which is a built-in browser trick: clicking either button
 * closes the dialog and sets `dialog.returnValue` to that button's `value`. So
 * all we have to do is wait for the dialog to close and check which button it
 * was. Pressing Escape closes it too, which counts as "no".
 */

/** What to ask. */
export interface ConfirmOptions {
  /** The question, like 'Delete "Park Cleanup"?' */
  title: string;
  /** More detail under the question, like what else gets deleted. */
  message: string;
  /** Label for the yes button, like "Delete". */
  confirmLabel: string;
  /** Makes the yes button red, for things that can't be undone. */
  danger?: boolean;
}

/**
 * Finds a piece of the confirm dialog, and complains if index.html is missing it.
 *
 * @param selector - CSS selector inside the dialog.
 * @param dialog - The confirm dialog.
 * @returns The element.
 */
function part<T extends HTMLElement>(dialog: HTMLDialogElement, selector: string): T {
  const found = dialog.querySelector<T>(selector);
  if (!found) {
    throw new Error(`The confirm dialog is missing ${selector}.`);
  }
  return found;
}

/**
 * Asks the user to confirm something, and waits for their answer.
 *
 * @example
 * ```ts
 * if (await confirmAction({ title: 'Delete this?', message: '...', confirmLabel: 'Delete', danger: true })) {
 *   // they said yes
 * }
 * ```
 *
 * @param options - What to ask and how the buttons should look.
 * @returns `true` if they clicked the confirm button, `false` otherwise.
 */
export function confirmAction(options: ConfirmOptions): Promise<boolean> {
  const dialog = document.getElementById('confirm-dialog');
  if (!(dialog instanceof HTMLDialogElement)) {
    throw new Error("Couldn't find #confirm-dialog in index.html.");
  }

  part(dialog, '[data-confirm-title]').textContent = options.title;
  part(dialog, '[data-confirm-message]').textContent = options.message;
  const yesButton = part<HTMLButtonElement>(dialog, 'button[value="confirm"]');
  yesButton.textContent = options.confirmLabel;
  yesButton.className = options.danger ? 'button-danger-solid' : 'button-primary';

  // Clear the answer from last time, so Escape doesn't count as an old "yes".
  dialog.returnValue = '';
  dialog.showModal();
  // Start on Cancel, so pressing Enter by habit doesn't delete anything.
  part<HTMLButtonElement>(dialog, 'button[value="cancel"]').focus();

  return new Promise((resolve) => {
    dialog.addEventListener('close', () => resolve(dialog.returnValue === 'confirm'), {
      once: true,
    });
  });
}
