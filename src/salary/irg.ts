import { Dinar } from '@bakissation/dinar';
import { JibayaError } from '../errors.js';
import {
  ZERO,
  add,
  cutTo,
  fraction,
  fromDinar,
  isLess,
  least,
  most,
  multiply,
  percentOf,
  ratio,
  round,
  subtract,
  toDinar,
  toText,
  type Fraction,
} from './fraction.js';
import { requireInForce, type DecimalText } from './law.js';
import { STATUSES, requireScale, type IrgScale, type IrgStatus, type SalaryBracket } from './scales.js';

/** The person whose tax is calculated. */
export interface IrgCase {
  status: IrgStatus;
  /** Only the scales before 2008 ask. */
  married: boolean;
  /** The share of the tax that comes off, from 0 to 1: the one of {@link southernReduction}, else `'0'`. */
  reduction: DecimalText;
}

/** The tax of a full month, and the parts it is made of. A part that has no end keeps fifteen decimals. */
export interface MonthlyIrg {
  /** The base cut down to 10 DA, or to 1 DA when it is under 10 DA (CIDTA 324-1). */
  cutBase: Dinar;
  /** The tax of the brackets. */
  scaleTax: DecimalText;
  /** What the abatement takes off, before it is held to the tax itself. */
  abatement: DecimalText;
  /** The tax after the abatement and the relief. */
  afterRelief: DecimalText;
  /** The tax after the reduction of the person. */
  afterReduction: DecimalText;
  /**
   * The tax due: to the nearest 0.10 DA, a half up (CIDTA 324-1). A tax collected is rounded to the dinar when it is
   * paid (LF 2016 art. 36), which is not done here.
   */
  tax: Dinar;
}

/** Teaching, research, supervision or assistance paid by the hour (10%), or any other occasional intellectual work (15%). */
export type OccasionalWork = 'teaching-research-or-assistance' | 'other-intellectual';

/** In percent (CIDTA 104 II-3 c). */
export const OCCASIONAL: Readonly<Record<OccasionalWork, DecimalText>> = {
  'teaching-research-or-assistance': '10',
  'other-intellectual': '15',
};

const ONE = ratio(1);

/**
 * The tax on the pay of a full month, contributions already taken off (CIDTA 104 II-3 a; 104 before 2022).
 * For a part of a month, give the base brought to the month and multiply the tax by the same part. An amount is
 * first taken to 15 decimals: the noise of a division, 30 009.999...96 for 30 010, would lower the base by 10 DA.
 *
 * Throws `UNKNOWN_CATEGORY` for a status that is unknown or missing, and for a scale that {@link irgScale} or
 * {@link irgScaleById} did not give.
 */
export function monthlyIrg(monthBase: DecimalText, person: IrgCase, scale: IrgScale): MonthlyIrg {
  return monthlyIrgOf(fraction(monthBase, 'monthBase'), person, scale);
}

export function monthlyIrgOf(monthBase: Fraction, person: IrgCase, scale: IrgScale): MonthlyIrg {
  requireScale(scale);
  if (!person) throw new JibayaError('person is missing', 'INVALID_INPUT');
  if (!STATUSES.includes(person.status)) {
    throw new JibayaError(`Unknown status ${String(person.status)}`, 'UNKNOWN_CATEGORY');
  }
  if (typeof person.married !== 'boolean') throw new JibayaError('married must be true or false', 'INVALID_INPUT');
  const reduction = fraction(person.reduction, 'reduction');
  if (isLess(reduction, ZERO) || isLess(ONE, reduction)) {
    throw new JibayaError('reduction must be between 0 and 1', 'INVALID_INPUT');
  }
  const base = cut(monthBase);
  const cutBase = toDinar(base, 'base');
  if (cutBase.lessThanOrEqual(scale.exemptUpTo)) {
    return { cutBase, scaleTax: '0', abatement: '0', afterRelief: '0', afterReduction: '0', tax: Dinar.zero() };
  }

  const scaleTax = bracketTax(base, scale.brackets);
  const rule =
    'single' in scale.abatements ? scale.abatements[person.married ? 'married' : 'single'] : scale.abatements;
  const abatement = most(fromDinar(rule.least), least(fromDinar(rule.most), percentOf(scaleTax, rule.percent)));
  const afterAbatement = most(ZERO, subtract(scaleTax, abatement));
  const afterRelief = relieved(afterAbatement, cutBase, person.status, scale);
  const afterReduction = multiply(afterRelief, subtract(ONE, reduction));
  return {
    cutBase,
    scaleTax: toText(scaleTax),
    abatement: toText(abatement),
    afterRelief: toText(afterRelief),
    afterReduction: toText(afterReduction),
    tax: toDinar(round(afterReduction, 1), 'base'),
  };
}

/**
 * The tax on pay that is not monthly, contributions already taken off: 10% of the whole, without
 * exemption, scale or abatement (CIDTA 67-4 and 104 II-3 b).
 */
export function nonMonthlyIrg(taxable: DecimalText, on: string): Dinar {
  // LF 2010 art. 6 is the first text read with this rate and "sans application d'abattement"; then
  // LF 2020 art. 17, LF 2021 art. 12, LF 2022 art. 31.
  requireInForce({ from: '2010-01-01', to: '2026-12-31' }, on);
  return flat(taxable, '10');
}

/** The tax on occasional intellectual work, which settles the income tax on it (CIDTA 67-5, 104 II-3 c). */
export function occasionalIrg(gross: DecimalText, work: OccasionalWork, on: string): Dinar {
  // LF 2020 art. 17 is the first text with the two rates; then LF 2021 art. 12, LF 2022 art. 31. From 2010
  // to 2019 there was one rate of 10 %, final up to a yearly limit: another rule.
  requireInForce({ from: '2020-01-01', to: '2026-12-31' }, on);
  if (!Object.hasOwn(OCCASIONAL, work)) throw new JibayaError(`Unknown work ${String(work)}`, 'UNKNOWN_CATEGORY');
  return flat(gross, OCCASIONAL[work]);
}

function relieved(tax: Fraction, cutBase: Dinar, status: IrgStatus, scale: IrgScale): Fraction {
  const relief = scale.reliefs.find(
    ({ statuses, from, below }) =>
      statuses.includes(status) && from.lessThanOrEqual(cutBase) && cutBase.lessThan(below),
  );
  switch (relief?.rule.kind) {
    case undefined:
      return tax;
    case 'exempt':
      return ZERO;
    case 'share':
      return subtract(tax, least(percentOf(tax, relief.rule.percent), fromDinar(relief.rule.most)));
    case 'linear':
      return most(ZERO, subtract(multiply(tax, ratio(...relief.rule.times)), ratio(...relief.rule.less)));
  }
}

function flat(base: DecimalText, percent: DecimalText): Dinar {
  const whole = cut(fraction(base, 'base'));
  toDinar(whole, 'base');
  return toDinar(round(percentOf(whole, percent), 1), 'base');
}

/** CIDTA 324-1: down to the dinar under ten dinars, else down to ten dinars. */
function cut(base: Fraction): Fraction {
  if (isLess(base, ZERO)) throw new JibayaError('base must not be negative', 'INVALID_INPUT');
  // A base brought to the month is a quotient: 30 010 may arrive with nines to its last digit.
  const near = round(base, 15);
  return cutTo(near, isLess(near, ratio(10)) ? 1n : 10n);
}

function bracketTax(base: Fraction, brackets: readonly SalaryBracket[]): Fraction {
  let tax = ZERO;
  for (const [at, { above, percent }] of brackets.entries()) {
    const from = fromDinar(above);
    if (!isLess(from, base)) break;
    const next = brackets[at + 1];
    const upTo = next ? least(base, fromDinar(next.above)) : base;
    tax = add(tax, percentOf(subtract(upTo, from), percent));
  }
  return tax;
}
