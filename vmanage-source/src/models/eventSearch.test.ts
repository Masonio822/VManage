import { describe, expect, it } from 'vitest';
import { filterEvents, listSkillOptions } from './eventSearch';
import type { Volunteer, VolunteerEvent } from './types';

const event = (id: string, title: string, extra: Partial<VolunteerEvent> = {}): VolunteerEvent => ({
  id,
  title,
  description: '',
  location: '',
  start: '2026-12-05T09:00',
  end: '2026-12-05T12:00',
  category: 'other',
  capacity: 5,
  ...extra,
});

const events = [
  event('e1', 'Park Cleanup', {
    location: 'Riverside Park',
    category: 'environment',
    skills: ['Gardening'],
  }),
  event('e2', 'Food Bank Sorting', { description: 'Pack boxes', skills: ['Heavy lifting'] }),
  event('e3', 'Tutoring', { location: 'Library' }),
];

const ids = (list: VolunteerEvent[]): string[] => list.map((e) => e.id);

describe('filterEvents', () => {
  it('returns everything for an empty search', () => {
    expect(ids(filterEvents(events, '  '))).toEqual(['e1', 'e2', 'e3']);
  });

  it('searches title, location, description, and category, ignoring capitals', () => {
    expect(ids(filterEvents(events, 'LIBRARY'))).toEqual(['e3']);
    expect(ids(filterEvents(events, 'boxes'))).toEqual(['e2']);
    expect(ids(filterEvents(events, 'environment'))).toEqual(['e1']);
  });

  it('needs every word to match', () => {
    expect(ids(filterEvents(events, 'park riverside'))).toEqual(['e1']);
    expect(ids(filterEvents(events, 'park library'))).toEqual([]);
  });
});

describe('listSkillOptions', () => {
  it('combines event and volunteer skills, A to Z, with no repeats', () => {
    const volunteers: Volunteer[] = [
      { id: 'v1', name: 'Sam', email: '', skills: ['gardening', 'Driving'] },
    ];
    expect(listSkillOptions(volunteers, events)).toEqual(['Driving', 'Gardening', 'Heavy lifting']);
  });
});
