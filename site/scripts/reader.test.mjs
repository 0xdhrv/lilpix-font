// Does the page's reader agree with the font? HarfBuzz shapes every line with
// the real LilpixFeels.ttf and the two answers are compared.
// Needs hb-shape: brew install harfbuzz.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import test from 'node:test';
import { createReader } from '../src/scripts/reader.ts';
import { gauges, lines, pairs, plain, topics } from '../src/lines.ts';

const data = JSON.parse(readFileSync(new URL('../src/data/feels.json', import.meta.url), 'utf8'));
const font = fileURLToPath(new URL('../public/fonts/LilpixFeels.ttf', import.meta.url));
const read = createReader(data);

function shape(texts) {
  const out = execFileSync('hb-shape', ['--no-positions', '--no-clusters', '--no-advances', font], {
    input: texts.map((t) => `@ ${t}`).join('\n') + '\n', encoding: 'utf8', maxBuffer: 1 << 28,
  });
  return out.trim().split('\n').map((line) => {
    const glyphs = line.slice(1, -1).split('|');
    const face = glyphs.find((g) => /^(face|look)\./.test(g))?.split('.')[1];
    return { face, costume: glyphs.find((g) => g.startsWith('cos.'))?.split('.')[1] ?? null };
  });
}

function agree(texts) {
  const font = shape(texts);
  texts.forEach((t, i) => {
    const { face, costume } = read(t);
    assert.deepEqual({ face, costume }, font[i], t);
  });
}

test('every line on the site', () => {
  agree([...lines, plain, ...Object.values(topics), ...Object.values(gauges).flat(), ...pairs.flat()]);
});

test('every word the font knows, on its own', () => agree(Object.keys(data.words)));

test('4000 random sentences', () => {
  let seed = 7;
  const rand = (n) => ((seed = (Math.imul(seed, 1103515245) + 12345) >>> 0) >>> 8) % n;
  const known = Object.keys(data.words);
  const glue = ['not', 'very', 'but', 'the', 'i', 'so', 'saddle', 'x'];
  const ends = ['', '', '', ',', '.', '!', '?'];
  agree(Array.from({ length: 4000 }, () =>
    Array.from({ length: 1 + rand(7) }, () => (rand(2) ? glue[rand(glue.length)] : known[rand(known.length)]) + ends[rand(ends.length)]).join(' ')));
});

test('each dial line lands on its own stop', () => {
  assert.deepEqual(Object.keys(topics).sort(), Object.keys(data.topics).sort());
  assert.equal(read(plain).topic, null, plain);
  for (const [topic, line] of Object.entries(topics)) assert.equal(read(line).topic, topic, line);
});

test('each gauge line moves its own needle both ways', () => {
  for (const [name, [low, high]] of Object.entries(gauges)) {
    assert.ok(read(low)[name] <= -4, `${low}: ${read(low)[name]}`);
    assert.ok(read(high)[name] >= 4, `${high}: ${read(high)[name]}`);
  }
});
