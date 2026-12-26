import { describe, it, expect } from 'vitest';
import { Dinar } from '@bakissation/dinar';
import {
  computeIRG,
  computeSalaryIRG,
  computeRentalIRG,
  computeOccasionalIncomeTax,
  type OccasionalWork,
  computeDividendTax,
  computeInterestTax,
  computeRealEstateGainTax,
  computeSecuritiesGainTax,
  computeIBS,
  computeIBSWithholding,
  computeIFU,
  computeFoncierBati,
  computeFoncierNonBati,
  amortizationLinear,
  amortizationDegressive,
  amortizationProgressive,
} from '../src/index.js';

const da = (n: number) => Dinar.fromDinars(n);

describe('IRG', () => {
  it('applies the progressive barème (Art. 104)', () => {
    // 240k@23 + 480k@27 + 540k@30 = 55 200 + 129 600 + 162 000
    expect(computeIRG(da(1_500_000), {}, 2026).toDinars()).toBe(346_800);
  });
  it('rounds a half centime of the 35% bracket up', () => {
    expect(computeIRG(da(3_840_000.9), {}, 2026).toDinars()).toBe(1_106_400.32); // 0.90 × 35% = 0.315
  });
  it('is zero below the first bracket', () => {
    expect(computeIRG(da(200_000), {}, 2026).isZero()).toBe(true);
  });
  it('applies the 10% joint-filing abatement', () => {
    expect(computeIRG(da(1_500_000), { jointFiling: true }, 2026).toDinars()).toBe(
      computeIRG(da(1_350_000), {}, 2026).toDinars(),
    );
  });
  it('salary IRG: caps the 40% abatement at DA 1 500/month', () => {
    // taxable 72 800 → raw 13 456, abatement capped 1 500 → 11 956
    expect(computeSalaryIRG(da(72_800), {}, 2026).toDinars()).toBe(11_956);
  });
  it('salary IRG: exempt at or below DA 30 000', () => {
    expect(computeSalaryIRG(da(30_000), {}, 2026).isZero()).toBe(true);
  });
  it('salary IRG: cuts the base to DA 10 and rounds the tax to DA 0.10', () => {
    expect(computeSalaryIRG(da(30_005), {}, 2026).isZero()).toBe(true);
    expect(computeSalaryIRG(da(31_000), {}, 2026).toDinars()).toBe(587.1);
    expect(computeSalaryIRG(da(35_000), { disabled: true }, 2026).toDinars()).toBe(1_175.1);
    expect(computeSalaryIRG(da(35_000), { retiree: true }, 2025).toDinars()).toBe(1_175.1);
  });
  it('salary IRG: never guesses the year', () => {
    const untyped = computeSalaryIRG as (taxable: Dinar, options?: object, year?: number) => Dinar;
    expect(() => untyped(da(72_800))).toThrow(expect.objectContaining({ code: 'UNKNOWN_YEAR' }));
    expect(() => untyped(da(72_800), {}, 2024)).toThrow(expect.objectContaining({ code: 'UNKNOWN_YEAR' }));
  });
  it('salary and occasional IRG: ask for the options', () => {
    for (const compute of [computeSalaryIRG, computeOccasionalIncomeTax]) {
      const untyped = compute as (amount: Dinar, options?: object | null, year?: number) => Dinar;
      expect(() => untyped(da(72_800), undefined, 2026)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
      expect(() => untyped(da(72_800), null, 2026)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    }
  });
  it('rental: 7% habitation under the ceiling, 7% provisional above', () => {
    expect(computeRentalIRG(da(1_000_000), { use: 'habitation' }, 2026).toDinars()).toBe(70_000);
    expect(computeRentalIRG(da(2_000_000), { use: 'commercial' }, 2026).toDinars()).toBe(140_000);
  });
  it('occasional: teaching or research 10% / other intellectual work 15%', () => {
    const tax = (kind: OccasionalWork) => computeOccasionalIncomeTax(da(100_000), { kind }, 2026).toDinars();
    expect(tax('teaching-research-or-assistance')).toBe(10_000);
    expect(tax('other-intellectual')).toBe(15_000);
    expect(() => tax('intellectual' as OccasionalWork)).toThrow(expect.objectContaining({ code: 'UNKNOWN_CATEGORY' }));
    // 15% of 12 340
    const amount = Dinar.fromCentimes(12_345_67);
    expect(computeOccasionalIncomeTax(amount, { kind: 'other-intellectual' }, 2026).toDinars()).toBe(1_851);
  });
  it('dividends 10% in 2026, 15% in 2025', () => {
    expect(computeDividendTax(da(100_000), 2026).toDinars()).toBe(10_000);
    expect(computeDividendTax(da(100_000), 2025).toDinars()).toBe(15_000);
  });
  it('interest: créances 10%, anonymous 50%, savings 1%/10%', () => {
    expect(computeInterestTax(da(100_000), {}, 2026).toDinars()).toBe(10_000);
    expect(computeInterestTax(da(100_000), { anonymous: true }, 2026).toDinars()).toBe(50_000);
    // 50k@1% + 50k@10% = 500 + 5 000
    expect(computeInterestTax(da(100_000), { savings: true }, 2026).toDinars()).toBe(5_500);
  });
  it('interest: to the nearest DA 10, DA 10 at least', () => {
    const tax = (interest: number, options = {}) => computeInterestTax(da(interest), options, 2026).toDinars();
    expect(tax(1_234)).toBe(120); // 123.40
    expect(tax(1_250)).toBe(130); // 125
    expect(tax(149.99)).toBe(10); // 14.999, which is not 15
    expect(tax(1)).toBe(10);
    expect(tax(0)).toBe(0);
    expect(tax(29.99, { anonymous: true })).toBe(10); // 14.995
    expect(tax(30, { anonymous: true })).toBe(20);
    expect(tax(50_049.99, { savings: true })).toBe(500); // 504.999
    expect(tax(50_050, { savings: true })).toBe(510);
    const most = Dinar.fromCentimes(Number.MAX_SAFE_INTEGER);
    expect(computeInterestTax(most, {}, 2026).toCentimes()).toBe(900_719_925_474_000);
  });
  it('interest of a company: to the centime, its article does not send to the one that rounds', () => {
    expect(computeIBSWithholding(da(1_234), 'interest', 2026).toDinars()).toBe(123.4);
  });
  it('capital gains: real estate 15% (−50% primary), securities 15%/5%', () => {
    expect(computeRealEstateGainTax(da(1_000_000), {}, 2026).toDinars()).toBe(150_000);
    expect(computeRealEstateGainTax(da(1_000_000), { principalResidence: true }, 2026).toDinars()).toBe(75_000);
    expect(computeSecuritiesGainTax(da(1_000_000), { reinvest: true }, 2026).toDinars()).toBe(50_000);
  });
});

describe('IBS / IFU', () => {
  it('IBS 19/23/26', () => {
    expect(computeIBS(da(1_000_000), 'production', {}, 2026).toDinars()).toBe(190_000);
    expect(computeIBS(da(1_000_000), 'construction', {}, 2026).toDinars()).toBe(230_000);
    expect(computeIBS(da(1_000_000), 'other', {}, 2026).toDinars()).toBe(260_000);
  });
  it('IBS: 10% on the part of the profit put back in a production', () => {
    const tax = (reinvested: number) => computeIBS(da(1_000_000), 'production', { reinvested: da(reinvested) }, 2026);
    expect(tax(0).toDinars()).toBe(190_000);
    expect(tax(400_000).toDinars()).toBe(154_000); // 40 000 + 19% of 600 000
    expect(tax(1_000_000).toDinars()).toBe(100_000);
    expect(tax(1_500_000).toDinars()).toBe(100_000); // "dans la limite du bénéfice imposable déclaré"
    expect(() => tax(-0.01)).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
  });
  it('IBS: no reduced rate outside a production, nor on a mere yes', () => {
    const reinvested = da(400_000);
    for (const activity of ['construction', 'tourism', 'other'] as const) {
      expect(() => computeIBS(da(1_000_000), activity, { reinvested }, 2026), activity).toThrow(
        expect.objectContaining({ code: 'INVALID_INPUT' }),
      );
    }
    expect(() => computeIBS(da(1_000_000), 'production', { reinvested: true as unknown as Dinar }, 2026)).toThrow(
      expect.objectContaining({ code: 'INVALID_INPUT' }),
    );
  });
  it('IBS withholding 10/40/20/30', () => {
    expect(computeIBSWithholding(da(100_000), 'interest', 2026).toDinars()).toBe(10_000);
    expect(computeIBSWithholding(da(100_000), 'foreign-services', 2026).toDinars()).toBe(30_000);
  });
  it('IFU 5/12/0.5', () => {
    expect(computeIFU(da(2_000_000), 'goods', 2026).toDinars()).toBe(100_000);
    expect(computeIFU(da(2_000_000), 'services', 2026).toDinars()).toBe(240_000);
    expect(computeIFU(da(2_000_000), 'auto-entrepreneur', 2026).toDinars()).toBe(10_000);
  });
});

describe('Foncier & amortissement', () => {
  it('foncier bâti 3% / vacant secondary 11%', () => {
    expect(computeFoncierBati(da(100_000), {}, 2026).toDinars()).toBe(3_000);
    expect(computeFoncierBati(da(100_000), { vacantSecondary: true }, 2026).toDinars()).toBe(11_000);
  });
  it('foncier non-bâti by surface and agricultural', () => {
    expect(computeFoncierNonBati(da(100_000), { surface: 400 }, 2026).toDinars()).toBe(5_000);
    expect(computeFoncierNonBati(da(100_000), { surface: 800 }, 2026).toDinars()).toBe(7_000);
    expect(computeFoncierNonBati(da(100_000), { surface: 2_000 }, 2026).toDinars()).toBe(10_000);
    expect(computeFoncierNonBati(da(100_000), { agricultural: true }, 2026).toDinars()).toBe(3_000);
  });
  it('amortissement linear / degressive / progressive', () => {
    expect(amortizationLinear(da(1_000_000), 5).toDinars()).toBe(200_000);
    expect(amortizationDegressive(da(1_000_000), 5, 2026).toDinars()).toBe(400_000); // coeff 2 / life 5
    // progressive SYD: year 1 of 4 = 1/10 of base; full schedule sums to base
    expect(amortizationProgressive(da(1_200_000), 4, 1).toDinars()).toBe(120_000);
    const total = [1, 2, 3, 4]
      .map((k) => amortizationProgressive(da(1_200_000), 4, k).toDinars())
      .reduce((a, b) => a + b, 0);
    expect(total).toBe(1_200_000);
  });
  it('amortissement rounds once, on the exact share', () => {
    // 10 005 ÷ 6 = 1 667.5 centimes: a base × 0.1666… falls just under the half
    expect(amortizationLinear(da(100.05), 6).toCentimes()).toBe(1_668);
    expect(amortizationDegressive(da(100.05), 15, 2026).toCentimes()).toBe(1_668); // 2.5 / 15
    expect(amortizationProgressive(da(100.03), 7, 2).toCentimes()).toBe(715); // 2 / 28
  });
  it('amortissement accepts a life that is not a whole number of years', () => {
    expect(amortizationLinear(da(350), 3.5).toDinars()).toBe(100);
    expect(amortizationLinear(da(100), 10 / 3).toDinars()).toBe(30);
    // 56 and 40 months: 2 143.5 and 4 513.5 centimes
    expect(amortizationLinear(da(100.03), 56 / 12).toCentimes()).toBe(2_144);
    expect(amortizationDegressive(da(100.3), 40 / 12, 2026).toCentimes()).toBe(4_514);
    expect(amortizationProgressive(da(4.62), 2.2, 2).toCentimes()).toBe(263); // 4 / 7.04
  });
  it('amortissement: no declining balance under 3 years', () => {
    expect(amortizationDegressive(da(1_000_000), 3, 2026).toDinars()).toBe(500_000); // 1.5 / 3
    for (const life of [1, 2, 2.99]) {
      expect(() => amortizationDegressive(da(1_000_000), life, 2026), String(life)).toThrow(
        expect.objectContaining({ code: 'INVALID_INPUT' }),
      );
    }
  });
  it('amortissement refuses a life that is not a number', () => {
    expect(() => amortizationLinear(da(100), NaN)).toThrow('usefulLifeYears');
  });
});
