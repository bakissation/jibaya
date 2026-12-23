# @bakissation/jibaya

**Algerian tax & fiscal formulas in TypeScript** — IRG, IBS, IFU, VAT, droit de timbre, enregistrement, taxe foncière, social contributions (CNAS/CASNOS/CACOBATPH), penalties and indirect duties. Every figure is **cited to its article**, **versioned by Loi de Finances year**, and returned as a **[`Dinar`](https://github.com/bakissation/dinar)** so the money math never drifts.

[![npm](https://img.shields.io/npm/v/@bakissation/jibaya?label=npm&color=cb3837)](https://www.npmjs.com/package/@bakissation/jibaya)
[![CI](https://github.com/bakissation/jibaya/actions/workflows/ci.yml/badge.svg)](https://github.com/bakissation/jibaya/actions/workflows/ci.yml)
[![license](https://img.shields.io/badge/license-MIT-blue)](./LICENSE)

```bash
npm install @bakissation/jibaya
```

`@bakissation/dinar` comes with it (it's a dependency) — `import { Dinar }` from it to build amounts.

## Why

Algerian fiscal rules are scattered across six codes and change every Loi de Finances. `jibaya` encodes them as plain, tree-shakeable functions: money in, money out, each one law-cited in its JSDoc and keyed to the LF year, or to the day for what the law fixes about a salary. Its only dependency is `@bakissation/dinar`.

```ts
import { Dinar } from '@bakissation/dinar';
import { computeIRG, computeVAT, payroll, invoice } from '@bakissation/jibaya';

computeIRG(Dinar.fromDinars(1_500_000)).format();      // → "346 800,00 DA" (Art. 104, LF 2026)
computeVAT(Dinar.fromDinars(100_000)).format();        // → "19 000,00 DA" (19%, Art. 21 CTCA)

// Composite helpers for real workflows
const slip = payroll(Dinar.fromDinars(80_000));        // CNAS-before-IRG ordering
slip.net.format();                                     // → "60 844,00 DA"

const bill = invoice({ ht: Dinar.fromDinars(100_000), paidInCash: true });
bill.ttc.format();                                     // → "121 380,00 DA" (VAT + cash stamp)
```

## What it covers

| Area | Functions |
|---|---|
| **IRG** | `computeIRG` · `computeSalaryIRG` · `computeRentalIRG` · `computeOccasionalIncomeTax` · `computeDividendTax` · `computeInterestTax` · `computeRealEstateGainTax` · `computeSecuritiesGainTax` |
| **Company / forfait** | `computeIBS` · `computeIBSWithholding` · `computeIFU` |
| **Property / depreciation** | `computeFoncierBati` · `computeFoncierNonBati` · `amortizationLinear/Degressive/Progressive` |
| **VAT** | `computeVAT` · `vatDue` · `isVATDeductible` · `vatDeductibleProrata` |
| **Stamp / registration** | `computeStampDuty` (+ constants) · `computeRegistrationDuty` · `registrationFixedDuty` · `lateRegistrationPenalty` |
| **Penalties** | `computeLatePaymentPenalty` · `computeInsufficiencyPenalty` |
| **Salary, by date** | `irgScale` · `monthlyIrg` · `southernReduction` · `nonMonthlyIrg` · `occasionalIrg` · `arrearsMonths` · `arrearsIrg` · `cnasRates` · `cnas` · `buildingShares` · `trainingTaxes` · `minimumWage` |
| **Social** | `cnasEmployee` · `cnasEmployer` · `fnpos` · `cnasBreakdown` · `casnos` · `cacobatph` |
| **Indirect duties** | `droitCirculationAlcool` · `droitCirculationVin` · `droitGarantie` · `droitEssai` · `taxeTabac` |
| **Helpers** | `payroll` · `grossFromNet` · `payrollBatch` · `invoice` · `ttcToHt` · `vatReturn` · `corporateTaxDue` · `ibsInstallments` · `dividendNet` · `interestNet` · `capitalGainNet` · `rentalIncomeNet` · `propertyTransferDuties` · `annualPropertyTax` · `selfEmployedAnnual` · `amountDueWithPenalties` |

## Years

```ts
import { computeDividendTax, LATEST_YEAR, supportedYears } from '@bakissation/jibaya';
import { Dinar } from '@bakissation/dinar';

computeDividendTax(Dinar.fromDinars(100_000));         // 10% — LF 2026 (default)
computeDividendTax(Dinar.fromDinars(100_000), 2025);   // 15% — LF 2025
supportedYears();                                      // [2025, 2026]
```

Most functions take an optional trailing `year`; omit it for the latest (`LATEST_YEAR`). `computeSalaryIRG` and `computeOccasionalIncomeTax` have no default, neither for the year nor for their options, and the functions by date take a day (`'2026-01-31'`).

Coming from version 2? See [what changed](./docs/getting-started.md#from-version-2-to-version-3).

## Notes

- **Not tax advice.** Rates are encoded from the official codes (see `docs/`), but edge cases, exemptions and rulings vary — verify against the current texts for filing.
- The tax on a salary is rounded as Art. 324-1 of the CIDTA says: the base is cut to DA 10 and the tax goes to the nearest DA 0.10. The other results are to the centime.
- A tax collected is rounded to the dinar when it is paid (LF 2016, art. 36), which this package does not do.

See [`docs/`](./docs) for the full API reference and the per-tax legal sources.

## License

MIT © Abdelbaki Berkati

## Credits

Built and maintained by **Abdelbaki Berkati** — [berkati.xyz](https://berkati.xyz) · [@bakissation](https://github.com/bakissation).
