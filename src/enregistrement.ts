import { Dinar } from '@bakissation/dinar';
import { JibayaError } from './errors.js';
import { getRates } from './rates/index.js';
import { monthsBegun, requireNonNegative } from './internal.js';
import type { RegistrationKind } from './types.js';

const RATE_NAMES = {
  'property-sale': 'propertySale',
  donation: 'donation',
  'succession-close-family': 'successionCloseFamily',
  'succession-others': 'succession',
  'share-transfer': 'shareTransfer',
  'real-estate-exchange': 'realEstateExchange',
  'company-contribution': 'companyContribution',
} as const satisfies Record<RegistrationKind, string>;

/**
 * Proportional registration duty (Code de l'Enregistrement): property sale 5% (Art. 252), donation 5% (Art. 231),
 * succession 3% for an ascendant, a descendant or the spouse and 5% for others (Art. 236), share transfer 2.5%
 * (Art. 218), real-estate exchange 2.5% (Art. 226), company contribution 1% (Art. 250).
 *
 * For a succession, `amount` is "la part nette revenant à chaque ayant droit". Not covered: the donations that are
 * exempt, as between parents and children or spouses (231), and for a succession the home of the deceased, the 3% on
 * the assets of a business that the heirs carry on (236) and the 10% less for each child (238).
 */
export function computeRegistrationDuty(amount: Dinar, kind: RegistrationKind, year: number): Dinar {
  requireNonNegative(amount, 'amount');
  const { enregistrement } = getRates(year);
  if (!Object.hasOwn(RATE_NAMES, kind)) throw new JibayaError(`Unknown kind: ${String(kind)}`, 'UNKNOWN_CATEGORY');
  return amount.percentage(enregistrement[RATE_NAMES[kind]]);
}

/** A fixed registration duty (droit fixe, Art. 207–212 bis): 10 / 500 / 1 500 / 3 000 / 1 500 000 DA. */
export function registrationFixedDuty(
  tier: 'simple' | 'standard' | 'mid' | 'high' | 'major',
  year: number,
): Dinar {
  const { fixed } = getRates(year).enregistrement;
  if (fixed[tier] === undefined) throw new JibayaError(`Unknown tier: ${tier}`, 'UNKNOWN_CATEGORY');
  return Dinar.fromDinars(fixed[tier]);
}

/**
 * Penalty on an act registered late (Art. 93 Code de l'Enregistrement): 10% for a delay of 1 to 30 days, then 3% for
 * each month, or part of one, 25% of the duty at most. `monthsLate` counts from the end of these 30 days: 0 within
 * them.
 *
 * That the months start after day 30 is our reading: the article says "après le dernier jour", and we found no circular
 * on it.
 */
export function lateRegistrationPenalty(duty: Dinar, monthsLate: number, year: number): Dinar {
  requireNonNegative(duty, 'duty');
  const { enregistrement } = getRates(year);
  const months = monthsBegun(monthsLate, 'monthsLate');
  return duty.percentage(Math.min(enregistrement.lateInterest + enregistrement.lateMonthly * months, enregistrement.lateCap));
}
