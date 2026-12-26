import { Dinar } from '@bakissation/dinar';
import { getRates } from './rates/index.js';
import { maxDinar, minDinar, requireNonNegative } from './internal.js';

/** Employee social-security contribution (CNAS): 9% of the gross salary (décret exécutif 15-236). */
export function cnasEmployee(gross: Dinar, year: number): Dinar {
  requireNonNegative(gross, 'gross');
  return gross.percentage(getRates(year).social.cnasEmployee);
}

/**
 * Employer social-security contribution: 25% + the 0.5% that the fund for social works owes the pension
 * branch (décret exécutif 15-236), plus a 0.375% surcharge in BTPH sectors managed by CACOBATPH. The other
 * 0.5% of that fund, for housing, is {@link fnpos}.
 */
export function cnasEmployer(gross: Dinar, options: { btph?: boolean } = {}, year: number): Dinar {
  requireNonNegative(gross, 'gross');
  const { social } = getRates(year);
  let rate = social.cnasEmployer + social.socialFund;
  if (options.btph) rate += social.btphSurcharge;
  return gross.percentage(rate);
}

/** Housing-fund contribution (FNPOS), paid by the employer: 0.5% of gross (décret exécutif 94-186, art. 3). */
export function fnpos(gross: Dinar, year: number): Dinar {
  requireNonNegative(gross, 'gross');
  return gross.percentage(getRates(year).social.fnpos);
}

/** Per-branch breakdown of the CNAS contribution (employer + employee shares). */
export function cnasBreakdown(
  gross: Dinar,
  year: number,
): { branch: string; employer: Dinar; employee: Dinar }[] {
  requireNonNegative(gross, 'gross');
  return getRates(year).social.cnasBranches.map((b) => ({
    branch: b.branch,
    employer: gross.percentage(b.employer),
    employee: gross.percentage(b.employee),
  }));
}

/**
 * CASNOS contribution for the self-employed (décret exécutif 15-289 art. 14), the one due on 1 January of the year:
 * 15% of the annual income, taken as 216 000 at least and 4 320 000 at most. That is 1 and 20 times a year of the
 * minimum wage, at the reference of 18 000 a month (décret exécutif 20-240 art. 2) and not at the wage in force.
 *
 * Décret exécutif 26-257 of 15 July 2026 (JO 53 of 23 July 2026) goes back to the wage in force, for what is due after
 * it. For 2026 this function gives what was due on 1 January: 32 400 at least and 648 000 at most.
 *
 * `annualIncome` is the professional income declared the year before. Under the IFU it is 25% of the turnover of that
 * year for goods, 35% for services (same article 14, written by décret exécutif 24-49): give that part, not the turnover.
 */
export function casnos(annualIncome: Dinar, year: number): Dinar {
  requireNonNegative(annualIncome, 'annualIncome');
  const { social } = getRates(year);
  const floor = Dinar.fromDinars(social.casnosMinIncome);
  const ceil = Dinar.fromDinars(social.casnosMaxIncome);
  const base = minDinar(maxDinar(annualIncome, floor), ceil);
  return base.percentage(social.casnos);
}

/** CACOBATPH paid-leave contribution for BTPH employers: 12.21% of gross (décret 97-46). */
export function cacobatph(gross: Dinar, year: number): Dinar {
  requireNonNegative(gross, 'gross');
  return gross.percentage(getRates(year).social.cacobatph);
}
