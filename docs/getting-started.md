# Getting started

```bash
npm install @bakissation/jibaya
```

`@bakissation/dinar` is installed automatically (it's a dependency of `jibaya`). You `import { Dinar }` from it to build amounts; `jibaya` returns `Dinar` values.

## Money in, money out

```ts
import { Dinar } from '@bakissation/dinar';
import { computeIRG, computeIBS } from '@bakissation/jibaya';

const taxable = Dinar.fromDinars(1_500_000);
computeIRG(taxable, {}, 2026).toDinars();   // 346800
computeIRG(taxable, {}, 2026).format();     // "346 800,00 DA"

computeIBS(Dinar.fromDinars(1_000_000), 'production', {}, 2026).format(); // "190 000,00 DA"
```

## Years and days

Most functions take a **trailing** `year`, the one of the Loi de Finances. It has no default: an amount taxed by the text of another year would go unseen.

```ts
import { computeDividendTax, LATEST_YEAR, supportedYears, getRates } from '@bakissation/jibaya';
import { Dinar } from '@bakissation/dinar';

computeDividendTax(Dinar.fromDinars(100_000), 2026); // 10 000, LF 2026
computeDividendTax(Dinar.fromDinars(100_000), 2025); // 15 000, LF 2025
LATEST_YEAR;        // 2026, for information
supportedYears();   // [2025, 2026]
getRates(2026).vat; // { normal: 19, reduced: 9, cashDeductibilityCap: 1000000 }
```

An unknown year, or none, throws `JibayaError` with code `UNKNOWN_YEAR`. `computeSalaryIRG` and `computeOccasionalIncomeTax` ask for their options too. What the law fixes about a salary goes by the day:

```ts
import { irgScale, minimumWage, monthlyIrg } from '@bakissation/jibaya';

const person = { status: 'ordinary', married: false, reduction: '0' } as const;
monthlyIrg('72800', person, irgScale('2026-06-30')).tax.format(); // "11 956,00 DA"
monthlyIrg('32760', person, irgScale('2004-06-30')).tax.format(); // "4 345,20 DA"
minimumWage('2025-12-31').month.format();                         // "20 000,00 DA"
```

A day that no text read covers throws `UNKNOWN_DAY`.

## Helpers for whole workflows

```ts
import { payroll, invoice, vatReturn } from '@bakissation/jibaya';
import { Dinar } from '@bakissation/dinar';

const slip = payroll(Dinar.fromDinars(80_000), {}, 2026);
slip.net.format();          // "60 844,00 DA"
slip.employerCost.format(); // "100 800,00 DA": 80 000 + 25.5% + 0.5% for housing (FNPOS)

invoice({ ht: Dinar.fromDinars(100_000), paidInCash: true }, 2026).ttc.format(); // "121 380,00 DA"

vatReturn({ collected: Dinar.fromDinars(50_000), deductible: Dinar.fromDinars(30_000) }).due.format(); // "20 000,00 DA"
```

## Rounding

The tax on a salary and on occasional work follows Art. 324-1 of the CIDTA: the base is cut down to DA 10 (to DA 1 under DA 10), and the tax goes to the nearest DA 0.10. The acomptes of the IBS go down to the dinar (Art. 356-3). The tax withheld on interest goes to the nearest DA 10, and is DA 10 at least (Art. 126). The other results are to the centime, the `Dinar` granularity.

An amount given in decimals is taken to 15 of them first, so that the noise of a division (`30009.999...96`) does not lower a base by DA 10.

A tax collected is rounded to the dinar when it is paid (LF 2016, art. 36). This package does not do it: round the total that you pay.

## From version 2 to version 3

| | Version 2 | Version 3 |
|---|---|---|
| Every `year`, `getRates` included | 2026 when left out | always given: without it, `UNKNOWN_YEAR` |
| `computeVAT`, `ttcToHt` | `(amount, rate?, year?)`, `'normal'` when the rate was left out | `(amount, rate, year)`; with a rate that is a number, `(amount, rate)` |
| `computeSalaryIRG` | `(taxable, options?, year?)` | `(taxable, options, year)`: both required. Without them, `INVALID_INPUT` or `UNKNOWN_YEAR` |
| Tax on a salary, `payroll` included | base and tax to the centime: 31 000 gives 587.13, 30 005 gives 4.62 | base cut to DA 10, tax to DA 0.10: 587.10 and 0 |
| `computeOccasionalIncomeTax` | `(amount, options?, year?)`, 15% when `kind` was left out or unknown | `(amount, options, year)`: both required, an unknown `kind` is `UNKNOWN_CATEGORY` |
| Its `kind`, 10% | `'intellectual'` | `'teaching-research-or-assistance'` |
| Its `kind`, 15% | `'other'` | `'other-intellectual'` |
| Its rounding | 12 345.67 at 15% gives 1 851.85 | base cut and tax rounded: 1 851.00 |
| `RATES_2026.irg.occasional` (and 2025, `getRates`) | `{ intellectual, other }` | `{ teachingResearchOrAssistance, otherIntellectual }` |
| `payroll().employerCost` | without the housing fund: 80 000 costs 100 400 | with it, in `fnpos`: 100 800 |
| `payroll(gross, { btph: true })` | the net keeps the employee's 0.375% of bad weather: 45 000 leaves 37 593.50 | withheld, in `badWeatherEmployee`: 37 424.75 |
| `Payslip` and the totals of `payrollBatch` | | `fnpos` and `badWeatherEmployee` are new and always there |
| `grossFromNet` | one of the salaries with that net | the highest one: a net of 60 843.50 gives 79 996.48 and not 79 999.24, by the new rounding |
| `JibayaErrorCode` | three codes | `UNKNOWN_DAY` is new |
| `reinvested` of `computeIBS` and `corporateTaxDue` | `true`: 10% on the whole profit, whatever the activity | the reinvested amount, for `'production'` only (Art. 142 bis): 400 000 of 1 000 000 gives 154 000 |
| `corporateTaxDue`, IBS | no minimum, a loss refused | DA 10 000 at least, a loss included (Art. 356-9) |
| `ibsInstallments` | two `acomptes` of 30%, as amounts, to the centime | three, each `{ month, day, amount }`, down to the dinar: 300 000 gives 90 000 on 20 March, 20 June and 20 November |
| `RATES_2026.acomptes` (and 2025) | `{ rate, count }` | `{ rate, dueOn }` |
| `vatDeductibleProrata` | the percentage as given: 61.2 deducts 61.2% | up to the unit (Art. 39 of the CTCA): 62%. Under 0 or over 100, `INVALID_INPUT` |
| `computeVAT`, `vatDeductibleProrata`, `invoice` | an amount under 0 refused | accepted, for a credit note. The stamp duty still refuses it |
| `isVATDeductible`, a credit note over DA 1 000 000 in cash | `true` | `false`, as for its invoice |
| `lateRegistrationPenalty` | 5%, then 3% a full month: 5 000 on 100 000 | 10% for the first 30 days, then 3% a month begun (Art. 93): 10 000 |
| `amortizationDegressive` | a life under 3 years at the coefficient 1.5 | `INVALID_INPUT`: Art. 174-2 has no coefficient for it |
| `computeLatePaymentPenalty`, `amountDueWithPenalties` | a part of a month left out; 15% with `lateDeclarationCumul`, whatever the months | a month begun counts (Art. 402): half a month gives 13%. `lateDeclarationCumul` with a month of delay is `INVALID_INPUT` |
| `STAMP_EFFET`, and `timbre.effet` in the rates | DA 233 | DA 500, since LF 2025 |
| A VAT rate under 0 or over 100 | taken | `INVALID_INPUT` |
| `computeInterestTax`, `interestNet` | to the centime: 1 234 pays 123.40 | to the nearest DA 10, DA 10 at least (Art. 126): 120 |
| `selfEmployedAnnual`, under the IFU | CASNOS on the whole turnover: 1 000 000 of services gives 150 000 | on 25% of it for goods, 35% for services: 52 500 |
| `computeRegistrationDuty`, `propertyTransferDuties` | `'succession'`, 5% whoever inherits | `'succession-close-family'` for an ascendant, a descendant or the spouse, 3% (Art. 236), and `'succession-others'`, 5% |
| `'company-contribution'` | 1%, without a limit | 0.5%, DA 1 000 at least (Art. 248). `'joint-stock-contribution'` is new for a joint stock company, from DA 10 000 to DA 300 000 |
| Profits, reserves or provisions put into the capital | `'company-contribution'` | `'capitalised-profits'`, or `'joint-stock-capitalised-profits'`: 1% within the same limits (Art. 250) |
| `registrationFixedDuty`, and `enregistrement.fixed` in the rates | `'simple'`, DA 10, and `'standard'`, DA 500 | both removed, their articles are repealed: an act that no article taxes pays `'mid'`, DA 1 500 (Art. 208) |
| A name that is not in its list, or is missing | the last rate: `computeRegistrationDuty` 1%, `computeIBS` 26%, `computeIBSWithholding` 30%, `computeIFU` 12%, `computeRentalIRG` 15%, a VAT rate 19%, `droitEssai` DA 60; `corporateTaxDue` the IFU, `selfEmployedAnnual` the IRG, `capitalGainNet` the securities | `JibayaError`, `UNKNOWN_CATEGORY` |
| `taxeTabac` | `(quantity, product, year?)`, DA 3 a packet and DA 15 a box: a contribution of LFC 1996 (art. 11), for six months | `(packets, year)`, the additional tax: DA 75 a packet in 2026, DA 65 in 2025 |
| `indirect` in the rates | `tobaccoCigarettesPerPacket`, `tobaccoCigarsPerBox` | `tobaccoPerPacket` |
| A delay under 0 in `lateRegistrationPenalty`, `computeLatePaymentPenalty` and `amountDueWithPenalties` | counted as 0 | `INVALID_INPUT` |
| An amount that is missing, where a negative one is refused | `TypeError` | `JibayaError`, `INVALID_INPUT` |
| A result too large for a `Dinar`, a rate or a delay that is not a number | `MoneyError` | `JibayaError`, `INVALID_INPUT` |
| `droitGarantie` of an unknown metal, `registrationFixedDuty` of an unknown tier | `MoneyError` | `JibayaError`, `UNKNOWN_CATEGORY` |
