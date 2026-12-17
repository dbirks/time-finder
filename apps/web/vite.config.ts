import { cloudflare } from '@cloudflare/vite-plugin';
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vite';

import { swPlugin } from './sw/swPlugin';

/**
 * Chunking (docs/ARCHITECTURE.md "apps/web"): the landing renders from the entry
 * chunk plus the vendor chunks below; everything else (the #demo-* pages, the
 * tier-2 city catalog) arrives as lazy chunks created from dynamic imports.
 * The vendor groups are pinned library code, so they stay cacheable across app
 * deploys — `advancedChunks` keeps them out of the app chunk. Client-only: the
 * worker environment keeps its single bundle.
 */
export default defineConfig({
  plugins: [react(), cloudflare(), swPlugin()],
  environments: {
    client: {
      build: {
        rolldownOptions: {
          output: {
            advancedChunks: {
              groups: [
                {
                  name: 'vendor-react',
                  test: /node_modules[\\/](?:react|react-dom|scheduler)[\\/]/,
                  priority: 30,
                },
                {
                  name: 'vendor-js-joda',
                  test: /node_modules[\\/]@js-joda[\\/]/,
                  priority: 30,
                },
                {
                  name: 'vendor-zod',
                  test: /node_modules[\\/]zod[\\/]/,
                  priority: 30,
                },
              ],
            },
          },
        },
      },
    },
  },
});
