/**
 * The Reports page: a volunteer leaderboard, headline totals, two charts
 * (hours by category and by month), and a list of upcoming events that still
 * need people.
 *
 * Everything can be narrowed down by date range and category, and the
 * leaderboard can rank by hours or by number of events. The charts are plain
 * HTML and CSS bars, so there's no chart library to load.
 */
import { CATEGORY_COLORS } from '../calendar/eventMapper';
import { CATEGORY_LABELS, EVENT_CATEGORIES } from '../models/eventValidation';
import type { LeaderboardMetric, RangePreset } from '../models/reports';
import {
  buildLeaderboard,
  eventsNeedingVolunteers,
  filterHourLogs,
  hoursByCategory,
  hoursByMonth,
  resolveDateRange,
  summarizeHours,
} from '../models/reports';
import type { EventCategory } from '../models/types';
import type { AppStorage } from '../storage/database';
import { formatTimeRange } from '../utils/dates';
import { pluralize } from '../utils/text';
import { buildAvatar, element, formatHours } from './volunteerCards';

/** The page elements the Reports page needs. */
export interface ReportsPageOptions {
  storage: AppStorage;
  rangeSelect: HTMLSelectElement;
  customRange: HTMLElement;
  fromInput: HTMLInputElement;
  toInput: HTMLInputElement;
  categorySelect: HTMLSelectElement;
  metricSelect: HTMLSelectElement;
  errorElement: HTMLElement;
  /** Line that says what the report covers, like "Last 30 days · All categories". */
  summaryLine: HTMLElement;
  tiles: HTMLElement;
  leaderboard: HTMLElement;
  categoryChart: HTMLElement;
  monthChart: HTMLElement;
  openEvents: HTMLElement;
}

/** Medals for the top three spots on the leaderboard. */
const MEDALS: Record<number, string> = { 1: '🥇', 2: '🥈', 3: '🥉' };

/**
 * Builds one headline number tile, like "42 total hours".
 *
 * @param value - The big number.
 * @param label - What it means.
 * @returns The tile.
 */
function buildTile(value: string, label: string): HTMLElement {
  const tile = element('div', 'report-tile');
  tile.append(element('p', 'report-tile-value', value), element('p', 'report-tile-label', label));
  return tile;
}

/**
 * Sets up the Reports page.
 *
 * @param options - The page elements and storage.
 * @returns A function that reloads and redraws the page.
 */
export function setUpReportsPage(options: ReportsPageOptions): { show: () => Promise<void> } {
  const { storage, rangeSelect, customRange, fromInput, toInput } = options;
  const { categorySelect, metricSelect, errorElement, summaryLine } = options;

  // Fill the category dropdown from the app's list of categories.
  categorySelect.append(
    ...EVENT_CATEGORIES.map((category) => new Option(CATEGORY_LABELS[category], category)),
  );

  /** Draws the leaderboard. */
  function renderLeaderboard(
    rows: ReturnType<typeof buildLeaderboard>,
    metric: LeaderboardMetric,
  ): void {
    if (rows.length === 0) {
      options.leaderboard.replaceChildren(
        element('li', 'report-empty', 'No hours logged for this date range and category.'),
      );
      return;
    }
    const best = Math.max(...rows.map((row) => row[metric]), 1);
    options.leaderboard.replaceChildren(
      ...rows.map((row) => {
        const item = element('li', 'leader-row');
        // Medal for the top three, the rank number for everyone else.
        const rank = element('span', 'leader-rank', MEDALS[row.rank] ?? String(row.rank));
        rank.setAttribute('aria-label', `Rank ${row.rank}`);

        const info = element('div', 'leader-info');
        info.append(element('p', 'leader-name', row.volunteer.name));
        // A thin bar showing how they compare with the leader.
        const bar = element('div', 'leader-bar');
        const fill = element('div', 'leader-bar-fill');
        fill.style.width = `${(row[metric] / best) * 100}%`;
        bar.append(fill);
        info.append(bar);

        const stats = element(
          'p',
          'leader-stats',
          `${formatHours(row.hours)} hrs · ${pluralize(row.events, 'event')}`,
        );
        item.append(rank, buildAvatar(row.volunteer, 'volunteer-avatar-small'), info, stats);
        return item;
      }),
    );
  }

  /** Draws the hours-by-category bar chart (horizontal bars). */
  function renderCategoryChart(data: ReturnType<typeof hoursByCategory>): void {
    const most = Math.max(...data.map((d) => d.hours), 1);
    options.categoryChart.replaceChildren(
      ...data.map(({ category, hours }) => {
        const row = element('div', 'bar-row');
        const track = element('div', 'bar-track');
        const fill = element('div', 'bar-fill');
        fill.style.width = `${(hours / most) * 100}%`;
        fill.style.backgroundColor = CATEGORY_COLORS[category];
        track.append(fill);
        row.append(
          element('span', 'bar-label', CATEGORY_LABELS[category]),
          track,
          element('span', 'bar-value', `${formatHours(hours)} hrs`),
        );
        return row;
      }),
    );
  }

  /** Draws the hours-by-month chart (vertical columns). */
  function renderMonthChart(data: ReturnType<typeof hoursByMonth>): void {
    if (data.length === 0) {
      options.monthChart.replaceChildren(element('p', 'report-empty', 'No hours to chart yet.'));
      return;
    }
    const most = Math.max(...data.map((d) => d.hours), 1);
    options.monthChart.replaceChildren(
      ...data.map(({ label, hours }) => {
        const column = element('div', 'column');
        const value = element('span', 'column-value', formatHours(hours));
        const track = element('div', 'column-track');
        const fill = element('div', 'column-fill');
        fill.style.height = `${(hours / most) * 100}%`;
        track.append(fill);
        column.append(value, track, element('span', 'column-label', label));
        column.title = `${label}: ${formatHours(hours)} hours`;
        return column;
      }),
    );
  }

  /** Draws the table of upcoming events that still need people. */
  function renderOpenEvents(rows: ReturnType<typeof eventsNeedingVolunteers>): void {
    if (rows.length === 0) {
      options.openEvents.replaceChildren(
        element('p', 'report-empty', 'No upcoming events need volunteers right now.'),
      );
      return;
    }
    const table = element('table', 'report-table');
    const head = element('thead', '');
    const headRow = element('tr', '');
    for (const title of ['Event', 'When', 'Filled', 'Spots left']) {
      const cell = element('th', '', title);
      cell.scope = 'col';
      headRow.append(cell);
    }
    head.append(headRow);

    const body = element('tbody', '');
    for (const { event, filled, spotsLeft } of rows) {
      const row = element('tr', '');
      row.append(
        element('td', 'report-event-name', event.title),
        element('td', '', formatTimeRange(new Date(event.start), new Date(event.end))),
        element('td', '', `${filled} of ${event.capacity}`),
        element('td', 'report-spots', String(spotsLeft)),
      );
      body.append(row);
    }
    table.append(head, body);
    options.openEvents.replaceChildren(table);
  }

  /** Reloads everything from storage and redraws the whole page. */
  async function render(): Promise<void> {
    customRange.hidden = rangeSelect.value !== 'custom';
    const result = resolveDateRange(
      rangeSelect.value as RangePreset,
      new Date(),
      fromInput.value,
      toInput.value,
    );
    if (!result.ok) {
      errorElement.textContent = result.error;
      return;
    }
    errorElement.textContent = '';

    const category = categorySelect.value as EventCategory | '';
    const metric = metricSelect.value as LeaderboardMetric;
    const [volunteers, events, signUps, hourLogs] = await Promise.all([
      storage.getAll('volunteers'),
      storage.getAll('events'),
      storage.getAll('signUps'),
      storage.getAll('hourLogs'),
    ]);
    const logs = filterHourLogs(hourLogs, events, result.range, category);
    const totals = summarizeHours(logs);
    const open = eventsNeedingVolunteers(events, signUps, category);

    // Say what this report covers, so a printed copy makes sense on its own.
    const rangeText = rangeSelect.selectedOptions[0]?.text ?? '';
    const customText =
      rangeSelect.value === 'custom'
        ? `${fromInput.value || 'the beginning'} to ${toInput.value || 'today'}`
        : rangeText;
    const categoryText = category ? CATEGORY_LABELS[category] : 'All categories';
    summaryLine.textContent = `Showing: ${customText} · ${categoryText} · Made ${new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}`;

    options.tiles.replaceChildren(
      buildTile(formatHours(totals.totalHours), 'Total hours'),
      buildTile(String(totals.volunteersServed), 'Volunteers who served'),
      buildTile(String(totals.eventsServed), 'Events with hours'),
      buildTile(formatHours(totals.averageHours), 'Avg hours per volunteer'),
      buildTile(String(open.reduce((sum, row) => sum + row.spotsLeft, 0)), 'Open spots coming up'),
    );
    renderLeaderboard(buildLeaderboard(volunteers, logs, metric), metric);
    renderCategoryChart(hoursByCategory(logs, events));
    renderMonthChart(hoursByMonth(logs, events));
    renderOpenEvents(open);
  }

  // Redraw whenever a filter changes.
  for (const control of [rangeSelect, fromInput, toInput, categorySelect, metricSelect]) {
    control.addEventListener('change', () => void render());
  }

  return { show: render };
}
