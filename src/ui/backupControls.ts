/**
 * The "Export calendar" and "Import calendar" buttons.
 *
 * Exporting saves everything to an .ics calendar file the user can keep, move
 * to another computer, or open in Google Calendar, Outlook, or Apple Calendar.
 * Importing loads one of those files back in (or any other .ics file),
 * replacing what's currently saved.
 */
import { parseBackup, serializeBackup } from '../storage/backup';
import type { AppStorage } from '../storage/database';
import { toLocalIsoDate } from '../utils/dates';
import { pluralize } from '../utils/text';
import { confirmAction } from './confirmDialog';
import { showStatus } from './statusMessage';

/** The page elements and hooks the backup buttons need. */
export interface BackupControlsOptions {
  /** Where saved data comes from and goes to. */
  storage: AppStorage;
  /** The "Export calendar" button. */
  exportButton: HTMLButtonElement;
  /** The "Import calendar" button. */
  importButton: HTMLButtonElement;
  /** A hidden file picker that the import button opens. */
  fileInput: HTMLInputElement;
  /** Where to show success and error messages. */
  statusElement: HTMLElement;
  /** Called after an import, so the rest of the page can reload its data. */
  onImported: () => Promise<void>;
}

/**
 * Hands the user a file to download, without needing a server.
 *
 * We put the text in a Blob, give it a temporary URL, and click an invisible
 * link to that URL. The browser treats it like any other download.
 *
 * @param fileName - What the downloaded file should be called.
 * @param text - The file's contents.
 */
function downloadTextFile(fileName: string, text: string): void {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/calendar' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  link.click();
  // The click has already started the download, so the URL can be freed.
  URL.revokeObjectURL(url);
}

/**
 * Hooks up the export and import buttons.
 *
 * @param options - The elements to use and what to do after an import.
 */
export function setUpBackupControls(options: BackupControlsOptions): void {
  const { storage, exportButton, importButton, fileInput, statusElement, onImported } = options;

  exportButton.addEventListener('click', async () => {
    try {
      const data = await storage.exportData();
      downloadTextFile(`vmanage-${toLocalIsoDate(new Date())}.ics`, serializeBackup(data));
      showStatus(statusElement, 'Calendar exported.', 'success');
    } catch (error) {
      console.error(error);
      showStatus(statusElement, "Couldn't export the calendar. Please try again.", 'error');
    }
  });

  // The real file picker is hidden because it can't be styled. Our nicer
  // button just opens it.
  importButton.addEventListener('click', () => fileInput.click());

  fileInput.addEventListener('change', async () => {
    const file = fileInput.files?.[0];
    // Reset the picker so choosing the same file again still fires "change".
    fileInput.value = '';
    if (!file) {
      return;
    }

    try {
      const data = parseBackup(await file.text());

      // Importing wipes what's there now, so make sure that's really what they want.
      const confirmed = await confirmAction({
        title: 'Replace everything with this file?',
        message:
          `Everything saved now will be replaced. The file has ` +
          `${pluralize(data.events.length, 'event')}, ` +
          `${pluralize(data.volunteers.length, 'volunteer')}, ` +
          `${pluralize(data.signUps.length, 'sign-up')}, and ` +
          `${pluralize(data.hourLogs.length, 'hour log')}.`,
        confirmLabel: 'Replace and import',
        danger: true,
      });
      if (!confirmed) {
        return;
      }

      await storage.importData(data);
      await onImported();
      showStatus(statusElement, 'Calendar imported.', 'success');
    } catch (error) {
      // parseBackup's errors are already written for the user, so show them as is.
      const message = error instanceof Error ? error.message : "Couldn't import that file.";
      showStatus(statusElement, message, 'error');
    }
  });
}
