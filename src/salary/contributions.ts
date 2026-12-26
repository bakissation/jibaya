import type { Dinar } from '@bakissation/dinar';
import { requireAmount } from '../internal.js';
import { ZERO, add, fraction, fromDinar, percentOf, toDinar, toText } from './fraction.js';
import { inForce, requireInForce, type DecimalText, type LawRef, type Validity } from './law.js';

/** The rates of a branch of social security, in percent. */
export interface CnasBranch {
  branch: 'social-insurance' | 'work-accidents' | 'pension' | 'unemployment' | 'early-retirement';
  employer: DecimalText;
  employee: DecimalText;
  /** Paid by the fund for social works. */
  socialFund: DecimalText;
}

/** The rates of the social contributions on a salary. */
export interface CnasRates {
  branches: readonly CnasBranch[];
  /** The share of the fund for social works that goes to the housing fund (FNPOS), outside the branches. */
  housingFund: DecimalText;
  validity: Validity;
  /** Where the branches are written. The housing fund is in décret exécutif 94-186 art. 3. */
  law: LawRef;
}

/** The contributions on a base, each rounded on its own. */
export interface CnasShares {
  /** Withheld from the employee. */
  employee: Dinar;
  employer: Dinar;
  /** Paid by the fund for social works to the pension branch. */
  socialFund: Dinar;
  /** Paid by the fund for social works to the housing fund (FNPOS). */
  housingFund: Dinar;
}

/** The contributions of the building trades (CACOBATPH) on a base, each rounded on its own. */
export interface BuildingShares {
  /** Paid leave, paid by the employer. */
  leave: Dinar;
  badWeatherEmployer: Dinar;
  /** Withheld from the employee. */
  badWeatherEmployee: Dinar;
}

const CNAS: readonly CnasRates[] = [
  {
    branches: [
      { branch: 'social-insurance', employer: '11.5', employee: '1.5', socialFund: '0' },
      { branch: 'work-accidents', employer: '1.25', employee: '0', socialFund: '0' },
      { branch: 'pension', employer: '11', employee: '6.75', socialFund: '0.5' },
      { branch: 'unemployment', employer: '1', employee: '0.5', socialFund: '0' },
      { branch: 'early-retirement', employer: '0.25', employee: '0.25', socialFund: '0' },
    ],
    housingFund: '0.5',
    // The decree gives no day of effect and was published on 16/09/2015: the first whole month after it.
    validity: { from: '2015-10-01', to: '2026-12-31' },
    law: { text: 'Décret 94-187', article: '2', writtenBy: 'Décret exécutif 15-236 art. 1' },
  },
];

/** The rates of the building trades, in percent. Bad weather is owed twice, by the employer and by the employee. */
export const BUILDING = { leave: '12.21', badWeather: '0.375' } as const;

/** The rates of the social contributions on a day. Throws `UNKNOWN_DAY` when no text read covers it. */
export function cnasRates(on: string): CnasRates {
  return inForce(CNAS, on);
}

/**
 * The social contributions on a base. There is no ceiling. A base under 0, when pay is taken back, gives
 * the same shares with the other sign.
 */
export function cnas(base: Dinar, on: string): CnasShares {
  const { branches, housingFund } = cnasRates(on);
  const total = (who: 'employee' | 'employer' | 'socialFund'): Dinar =>
    share(base, toText(branches.reduce((sum, branch) => add(sum, fraction(branch[who], who)), ZERO)));
  return {
    employee: total('employee'),
    employer: total('employer'),
    socialFund: total('socialFund'),
    housingFund: share(base, housingFund),
  };
}

/**
 * The contributions of the building trades on a base, which is the one of the social contributions
 * (décret exécutif 97-46 art. 2 and 3).
 */
export function buildingShares(base: Dinar, on: string): BuildingShares {
  requireInForce({ from: '1997-03-01', to: '2026-12-31' }, on);
  return {
    leave: share(base, BUILDING.leave),
    badWeatherEmployer: share(base, BUILDING.badWeather),
    badWeatherEmployee: share(base, BUILDING.badWeather),
  };
}

const share = (base: Dinar, percent: DecimalText): Dinar =>
  toDinar(percentOf(fromDinar(requireAmount(base, 'base')), percent), 'base');
