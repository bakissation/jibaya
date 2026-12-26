import { Dinar } from '@bakissation/dinar';
import { JibayaError } from '../errors.js';
import { da, inForce, type DecimalText, type LawRef, type Validity } from './law.js';

/**
 * Which monthly scale of the income tax. `From2005` is the scale of 2003 with a relief that goes further.
 * `From2008` has its relief from 1 January 2008: LFC 2008 art. 3, which writes it, has no day of effect and came out
 * on 27 July 2008. `From2010` ends on 31 May 2020, `FromJune2020` with that year.
 */
export type ScaleId = 'From2003' | 'From2005' | 'From2008' | 'From2010' | 'FromJune2020' | 'From2021' | 'From2022';

export const STATUSES = ['ordinary', 'disabled-worker', 'general-scheme-retiree'] as const;

/** The situation of the person in the eyes of the tax. No relief names a retiree before 2008. */
export type IrgStatus = (typeof STATUSES)[number];

/** The rate on the part of the base above an amount, up to the next bracket. */
export interface SalaryBracket {
  above: Dinar;
  percent: DecimalText;
}

/** A share of the tax, held between two amounts. */
export interface Abatement {
  percent: DecimalText;
  least: Dinar;
  most: Dinar;
}

/** What a relief does to the tax: nothing is due, a share comes off, or the tax times a fraction less another. */
export type ReliefRule =
  | { kind: 'exempt' }
  | { kind: 'share'; percent: DecimalText; most: Dinar }
  | { kind: 'linear'; times: [number, number]; less: [number, number] };

/** A second relief, for the bases from `from` to under `below`. */
export interface Relief {
  statuses: readonly IrgStatus[];
  from: Dinar;
  below: Dinar;
  rule: ReliefRule;
  /** Where it is written, which is not always the article of the scale. */
  law: LawRef;
}

/** A monthly scale: every figure is for one month. */
export interface IrgScale {
  id: ScaleId;
  validity: Validity;
  /** The slices that are taxed, from the lowest. */
  brackets: readonly SalaryBracket[];
  /** Nothing is due on a base up to here, this amount included. */
  exemptUpTo: Dinar;
  /** The same for everybody, or by family until the end of 2007. */
  abatements: Abatement | { single: Abatement; married: Abatement };
  /** One at most applies to a base. */
  reliefs: readonly Relief[];
  law: LawRef;
}

export type SouthernWilaya =
  | 'Illizi'
  | 'Tindouf'
  | 'Adrar'
  | 'Tamanghasset'
  | 'Timimoun'
  | 'BordjBadjiMokhtar'
  | 'InSalah'
  | 'InGuezzam'
  | 'Djanet';

/** A sector without the reduction. Distributing and selling petroleum and gas products keeps it. */
export type ExcludedSector = 'hydrocarbons' | 'mines';

/** The reduction of the income tax in the southern wilayas. */
export interface SouthernReduction {
  /** The share of the tax that comes off, from 0 to 1. */
  share: DecimalText;
  /** Where the income is made and the person lives. */
  wilayas: readonly SouthernWilaya[];
  sectorsOut: readonly ExcludedSector[];
  /** Here the text gives the end. */
  validity: Validity;
  law: LawRef;
}

const cidta = (article: string, writtenBy: string): LawRef => ({ text: 'CIDTA', article, writtenBy });
const bracket = (above: number, percent: DecimalText): SalaryBracket => ({ above: da(above), percent });
const abatement = (percent: DecimalText, least: number, most: number): Abatement => ({
  percent,
  least: da(least),
  most: da(most),
});
const relief = (statuses: IrgStatus[], from: number, below: number, rule: ReliefRule, law: LawRef): Relief => ({
  statuses,
  from: da(from),
  below: da(below),
  rule,
  law,
});
/** The exemption of CIDTA 68 d, which LF 2021 art. 8 repealed. */
const exempt = (statuses: IrgStatus[], below: number, writtenBy: string): Relief =>
  relief(statuses, 0, below, { kind: 'exempt' }, cidta('68 d', writtenBy));
const share2010 = (from: number, below: number, percent: DecimalText): Relief =>
  relief(REDUCED, from, below, { kind: 'share', percent, most: da(1_000) }, LFC_2010);
const linear = (times: [number, number], less: [number, number]): ReliefRule => ({ kind: 'linear', times, less });

const REDUCED: IrgStatus[] = ['disabled-worker', 'general-scheme-retiree'];
const BRACKETS_2008 = [bracket(10_000, '20'), bracket(30_000, '30'), bracket(120_000, '35')];
const FORTY_PERCENT = abatement('40', 1_000, 1_500);
const EXEMPT_UNDER_20_000 = exempt(REDUCED, 20_000, 'LFC 2008 art. 3');
const LFC_2010 = cidta('104', 'LFC 2010 art. 2, 3');
const LFC_2020 = cidta('104', 'LFC 2020 art. 9');
const LF_2021 = cidta('104', 'LF 2021 art. 12');
const LF_2022 = cidta('104 II-3 a', 'LF 2022 art. 31');
const ORDINARY_2020 = linear([8, 3], [20_000, 3]);
const REDUCED_2020 = linear([5, 3], [12_500, 3]);
/** LF 2005 changed the relief and left the scale as it was. */
const SCALE_2003 = {
  brackets: [
    bracket(5_000, '10'),
    bracket(15_000, '20'),
    bracket(30_000, '30'),
    bracket(90_000, '35'),
    bracket(270_000, '40'),
  ],
  exemptUpTo: da(0),
  abatements: { single: abatement('10', 300, 1_500), married: abatement('30', 400, 1_500) },
  law: cidta('104', 'LF 2003 art. 14'),
};

const SCALES: readonly IrgScale[] = [
  {
    ...SCALE_2003,
    id: 'From2003',
    validity: { from: '2003-01-01', to: '2004-12-31' },
    reliefs: [exempt(['disabled-worker'], 12_000, 'LF 1998 art. 8')],
  },
  {
    ...SCALE_2003,
    id: 'From2005',
    validity: { from: '2005-01-01', to: '2007-12-31' },
    reliefs: [exempt(['disabled-worker'], 15_000, 'LF 2005 art. 6')],
  },
  {
    id: 'From2008',
    validity: { from: '2008-01-01', to: '2009-12-31' },
    brackets: BRACKETS_2008,
    exemptUpTo: da(0),
    abatements: FORTY_PERCENT,
    reliefs: [EXEMPT_UNDER_20_000],
    law: cidta('104', 'LF 2008 art. 5'),
  },
  {
    id: 'From2010',
    validity: { from: '2010-01-01', to: '2020-05-31' },
    brackets: BRACKETS_2008,
    exemptUpTo: da(0),
    abatements: FORTY_PERCENT,
    reliefs: [
      EXEMPT_UNDER_20_000,
      share2010(20_000, 25_000, '80'),
      share2010(25_000, 30_000, '60'),
      share2010(30_000, 35_000, '30'),
      share2010(35_000, 40_000, '10'),
    ],
    law: LFC_2010,
  },
  {
    id: 'FromJune2020',
    validity: { from: '2020-06-01', to: '2020-12-31' },
    brackets: BRACKETS_2008,
    exemptUpTo: da(30_000),
    abatements: FORTY_PERCENT,
    reliefs: [
      relief(['ordinary'], 30_000, 35_000, ORDINARY_2020, LFC_2020),
      relief(REDUCED, 30_000, 40_000, REDUCED_2020, LFC_2020),
    ],
    law: LFC_2020,
  },
  {
    id: 'From2021',
    validity: { from: '2021-01-01', to: '2021-12-31' },
    brackets: BRACKETS_2008,
    exemptUpTo: da(30_000),
    abatements: FORTY_PERCENT,
    reliefs: [
      relief(['ordinary'], 30_000, 35_000, ORDINARY_2020, LF_2021),
      relief(REDUCED, 30_000, 42_500, REDUCED_2020, LF_2021),
    ],
    law: LF_2021,
  },
  {
    id: 'From2022',
    validity: { from: '2022-01-01', to: '2026-12-31' },
    brackets: [
      bracket(20_000, '23'),
      bracket(40_000, '27'),
      bracket(80_000, '30'),
      bracket(160_000, '33'),
      bracket(320_000, '35'),
    ],
    exemptUpTo: da(30_000),
    abatements: FORTY_PERCENT,
    reliefs: [
      relief(['ordinary'], 30_000, 35_000, linear([137, 51], [27_925, 8]), LF_2022),
      relief(REDUCED, 30_000, 42_500, linear([93, 61], [81_213, 41]), LF_2022),
    ],
    law: LF_2022,
  },
];

const FOUR: SouthernWilaya[] = ['Illizi', 'Tindouf', 'Adrar', 'Tamanghasset'];
const NINE: SouthernWilaya[] = [...FOUR, 'Timimoun', 'BordjBadjiMokhtar', 'InSalah', 'InGuezzam', 'Djanet'];

const south = (
  from: string,
  to: string,
  writtenBy: string,
  wilayas = FOUR,
  sectorsOut: ExcludedSector[] = ['hydrocarbons'],
): SouthernReduction => ({
  share: '0.5',
  wilayas,
  sectorsOut,
  validity: { from, to },
  law: { text: 'LF 2000', article: '6', writtenBy },
});

/** Each renewal is a row: the wilayas and the sectors changed with some of them. */
const SOUTH: readonly SouthernReduction[] = [
  south('2000-01-01', '2004-12-31', 'LF 2000 art. 6'),
  south('2005-01-01', '2009-12-31', 'LF 2005 art. 16'),
  south('2010-01-01', '2012-12-31', 'LF 2010 art. 15'),
  south('2013-01-01', '2014-12-31', 'LF 2013 art. 21', FOUR, ['hydrocarbons', 'mines']),
  south('2015-01-01', '2019-12-31', 'LF 2015 art. 17'),
  south('2020-01-01', '2024-12-31', 'LFC 2020 art. 32', NINE),
  south('2025-01-01', '2029-12-31', 'LF 2025 art. 124', NINE),
];

/** The monthly scale in force on a day. Throws `UNKNOWN_DAY` when no text read covers it. */
export function irgScale(on: string): IrgScale {
  return inForce(SCALES, on);
}

/** A monthly scale by its name, whatever the day. */
export function irgScaleById(id: ScaleId): IrgScale {
  const scale = SCALES.find((row) => row.id === id);
  if (!scale) throw new JibayaError(`Unknown scale ${id}`, 'UNKNOWN_CATEGORY');
  return scale;
}

/** Refuses a scale that `irgScale` or `irgScaleById` did not give: the figures are those of the law. */
export function requireScale(scale: IrgScale): void {
  if (!SCALES.includes(scale)) throw new JibayaError('The scale is not one of the law', 'UNKNOWN_CATEGORY');
}

/** The reduction of the south on a day. Throws `UNKNOWN_DAY` when no text read covers it. */
export function southernReduction(on: string): SouthernReduction {
  return inForce(SOUTH, on);
}
