import { Dinar } from '@bakissation/dinar';
import { JibayaError } from './errors.js';
import { getRates } from './rates/index.js';
import { maxDinar, minDinar, monthsBegun, requireNonNegative } from './internal.js';
import type { RegistrationKind } from './types.js';

const RATE_NAMES = {
  'property-sale': 'propertySale',
  donation: 'donation',
  'succession-close-family': 'successionCloseFamily',
  'succession-others': 'succession',
  'share-transfer': 'shareTransfer',
  'real-estate-exchange': 'realEstateExchange',
  'company-contribution': 'companyContribution',
  'joint-stock-contribution': 'companyContribution',
  'capitalised-profits': 'capitalisedProfits',
  'joint-stock-capitalised-profits': 'capitalisedProfits',
} as const satisfies Record<RegistrationKind, string>;

/**
 * Proportional registration duty (Code de l'Enregistrement): property sale 5% (Art. 252), donation 5% (Art. 231),
 * succession 3% for an ascendant, a descendant or the spouse and 5% for others (Art. 236), share transfer 2.5%
 * (Art. 218), real-estate exchange 2.5% (Art. 226).
 *
 * On the capital of a company that is formed, extended, transformed or merged, or on what is added to it, 0.5% and
 * DA 1 000 at least; in a joint stock company, from DA 10 000 to DA 300 000 (Art. 248). `capitalised-profits` is for
 * the profits, reserves or provisions put into the capital, at 1% (Art. 250); those that already paid the IBS go by the
 * contribution. The article only changes the rate of the duty of Art. 248: that its limits stay is our reading. An act
 * that also passes goods between the partners, or a debt to the company, is not covered.
 *
 * For a succession, `amount` is "la part nette revenant à chaque ayant droit". Not covered: the donations that are
 * exempt, as between parents and children or spouses (231), and for a succession the home of the deceased, the 3% on
 * the assets of a business that the heirs carry on (236) and the 10% less for each child (238).
 */
export function computeRegistrationDuty(amount: Dinar, kind: RegistrationKind, year: number): Dinar {
  requireNonNegative(amount, 'amount');
  const { enregistrement } = getRates(year);
  if (!Object.hasOwn(RATE_NAMES, kind)) throw new JibayaError(`Unknown kind: ${String(kind)}`, 'UNKNOWN_CATEGORY');
  const duty = amount.percentage(enregistrement[RATE_NAMES[kind]]);
  switch (kind) {
    case 'company-contribution':
    case 'capitalised-profits':
      return maxDinar(duty, Dinar.fromDinars(enregistrement.companyMinimum));
    case 'joint-stock-contribution':
    case 'joint-stock-capitalised-profits':
      return maxDinar(
        minDinar(duty, Dinar.fromDinars(enregistrement.jointStockMaximum)),
        Dinar.fromDinars(enregistrement.jointStockMinimum),
      );
    default:
      return duty;
  }
}

/**
 * A fixed registration duty (droit fixe): DA 1 500 for an act that no article taxes (Art. 208), 3 000 for the end of a
 * company (Art. 212), 1 500 000 for the licence of a liaison office (Art. 212 bis).
 */
export function registrationFixedDuty(tier: 'mid' | 'high' | 'major', year: number): Dinar {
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
