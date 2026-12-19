import {
  addMoney,
  compareMoney,
  formatPHP,
  isNegativeMoney,
  mulMoney,
  subMoney,
  sumMoney,
} from './money.util';

describe('money.util (Decimal-safe PHP calculations)', () => {
  it('avoids JavaScript floating-point drift on 0.1 + 0.2', () => {
    expect(addMoney(0.1, 0.2)).toBe('0.30');
    expect(addMoney('25.00', '15.00')).toBe('40.00');
  });

  it('subtracts and multiplies exact currency amounts', () => {
    expect(subMoney('100.00', '35.50')).toBe('64.50');
    expect(mulMoney('70.00', 3)).toBe('210.00');
    expect(sumMoney(['25.00', '15.00', '50.00', '30.00', '70.00'])).toBe('190.00');
  });

  it('compares and detects negative values accurately', () => {
    expect(compareMoney('15.00', '15')).toBe(0);
    expect(compareMoney('25.00', '15.00')).toBe(1);
    expect(isNegativeMoney('-0.01')).toBe(true);
    expect(isNegativeMoney('0.00')).toBe(false);
  });

  it('formats Philippine Peso values cleanly', () => {
    expect(formatPHP('1000')).toBe('₱1,000.00');
    expect(formatPHP('25.5')).toBe('₱25.50');
    expect(formatPHP('-1250.75')).toBe('-₱1,250.75');
  });
});
