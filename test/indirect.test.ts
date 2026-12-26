import { describe, it, expect } from 'vitest';
import { Dinar } from '@bakissation/dinar';
import {
  computeVAT,
  vatDue,
  isVATDeductible,
  vatDeductibleProrata,
  computeStampDuty,
  STAMP_RECEIPT_FLAT,
  STAMP_DIMENSION,
  STAMP_EFFET,
  computeRegistrationDuty,
  registrationFixedDuty,
  lateRegistrationPenalty,
  computeLatePaymentPenalty,
  computeInsufficiencyPenalty,
  droitCirculationAlcool,
  droitCirculationVin,
  droitGarantie,
  droitEssai,
  taxeTabac,
} from '../src/index.js';

const da = (n: number) => Dinar.fromDinars(n);

import * as jibaya from '../src/index.js';

describe('what a Dinar refuses', () => {
  const most = Dinar.fromCentimes(Number.MAX_SAFE_INTEGER);
  const refused = (code: string): object => expect.objectContaining({ name: 'JibayaError', code });

  it('an amount too large is INVALID_INPUT', () => {
    const calls: Record<string, () => unknown> = {
      vatDue: () => jibaya.vatDue(most, most.negate()),
      vatReturn: () => jibaya.vatReturn({ collected: most, deductible: most.negate() }),
      amountDueWithPenalties: () => jibaya.amountDueWithPenalties(most, {}, 2026),
      invoice: () => jibaya.invoice({ ht: most }, 2026),
      droitCirculationVin: () => jibaya.droitCirculationVin(1e15, 2026),
      droitCirculationAlcool: () => jibaya.droitCirculationAlcool(1e15, 'medicinal', 2026),
      taxeTabac: () => jibaya.taxeTabac(1e15, 2026),
    };
    for (const [name, call] of Object.entries(calls)) expect(call, name).toThrow(refused('INVALID_INPUT'));
  });
  it('a factor that is not a number is INVALID_INPUT', () => {
    const hundred = Dinar.fromDinars(100);
    expect(() => jibaya.computeVAT(hundred, NaN)).toThrow(refused('INVALID_INPUT'));
    expect(() => jibaya.computeVAT(hundred, -19)).toThrow(refused('INVALID_INPUT'));
    expect(() => jibaya.ttcToHt(hundred, -19)).toThrow(refused('INVALID_INPUT'));
    expect(() => jibaya.vatDeductibleProrata(hundred, NaN)).toThrow(refused('INVALID_INPUT'));
    expect(() => jibaya.ttcToHt(hundred, -100)).toThrow(refused('INVALID_INPUT'));
    expect(() => jibaya.lateRegistrationPenalty(hundred, NaN, 2026)).toThrow(refused('INVALID_INPUT'));
    expect(() => jibaya.computeLatePaymentPenalty(hundred, { monthsLate: NaN }, 2026)).toThrow(refused('INVALID_INPUT'));
  });
  it('a rate of VAT over 100 is INVALID_INPUT: it may be a year', () => {
    const hundred = Dinar.fromDinars(100);
    expect(jibaya.computeVAT(hundred, 100).toDinars()).toBe(100);
    expect(jibaya.ttcToHt(hundred, 100).ht.toDinars()).toBe(50);
    for (const rate of [100.01, 2026, Infinity]) {
      expect(() => jibaya.computeVAT(hundred, rate), String(rate)).toThrow(refused('INVALID_INPUT'));
      expect(() => jibaya.ttcToHt(hundred, rate), String(rate)).toThrow(refused('INVALID_INPUT'));
      expect(() => jibaya.resolveVatRate(rate), String(rate)).toThrow(refused('INVALID_INPUT'));
      expect(() => jibaya.invoice({ ht: hundred, vat: rate }, 2026), String(rate)).toThrow(refused('INVALID_INPUT'));
    }
  });
  it('a name that is not in its list is UNKNOWN_CATEGORY', () => {
    const hundred = Dinar.fromDinars(100);
    const calls: Record<string, (name: never) => unknown> = {
      computeRegistrationDuty: (kind) => jibaya.computeRegistrationDuty(hundred, kind, 2026),
      registrationFixedDuty: (tier) => jibaya.registrationFixedDuty(tier, 2026),
      droitGarantie: (metal) => jibaya.droitGarantie(100, metal, 2026),
      droitEssai: (metal) => jibaya.droitEssai(metal, 1, 2026),
      droitCirculationAlcool: (category) => jibaya.droitCirculationAlcool(1, category, 2026),
      computeIBS: (activity) => jibaya.computeIBS(hundred, activity, {}, 2026),
      computeIBSWithholding: (kind) => jibaya.computeIBSWithholding(hundred, kind, 2026),
      computeIFU: (activity) => jibaya.computeIFU(hundred, activity, 2026),
      computeRentalIRG: (use) => jibaya.computeRentalIRG(hundred, { use }, 2026),
      'computeRentalIRG over the limit': (use) => jibaya.computeRentalIRG(Dinar.fromDinars(2_000_000), { use }, 2026),
      computeVAT: (rate) => jibaya.computeVAT(hundred, rate, 2026),
      'corporateTaxDue, regime': (regime) => jibaya.corporateTaxDue(hundred, { regime, activity: 'goods' }, 2026),
      'corporateTaxDue, IBS': (activity) => jibaya.corporateTaxDue(hundred, { regime: 'IBS', activity }, 2026),
      'corporateTaxDue, IFU': (activity) => jibaya.corporateTaxDue(hundred, { regime: 'IFU', activity }, 2026),
      capitalGainNet: (type) => jibaya.capitalGainNet(hundred, { type }, 2026),
    };
    for (const [name, call] of Object.entries(calls)) {
      for (const unknown of ['succession', 'simple', 'standard', 'toString', '19', null, undefined]) {
        expect(() => call(unknown as never), `${name}, ${unknown}`).toThrow(refused('UNKNOWN_CATEGORY'));
      }
    }
    // Left out, these two have a default that is written.
    for (const options of [{ regime: 'ifu' }, { regime: null }, { activity: 'trade' }, { activity: null }]) {
      const annual = () => jibaya.selfEmployedAnnual(hundred, options as never, 2026);
      expect(annual, JSON.stringify(options)).toThrow(refused('UNKNOWN_CATEGORY'));
    }
  });
});

describe('VAT', () => {
  it('19% normal, 9% reduced', () => {
    expect(computeVAT(da(100_000), 'normal', 2026).toDinars()).toBe(19_000);
    expect(computeVAT(da(100_000), 'reduced', 2026).toDinars()).toBe(9_000);
    expect(computeVAT(da(100_000), 9).toDinars()).toBe(9_000);
  });
  it('net position and the >1M cash deductibility rule', () => {
    expect(vatDue(da(50_000), da(30_000)).toDinars()).toBe(20_000);
    expect(isVATDeductible(da(900_000), { paidInCash: true }, 2026)).toBe(true);
    expect(isVATDeductible(da(1_200_000), { paidInCash: true }, 2026)).toBe(false);
    expect(isVATDeductible(da(1_200_000), { paidInCash: false }, 2026)).toBe(true);
    expect(vatDeductibleProrata(da(100_000), 80).toDinars()).toBe(80_000);
  });
  it('a credit note is a minus, to the same centime as its invoice', () => {
    expect(computeVAT(da(-100_000), 'normal', 2026).toDinars()).toBe(-19_000);
    expect(computeVAT(da(-0.5), 9).toDinars()).toBe(-0.05); // 0.045, half-up
    expect(vatDeductibleProrata(da(-100_000), 61.2).toDinars()).toBe(-62_000);
    const back = jibaya.invoice({ lines: [{ ht: da(1_000) }, { ht: da(-1_500) }] }, 2026);
    expect(back.ttc.toDinars()).toBe(-595);
    expect(() => computeStampDuty(da(-595), 2026)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    expect(() => computeVAT(undefined as unknown as Dinar, 'normal', 2026)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });
  it('the prorata goes up to the unit', () => {
    const deductible = (percent: number) => vatDeductibleProrata(da(100_000), percent).toDinars();
    expect(deductible(61)).toBe(61_000);
    expect(deductible(61.000001)).toBe(62_000);
    expect(deductible(61.2)).toBe(62_000);
    expect(deductible(99.01)).toBe(100_000);
    expect(deductible(0)).toBe(0);
    expect(deductible(0.07 * 100)).toBe(7_000); // the float is 7.000000000000001
    expect(deductible(7.0000000000001)).toBe(7_000);
    expect(deductible(7.000000000001)).toBe(8_000); // twelve decimals count
    expect(Object.is(deductible(-1e-14), 0)).toBe(true);
    expect(deductible(100 + 1e-13)).toBe(100_000);
    for (const percent of [-1, -0.5, 100.5, NaN]) {
      expect(() => deductible(percent), String(percent)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    }
  });
  it('more than DA 1 000 000 in cash is deductible when it went into an account', () => {
    expect(isVATDeductible(da(1_000_000), { paidInCash: true }, 2026)).toBe(true);
    expect(isVATDeductible(da(1_000_000.01), { paidInCash: true }, 2026)).toBe(false);
    expect(isVATDeductible(da(1_000_000.01), { paidInCash: true, paidIntoAccount: true }, 2026)).toBe(true);
    expect(isVATDeductible(da(1_000_000.01), { paidIntoAccount: true }, 2026)).toBe(true);
  });
  it('the credit note of an invoice that is not deductible gives no VAT back', () => {
    expect(isVATDeductible(da(-1_190_000), { paidInCash: true }, 2026)).toBe(false);
    expect(isVATDeductible(da(-1_000_000.01), { paidInCash: true }, 2026)).toBe(false);
    expect(isVATDeductible(da(-1_000_000), { paidInCash: true }, 2026)).toBe(true);
    expect(isVATDeductible(da(-1_190_000), { paidInCash: true, paidIntoAccount: true }, 2026)).toBe(true);
    expect(isVATDeductible(da(-1_190_000), {}, 2026)).toBe(true);
  });
});

describe('Stamp', () => {
  it('quittance tranches with floor and exemption', () => {
    expect(computeStampDuty(da(200), 2026).isZero()).toBe(true); // ≤ 300
    expect(computeStampDuty(da(10_000), 2026).toDinars()).toBe(100); // 1/100
    expect(computeStampDuty(da(50_000), 2026).toDinars()).toBe(750); // 1.5/100
    expect(computeStampDuty(da(200_000), 2026).toDinars()).toBe(4_000); // 2/100
  });
  it('fixed stamp constants', () => {
    expect(STAMP_RECEIPT_FLAT.toDinars()).toBe(50);
    expect(STAMP_DIMENSION.toDinars()).toBe(30);
    expect(STAMP_EFFET.toDinars()).toBe(500);
  });
  it('each fixed stamp is the one of the rates, both years', () => {
    const names = Object.keys(jibaya).filter((name) => name.startsWith('STAMP_'));
    expect(names.sort()).toEqual(['STAMP_DIMENSION', 'STAMP_EFFET', 'STAMP_RECEIPT_FLAT']);
    for (const year of jibaya.supportedYears()) {
      const { receiptFlat, dimension, effet } = jibaya.getRates(year).timbre;
      expect(receiptFlat, String(year)).toBe(STAMP_RECEIPT_FLAT.toDinars());
      expect(dimension, String(year)).toBe(STAMP_DIMENSION.toDinars());
      expect(effet, String(year)).toBe(STAMP_EFFET.toDinars());
    }
  });
});

describe('Registration', () => {
  it('proportional and fixed duties', () => {
    expect(computeRegistrationDuty(da(1_000_000), 'property-sale', 2026).toDinars()).toBe(50_000);
    expect(computeRegistrationDuty(da(1_000_000), 'share-transfer', 2026).toDinars()).toBe(25_000);
    expect(registrationFixedDuty('mid', 2026).toDinars()).toBe(1_500);
    expect(registrationFixedDuty('high', 2026).toDinars()).toBe(3_000);
    expect(registrationFixedDuty('major', 2026).toDinars()).toBe(1_500_000);
    for (const repealed of ['simple', 'standard']) {
      expect(() => registrationFixedDuty(repealed as never, 2026), repealed).toThrow(
        expect.objectContaining({ code: 'UNKNOWN_CATEGORY' }),
      );
    }
  });
  it('a contribution to a company pays 0.5%, DA 1 000 at least', () => {
    for (const year of jibaya.supportedYears()) {
      const duty = (capital: number) => computeRegistrationDuty(da(capital), 'company-contribution', year).toDinars();
      expect(duty(1_000_000)).toBe(5_000);
      expect(duty(200_000)).toBe(1_000);
      expect(duty(199_999)).toBe(1_000);
      expect(duty(200_002)).toBe(1_000.01);
      expect(duty(1)).toBe(1_000);
      expect(duty(100_000_000)).toBe(500_000); // no limit above
    }
  });
  it('in a joint stock company the duty is from DA 10 000 to DA 300 000', () => {
    const duty = (capital: number) => computeRegistrationDuty(da(capital), 'joint-stock-contribution', 2026).toDinars();
    expect(duty(1_000_000)).toBe(10_000);
    expect(duty(2_000_002)).toBe(10_000.01);
    expect(duty(20_000_000)).toBe(100_000);
    expect(duty(60_000_000)).toBe(300_000);
    expect(duty(100_000_000)).toBe(300_000);
  });
  it('profits, reserves or provisions put into the capital pay 1%, within the same limits', () => {
    const duty = (amount: number, kind: jibaya.RegistrationKind) => computeRegistrationDuty(da(amount), kind, 2026).toDinars();
    expect(duty(1_000_000, 'capitalised-profits')).toBe(10_000);
    expect(duty(50_000, 'capitalised-profits')).toBe(1_000);
    expect(duty(100_000_000, 'capitalised-profits')).toBe(1_000_000);
    expect(duty(500_000, 'joint-stock-capitalised-profits')).toBe(10_000);
    expect(duty(5_000_000, 'joint-stock-capitalised-profits')).toBe(50_000);
    expect(duty(100_000_000, 'joint-stock-capitalised-profits')).toBe(300_000);
  });
  it('a succession pays 3% for an ascendant, a descendant or the spouse, and 5% for others', () => {
    for (const year of jibaya.supportedYears()) {
      const duty = (kind: jibaya.RegistrationKind) => computeRegistrationDuty(da(1_000_000), kind, year).toDinars();
      expect(duty('succession-close-family')).toBe(30_000);
      expect(duty('succession-others')).toBe(50_000);
      expect(duty('donation')).toBe(50_000);
      expect(duty('real-estate-exchange')).toBe(25_000);
    }
    const transfer = jibaya.propertyTransferDuties(da(1_000_000), { kind: 'succession-close-family' }, 2026);
    expect(transfer.registration.toDinars()).toBe(30_000);
  });
  it('late registration: 10% for the first 30 days, then 3% a month begun, 25% at most', () => {
    const penalty = (months: number) => lateRegistrationPenalty(da(100_000), months, 2026).toDinars();
    expect(penalty(0)).toBe(10_000);
    expect(penalty(0.1)).toBe(13_000);
    expect(penalty(1)).toBe(13_000);
    expect(penalty(1.1)).toBe(16_000);
    expect(penalty(4)).toBe(22_000);
    expect(penalty(5)).toBe(25_000);
    expect(penalty(20)).toBe(25_000);
    expect(() => penalty(-1)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });
});

describe('Penalties', () => {
  it('late payment 10% + 3%/mo capped 25%', () => {
    expect(computeLatePaymentPenalty(da(100_000), { monthsLate: 4 }, 2026).toDinars()).toBe(22_000);
    expect(computeLatePaymentPenalty(da(100_000), { monthsLate: 10 }, 2026).toDinars()).toBe(25_000);
    expect(computeLatePaymentPenalty(da(100_000), { lateDeclarationCumul: true }, 2026).toDinars()).toBe(15_000);
  });
  it('late payment: a month begun counts', () => {
    const penalty = (monthsLate?: number) => computeLatePaymentPenalty(da(100_000), { monthsLate }, 2026).toDinars();
    expect(penalty()).toBe(10_000);
    expect(penalty(0)).toBe(10_000);
    expect(penalty(0.1)).toBe(13_000);
    expect(penalty(1)).toBe(13_000);
    expect(penalty(4.5)).toBe(25_000);
    expect(() => penalty(-1)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });
  it('late payment: 15% with a late declaration, only when both are done within the month', () => {
    const cumul = (monthsLate: number) =>
      computeLatePaymentPenalty(da(100_000), { monthsLate, lateDeclarationCumul: true }, 2026).toDinars();
    expect(cumul(0)).toBe(15_000);
    expect(() => cumul(1)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });
  it('insufficiency 10/15/25 tiers', () => {
    expect(computeInsufficiencyPenalty(da(40_000), 2026).toDinars()).toBe(4_000);
    expect(computeInsufficiencyPenalty(da(100_000), 2026).toDinars()).toBe(15_000);
    expect(computeInsufficiencyPenalty(da(300_000), 2026).toDinars()).toBe(75_000);
  });
});

describe('Indirect duties', () => {
  it('alcohol/wine circulation per hectolitre', () => {
    expect(droitCirculationAlcool(1, 'whisky', 2026).toDinars()).toBe(300_000);
    expect(droitCirculationAlcool(2, 'medicinal', 2026).toDinars()).toBe(120);
    expect(droitCirculationAlcool(1.45275, 'medicinal', 2026).toDinars()).toBe(87.17); // 87.165, half-up
    // 1.5 L at 95%: the float is 0.014249999999999999
    expect(droitCirculationAlcool((15 / 1000) * (95 / 100), 'medicinal', 2026).toDinars()).toBe(0.86); // 0.855
    expect(droitCirculationVin(5e-7, 2026).toDinars()).toBe(0.03); // 0.025
    // 9 375.469 hl at 78.1%
    expect(droitCirculationAlcool(7_322.241289, 'sparkling-base', 2026).toDinars()).toBe(36_611_206.45); // .445
    expect(droitCirculationVin(2, 2026).toDinars()).toBe(100_000);
  });
  it('precious-metal garantie per hectogramme + essai', () => {
    expect(droitGarantie(100, 'gold', 2026).toDinars()).toBe(16_000);
    expect(droitGarantie(200, 'platinum', 2026).toDinars()).toBe(60_000);
    expect(droitGarantie(100, 'silver', 2026).toDinars()).toBe(250);
    expect(droitGarantie(2.002, 'silver', 2026).toDinars()).toBe(5.01); // 5.005 DA, half-up
    expect(droitEssai('platinum', 1, 2026).toDinars()).toBe(300);
  });
  it('additional tax on tobacco: DA 75 a packet in 2026, DA 65 in 2025', () => {
    expect(taxeTabac(1, 2026).toDinars()).toBe(75);
    expect(taxeTabac(1_000, 2026).toDinars()).toBe(75_000);
    expect(taxeTabac(1_000, 2025).toDinars()).toBe(65_000);
    expect(taxeTabac(0, 2026).isZero()).toBe(true);
    expect(() => taxeTabac(-1, 2026)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    // The call of version 2, with a product.
    const before = taxeTabac as (...args: unknown[]) => Dinar;
    expect(() => before(1_000, 'cigarettes', 2026)).toThrow(expect.objectContaining({ code: 'UNKNOWN_YEAR' }));
  });
});
