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
