import { Dinar } from '@bakissation/dinar';
import { computeIBS } from '../ibs.js';
import { computeIFU } from '../ifu.js';
import { getRates } from '../rates/index.js';
import { floorToDinar, maxDinar, requireNonNegative } from '../internal.js';
import type { CorporateTax, IbsActivity, IfuActivity, InstallmentSchedule } from '../types.js';

export type CorporateInput =
  | { regime: 'IBS'; activity: IbsActivity; reinvested?: boolean }
  | { regime: 'IFU'; activity: IfuActivity };

/**
 * Corporate income tax due: computes IBS (on profit) or IFU (on turnover) and
 * applies the IFU minimum d'imposition (Art. 365 bis — DA 30 000, or DA 10 000
 * for auto-entrepreneurs). Returns the computed amount, the floor, and what's due.
 */
export function corporateTaxDue(base: Dinar, options: CorporateInput, year?: number): CorporateTax {
  if (options.regime === 'IBS') {
    const computed = computeIBS(base, options.activity, { reinvested: options.reinvested }, year);
    return { regime: 'IBS', computed, minimum: Dinar.zero(), due: computed };
  }
  const computed = computeIFU(base, options.activity, year);
  const { ifu } = getRates(year);
  const minimum = Dinar.fromDinars(
    options.activity === 'auto-entrepreneur' ? ifu.minimumAutoEntrepreneur : ifu.minimum,
  );
  return { regime: 'IFU', computed, minimum, due: maxDinar(computed, minimum) };
}

/**
 * The acomptes of the IBS paid during a year (Art. 356-2 and 356-3): three of 30% of the tax on the last closed
 * exercise, "arrondi au dinar inférieur", with the last day to pay each. `solde` is what they leave of that same
 * tax, down to the dinar too (Art. 356-6); the balance really owed is the one of the tax of the year.
 */
export function ibsInstallments(referenceTax: Dinar, year?: number): InstallmentSchedule {
  requireNonNegative(referenceTax, 'referenceTax');
  const { rate, dueOn } = getRates(year).acomptes;
  const amount = floorToDinar(referenceTax.percentage(rate, 'floor'));
  const acomptes = dueOn.map(({ month, day }) => ({ month, day, amount }));
  const paid = Dinar.sum(acomptes.map((acompte) => acompte.amount));
  return { acomptes, solde: floorToDinar(referenceTax.subtract(paid)) };
}
