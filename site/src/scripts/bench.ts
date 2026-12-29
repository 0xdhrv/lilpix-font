import feels from '../data/feels.json';
import { onScroll } from 'animejs';
import { gauges, lines, plain, topics } from '../lines';
import { fitField, followPointer } from './field';
import type { Shot } from '../shots';
import type { Part } from './meter';
import { createReader, type Data, type Reading } from './reader';
import * as sound from './sound';

const data = feels as unknown as Data;
const read = createReader(data);
const $ = <T extends HTMLElement>(s: string) => document.querySelector<T>(s)!;
const input = $<HTMLInputElement>('#line');
const canvas = $<HTMLCanvasElement>('canvas');
const frame = $('.frame'), stage = $('.stage');
const still = matchMedia('(prefers-reduced-motion: reduce)');
const narrow = matchMedia('(max-width: 860px)');

// Sent for at once, so it travels alongside the fonts.
const arriving = import('./meter');
arriving.catch(() => {}); // start() deals with it.
let meter: Awaited<ReturnType<typeof import('./meter').createMeter>> | undefined;
let reading: Reading;
const sections = [...document.querySelectorAll<HTMLElement>('[data-shot]')];

// ---- the line ----------------------------------------------------------------
let lineEnd = 0;
function fit() { lineEnd = fitField(input, narrow.matches ? 32 : 46); }

const after = (text: string) => (text.includes('@') ? text.slice(text.indexOf('@') + 1) : null);

function hear() {
  const text = after(input.value);
  reading = read(text ?? '');
  fit();
  meter?.show(reading);
  // The page around the bench listens for this.
  document.dispatchEvent(new CustomEvent<Reading>('reading', { detail: reading }));
  const { topic, face, costume } = reading;
  $('#answer').textContent = text === null
    ? 'Start the line with @ and the robot comes back.'
    : `Reading as ${face}${topic ? `, about ${topic === 'ask' ? 'a question' : topic}` : ''}${costume ? `, dressed for ${data.costumes[costume]!.words[0]}` : ''}`;
  for (const b of document.querySelectorAll<HTMLElement>('button[data-topic], .wardrobe button')) {
    const current = b.dataset.topic ? b.dataset.topic === topic : b.dataset.line === text?.trim();
    if (current) b.setAttribute('aria-current', 'true');
    else b.removeAttribute('aria-current');
  }
}

let typing = 0;
/** Types a line in, letter by letter, so the needles have something to follow. */
function say(line: string, instantly = still.matches) {
  clearTimeout(typing);
  const full = `@ ${line}`;
  if (instantly) { input.value = full; hear(); return; }
  let n = 2;
  const next = () => {
    n = Math.min(full.length, n + 1);
    input.value = full.slice(0, n);
    hear();
    if (n < full.length) typing = window.setTimeout(next, 26);
  };
  next();
}

// ---- not, very, but ----------------------------------------------------------
type Op = 'not' | 'very' | 'but';
/** Puts the word before the last feeling, or takes it back out. */
function operate(op: Op) {
  const text = (after(input.value) ?? '').trim();
  const { heard } = read(text);
  if (op === 'but') {
    const at = text.lastIndexOf(' but ');
    say(at >= 0 ? text.slice(0, at) : `${text} but ${reading.mood > 0 ? 'i am tired and sad' : 'we won'}`.trim());
    return;
  }
  const i = heard.findLastIndex((h) => h.kind === 'feeling' && (h.v !== 0 || h.a !== 0));
  if (i < 0) { say(`${text} ${op}`.trim(), true); return; }
  // The “not” and “very” already standing in front of that feeling.
  const target = heard[i]!;
  let first = i;
  while (first > 0 && /^(not|very)$/.test(heard[first - 1]!.kind) && !text.slice(heard[first - 1]!.end, heard[first]!.start).trim()) first--;
  const there = heard.slice(first, i).find((h) => h.word === op);
  // “not very good”, never “very not good”.
  const at = op === 'not' ? heard[first]!.start : target.start;
  const next = there
    ? text.slice(0, there.start) + text.slice(there.end).trimStart()
    : `${text.slice(0, at)}${op} ${text.slice(at)}`;
  say(next, true);
}

let turn = 0;
function another() { say(lines[++turn % lines.length]!); }

function press(part: Part) {
  if (part === 'head') another();
  else if (part === 'dial') turnKnob(1);
  else if (part === 'mood' || part === 'energy' || part === 'control') say(gauges[part][reading[part] > 0 ? 0 : 1]);
  else operate(part);
}

const stops = ['', ...Object.keys(data.topics)];
/** One stop round the dial, and a line about whatever is there. */
function turnKnob(way: 1 | -1) {
  const next = stops[(stops.indexOf(reading.topic ?? '') + way + stops.length) % stops.length]!;
  sound.knob();
  say(topics[next] ?? plain, true);
  meter?.strain();
}

function fry() {
  sound.fry();
  $('#answer').textContent = 'Too much turning. The meter burnt out, and a new one is on its way.';
}
function land() {
  sound.land();
  hear();
  meter?.greet();
}

/** What each part sounds like under a finger. The knob speaks for itself as it turns. */
function touch(part: Part, down: boolean) {
  if (part === 'not' || part === 'very' || part === 'but') (down ? sound.keyDown : sound.keyUp)(part);
  else if (!down) return;
  else if (part === 'head') sound.knock();
  else if (part !== 'dial') sound.glass();
}

// ---- wiring ------------------------------------------------------------------
input.addEventListener('input', () => { clearTimeout(typing); hear(); });
document.querySelector('#another')?.addEventListener('click', another);
document.addEventListener('click', (e) => {
  const el = (e.target as Element).closest<HTMLElement>('[data-line], [data-press]');
  if (el?.dataset.press) {
    // The button on the page works the one on the meter.
    const key = el.dataset.press as Op;
    meter?.press(key);
    touch(key, true);
    setTimeout(touch, 90, key, false);
    press(key);
  } else if (el?.dataset.line) {
    if (el.dataset.topic) sound.knob();
    say(el.dataset.line, true);
  }
});

// Each section that comes up takes the camera one step further.
const steps = sections.slice(1).map((target) => onScroll({ target, enter: '85% start', leave: '20% start', onResize: () => walk() }));
/** How far down the page the camera should be, counted in sections. */
function walk(now = false) {
  const done = steps.reduce((sum, s) => sum + (s.distance > 0 ? Math.max(0, Math.min(1, (scrollY - s.offsetStart) / s.distance)) : 0), 0);
  meter?.walkTo(done, now);
}
addEventListener('scroll', () => walk(), { passive: true });

followPointer();
canvas.addEventListener('pointerenter', sound.wake);

/** The probe touches the end of the line while it is on screen. */
function probe() {
  const box = input.getBoundingClientRect();
  if (narrow.matches || box.bottom < 60 || box.top > innerHeight - 40) return null;
  return { x: input.dataset.pin === undefined ? box.left + lineEnd + 10 : box.right, y: box.bottom - 2 };
}

// By then every script on the page is in, and listening for the first reading.
const loaded = new Promise((done) => document.addEventListener('DOMContentLoaded', done, { once: true }));

async function start() {
  await Promise.all([loaded, document.fonts.load('40px "Lilpix Feels"', '@ a'), document.fonts.load('600 40px "Geist Variable"', 'a')]);
  hear();
  addEventListener('resize', () => { fit(); meter?.wake(); });
  narrow.addEventListener('change', fit);
  try {
    const { createMeter } = await arriving;
    const made = await createMeter({ canvas, data, shots: sections.map((s) => s.dataset.shot as Shot), frame: () => frame.getBoundingClientRect(), probe, onPress: press, onTouch: touch, onTurn: turnKnob, onFry: fry, onLand: land });
    meter = made;
    walk(true);
    meter.show(reading);
    await meter.open();
  } catch (error) {
    // No WebGL. The font does the reading, so the page still works without the meter.
    console.warn('The 3D meter could not start.', error);
    meter = undefined;
    stage.dataset.state = 'failed';
    return;
  }
  stage.dataset.state = 'ready';
  // Only on arrival. From page to page the meter is already on.
  if (!('within' in document.documentElement.dataset)) meter.greet();
}
start();
