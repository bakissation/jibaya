import { Dinar } from '@bakissation/dinar';
import { JibayaError } from '../errors.js';
import { maxDinar, requireNonNegative } from '../internal.js';
import { requireInForce } from './law.js';

/** CIDTA 196 ter. */
const EMPLOYEES_FOR_TRAINING_TAX = 20;

/** Half a year of an employer. */
export interface HalfYear {
  /** The gross pay of the half-year, before contributions and tax. */
  payroll: Dinar;
  trainingSpent: Dinar;
  /** Spent on apprenticeship and on interns. */
  apprenticeshipSpent: Dinar;
  employees: number;
}

/** The two training taxes. A return is due even when both are 0. */
export interface TrainingTaxes {
  training: Dinar;
  apprenticeship: Dinar;
  /** Whether the employer is too small for the first one. Nobody is for the second. */
  trainingExempt: boolean;
}

/**
 * The training taxes of a half-year: for each, 1% of the payroll less what was spent, never under 0
 * (CIDTA 196 bis to 196 quinquiès).
 */
export function trainingTaxes(halfYear: HalfYear, on: string): TrainingTaxes {
  requireInForce({ from: '2026-01-01', to: '2026-12-31' }, on);
  // A count that is forgotten would leave the small employer without its exemption.
  if (!Number.isInteger(halfYear?.employees) || halfYear.employees < 0) {
    throw new JibayaError('employees must be a whole number, 0 or more', 'INVALID_INPUT');
  }
  requireNonNegative(halfYear.trainingSpent, 'trainingSpent');
  requireNonNegative(halfYear.apprenticeshipSpent, 'apprenticeshipSpent');
  const onePercent = requireNonNegative(halfYear.payroll, 'payroll').percentage(1);
  const due = (spent: Dinar): Dinar => maxDinar(Dinar.zero(), onePercent.subtract(spent));
  const trainingExempt = halfYear.employees < EMPLOYEES_FOR_TRAINING_TAX;
  return {
    training: trainingExempt ? Dinar.zero() : due(halfYear.trainingSpent),
    apprenticeship: due(halfYear.apprenticeshipSpent),
    trainingExempt,
  };
}
