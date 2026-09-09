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
