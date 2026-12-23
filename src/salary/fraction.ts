import { Dinar } from '@bakissation/dinar';
import { JibayaError } from '../errors.js';

/** An exact fraction. The denominator is above zero. */
export type Fraction = readonly [numerator: bigint, denominator: bigint];

export const ZERO: Fraction = [0n, 1n];

/** Reads `1234.56` or `-1234`, and nothing looser. */
export function fraction(text: string, name: string): Fraction {
  const found = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  if (!found) throw new JibayaError(`${name} is not a decimal`, 'INVALID_INPUT');
  const [, sign, whole, decimals = ''] = found;
  return [BigInt(`${sign}${whole}${decimals}`), 10n ** BigInt(decimals.length)];
}

export const ratio = (numerator: number, denominator = 1): Fraction => [BigInt(numerator), BigInt(denominator)];
export const add = (a: Fraction, b: Fraction): Fraction => [a[0] * b[1] + b[0] * a[1], a[1] * b[1]];
export const subtract = (a: Fraction, b: Fraction): Fraction => [a[0] * b[1] - b[0] * a[1], a[1] * b[1]];
export const multiply = (a: Fraction, b: Fraction): Fraction => [a[0] * b[0], a[1] * b[1]];
export const isLess = (a: Fraction, b: Fraction): boolean => a[0] * b[1] < b[0] * a[1];
export const least = (a: Fraction, b: Fraction): Fraction => (isLess(b, a) ? b : a);
export const most = (a: Fraction, b: Fraction): Fraction => (isLess(a, b) ? b : a);
export const percentOf = (amount: Fraction, percent: string): Fraction =>
  multiply(amount, multiply(fraction(percent, 'percent'), [1n, 100n]));

/** Down to a multiple of `unit`, for a value that is not under zero. */
export const cutTo = ([numerator, denominator]: Fraction, unit: bigint): Fraction => [
  (numerator / (denominator * unit)) * unit,
  1n,
];

/** To the nearest value with this many decimals, a half away from zero. */
export function round([numerator, denominator]: Fraction, decimals: number): Fraction {
  const power = 10n ** BigInt(decimals);
  const size = (numerator < 0n ? -numerator : numerator) * power;
  const nearest = (2n * size + denominator) / (2n * denominator);
  return [numerator < 0n ? -nearest : nearest, power];
}

/** The value in decimals: fifteen of them at most, without the zeros at the end. */
export function toText(value: Fraction): string {
  const [units] = round(value, 15);
  const digits = String(units < 0n ? -units : units).padStart(16, '0');
  const text = `${digits.slice(0, -15)}.${digits.slice(-15)}`.replace(/\.?0+$/, '');
  return units < 0n ? `-${text}` : text;
}

export const fromDinar = (amount: Dinar): Fraction => [BigInt(amount.toCentimes()), 100n];

/** The amount to the nearest centime. */
export function toDinar(value: Fraction, name: string): Dinar {
  const centimes = Number(round(value, 2)[0]);
  if (!Number.isSafeInteger(centimes)) throw new JibayaError(`${name} is too large`, 'INVALID_INPUT');
  return Dinar.fromCentimes(centimes);
}
