import { Dinar } from '@bakissation/dinar';
import { JibayaError } from './errors.js';
import { multiplyByRatio } from './internal.js';
import { getRates } from './rates/index.js';
import type { AlcoholCategory, Metal } from './types.js';

function requirePositiveQuantity(qty: number, label: string): number {
  if (!Number.isFinite(qty) || qty < 0) {
    throw new JibayaError(`${label} must be a non-negative number`, 'INVALID_INPUT');
  }
  return qty;
}

/** Droit de circulation on alcohols (Art. 47 Code des Impôts Indirects): per hectolitre of pure alcohol, by category. */
export function droitCirculationAlcool(hectolitres: number, category: AlcoholCategory, year: number): Dinar {
  requirePositiveQuantity(hectolitres, 'hectolitres');
  const rate = getRates(year).indirect.alcoholCirculation[category];
  if (rate === undefined) throw new JibayaError(`Unknown alcohol category: ${category}`, 'UNKNOWN_CATEGORY');
  return multiplyByRatio(Dinar.fromDinars(rate), hectolitres, 1);
}

/** Droit de circulation on wine (Art. 176): DA 50 000 per hectolitre. */
export function droitCirculationVin(hectolitres: number, year: number): Dinar {
  requirePositiveQuantity(hectolitres, 'hectolitres');
  return multiplyByRatio(Dinar.fromDinars(getRates(year).indirect.wineCirculation), hectolitres, 1);
}

/** Droit de garantie on precious-metal works (Art. 340): per hectogramme — gold 16 000, platinum 30 000, silver 250 DA. */
export function droitGarantie(grams: number, metal: Metal, year: number): Dinar {
  requirePositiveQuantity(grams, 'grams');
  const rate = getRates(year).indirect.garantiePerHectogram[metal];
  if (rate === undefined) throw new JibayaError(`Unknown metal: ${metal}`, 'UNKNOWN_CATEGORY');
  return multiplyByRatio(Dinar.fromDinars(rate), grams, 100);
}

/** Droit d'essai à la coupelle / voie humide per operation (Art. 342): platinum 300, gold 160, silver 60 DA. */
export function droitEssai(metal: Metal, operations = 1, year: number): Dinar {
  requirePositiveQuantity(operations, 'operations');
  getRates(year); // the same tariff in every year known, and only in those
  const perOperation = metal === 'platinum' ? 300 : metal === 'gold' ? 160 : 60;
  return multiplyByRatio(Dinar.fromDinars(perOperation), operations, 1);
}

/**
 * Additional tax on tobacco products (LF 2002 art. 36), for each packet, pouch or box: DA 75 since LF 2026 art. 102,
 * DA 65 in 2025 (LF 2025 art. 140). It comes on top of the taxe intérieure de consommation (Art. 25 CTCA), which is not
 * done here, and it is part of the base of the VAT.
 */
export function taxeTabac(packets: number, year: number): Dinar {
  requirePositiveQuantity(packets, 'packets');
  return multiplyByRatio(Dinar.fromDinars(getRates(year).indirect.tobaccoPerPacket), packets, 1);
}
