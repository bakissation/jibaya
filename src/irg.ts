import { Dinar } from '@bakissation/dinar';
import { JibayaError } from './errors.js';
import { getRates, supportedYears } from './rates/index.js';
import { applyBrackets, minDinar, requireNonNegative } from './internal.js';
import { add, cutTo, fromDinar, most, percentOf, ratio, toDinar, type Fraction } from './salary/fraction.js';
import { irgScale, monthlyIrg, occasionalIrg, type IrgCase, type OccasionalWork } from './salary/index.js';
import type { RentalUse } from './types.js';

const inDinars = (amount: Dinar): string => {
  const digits = String(amount.toCentimes()).padStart(3, '0');
  return `${digits.slice(0, -2)}.${digits.slice(-2)}`;
};

/** The options have no default either: a status that is forgotten would go unseen too. */
function requireOptions<T>(options: T): T {
  if (!options) throw new JibayaError('options are missing', 'INVALID_INPUT');
  return options;
}

/** The year has no default here: a salary of 2025 taxed by the text of 2026 would go unseen. */
function firstDay(year: number): string {
  if (!supportedYears().includes(year)) throw new JibayaError(`No rates for year ${year}`, 'UNKNOWN_YEAR');
  return `${year}-01-01`;
}

/**
 * IRG on an annual taxable income via the progressive barème (Art. 104 CIDTA).
 * Joint filing applies a 10% abattement to the taxable base first.
 */
export function computeIRG(
  annualTaxable: Dinar,
  options: { jointFiling?: boolean } = {},
  year: number,
): Dinar {
  requireNonNegative(annualTaxable, 'annualTaxable');
  const { irg } = getRates(year);
  const base = options.jointFiling
    ? annualTaxable.subtract(annualTaxable.percentage(irg.jointFilingAbatement))
    : annualTaxable;
  return applyBrackets(base, irg.brackets);
}

/**
 * Monthly IRG withholding on a salary (Art. 104-II-3 + Art. 128). Input is the monthly **taxable** salary
 * (gross minus the CNAS employee share); {@link payroll} does that subtraction for you. The tax of
 * {@link monthlyIrg} on the scale of the year, for the callers of the earlier versions.
 */
export function computeSalaryIRG(
  monthlyTaxable: Dinar,
  options: { disabled?: boolean; retiree?: boolean },
  year: number,
): Dinar {
  requireNonNegative(monthlyTaxable, 'monthlyTaxable');
  const scale = irgScale(firstDay(year));
  const { disabled, retiree } = requireOptions(options);
  const status = disabled ? 'disabled-worker' : retiree ? 'general-scheme-retiree' : 'ordinary';
  const person: IrgCase = { status, married: false, reduction: '0' };
  return monthlyIrg(inDinars(monthlyTaxable), person, scale).tax;
}

/**
 * Libératoire IRG on gross rental income (Art. 104-II-2). At or below the
 * DA 1 800 000 ceiling the rate depends on the use; above it, a 7% provisional rate.
 */
export function computeRentalIRG(grossRent: Dinar, options: { use: RentalUse }, year: number): Dinar {
  requireNonNegative(grossRent, 'grossRent');
  const { irg } = getRates(year);
  if (grossRent.toDinars() > irg.rentalLiberatoireCeiling) {
    return grossRent.percentage(irg.rentalProvisional);
  }
  const rate =
    options.use === 'habitation'
      ? irg.rental.habitation
      : options.use === 'agricultural'
        ? irg.rental.agricultural
        : options.use === 'non-bati'
          ? irg.rental.nonBati
          : irg.rental.commercial;
  return grossRent.percentage(rate);
}

/**
 * Libératoire IRG on occasional income (Art. 104-II-3 c). The tax of {@link occasionalIrg} in the
 * year, for the callers of the earlier versions.
 */
export function computeOccasionalIncomeTax(amount: Dinar, options: { kind: OccasionalWork }, year: number): Dinar {
  requireNonNegative(amount, 'amount');
  const day = firstDay(year);
  return occasionalIrg(inDinars(amount), requireOptions(options).kind, day);
}

/**
 * Withholding on dividends / share income (Art. 104-II-4): 10% (2026), 15% (2025).
 *
 * The 10% are for an individual whose tax home is in Algeria. The others stay at 15% (Art. 104-III, DGI circular 08 of
 * 4 March 2026), which this function does not give.
 */
export function computeDividendTax(amount: Dinar, year: number): Dinar {
  requireNonNegative(amount, 'amount');
  return amount.percentage(getRates(year).irg.dividend);
}

const TEN = ratio(10);

/**
 * Art. 126: "arrondi à la dizaine de dinars la plus voisine, les fractions inférieures à 5 DA étant négligées", and "le
 * minimum de perception est fixé à 10 DA".
 */
function toTenDinars(tax: Fraction): Dinar {
  return toDinar(most(TEN, cutTo(add(tax, ratio(5)), 10n)), 'amount');
}

/**
 * Withholding on interest income (Art. 104-II-4). Default créances/dépôts 10%;
 * anonymous securities 50%; savings accounts 1% up to DA 50 000 then 10% above.
 *
 * To the nearest DA 10, and DA 10 at least (Art. 126), so that a payment under DA 10 is taxed more than it is worth.
 * Without interest nothing is due.
 */
export function computeInterestTax(
  amount: Dinar,
  options: { anonymous?: boolean; savings?: boolean } = {},
  year: number,
): Dinar {
  requireNonNegative(amount, 'amount');
  const { irg } = getRates(year);
  if (amount.isZero()) return Dinar.zero();
  const at = (part: Dinar, rate: number): Fraction => percentOf(fromDinar(part), String(rate));
  if (options.anonymous) return toTenDinars(at(amount, irg.anonymousSecurities));
  if (options.savings) {
    const low = minDinar(amount, Dinar.fromDinars(irg.savingsThreshold));
    return toTenDinars(add(at(low, irg.savingsLow), at(amount.subtract(low), irg.savingsHigh)));
  }
  return toTenDinars(at(amount, irg.interest));
}

/** IRG on a real-estate capital gain (Art. 77): 15%, halved for the principal residence. */
export function computeRealEstateGainTax(gain: Dinar, options: { principalResidence?: boolean } = {}, year: number): Dinar {
  requireNonNegative(gain, 'gain');
  const { irg } = getRates(year);
  let tax = gain.percentage(irg.realEstateGain);
  if (options.principalResidence) tax = tax.subtract(tax.percentage(irg.realEstateGainPrimaryReduction));
  return tax;
}

/**
 * IRG on a securities capital gain (Art. 77 bis): 15%, or 5% with a reinvestment commitment. An individual whose tax
 * home is abroad pays 20% (Art. 104-III), which this function does not give.
 */
export function computeSecuritiesGainTax(gain: Dinar, options: { reinvest?: boolean } = {}, year: number): Dinar {
  requireNonNegative(gain, 'gain');
  const { irg } = getRates(year);
  return gain.percentage(options.reinvest ? irg.securitiesGainReinvested : irg.securitiesGain);
}
