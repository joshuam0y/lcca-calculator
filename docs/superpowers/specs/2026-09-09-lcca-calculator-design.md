# LCCA vs. Simple Payback Calculator — Design

**Date:** 2026-09-09
**Status:** Approved for planning

## Purpose

A classroom tool that computes **simple payback** and **life-cycle cost**
for two competing products side by side, and makes visible the cases
where the two methods pick different winners. Students manipulate the
economic assumptions (study period, discount rate, inflation, energy
escalation) and watch the recommendation flip.

The teaching claim: simple payback is not merely imprecise, it is
*decision-changing*. This tool lets a student find, for themselves, the
discount rate at which that happens.

## Deliverable

A single self-contained HTML file, `lcca-calculator.html`, with inline
CSS and JavaScript and no external dependencies. It opens by
double-click, works offline, and can be emailed or posted to a course
site. Charts are inline SVG.

## Inputs

### Per product (A and B)

| Field | Unit | Notes |
|---|---|---|
| Name | text | Defaults "Product A" / "Product B" |
| First cost | $ | Equipment plus installation, incurred at year 0 |
| Annual energy cost | $/yr | Stated in year-1 dollars |
| Annual maintenance / labor cost | $/yr | Stated in year-1 dollars |
| Equipment life | yr | Used only for the caveat notice below |
| Salvage value | $ | Stated in year-0 (today's) dollars |

### Global rates (sliders, live recompute)

| Slider | Range | Default |
|---|---|---|
| Study period, N | 5–40 yr | 20 |
| Discount rate, d | 0–20 % | 6 % |
| General inflation, i | 0–10 % | 2.5 % |
| Energy escalation, e | 0–12 % | 4 % |
| Payback hurdle | 1–10 yr | 3 |

### Amendment (2026-09-09)

The original spec left "which product does payback pick?" undefined.
Comparing payback against the study period is not how the method is
used in practice, so a **payback hurdle** input was added: payback
endorses the higher-first-cost option only when it pays back within
the hurdle. This is what makes the verdict banner able to say
anything at all.

## Money convention

Nominal / current dollars. Each cost escalates at its own rate, and
every year's escalated cash flow is discounted at the nominal discount
rate. Students see energy costs climbing in the year-by-year table.

## Math

All formulas live in pure functions, separate from rendering, so they
can be tested directly.

### Life-cycle cost

End-of-year discounting. For year *t* = 1…N:

```
energy_t = annualEnergy × (1 + e)^(t-1)
maint_t  = annualMaint  × (1 + i)^(t-1)
PV_t     = (energy_t + maint_t) / (1 + d)^t
```

Note the `(t-1)` exponent: the amount the user typed is the year-1
amount and is not escalated.

Salvage is credited once, at the end of the study period, escalated to
year N and discounted back:

```
salvagePV = salvage × (1 + i)^N / (1 + d)^N
```

Total:

```
LCC = firstCost + Σ(t=1..N) PV_t − salvagePV
```

First cost is incurred at t=0 and is not discounted.

**No replacement modeling.** If a product's equipment life is shorter
than the study period, the model does *not* buy a replacement. This is
a deliberate simplification, and the UI states it plainly (see
Caveats), because a silent omission would teach the wrong lesson.

### Simple payback

Incremental, undiscounted, unescalated — computed the naive way a
manager would, because that naivety is the subject of the lesson.

Let H be the product with the higher first cost and L the other.

```
extraFirstCost = firstCost_H − firstCost_L
annualSavings  = (annualEnergy_L + annualMaint_L)
               − (annualEnergy_H + annualMaint_H)
simplePayback  = extraFirstCost / annualSavings
```

Edge cases, each with explicit UI text rather than a number:

- `extraFirstCost == 0` → "Equal first cost — payback undefined"
- `annualSavings <= 0` → "Never pays back: the pricier option also
  costs more to run"
- `simplePayback > N` → show the number, flagged "longer than the
  study period"

Payback names a winner only when it is finite and positive: the
higher-first-cost product wins if its payback is within the study
period, otherwise the cheaper one wins.

### Discounted payback

Smallest integer *t* where cumulative discounted incremental savings
first equals or exceeds the extra first cost, using escalated savings
discounted at *d*. If that never happens within N years, report "not
within the study period." Shown next to simple payback as the
intermediate fix named in the source notes.

### Flip points

Both are solved live and stated in plain language.

**Discount rate flip.** Let `f(d) = LCC_A(d) − LCC_B(d)`. Bisect on
[0 %, 30 %] to a tolerance of 0.01 %. If `f` has the same sign at both
ends, report "no crossover between 0 % and 30 %" rather than inventing
a root.

**Study period flip.** Scan N = 1…40 and report the first N at which
the sign of `LCC_A − LCC_B` changes. If it never changes, say so.

## Output

### Verdict banner

The headline element. States each method's pick and whether they
agree:

```
⚠ THE TWO METHODS DISAGREE
  Simple payback picks A (3.2 yrs vs 6.8 yrs)
  Life-cycle cost picks B ($368,900 vs $412,500 PV)
  B costs $43,600 less to own — and payback never sees it.
```

When the methods agree, the banner says so calmly and still reports
both figures — agreement is not failure, it is the other half of the
lesson.

### Present-value breakdown table

Rows: first cost, energy (PV), maintenance (PV), salvage credit (PV),
**total LCC**. Columns: A, B, difference.

### Cumulative cost chart

Inline SVG. Two lines, cumulative present-value cost from year 0 to
year N, one per product. A vertical marker at the simple-payback year,
with the region to its right shaded and labeled "payback stops
counting here." When payback is undefined or beyond the study
period, the marker and shading are omitted. Where the lines cross, that crossing is the visual
answer to "what happens after the payback period?"

### Year-by-year table

Collapsed by default. Columns match the spreadsheet a student would
build by hand: year, escalated energy, escalated maintenance, total
nominal, discount factor, present value, cumulative PV. A **Download
CSV** button exports it — this is the bridge between the spreadsheet
exercises and the app.

### Caveats notice

Always visible, not hidden in a footnote. States that the model omits
replacement, and if either product's equipment life is shorter than
the study period, names that product specifically:

> Product A's 10-year life is shorter than the 20-year study period.
> This model does not charge you for replacing it. A full LCCA would.

## Presets

A dropdown loading three case studies, each chosen to produce a
different lesson:

1. **High capital / low energy vs. low capital / high energy** — the
   canonical disagreement.
2. **Manual vs. automated line** — high recurring labor against high
   first cost.
3. **Lighting retrofit** — a case where both methods agree, so
   students learn that payback is not always wrong, just unreliable.

## Structure

One file, three clearly separated regions:

- **Calc core** — pure functions: `computeLCC`, `computeSchedule`,
  `simplePayback`, `discountedPayback`, `findFlipRate`,
  `findFlipPeriod`. No DOM access.
- **Presets** — a data array.
- **UI** — reads inputs, calls the core, renders. All rendering flows
  through one `render()` driven by a single state object.

## Testing

Test-driven: the calc core is written against hand-computed reference
values before the UI exists.

A `?test=1` URL parameter runs the assertion suite in-page and prints
pass/fail. Cases include:

- Present value of a level annuity against the closed-form
  `(1-(1+d)^-N)/d`, zero escalation.
- Zero discount rate reduces to a plain sum.
- Year-1 costs are not escalated (the `(t-1)` exponent).
- Salvage credit sign and discounting.
- Each simple-payback edge case: equal first costs, negative savings,
  payback beyond the study period.
- With zero escalation and a positive discount rate, discounted
  payback ≥ simple payback. (This does *not* hold in general: when
  energy escalation exceeds the discount rate, escalated savings can
  outrun discounting and discounted payback comes in sooner. Worth
  showing students, not asserting as a law.)
- Bisection finds a known crossover and correctly reports absence.

## Out of scope

Replacement and mid-life overhauls; taxes and depreciation;
financing and loan interest; constant-dollar / real-rate mode;
sensitivity tornado charts; more than two products; saving or
sharing scenarios.
