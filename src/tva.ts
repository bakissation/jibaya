import { Dinar } from '@bakissation/dinar';
import { getRates } from './rates/index.js';
import { JibayaError } from './errors.js';
import { ceilToUnit, guard, requireAmount } from './internal.js';
import type { VatRate } from './types.js';

/** Resolve a {@link VatRate} to a numeric percentage for a given year. */
export function resolveVatRate(rate: VatRate, year?: number): number {
  if (typeof rate === 'number') return rate;
  const { vat } = getRates(year);
  return rate === 'reduced' ? vat.reduced : vat.normal;
}

/** VAT on an HT (pre-tax) amount (Art. 21/23 CTCA): 19% normal, 9% reduced. A credit note is an amount under 0. */
export function computeVAT(ht: Dinar, rate: VatRate = 'normal', year?: number): Dinar {
  requireAmount(ht, 'ht');
  return guard('ht', () => ht.percentage(resolveVatRate(rate, year)));
}

/**
 * Net VAT position (Art. 29): collected − deductible. Positive = payable;
 * negative = credit to carry forward (Art. 33). See {@link vatReturn} for the
 * settled monthly G50 view.
 */
export function vatDue(collected: Dinar, deductible: Dinar): Dinar {
  return guard('collected', () => collected.subtract(deductible));
}

/**
 * Whether input VAT on an invoice is deductible (Art. 30): an invoice paid in cash whose TTC exceeds
 * DA 1 000 000 is **not** deductible, unless the cash went into a bank or postal account (`paidIntoAccount`).
 */
export function isVATDeductible(
  invoiceTTC: Dinar,
  options: { paidInCash?: boolean; paidIntoAccount?: boolean } = {},
  year?: number,
): boolean {
  // "Le droit à déduction est accordé lorsque le règlement [...] est effectué par un versement en espèces dans un
  // compte bancaire ou postal."
  if (!options.paidInCash || options.paidIntoAccount) return true;
  const cap = Dinar.fromDinars(getRates(year).vat.cashDeductibilityCap);
  return !invoiceTTC.greaterThan(cap);
}

/**
 * Deductible portion of input VAT under the prorata régime (Art. 39 and 40), for a percentage from 0 to 100.
 * "Le pourcentage dégagé est arrondi à l'unité immédiatement supérieure": 61.2 deducts 62%, 61 stays 61%.
 */
export function vatDeductibleProrata(inputVat: Dinar, prorataPercent: number): Dinar {
  requireAmount(inputVat, 'inputVat');
  if (!(prorataPercent >= 0 && prorataPercent <= 100)) {
    throw new JibayaError('prorataPercent must be from 0 to 100', 'INVALID_INPUT');
  }
  return inputVat.percentage(ceilToUnit(prorataPercent));
}
