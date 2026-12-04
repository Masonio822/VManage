import type {
  EventCategory,
  HourLog,
  Message,
  MessageSender,
  SignUp,
  Volunteer,
  VolunteerEvent,
} from '../models/types';
import type { SeedData } from './database';
import { addDays, toLocalIsoDate } from '../utils/dates';

/**
 * One sample event, written compactly. `day` is how many days from today it
 * happens (negative means in the past), and times are 24-hour "HH:mm".
 */
interface SampleEvent {
  title: string;
  description: string;
  location: string;
  category: EventCategory;
  capacity: number;
  day: number;
  startTime: string;
  endTime: string;
  /** Skills that would help at this event. */
  skills: string[];
  /** For events that run past midnight or over several days. Defaults to `day`. */
  endDay?: number;
}

/**
 * The sample events, roughly in date order. They're spread over about two
 * months (a little in the past, mostly ahead) with a mix of categories, days of
 * the week, and times, so every calendar view has something to show.
 *
 * The first four were the original samples. Their IDs (sample-1 to sample-4)
 * have to stay the same so people who already have them don't get doubles.
 */
const SAMPLES: SampleEvent[] = [
  {
    title: 'Food Bank Sorting',
    skills: ['Organizing', 'Heavy lifting'],
    description: 'Sort and pack donated food for families in need.',
    location: 'Community Food Bank',
    category: 'food',
    capacity: 12,
    day: 1,
    startTime: '09:00',
    endTime: '12:00',
  },
  {
    title: 'Park Cleanup',
    skills: ['Gardening', 'Heavy lifting'],
    description: 'Pick up litter and clear trails. Gloves and bags provided.',
    location: 'Riverside Park',
    category: 'environment',
    capacity: 20,
    day: 4,
    startTime: '08:30',
    endTime: '11:30',
  },
  {
    title: 'After-School Tutoring',
    skills: ['Tutoring', 'Math'],
    description: 'Help elementary students with reading and math homework.',
    location: 'Public Library, Room B',
    category: 'education',
    capacity: 6,
    day: 6,
    startTime: '15:30',
    endTime: '17:00',
  },
  {
    title: 'Blood Drive Check-In',
    skills: ['First aid', 'Organizing'],
    description: 'Greet donors, hand out forms, and keep the line moving.',
    location: 'Town Hall',
    category: 'health',
    capacity: 4,
    day: 9,
    startTime: '10:00',
    endTime: '14:00',
  },
  {
    title: 'Coat Drive Collection',
    skills: ['Organizing', 'Driving'],
    description: 'Collect, sort, and hang donated winter coats for the shelter.',
    location: 'Lincoln High School Gym',
    category: 'community',
    capacity: 10,
    day: -12,
    startTime: '10:00',
    endTime: '13:00',
  },
  {
    title: 'Senior Center Game Night',
    skills: [],
    description: 'Play cards and board games with residents. Snacks provided.',
    location: 'Maple Grove Senior Center',
    category: 'community',
    capacity: 8,
    day: -5,
    startTime: '18:00',
    endTime: '20:00',
  },
  {
    title: 'Holiday Meal Prep',
    skills: ['Cooking', 'Event setup'],
    description: 'Chop, cook, and pack holiday meals for local families.',
    location: "St. Mark's Community Kitchen",
    category: 'food',
    capacity: 15,
    day: 13,
    startTime: '08:00',
    endTime: '12:00',
  },
  {
    title: 'Toy Drive Gift Wrapping',
    skills: ['Art', 'Organizing'],
    description: 'Wrap donated toys so every kid has something to open.',
    location: 'Rec Center, Hall A',
    category: 'community',
    capacity: 12,
    day: 16,
    startTime: '13:00',
    endTime: '16:00',
  },
  {
    title: 'Animal Shelter Dog Walking',
    skills: ['Animal care'],
    description: 'Walk and socialize shelter dogs. Short training at the start.',
    location: 'County Animal Shelter',
    category: 'other',
    capacity: 6,
    day: 20,
    startTime: '09:00',
    endTime: '11:00',
  },
  {
    title: 'Tree Planting Day',
    skills: ['Gardening', 'Heavy lifting'],
    description: 'Plant native trees along the creek. Wear clothes that can get muddy.',
    location: 'Cedar Creek Trailhead',
    category: 'environment',
    capacity: 25,
    day: 24,
    startTime: '08:00',
    endTime: '12:00',
  },
  {
    title: 'Health Fair Setup',
    skills: ['Event setup', 'First aid'],
    description: 'Set up booths, tables, and signs for the free community health fair.',
    location: 'Westside Community Center',
    category: 'health',
    capacity: 10,
    day: 27,
    startTime: '07:00',
    endTime: '10:00',
  },
  {
    title: 'Reading Buddies',
    skills: ['Reading', 'Childcare'],
    description: 'Read one-on-one with first and second graders.',
    location: 'Oakwood Elementary Library',
    category: 'education',
    capacity: 8,
    day: 31,
    startTime: '14:30',
    endTime: '15:30',
  },
  {
    title: 'Winter Clothing Giveaway',
    skills: ['Organizing', 'Spanish'],
    description: 'Run the giveaway tables over a two-day weekend event.',
    location: 'Fairgrounds Exhibit Hall',
    category: 'community',
    capacity: 18,
    day: 36,
    startTime: '09:00',
    endTime: '15:00',
    endDay: 37,
  },
  {
    title: 'River Water Testing',
    skills: ['Photography', 'Organizing'],
    description: 'Collect water samples with the watershed group and log results.',
    location: 'Mill Street Bridge',
    category: 'environment',
    capacity: 5,
    day: 42,
    startTime: '10:00',
    endTime: '12:30',
  },
  {
    title: 'Resume Workshop Helpers',
    skills: ['Tutoring', 'Social media'],
    description: 'Help adults update resumes and practice for interviews.',
    location: 'Public Library, Computer Lab',
    category: 'education',
    capacity: 6,
    day: 48,
    startTime: '17:30',
    endTime: '19:30',
  },
  // Past events (added later, so they go at the end to keep the IDs above the
  // same). These give the Reports page some history to show.
  {
    title: 'Back-to-School Supply Drive',
    skills: ['Organizing', 'Driving'],
    description: 'Sort donated school supplies into backpacks for local students.',
    location: 'Lincoln High School Gym',
    category: 'education',
    capacity: 12,
    day: -60,
    startTime: '09:00',
    endTime: '13:00',
  },
  {
    title: 'Fall Festival Setup',
    skills: ['Event setup', 'Heavy lifting'],
    description: 'Set up booths, tables, and decorations for the community fall festival.',
    location: 'Town Square',
    category: 'community',
    capacity: 15,
    day: -45,
    startTime: '07:30',
    endTime: '11:30',
  },
  {
    title: 'Creek Trail Cleanup',
    skills: ['Gardening', 'Heavy lifting'],
    description: 'Clear fallen branches and trash along the creek trail.',
    location: 'Cedar Creek Trailhead',
    category: 'environment',
    capacity: 20,
    day: -38,
    startTime: '09:00',
    endTime: '12:00',
  },
  {
    title: 'Thanksgiving Food Drive',
    skills: ['Organizing', 'Cooking'],
    description: 'Collect, sort, and box donated food for Thanksgiving baskets.',
    location: 'Community Food Bank',
    category: 'food',
    capacity: 15,
    day: -30,
    startTime: '10:00',
    endTime: '15:00',
  },
  {
    title: 'Library Book Sort',
    skills: ['Reading', 'Organizing'],
    description: 'Sort donated books for the library sale and the free little libraries.',
    location: 'Public Library, Room B',
    category: 'education',
    capacity: 8,
    day: -24,
    startTime: '13:00',
    endTime: '16:00',
  },
  {
    title: 'Flu Shot Clinic Helpers',
    skills: ['First aid', 'Spanish'],
    description: 'Check people in and help with forms at the free flu shot clinic.',
    location: 'Westside Community Center',
    category: 'health',
    capacity: 6,
    day: -19,
    startTime: '09:00',
    endTime: '13:00',
  },
];

/**
 * Builds the sample events, so the calendar isn't empty the first time someone
 * opens the app.
 *
 * The dates are relative to today (instead of hard-coded) so the examples
 * always land around the current month, no matter when the app is opened.
 *
 * These only get saved when the database is first created or upgraded (see
 * `upgradeDatabase` in database.ts). After that, whatever the user has saved
 * is what shows up.
 *
 * @param today - The day to build the examples around. Defaults to right now.
 * @returns The sample events, each with an ID like "sample-1".
 */
export function buildSampleEvents(today: Date = new Date()): VolunteerEvent[] {
  // Turns "N days from today" plus a time into our date-time format.
  const at = (daysFromToday: number, time: string): string =>
    `${toLocalIsoDate(addDays(today, daysFromToday))}T${time}`;

  return SAMPLES.map((sample, index) => ({
    id: `sample-${index + 1}`,
    title: sample.title,
    description: sample.description,
    location: sample.location,
    category: sample.category,
    capacity: sample.capacity,
    start: at(sample.day, sample.startTime),
    end: at(sample.endDay ?? sample.day, sample.endTime),
    skills: sample.skills,
    // Past samples start out already wrapped up (marked complete when they
    // ended), except the most recent one, so the dashboard has one to ask about.
    ...(sample.day < -5
      ? {
          completedAt: new Date(`${at(sample.endDay ?? sample.day, sample.endTime)}`).toISOString(),
        }
      : {}),
  }));
}

/** Sample volunteers, with a range of skills so the cards look varied. */
const SAMPLE_VOLUNTEERS: Volunteer[] = [
  {
    id: 'volunteer-1',
    name: 'Maya Thompson',
    email: 'maya.thompson@example.com',
    phone: '(555) 201-4410',
    skills: ['Cooking', 'Event setup', 'Spanish'],
  },
  {
    id: 'volunteer-2',
    name: 'Jordan Lee',
    email: 'jordan.lee@example.com',
    phone: '(555) 201-7782',
    skills: ['Tutoring', 'Math'],
  },
  {
    id: 'volunteer-3',
    name: 'Priya Patel',
    email: 'priya.patel@example.com',
    skills: ['First aid', 'Organizing', 'Social media'],
  },
  {
    id: 'volunteer-4',
    name: 'Marcus Johnson',
    email: 'marcus.j@example.com',
    phone: '(555) 309-1123',
    skills: ['Heavy lifting', 'Driving'],
  },
  {
    id: 'volunteer-5',
    name: 'Elena Garcia',
    email: 'elena.garcia@example.com',
    phone: '(555) 412-8890',
    skills: ['Gardening', 'Photography'],
  },
  {
    id: 'volunteer-6',
    name: 'Sam Nguyen',
    email: 'sam.nguyen@example.com',
    skills: ['Animal care'],
  },
  {
    id: 'volunteer-7',
    name: 'Olivia Brooks',
    email: 'olivia.brooks@example.com',
    phone: '(555) 530-2264',
    skills: ['Reading', 'Childcare', 'Art'],
  },
  {
    id: 'volunteer-8',
    name: 'David Kim',
    email: 'david.kim@example.com',
    skills: [],
  },
];

/**
 * Who signed up for what, as [volunteer number, sample event number] pairs.
 * Event numbers match the order in `SAMPLES` above (sample-1 is the first).
 */
const SAMPLE_SIGN_UPS: [number, number][] = [
  [1, 1],
  [1, 5],
  [1, 7],
  [2, 3],
  [2, 12],
  [3, 4],
  [3, 6],
  [3, 11],
  [4, 2],
  [4, 5],
  [5, 2],
  [5, 10],
  [6, 9],
  [7, 3],
  [7, 6],
  [7, 12],
  // Past events 16 to 21.
  [1, 16],
  [2, 16],
  [7, 16],
  [1, 17],
  [3, 17],
  [4, 17],
  [5, 17],
  [4, 18],
  [5, 18],
  [6, 18],
  [1, 19],
  [3, 19],
  [4, 19],
  [2, 20],
  [7, 20],
  [3, 21],
  [1, 21],
];

/**
 * Hours already logged, as [volunteer number, sample event number, hours].
 * Only for sample events that are in the past.
 */
const SAMPLE_HOURS: [number, number, number][] = [
  [1, 5, 3],
  [4, 5, 3],
  [3, 6, 2],
  [7, 6, 2],
  [1, 16, 4],
  [2, 16, 3.5],
  [7, 16, 4],
  [1, 17, 4],
  [3, 17, 4],
  [4, 17, 4],
  [5, 17, 3],
  [4, 18, 3],
  [5, 18, 3],
  [6, 18, 2.5],
  [1, 19, 5],
  [3, 19, 4.5],
  [4, 19, 5],
  [2, 20, 3],
  [7, 20, 3],
  [3, 21, 4],
  [1, 21, 2],
];

/**
 * Sample conversations, as [volunteer number, who sent it, hours ago, text].
 * "hours ago" keeps them recent no matter when the app is first opened. The
 * last message in a couple of these is from the volunteer and hasn't been
 * read, so the unread markers have something to show.
 */
const SAMPLE_MESSAGES: [number, MessageSender, number, string][] = [
  [1, 'organizer', 50, 'Hi Maya! Thanks for signing up for Food Bank Sorting.'],
  [1, 'volunteer', 49, 'Of course! Should I bring anything?'],
  [1, 'organizer', 48, 'Just closed-toe shoes. We have gloves and aprons.'],
  [1, 'volunteer', 3, 'Can I bring my sister along? She is 16.'],
  [3, 'organizer', 30, 'Priya, could you run the first aid table at the Health Fair?'],
  [3, 'volunteer', 28, 'Yes, happy to! What time should I get there?'],
  [3, 'organizer', 27, 'Setup starts at 7 AM. Thank you!'],
  [4, 'volunteer', 20, 'I can drive the van for the coat drive pickup if you need.'],
  [4, 'organizer', 19, 'That would be a huge help, Marcus. I will send the route.'],
  [7, 'volunteer', 1, 'Is Reading Buddies still on for this week?'],
];

/**
 * Builds all the sample data at once: events, volunteers, sign-ups, hours,
 * and messages.
 *
 * @param today - The day to build the examples around. Defaults to right now.
 * @returns Sample records for every store.
 */
export function buildSampleData(today: Date = new Date()): SeedData {
  const signUps: SignUp[] = SAMPLE_SIGN_UPS.map(([volunteer, event], index) => ({
    id: `sample-signup-${index + 1}`,
    volunteerId: `volunteer-${volunteer}`,
    eventId: `sample-${event}`,
    signedUpAt: addDays(today, -14).toISOString(),
  }));

  const hourLogs: HourLog[] = SAMPLE_HOURS.map(([volunteer, event, hours], index) => ({
    id: `sample-hours-${index + 1}`,
    volunteerId: `volunteer-${volunteer}`,
    eventId: `sample-${event}`,
    hours,
  }));

  const messages: Message[] = SAMPLE_MESSAGES.map(([volunteer, sender, hoursAgo, text], index) => ({
    id: `sample-message-${index + 1}`,
    volunteerId: `volunteer-${volunteer}`,
    sender,
    text,
    sentAt: new Date(today.getTime() - hoursAgo * 60 * 60 * 1000).toISOString(),
    // The organizer's own messages are read. The newest two from volunteers aren't.
    read: sender === 'organizer' || hoursAgo > 5,
  }));

  return {
    events: buildSampleEvents(today),
    volunteers: SAMPLE_VOLUNTEERS,
    signUps,
    hourLogs,
    messages,
  };
}
