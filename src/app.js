// UI layer. All rendering flows through render(), driven by one state object.

const state = { a: null, b: null, rates: null };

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
    lines.push(`"${product.name}",0,0,0,${product.firstCost.toFixed(2)},1.0000,${product.firstCost.toFixed(2)}`);
    for (const r of computeSchedule(product, state.rates)) {
      lines.push([`"${product.name}"`, r.year, r.energy.toFixed(2), r.maint.toFixed(2),
        r.total.toFixed(2), r.df.toFixed(6), r.pv.toFixed(2)].join(','));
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
