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
