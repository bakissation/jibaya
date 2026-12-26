// Runs every vector on the npm package.
//
//   node check.mjs            the pinned release
//   node check.mjs <module>   another build of the package
import { readFileSync, realpathSync } from 'node:fs';
import { resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const FILES = [
  'salary-irg', 'salary-irg-scales', 'salary-irg-south', 'salary-irg-flat', 'salary-arrears', 'cnas', 'building',
  'training-taxes', 'minimum-wage', 'vat', 'stamp', 'ibs', 'ifu', 'penalties', 'casnos', 'irg',
];

export const load = (path = process.argv[2]) =>
  import(path ? pathToFileURL(resolve(path)).href : '@bakissation/jibaya');

/** A share of a dinar has no end: the vectors give four decimals of it, halves away from zero. */
function four(text) {
  const [, sign, whole, decimals = ''] = /^(-?)(\d+)(?:\.(\d+))?$/.exec(text);
  const units = BigInt(whole + decimals.padEnd(4, '0').slice(0, 4)) + (decimals[4] >= '5' ? 1n : 0n);
  const digits = String(units).padStart(5, '0');
  return `${sign}${digits.slice(0, -4)}.${digits.slice(-4)}`.replace(/\.?0+$/, '');
}

const irg = (found) => ({
  cutBase: found.cutBase.centimes,
  scaleTax: found.scaleTax,
  abatement: found.abatement,
  afterRelief: four(found.afterRelief),
  afterReduction: four(found.afterReduction),
  tax: found.tax.centimes,
});
const abatement = ({ percent, least, most }) => ({ percent, least: least.centimes, most: most.centimes });
const row = ({ validity, law }) => ({ from: validity.from, to: validity.to, law });

function relief({ statuses, from, below, rule, law }) {
  const band = { statuses, from: from.centimes, below: below.centimes };
  switch (rule.kind) {
    case 'exempt': return { ...band, exempt: true, law };
    case 'share': return { ...band, share: { percent: rule.percent, most: rule.most.centimes }, law };
    default: return { ...band, linear: { times: rule.times, less: rule.less }, law };
  }
}

const inCentimes = (dinars) => Math.round(dinars * 100);
/** The figures of a year for one subject, in the form of the vectors: rates as text, amounts in centimes. */
const FIGURES = {
  vat: ({ vat }) => ({
    normal: String(vat.normal),
    reduced: String(vat.reduced),
    cashLimit: inCentimes(vat.cashDeductibilityCap),
  }),
  stamp: ({ timbre }) => ({
    bands: [
      [inCentimes(timbre.quittanceExemptBelow), inCentimes(timbre.quittanceLow)],
      [inCentimes(timbre.quittanceBand1), inCentimes(timbre.quittanceMid)],
      [inCentimes(timbre.quittanceBand2), inCentimes(timbre.quittanceHigh)],
    ],
    least: inCentimes(timbre.quittanceFloor),
  }),
  ibs: ({ ibs, acomptes }) => ({
    production: String(ibs.production),
    construction: String(ibs.construction),
    tourism: String(ibs.tourism),
    other: String(ibs.other),
    reinvested: String(ibs.reinvested),
    least: inCentimes(ibs.minimum),
    interest: String(ibs.withholding.interest),
    anonymousSecurities: String(ibs.withholding.anonymousSecurities),
    management: String(ibs.withholding.management),
    foreignServices: String(ibs.withholding.foreignServices),
    instalment: String(acomptes.rate),
    instalmentsDue: acomptes.dueOn.map(({ month, day }) => [month, day]),
  }),
  ifu: ({ ifu }) => ({
    goods: String(ifu.goods),
    services: String(ifu.services),
    autoEntrepreneur: String(ifu.autoEntrepreneur),
    least: inCentimes(ifu.minimum),
    leastAutoEntrepreneur: inCentimes(ifu.minimumAutoEntrepreneur),
  }),
  penalties: ({ penalties }) => ({
    latePayment: String(penalties.recoveryBase),
    lateMonth: String(penalties.recoveryMonthly),
    lateMost: String(penalties.recoveryCap),
    lateReturnAndPayment: String(penalties.recoveryDeclarationCumul),
    insufficiency: [
      [0, String(penalties.insufficiencyLow)],
      [inCentimes(penalties.insufficiencyLowCeiling), String(penalties.insufficiencyMid)],
      [inCentimes(penalties.insufficiencyMidCeiling), String(penalties.insufficiencyHigh)],
    ],
  }),
  casnos: ({ social }) => ({
    percent: String(social.casnos),
    leastBase: inCentimes(social.casnosMinIncome),
    mostBase: inCentimes(social.casnosMaxIncome),
  }),
  irg: ({ irg }) => ({
    // The package has a bracket at 0 % and says where each one ends.
    brackets: irg.brackets.slice(1).map(({ rate }, at) => [inCentimes(irg.brackets[at].upTo), String(rate)]),
    jointFiling: String(irg.jointFilingAbatement),
    rentLimit: inCentimes(irg.rentalLiberatoireCeiling),
    rentHome: String(irg.rental.habitation),
    rentBusiness: String(irg.rental.commercial),
    rentLand: String(irg.rental.nonBati),
    rentFarm: String(irg.rental.agricultural),
    rentOverLimit: String(irg.rentalProvisional),
    dividend: String(irg.dividend),
    interest: String(irg.interest),
    anonymousSecurities: String(irg.anonymousSecurities),
    savingsLimit: inCentimes(irg.savingsThreshold),
    savingsLow: String(irg.savingsLow),
    savingsHigh: String(irg.savingsHigh),
    realEstateGain: String(irg.realEstateGain),
    mainHomeReduction: String(irg.realEstateGainPrimaryReduction),
    securitiesGain: String(irg.securitiesGain),
    securitiesGainReinvested: String(irg.securitiesGainReinvested),
  }),
};

function call(npm, { fn, args }) {
  const amount = (name) => npm.Dinar.fromCentimes(args[name]);
  const reinvested = () => ('reinvested' in args ? amount('reinvested') : undefined);
  const { year } = args;
  const situation = () => ({ status: args.status, married: args.married, reduction: args.reduction });
  switch (fn) {
    case 'monthlyIrg':
      return irg(npm.monthlyIrg(args.base, situation(), npm.irgScaleById(args.scale)));
    case 'irgScale':
      return { id: npm.irgScale(args.on).id };
    case 'irgScaleById': {
      const { id, brackets, exemptUpTo, abatements, reliefs, ...rest } = npm.irgScaleById(args.id);
      const { from, to, law } = row(rest);
      return {
        id,
        from,
        to,
        brackets: brackets.map(({ above, percent }) => [above.centimes, percent]),
        exemptUpTo: exemptUpTo.centimes,
        abatements: 'single' in abatements
          ? { single: abatement(abatements.single), married: abatement(abatements.married) }
          : abatement(abatements),
        reliefs: reliefs.map(relief),
        law,
      };
    }
    case 'southernReduction': {
      const { share, wilayas, sectorsOut, ...rest } = npm.southernReduction(args.on);
      return { share, wilayas, sectorsOut, ...row(rest) };
    }
    case 'nonMonthlyIrg':
      return { tax: npm.nonMonthlyIrg(args.base, args.on).centimes };
    case 'occasionalIrg':
      return { tax: npm.occasionalIrg(args.base, args.work, args.on).centimes };
    case 'arrearsMonths':
      return { months: npm.arrearsMonths(args.owed) };
    case 'arrearsIrg': {
      const found = npm.arrearsIrg(args.reference, args.arrears, args.months, situation(), args.paidOn);
      return {
        perMonth: four(found.perMonth),
        with: irg(found.with),
        without: irg(found.without),
        tax: found.tax.centimes,
      };
    }
    case 'cnasRates': {
      const { branches, housingFund, ...rest } = npm.cnasRates(args.on);
      return { branches, housingFund, ...row(rest) };
    }
    case 'cnas': {
      const { employee, employer, socialFund, housingFund } = npm.cnas(amount('base'), args.on);
      return {
        employee: employee.centimes,
        employer: employer.centimes,
        socialFund: socialFund.centimes,
        housingFund: housingFund.centimes,
      };
    }
    case 'buildingShares': {
      const { leave, badWeatherEmployer, badWeatherEmployee } = npm.buildingShares(amount('base'), args.on);
      return {
        leave: leave.centimes,
        badWeatherEmployer: badWeatherEmployer.centimes,
        badWeatherEmployee: badWeatherEmployee.centimes,
      };
    }
    case 'trainingTaxes': {
      const halfYear = {
        payroll: amount('payroll'),
        trainingSpent: amount('trainingSpent'),
        apprenticeshipSpent: amount('apprenticeshipSpent'),
        employees: args.employees,
      };
      const { training, apprenticeship, trainingExempt } = npm.trainingTaxes(halfYear, args.on);
      return { training: training.centimes, apprenticeship: apprenticeship.centimes, trainingExempt };
    }
    case 'minimumWage': {
      const { month, hour, monthHours, ...rest } = npm.minimumWage(args.on);
      return { month: month.centimes, hour: hour.centimes, monthHours, ...row(rest) };
    }
    case 'getRates':
      return FIGURES[args.of](npm.getRates(year));
    case 'computeVAT':
      return { tax: npm.computeVAT(amount('base'), Number(args.rate)).centimes };
    case 'vatDeductibleProrata':
      return { deductible: npm.vatDeductibleProrata(amount('vat'), Number(args.percent)).centimes };
    case 'isVATDeductible': {
      const paid = { paidInCash: args.cash !== 'no', paidIntoAccount: args.cash === 'banked' };
      return { deductible: npm.isVATDeductible(amount('inclTax'), paid, year) };
    }
    case 'computeStampDuty':
      return { duty: npm.computeStampDuty(amount('cash'), year).centimes };
    case 'computeIBS':
      return { tax: npm.computeIBS(amount('profit'), args.activity, { reinvested: reinvested() }, year).centimes };
    case 'computeIBSWithholding':
      return { tax: npm.computeIBSWithholding(amount('amount'), args.kind, year).centimes };
    case 'ibsInstallments': {
      const { acomptes } = npm.ibsInstallments(amount('reference'), year);
      return { instalments: acomptes.map(({ month, day, amount: due }) => [month, day, due.centimes]) };
    }
    case 'computeIFU':
      return { tax: npm.computeIFU(amount('turnover'), args.activity, year).centimes };
    case 'corporateTaxDue': {
      const { regime, activity } = args;
      return { due: npm.corporateTaxDue(amount('base'), { regime, activity, reinvested: reinvested() }, year).due.centimes };
    }
    case 'computeLatePaymentPenalty': {
      const late = { monthsLate: args.months, lateDeclarationCumul: args.lateReturn };
      return { penalty: npm.computeLatePaymentPenalty(amount('tax'), late, year).centimes };
    }
    case 'computeInsufficiencyPenalty':
      return { penalty: npm.computeInsufficiencyPenalty(amount('evaded'), year).centimes };
    case 'casnos':
      return { contribution: npm.casnos(amount('annualIncome'), year).centimes };
    case 'computeIRG':
      return { tax: npm.computeIRG(amount('taxable'), { jointFiling: args.jointFiling }, year).centimes };
    case 'computeRentalIRG':
      return { tax: npm.computeRentalIRG(amount('grossRent'), { use: args.use }, year).centimes };
    case 'computeDividendTax':
      return { tax: npm.computeDividendTax(amount('amount'), year).centimes };
    case 'computeInterestTax': {
      const kind = { anonymous: args.kind === 'anonymous-securities', savings: args.kind === 'savings' };
      return { tax: npm.computeInterestTax(amount('amount'), kind, year).centimes };
    }
    case 'computeRealEstateGainTax':
      return { tax: npm.computeRealEstateGainTax(amount('gain'), { principalResidence: args.mainHome }, year).centimes };
    case 'computeSecuritiesGainTax':
      return { tax: npm.computeSecuritiesGainTax(amount('gain'), { reinvest: args.reinvested }, year).centimes };
    default:
      throw new Error(`unknown function ${fn}`);
  }
}

/** What a build of the npm package answers, in the form of `expect`. */
export function answer(npm, vector) {
  try {
    return call(npm, vector);
  } catch (error) {
    if (!(error instanceof npm.JibayaError)) throw error;
    return { error: error.code };
  }
}

export const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

async function main() {
  const npm = await load();
  const faults = [];
  for (const file of FILES) {
    const { cases } = JSON.parse(readFileSync(new URL(`${file}.json`, import.meta.url), 'utf8'));
    for (const vector of cases) {
      const got = answer(npm, vector);
      if (!same(got, vector.expect)) faults.push(`${file}: got ${JSON.stringify(got)} for ${JSON.stringify(vector)}`);
    }
    console.log(`${file}: ${cases.length} cases`);
  }
  for (const fault of faults) console.error(fault);
  console.log(`${faults.length} faults`);
  process.exitCode = faults.length === 0 ? 0 : 1;
}

if (process.argv[1] && realpathSync(process.argv[1]) === fileURLToPath(import.meta.url)) await main();
