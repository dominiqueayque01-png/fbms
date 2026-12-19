import { describe, expect, it } from 'vitest';
import { formatPHP, formatScheduleTime } from './format';

describe('format helpers', () => {
  it('formats Philippine Peso amounts', () => {
    expect(formatPHP(25)).toContain('25.00');
    expect(formatPHP('1000')).toContain('1,000.00');
  });

  it('formats Karinderya operating schedule times cleanly', () => {
    expect(formatScheduleTime('05:00:00')).toBe('5:00 AM');
    expect(formatScheduleTime('10:00:00')).toBe('10:00 AM');
    expect(formatScheduleTime('14:00:00')).toBe('2:00 PM');
  });
});
