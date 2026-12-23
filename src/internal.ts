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

/** Reject negative amounts on inputs that must be ≥ 0. */
export function requireNonNegative(amount: Dinar, label: string): Dinar {
  if (amount.isNegative()) {
    throw new JibayaError(`${label} must not be negative`, 'INVALID_INPUT');
  }
  return amount;
}

/**
 * The whole-number ratio a float stands for: 56 / 12 is 14 / 3, 100 + 12.96 is 2824 / 25.
 * Sure for a decimal of up to six places; a longer one may give a neighbour within 1e-15.
 */
function toRatio(value: number): [number, number] {
  let [n, d, lastN, lastD, rest] = [1, 0, 0, 1, value];
  do {
    const whole = Math.floor(rest);
    [n, lastN] = [whole * n + lastN, n];
    [d, lastD] = [whole * d + lastD, d];
    rest = 1 / (rest - whole);
  } while (Math.abs(n / d - value) > Math.abs(value) * 4 * Number.EPSILON);
  return [n, d];
}

/**
 * `amount × numerator ÷ denominator`, rounded once. Dividing first would round the
 * ratio itself (1/6 has no decimal form), which can move the result by a centime.
 */
export function multiplyByRatio(amount: Dinar, numerator: number, denominator: number): Dinar {
  const [a, b] = toRatio(numerator);
  const [c, d] = toRatio(denominator);
  if (Number.isSafeInteger(a * d) && Number.isSafeInteger(b * c)) {
    return amount.multiplyRatio(a * d, b * c);
  }
  return amount.multiply(numerator / denominator);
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
