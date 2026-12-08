/**
 * Build the workerd parity worker and the browser parity page with esbuild.
 *
 * Run: node scripts/build-parity-assets.mjs
 */
import { build, type BuildOptions } from 'esbuild';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const root = join(here, '..');
const dist = join(root, 'dist');

rmSync(join(dist, 'worker'), { recursive: true, force: true });
rmSync(join(dist, 'web'), { recursive: true, force: true });
mkdirSync(join(dist, 'worker'), { recursive: true });
mkdirSync(join(dist, 'web'), { recursive: true });

const shared: BuildOptions = {
  bundle: true,
  minify: true,
  format: 'esm',
  target: 'es2022',
  logLevel: 'warning',
  absWorkingDir: root,
};

await build({
  ...shared,
  entryPoints: [join(root, 'worker', 'index.ts')],
  outfile: join(dist, 'worker', 'worker.js'),
  platform: 'browser',
});

await build({
  ...shared,
  entryPoints: [join(root, 'web', 'entry.ts')],
  outfile: join(dist, 'web', 'parity.js'),
  platform: 'browser',
  define: { 'process.env.NODE_ENV': '"production"' },
});

writeFileSync(
  join(dist, 'web', 'index.html'),
  `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<title>S1 timezone parity</title>
</head>
<body>
<h1>S1 timezone provider parity (candidate A in the browser)</h1>
<p>Results are computed on load and published as <code>window.__results</code>.</p>
<pre id="out">running…</pre>
<script type="module" src="./parity.js"></script>
</body>
</html>
`,
);

console.log('built dist/worker/worker.js and dist/web/{index.html,parity.js}');