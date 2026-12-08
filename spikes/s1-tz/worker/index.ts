/**
 * workerd entry for the S1 parity check. Bundled by scripts/build-worker.mjs
 * into dist/worker/worker.js, which wrangler.jsonc points at.
 */
import { canonicalJson, parityResult } from '../src/parity.ts';

export default {
  async fetch(): Promise<Response> {
    const body = canonicalJson(parityResult());
    return new Response(body, {
      headers: { 'content-type': 'application/json; charset=utf-8' },
    });
  },
};