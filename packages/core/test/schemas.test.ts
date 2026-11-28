import { describe, expect, it } from 'vitest';
import { habitFormError } from '../src/schemas';

const valid = { name: 'Walk', target: 8000, unit: 'steps', increment: null, scheduleDays: 127, reminderTime: null };

describe('habitFormError', () => {
  it('accepts a valid form, even when the caller passes extra fields', () => {
    expect(habitFormError(valid)).toBeNull();
    expect(habitFormError({ ...valid, id: 'x', kind: 'steps', category: 'fitness', timeOfDay: 'anytime' } as typeof valid)).toBeNull();
  });

  it('names the field that is wrong', () => {
    expect(habitFormError({ ...valid, name: '  ' })).toBe('Give the habit a name.');
    expect(habitFormError({ ...valid, target: 0 })).toBe('Daily goal must be a number above 0.');
    expect(habitFormError({ ...valid, target: Number.NaN })).toBe('Daily goal must be a number above 0.');
    expect(habitFormError({ ...valid, scheduleDays: 0 })).toBe('Pick at least one day.');
    expect(habitFormError({ ...valid, reminderTime: '7.30' })).toBe('Reminder time must look like 07:30.');
    expect(habitFormError({ ...valid, reminderTime: '07:30' })).toBeNull();
  });
});
