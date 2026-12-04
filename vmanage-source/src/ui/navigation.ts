/**
 * The ☰ menu and switching between pages.
 *
 * Each page is a `<section data-page="...">` in index.html, and only one is
 * shown at a time. The current page is kept in the address bar after the `#`
 * (like `#volunteers`), so refreshing the browser keeps you on the same page
 * and the back button works the way people expect.
 *
 * A page can also take one extra piece after a slash, like
 * `#messages/volunteer-3` to open a specific conversation.
 */

/** Every page in the app. Add new ones here. */
export const PAGES = ['dashboard', 'calendar', 'volunteers', 'messages', 'reports'] as const;

/** The name of one page. */
export type PageName = (typeof PAGES)[number];

/** The page shown when the address doesn't name one. */
export const DEFAULT_PAGE: PageName = 'dashboard';

/** What the header says on each page. */
interface PageHeader {
  /** The big title at the top. */
  title: string;
  /** The smaller line under it. */
  tagline: string;
  /** What the browser tab says. */
  tabTitle: string;
}

/** The header text for every page. */
export const PAGE_HEADERS: Record<PageName, PageHeader> = {
  dashboard: {
    title: 'Dashboard',
    tagline: 'Your volunteer program at a glance.',
    tabTitle: 'VManage',
  },
  calendar: {
    title: 'Calendar',
    tagline: "Plan service events and keep track of who's helping.",
    tabTitle: 'Calendar · VManage',
  },
  volunteers: {
    title: 'Volunteers',
    tagline: "Everyone who helps out, and what they've done so far.",
    tabTitle: 'Volunteers · VManage',
  },
  messages: {
    title: 'Messages',
    tagline: 'Keep in touch with your volunteers.',
    tabTitle: 'Messages · VManage',
  },
  reports: {
    title: 'Leaderboard & Reports',
    tagline: 'See who is making a difference and where help is needed.',
    tabTitle: 'Reports · VManage',
  },
};

/**
 * Works out which page the address is pointing at.
 *
 * @param hash - `location.hash`, like "#volunteers" (or "" for none).
 * @returns The page to show. Unknown names fall back to the dashboard.
 */
export function pageFromHash(hash: string): PageName {
  const [name = ''] = hash.replace(/^#\/?/, '').split('/');
  return PAGES.find((page) => page === name.toLowerCase()) ?? DEFAULT_PAGE;
}

/**
 * Gets the extra piece after the page name, if there is one.
 *
 * @param hash - `location.hash`, like "#messages/volunteer-3".
 * @returns The extra piece ("volunteer-3"), or undefined if there isn't one.
 */
export function hashDetail(hash: string): string | undefined {
  const [, detail] = hash.replace(/^#\/?/, '').split('/');
  return detail ? decodeURIComponent(detail) : undefined;
}

/** What the navigation needs to be set up. */
export interface NavigationOptions {
  /** The ☰ button that opens the menu. */
  menuButton: HTMLButtonElement;
  /** The slide-out menu. */
  menu: HTMLElement;
  /** The dark layer behind the open menu. Clicking it closes the menu. */
  overlay: HTMLElement;
  /** The big title in the header. */
  titleElement: HTMLElement;
  /** The smaller line under the title. */
  taglineElement: HTMLElement;
  /** Called every time a page is shown, so it can load or resize itself. */
  onPageShown: (page: PageName, detail: string | undefined) => void;
}

/**
 * Hooks up the menu and shows whichever page the address points at.
 *
 * @param options - The menu elements and what to do when a page is shown.
 */
export function setUpNavigation(options: NavigationOptions): void {
  const { menuButton, menu, overlay, titleElement, taglineElement, onPageShown } = options;

  /** Opens or closes the menu. */
  function setMenuOpen(open: boolean): void {
    menu.classList.toggle('is-open', open);
    overlay.classList.toggle('is-open', open);
    menuButton.setAttribute('aria-expanded', String(open));
    // `inert` keeps the hidden menu's links out of the Tab order.
    menu.inert = !open;

    if (open) {
      // Put keyboard focus on the current page's link, so arrow-key and Tab
      // users start somewhere sensible.
      menu.querySelector<HTMLElement>('[aria-current="page"]')?.focus();
    }
  }

  /** Shows one page and hides the rest. */
  function showPage(page: PageName, detail?: string): void {
    for (const section of document.querySelectorAll<HTMLElement>('[data-page]')) {
      section.hidden = section.dataset.page !== page;
    }
    // Change the header to match the page.
    const header = PAGE_HEADERS[page];
    titleElement.textContent = header.title;
    taglineElement.textContent = header.tagline;
    document.title = header.tabTitle;

    // Some header buttons only make sense on one page (like "Add event").
    for (const element of document.querySelectorAll<HTMLElement>('[data-show-on]')) {
      element.hidden = element.dataset.showOn !== page;
    }
    // Highlight the current page in the menu.
    for (const link of menu.querySelectorAll<HTMLAnchorElement>('[data-page-link]')) {
      if (link.dataset.pageLink === page) {
        link.setAttribute('aria-current', 'page');
      } else {
        link.removeAttribute('aria-current');
      }
    }
    onPageShown(page, detail);
  }

  menuButton.addEventListener('click', () => setMenuOpen(!menu.classList.contains('is-open')));
  overlay.addEventListener('click', () => setMenuOpen(false));

  // Picking a page closes the menu. The address change below does the switching.
  menu.addEventListener('click', (event) => {
    if (event.target instanceof Element && event.target.closest('[data-page-link]')) {
      setMenuOpen(false);
    }
  });

  document.addEventListener('keydown', (event) => {
    if (event.key === 'Escape' && menu.classList.contains('is-open')) {
      setMenuOpen(false);
      menuButton.focus();
    }
  });

  const showFromAddress = (): void =>
    showPage(pageFromHash(location.hash), hashDetail(location.hash));
  window.addEventListener('hashchange', showFromAddress);

  setMenuOpen(false);
  showFromAddress();
}
