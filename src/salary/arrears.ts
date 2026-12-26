import { Dinar } from '@bakissation/dinar';
import { JibayaError } from '../errors.js';
import { ZERO, add, fraction, fromDinar, most, multiply, ratio, subtract, toDinar, toText } from './fraction.js';
import { monthlyIrgOf, type IrgCase, type MonthlyIrg } from './irg.js';
import { requireDay, type DecimalText } from './law.js';
import { irgScale } from './scales.js';

/** CIDTA 128-3 c: a period under fifteen days counts for nothing, any other for a month. */
const LEAST_DAYS = 15;
/** The limit of the Rust crate, more than five thousand years. */
const MOST_MONTHS = 65_535;

/** The tax on arrears, and the two taxes it is the difference of. */
export interface ArrearsIrg {
  /** The arrears of one month. */
  perMonth: DecimalText;
  /** The tax of a month with them. */
  with: MonthlyIrg;
  /** The tax of a month without them. */
  without: MonthlyIrg;
  /** The tax on the arrears, under 0 when pay is taken back. */
  tax: Dinar;
}

/**
 * How many months the arrears are for (CIDTA 128-3 c): the calendar months with at least fifteen days
 * owed. Each period is its first and last day, both owed.
 *
 * The text counts a period under fifteen days as null. The answer is still 1 at least, because
 * {@link arrearsIrg} divides by it. More than 65 535 months are refused.
 */
export function arrearsMonths(owed: readonly (readonly [from: string, to: string])[]): number {
  if (!Array.isArray(owed) || !owed.every(Array.isArray)) {
    throw new JibayaError('owed must be a list of periods', 'INVALID_INPUT');
  }
  // One bit for each day, so that a day given twice counts once.
  const months = new Map<number, number>();
  for (const [from, to] of owed) {
    if (requireDay(from) > requireDay(to)) throw new JibayaError('a period ends before it begins', 'INVALID_INPUT');
    const [first, last] = [monthOf(from), monthOf(to)];
    // The months between two others are whole: too many of them are refused before they are walked.
    requireMonths(last - first - 1);
    for (let month = first; month <= last; month++) {
      const begins = month === first ? dayOf(from) : 1;
      const ends = month === last ? dayOf(to) : daysIn(month);
      months.set(month, (months.get(month) ?? 0) | (2 ** (ends + 1) - 2 ** begins));
    }
  }
  if (months.size === 0) throw new JibayaError('no period is owed', 'INVALID_INPUT');
  return Math.max(1, requireMonths([...months.values()].filter((days) => countBits(days) >= LEAST_DAYS).length));
}

const dayOf = (day: string): number => Number(day.slice(8));
/** Months since the year 0, so that they follow each other. */
const monthOf = (day: string): number => 12 * Number(day.slice(0, 4)) + Number(day.slice(5, 7)) - 1;
// The calendar comes back every 400 years, and `Date.UTC` takes a year under 100 for one of the 1900s.
const daysIn = (month: number): number =>
  new Date(Date.UTC(2000 + (Math.floor(month / 12) % 400), (month % 12) + 1, 0)).getUTCDate();
const countBits = (bits: number): number => (bits >>> 0).toString(2).replaceAll('0', '').length;

function requireMonths(months: number): number {
  if (months > MOST_MONTHS) throw new JibayaError(`more than ${MOST_MONTHS} months are owed`, 'INVALID_INPUT');
  return months;
}

/**
 * The tax on arrears of monthly pay (CIDTA 128-3): divided by the months they are for, added to the pay of
 * reference, and the difference of tax multiplied by the months. The scale and the situation are those of
 * the day of payment, whatever the months.
 *
 * `reference` is the base of a full month; `arrears` have their contributions taken off, and are under 0 when
 * pay is taken back. A month that falls under 0 counts as 0.
 */
export function arrearsIrg(
  reference: DecimalText,
  arrears: DecimalText,
  months: number,
  person: IrgCase,
  paidOn: string,
): ArrearsIrg {
  const scale = irgScale(paidOn);
  if (!Number.isInteger(months) || months < 1) throw new JibayaError('months must be 1 or more', 'INVALID_INPUT');
  requireMonths(months);
  const month = fraction(reference, 'reference');
  const perMonth = multiply(fraction(arrears, 'arrears'), [1n, BigInt(months)]);
  const without = monthlyIrgOf(month, person, scale);
  const withThem = monthlyIrgOf(most(ZERO, add(month, perMonth)), person, scale);
  return {
    perMonth: toText(perMonth),
    with: withThem,
    without,
    tax: toDinar(multiply(subtract(fromDinar(withThem.tax), fromDinar(without.tax)), ratio(months)), 'arrears'),
  };
}
