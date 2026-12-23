import { Dinar } from '@bakissation/dinar';
import { da, inForce, type DecimalText, type LawRef, type Validity } from './law.js';

/** The guaranteed minimum wage (SNMG). */
export interface MinimumWage {
  month: Dinar;
  /** For an hour, as the decree prints it: 18 000 / 173.33 is 103.85, the decree says 103.84. */
  hour: Dinar;
  /** The hours of that month. */
  monthHours: DecimalText;
  validity: Validity;
  law: LawRef;
}

const row = (month: number, hourCentimes: number, from: string, to: string, decree: string): MinimumWage => ({
  month: da(month),
  hour: Dinar.fromCentimes(hourCentimes),
  monthHours: '173.33',
  validity: { from, to },
  law: { text: decree, article: '1, 3', writtenBy: decree },
});

const ROWS: readonly MinimumWage[] = [
  row(18_000, 10_384, '2012-01-01', '2020-05-31', 'Décret présidentiel 11-407'),
  // Published in April 2021, in force since June 2020.
  row(20_000, 11_538, '2020-06-01', '2025-12-31', 'Décret présidentiel 21-137'),
  row(24_000, 13_846, '2026-01-01', '2026-12-31', 'Décret présidentiel 26-01'),
];

/** The minimum wage on a day. Throws `UNKNOWN_DAY` when no text read covers it. */
export function minimumWage(on: string): MinimumWage {
  return inForce(ROWS, on);
}
