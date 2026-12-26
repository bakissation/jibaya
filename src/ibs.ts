import { Dinar } from '@bakissation/dinar';
import { getRates } from './rates/index.js';
import { JibayaError } from './errors.js';
import { minDinar, requireNonNegative, valueOf } from './internal.js';
import type { IbsActivity, IbsWithholdingKind } from './types.js';

/**
 * IBS on company profit (Art. 150 CIDTA): 19% production · 23% construction/tourism
 * · 26% other. `reinvested` is the part of the profit of a production put in production equipment during the
 * exercise, taxed at 10% "dans la limite du bénéfice imposable déclaré" (Art. 142 bis).
 */
export function computeIBS(
  profit: Dinar,
  activity: IbsActivity,
  options: { reinvested?: Dinar } = {},
  year: number,
): Dinar {
  requireNonNegative(profit, 'profit');
  const { ibs } = getRates(year);
  const { production, construction, tourism, other } = ibs;
  const rate = valueOf({ production, construction, tourism, other }, activity, 'activity');
  if (options.reinvested === undefined) return profit.percentage(rate);

  requireNonNegative(options.reinvested, 'reinvested');
  if (activity !== 'production') {
    throw new JibayaError('only a production has a reduced rate on what it reinvests', 'INVALID_INPUT');
  }
  const reinvested = minDinar(options.reinvested, profit);
  return reinvested.percentage(ibs.reinvested).add(profit.subtract(reinvested).percentage(rate));
}

/**
 * IBS withholding at source (Art. 150-2): 10% interest · 40% anonymous securities
 * · 20% management contracts · 30% foreign-company service contracts.
 *
 * Not covered: the 10% of the foreign companies of sea transport, the 15% on the products of shares of a company without
 * an establishment in Algeria, the 5% on the profits given out that already paid the IBS or are exempt from it (all in
 * Art. 150-2), and the 20% on the gains on shares of such a company (149 bis, 150-3).
 *
 * To the centime, interest too: its article (155) sends to Art. 123 and 124, and not to Art. 126, which rounds the one of
 * {@link computeInterestTax}.
 */
export function computeIBSWithholding(amount: Dinar, kind: IbsWithholdingKind, year: number): Dinar {
  requireNonNegative(amount, 'amount');
  const { withholding } = getRates(year).ibs;
  const rates = {
    interest: withholding.interest,
    'anonymous-securities': withholding.anonymousSecurities,
    management: withholding.management,
    'foreign-services': withholding.foreignServices,
  };
  return amount.percentage(valueOf(rates, kind, 'kind'));
}
