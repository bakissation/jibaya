import { Dinar } from '@bakissation/dinar';
import { guard, requireNonNegative } from '../internal.js';
import { computeSalaryIRG } from '../irg.js';
import { LATEST_YEAR, getRates } from '../rates/index.js';
import { cacobatph, cnasEmployee, cnasEmployer, fnpos } from '../social.js';
import type { Payslip } from '../types.js';

export interface PayrollOptions {
  disabled?: boolean;
  retiree?: boolean;
  btph?: boolean;
}

/**
 * Build a full monthly payslip from a gross salary. Encodes the correct order:
 * the CNAS employee share (9%) comes off first, then IRG is computed on the
 * resulting taxable salary. Also returns the employer-side cost.
 *
 * With `btph`, the employee also pays 0.375% for bad weather (décret exécutif 97-46, art. 3). It comes off
 * after the tax: Art. 73 CIDTA takes only pension and social insurance off the taxable salary.
 */
export function payroll(grossMonthly: Dinar, options: PayrollOptions = {}, year: number = LATEST_YEAR): Payslip {
  const gross = grossMonthly;
  const cnasEmp = cnasEmployee(gross, year);
  const taxableAfterCnas = gross.subtract(cnasEmp);
  const irg = computeSalaryIRG(taxableAfterCnas, options, year);
  const badWeather = options.btph ? gross.percentage(getRates(year).social.btphSurcharge) : Dinar.zero();
  const net = taxableAfterCnas.subtract(irg).subtract(badWeather);
  const employerCnas = cnasEmployer(gross, { btph: options.btph }, year);
  const housing = fnpos(gross, year);
  const caco = options.btph ? cacobatph(gross, year) : Dinar.zero();
  return {
    gross,
    cnasEmployee: cnasEmp,
    taxableAfterCnas,
    irg,
    badWeatherEmployee: badWeather,
    net,
    cnasEmployer: employerCnas,
    fnpos: housing,
    cacobatph: caco,
    employerCost: guard('grossMonthly', () => gross.add(employerCnas).add(housing).add(caco)),
  };
}

/**
 * Inverse of {@link payroll}: find the gross salary that yields a target net, returning the full payslip.
 * The tax is that of the base cut to 10 DA, so the net falls back a little every 10 DA and two salaries may
 * give the same one: the highest is returned.
 */
export function grossFromNet(netTarget: Dinar, options: PayrollOptions = {}, year: number = LATEST_YEAR): Payslip {
  requireNonNegative(netTarget, 'netTarget');
  return guard('netTarget', () => {
    // More than half of a salary is always left, so this one is high enough.
    let slip = payroll(netTarget.multiply(2), options, year);
    // A centime more of gross adds one of net at most: no salary between this one and the next gives the target.
    while (slip.net.greaterThan(netTarget)) {
      slip = payroll(slip.gross.subtract(slip.net.subtract(netTarget)), options, year);
    }
    return slip;
  });
}

export interface PayrollBatch {
  payslips: Payslip[];
  totals: {
    gross: Dinar;
    cnasEmployee: Dinar;
    irg: Dinar;
    badWeatherEmployee: Dinar;
    net: Dinar;
    cnasEmployer: Dinar;
    fnpos: Dinar;
    employerCost: Dinar;
  };
}

/** Run payroll for many employees and sum the figures an employer must remit. */
export function payrollBatch(
  employees: { gross: Dinar; options?: PayrollOptions }[],
  year?: number,
): PayrollBatch {
  const payslips = employees.map((e) => payroll(e.gross, e.options ?? {}, year));
  const total = (part: keyof PayrollBatch['totals']): Dinar =>
    guard('employees', () => Dinar.sum(payslips.map((payslip) => payslip[part])));
  return {
    payslips,
    totals: {
      gross: total('gross'),
      cnasEmployee: total('cnasEmployee'),
      irg: total('irg'),
      badWeatherEmployee: total('badWeatherEmployee'),
      net: total('net'),
      cnasEmployer: total('cnasEmployer'),
      fnpos: total('fnpos'),
      employerCost: total('employerCost'),
    },
  };
}
