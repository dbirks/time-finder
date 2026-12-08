import { readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const tokensPath = resolve(here, '../../packages/ui/src/tokens.css');
const css = readFileSync(tokensPath, 'utf8');

function extractBlock(source, marker) {
  const start = source.indexOf(marker);
  if (start === -1) {
    throw new Error(`Could not find token block: ${marker}`);
  }
  const openBrace = source.indexOf('{', start);
  let depth = 0;
  for (let i = openBrace; i < source.length; i += 1) {
    if (source[i] === '{') depth += 1;
    else if (source[i] === '}') depth -= 1;
    if (depth === 0) {
      return source.slice(openBrace + 1, i);
    }
  }
  throw new Error(`Unclosed block for: ${marker}`);
}

function parseHexVars(block) {
  const vars = {};
  const re = /(--tf-[a-z0-9-]+)\s*:\s*(#[0-9a-fA-F]{6})\s*;/g;
  let match;
  while ((match = re.exec(block)) !== null) {
    vars[match[1]] = match[2].toLowerCase();
  }
  return vars;
}

function linearize(channel8) {
  const c = channel8 / 255;
  return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
}

function luminance(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return 0.2126 * linearize(r) + 0.7152 * linearize(g) + 0.0722 * linearize(b);
}

function contrastRatio(hexA, hexB) {
  const lA = luminance(hexA);
  const lB = luminance(hexB);
  const lighter = Math.max(lA, lB);
  const darker = Math.min(lA, lB);
  return (lighter + 0.05) / (darker + 0.05);
}

const light = parseHexVars(extractBlock(css, ":root,\n[data-theme='light']"));
const dark = {
  ...light,
  ...parseHexVars(extractBlock(css, "[data-theme='dark']")),
};

const checks = [
  ['--tf-text', '--tf-bg', 4.5, 'Text on page bg'],
  ['--tf-text', '--tf-surface', 4.5, 'Text on surface'],
  ['--tf-text', '--tf-surface-raised', 4.5, 'Text on raised surface'],
  ['--tf-text', '--tf-surface-sunken', 4.5, 'Text on sunken surface'],
  ['--tf-text-muted', '--tf-bg', 4.5, 'Muted text on page bg'],
  ['--tf-text-muted', '--tf-surface', 4.5, 'Muted text on surface'],
  ['--tf-text-muted', '--tf-surface-raised', 4.5, 'Muted text on raised surface'],
  ['--tf-text-muted', '--tf-surface-sunken', 4.5, 'Muted text on sunken surface'],
  ['--tf-text-inverse', '--tf-accent', 4.5, 'Inverse text on accent'],
  ['--tf-text', '--tf-color-preferred-soft', 4.5, 'Text on preferred-soft'],
  ['--tf-text', '--tf-color-stretch-soft', 4.5, 'Text on stretch-soft'],
  ['--tf-text', '--tf-color-rest-soft', 4.5, 'Text on rest-soft'],
  ['--tf-text', '--tf-color-blocked-soft', 4.5, 'Text on blocked-soft'],
  ['--tf-color-preferred', '--tf-surface', 3.0, 'Preferred on surface'],
  ['--tf-color-stretch', '--tf-surface', 3.0, 'Stretch on surface'],
  ['--tf-color-rest', '--tf-surface', 3.0, 'Rest on surface'],
  ['--tf-color-blocked', '--tf-surface', 3.0, 'Blocked on surface'],
  ['--tf-color-blocked-hatch', '--tf-surface', 3.0, 'Blocked hatch on surface'],
  ['--tf-color-selected', '--tf-surface', 3.0, 'Selected on surface'],
  ['--tf-color-day', '--tf-surface', 3.0, 'Day on surface'],
  ['--tf-color-night', '--tf-surface', 3.0, 'Night on surface'],
  ['--tf-accent', '--tf-surface', 3.0, 'Accent on surface'],
  ['--tf-focus-ring', '--tf-surface', 3.0, 'Focus ring on surface'],
  ['--tf-danger', '--tf-surface', 3.0, 'Danger on surface'],
  ['--tf-warning', '--tf-surface', 3.0, 'Warning on surface'],
];

let failed = 0;
console.log('| Pair | Role | Target | Light | Dark | Status |');
console.log('| --- | --- | ---: | ---: | ---: | --- |');

for (const [fg, bg, min, role] of checks) {
  const lightRatio = contrastRatio(light[fg], light[bg]);
  const darkRatio = contrastRatio(dark[fg], dark[bg]);
  const ok = lightRatio >= min && darkRatio >= min;
  if (!ok) failed += 1;
  console.log(
    `| \`${fg}\` / \`${bg}\` | ${role} | >= ${min.toFixed(1)}:1 | ${lightRatio.toFixed(2)}:1 | ${darkRatio.toFixed(2)}:1 | ${ok ? 'PASS' : 'FAIL'} |`,
  );
}

if (failed > 0) {
  console.error(`\n${failed} contrast check(s) failed.`);
  process.exit(1);
}
console.log(`\nAll ${checks.length} pairs passed in both light and dark themes.`);
