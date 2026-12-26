# API reference

All exports come from the package root. A function returns a `Dinar` unless noted. `year` is always required and comes last: `undefined` or `{}` stands for options left out before it. A year without rates throws `UNKNOWN_YEAR`. The functions of [Salary](#salary) take a day. Citations are in each function's JSDoc (IDE hover) and in [legal-sources](./legal-sources.md). The Rust crate `jibaya` has the salary, VAT, stamp duty, IBS, IFU, penalties, CASNOS and IRG functions, and runs the same test vectors.

```ts
import { computeIRG, payroll /* … */ } from '@bakissation/jibaya';
```

## IRG
- `computeIRG(annualTaxable, { jointFiling? }?, year)`
- `computeSalaryIRG(monthlyTaxable, { disabled?, retiree? }, year)`: input is the post-CNAS taxable salary; the options and the year are required
- `computeRentalIRG(grossRent, { use }, year)`: `use` is `'habitation' | 'commercial' | 'non-bati' | 'agricultural'`
- `computeOccasionalIncomeTax(amount, { kind }, year)`: `kind` is `'teaching-research-or-assistance' | 'other-intellectual'`; the options and the year are required
- `computeDividendTax(amount, year)`: for an individual whose tax home is in Algeria; the 15% of the others in 2026 are not covered
- `computeInterestTax(amount, { anonymous?, savings? }?, year)`: to the nearest DA 10, and DA 10 at least when there is interest
- `computeRealEstateGainTax(gain, { principalResidence? }?, year)`
- `computeSecuritiesGainTax(gain, { reinvest? }?, year)`

## Salary

What the law fixes about a salary, by date. Days are `'2026-01-31'` and decimals are text (`'72800'`, `'12.21'`), so nothing goes through floating point. A day that no text read covers throws `UNKNOWN_DAY`. Each table row has its `validity` and its `law`.

- `irgScale(on)` · `irgScaleById(id)` → one of the seven monthly scales since 2003, with its reliefs; each relief has its own `law`
- `monthlyIrg(monthBase, { status, married, reduction }, scale)` → the tax and its parts; `status`: `'ordinary' | 'disabled-worker' | 'general-scheme-retiree'`; `scale` is what `irgScale` or `irgScaleById` gives, and no other
- `southernReduction(on)` → share, wilayas, excluded sectors, since 2000
- `nonMonthlyIrg(taxable, on)` · `occasionalIrg(gross, work, on)`
- `arrearsMonths([[from, to]])` → number · `arrearsIrg(reference, arrears, months, person, paidOn)` → the tax and the two taxes it is the difference of
- `cnasRates(on)` · `cnas(base, on)` → employee, employer, social fund, housing fund
- `buildingShares(base, on)` → paid leave and bad weather (CACOBATPH)
- `trainingTaxes({ payroll, trainingSpent, apprenticeshipSpent, employees }, on)`
- `minimumWage(on)` → SNMG by month and hour

What to know:

- An amount is taken to 15 decimals first, so that the noise of a division (`30009.999...96`) does not lower a base by DA 10.
- The tax is to the nearest DA 0.10. A tax collected is rounded to the dinar when it is paid (LF 2016, art. 36), which these functions do not do.
- A period of arrears under 15 days counts as null (Art. 128-3 c), but `arrearsMonths` counts one month at least, because `arrearsIrg` divides by them. More than 65 535 months are refused.
- The exemption of disabled workers and retirees under DA 20 000 is given from 1 January 2008: its text, LFC 2008 art. 3, gives no day of effect and came out in July 2008.
- A name that is not in its list, or is missing, throws `UNKNOWN_CATEGORY`: `status`, `work`, a scale. Any other argument that is missing or malformed throws `INVALID_INPUT`, and so does an amount beyond what a `Dinar` holds.

## Company / forfait
- `computeIBS(profit, activity, { reinvested? }?, year)`: `activity` is `'production' | 'construction' | 'tourism' | 'other'`; `reinvested` is a `Dinar`, for `'production'` only
- `computeIBSWithholding(amount, kind, year)`: `'interest' | 'anonymous-securities' | 'management' | 'foreign-services'`; the 5%, 10% (sea transport) and 15% of Art. 150-2 are not covered
- `computeIFU(turnover, activity, year)`: `'goods' | 'services' | 'auto-entrepreneur'`

## Property & depreciation
- `computeFoncierBati(valeurLocative, { vacantSecondary? }?, year)`
- `computeFoncierNonBati(valeurLocative, { agricultural?, urbanized?, surface? }?, year)`
- `amortizationLinear(base, usefulLifeYears)`
- `amortizationDegressive(currentBookValue, usefulLifeYears, year)`
- `amortizationProgressive(base, usefulLifeYears, yearIndex)`

## VAT
- `computeVAT(ht, rate, year)`: `rate` is `'normal' | 'reduced' | number`; a number is from 0 to 100 and needs no year, here, in `ttcToHt` and in `resolveVatRate`
- `vatDue(collected, deductible)` · `isVATDeductible(invoiceTTC, { paidInCash?, paidIntoAccount? }?, year): boolean` · `vatDeductibleProrata(inputVat, prorataPercent)` · `resolveVatRate(rate, year): number`

## Stamp & registration
- `computeStampDuty(amountPaidCash, year)` · constants `STAMP_RECEIPT_FLAT`, `STAMP_DIMENSION`, `STAMP_EFFET`
- `computeRegistrationDuty(amount, kind, year)`: `'property-sale' | 'donation' | 'succession-close-family' | 'succession-others' | 'share-transfer' | 'real-estate-exchange' | 'company-contribution' | 'joint-stock-contribution' | 'capitalised-profits' | 'joint-stock-capitalised-profits'`
  - `'joint-stock-*'` is for a joint stock company (société par actions), whose duty has other limits. `'capitalised-profits'` is for profits, reserves or provisions put into the capital, 1%. When they already paid the IBS, take the contribution, 0.5% (Art. 250).
- `registrationFixedDuty(tier, year)`: `'mid' | 'high' | 'major'`, DA 1 500, 3 000 and 1 500 000
- `lateRegistrationPenalty(duty, monthsLate, year)`

## Penalties
- `computeLatePaymentPenalty(taxDue, { monthsLate?, lateDeclarationCumul? }?, year)`
- `computeInsufficiencyPenalty(evaded, year)`

## Social contributions
- `cnasEmployee(gross, year)` · `cnasEmployer(gross, { btph? }?, year)` · `fnpos(gross, year)` · `cnasBreakdown(gross, year)` (→ rows) · `casnos(annualIncome, year)` · `cacobatph(gross, year)`

## Indirect duties
- `droitCirculationAlcool(hectolitres, category, year)` · `droitCirculationVin(hectolitres, year)`
- `droitGarantie(grams, metal, year)` · `droitEssai(metal, operations?, year)` · `taxeTabac(packets, year)`: the additional tax, DA 75 a packet, pouch or box in 2026 and DA 65 in 2025

## Composite helpers (return typed records)
- `payroll(grossMonthly, { disabled?, retiree?, btph? }?, year): Payslip` · `grossFromNet(netTarget, options?, year): Payslip` · `payrollBatch(employees, year): PayrollBatch`
  - `btph` adds the building trades: paid leave and bad weather for the employer, and 0.375% of bad weather withheld from the employee (`badWeatherEmployee`). It comes off after the tax, because Art. 73 CIDTA takes only pension and social insurance off the taxable salary.
  - `grossFromNet` gives the highest salary with that net: the base is cut to DA 10, so two salaries may leave the same one.
- `invoice(input, year): Invoice` · `ttcToHt(ttc, rate, year): Invoice` · `vatReturn({ collected, deductible }): VatReturn`
- `corporateTaxDue(base, input, year): CorporateTax` · `ibsInstallments(referenceTax, year): InstallmentSchedule` (→ `{ acomptes: { month, day, amount }[], solde }`)
  - The caller chooses the year of `referenceTax`: the last closed one, but the year before it for the acompte of March (Art. 356-3). With 100 000 for 2024 and 260 000 for 2025: 30 000 in March 2026, then 78 000 + 48 000 in June.
- `dividendNet(gross, year)` · `interestNet(gross, options?, year)` · `capitalGainNet(gain, options, year)` · `rentalIncomeNet(grossRent, { use }, year)` (→ `Dinar`)
- `propertyTransferDuties(price, { kind? }?, year): TransferCost` · `annualPropertyTax(valeurLocative, options?, year): Dinar`
- `selfEmployedAnnual(income, { regime?, activity? }?, year): SelfEmployedResult`: under the IFU, the CASNOS is on 25% of the turnover for `'goods'` and 35% for the others · `amountDueWithPenalties(taxDue, options?, year): AmountDue`

## Years & errors
- `getRates(year)` · `supportedYears(): number[]` · `LATEST_YEAR`, for information: no function falls back on it · `RATES_2025` / `RATES_2026`
- `JibayaError` (`code`: `'UNKNOWN_YEAR' | 'UNKNOWN_DAY' | 'INVALID_INPUT' | 'UNKNOWN_CATEGORY'`)
- A name that is not in its list (an activity, a kind, a use, a regime, a metal, a rate) is `UNKNOWN_CATEGORY` everywhere: it is never taxed as another one
