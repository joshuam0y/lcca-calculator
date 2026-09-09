# LCCA Calculator Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A single self-contained HTML page that computes simple payback and life-cycle cost for two competing products side by side and shows students when the two methods disagree.

**Architecture:** Pure math core in `src/lcca.js` with no DOM access, tested directly with `node --test`. UI in `src/app.js`. A zero-dependency `build.js` inlines CSS and JS into one distributable HTML file, so the deliverable stays a single file with no build step *for the user* while development keeps focused, testable modules.

**Tech Stack:** Vanilla ES modules, Node 22 built-in test runner (`node --test`), inline SVG. No dependencies, no framework, no bundler.

**Spec:** `docs/superpowers/specs/2026-09-09-lcca-calculator-design.md`

## Global Constraints

- Deliverable is `lcca-calculator.html`: one file, inline CSS/JS, no external requests, works offline via `file://`.
- `index.html` is a byte-identical copy of `lcca-calculator.html`, for GitHub Pages.
- Zero runtime dependencies. Zero build-time dependencies beyond Node itself.
- All rates are decimals in code (`0.06` === 6%), formatted as percentages only at render time.
- Money convention is nominal / current dollars: each cost escalates at its own rate, then is discounted at the nominal discount rate.
- Year-1 amounts are exactly as the user typed them. Escalation always uses exponent `(t - 1)`, never `t`.
- End-of-year discounting: `df_t = 1 / (1 + d)^t`. First cost sits at t=0 and is never discounted.
- **No replacement modeling.** Equipment life drives no math; it drives only the caveat notice.
- `package.json` must contain `"type": "module"`.

### Spec amendment adopted in this plan

The spec did not define which product simple payback *picks*. Comparing payback to the study period is not how the method is used in practice. This plan adds one global input, **payback hurdle** (default 3 years, range 1-10), representing the manager's rule of thumb. Payback endorses the higher-first-cost product only when its payback falls within the hurdle. Every reference to `rates.hurdle` below depends on this.

---

### Task 1: Math core - schedule, present value, salvage

**Files:**
- Create: `package.json`
- Create: `src/lcca.js`
- Create: `.gitignore`
- Test: `test/lcca.test.js`

**Interfaces:**
- Consumes: nothing.
- Produces:
  - `computeSchedule(product, rates) -> Array<{year, energy, maint, total, df, pv}>`
  - `computeLCC(product, rates) -> {firstCost, energyPV, maintPV, salvagePV, total, schedule}`
  - `cumulativePV(product, rates) -> Array<{year, cum}>` (length N+1, starting at year 0)
  - `product` shape: `{name, firstCost, energy, maint, life, salvage}` (all numbers except `name`)
  - `rates` shape: `{N, d, i, e, hurdle}`

- [ ] **Step 1: Create the project scaffold**

`package.json`:

```json
{
  "name": "lcca-calculator",
  "version": "1.0.0",
  "private": true,
  "type": "module",
  "scripts": {
    "test": "node --test test/",
    "build": "node build.js"
  }
}
```

`.gitignore`:

```
node_modules/
.DS_Store
```

- [ ] **Step 2: Write the failing tests**

`test/lcca.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { computeSchedule, computeLCC, cumulativePV } from '../src/lcca.js';

const zeroProduct = { name: 'Z', firstCost: 0, energy: 0, maint: 0, life: 10, salvage: 0 };
const baseRates = { N: 10, d: 0.05, i: 0, e: 0, hurdle: 3 };

// Closed form: PV of a 10-year $1000 annuity at 5% is 1000*(1-1.05^-10)/0.05
test('level annuity matches the closed-form present value', () => {
  const p = { ...zeroProduct, energy: 1000 };
  const { energyPV } = computeLCC(p, baseRates);
  assert.ok(Math.abs(energyPV - 7721.7349) < 0.001, `got ${energyPV}`);
});

test('a zero discount rate reduces to a plain sum', () => {
  const p = { ...zeroProduct, energy: 1000 };
  const { energyPV } = computeLCC(p, { ...baseRates, d: 0 });
  assert.ok(Math.abs(energyPV - 10000) < 1e-9, `got ${energyPV}`);
});

test('year-1 costs are not escalated', () => {
  const p = { ...zeroProduct, energy: 1000 };
  const { energyPV } = computeLCC(p, { ...baseRates, N: 1, d: 0, e: 0.10 });
  assert.ok(Math.abs(energyPV - 1000) < 1e-9, `got ${energyPV}`);
});

test('escalation compounds from year 2 onward', () => {
  const p = { ...zeroProduct, energy: 1000 };
  const rows = computeSchedule(p, { ...baseRates, N: 3, d: 0, e: 0.10 });
  assert.ok(Math.abs(rows[0].energy - 1000) < 1e-9);
  assert.ok(Math.abs(rows[1].energy - 1100) < 1e-9);
  assert.ok(Math.abs(rows[2].energy - 1210) < 1e-9);
});

// 1000 * 1.0^10 / 1.10^10 = 1000 / 2.59374246 = 385.5433
test('salvage is credited at year N and lowers total cost', () => {
  const p = { ...zeroProduct, salvage: 1000 };
  const { salvagePV, total } = computeLCC(p, { ...baseRates, d: 0.10 });
  assert.ok(Math.abs(salvagePV - 385.5433) < 0.001, `got ${salvagePV}`);
  assert.ok(Math.abs(total + 385.5433) < 0.001, `got ${total}`);
});

test('first cost is not discounted', () => {
  const p = { ...zeroProduct, firstCost: 50000 };
  const { total } = computeLCC(p, baseRates);
  assert.equal(total, 50000);
});

test('cumulative PV starts at first cost and ends at total LCC', () => {
  const p = { name: 'P', firstCost: 1000, energy: 100, maint: 50, life: 10, salvage: 200 };
  const pts = cumulativePV(p, baseRates);
  assert.equal(pts.length, baseRates.N + 1);
  assert.equal(pts[0].year, 0);
  assert.equal(pts[0].cum, 1000);
  const { total } = computeLCC(p, baseRates);
  assert.ok(Math.abs(pts[pts.length - 1].cum - total) < 1e-9);
});
```

- [ ] **Step 3: Run the tests and confirm they fail**

Run: `npm test`
Expected: FAIL - `Cannot find module '../src/lcca.js'`

- [ ] **Step 4: Write the implementation**

`src/lcca.js`:

```js
// Pure life-cycle-cost math. No DOM access, no module-level mutable state.
// Rates are decimals (0.06 === 6%). Money is nominal / current dollars.

// Year-by-year nominal and discounted cash flows for one product.
// Year-1 amounts are exactly as entered, so escalation uses (t - 1).
export function computeSchedule(product, rates) {
  const rows = [];
  for (let t = 1; t <= rates.N; t++) {
    const energy = product.energy * Math.pow(1 + rates.e, t - 1);
    const maint = product.maint * Math.pow(1 + rates.i, t - 1);
    const df = 1 / Math.pow(1 + rates.d, t);
    rows.push({ year: t, energy, maint, total: energy + maint, df, pv: (energy + maint) * df });
  }
  return rows;
}

export function salvagePV(product, rates) {
  return product.salvage * Math.pow(1 + rates.i, rates.N) / Math.pow(1 + rates.d, rates.N);
}

export function computeLCC(product, rates) {
  const schedule = computeSchedule(product, rates);
  let energyPV = 0;
  let maintPV = 0;
  for (const r of schedule) {
    energyPV += r.energy * r.df;
    maintPV += r.maint * r.df;
  }
  const salvage = salvagePV(product, rates);
  return {
    firstCost: product.firstCost,
    energyPV,
    maintPV,
    salvagePV: salvage,
    total: product.firstCost + energyPV + maintPV - salvage,
    schedule,
  };
}

// Cumulative present-value cost, year 0 through year N. The salvage credit
// lands in the final year, so the last point equals total LCC.
export function cumulativePV(product, rates) {
  const rows = computeSchedule(product, rates);
  const pts = [{ year: 0, cum: product.firstCost }];
  let cum = product.firstCost;
  for (const r of rows) {
    cum += r.pv;
    pts.push({ year: r.year, cum });
  }
  pts[pts.length - 1].cum -= salvagePV(product, rates);
  return pts;
}
```

- [ ] **Step 5: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 7 tests.

- [ ] **Step 6: Commit**

```bash
git add package.json .gitignore src/lcca.js test/lcca.test.js
git commit -m "feat: life-cycle cost math core with present-value tests"
```

---

### Task 2: Payback - simple, discounted, and who each method picks

**Files:**
- Modify: `src/lcca.js`
- Test: `test/payback.test.js`

**Interfaces:**
- Consumes: `computeLCC` from Task 1.
- Produces:
  - `simplePayback(a, b, rates) -> {status, years, high, low, extraFirstCost, annualSavings}`
    where `status` is one of `'ok' | 'beyond-hurdle' | 'never' | 'equal-first-cost'`
  - `paybackWinner(a, b, rates) -> {winner, payback}` (`winner` is the `a` or `b` object itself)
  - `discountedPayback(a, b, rates) -> {status, year}`
    where `status` is one of `'ok' | 'not-within-study-period' | 'equal-first-cost' | 'never'`
  - `lccWinner(a, b, rates) -> {winner, loser, lccA, lccB, difference}` (`difference` is always >= 0)

- [ ] **Step 1: Write the failing tests**

`test/payback.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { simplePayback, paybackWinner, discountedPayback, lccWinner } from '../src/lcca.js';

const rates = { N: 20, d: 0.06, i: 0.025, e: 0.04, hurdle: 3 };
const cheap = { name: 'A', firstCost: 10000, energy: 5000, maint: 1000, life: 10, salvage: 0 };
const pricey = { name: 'B', firstCost: 20000, energy: 2000, maint: 1000, life: 20, salvage: 0 };

test('simple payback is extra first cost over year-1 savings', () => {
  const pb = simplePayback(cheap, pricey, rates);
  assert.equal(pb.extraFirstCost, 10000);
  assert.equal(pb.annualSavings, 3000);
  assert.ok(Math.abs(pb.years - 10000 / 3000) < 1e-9);
});

test('argument order does not change the answer', () => {
  const forward = simplePayback(cheap, pricey, rates);
  const reverse = simplePayback(pricey, cheap, rates);
  assert.equal(forward.years, reverse.years);
  assert.equal(forward.high.name, reverse.high.name);
});

test('payback past the hurdle is flagged and endorses the cheaper option', () => {
  const pb = simplePayback(cheap, pricey, rates); // 3.33 yrs vs 3 yr hurdle
  assert.equal(pb.status, 'beyond-hurdle');
  assert.equal(paybackWinner(cheap, pricey, rates).winner.name, 'A');
});

test('payback inside the hurdle endorses the pricier option', () => {
  const generous = { ...rates, hurdle: 5 };
  assert.equal(simplePayback(cheap, pricey, generous).status, 'ok');
  assert.equal(paybackWinner(cheap, pricey, generous).winner.name, 'B');
});

test('no operating savings means it never pays back', () => {
  const worse = { ...pricey, energy: 9000 };
  const pb = simplePayback(cheap, worse, rates);
  assert.equal(pb.status, 'never');
  assert.equal(pb.years, null);
  assert.equal(paybackWinner(cheap, worse, rates).winner.name, 'A');
});

test('equal first costs make payback undefined', () => {
  const twin = { ...pricey, firstCost: 10000 };
  const pb = simplePayback(cheap, twin, rates);
  assert.equal(pb.status, 'equal-first-cost');
  assert.equal(pb.years, null);
  // falls back to lower annual operating cost
  assert.equal(paybackWinner(cheap, twin, rates).winner.name, 'B');
});

test('discounted payback lands on a whole year and is slower when nothing escalates', () => {
  const flat = { ...rates, e: 0, i: 0 };
  const dpb = discountedPayback(cheap, pricey, flat);
  const spb = simplePayback(cheap, pricey, flat);
  assert.equal(dpb.status, 'ok');
  assert.equal(Number.isInteger(dpb.year), true);
  assert.ok(dpb.year >= spb.years, `discounted ${dpb.year} should be >= simple ${spb.years}`);
});

test('discounted payback reports honestly when it never arrives', () => {
  const barely = { name: 'C', firstCost: 500000, energy: 4990, maint: 1000, life: 20, salvage: 0 };
  assert.equal(discountedPayback(cheap, barely, rates).status, 'not-within-study-period');
});

test('lccWinner picks the lower total and reports a positive difference', () => {
  const res = lccWinner(cheap, pricey, rates);
  assert.equal(res.winner.name, 'B');
  assert.equal(res.loser.name, 'A');
  assert.ok(res.difference > 0);
  assert.ok(Math.abs(res.difference - (res.lccA.total - res.lccB.total)) < 1e-9);
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npm test`
Expected: FAIL - `simplePayback is not a function`

- [ ] **Step 3: Append the implementation to `src/lcca.js`**

```js
// --- Payback -------------------------------------------------------------
// Deliberately naive: undiscounted, unescalated, and blind to everything
// after the break-even point. That naivety is the subject of the lesson.

function splitByFirstCost(a, b) {
  const high = a.firstCost >= b.firstCost ? a : b;
  return { high, low: high === a ? b : a };
}

export function simplePayback(a, b, rates) {
  const { high, low } = splitByFirstCost(a, b);
  const extraFirstCost = high.firstCost - low.firstCost;
  const annualSavings = (low.energy + low.maint) - (high.energy + high.maint);
  const base = { high, low, extraFirstCost, annualSavings };

  if (extraFirstCost === 0) return { ...base, status: 'equal-first-cost', years: null };
  if (annualSavings <= 0) return { ...base, status: 'never', years: null };

  const years = extraFirstCost / annualSavings;
  return { ...base, status: years > rates.hurdle ? 'beyond-hurdle' : 'ok', years };
}

export function paybackWinner(a, b, rates) {
  const payback = simplePayback(a, b, rates);
  if (payback.status === 'ok') return { winner: payback.high, payback };
  if (payback.status === 'equal-first-cost') {
    const aOp = a.energy + a.maint;
    const bOp = b.energy + b.maint;
    return { winner: aOp <= bOp ? a : b, payback };
  }
  return { winner: payback.low, payback };
}

export function discountedPayback(a, b, rates) {
  const { high, low } = splitByFirstCost(a, b);
  const extra = high.firstCost - low.firstCost;
  if (extra === 0) return { status: 'equal-first-cost', year: null };

  let cum = 0;
  for (let t = 1; t <= rates.N; t++) {
    const energySaving = (low.energy - high.energy) * Math.pow(1 + rates.e, t - 1);
    const maintSaving = (low.maint - high.maint) * Math.pow(1 + rates.i, t - 1);
    cum += (energySaving + maintSaving) / Math.pow(1 + rates.d, t);
    if (cum >= extra) return { status: 'ok', year: t };
  }
  return { status: 'not-within-study-period', year: null };
}

export function lccWinner(a, b, rates) {
  const lccA = computeLCC(a, rates);
  const lccB = computeLCC(b, rates);
  const aWins = lccA.total <= lccB.total;
  return {
    winner: aWins ? a : b,
    loser: aWins ? b : a,
    lccA,
    lccB,
    difference: Math.abs(lccA.total - lccB.total),
  };
}
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 16 tests total.

- [ ] **Step 5: Commit**

```bash
git add src/lcca.js test/payback.test.js
git commit -m "feat: simple and discounted payback with hurdle-based winner logic"
```

---

### Task 3: Flip points

**Files:**
- Modify: `src/lcca.js`
- Test: `test/flip.test.js`

**Interfaces:**
- Consumes: `computeLCC` from Task 1.
- Produces:
  - `findFlipRate(a, b, rates) -> number | null` (a decimal rate in [0, 0.30], or null when the two never tie in that band)
  - `findFlipPeriod(a, b, rates) -> number | null` (an integer year in [2, 40], or null)

- [ ] **Step 1: Write the failing tests**

`test/flip.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { findFlipRate, findFlipPeriod, computeLCC } from '../src/lcca.js';

const rates = { N: 20, d: 0.06, i: 0.025, e: 0.04, hurdle: 3 };
// High capital / low energy against low capital / high energy: these cross.
const standard = { name: 'A', firstCost: 80000, energy: 30000, maint: 4000, life: 15, salvage: 5000 };
const efficient = { name: 'B', firstCost: 140000, energy: 12000, maint: 9000, life: 20, salvage: 12000 };

test('the flip rate is where the two life-cycle costs are equal', () => {
  const flip = findFlipRate(standard, efficient, rates);
  assert.notEqual(flip, null);
  assert.ok(flip > 0 && flip < 0.30, `got ${flip}`);
  const at = { ...rates, d: flip };
  const gap = computeLCC(standard, at).total - computeLCC(efficient, at).total;
  assert.ok(Math.abs(gap) < 1, `costs should tie at the flip rate, gap was ${gap}`);
});

test('the winner really does swap either side of the flip rate', () => {
  const flip = findFlipRate(standard, efficient, rates);
  const below = { ...rates, d: flip - 0.01 };
  const above = { ...rates, d: flip + 0.01 };
  const sideBelow = Math.sign(computeLCC(standard, below).total - computeLCC(efficient, below).total);
  const sideAbove = Math.sign(computeLCC(standard, above).total - computeLCC(efficient, above).total);
  assert.notEqual(sideBelow, sideAbove);
});

test('a strictly worse product never crosses, and that is reported as null', () => {
  const worse = { ...standard, name: 'W', firstCost: 90000, energy: 31000, maint: 5000, salvage: 0 };
  assert.equal(findFlipRate(standard, worse, rates), null);
  assert.equal(findFlipPeriod(standard, worse, rates), null);
});

test('the flip period is the first whole year where the lead changes hands', () => {
  const flip = findFlipPeriod(standard, efficient, rates);
  assert.notEqual(flip, null);
  assert.ok(Number.isInteger(flip) && flip >= 2 && flip <= 40, `got ${flip}`);
  const before = computeLCC(standard, { ...rates, N: flip - 1 }).total
    - computeLCC(efficient, { ...rates, N: flip - 1 }).total;
  const after = computeLCC(standard, { ...rates, N: flip }).total
    - computeLCC(efficient, { ...rates, N: flip }).total;
  assert.notEqual(Math.sign(before), Math.sign(after));
});
```

- [ ] **Step 2: Run the tests and confirm they fail**

Run: `npm test`
Expected: FAIL - `findFlipRate is not a function`

- [ ] **Step 3: Append the implementation to `src/lcca.js`**

```js
// --- Flip points ---------------------------------------------------------
// The assumption at which the recommendation changes hands. Students should
// see that the answer is a function of the assumptions, not a fact.

const FLIP_RATE_MAX = 0.30;

// Bisection on the life-cycle cost difference. Returns null rather than
// inventing a root when the difference never changes sign.
export function findFlipRate(a, b, rates) {
  const gap = (d) => computeLCC(a, { ...rates, d }).total - computeLCC(b, { ...rates, d }).total;

  let lo = 0;
  let hi = FLIP_RATE_MAX;
  const gapLo = gap(lo);
  const gapHi = gap(hi);
  if (gapLo === 0) return lo;
  if (gapHi === 0) return hi;
  if (Math.sign(gapLo) === Math.sign(gapHi)) return null;

  for (let k = 0; k < 200 && hi - lo > 1e-7; k++) {
    const mid = (lo + hi) / 2;
    if (Math.sign(gap(mid)) === Math.sign(gapLo)) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

export function findFlipPeriod(a, b, rates) {
  const gap = (N) => computeLCC(a, { ...rates, N }).total - computeLCC(b, { ...rates, N }).total;
  const start = Math.sign(gap(1));
  for (let N = 2; N <= 40; N++) {
    if (Math.sign(gap(N)) !== start) return N;
  }
  return null;
}
```

- [ ] **Step 4: Run the tests and confirm they pass**

Run: `npm test`
Expected: PASS, 20 tests total.

- [ ] **Step 5: Commit**

```bash
git add src/lcca.js test/flip.test.js
git commit -m "feat: solve for the discount rate and study period where the winner flips"
```

---

### Task 4: Presets, page shell, styles, and the single-file build

**Files:**
- Create: `src/presets.js`
- Create: `src/template.html`
- Create: `src/styles.css`
- Create: `build.js`
- Test: `test/presets.test.js`

**Interfaces:**
- Consumes: `simplePayback`, `lccWinner` from Tasks 1-3 (tests only).
- Produces:
  - `PRESETS` - an array of `{label, note, a, b, rates}` objects.
  - `DEFAULT_RATES` - `{N: 20, d: 0.06, i: 0.025, e: 0.04, hurdle: 3}`.
  - `node build.js` writes `lcca-calculator.html` and an identical `index.html` at the repo root.
  - Placeholder tokens in `src/template.html`: `<!--STYLES-->`, `<!--LCCA-->`, `<!--PRESETS-->`, `<!--APP-->`.

- [ ] **Step 1: Write the failing test**

The presets are the teaching content, so they get asserted like any other requirement: two must disagree and one must agree.

`test/presets.test.js`:

```js
import test from 'node:test';
import assert from 'node:assert/strict';
import { PRESETS, DEFAULT_RATES } from '../src/presets.js';
import { paybackWinner, lccWinner } from '../src/lcca.js';

test('there are three presets and each carries a note', () => {
  assert.equal(PRESETS.length, 3);
  for (const p of PRESETS) {
    assert.ok(p.label.length > 0);
    assert.ok(p.note.length > 0);
    for (const key of ['firstCost', 'energy', 'maint', 'life', 'salvage']) {
      assert.equal(typeof p.a[key], 'number', `${p.label}: a.${key}`);
      assert.equal(typeof p.b[key], 'number', `${p.label}: b.${key}`);
    }
  }
});

test('the first two presets make the methods disagree', () => {
  for (const p of PRESETS.slice(0, 2)) {
    const rates = { ...DEFAULT_RATES, ...p.rates };
    const pw = paybackWinner(p.a, p.b, rates).winner;
    const lw = lccWinner(p.a, p.b, rates).winner;
    assert.notEqual(pw.name, lw.name, `${p.label} was supposed to disagree`);
  }
});

test('the third preset makes the methods agree', () => {
  const p = PRESETS[2];
  const rates = { ...DEFAULT_RATES, ...p.rates };
  assert.equal(
    paybackWinner(p.a, p.b, rates).winner.name,
    lccWinner(p.a, p.b, rates).winner.name,
    `${p.label} was supposed to agree`,
  );
});
```

- [ ] **Step 2: Run the test and confirm it fails**

Run: `npm test`
Expected: FAIL - `Cannot find module '../src/presets.js'`

- [ ] **Step 3: Write the presets**

`src/presets.js`:

```js
export const DEFAULT_RATES = { N: 20, d: 0.06, i: 0.025, e: 0.04, hurdle: 3 };

export const PRESETS = [
  {
    label: 'Rooftop HVAC: standard vs. high-efficiency',
    note: 'The canonical disagreement. The efficient unit pays back in about '
      + '4.6 years, so a 3-year hurdle rejects it — and the company spends '
      + 'roughly $159,000 more over 20 years for the privilege.',
    a: { name: 'Standard unit', firstCost: 80000, energy: 30000, maint: 4000, life: 15, salvage: 5000 },
    b: { name: 'High-efficiency unit', firstCost: 140000, energy: 12000, maint: 9000, life: 20, salvage: 12000 },
    rates: {},
  },
  {
    label: 'Packaging line: manual vs. automated',
    note: 'Recurring labor is the whole story. Payback looks slow because the '
      + 'automation is expensive; life-cycle cost sees twenty years of wages.',
    a: { name: 'Manual line', firstCost: 25000, energy: 3000, maint: 90000, life: 10, salvage: 2000 },
    b: { name: 'Automated line', firstCost: 400000, energy: 15000, maint: 30000, life: 20, salvage: 40000 },
    rates: {},
  },
  {
    label: 'Lighting retrofit: fluorescent vs. LED',
    note: 'Both methods agree here. Payback is not always wrong — it is '
      + 'unreliable, which is a different and more dangerous problem.',
    a: { name: 'Fluorescent', firstCost: 12000, energy: 9000, maint: 1500, life: 8, salvage: 0 },
    b: { name: 'LED', firstCost: 22000, energy: 3500, maint: 400, life: 15, salvage: 0 },
    rates: {},
  },
];
```

- [ ] **Step 4: Run the test and confirm it passes**

Run: `npm test`
Expected: PASS, 23 tests total. If a disagreement assertion fails, adjust that preset's numbers until it holds — the assertion is the requirement, not the numbers.

- [ ] **Step 5: Write the page shell**

`src/template.html`:

```html
<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Life-Cycle Cost vs. Simple Payback</title>
<style><!--STYLES--></style>
</head>
<body>
<main>
  <header class="page-head">
    <h1>Life-Cycle Cost vs. Simple Payback</h1>
    <p class="sub">Two products, one decision. Change the assumptions and watch the recommendation change with them.</p>
  </header>

  <section class="panel">
    <label class="preset-row">
      <span>Case study</span>
      <select id="preset"></select>
    </label>
    <p id="preset-note" class="note"></p>
  </section>

  <section class="products">
    <div class="product" id="col-a"></div>
    <div class="product" id="col-b"></div>
  </section>

  <section class="panel sliders" id="sliders"></section>

  <section id="verdict" class="verdict"></section>

  <section class="panel">
    <h2>Present-value breakdown</h2>
    <div class="scroll"><table id="breakdown"></table></div>
  </section>

  <section class="panel">
    <h2>Cumulative cost of ownership</h2>
    <div id="chart"></div>
    <p class="note">Each line is the running present-value cost of owning that product. Where they cross is the answer payback cannot see.</p>
  </section>

  <section id="caveats"></section>

  <section class="panel">
    <div class="row-between">
      <h2>Year-by-year detail</h2>
      <button id="csv" type="button">Download CSV</button>
    </div>
    <p class="note">These columns are laid out the way you would build them in a spreadsheet.</p>
    <details><summary>Show the year-by-year tables</summary><div id="years"></div></details>
  </section>

  <footer class="page-foot">
    <p>Teaching tool. Simplified on purpose: no replacement, taxes, depreciation, or financing.</p>
  </footer>
</main>
<script><!--LCCA--></script>
<script><!--PRESETS--></script>
<script><!--APP--></script>
</body>
</html>
```

- [ ] **Step 6: Write the stylesheet**

`src/styles.css`. Keep it plain and legible — this gets projected on a classroom wall, so favor large type and high contrast.

```css
:root {
  --ink: #17202a;
  --muted: #5b6b7c;
  --line: #d8e0e8;
  --bg: #f4f7fa;
  --card: #ffffff;
  --a: #1f6feb;
  --b: #b3541e;
  --warn-bg: #fff4e0;
  --warn-line: #e6a23c;
  --ok-bg: #eaf7ee;
  --ok-line: #3fa45b;
}
* { box-sizing: border-box; }
body {
  margin: 0; padding: 24px 16px 64px;
  background: var(--bg); color: var(--ink);
  font: 16px/1.5 -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
}
main { max-width: 980px; margin: 0 auto; }
h1 { font-size: 28px; margin: 0 0 4px; }
h2 { font-size: 18px; margin: 0 0 12px; }
h3 { font-size: 16px; margin: 0 0 10px; }
.sub, .note { color: var(--muted); font-size: 14px; }
.note { margin: 8px 0 0; }
.panel, .product {
  background: var(--card); border: 1px solid var(--line);
  border-radius: 10px; padding: 16px; margin-bottom: 16px;
}
.products { display: grid; grid-template-columns: 1fr 1fr; gap: 16px; }
@media (max-width: 720px) { .products { grid-template-columns: 1fr; } }
.product.a { border-top: 4px solid var(--a); }
.product.b { border-top: 4px solid var(--b); }
.field { display: flex; justify-content: space-between; align-items: center; gap: 12px; margin-bottom: 8px; }
.field span { font-size: 14px; color: var(--muted); }
.field input { width: 130px; padding: 6px 8px; border: 1px solid var(--line); border-radius: 6px; font-size: 15px; text-align: right; }
.field input[type=text] { text-align: left; width: 100%; font-weight: 600; font-size: 16px; }
.preset-row { display: flex; align-items: center; gap: 12px; }
.preset-row select { flex: 1; padding: 8px; border: 1px solid var(--line); border-radius: 6px; font-size: 15px; }
.sliders { display: grid; grid-template-columns: repeat(auto-fit, minmax(260px, 1fr)); gap: 16px; }
.slider label { display: flex; justify-content: space-between; font-size: 14px; margin-bottom: 6px; }
.slider label b { font-variant-numeric: tabular-nums; }
.slider input { width: 100%; }
.verdict { border-radius: 10px; padding: 18px; margin-bottom: 16px; border: 1px solid; }
.verdict.disagree { background: var(--warn-bg); border-color: var(--warn-line); }
.verdict.agree { background: var(--ok-bg); border-color: var(--ok-line); }
.verdict h2 { letter-spacing: 0.04em; text-transform: uppercase; font-size: 15px; }
.verdict p { margin: 6px 0; }
.verdict .punch { font-weight: 700; }
table { width: 100%; border-collapse: collapse; font-variant-numeric: tabular-nums; font-size: 14px; }
th, td { padding: 7px 10px; border-bottom: 1px solid var(--line); text-align: right; }
th:first-child, td:first-child { text-align: left; }
thead th { color: var(--muted); font-weight: 600; }
tr.total td { font-weight: 700; border-top: 2px solid var(--ink); }
tr.win td { background: #eaf7ee; }
.scroll { overflow-x: auto; }
.row-between { display: flex; justify-content: space-between; align-items: center; }
button { padding: 8px 14px; border: 1px solid var(--line); border-radius: 6px; background: #fff; font-size: 14px; cursor: pointer; }
button:hover { border-color: var(--ink); }
details { margin-top: 12px; }
summary { cursor: pointer; font-size: 14px; color: var(--a); }
.caveat { background: var(--warn-bg); border: 1px solid var(--warn-line); border-radius: 10px; padding: 14px 16px; margin-bottom: 16px; font-size: 14px; }
.caveat p { margin: 4px 0; }
.swatch { display: inline-block; width: 10px; height: 10px; border-radius: 2px; margin-right: 6px; }
.page-foot { color: var(--muted); font-size: 13px; text-align: center; }
svg { width: 100%; height: auto; display: block; }
```

- [ ] **Step 7: Write the build script**

`build.js`. Source files are ES modules so Node can test them; the browser bundle is plain scripts, so the build strips module syntax. Nothing else is transformed.

```js
// Inlines the CSS and the three JS modules into one distributable HTML file.
// Source files stay ES modules for `node --test`; module syntax is stripped
// here because the bundle runs as three ordinary <script> tags.
import { readFileSync, writeFileSync } from 'node:fs';

const stripModuleSyntax = (src) =>
  src
    .split('\n')
    .filter((line) => !/^\s*import\s.+from\s/.test(line))
    .map((line) => line.replace(/^(\s*)export\s+(?=(const|function|let|class)\b)/, '$1'))
    .filter((line) => !/^\s*export\s*\{/.test(line))
    .join('\n');

const read = (p) => readFileSync(new URL(p, import.meta.url), 'utf8');

const html = read('./src/template.html')
  .replace('<!--STYLES-->', () => read('./src/styles.css'))
  .replace('<!--LCCA-->', () => stripModuleSyntax(read('./src/lcca.js')))
  .replace('<!--PRESETS-->', () => stripModuleSyntax(read('./src/presets.js')))
  .replace('<!--APP-->', () => stripModuleSyntax(read('./src/app.js')));

for (const out of ['lcca-calculator.html', 'index.html']) {
  writeFileSync(new URL(`./${out}`, import.meta.url), html);
  console.log(`wrote ${out} (${html.length} bytes)`);
}
```

Note the `() =>` replacement callbacks: they prevent `$&` and similar sequences inside the source files from being interpreted as replacement patterns.

- [ ] **Step 8: Commit**

```bash
git add src/presets.js src/template.html src/styles.css build.js test/presets.test.js
git commit -m "feat: case-study presets, page shell, styles, and single-file build"
```

---

### Task 5: The interactive page - inputs, sliders, verdict, breakdown

**Files:**
- Create: `src/app.js`
- Modify: none

**Interfaces:**
- Consumes: everything exported by `src/lcca.js` and `src/presets.js`.
- Produces: `state` (module-scoped), `render()`, and the formatting helpers `money`, `pct`, `years` used by Tasks 6 and 7.

`build.js` already exists, so after this task `npm run build && open lcca-calculator.html` shows a working page.

- [ ] **Step 1: Write the UI module**

`src/app.js`:

```js
// UI layer. All rendering flows through render(), driven by one state object.

const state = { a: null, b: null, rates: null, presetIndex: 0 };

const el = (id) => document.getElementById(id);
const money = (n) => (n < 0 ? '-' : '') + '$' + Math.abs(Math.round(n)).toLocaleString('en-US');
const pct = (r) => Number((r * 100).toFixed(2)) + '%';
const years = (y) => `${y.toFixed(1)} years`;

const PRODUCT_FIELDS = [
  { key: 'firstCost', label: 'First cost (equipment + install)', step: 1000 },
  { key: 'energy', label: 'Annual energy cost', step: 500 },
  { key: 'maint', label: 'Annual maintenance / labor', step: 500 },
  { key: 'life', label: 'Equipment life (years)', step: 1 },
  { key: 'salvage', label: 'Salvage value', step: 500 },
];

const SLIDERS = [
  { key: 'N', label: 'Study period', min: 5, max: 40, step: 1, scale: 1, unit: ' years' },
  { key: 'd', label: 'Discount rate', min: 0, max: 20, step: 0.1, scale: 100, unit: '%' },
  { key: 'i', label: 'General inflation', min: 0, max: 10, step: 0.1, scale: 100, unit: '%' },
  { key: 'e', label: 'Energy escalation', min: 0, max: 12, step: 0.1, scale: 100, unit: '%' },
  { key: 'hurdle', label: 'Payback hurdle', min: 1, max: 10, step: 0.5, scale: 1, unit: ' years' },
];

// --- Building the controls once ------------------------------------------

function buildProductColumn(side) {
  const col = el(`col-${side}`);
  col.className = `product ${side}`;
  col.innerHTML =
    `<div class="field"><input type="text" id="${side}-name"></div>` +
    PRODUCT_FIELDS.map(
      (f) => `<label class="field"><span>${f.label}</span>` +
        `<input type="number" min="0" step="${f.step}" id="${side}-${f.key}"></label>`,
    ).join('');
}

function buildSliders() {
  el('sliders').innerHTML = SLIDERS.map(
    (s) => `<div class="slider"><label for="s-${s.key}"><span>${s.label}</span>` +
      `<b id="v-${s.key}"></b></label>` +
      `<input type="range" id="s-${s.key}" min="${s.min}" max="${s.max}" step="${s.step}"></div>`,
  ).join('');
}

function buildPresetOptions() {
  el('preset').innerHTML = PRESETS.map(
    (p, idx) => `<option value="${idx}">${p.label}</option>`,
  ).join('');
}

// --- Moving values between the DOM and state ------------------------------

// Guards the math against blank and negative entries.
function readNumber(id) {
  const v = parseFloat(el(id).value);
  return Number.isFinite(v) && v >= 0 ? v : 0;
}

function readStateFromInputs() {
  for (const side of ['a', 'b']) {
    state[side] = { name: el(`${side}-name`).value.trim() || `Product ${side.toUpperCase()}` };
    for (const f of PRODUCT_FIELDS) state[side][f.key] = readNumber(`${side}-${f.key}`);
  }
  state.rates = {};
  for (const s of SLIDERS) state.rates[s.key] = parseFloat(el(`s-${s.key}`).value) / s.scale;
}

function writeInputsFromPreset(index) {
  const preset = PRESETS[index];
  const rates = { ...DEFAULT_RATES, ...preset.rates };
  for (const side of ['a', 'b']) {
    el(`${side}-name`).value = preset[side].name;
    for (const f of PRODUCT_FIELDS) el(`${side}-${f.key}`).value = preset[side][f.key];
  }
  for (const s of SLIDERS) el(`s-${s.key}`).value = rates[s.key] * s.scale;
  el('preset-note').textContent = preset.note;
}

// --- Rendering ------------------------------------------------------------

function renderSliderValues() {
  for (const s of SLIDERS) {
    const raw = parseFloat(el(`s-${s.key}`).value);
    el(`v-${s.key}`).textContent = `${raw}${s.unit}`;
  }
}

function paybackSentence(pb, rates) {
  const h = pb.high.name;
  const hurdle = `${rates.hurdle}-year hurdle`;
  switch (pb.status) {
    case 'ok':
      return `${h} pays back its extra ${money(pb.extraFirstCost)} in ` +
        `${years(pb.years)}, inside the ${hurdle}. Approved.`;
    case 'beyond-hurdle':
      return `${h} needs ${years(pb.years)} to pay back its extra ` +
        `${money(pb.extraFirstCost)} — past the ${hurdle}. Rejected.`;
    case 'never':
      return `${h} costs more upfront and more to run, so it never pays back.`;
    default:
      return 'Both options cost the same upfront, so payback has nothing to divide. ' +
        'It falls back to whichever is cheaper to run.';
  }
}

function renderVerdict(pw, lw, dpb, flipRate, flipPeriod, rates) {
  const agree = pw.winner.name === lw.winner.name;
  const dpbText = dpb.status === 'ok'
    ? `Discounted payback, which does respect the time value of money, arrives in year ${dpb.year}.`
    : dpb.status === 'not-within-study-period'
      ? 'Discounted payback never arrives inside the study period.'
      : 'Discounted payback is undefined here.';

  const flipText = flipRate === null
    ? 'These two never trade places at any discount rate between 0% and 30%.'
    : `They trade places at a discount rate of <b>${pct(flipRate)}</b>: below it ` +
      `${lw.winner.name} wins, above it ${lw.loser.name} does.`;

  const periodText = flipPeriod === null
    ? ''
    : ` The lead changes hands in year <b>${flipPeriod}</b>, so a shorter study ` +
      'period would have produced the opposite recommendation.';

  el('verdict').className = `verdict ${agree ? 'agree' : 'disagree'}`;
  el('verdict').innerHTML =
    `<h2>${agree ? 'The two methods agree' : '⚠ The two methods disagree'}</h2>` +
    `<p><b>Simple payback picks ${pw.winner.name}.</b> ${paybackSentence(pw.payback, rates)}</p>` +
    `<p><b>Life-cycle cost picks ${lw.winner.name}.</b> ` +
    `${money(lw.lccA.total)} for ${state.a.name} against ${money(lw.lccB.total)} for ${state.b.name}, ` +
    `in present value over ${rates.N} years.</p>` +
    (agree
      ? `<p class="punch">Both roads lead to ${lw.winner.name} — this time.</p>`
      : `<p class="punch">Following payback costs ${money(lw.difference)} more over ` +
        `${rates.N} years, and payback never sees it.</p>`) +
    `<p class="note">${dpbText} ${flipText}${periodText}</p>`;
}

function renderBreakdown(lw) {
  const { lccA, lccB } = lw;
  const row = (label, x, y, cls = '') =>
    `<tr class="${cls}"><td>${label}</td><td>${money(x)}</td><td>${money(y)}</td>` +
    `<td>${money(x - y)}</td></tr>`;

  el('breakdown').innerHTML =
    `<thead><tr><th>Present value</th>` +
    `<th><span class="swatch" style="background:var(--a)"></span>${state.a.name}</th>` +
    `<th><span class="swatch" style="background:var(--b)"></span>${state.b.name}</th>` +
    `<th>A &minus; B</th></tr></thead><tbody>` +
    row('First cost', lccA.firstCost, lccB.firstCost) +
    row('Energy', lccA.energyPV, lccB.energyPV) +
    row('Maintenance / labor', lccA.maintPV, lccB.maintPV) +
    row('Salvage credit', -lccA.salvagePV, -lccB.salvagePV) +
    row('Total life-cycle cost', lccA.total, lccB.total, 'total') +
    `</tbody>`;
}

function render() {
  readStateFromInputs();
  renderSliderValues();

  const { a, b, rates } = state;
  const pw = paybackWinner(a, b, rates);
  const lw = lccWinner(a, b, rates);
  const dpb = discountedPayback(a, b, rates);

  renderVerdict(pw, lw, dpb, findFlipRate(a, b, rates), findFlipPeriod(a, b, rates), rates);
  renderBreakdown(lw);
  renderChart(pw.payback);
  renderCaveats();
  renderYearTables();
}

// --- Wiring ---------------------------------------------------------------

function init() {
  buildProductColumn('a');
  buildProductColumn('b');
  buildSliders();
  buildPresetOptions();
  writeInputsFromPreset(0);

  document.addEventListener('input', (event) => {
    if (event.target.closest('.product, .sliders')) render();
  });
  el('preset').addEventListener('change', (event) => {
    writeInputsFromPreset(Number(event.target.value));
    render();
  });
  el('csv').addEventListener('click', downloadCSV);

  render();
  if (new URLSearchParams(location.search).get('test') === '1') runSelfTest();
}

document.addEventListener('DOMContentLoaded', init);
```

`renderChart`, `renderCaveats`, `renderYearTables`, `downloadCSV`, and `runSelfTest` arrive in Tasks 6 and 7. Until then the page throws on load — that is expected, and Task 6 begins by confirming it.

- [ ] **Step 2: Commit**

```bash
git add src/app.js
git commit -m "feat: interactive inputs, sliders, verdict banner, and PV breakdown"
```

---

### Task 6: The cumulative cost chart

**Files:**
- Modify: `src/app.js`

**Interfaces:**
- Consumes: `cumulativePV` from Task 1; `state`, `money` from Task 5.
- Produces: `renderChart(payback)`.

- [ ] **Step 1: Confirm the page is currently broken**

Run: `npm run build` then open `lcca-calculator.html` in a browser and check the console.
Expected: `ReferenceError: renderChart is not defined`. This confirms Task 5 landed and the chart is genuinely missing.

- [ ] **Step 2: Append the chart renderer to `src/app.js`**

```js
// --- Chart ----------------------------------------------------------------
// Two cumulative present-value lines. Where they cross is the whole point,
// so the crossing is drawn, not described.

const CHART = { w: 720, h: 320, left: 68, right: 16, top: 16, bottom: 34 };

function renderChart(payback) {
  const { a, b, rates } = state;
  const ptsA = cumulativePV(a, rates);
  const ptsB = cumulativePV(b, rates);
  const maxCum = Math.max(...ptsA.map((p) => p.cum), ...ptsB.map((p) => p.cum), 1);

  const plotW = CHART.w - CHART.left - CHART.right;
  const plotH = CHART.h - CHART.top - CHART.bottom;
  const x = (year) => CHART.left + (year / rates.N) * plotW;
  const y = (cum) => CHART.top + plotH - (cum / maxCum) * plotH;
  const path = (pts) => pts.map((p, idx) => `${idx ? 'L' : 'M'}${x(p.year).toFixed(1)} ${y(p.cum).toFixed(1)}`).join(' ');

  // Horizontal gridlines with money labels.
  const gridlines = [0, 0.25, 0.5, 0.75, 1].map((f) => {
    const yy = y(maxCum * f);
    return `<line x1="${CHART.left}" y1="${yy}" x2="${CHART.w - CHART.right}" y2="${yy}" stroke="#e3e9ef"/>` +
      `<text x="${CHART.left - 8}" y="${yy + 4}" text-anchor="end" font-size="11" fill="#5b6b7c">${money(maxCum * f)}</text>`;
  }).join('');

  // Year ticks, thinned so labels never collide.
  const tickEvery = rates.N <= 10 ? 1 : rates.N <= 20 ? 2 : 5;
  let ticks = '';
  for (let t = 0; t <= rates.N; t += tickEvery) {
    ticks += `<text x="${x(t)}" y="${CHART.h - 12}" text-anchor="middle" font-size="11" fill="#5b6b7c">${t}</text>`;
  }

  // The payback marker, and the shading for everything payback ignores.
  let marker = '';
  const pbYear = payback.years;
  if (pbYear !== null && pbYear <= rates.N) {
    const px = x(pbYear);
    marker =
      `<rect x="${px}" y="${CHART.top}" width="${CHART.w - CHART.right - px}" height="${plotH}" fill="#17202a" opacity="0.045"/>` +
      `<line x1="${px}" y1="${CHART.top}" x2="${px}" y2="${CHART.top + plotH}" stroke="#8894a0" stroke-dasharray="4 3"/>` +
      `<text x="${px + 6}" y="${CHART.top + 14}" font-size="11" fill="#5b6b7c">payback stops counting here</text>`;
  }

  el('chart').innerHTML =
    `<svg viewBox="0 0 ${CHART.w} ${CHART.h}" role="img" aria-label="Cumulative present-value cost of ownership for both products">` +
    gridlines + marker + ticks +
    `<path d="${path(ptsA)}" fill="none" stroke="var(--a)" stroke-width="2.5"/>` +
    `<path d="${path(ptsB)}" fill="none" stroke="var(--b)" stroke-width="2.5"/>` +
    `<text x="${CHART.left}" y="${CHART.h - 12}" font-size="11" fill="#5b6b7c">year</text>` +
    `</svg>` +
    `<p class="note"><span class="swatch" style="background:var(--a)"></span>${a.name}` +
    `&nbsp;&nbsp;<span class="swatch" style="background:var(--b)"></span>${b.name}</p>`;
}
```

- [ ] **Step 3: Verify in the browser**

Run: `npm run build`, reload `lcca-calculator.html`.
Expected: two lines that cross for preset 1, a dashed marker near year 4.6, and no console errors. Dragging the discount rate slider moves the crossing.

- [ ] **Step 4: Commit**

```bash
git add src/app.js
git commit -m "feat: cumulative present-value chart with payback cutoff marker"
```

---

### Task 7: Year-by-year tables, CSV export, caveats, and the in-page test mode

**Files:**
- Modify: `src/app.js`

**Interfaces:**
- Consumes: `computeSchedule`, `computeLCC` from Task 1; `state`, `money` from Task 5.
- Produces: `renderYearTables()`, `renderCaveats()`, `downloadCSV()`, `runSelfTest()`.

- [ ] **Step 1: Append the remaining renderers to `src/app.js`**

```js
// --- Year-by-year tables --------------------------------------------------
// Columns deliberately mirror the spreadsheet a student would build by hand.

function yearTable(product) {
  const rows = computeSchedule(product, state.rates);
  let cum = product.firstCost;
  const body = rows.map((r) => {
    cum += r.pv;
    return `<tr><td>${r.year}</td><td>${money(r.energy)}</td><td>${money(r.maint)}</td>` +
      `<td>${money(r.total)}</td><td>${r.df.toFixed(4)}</td><td>${money(r.pv)}</td>` +
      `<td>${money(cum)}</td></tr>`;
  }).join('');

  return `<h3>${product.name}</h3><p class="note">Year 0 first cost: ${money(product.firstCost)}</p>` +
    `<div class="scroll"><table><thead><tr><th>Year</th><th>Energy</th><th>Maint.</th>` +
    `<th>Total</th><th>Discount factor</th><th>Present value</th><th>Cumulative PV</th>` +
    `</tr></thead><tbody>${body}</tbody></table></div>`;
}

function renderYearTables() {
  el('years').innerHTML = yearTable(state.a) + yearTable(state.b);
}

// --- Caveats --------------------------------------------------------------
// The model's simplifications are stated out loud. A silent omission would
// teach exactly the habit this exercise exists to break.

function renderCaveats() {
  const short = ['a', 'b']
    .map((side) => state[side])
    .filter((p) => p.life > 0 && p.life < state.rates.N);

  if (short.length === 0) { el('caveats').innerHTML = ''; return; }

  el('caveats').innerHTML =
    `<div class="caveat">` +
    short.map((p) =>
      `<p><b>${p.name}</b> has a ${p.life}-year life inside a ${state.rates.N}-year study period. ` +
      `This model does not charge you for replacing it. A full life-cycle cost analysis would, ` +
      `and that cost would count against ${p.name}.</p>`,
    ).join('') +
    `</div>`;
}

// --- CSV ------------------------------------------------------------------

function downloadCSV() {
  const lines = ['Product,Year,Energy,Maintenance,Total nominal,Discount factor,Present value'];
  for (const product of [state.a, state.b]) {
    lines.push(`${product.name},0,0,0,${product.firstCost},1,${product.firstCost}`);
    for (const r of computeSchedule(product, state.rates)) {
      lines.push([product.name, r.year, r.energy, r.maint, r.total, r.df, r.pv]
        .map((v) => (typeof v === 'number' ? v.toFixed(2) : `"${v}"`)).join(','));
    }
  }
  const url = URL.createObjectURL(new Blob([lines.join('\n')], { type: 'text/csv' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'lcca-schedule.csv';
  link.click();
  URL.revokeObjectURL(url);
}

// --- In-page self test (?test=1) -----------------------------------------
// Mirrors the node suite so the shipped single file can prove itself with
// no toolchain, on a classroom machine, offline.

function runSelfTest() {
  const results = [];
  const check = (name, condition) => results.push({ name, pass: !!condition });
  const zero = { name: 'Z', firstCost: 0, energy: 0, maint: 0, life: 10, salvage: 0 };
  const rates = { N: 10, d: 0.05, i: 0, e: 0, hurdle: 3 };

  check('level annuity equals the closed form',
    Math.abs(computeLCC({ ...zero, energy: 1000 }, rates).energyPV - 7721.7349) < 0.001);
  check('zero discount rate is a plain sum',
    Math.abs(computeLCC({ ...zero, energy: 1000 }, { ...rates, d: 0 }).energyPV - 10000) < 1e-9);
  check('year 1 is not escalated',
    Math.abs(computeLCC({ ...zero, energy: 1000 }, { ...rates, N: 1, d: 0, e: 0.1 }).energyPV - 1000) < 1e-9);
  check('salvage is credited at year N',
    Math.abs(computeLCC({ ...zero, salvage: 1000 }, { ...rates, d: 0.1 }).salvagePV - 385.5433) < 0.001);

  const cheap = { name: 'A', firstCost: 10000, energy: 5000, maint: 1000, life: 10, salvage: 0 };
  const pricey = { name: 'B', firstCost: 20000, energy: 2000, maint: 1000, life: 20, salvage: 0 };
  check('simple payback divides correctly',
    Math.abs(simplePayback(cheap, pricey, rates).years - 10000 / 3000) < 1e-9);
  check('no savings means it never pays back',
    simplePayback(cheap, { ...pricey, energy: 9000 }, rates).status === 'never');
  check('a strictly worse option never flips',
    findFlipRate(cheap, { ...cheap, name: 'W', firstCost: 12000, energy: 6000 }, rates) === null);
  check('presets 1 and 2 disagree', PRESETS.slice(0, 2).every((p) => {
    const r = { ...DEFAULT_RATES, ...p.rates };
    return paybackWinner(p.a, p.b, r).winner.name !== lccWinner(p.a, p.b, r).winner.name;
  }));

  const failed = results.filter((r) => !r.pass);
  const banner = document.createElement('div');
  banner.className = 'caveat';
  banner.innerHTML = `<p><b>Self test: ${results.length - failed.length}/${results.length} passed.</b></p>` +
    results.map((r) => `<p>${r.pass ? '✓' : '✗'} ${r.name}</p>`).join('');
  document.querySelector('main').prepend(banner);
}
```

- [ ] **Step 2: Verify in the browser**

Run: `npm run build`, then open `lcca-calculator.html?test=1`.
Expected: a banner reading `Self test: 8/8 passed`, the caveat about the 15-year unit inside a 20-year study, year tables that expand, and a CSV that downloads and opens in Excel.

- [ ] **Step 3: Run the node suite once more**

Run: `npm test`
Expected: PASS, 23 tests. Nothing in this task changed `src/lcca.js`, so any failure here means an accidental edit.

- [ ] **Step 4: Commit**

```bash
git add src/app.js
git commit -m "feat: year-by-year tables, CSV export, caveat notices, and in-page self test"
```

---

### Task 8: README and publish to GitHub Pages

**Files:**
- Create: `README.md`
- Create: `lcca-calculator.html`, `index.html` (build output, committed deliberately so Pages can serve them)

**Interfaces:**
- Consumes: the built HTML from Task 4's build script.
- Produces: a live URL at `https://joshuam0y.github.io/lcca-calculator/`.

- [ ] **Step 1: Write the README**

`README.md`:

```markdown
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
taxes, no depreciation, no financing. The page says so where it matters.

## Development

Source lives in `src/`. The math core has no DOM dependency and is
tested directly.

    npm test        # node --test
    npm run build   # inline src/ into lcca-calculator.html and index.html

Design notes are in `docs/superpowers/`.
```

- [ ] **Step 2: Build and confirm the output is current**

```bash
npm run build
npm test
git status --short
```

Expected: tests pass, and `lcca-calculator.html` / `index.html` appear as changes.

- [ ] **Step 3: Commit the build output**

```bash
git add README.md lcca-calculator.html index.html
git commit -m "docs: README, and commit the built single-file calculator"
```

- [ ] **Step 4: Create the public repository and push**

```bash
gh repo create lcca-calculator --public --source=. --remote=origin \
  --description "Teaching calculator: life-cycle cost analysis vs. simple payback"
git push -u origin main
```

If the default branch is `master`, rename it first with `git branch -M main`.

- [ ] **Step 5: Enable GitHub Pages from the main branch**

```bash
gh api -X POST repos/joshuam0y/lcca-calculator/pages \
  -f "source[branch]=main" -f "source[path]=/"
```

- [ ] **Step 6: Verify the site is actually live**

Pages takes a minute or so on first publish. Poll until it returns 200 — do not report success off the API call alone:

```bash
for i in $(seq 1 20); do
  code=$(curl -s -o /dev/null -w '%{http_code}' https://joshuam0y.github.io/lcca-calculator/)
  echo "attempt $i: $code"
  [ "$code" = "200" ] && break
  sleep 15
done
curl -s https://joshuam0y.github.io/lcca-calculator/ | grep -c "Life-Cycle Cost vs. Simple Payback"
```

Expected: `200`, and a grep count of at least 1.

- [ ] **Step 7: Confirm the live page runs its own self-test**

Open `https://joshuam0y.github.io/lcca-calculator/?test=1` in a browser.
Expected: `Self test: 8/8 passed`.

---

## Self-Review

**Spec coverage.** Inputs and rate sliders → Task 5. Money convention and
life-cycle math → Task 1. Simple and discounted payback with every edge
case → Task 2. Flip points → Task 3. Verdict banner and PV breakdown →
Task 5. Chart with the payback marker → Task 6. Year table, CSV, caveat
notice, `?test=1` → Task 7. Presets → Task 4. Single-file delivery →
Task 4's build. Publication → Task 8. No spec section is unimplemented.

**Placeholders.** None. Every code step carries the code.

**Type consistency.** `computeLCC` returns `salvagePV` as a positive
number and the breakdown table negates it for display, which is the one
place a sign could go wrong — it is asserted in Task 1. `paybackWinner`
returns `{winner, payback}` and Task 5 destructures exactly that.
`simplePayback` returns `years: null` for the two undefined statuses, and
both the verdict text and the chart marker check for `null` before
formatting.

**Known deviation from spec.** The payback hurdle input, recorded under
Global Constraints above. The spec should be amended to match once this
is approved.
