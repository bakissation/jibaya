import { JibayaError } from '../errors.js';
import type { RateSet } from './types.js';
import { RATES_2025 } from './2025.js';
import { RATES_2026 } from './2026.js';

export type { RateSet, Bracket } from './types.js';
export { RATES_2025, RATES_2026 };

const REGISTRY: Record<number, RateSet> = {
  2025: RATES_2025,
  2026: RATES_2026,
};

/** The most recent Loi de Finances year jibaya has rates for. */
export const LATEST_YEAR = 2026;

/** The rate set of a year. No year is guessed: an unknown one, or none, throws `UNKNOWN_YEAR`. */
export function getRates(year: number): RateSet {
  const rates = Object.hasOwn(REGISTRY, year) ? REGISTRY[year] : undefined;
  if (!rates) {
    const known = Object.keys(REGISTRY).join(', ');
    throw new JibayaError(`No rates for year ${year} (known: ${known})`, 'UNKNOWN_YEAR');
  }
  return rates;
}

/** Years jibaya currently has rate sets for. */
export function supportedYears(): number[] {
  return Object.keys(REGISTRY).map(Number).sort();
}
