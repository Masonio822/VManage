import { describe, expect, it } from 'vitest';
import type { VolunteerFormValues } from './volunteerValidation';
import { parseSkills, toVolunteerFormValues, validateVolunteer } from './volunteerValidation';

/** A form filled in correctly. Tests break one thing at a time. */
function goodValues(): VolunteerFormValues {
  return {
    name: '  Maya   Thompson ',
    email: ' maya@example.com ',
    phone: '(555) 201-4410',
    skills: 'Cooking, Spanish',
  };
}

describe('parseSkills', () => {
  it('trims, drops blanks, and removes repeats', () => {
    expect(parseSkills(' Cooking, driving,, cooking ,  ')).toEqual(['Cooking', 'driving']);
  });

  it('returns an empty list for an empty box', () => {
    expect(parseSkills('')).toEqual([]);
  });
});

describe('validateVolunteer', () => {
  it('builds a volunteer from good values and tidies the spacing', () => {
    expect(validateVolunteer(goodValues(), 'v1')).toEqual({
      ok: true,
      volunteer: {
        id: 'v1',
        name: 'Maya Thompson',
        email: 'maya@example.com',
        phone: '(555) 201-4410',
        skills: ['Cooking', 'Spanish'],
      },
    });
  });

  it('leaves phone out when it is blank', () => {
    const result = validateVolunteer({ ...goodValues(), phone: '  ' }, 'v1');
    expect(result.ok && 'phone' in result.volunteer).toBe(false);
  });

  it('requires a name', () => {
    const result = validateVolunteer({ ...goodValues(), name: ' ' }, 'v1');
    expect(!result.ok && result.errors.name).toBeTruthy();
  });

  it.each(['', 'maya', 'maya@', 'maya@example', 'ma ya@example.com'])(
    'rejects the email "%s"',
    (email) => {
      const result = validateVolunteer({ ...goodValues(), email }, 'v1');
      expect(!result.ok && result.errors.email).toBeTruthy();
    },
  );

  it('rejects an email someone else already uses, ignoring capitals', () => {
    const existing = [{ id: 'v9', name: 'Other', email: 'MAYA@example.com', skills: [] }];
    const result = validateVolunteer(goodValues(), 'v1', existing);
    expect(!result.ok && result.errors.email).toMatch(/already/);
  });

  it.each(['555-0100', '+1 555 201 4410', '555.201.4410'])('accepts the phone "%s"', (phone) => {
    expect(validateVolunteer({ ...goodValues(), phone }, 'v1').ok).toBe(true);
  });

  it.each(['12345', 'call me', '555-CALL-NOW'])('rejects the phone "%s"', (phone) => {
    const result = validateVolunteer({ ...goodValues(), phone }, 'v1');
    expect(!result.ok && result.errors.phone).toBeTruthy();
  });

  it('limits how many skills can be listed', () => {
    const result = validateVolunteer({ ...goodValues(), skills: 'a,b,c,d,e,f,g,h,i' }, 'v1');
    expect(!result.ok && result.errors.skills).toBeTruthy();
  });
});

describe('toVolunteerFormValues', () => {
  it('turns a volunteer back into form values that validate the same', () => {
    const first = validateVolunteer(goodValues(), 'v1');
    if (!first.ok) throw new Error('expected good values to pass');
    expect(validateVolunteer(toVolunteerFormValues(first.volunteer), 'v1')).toEqual(first);
  });

  it('lets a volunteer keep their own email when editing', () => {
    const first = validateVolunteer(goodValues(), 'v1');
    if (!first.ok) throw new Error('expected good values to pass');
    const again = validateVolunteer(toVolunteerFormValues(first.volunteer), 'v1', [
      first.volunteer,
    ]);
    expect(again.ok).toBe(true);
  });

  it('fills in a blank phone box when there is no phone', () => {
    const values = toVolunteerFormValues({ id: 'v1', name: 'Jo', email: 'jo@x.org', skills: [] });
    expect(values.phone).toBe('');
  });
});
