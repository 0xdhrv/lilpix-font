// Draws the share images, one for each page, from the built site: the same meter,
// line and words as the top of the page. Run `npm run build` first, then `npm run og`.
// Needs Chrome; set CHROME to its path if it is not in the usual place.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { existsSync } from 'node:fs';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { fileURLToPath } from 'node:url';

const site = fileURLToPath(new URL('..', import.meta.url));
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const cards = {
  'og.png': '/',
  'og-how-it-works.png': '/how-it-works/',
  'og-words.png': '/words/',
  'og-costumes.png': '/costumes/',
  'og-in-use.png': '/in-use/',
};
const types = { html: 'text/html', js: 'text/javascript', css: 'text/css', woff2: 'font/woff2', svg: 'image/svg+xml' };
const css = `
  .pages, .tools, .controls, .answer, .find, .group, #found, .swatches, .uses, footer { display: none !important; }
  /* Hidden but still there: the camera goes by where the sections are. */
  .bench section ~ section { visibility: hidden; }
  .bench section { padding-block: 40px !important; min-height: 100svh !important; justify-content: center !important; }
  .bench section > p { font-size: 19px; color: var(--quiet); }
  .try { height: 290px; padding-block: 84px 0; }
  * { caret-color: transparent !important; }
`;

if (!existsSync(join(site, 'dist/index.html'))) throw new Error('Run `npm run build` first.');

const server = createServer(async (request, response) => {
  let { pathname } = new URL(request.url, 'http://localhost');
  if (pathname.endsWith('/')) pathname += 'index.html';
  const file = await readFile(join(site, 'dist', pathname)).catch(() => null);
  response.writeHead(file ? 200 : 404, { 'content-type': types[pathname.split('.').pop()] ?? 'application/octet-stream' });
  response.end(file);
}).listen(0, '127.0.0.1');
await once(server, 'listening');

const profile = await mkdtemp(join(tmpdir(), 'lilpix-og-'));
const browser = spawn(chrome, [
  '--headless=new', '--hide-scrollbars', '--no-first-run', '--remote-debugging-port=0', `--user-data-dir=${profile}`, 'about:blank',
], { stdio: ['ignore', 'ignore', 'pipe'], timeout: 90_000 });

try {
  const port = await new Promise((resolve, reject) => {
    let log = '';
    browser.on('error', reject).on('close', () => reject(new Error(`Chrome closed.\n${log}`)));
    browser.stderr.on('data', (data) => {
      log += data;
      const found = log.match(/ws:\/\/[^:]+:(\d+)/);
      if (found) resolve(found[1]);
    });
  });

  for (const [name, path] of Object.entries(cards)) {
    const tab = await (await fetch(`http://127.0.0.1:${port}/json/new?about:blank`, { method: 'PUT' })).json();
    const socket = new WebSocket(tab.webSocketDebuggerUrl);
    await once(socket, 'open');
    let id = 0;
    const waiting = new Map();
    socket.addEventListener('message', ({ data }) => {
      const message = JSON.parse(data);
      waiting.get(message.id)?.(message);
      waiting.delete(message.id);
    });
    const send = async (method, params = {}) => {
      const { result, error } = await new Promise((resolve) => {
        waiting.set(++id, resolve);
        socket.send(JSON.stringify({ id, method, params }));
      });
      if (error) throw new Error(`${method}: ${error.message}`);
      return result;
    };
    const run = async (expression) => (await send('Runtime.evaluate', { expression, returnByValue: true })).result.value;

    await send('Page.enable');
    await send('Emulation.setDeviceMetricsOverride', { width: 1200, height: 630, deviceScaleFactor: 1, mobile: false });
    await send('Emulation.setEmulatedMedia', {
      features: [{ name: 'prefers-color-scheme', value: 'light' }, { name: 'prefers-reduced-motion', value: 'reduce' }],
    });
    await send('Page.addScriptToEvaluateOnNewDocument', {
      source: `addEventListener('DOMContentLoaded', () => document.head.insertAdjacentHTML('beforeend', ${JSON.stringify(`<style>${css}</style>`)}))`,
    });
    await send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}${path}` });

    const ready = `document.readyState === 'complete' && document.fonts.status === 'loaded' && (!document.querySelector('.stage') || document.querySelector('.stage').dataset.state === 'ready')`;
    const limit = Date.now() + 15_000;
    while (!(await run(ready))) {
      if (Date.now() > limit) throw new Error(`${path} never finished loading.`);
      await wait(100);
    }
    // The needles, the head and the hat settle.
    await wait(2500);
    const png = Buffer.from((await send('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    await writeFile(join(site, 'public', name), png);
    console.log(`${name}: ${png.readUInt32BE(16)}x${png.readUInt32BE(20)}, ${Math.round(png.length / 1024)} KB`);
    socket.close();
  }
} finally {
  browser.removeAllListeners('close');
  if (browser.exitCode === null && browser.kill()) await once(browser, 'close');
  server.close();
  await rm(profile, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
}
