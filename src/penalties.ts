import { Dinar } from '@bakissation/dinar';
import { JibayaError } from './errors.js';
import { getRates } from './rates/index.js';
import { monthsBegun, requireNonNegative } from './internal.js';

/**
 * Recovery penalty on a late tax payment (CIDTA Art. 402-2, CTCA Art. 140): 10% once the due date passes, plus 3% for
 * each month, or part of one, 25% at most. `monthsLate` counts from the day the 3% starts, and is 0 before it: the
 * first of the month after the due date (402-2) or, for the VAT, once the first of the second month is over (140). So a
 * VAT due on 20 January and paid on 1 March owes 10%, and 13% from 2 March. For a tax by roll the 3% starts after 30
 * days, and for the IFU after a month (402-1).
 *
 * With a late declaration too, both penalties are brought down to 15% "à condition que le dépôt de la déclaration et
 * le paiement interviennent au plus tard le dernier jour du mois de l'exigibilité": `lateDeclarationCumul` and a
 * month of delay do not go together.
 */
export function computeLatePaymentPenalty(
  taxDue: Dinar,
  options: { monthsLate?: number; lateDeclarationCumul?: boolean } = {},
  year: number,
): Dinar {
  requireNonNegative(taxDue, 'taxDue');
  const { penalties } = getRates(year);
  const months = monthsBegun(options.monthsLate ?? 0, 'monthsLate');
  if (options.lateDeclarationCumul) {
    if (months > 0) throw new JibayaError('the rate of 15% ends with the month of the due date', 'INVALID_INPUT');
    return taxDue.percentage(penalties.recoveryDeclarationCumul);
  }
  return taxDue.percentage(Math.min(penalties.recoveryBase + penalties.recoveryMonthly * months, penalties.recoveryCap));
}

/**
 * Insufficiency-of-declaration penalty (CIDTA Art. 193-1, CTCA Art. 116-I): 10% when the evaded duty ≤ DA 50 000,
 * 15% up to DA 200 000, 25% beyond.
 */
export function computeInsufficiencyPenalty(evaded: Dinar, year: number): Dinar {
  requireNonNegative(evaded, 'evaded');
  const { penalties } = getRates(year);
  const amount = evaded.toDinars();
  const pct =
    amount <= penalties.insufficiencyLowCeiling
      ? penalties.insufficiencyLow
      : amount <= penalties.insufficiencyMidCeiling
        ? penalties.insufficiencyMid
        : penalties.insufficiencyHigh;
  return evaded.percentage(pct);
}
