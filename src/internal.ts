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
 * `amount × numerator ÷ denominator`, rounded once. Dividing first would round the
 * ratio itself (1/6 has no decimal form), which can move the result by a centime.
 * Terms with decimals, such as a 2.5 coefficient, are scaled to whole numbers.
 */
export function multiplyByRatio(amount: Dinar, numerator: number, denominator: number): Dinar {
  for (let scale = 1; scale <= 1e9; scale *= 10) {
    const n = Math.round(numerator * scale);
    const d = Math.round(denominator * scale);
    if (!Number.isSafeInteger(n) || !Number.isSafeInteger(d)) break;
    if (n / scale === numerator && d / scale === denominator) return amount.multiplyRatio(n, d);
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
