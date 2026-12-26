import { describe, it, expect } from 'vitest';
import { Dinar } from '@bakissation/dinar';
import * as jibaya from '../src/index.js';
import {
  cnasEmployee,
  cnasEmployer,
  cnasBreakdown,
  fnpos,
  casnos,
  cacobatph,
  payroll,
  grossFromNet,
  payrollBatch,
  invoice,
  ttcToHt,
  vatReturn,
  corporateTaxDue,
  ibsInstallments,
  dividendNet,
  interestNet,
  rentalIncomeNet,
  capitalGainNet,
  propertyTransferDuties,
  annualPropertyTax,
  selfEmployedAnnual,
  amountDueWithPenalties,
  getRates,
  supportedYears,
  LATEST_YEAR,
} from '../src/index.js';

const da = (n: number) => Dinar.fromDinars(n);

describe('Social contributions', () => {
  it('CNAS employee 9%, employer 25.5% (+0.375 BTPH)', () => {
    expect(cnasEmployee(da(80_000), 2026).toDinars()).toBe(7_200);
    expect(cnasEmployer(da(80_000), {}, 2026).toDinars()).toBe(20_400);
    expect(cnasEmployer(da(80_000), { btph: true }, 2026).toDinars()).toBe(20_700);
    expect(cnasEmployer(da(4), { btph: true }, 2026).toCentimes()).toBe(104); // 25.875% of 400 = 103.5
  });
  it('FNPOS 0.5% on its own', () => {
    expect(fnpos(da(80_000), 2026).toDinars()).toBe(400);
  });
  it('CNAS breakdown sums to the totals', () => {
    const rows = cnasBreakdown(da(100_000), 2026);
    // 11.5 + 1.25 + 11 + 0.25 + 1 = 25% of 100 000 = 25 000
    expect(Dinar.sum(rows.map((r) => r.employer)).toDinars()).toBe(25_000);
    expect(Dinar.sum(rows.map((r) => r.employee)).toDinars()).toBe(9_000);
  });
  it('CASNOS 15% within the income band', () => {
    expect(casnos(da(1_000_000), 2026).toDinars()).toBe(150_000);
    expect(casnos(da(100_000), 2026).toDinars()).toBe(32_400); // clamped to 216k floor
    expect(casnos(da(5_000_000), 2026).toDinars()).toBe(648_000); // clamped to 4.32M ceiling
  });
  it('CACOBATPH 12.21%', () => {
    expect(cacobatph(da(80_000), 2026).toDinars()).toBe(9_768);
  });
});

describe('Helpers', () => {
  it('payroll: CNAS-before-IRG ordering', () => {
    const slip = payroll(da(80_000), {}, 2026);
    expect(slip.cnasEmployee.toDinars()).toBe(7_200);
    expect(slip.taxableAfterCnas.toDinars()).toBe(72_800);
    expect(slip.irg.toDinars()).toBe(11_956);
    expect(slip.net.toDinars()).toBe(60_844);
    expect(slip.fnpos.toDinars()).toBe(400);
    expect(slip.employerCost.toDinars()).toBe(100_800);
  });
  it('payroll: withholds the bad weather of the building trades after the tax', () => {
    const slip = payroll(da(45_000), { btph: true }, 2026);
    expect(slip.irg.toDinars()).toBe(3_356.5); // on 40 950, as outside these trades
    expect(slip.badWeatherEmployee.toDinars()).toBe(168.75); // 0.375%
    expect(slip.net.toDinars()).toBe(37_424.75); // 45 000 - 4 050 - 3 356.50 - 168.75
    // 45 000 + 25.875% + 0.5% + 12.21%: the share of the employee is no cost of the employer
    expect(slip.employerCost.toDinars()).toBe(62_363.25);
    expect(payroll(da(45_000), {}, 2026).badWeatherEmployee.isZero()).toBe(true);
    expect(payrollBatch([{ gross: da(45_000), options: { btph: true } }], 2026).totals.badWeatherEmployee.toDinars()).toBe(168.75);
  });
  it('grossFromNet inverts payroll', () => {
    const target = da(60_844);
    const slip = grossFromNet(target, {}, 2026);
    expect(slip.net.toDinars()).toBe(60_844);
    expect(slip.gross.toDinars()).toBe(80_000);
  });
  it('grossFromNet meets every net to the centime', () => {
    for (const options of [{}, { disabled: true }, { btph: true }]) {
      for (let target = 0; target < 40_000_00; target += 7_77) {
        const slip = grossFromNet(Dinar.fromCentimes(target), options, 2026);
        expect(slip.net.toCentimes()).toBe(target);
      }
    }
    // Two salaries give this net: 79 997.03 is the other.
    expect(grossFromNet(da(60_844), {}, 2026).gross.toDinars()).toBe(80_000);
    expect(grossFromNet(da(1_000_000_000), {}, 2026).net.toDinars()).toBe(1_000_000_000);
    expect(() => grossFromNet(da(-1), {}, 2026)).toThrow();
  });
  it('grossFromNet gives the highest salary', () => {
    for (const options of [{}, { btph: true }]) {
      for (const net of [27_299.99, 27_300, 28_000, 37_424.75, 60_844]) {
        const { gross } = grossFromNet(da(net), options, 2026);
        // The net falls back by less than 10 DA, and more than half of what is added is left.
        for (let more = 1; more <= 2_000; more++) {
          const next = payroll(gross.add(Dinar.fromCentimes(more)), options, 2026);
          expect(next.net.greaterThan(da(net)), `${net}, ${more} more`).toBe(true);
        }
      }
    }
  });
  it('payrollBatch sums remittance totals', () => {
    const batch = payrollBatch([{ gross: da(80_000) }, { gross: da(80_000) }], 2026);
    expect(batch.totals.cnasEmployee.toDinars()).toBe(14_400);
    expect(batch.totals.net.toDinars()).toBe(121_688);
  });
  it('invoice: VAT + cash stamp; ttcToHt inverts', () => {
    expect(invoice({ ht: da(100_000) }, 2026).ttc.toDinars()).toBe(119_000);
    const cash = invoice({ ht: da(100_000), paidInCash: true }, 2026);
    expect(cash.stamp.toDinars()).toBe(2_380); // 119 000 → 2/100
    expect(cash.ttc.toDinars()).toBe(121_380);
    const back = ttcToHt(da(119_000), 'normal', 2026);
    expect(back.ht.toDinars()).toBe(100_000);
    expect(back.vat.toDinars()).toBe(19_000);
    expect(ttcToHt(da(0.14), 12).ht.toCentimes()).toBe(13); // 12.5
    expect(ttcToHt(da(3.53), 12.96).ht.toCentimes()).toBe(313); // 312.5
    expect(() => ttcToHt(da(100), NaN)).toThrow();
  });
  it('vatReturn: due vs credit carried', () => {
    expect(vatReturn({ collected: da(50_000), deductible: da(30_000) }).due.toDinars()).toBe(20_000);
    expect(vatReturn({ collected: da(30_000), deductible: da(50_000) }).creditCarried.toDinars()).toBe(20_000);
  });
  it('corporateTaxDue applies the IFU minimum', () => {
    expect(corporateTaxDue(da(2_000_000), { regime: 'IFU', activity: 'services' }, 2026).due.toDinars()).toBe(240_000);
    expect(corporateTaxDue(da(100_000), { regime: 'IFU', activity: 'goods' }, 2026).due.toDinars()).toBe(30_000);
  });
  it('corporateTaxDue applies the IBS minimum, whatever the result', () => {
    const due = (profit: number) => corporateTaxDue(da(profit), { regime: 'IBS', activity: 'other' }, 2026);
    expect(due(1_000_000).due.toDinars()).toBe(260_000);
    expect(due(38_461.54).due.toDinars()).toBe(10_000); // 26% is 10 000.0004
    expect(due(38_461.56).due.toDinars()).toBe(10_000.01);
    expect(due(10_000).due.toDinars()).toBe(10_000);
    const loss = due(-500_000);
    expect(loss.computed.isZero()).toBe(true);
    expect(loss.minimum.toDinars()).toBe(10_000);
    expect(loss.due.toDinars()).toBe(10_000);
  });
  it('corporateTaxDue takes the reinvested part of a production', () => {
    const options = { regime: 'IBS', activity: 'production', reinvested: da(400_000) } as const;
    expect(corporateTaxDue(da(1_000_000), options, 2026).due.toDinars()).toBe(154_000);
    expect(corporateTaxDue(da(-1), options, 2026).due.toDinars()).toBe(10_000);
  });
  it('ibsInstallments: three of 30%, on 20 March, 20 June and 20 November', () => {
    const { acomptes, solde } = ibsInstallments(da(300_000), 2026);
    expect(acomptes.map(({ month, day }) => [month, day])).toEqual([[3, 20], [6, 20], [11, 20]]);
    expect(acomptes.map(({ amount }) => amount.toDinars())).toEqual([90_000, 90_000, 90_000]);
    expect(solde.toDinars()).toBe(30_000);
  });
  it('ibsInstallments: down to the dinar', () => {
    const { acomptes, solde } = ibsInstallments(da(1_000_001.99), 2026); // 30% is 300 000.597
    expect(acomptes.map(({ amount }) => amount.toDinars())).toEqual([300_000, 300_000, 300_000]);
    expect(solde.toDinars()).toBe(100_001); // 100 001.99
    expect(() => ibsInstallments(da(-1), 2026)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });
  it('investment & property helpers', () => {
    expect(dividendNet(da(100_000), 2026).toDinars()).toBe(90_000);
    expect(interestNet(da(1_234), {}, 2026).toDinars()).toBe(1_114);
    expect(interestNet(da(4), {}, 2026).toDinars()).toBe(-6); // DA 10 at least
    expect(rentalIncomeNet(da(1_000_000), { use: 'habitation' }, 2026).toDinars()).toBe(930_000);
    expect(capitalGainNet(da(1_000_000), { type: 'securities', reinvest: true }, 2026).toDinars()).toBe(950_000);
    expect(propertyTransferDuties(da(1_000_000), {}, 2026).total.toDinars()).toBe(50_030);
    expect(annualPropertyTax(da(100_000), {}, 2026).toDinars()).toBe(3_000);
  });
  it('selfEmployedAnnual = tax + CASNOS', () => {
    const r = selfEmployedAnnual(da(1_000_000), { regime: 'IFU', activity: 'services' }, 2026);
    expect(r.tax.toDinars()).toBe(120_000);
    expect(r.casnos.toDinars()).toBe(52_500);
    expect(r.total.toDinars()).toBe(172_500);
  });
  it('selfEmployedAnnual: the CASNOS is on 25% of a turnover of goods, 35% of another one, the whole of an income', () => {
    const casnosOf = (dinars: number, options: Parameters<typeof selfEmployedAnnual>[1]) =>
      selfEmployedAnnual(da(dinars), options, 2026).casnos.toDinars();
    expect(casnosOf(1_000_000, { activity: 'goods' })).toBe(37_500);
    expect(casnosOf(1_000_000, {})).toBe(52_500);
    expect(casnosOf(1_000_000, { activity: 'auto-entrepreneur' })).toBe(52_500);
    expect(casnosOf(1_000_000, { regime: 'IRG' })).toBe(150_000);
    expect(casnosOf(500_000, { activity: 'services' })).toBe(32_400); // 175 000, under the least base
  });
  it('amountDueWithPenalties', () => {
    const due = amountDueWithPenalties(da(100_000), { monthsLate: 4 }, 2026);
    expect(due.recoveryPenalty.toDinars()).toBe(22_000);
    expect(due.total.toDinars()).toBe(122_000);
  });
});

describe('Rate years', () => {
  it('resolves years and exposes the dividend delta', () => {
    expect(LATEST_YEAR).toBe(2026);
    expect(supportedYears()).toEqual([2025, 2026]);
    expect(getRates(2025).irg.dividend).toBe(15);
    expect(getRates(2026).irg.dividend).toBe(10);
  });
  it('never guesses the year', () => {
    const one = da(1);
    const calls: Record<string, unknown[]> = {
      getRates: [],
      computeIRG: [one, {}],
      computeRentalIRG: [one, { use: 'habitation' }],
      computeDividendTax: [one],
      computeInterestTax: [one, {}],
      computeRealEstateGainTax: [one, {}],
      computeSecuritiesGainTax: [one, {}],
      computeIBS: [one, 'other', {}],
      computeIBSWithholding: [one, 'interest'],
      computeIFU: [one, 'goods'],
      computeFoncierBati: [one, {}],
      computeFoncierNonBati: [one, {}],
      amortizationDegressive: [one, 5],
      resolveVatRate: ['normal'],
      computeVAT: [one, 'normal'],
      isVATDeductible: [one, {}],
      computeStampDuty: [one],
      computeRegistrationDuty: [one, 'property-sale'],
      registrationFixedDuty: ['mid'],
      lateRegistrationPenalty: [one, 0],
      computeLatePaymentPenalty: [one, {}],
      computeInsufficiencyPenalty: [one],
      cnasEmployee: [one],
      cnasEmployer: [one, {}],
      cnasBreakdown: [one],
      fnpos: [one],
      casnos: [one],
      cacobatph: [one],
      droitCirculationAlcool: [1, 'whisky'],
      droitCirculationVin: [1],
      droitGarantie: [1, 'gold'],
      droitEssai: ['gold', 1],
      taxeTabac: [1],
      payroll: [one, {}],
      grossFromNet: [one, {}],
      payrollBatch: [[{ gross: one }]],
      invoice: [{ ht: one, vat: 19 }],
      ttcToHt: [one, 'normal'],
      corporateTaxDue: [one, { regime: 'IBS', activity: 'other' }],
      ibsInstallments: [one],
      dividendNet: [one],
      interestNet: [one, {}],
      capitalGainNet: [one, { type: 'securities' }],
      rentalIncomeNet: [one, { use: 'habitation' }],
      propertyTransferDuties: [one, {}],
      annualPropertyTax: [one, {}],
      selfEmployedAnnual: [one, {}],
      amountDueWithPenalties: [one, {}],
    };
    const functions = jibaya as unknown as Record<string, (...args: unknown[]) => unknown>;
    for (const [name, args] of Object.entries(calls)) {
      expect(() => functions[name]!(...args, 2026), name).not.toThrow();
      for (const year of [undefined, 2024, 2027, 'toString']) {
        expect(() => functions[name]!(...args, year), `${name}, ${year}`).toThrow(
          expect.objectContaining({ name: 'JibayaError', code: 'UNKNOWN_YEAR' }),
        );
      }
    }
  });
  it('gives the salary figures of the tables, in the shape they had', () => {
    for (const year of supportedYears()) {
      const { irg, social } = getRates(year);
      expect(irg).toMatchObject({
        brackets: [
          { upTo: 240_000, rate: 0 },
          { upTo: 480_000, rate: 23 },
          { upTo: 960_000, rate: 27 },
          { upTo: 1_920_000, rate: 30 },
          { upTo: 3_840_000, rate: 33 },
          { upTo: null, rate: 35 },
        ],
        salaryAbatement: 40,
        salaryAbatementMin: 12_000,
        salaryAbatementMax: 18_000,
        salaryExemptThreshold: 30_000,
        occasional: { teachingResearchOrAssistance: 10, otherIntellectual: 15 },
      });
      expect(social).toEqual({
        cnasEmployee: 9,
        cnasEmployer: 25,
        socialFund: 0.5,
        fnpos: 0.5,
        btphSurcharge: 0.375,
        cnasBranches: [
          { branch: 'assurances-sociales', employer: 11.5, employee: 1.5 },
          { branch: 'accidents-travail', employer: 1.25, employee: 0 },
          { branch: 'retraite', employer: 11, employee: 6.75 },
          { branch: 'retraite-anticipee', employer: 0.25, employee: 0.25 },
          { branch: 'chomage', employer: 1, employee: 0.5 },
        ],
        casnos: 15,
        casnosTurnover: { goods: 25, services: 35 },
        casnosMinIncome: 216_000,
        casnosMaxIncome: 4_320_000,
        cacobatph: 12.21,
      });
    }
  });
});
