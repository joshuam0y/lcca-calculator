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
