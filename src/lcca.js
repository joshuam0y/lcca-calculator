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
