# jibaya docs

`@bakissation/jibaya` — Algerian tax & fiscal formulas, `Dinar`-backed, law-cited, versioned by Loi de Finances year.

- [Getting started](./getting-started.md): install, years and days, rounding, from version 2 to version 3
- [API reference](./api-reference.md) — every function, grouped, with its article
- [Legal sources](./legal-sources.md) — the codes and articles each rate comes from

## Design in one paragraph

Most functions take a `Dinar` (plus options) and an optional trailing `year` (default `LATEST_YEAR`) and return a `Dinar`. What the law fixes about a salary goes by the day instead: its tables live in `salary/`, each row with its days and its article. The other rates live in `rates/<year>.ts`, which reads the salary figures from those tables; the legal citation lives in each function's JSDoc. Composite **helpers** (`payroll`, `invoice`, …) return small typed records because a payslip or invoice is inherently multi-valued. The only runtime dependency is `@bakissation/dinar`.
