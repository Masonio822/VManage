import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

/**
 * A Content Security Policy tells the browser what the page is allowed to
 * load. Ours only allows the app's own files, which blocks injected scripts.
 * FullCalendar adds its styles with <style> tags, so inline styles are
 * allowed, data: images cover the search box's little magnifying glass, and
 * data: fonts cover FullCalendar's built-in icon font.
 */
const CONTENT_SECURITY_POLICY = [
  "default-src 'self'",
  "script-src 'self'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  // FullCalendar's arrow icons come from a small font built into its CSS.
  "font-src 'self' data:",
].join('; ');

/**
 * Adds the Content Security Policy to the built page only. The dev server
 * needs extra things (like its live-reload connection), so it's left alone.
 */
function contentSecurityPolicy(): Plugin {
  return {
    name: 'content-security-policy',
    apply: 'build',
    transformIndexHtml: (html) =>
      html.replace(
        '<meta charset="UTF-8" />',
        `<meta charset="UTF-8" />\n    <meta http-equiv="Content-Security-Policy" content="${CONTENT_SECURITY_POLICY}" />`,
      ),
  };
}

/**
 * Vite settings for the dev server, the production build, and Vitest.
 *
 * `base: './'` keeps every asset path relative, so the built `dist` folder
 * works when opened from anywhere, including inside the Electron desktop app.
 */
export default defineConfig({
  base: './',
  plugins: [contentSecurityPolicy()],
  build: {
    outDir: 'dist',
  },
  server: {
    // Keep the dev server on the port everyone's used to. Fail instead of
    // quietly picking another one, so two copies never run at once.
    port: 5173,
    strictPort: true,
  },
  test: {
    // Our logic tests don't need a real browser, so plain Node is enough.
    environment: 'node',
    include: ['src/**/*.test.ts', 'scripts/**/*.test.ts'],
  },
});
