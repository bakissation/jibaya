import { Dinar } from '@bakissation/dinar';
import { getRates } from '../rates/index.js';
import { casnos } from '../social.js';
import { corporateTaxDue } from './corporate.js';
import { computeIRG } from '../irg.js';
import { unknownName } from '../internal.js';
import type { IfuActivity } from '../types.js';

export interface SelfEmployedResult {
  tax: Dinar;
  casnos: Dinar;
  total: Dinar;
}

/**
 * Total annual charge for a self-employed person: income tax (IFU on turnover, or IRG on net professional income) +
 * CASNOS (15%). Combines the two systems a freelancer/auto-entrepreneur actually pays.
 *
 * The base of the CASNOS is the professional income or, under the IFU, 25% of the turnover for goods and 35% for
 * services (décret exécutif 15-289 art. 14, written by 24-49). The contribution looks at the year before: `income`
 * stands for the two years here, and {@link casnos} takes another one.
 *
 * An auto-entrepreneur counts as services, and may choose to pay DA 24 000 a year instead (same article). That choice
 * is not made here.
 */
export function selfEmployedAnnual(
  income: Dinar,
  options: { regime?: 'IFU' | 'IRG'; activity?: IfuActivity } = {},
  year: number,
): SelfEmployedResult {
  const { regime = 'IFU', activity = 'services' } = options;
  if (regime !== 'IFU' && regime !== 'IRG') unknownName(regime, 'regime');
  const { goods, services } = getRates(year).social.casnosTurnover;
  const [tax, base] =
    regime === 'IFU'
      ? [corporateTaxDue(income, { regime, activity }, year).due, income.percentage(activity === 'goods' ? goods : services)]
      : [computeIRG(income, {}, year), income];
  const casnosAmount = casnos(base, year);
  return { tax, casnos: casnosAmount, total: tax.add(casnosAmount) };
}
