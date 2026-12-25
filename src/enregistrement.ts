import { Dinar } from '@bakissation/dinar';
import { JibayaError } from './errors.js';
import { getRates } from './rates/index.js';
import { monthsBegun, requireNonNegative } from './internal.js';
import type { RegistrationKind } from './types.js';

/**
 * Proportional registration duty (Code de l'Enregistrement): property sale 5%
 * (Art. 252), donation/succession 5% (Art. 231), share transfer 2.5% (Art. 218),
 * real-estate exchange 2.5% (Art. 226), company contribution 1% (Art. 250).
 */
export function computeRegistrationDuty(amount: Dinar, kind: RegistrationKind, year?: number): Dinar {
  requireNonNegative(amount, 'amount');
  const { enregistrement } = getRates(year);
  const rate =
    kind === 'property-sale'
      ? enregistrement.propertySale
      : kind === 'donation'
        ? enregistrement.donation
        : kind === 'succession'
          ? enregistrement.succession
          : kind === 'share-transfer'
            ? enregistrement.shareTransfer
            : kind === 'real-estate-exchange'
              ? enregistrement.realEstateExchange
              : enregistrement.companyContribution;
  return amount.percentage(rate);
}

/** A fixed registration duty (droit fixe, Art. 207–212 bis): 10 / 500 / 1 500 / 3 000 / 1 500 000 DA. */
export function registrationFixedDuty(
  tier: 'simple' | 'standard' | 'mid' | 'high' | 'major',
  year?: number,
): Dinar {
  const { fixed } = getRates(year).enregistrement;
  if (fixed[tier] === undefined) throw new JibayaError(`Unknown tier: ${tier}`, 'UNKNOWN_CATEGORY');
  return Dinar.fromDinars(fixed[tier]);
}

/**
 * Penalty on an act registered late (Art. 93 Code de l'Enregistrement): 10% for a delay of 1 to 30 days, then 3% for
 * each month, or part of one, 25% of the duty at most. `monthsLate` counts from the end of these 30 days: 0 within
 * them.
 */
export function lateRegistrationPenalty(duty: Dinar, monthsLate: number, year?: number): Dinar {
  requireNonNegative(duty, 'duty');
  const { enregistrement } = getRates(year);
  const months = monthsBegun(monthsLate, 'monthsLate');
  return duty.percentage(Math.min(enregistrement.lateInterest + enregistrement.lateMonthly * months, enregistrement.lateCap));
}
