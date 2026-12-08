/**
 * Node parity runner: prints the canonical JSON that workerd and the browser
 * must reproduce byte for byte.
 *
 * Run: node src/parity-node.ts [outfile]
 */
import { writeFileSync } from 'node:fs';
import { canonicalJson, parityResult } from './parity.ts';

const json = canonicalJson(parityResult());
const out = process.argv[2];
if (out) {
  // Exact bytes, no trailing newline: this file is diffed against the workerd
  // and browser responses, which must match character for character.
  writeFileSync(out, json);
  console.error(`wrote ${out} (${Buffer.byteLength(json)} bytes, no trailing newline)`);
} else {
  process.stdout.write(json + '\n');
}