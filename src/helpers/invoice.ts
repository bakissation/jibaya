import { Dinar } from '@bakissation/dinar';
import { guard, multiplyByRatio } from '../internal.js';
import { getRates } from '../rates/index.js';
import { computeVAT, resolveVatRate } from '../tva.js';
import { computeStampDuty } from '../timbre.js';
import type { Invoice, InvoiceLine, VatRate } from '../types.js';

export type InvoiceInput =
  | { ht: Dinar; vat?: VatRate; paidInCash?: boolean }
  | { lines: InvoiceLine[]; paidInCash?: boolean };

/**
 * Invoice totals: HT → VAT (per line, 19/9) → TTC, adding the cash-payment
 * droit de timbre (Art. 100) only when settled in cash.
 */
export function invoice(input: InvoiceInput, year: number): Invoice {
  getRates(year); // read again only for a named rate or a stamp: an unknown year must not go unseen
  const lines: InvoiceLine[] = 'lines' in input ? input.lines : [{ ht: input.ht, vat: input.vat }];
  return guard('invoice', () => {
    const ht = Dinar.sum(lines.map((l) => l.ht));
    const vat = Dinar.sum(lines.map((l) => computeVAT(l.ht, l.vat ?? 'normal', year)));
    const subtotal = ht.add(vat);
    const stamp = input.paidInCash ? computeStampDuty(subtotal, year) : Dinar.zero();
    return { ht, vat, stamp, ttc: subtotal.add(stamp) };
  });
}

/**
 * Back out HT and VAT from a tax-inclusive (TTC) price for a given rate —
 * the everyday "this price includes VAT, what's the HT?" question.
 */
export function ttcToHt(ttc: Dinar, rate: number): Invoice;
export function ttcToHt(ttc: Dinar, rate: VatRate, year: number): Invoice;
export function ttcToHt(ttc: Dinar, rate: VatRate, year?: number): Invoice {
  const pct = resolveVatRate(rate, year as number);
  const ht = multiplyByRatio(ttc, 100, 100 + pct);
  return { ht, vat: guard('ttc', () => ttc.subtract(ht)), stamp: Dinar.zero(), ttc };
}
