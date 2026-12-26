import { Dinar } from '@bakissation/dinar';
import { JibayaError } from './errors.js';
import type { Bracket } from './rates/types.js';

/** Lesser of two amounts. */
export function minDinar(a: Dinar, b: Dinar): Dinar {
  return a.lessThanOrEqual(b) ? a : b;
}

/** Greater of two amounts. */
export function maxDinar(a: Dinar, b: Dinar): Dinar {
  return a.greaterThanOrEqual(b) ? a : b;
}

/** Reject what is not an amount: JavaScript lets an argument be forgotten. */
export function requireAmount(amount: Dinar, label: string): Dinar {
  if (typeof amount?.toCentimes !== 'function') {
    throw new JibayaError(`${label} must be a Dinar`, 'INVALID_INPUT');
  }
  return amount;
}

/** Give a result, or a `JibayaError` when a `Dinar` refuses it: too large, or multiplied by what is no number. */
export function guard<T>(label: string, result: () => T): T {
  try {
    return result();
  } catch (error) {
    // By name: an amount made by another copy of dinar throws the class of that copy.
    if (!(error instanceof Error) || error.name !== 'MoneyError') throw error;
    throw new JibayaError(`${label}: ${error.message}`, 'INVALID_INPUT');
  }
}

/** Refuse a name that is not in its list. JavaScript lets any name through, and none may be taxed as another one. */
export function unknownName(name: unknown, label: string): never {
  throw new JibayaError(`Unknown ${label}: ${String(name)}`, 'UNKNOWN_CATEGORY');
}

/** The value of a name. */
export function valueOf<K extends string, V>(values: Readonly<Record<K, V>>, name: K, label: string): V {
  return Object.hasOwn(values, name) ? values[name] : unknownName(name, label);
}

/** Reject negative amounts on inputs that must be ≥ 0. */
export function requireNonNegative(amount: Dinar, label: string): Dinar {
  if (requireAmount(amount, label).isNegative()) {
    throw new JibayaError(`${label} must not be negative`, 'INVALID_INPUT');
  }
  return amount;
}

/** "Arrondi au dinar inférieur", for an amount that is not negative. */
export function floorToDinar(amount: Dinar): Dinar {
  return Dinar.fromCentimes(amount.toCentimes() - (amount.toCentimes() % 100));
}

/** "Par mois ou fraction de mois de retard": a month that is begun counts. */
export function monthsBegun(months: number, label: string): number {
  if (!(months >= 0)) throw new JibayaError(`${label} must be a number of months, 0 at least`, 'INVALID_INPUT');
  return Math.ceil(months);
}

/** A percentage to twelve decimals, without the noise of a division: 0.07 × 100 is 7.000000000000001, and here 7. */
export function withoutNoise(percent: number): number {
  return Math.round(percent * 1e12) / 1e12;
}

/**
 * The whole-number ratio a float stands for: 100 + 12.96 is 11296 / 100, 56 / 12 is 14 / 3.
 * A decimal is tried first, since a long one lies too close to simpler ratios to be told apart.
 */
function toRatio(value: number): [number, number] {
  const tolerance = Math.abs(value) * 4 * Number.EPSILON;
  for (let scale = 1; scale <= 1e9; scale *= 10) {
    const n = Math.round(value * scale);
    if (Math.abs(n) < 1e14 && Math.abs(n / scale - value) <= tolerance) return [n, scale];
  }
  // Continued fraction. It also ends, on NaN, for a value that is not finite.
  let [n, d, lastN, lastD, rest] = [1, 0, 0, 1, value];
  do {
    const whole = Math.floor(rest);
    [n, lastN] = [whole * n + lastN, n];
    [d, lastD] = [whole * d + lastD, d];
    rest = 1 / (rest - whole);
  } while (Math.abs(n / d - value) > tolerance);
  return [n, d];
}

/**
 * `amount × numerator ÷ denominator`, rounded once. Dividing first would round the
 * ratio itself (1/6 has no decimal form), which can move the result by a centime.
 */
export function multiplyByRatio(amount: Dinar, numerator: number, denominator: number): Dinar {
  const [a, b] = toRatio(numerator);
  const [c, d] = toRatio(denominator);
  return guard('amount', () =>
    Number.isSafeInteger(a * d) && Number.isSafeInteger(b * c)
      ? amount.multiplyRatio(a * d, b * c)
      : amount.multiply(numerator / denominator),
  );
}

/**
 * Apply a progressive bracket scale to an amount: each bracket's rate applies to
 * the slice of the amount falling within it (`upTo` in DZD; `null` = no ceiling).
 */
export function applyBrackets(amount: Dinar, brackets: Bracket[]): Dinar {
  let tax = Dinar.zero();
  let lower = Dinar.zero();
  for (const bracket of brackets) {
    const upper = bracket.upTo === null ? amount : Dinar.fromDinars(bracket.upTo);
    const capped = minDinar(amount, upper);
    if (capped.greaterThan(lower)) {
      tax = tax.add(capped.subtract(lower).percentage(bracket.rate));
    }
    if (bracket.upTo === null || amount.lessThanOrEqual(upper)) break;
    lower = upper;
  }
  return tax;
}
