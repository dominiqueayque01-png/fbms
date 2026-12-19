import { describe, expect, it } from 'vitest';
import { buildCsvContent } from '../../lib/csv';
import { generateIdempotencyKey } from '../../lib/idempotency';

describe('Phase 6 reporting & idempotency utilities', () => {
  it('escapes and formats CSV export rows safely', () => {
    const csv = buildCsvContent(
      ['Unit', 'Item', 'Revenue'],
      [['KARINDERYA', 'Pancit "Special"', '25.00']],
    );
    expect(csv).toBe('"Unit","Item","Revenue"\n"KARINDERYA","Pancit ""Special""","25.00"');
  });

  it('generates distinct non-empty idempotency keys per transaction attempt', () => {
    const k1 = generateIdempotencyKey();
    const k2 = generateIdempotencyKey();
    expect(k1.length).toBeGreaterThan(8);
    expect(k1).not.toBe(k2);
  });
});
