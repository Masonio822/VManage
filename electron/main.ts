/**
 * The Electron "main process": the small Node.js program that opens the
 * desktop window and loads the built app into it.
 *
 * The app itself doesn't change at all for desktop. It's the same HTML, CSS,
 * and JavaScript that `npm run build` puts in the dist folder, and its data
 * still lives in IndexedDB (Electron includes the same browser engine as Chrome).
 */
import { app, BrowserWindow, shell } from 'electron';
import { fileURLToPath } from 'node:url';

/** The built page. This file compiles to dist-electron/main.js, so it's one folder up. */
const PAGE = fileURLToPath(new URL('../dist/index.html', import.meta.url));

/**
 * Sends a link to the user's normal apps (their email program for mailto:,
 * their browser for web links) instead of opening it inside our window.
 * Only these kinds of links are allowed, so a bad link can't run something.
 *
 * @param url - The link that was clicked.
 */
function openOutside(url: string): void {
  if (/^(mailto:|tel:|https?:)/i.test(url)) {
    void shell.openExternal(url);
  }
}

/** Opens the main window. */
function createWindow(): void {
  const window = new BrowserWindow({
    width: 1280,
    height: 860,
    minWidth: 760,
    minHeight: 560,
    title: 'VManage',
    backgroundColor: '#f5f7fa',
    autoHideMenuBar: true,
    webPreferences: {
      // The page is a normal web page and doesn't need Node.js, so keep it
      // locked down the way Electron recommends.
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  // Links like mailto: would otherwise replace the app with a blank page.
  window.webContents.setWindowOpenHandler(({ url }) => {
    openOutside(url);
    return { action: 'deny' };
  });
  window.webContents.on('will-navigate', (event, url) => {
    // Moving between our own pages (#calendar, #volunteers, ...) is fine.
    if (!url.startsWith('file://')) {
      event.preventDefault();
      openOutside(url);
    }
  });

  void window.loadFile(PAGE);
}

void app.whenReady().then(() => {
  createWindow();
  // On macOS, clicking the dock icon with no windows open should open one.
  app.on('activate', () => {
    if (BrowserWindow.getAllWindows().length === 0) {
      createWindow();
    }
  });
});

// Quit when the window is closed (except on macOS, where apps usually stay open).
app.on('window-all-closed', () => {
  if (process.platform !== 'darwin') {
    app.quit();
  }
});
