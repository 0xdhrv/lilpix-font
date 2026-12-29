import { animate, spring } from 'animejs';
import type { Reading } from './reader';

const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const tone = (n: number) => (n > 0 ? 'up' : n < 0 ? 'down' : '');
const el = (tag: string, text: string, className = '') => {
  const e = document.createElement(tag);
  e.textContent = text;
  if (className) e.className = className;
  return e;
};
const controls = ['small', 'even', 'in charge'];
const input = document.querySelector<HTMLInputElement>('#line')!;

function marked({ heard }: Reading) {
  const line = input.value, from = line.indexOf('@') + 1;
  const out: HTMLElement[] = [];
  let i = 0;
  const text = line.slice(from);
  const plain = (s: string) => { for (const w of s.split(/\s+/)) if (w) out.push(el('span', w)); };
  for (const h of heard) {
    plain(text.slice(i, h.start));
    i = h.end;
    if (h.kind === 'mark') { out.push(el('span', h.word)); continue; }
    const word = el('span', text.slice(h.start, h.end), h.kind === 'feeling' ? tone(h.v) || 'topic' : '');
    if (h.kind === 'feeling') {
      word.append(el('small', `mood ${signed(h.v)}`), el('small', `energy ${signed(h.a)}`), el('small', `control ${signed(h.d)}`));
      if (h.topic) word.append(el('small', `about ${h.topic}`));
    } else word.append(el('small', { not: 'flips', very: 'pushes', but: 'doubles' }[h.kind]));
    out.push(word);
  }
  plain(text.slice(i));
  $('#marked').replaceChildren(...out);
}

function chain({ heard, mood }: Reading) {
  const rows: HTMLElement[] = [];
  let sum = 0;
  const clamp = (n: number) => Math.max(-8, Math.min(8, n));
  const row = (...cells: [string, string?][]) => { const li = el('li', ''); li.append(...cells.map(([t, c]) => el('span', t, c))); rows.push(li); };
  for (const h of [...heard].reverse()) {
    if (h.kind === 'but') { sum = clamp(sum * 2); row(['but'], ['× 2'], [`mood ${signed(sum)}`]); }
    else if (h.kind === 'feeling') { sum = clamp(sum + h.v); row([h.word], [signed(h.v), tone(h.v)], [`mood ${signed(sum)}`]); }
  }
  row(['@'], [''], [`mood ${signed(mood)}`]);
  $('#chain').replaceChildren(...rows);
}

const still = matchMedia('(prefers-reduced-motion: reduce)');
/** Lights a face in one of the tables. The one that has just come on gives a small jump. */
function light(cell: HTMLElement, on: boolean) {
  if (on === cell.hasAttribute('data-on')) return;
  cell.toggleAttribute('data-on', on);
  if (on && !still.matches) animate(cell.firstElementChild!, { scale: { from: 0.8, to: 1 }, ease: spring({ bounce: 0.45, duration: 260 }) });
}

document.addEventListener('reading', (e) => {
  const r = (e as CustomEvent<Reading>).detail;
  marked(r);
  chain(r);
  for (const c of document.querySelectorAll<HTMLElement>('[data-cell]')) {
    light(c, !r.topic && c.dataset.cell === `${r.levels.mood}${r.levels.energy}` && c.dataset.name === r.face);
  }
  for (const c of document.querySelectorAll<HTMLElement>('[data-row] [data-mood]')) {
    light(c, c.closest<HTMLElement>('[data-row]')!.dataset.row === r.topic && c.dataset.mood === String(r.levels.mood));
  }
  $('#picked').textContent = r.topic
    ? `Your line is about ${r.topic === 'ask' ? 'a question' : r.topic}, so the next table decides.`
    : `Your line lands on ${r.face}, with control ${controls[r.levels.control]}.`;
});
