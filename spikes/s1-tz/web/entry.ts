/**
 * Browser entry: computes the fixture result with candidate A and publishes it
 * as window.__results (plus a canonical JSON string for the diff).
 */
import { canonicalJson, parityResult } from '../src/parity.ts';

const result = parityResult();
const canonical = canonicalJson(result);

declare global {
  interface Window {
    __results: unknown;
    __resultsJson: string;
  }
}

window.__results = result;
window.__resultsJson = canonical;

const out = document.getElementById('out');
if (out) out.textContent = canonical;