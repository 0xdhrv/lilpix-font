// Draws the share images, one for each page: a robot and the line it feels, in the
// font itself. Run `npm run og` after changing the font.
// Needs Chrome; set CHROME to its path if it is not in the usual place.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const site = fileURLToPath(new URL('..', import.meta.url));
const chrome = process.env.CHROME ?? '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const width = 1200, height = 630;
const cards = {
  'og.png': 'i finally fixed the bug',
  'og-how-it-works.png': 'not bad, but not great',
  'og-words.png': 'over the moon',
  'og-costumes.png': 'happy diwali',
  'og-in-use.png': 'hello, sunshine',
};

const font = (await readFile(join(site, 'public/fonts/LilpixFeels.woff2'))).toString('base64');
const palette = await readFile(join(site, 'src/styles/palette.css'), 'utf8');

// The robot only knows how to look with its line behind it, so the line is set twice:
// once large and cut off after the robot, once small with the robot cut off.
const html = (line) => `<!doctype html><meta charset="utf-8">
<style>${palette}</style>
<style>
  @font-face { font-family: "Lilpix Feels"; src: url("data:font/woff2;base64,${font}") format("woff2"); }
  body { box-sizing: border-box; margin: 0; padding-bottom: 96px; width: ${width}px; height: ${height}px; display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 12px; background: #e6e7ea; color: #141416; }
  div { overflow: hidden; font-family: "Lilpix Feels"; font-palette: --day-white; line-height: 1.4; white-space: pre; }
  /* The robot is 1.18em wide, the space after it 0.4em. Between about
     200 and 255px Chrome paints a costume over the face, so stay above that. */
  .robot { width: 1.18em; font-size: 260px; }
  .line { font-size: 70px; }
  .line span { display: block; margin-left: -1.58em; }
</style>
<div class="robot">@ ${line}</div>
<div class="line"><span>@ ${line}</span></div>`;

async function draw([name, line]) {
  const temp = await mkdtemp(join(tmpdir(), 'lilpix-og-'));
  try {
    const source = join(temp, 'og.html'), shot = join(temp, 'og.png');
    await writeFile(source, html(line));
    const browser = spawn(chrome, [
      '--headless=new', '--hide-scrollbars', '--no-first-run', '--disable-background-networking',
      `--user-data-dir=${join(temp, 'profile')}`, `--window-size=${width},${height}`,
      '--force-device-scale-factor=1', '--virtual-time-budget=2000', `--screenshot=${shot}`, pathToFileURL(source).href,
    ], { stdio: 'ignore', timeout: 30_000 });
    await once(browser, 'close');
    const png = await readFile(shot);
    await writeFile(join(site, 'public', name), png);
    console.log(`${name}: ${png.readUInt32BE(16)}x${png.readUInt32BE(20)}, ${Math.round(png.length / 1024)} KB`);
  } finally {
    await rm(temp, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
  }
}

await Promise.all(Object.entries(cards).map(draw));
