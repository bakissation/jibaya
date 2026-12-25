import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import * as jibaya from '../src/index.js';
import {
  Dinar,
  arrearsIrg,
  arrearsMonths,
  buildingShares,
  cnas,
  grossFromNet,
  irgScaleById,
  monthlyIrg,
  occasionalIrg,
  payroll,
  payrollBatch,
  trainingTaxes,
  type HalfYear,
  type IrgCase,
  type IrgScale,
  type OccasionalWork,
  type ScaleId,
} from '../src/index.js';
import { FILES, answer } from './vectors/check.mjs';

// The same files as the Rust crate `jibaya`: change them there, then copy them here.
describe.each(FILES)('%s', (file: string) => {
  const url = new URL(`./vectors/${file}.json`, import.meta.url);
  const { cases } = JSON.parse(readFileSync(url, 'utf8')) as { cases: { fn: string; args: object; expect: object }[] };
  it.each(cases.map((vector) => [JSON.stringify([vector.fn, vector.args]), vector] as const))('%s', (_, vector) => {
    expect(answer(jibaya, vector)).toEqual(vector.expect);
  });
});

const code = (expected: string): object => expect.objectContaining({ name: 'JibayaError', code: expected });

describe('what the types of Rust make impossible', () => {
  const on = '2026-06-30';
  const da = (dinars: number): Dinar => Dinar.fromDinars(dinars);
  const scale = irgScaleById('From2022');
  const person: IrgCase = { status: 'ordinary', married: false, reduction: '0' };
  const irg = (bad: object, base = '31000'): object => monthlyIrg(base, bad as IrgCase, scale);

  it('a name that is not in its list, or is missing, is UNKNOWN_CATEGORY', () => {
    for (const status of ['disabled', 'retiree', 'toString', '', undefined, null]) {
      expect(() => irg({ ...person, status }), String(status)).toThrow(code('UNKNOWN_CATEGORY'));
      // Even when nothing is due.
      expect(() => irg({ ...person, status }, '0'), String(status)).toThrow(code('UNKNOWN_CATEGORY'));
      const arrears = (): object => arrearsIrg('40950', '27300', 3, { ...person, status } as IrgCase, on);
      expect(arrears, String(status)).toThrow(code('UNKNOWN_CATEGORY'));
    }
    for (const work of ['intellectual', 'other', 'toString', undefined]) {
      expect(() => occasionalIrg('40000', work as OccasionalWork, on), work).toThrow(code('UNKNOWN_CATEGORY'));
    }
    expect(() => irgScaleById('From2004' as ScaleId)).toThrow(code('UNKNOWN_CATEGORY'));
    for (const made of [{ ...scale }, { ...scale, brackets: [] }, undefined]) {
      expect(() => monthlyIrg('31000', person, made as IrgScale)).toThrow(code('UNKNOWN_CATEGORY'));
    }
  });
  it('any other argument that is missing is INVALID_INPUT', () => {
    expect(() => irg({ ...person, married: undefined })).toThrow(code('INVALID_INPUT'));
    expect(() => irg({ ...person, reduction: undefined })).toThrow(code('INVALID_INPUT'));
    expect(() => irg(undefined as unknown as object)).toThrow(code('INVALID_INPUT'));
    expect(() => cnas(undefined as unknown as Dinar, on)).toThrow(code('INVALID_INPUT'));
    expect(() => buildingShares(undefined as unknown as Dinar, on)).toThrow(code('INVALID_INPUT'));
    for (const owed of [undefined, null, [null], ['2026-03-01']]) {
      expect(() => arrearsMonths(owed as never), String(owed)).toThrow(code('INVALID_INPUT'));
    }
  });
  it('training taxes ask how many people there are', () => {
    const halfYear = { payroll: da(6_000_000), trainingSpent: da(0), apprenticeshipSpent: da(0) };
    for (const employees of [undefined, null, -1, 19.5, NaN, '25']) {
      const due = (): object => trainingTaxes({ ...halfYear, employees } as HalfYear, on);
      expect(due, String(employees)).toThrow(code('INVALID_INPUT'));
    }
    expect(() => trainingTaxes({ employees: 25 } as HalfYear, on)).toThrow(code('INVALID_INPUT'));
    expect(() => trainingTaxes(undefined as unknown as HalfYear, on)).toThrow(code('INVALID_INPUT'));
  });
  it('arrears are for 65 535 months at most', () => {
    for (const months of [0, -1, 1.5, NaN, 65_536]) {
      expect(() => arrearsIrg('0', '27000', months, person, on), String(months)).toThrow(code('INVALID_INPUT'));
    }
    expect(arrearsIrg('0', '27000', 65_535, person, on).tax.isZero()).toBe(true);
    expect(() => arrearsMonths([['0001-01-01', '9999-12-31']])).toThrow(code('INVALID_INPUT'));
    // 48 000 months twice.
    expect(() => arrearsMonths([['0001-01-01', '4000-12-31'], ['4001-01-01', '8000-12-31']])).toThrow(
      code('INVALID_INPUT'),
    );
  });
  it('an amount that a Dinar cannot hold is INVALID_INPUT, never a MoneyError', () => {
    const most = Dinar.fromCentimes(Number.MAX_SAFE_INTEGER);
    expect(() => arrearsIrg('0', '270000000000000', 3, person, on)).toThrow(code('INVALID_INPUT'));
    expect(() => payroll(most, {}, 2026)).toThrow(code('INVALID_INPUT'));
    expect(() => grossFromNet(most, {}, 2026)).toThrow(code('INVALID_INPUT'));
    const half = { gross: da(40_000_000_000_000) };
    expect(() => payrollBatch([half, half, half], 2026)).toThrow(code('INVALID_INPUT'));
    expect(cnas(most, on).employer.toCentimes()).toBe(2_251_799_813_685_248); // a quarter, rounded up
  });
});

describe('days and decimals', () => {
  it('refuses what is not a day', () => {
    for (const day of ['2026-02-31', '2026-13-01', '2026-1-1', '31/01/2026', '', '0000-01-01']) {
      expect(() => jibaya.minimumWage(day), day).toThrow(expect.objectContaining({ code: 'INVALID_INPUT' }));
    }
  });
  it('refuses what is not a decimal', () => {
    for (const base of ['', '1e3', '1,5', ' 1', '.5', 'NaN']) {
      expect(() => jibaya.nonMonthlyIrg(base, '2026-01-31'), base).toThrow(
        expect.objectContaining({ code: 'INVALID_INPUT' }),
      );
    }
  });
});
