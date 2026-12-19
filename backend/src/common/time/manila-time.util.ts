import { DateTime } from 'luxon';
import { APP_TIMEZONE } from '../constants/domain.constants';

export function nowInManila(): DateTime {
  return DateTime.now().setZone(APP_TIMEZONE);
}

export function getManilaBusinessDate(date: Date = new Date()): string {
  return DateTime.fromJSDate(date, { zone: 'utc' }).setZone(APP_TIMEZONE).toISODate()!;
}

export function formatManilaTimestamp(date: Date): string {
  return (
    DateTime.fromJSDate(date, { zone: 'utc' })
      .setZone(APP_TIMEZONE)
      .toFormat('yyyy-MM-dd hh:mm:ss a') + ' PHT'
  );
}
