import { Dinar } from '@bakissation/dinar';
import { getRates } from './rates/index.js';
import { JibayaError } from './errors.js';
import { guard, requireAmount, valueOf, withoutNoise } from './internal.js';
import type { VatRate } from './types.js';

/**
 * Resolve a {@link VatRate} to a numeric percentage. A name has a rate each year; a number needs no year. It is from 0
 * to 100, so that a year given in the place of a rate is refused.
 */
export function resolveVatRate(rate: number): number;
export function resolveVatRate(rate: VatRate, year: number): number;
export function resolveVatRate(rate: VatRate, year?: number): number {
  if (typeof rate === 'number') {
    if (!(rate >= 0 && rate <= 100)) throw new JibayaError('rate must be from 0 to 100', 'INVALID_INPUT');
    return rate;
  }
  const { normal, reduced } = getRates(year as number).vat;
  return valueOf({ normal, reduced }, rate, 'rate');
}

/** VAT on an HT (pre-tax) amount (Art. 21/23 CTCA): 19% normal, 9% reduced. A credit note is an amount under 0. */
export function computeVAT(ht: Dinar, rate: number): Dinar;
export function computeVAT(ht: Dinar, rate: VatRate, year: number): Dinar;
export function computeVAT(ht: Dinar, rate: VatRate, year?: number): Dinar {
  requireAmount(ht, 'ht');
  return guard('ht', () => ht.percentage(resolveVatRate(rate, year as number)));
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
 *
 * Our reading, as the article does not speak of it: a credit note, under 0, is taken by its size, so that the one of an
 * invoice that was not deductible gives no VAT back. For a credit note on a part of an invoice, ask for the invoice.
 */
export function isVATDeductible(
  invoiceTTC: Dinar,
  options: { paidInCash?: boolean; paidIntoAccount?: boolean } = {},
  year: number,
): boolean {
  const cap = Dinar.fromDinars(getRates(year).vat.cashDeductibilityCap);
  // "Le droit à déduction est accordé lorsque le règlement [...] est effectué par un versement en espèces dans un
  // compte bancaire ou postal."
  return !options.paidInCash || options.paidIntoAccount === true || !invoiceTTC.abs().greaterThan(cap);
}

/**
 * Deductible portion of input VAT under the prorata régime (Art. 39 and 40), for a percentage from 0 to 100.
 * "Le pourcentage dégagé est arrondi à l'unité immédiatement supérieure": 61.2 deducts 62%, 61 stays 61%. It is taken to
 * twelve decimals first: the noise of a division would add a unit to a whole percentage.
 */
export function vatDeductibleProrata(inputVat: Dinar, prorataPercent: number): Dinar {
  requireAmount(inputVat, 'inputVat');
  const percent = withoutNoise(prorataPercent);
  if (!(percent >= 0 && percent <= 100)) {
    throw new JibayaError('prorataPercent must be from 0 to 100', 'INVALID_INPUT');
  }
  return inputVat.percentage(Math.ceil(percent));
}
