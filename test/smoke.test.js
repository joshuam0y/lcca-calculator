// Executes the built single-file bundle against a minimal DOM stub. This is
// what catches wiring mistakes the pure-math tests cannot see: undefined
// renderers, ids that do not exist, and HTML that never gets produced.
import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import { readFileSync } from 'node:fs';

function loadBundle(search = '') {
  const html = readFileSync(new URL('../index.html', import.meta.url), 'utf8');
  const scripts = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)].map((m) => m[1]);
  assert.equal(scripts.length, 3, 'expected three inlined script blocks');

  // Only ids that the template really declares are resolvable. Anything else
  // returns null, so a typo in the app code throws instead of passing quietly.
  const els = new Map();
  const make = (id) => ({
    id,
    value: '',
    textContent: '',
    className: '',
    _html: '',
    get innerHTML() { return this._html; },
    set innerHTML(v) {
      this._html = String(v);
      for (const m of this._html.matchAll(/id="([^"]+)"/g)) {
        if (!els.has(m[1])) els.set(m[1], make(m[1]));
      }
    },
    addEventListener() {},
    prepend() {},
    closest() { return null; },
    click() {},
  });
  for (const m of html.matchAll(/id="([^"]+)"/g)) els.set(m[1], make(m[1]));

  const csv = { text: null };
  const sandbox = {
    out: {},
    console,
    document: {
      getElementById: (id) => els.get(id) ?? null,
      createElement: () => make('created'),
      querySelector: () => make('main'),
      addEventListener() {},
    },
    location: { search },
    URLSearchParams,
    URL: { createObjectURL: (blob) => { csv.text = blob.parts.join(''); return 'blob:x'; }, revokeObjectURL() {} },
    Blob: class { constructor(parts) { this.parts = parts; } },
  };

  const ctx = vm.createContext(sandbox);
  for (const src of scripts) vm.runInContext(src, ctx);
  return { ctx, sandbox, csv };
}

function boot(search = '') {
  const loaded = loadBundle(search);
  vm.runInContext(`
    init();
    out.verdict = document.getElementById('verdict').innerHTML;
    out.verdictClass = document.getElementById('verdict').className;
    out.breakdown = document.getElementById('breakdown').innerHTML;
    out.chart = document.getElementById('chart').innerHTML;
    out.caveats = document.getElementById('caveats').innerHTML;
    out.years = document.getElementById('years').innerHTML;
  `, loaded.ctx);
  return loaded;
}

test('the page boots and renders every region without throwing', () => {
  const { sandbox } = boot();
  assert.ok(sandbox.out.verdict.length > 0, 'verdict is empty');
  assert.ok(sandbox.out.breakdown.includes('<thead>'), 'breakdown has no header');
  assert.ok(sandbox.out.chart.includes('<svg'), 'chart has no svg');
  assert.ok(sandbox.out.years.includes('<table'), 'year tables missing');
});

test('the default case study reports a disagreement with the real dollar gap', () => {
  const { sandbox } = boot();
  assert.equal(sandbox.out.verdictClass, 'verdict disagree');
  assert.ok(sandbox.out.verdict.includes('disagree'), sandbox.out.verdict);
  assert.ok(sandbox.out.verdict.includes('$158,827'), 'expected the computed LCC gap in the banner');
  assert.ok(sandbox.out.verdict.includes('Rejected.'), 'expected the hurdle rejection wording');
});

test('the chart marks where payback stops counting', () => {
  const { sandbox } = boot();
  assert.ok(sandbox.out.chart.includes('payback stops counting here'));
  assert.equal((sandbox.out.chart.match(/<path /g) || []).length, 2, 'expected one line per product');
});

test('a short-lived unit triggers the no-replacement caveat by name', () => {
  const { sandbox } = boot();
  assert.ok(sandbox.out.caveats.includes('Standard unit'), sandbox.out.caveats);
  assert.ok(sandbox.out.caveats.includes('does not charge you for replacing it'));
});

test('the agreeing case study renders as agreement', () => {
  const { ctx, sandbox } = boot();
  vm.runInContext(`
    writeInputsFromPreset(2); render();
    out.v = document.getElementById('verdict').innerHTML;
    out.c = document.getElementById('verdict').className;
  `, ctx);
  assert.equal(sandbox.out.c, 'verdict agree');
  assert.ok(sandbox.out.v.includes('agree'), sandbox.out.v);
});

test('CSV export covers year 0 plus every study year, for both products', () => {
  const { ctx, csv } = boot();
  vm.runInContext('downloadCSV();', ctx);
  const rows = csv.text.trim().split('\n');
  assert.ok(rows[0].startsWith('Product,Year,'), rows[0]);
  assert.equal(rows.length, 1 + 2 * (20 + 1));
  assert.ok(rows[1].includes('"Standard unit",0,'), rows[1]);
});

test('the in-page self test passes when the URL asks for it', () => {
  const { ctx, sandbox } = loadBundle('?test=1');
  vm.runInContext(`
    const banner = { className: '', innerHTML: '' };
    document.createElement = () => banner;
    init();
    out.banner = banner.innerHTML;
  `, ctx);
  assert.ok(sandbox.out.banner.includes('8/8 passed'), sandbox.out.banner);
  assert.ok(!sandbox.out.banner.includes('✗'), sandbox.out.banner);
});
