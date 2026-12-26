import type { Dinar } from '@bakissation/dinar';
import { BUILDING, cnasRates } from '../salary/contributions.js';
import { OCCASIONAL } from '../salary/irg.js';
import { irgScale } from '../salary/scales.js';
import type { RateSet } from './types.js';

const FIRST_DAY = '2026-01-01';
const scale = irgScale(FIRST_DAY);
const abatement = 'single' in scale.abatements ? scale.abatements.single : scale.abatements;
const { branches, housingFund } = cnasRates(FIRST_DAY);

const yearly = (month: Dinar): number => 12 * month.toDinars();
const limits = scale.brackets.map(({ above }) => yearly(above));
const total = (who: 'employer' | 'employee' | 'socialFund'): number =>
  branches.reduce((sum, branch) => sum + Number(branch[who]), 0);
const BRANCH_NAMES = [
  ['assurances-sociales', 'social-insurance'],
  ['accidents-travail', 'work-accidents'],
  ['retraite', 'pension'],
  ['retraite-anticipee', 'early-retirement'],
  ['chomage', 'unemployment'],
] as const;

/**
 * Rates in force for the 2026 Loi de Finances year. All figures are cited to
 * their article in `docs/`. This is the canonical set; other years are expressed
 * as overrides of it. What the law fixes about a salary is read from the tables of
 * `src/salary`, which have their own days and articles.
 */
export const RATES_2026: RateSet = {
  year: 2026,

  irg: {
    // Art. 104 CIDTA: the scale of a year is twelve times the one of a month.
    brackets: ['0', ...scale.brackets.map(({ percent }) => percent)].map((rate, at) => ({
      upTo: limits[at] ?? null,
      rate: Number(rate),
    })),
    jointFilingAbatement: 10,
    salaryAbatement: Number(abatement.percent),
    salaryAbatementMin: yearly(abatement.least),
    salaryAbatementMax: yearly(abatement.most),
    salaryExemptThreshold: scale.exemptUpTo.toDinars(),
    rental: { habitation: 7, commercial: 15, nonBati: 15, agricultural: 10 },
    rentalLiberatoireCeiling: 1_800_000,
    rentalProvisional: 7,
    occasional: {
      teachingResearchOrAssistance: Number(OCCASIONAL['teaching-research-or-assistance']),
      otherIntellectual: Number(OCCASIONAL['other-intellectual']),
    },
    dividend: 10, // LF 2026 cut this from 15% (Art. 104-II-4)
    interest: 10,
    anonymousSecurities: 50,
    savingsLow: 1,
    savingsHigh: 10,
    savingsThreshold: 50_000,
    realEstateGain: 15,
    realEstateGainPrimaryReduction: 50,
    securitiesGain: 15,
    securitiesGainReinvested: 5,
  },

  ibs: {
    production: 19,
    construction: 23,
    tourism: 23,
    other: 26,
    reinvested: 10,
    minimum: 10_000, // Art. 356-9
    withholding: { interest: 10, anonymousSecurities: 40, management: 20, foreignServices: 30 },
  },

  ifu: {
    goods: 5,
    services: 12,
    autoEntrepreneur: 0.5,
    minimum: 30_000, // Art. 365 bis
    minimumAutoEntrepreneur: 10_000,
  },

  foncier: {
    bati: 3,
    batiVacantSecondary: 11,
    nonBatiUnurbanized: 5,
    nonBatiSmall: 5,
    nonBatiMedium: 7,
    nonBatiLarge: 10,
    nonBatiAgricultural: 3,
    surfaceSmall: 500,
    surfaceMedium: 1_000,
  },

  amortissement: { short: 1.5, medium: 2, long: 2.5 },

  vat: { normal: 19, reduced: 9, cashDeductibilityCap: 1_000_000 },

  timbre: {
    quittanceLow: 1,
    quittanceMid: 1.5,
    quittanceHigh: 2,
    quittanceBand1: 30_000,
    quittanceBand2: 100_000,
    quittanceFloor: 5,
    quittanceExemptBelow: 300,
    receiptFlat: 50,
    dimension: 30,
    effet: 500,
  },

  enregistrement: {
    propertySale: 5,
    donation: 5,
    successionCloseFamily: 3,
    succession: 5,
    shareTransfer: 2.5,
    realEstateExchange: 2.5,
    // Art. 248: "un droit de 0,5 %, sans que ce droit ne puisse être inférieur à 1.000 DA. Toutefois, dans le cas de
    // sociétés par actions, ce droit ne peut être inférieur à 10.000 DA et supérieur à 300.000 DA".
    companyContribution: 0.5,
    // Art. 250: "Le droit établi par l'article 248 ci-dessus est perçu au taux de 1%".
    capitalisedProfits: 1,
    companyMinimum: 1_000,
    jointStockMinimum: 10_000,
    jointStockMaximum: 300_000,
    fixed: { mid: 1_500, high: 3_000, major: 1_500_000 }, // Art. 208, 212 and 212 bis
    // Art. 93 Code de l'Enregistrement: "une pénalité de 10 % des droits éludés si le retard est de un (01) à trente
    // (30) jours", then "3 % par mois ou fraction de mois de retard", together "un maximum de 25 %".
    lateInterest: 10,
    lateMonthly: 3,
    lateCap: 25,
  },

  penalties: {
    recoveryBase: 10,
    recoveryMonthly: 3,
    recoveryCap: 25,
    recoveryDeclarationCumul: 15,
    insufficiencyLow: 10,
    insufficiencyMid: 15,
    insufficiencyHigh: 25,
    insufficiencyLowCeiling: 50_000,
    insufficiencyMidCeiling: 200_000,
  },

  social: {
    cnasEmployee: total('employee'),
    cnasEmployer: total('employer'),
    socialFund: total('socialFund'),
    fnpos: Number(housingFund),
    btphSurcharge: Number(BUILDING.badWeather),
    cnasBranches: BRANCH_NAMES.map(([name, id]) => {
      const row = branches.find(({ branch }) => branch === id);
      return { branch: name, employer: Number(row?.employer), employee: Number(row?.employee) };
    }),
    casnos: 15,
    casnosTurnover: { goods: 25, services: 35 }, // décret exécutif 15-289 art. 14, written by 24-49
    casnosMinIncome: 216_000,
    casnosMaxIncome: 4_320_000,
    cacobatph: Number(BUILDING.leave),
  },

  indirect: {
    alcoholCirculation: {
      medicinal: 60,
      perfumery: 1_200,
      'sparkling-base': 5_000,
      aperitif: 150_000,
      whisky: 300_000,
      other: 150_000,
    },
    wineCirculation: 50_000,
    garantiePerHectogram: { gold: 16_000, silver: 250, platinum: 30_000 },
    tobaccoPerPacket: 75, // LF 2002 art. 36, written by LF 2026 art. 102
  },

  // Art. 356-2 CIDTA: "trois (3) versements d'acomptes", "au plus tard, le 20 mars, le 20 juin et le 20 novembre";
  // 356-3: "égal à 30 % de l'impôt afférent au bénéfice du dernier exercice clos".
  acomptes: { rate: 30, dueOn: [{ month: 3, day: 20 }, { month: 6, day: 20 }, { month: 11, day: 20 }] },
};
