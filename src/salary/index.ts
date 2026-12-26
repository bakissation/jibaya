// What the law fixes about a salary, by date. A day that no text read covers is an error, never the nearest row.
export type { DecimalText, LawRef, Validity } from './law.js';
export {
  irgScale,
  irgScaleById,
  southernReduction,
  type Abatement,
  type ExcludedSector,
  type IrgScale,
  type IrgStatus,
  type Relief,
  type ReliefRule,
  type SalaryBracket,
  type ScaleId,
  type SouthernReduction,
  type SouthernWilaya,
} from './scales.js';
export {
  monthlyIrg,
  nonMonthlyIrg,
  occasionalIrg,
  type IrgCase,
  type MonthlyIrg,
  type OccasionalWork,
} from './irg.js';
export { arrearsIrg, arrearsMonths, type ArrearsIrg } from './arrears.js';
export {
  buildingShares,
  cnas,
  cnasRates,
  type BuildingShares,
  type CnasBranch,
  type CnasRates,
  type CnasShares,
} from './contributions.js';
export { trainingTaxes, type HalfYear, type TrainingTaxes } from './training.js';
export { minimumWage, type MinimumWage } from './minimum-wage.js';
