import type { Dinar } from '@bakissation/dinar';
import {
  computeDividendTax,
  computeInterestTax,
  computeRealEstateGainTax,
  computeRentalIRG,
  computeSecuritiesGainTax,
} from '../irg.js';
import { unknownName } from '../internal.js';
import type { RentalUse } from '../types.js';

/** Net dividend after the RCM withholding (10% in 2026, for who has a tax home in Algeria: {@link computeDividendTax}). */
export function dividendNet(gross: Dinar, year: number): Dinar {
  return gross.subtract(computeDividendTax(gross, year));
}

/**
 * Net interest after withholding (créances 10% / anonymous 50% / savings 1 and 10%), which is DA 10 at least: under 0 for
 * an interest that is less.
 */
export function interestNet(gross: Dinar, options: { anonymous?: boolean; savings?: boolean } = {}, year: number): Dinar {
  return gross.subtract(computeInterestTax(gross, options, year));
}

/** Net proceeds of a capital gain after the libératoire tax. */
export function capitalGainNet(
  gain: Dinar,
  options: { type: 'real-estate'; principalResidence?: boolean } | { type: 'securities'; reinvest?: boolean },
  year: number,
): Dinar {
  switch (options.type) {
    case 'real-estate':
      return gain.subtract(computeRealEstateGainTax(gain, { principalResidence: options.principalResidence }, year));
    case 'securities':
      return gain.subtract(computeSecuritiesGainTax(gain, { reinvest: options.reinvest }, year));
    default:
      return unknownName((options as { type: unknown }).type, 'type');
  }
}

/** Net rental income after the libératoire IRG (Art. 104-II-2). */
export function rentalIncomeNet(grossRent: Dinar, options: { use: RentalUse }, year: number): Dinar {
  return grossRent.subtract(computeRentalIRG(grossRent, options, year));
}
