import { describe, expect, it } from 'vitest';
import {
  compileRecurrenceToCron,
  formatScheduleSubtitle,
  formatTimeOfDay,
} from '@repo/utils/schedules';

describe('compileRecurrenceToCron', () => {
  it('returns null for one-off schedules', () => {
    expect(
      compileRecurrenceToCron({
        recurrence: 'once',
        timeOfDay: '08:30',
        timezone: 'Africa/Douala',
      }),
    ).toBeNull();
  });

  it('compiles daily schedule with CRON_TZ', () => {
    expect(
      compileRecurrenceToCron({
        recurrence: 'daily',
        timeOfDay: '06:00',
        timezone: 'America/New_York',
      }),
    ).toBe('CRON_TZ=America/New_York 0 6 * * *');
  });

  it('compiles deduplicated sorted weekly schedules', () => {
    expect(
      compileRecurrenceToCron({
        recurrence: 'weekly',
        timeOfDay: '14:15',
        daysOfWeek: [5, 1, 3, 1],
        timezone: 'UTC',
      }),
    ).toBe('CRON_TZ=UTC 15 14 * * 1,3,5');
  });

  it('compiles monthly schedule within valid day range', () => {
    expect(
      compileRecurrenceToCron({
        recurrence: 'monthly',
        timeOfDay: '09:00',
        dayOfMonth: 15,
        timezone: 'Europe/London',
      }),
    ).toBe('CRON_TZ=Europe/London 0 9 15 * *');
  });

  it('rejects invalid timeOfDay or dayOfMonth', () => {
    expect(() =>
      compileRecurrenceToCron({ recurrence: 'daily', timeOfDay: '25:00' }),
    ).toThrow();
    expect(() =>
      compileRecurrenceToCron({
        recurrence: 'monthly',
        timeOfDay: '09:00',
        dayOfMonth: 31,
      }),
    ).toThrow();
  });
});

describe('formatScheduleSubtitle', () => {
  it('formats 12-hour times and cadence labels', () => {
    expect(formatTimeOfDay('00:05')).toBe('12:05 AM');
    expect(formatTimeOfDay('12:00')).toBe('12:00 PM');
    expect(formatTimeOfDay('18:45')).toBe('6:45 PM');

    expect(
      formatScheduleSubtitle({ recurrence: 'daily', timeOfDay: '06:00' }),
    ).toBe('Daily at 6:00 AM');

    expect(
      formatScheduleSubtitle({
        recurrence: 'weekly',
        timeOfDay: '08:00',
        daysOfWeek: [1, 3, 5],
        status: 'paused',
      }),
    ).toBe('Paused · Every Mon, Wed, Fri at 8:00 AM');
  });
});
