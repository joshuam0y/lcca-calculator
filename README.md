# Life-Cycle Cost vs. Simple Payback

A teaching calculator for project management and engineering economics.
Compare two products side by side and see when simple payback and
life-cycle cost analysis recommend different decisions.

**[Open the calculator](https://joshuam0y.github.io/lcca-calculator/)**

## The point

Simple payback divides the extra first cost by the annual savings and
stops thinking the moment it breaks even. It ignores the time value of
money and everything that happens afterward. Managers apply a hurdle to
it — "we only invest if it pays back in three years" — and that hurdle
rejects investments that would have been cheaper to own.

The default case study is a rooftop HVAC decision. The efficient unit
pays back in 4.6 years, so a 3-year hurdle rejects it. Over the 20-year
study period that rejection costs $158,827.

The tool lets students find, for themselves, the discount rate at which
the recommendation flips.

## Using it

Nothing to install. Open `lcca-calculator.html` in any browser, or use
the link above. Pick a case study, then drag the sliders.

Add `?test=1` to the URL to run the built-in arithmetic self-test.

## For instructors

The year-by-year table exports to CSV, so students can rebuild the same
model in Excel and check the app against their own spreadsheet.

Simplified on purpose: no replacement of short-lived equipment, no
taxes, no depreciation, no financing. The page says so where it matters
— when a product's life is shorter than the study period, it names that
product and states that replacement is not being charged.

## Development

Source lives in `src/`. The math core has no DOM dependency and is
tested directly; a smoke test executes the built bundle against a DOM
stub.

    npm test        # node --test (30 tests)
    npm run build   # inline src/ into lcca-calculator.html and index.html

Design notes and the implementation plan are in `docs/superpowers/`.
