import { Dinar } from '@bakissation/dinar';
import { computeIBS } from '../ibs.js';
import { computeIFU } from '../ifu.js';
import { getRates } from '../rates/index.js';
import { floorToDinar, maxDinar, requireAmount, requireNonNegative, unknownName } from '../internal.js';
import type { CorporateTax, IbsActivity, IfuActivity, InstallmentSchedule } from '../types.js';

export type CorporateInput =
  | { regime: 'IBS'; activity: IbsActivity; reinvested?: Dinar }
  | { regime: 'IFU'; activity: IfuActivity };

/**
 * Corporate income tax due: computes IBS (on profit) or IFU (on turnover) and applies the minimum
 * d'imposition: DA 10 000 for the IBS (Art. 356-9), DA 30 000 for the IFU, or DA 10 000 for auto-entrepreneurs
 * (Art. 365 bis). Returns the computed amount, the floor, and what's due. The minimum of the IBS is owed "quel que
 * soit le résultat réalisé": a loss, under 0, owes it too.
 */
export function corporateTaxDue(base: Dinar, options: CorporateInput, year: number): CorporateTax {
  if (options.regime === 'IBS') {
    const profit = maxDinar(requireAmount(base, 'base'), Dinar.zero());
    const computed = computeIBS(profit, options.activity, { reinvested: options.reinvested }, year);
    const minimum = Dinar.fromDinars(getRates(year).ibs.minimum);
    return { regime: 'IBS', computed, minimum, due: maxDinar(computed, minimum) };
  }
  if (options.regime !== 'IFU') unknownName((options as CorporateInput).regime, 'regime');
  const computed = computeIFU(base, options.activity, year);
  const { ifu } = getRates(year);
  const minimum = Dinar.fromDinars(
    options.activity === 'auto-entrepreneur' ? ifu.minimumAutoEntrepreneur : ifu.minimum,
  );
  return { regime: 'IFU', computed, minimum, due: maxDinar(computed, minimum) };
}

/**
 * The acomptes of the IBS paid during a year (Art. 356-2 and 356-3): three of 30% of `referenceTax`, "arrondi au
 * dinar inférieur", with the last day to pay each. `solde` is what they leave of that same tax, down to the dinar too
 * (Art. 356-6); the balance really owed is the one of the tax of the year.
 *
 * The caller chooses the year of `referenceTax`. It is the last closed one, but an acompte that falls between the
 * closing and the end of the time to declare, 30 April (Art. 151), takes the year before, "dont le délai de
 * déclaration est expiré". So March 2026 is on the tax of 2024, June and November on the one of 2025, and June makes up
 * for March: with 100 000 for 2024 and 260 000 for 2025, 30 000 in March, then 78 000 + 48 000 in June.
 */
export function ibsInstallments(referenceTax: Dinar, year: number): InstallmentSchedule {
  requireNonNegative(referenceTax, 'referenceTax');
  const { rate, dueOn } = getRates(year).acomptes;
  const amount = floorToDinar(referenceTax.percentage(rate, 'floor'));
  const acomptes = dueOn.map(({ month, day }) => ({ month, day, amount }));
  const paid = Dinar.sum(acomptes.map((acompte) => acompte.amount));
  return { acomptes, solde: floorToDinar(referenceTax.subtract(paid)) };
}
