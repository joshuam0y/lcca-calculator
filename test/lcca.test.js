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
