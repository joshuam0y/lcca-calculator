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
