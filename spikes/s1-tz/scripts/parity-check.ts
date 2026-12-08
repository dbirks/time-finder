/**
 * End-to-end parity check: the same fixture suite must produce byte-identical
 * JSON in Node, workerd (wrangler dev) and a real Chromium page.
 *
 * Run: node scripts/parity-check.ts
 *
 * Starts wrangler dev and a static file server on random free ports in 9000-9999
 * and stops both by PID. Never deploys anything.
 */
import { execFileSync, spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { canonicalJson, parityResult } from '../src/parity.ts';

const here = dirname(fileURLToPath(import.meta.url));
const root = dirname(here);
const artifacts = join(root, 'dist', 'parity');
rmSync(artifacts, { recursive: true, force: true });
execFileSync('node', [join(root, 'scripts', 'build-parity-assets.ts')], { cwd: root, stdio: 'inherit' });

function freePort(): number {
  for (let attempt = 0; attempt < 50; attempt += 1) {
    const port = 9000 + Math.floor(Math.random() * 1000);
    try {
      const listening = execFileSync('ss', ['-ltn'], { encoding: 'utf8' });
      if (!listening.includes(`:${port} `)) return port;
    } catch {
      return port;
    }
  }
  throw new Error('no free port found in 9000-9999');
}

const nodeJson = canonicalJson(parityResult());
writeFileSyncSafe(join(artifacts, 'node.json'), nodeJson);
console.log(`node       ${nodeJson.length} bytes  sha256=${sha256(nodeJson)}`);

// ---- workerd ---------------------------------------------------------------
const workerPort = freePort();
const wrangler = spawn(
  'npx',
  ['--no-install', 'wrangler', 'dev', '--port', String(workerPort), '--ip', '127.0.0.1'],
  { cwd: join(root, 'worker'), stdio: ['ignore', 'pipe', 'pipe'], detached: true },
);
let wranglerOut = '';
wrangler.stdout.on('data', (d: Buffer) => {
  wranglerOut += String(d);
});
wrangler.stderr.on('data', (d: Buffer) => {
  wranglerOut += String(d);
});

await waitFor(() => wranglerOut.includes('Ready on'), 60_000, 'wrangler dev');
const workerJson = execFileSync('curl', ['-s', `http://127.0.0.1:${workerPort}/`], {
  encoding: 'utf8',
  maxBuffer: 1 << 24,
});
writeFileSyncSafe(join(artifacts, 'workerd.json'), workerJson);
console.log(`workerd    ${workerJson.length} bytes  sha256=${sha256(workerJson)}  (port ${workerPort})`);
wrangler.kill('SIGTERM');
await new Promise((r) => setTimeout(r, 1500));

// ---- Chromium --------------------------------------------------------------
const webPort = freePort();
const server = createServer((req, res) => {
  const path = req.url === '/' ? '/index.html' : (req.url ?? '/');
  try {
    const body = readFileSync(join(root, 'dist', 'web', path));
    res.writeHead(200, { 'content-type': path.endsWith('.js') ? 'text/javascript' : 'text/html' });
    res.end(body);
  } catch {
    res.writeHead(404).end('not found');
  }
});
await new Promise<void>((r) => server.listen(webPort, '127.0.0.1', r));

const browserJson = await runBrowser(`http://127.0.0.1:${webPort}/index.html`);
writeFileSyncSafe(join(artifacts, 'browser.json'), browserJson);
console.log(`browser    ${browserJson.length} bytes  sha256=${sha256(browserJson)}  (port ${webPort})`);
await new Promise<void>((r) => server.close(() => r()));

// ---- verdict ---------------------------------------------------------------
const results: [string, string][] = [
  ['node', nodeJson],
  ['workerd', workerJson],
  ['browser', browserJson],
];
let ok = true;
for (const [name, json] of results) {
  const same = json === nodeJson;
  if (!same) ok = false;
  console.log(`${name} vs node: ${same ? 'BYTE-IDENTICAL' : 'DIFFERENT'}`);
}
console.log(ok ? 'PARITY PASS: node = workerd = browser, byte for byte' : 'PARITY FAIL');
if (!ok) process.exitCode = 1;

async function runBrowser(url: string): Promise<string> {
  const session = `s1-parity-${process.pid}`;
  // Async spawn: execFileSync would block this process's event loop and the
  // static server above could never answer the browser.
  const run = (args: string[]) =>
    new Promise<string>((resolve, reject) => {
      const child = spawn('pnpx', ['@playwright/cli', `-s=${session}`, ...args], {
        cwd: root,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      let out = '';
      let err = '';
      child.stdout.on('data', (d: Buffer) => {
        out += String(d);
      });
      child.stderr.on('data', (d: Buffer) => {
        err += String(d);
      });
      child.on('error', reject);
      child.on('close', (code) => {
        if (code === 0) resolve(out);
        else reject(new Error(`playwright ${args[0]} exited ${code}: ${err || out}`));
      });
    });
  try {
    await run(['open', '--browser=chromium', url]);
    const raw = await run(['eval', 'window.__resultsJson']);
    const match = /### Result\n([\s\S]*?)\n###/.exec(raw);
    if (!match) throw new Error(`could not read eval result:\n${raw.slice(0, 500)}`);
    return JSON.parse(match[1]!.trim());
  } finally {
    try {
      await run(['close']);
    } catch {
      /* session already gone */
    }
  }
}

async function waitFor(pred: () => boolean, timeoutMs: number, label: string): Promise<void> {
  const deadline = Date.now() + timeoutMs;
  while (!pred()) {
    if (Date.now() > deadline) throw new Error(`${label} did not become ready in ${timeoutMs} ms`);
    await new Promise((r) => setTimeout(r, 250));
  }
}

function sha256(text: string): string {
  return createHash('sha256').update(text, 'utf8').digest('hex').slice(0, 16);
}

function writeFileSyncSafe(path: string, text: string): void {
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, text);
}