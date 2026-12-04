# VManage

VManage is a volunteer management app for nonprofit organizations. It helps
an organization recruit, organize, and manage volunteers and community service
activities: plan events on a calendar, keep a roster of volunteers and their
skills, invite people to events, keep in touch with them, log their service
hours, and see reports on who is making a difference.

It was built for the 2026-2027 FBLA Coding & Programming event, whose topic is
"Serving the Community: Nonprofit Volunteer Management."

VManage runs entirely on one computer. It doesn't need a server, an account, or
an internet connection, and all data stays on the device.

## Contents

- [Features](#features)
- [Getting started](#getting-started)
- [How to use VManage](#how-to-use-vmanage)
- [How it meets the prompt](#how-it-meets-the-prompt)
- [Data and privacy](#data-and-privacy)
- [Accessibility](#accessibility)
- [Input validation](#input-validation)
- [Project structure](#project-structure)
- [Development](#development)
- [Libraries and tools](#libraries-and-tools)
- [AI disclosure](#ai-disclosure)
- [License](#license)

## Features

VManage has five pages. Switch between them with the menu button (the three
lines in the top-left corner).

### Dashboard

The page VManage opens on. It's one scrolling column of large panels:

- **Welcome banner** with headline numbers: volunteers, upcoming events, hours
  logged this month, and hours logged all time.
- **Events to wrap up.** Any event that has ended but hasn't been marked
  complete shows up here, with a "New since last visit" tag if it ended since
  the app was last opened. Each one has an hours box for every volunteer who
  signed up, prefilled with the length of the event. You can add people who
  came without signing up (including brand-new volunteers), then click
  **Mark complete & save hours**.
- **Upcoming events**, showing how full each one is. Clicking one opens it on
  the calendar.
- **New messages**, with the unread count and each unread conversation.

### Calendar

- Month, week, and list views, color-coded by category (food and hunger,
  environment, education, health, community, other).
- **Add events** with the **+ Add event** button, or by clicking a day (or
  dragging across times in Week view). Each event has a name, category,
  start and end, location, number of volunteers needed, skills needed, and a
  description.
- **Edit or delete** an event from the side panel that opens when you click it.
  Deleting also removes that event's sign-ups and logged hours.
- **Drag an event** to reschedule it.
- **Search bar** that filters events by name, place, details, or category as
  you type.
- **Request volunteers** for an upcoming event: pick volunteers from a
  checklist (with search, a skill filter, and Select all), add an optional
  personal note, and each person gets an invite in their Messages chat.
  Volunteers who have a skill the event needs are tagged "Good fit."
- **Export calendar** and **Import calendar** save and load everything as a
  standard `.ics` calendar file (see [Data and privacy](#data-and-privacy)).

### Volunteers

- A card for each volunteer with their initials, contact info, skills, hours
  logged, events signed up for, and upcoming events.
- **+ Add volunteer** to add someone new.
- Click a card to see their details and a collapsible list of every event
  they've signed up for or worked. From there you can **Message** them, **edit**
  them (pencil button), or **delete** them (red trash button).

### Messages

- An inbox like a chat app: conversations on the left (newest first, unread
  ones in bold with a blue dot, plus a search box) and the open conversation
  on the right.
- Press **Enter** to send and **Shift+Enter** for a new line.
- The **+** button next to the typing box opens a menu with **Invite to an
  event**, which sends an invite card for any upcoming event.
- Invite cards show the event's details and how full it is. When the
  volunteer says yes, click **Mark as going** to sign them up. It won't let you
  if the event is full, over, or they're already signed up.
- The menu shows a red badge with the number of unread messages.

VManage has no server, so "sending" a message saves it on this computer as the
organization's record of the conversation. It doesn't deliver anything to the
volunteer.

### Leaderboard & Reports

- **Filters** for the date range (all time, this month, last 30 or 90 days,
  this year, or a custom range), category, and whether the leaderboard ranks
  by hours or by number of events.
- **Summary tiles**: total hours, volunteers who served, events with hours,
  average hours per volunteer, and open spots at upcoming events.
- **Leaderboard** with medals for the top three, shared ranks for ties, and a
  bar comparing each person with the leader.
- **Hours by category** and **hours by month** charts.
- **Upcoming events that need volunteers**, emptiest first.
- **Print report** prints only the report, labeled with the filters it used.

### Sample data

The first time VManage opens, it fills itself with sample events, volunteers,
sign-ups, hours, and conversations so every page has something to show. The
dates are relative to the current day, so the samples always land around the
current month. Edit or delete them freely.

## Getting started

### Option 1: Run the desktop app (Windows)

The `releases` folder contains `VManage-0.1.0-portable.exe`, a single program
that needs no installation. Double-click it to start. See
[releases/INSTALL.md](releases/INSTALL.md) for details, including what to do
about the Windows SmartScreen warning.

If the `.exe` isn't there (it's too large to keep in git), build it with
`npm run release` (see [Development](#development)).

### Sharing the download on your network

To let other computers on the same Wi-Fi or school network download VManage,
run:

```
npm run serve:releases
```

It prints two addresses, like `http://192.168.1.20:8080` for other devices
and `http://localhost:8080` for this computer. The page lists everything in
the `releases` folder, the source code as a zip, and a **Download all**
button that zips it all together. It only listens on this computer's private
network address, turns away anything from outside the local network, and
needs no extra packages. Use `npm run serve:releases -- --port 9000` to pick
another port, and press Ctrl+C to stop it. The first time, Windows may ask
whether Node.js can use the network. Allow it on **private** networks only.

### Option 2: Run it from the source code

You need [Node.js](https://nodejs.org/) 22 or newer.

```
npm install
npm run dev
```

Then open <http://localhost:5173> in a browser.

## How to use VManage

A typical flow for an organizer:

1. **Add volunteers.** Go to **Volunteers** and click **+ Add volunteer**.
   Enter their name, email, an optional phone number, and their skills
   separated by commas (for example, `Cooking, Driving, Spanish`).
2. **Plan an event.** Go to **Calendar** and click a day, or click
   **+ Add event**. Fill in the details, including how many volunteers you need
   and which skills would help.
3. **Recruit.** Click the event, then **Request volunteers**. Use the skill
   filter or look for the "Good fit" tag, tick the people you want, and click
   **Send invites**. You can also invite one person from their chat with the
   **+** menu.
4. **Track replies.** When a volunteer says yes, open their chat in
   **Messages** and click **Mark as going** on the invite card.
5. **Log hours after the event.** The **Dashboard** lists the event under
   **Events to wrap up**. Check each person's hours, add anyone who came
   without signing up, and click **Mark complete & save hours**.
6. **See the results.** Open **Leaderboard & Reports** to see top volunteers,
   hours by category and month, and which upcoming events still need people.
   Use **Print report** for a paper copy.
7. **Back up.** On the Calendar page, click **Export calendar** to save
   everything to an `.ics` file.

## How it meets the prompt

The prompt asks for a program that helps nonprofits "recruit, organize, and
manage volunteers and community service activities."

| Prompt need                    | Where VManage covers it                                            |
| ------------------------------ | ------------------------------------------------------------------ |
| Recruit volunteers             | Request volunteers, invite cards, skill filter and "Good fit" tags |
| Organize service activities    | Calendar with categories, capacity, skills needed, drag to move    |
| Manage volunteers              | Volunteer cards, details, edit, delete, Messages                   |
| Maintain records               | Hours logged per event, event history per volunteer, `.ics` backup |
| Monitor participation          | Dashboard, sign-up counts, Leaderboard & Reports                   |
| Support volunteers and leaders | Messages for volunteers, reports and wrap-up for leaders           |

## Data and privacy

- All data is saved in the browser's built-in IndexedDB database on this
  computer. In the desktop app, that's in `%APPDATA%\VManage`. Nothing is sent
  anywhere.
- **Export calendar** saves everything to an iCalendar (`.ics`) file. Events
  are standard calendar events and sign-ups are listed as the event's guests,
  so the file also opens in Google Calendar, Outlook, and Apple Calendar.
  Volunteers, hours, messages, and capacity are stored in extra `X-VC-` lines
  that other calendar apps are required to ignore, so nothing is lost when the
  file comes back into VManage.
- **Import calendar** replaces what's saved with a file's contents, after
  asking first. It also accepts `.ics` files from other calendar apps (those
  bring in events only).
- The desktop app's page has a Content Security Policy that only allows its
  own files, and links like email addresses open in the computer's own apps.

## Accessibility

- Everything works with the keyboard. Pop-ups trap focus while open and close
  with **Escape**, and the menu closes with **Escape** too.
- Buttons and inputs have visible focus outlines.
- Icon-only buttons (menu, edit, delete, close, +) have text labels for screen
  readers.
- Status messages and errors are announced to screen readers.
- Unread markers and charts always come with text, not just color.
- Animations are turned off for people who have asked their computer for
  reduced motion.
- Volunteer cards and chats are real buttons, so they work with any input.

## Input validation

Every form checks both the format and the meaning of what's entered, and shows
a clear message next to the field that needs fixing:

- **Events:** a name is required (up to 80 characters), the end must be after
  the start, volunteers needed must be a whole number of 1 or more, and up to 8
  skills.
- **Volunteers:** a name is required, the email must look like an email and
  can't already belong to someone else, the phone number (optional) must have
  a believable number of digits, and up to 8 skills.
- **Messages:** can't be empty or longer than 1,000 characters.
- **Invites:** need at least one person, only for events that haven't started,
  and won't sign someone up for a full or finished event.
- **Hours:** must be a number from 0 up to the length of the event.
- **Report dates:** the "From" date must be on or before the "To" date.
- **Imported files:** checked record by record. A bad file is rejected with a
  message saying what's wrong, and nothing already saved is changed.

## Project structure

```
FBLA/
├── index.html              The page and all its pop-ups
├── electron/main.ts        The desktop app's window (Electron)
├── scripts/releaseServer.ts  Local-network releases page with Download all
├── src/
│   ├── main.ts             Starting point: connects all the pieces
│   ├── styles.css          All styles, including print styles
│   ├── models/             Data types and the app's logic (validation,
│   │                       searching, invites, reports, wrap-up)
│   ├── storage/            The only code that reads and writes saved data,
│   │                       plus .ics export/import and sample data
│   ├── calendar/           FullCalendar setup and event mapping
│   ├── ui/                 Each page and pop-up
│   └── utils/              Small shared helpers (dates, text, IDs, .ics format)
├── releases/               The desktop app and install instructions
├── STACK.md                Why each technology was chosen
└── LICENSE                 MIT License
```

The code is split so the logic in `src/models` has no page code in it. That
makes it easy to unit test, and every model has a matching `.test.ts` file.

See [STACK.md](STACK.md) for why the app uses TypeScript, Vite, FullCalendar,
IndexedDB, and Electron.

## Development

| Command           | What it does                                           |
| ----------------- | ------------------------------------------------------ |
| `npm install`     | Download the project's packages (once)                 |
| `npm run dev`     | Start the dev server at <http://localhost:5173>        |
| `npm test`        | Run the unit tests                                     |
| `npm run lint`    | Check the code with ESLint                             |
| `npm run format`  | Format the code with Prettier                          |
| `npm run build`   | Type-check and build the web version into `dist/`      |
| `npm run desktop` | Build and open the desktop app                         |
| `npm run release` | Build the portable Windows `.exe` into `build-output/` |

## Libraries and tools

VManage uses these open-source libraries and tools. All of them are used under
their own licenses, and none of their code was copied into this project's
source files.

| Name                                                            | Used for                                                    | License    |
| --------------------------------------------------------------- | ----------------------------------------------------------- | ---------- |
| [FullCalendar](https://fullcalendar.io/) 6                      | The calendar (core, day grid, time grid, list, interaction) | MIT        |
| [Electron](https://www.electronjs.org/) 45                      | The Windows desktop app                                     | MIT        |
| [electron-builder](https://www.electron.build/) 26              | Packaging the portable `.exe`                               | MIT        |
| [TypeScript](https://www.typescriptlang.org/) 6                 | The programming language                                    | Apache-2.0 |
| [Vite](https://vite.dev/) 8                                     | Dev server and build                                        | MIT        |
| [Vitest](https://vitest.dev/) 5                                 | Unit tests                                                  | MIT        |
| [fake-indexeddb](https://github.com/dumbmatter/fakeIndexedDB) 6 | Testing storage without a browser                           | Apache-2.0 |
| [ESLint](https://eslint.org/) 10 and typescript-eslint 8        | Code checks                                                 | MIT        |
| [Prettier](https://prettier.io/) 3                              | Code formatting                                             | MIT        |

The `.ics` file format follows the iCalendar standard,
[RFC 5545](https://www.rfc-editor.org/rfc/rfc5545). Sample names, emails, and
places in the app are made up.

## AI disclosure

FBLA does not ban AI tools, but it requires that their use be credited and
cited. This project was built with the help of AI, as described here.

**Tool used:** Claude Opus 5.5, a large language model made by Anthropic,
through Claude Code (Anthropic's coding assistant), in December 2026.

**How it was used:**

- The competitor decided what VManage should do and how it should look. Each
  feature, page, and change was requested and approved by the competitor
  before it was built.
- The AI wrote most of the code, code comments, unit tests, and documentation
  (including this README) to match those requests, following the project's
  rules for readable code and detailed comments.
- The AI also helped research FBLA's rules on AI use and ran checks such as
  the test suite, linting, and clicking through the app to find bugs.
- The competitor reviewed and tested the app throughout, asked for changes,
  and is responsible for the final project and for explaining how it works.

**Citation:**

Anthropic. (2026). _Claude Opus 5.5_ [Large language model]. Used through
Claude Code. https://www.anthropic.com/claude

## License

VManage is released under the [MIT License](LICENSE).
