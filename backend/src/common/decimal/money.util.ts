import Decimal from 'decimal.js';

Decimal.set({
  precision: 20,
  rounding: Decimal.ROUND_HALF_UP,
});

export type MoneyInput = string | number | Decimal;

export function toDecimal(value: MoneyInput): Decimal {
  return new Decimal(value);
}

export function addMoney(a: MoneyInput, b: MoneyInput): string {
  return toDecimal(a).plus(toDecimal(b)).toFixed(2);
}

export function subMoney(a: MoneyInput, b: MoneyInput): string {
  return toDecimal(a).minus(toDecimal(b)).toFixed(2);
}

export function mulMoney(unitPrice: MoneyInput, quantity: MoneyInput): string {
  return toDecimal(unitPrice).times(toDecimal(quantity)).toFixed(2);
}

export function sumMoney(values: MoneyInput[]): string {
  return values
    .reduce<Decimal>((acc, current) => acc.plus(toDecimal(current)), new Decimal(0))
    .toFixed(2);
}

export function toMoneyString(value: MoneyInput): string {
  return toDecimal(value).toFixed(2);
}

export function compareMoney(a: MoneyInput, b: MoneyInput): number {
  return toDecimal(a).comparedTo(toDecimal(b));
}

export function isNegativeMoney(value: MoneyInput): boolean {
  return toDecimal(value).isNegative();
}

export function formatPHP(value: MoneyInput): string {
  const num = toDecimal(value);
  const sign = num.isNegative() ? '-' : '';
  const abs = num.abs().toFixed(2);
  const [integerPart, fractionPart] = abs.split('.');
  const withCommas = integerPart.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return `${sign}₱${withCommas}.${fractionPart}`;
}
