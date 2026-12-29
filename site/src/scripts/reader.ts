/** The font's own model, from font/feels.py, in TypeScript. The text on the
    page is read by the font. This copy only tells the 3D meter and the tally
    what the font already decided. `npm test` checks that the two agree. */

export type Entry = 'not' | 'very' | 'but' | [v: number, a: number, d: number, topic: string | null, costume: string | null];
export interface Face { left?: string[]; right?: string[]; wide?: string[]; leds: string[] }
export interface Costume { group: string; shell: string; screen: string; over: number; rows: string[]; words: string[] }
export interface Data {
  words: Record<string, Entry>;
  feel: string[][][];
  topics: Record<string, string[]>;
  faces: Record<string, Face>;
  costumes: Record<string, Costume>;
  cloth: Record<string, string>;
}

/** A word the font understood, with its marks after any “not” or “very”. */
export interface Heard {
  word: string; start: number; end: number;
  kind: 'feeling' | 'not' | 'very' | 'but' | 'mark';
  v: number; a: number; d: number;
  topic: string | null; costume: string | null;
}
export interface Reading { heard: Heard[]; mood: number; energy: number; control: number; topic: string | null; face: string; costume: string | null;
  /** Which of the five moods, three energies and three controls it lands in. */
  levels: { mood: number; energy: number; control: number } }

const LIMIT = 8;
const clamp = (x: number) => Math.max(-LIMIT, Math.min(LIMIT, x));
const channels = ['v', 'a', 'd'] as const;
type Channel = (typeof channels)[number];

const NOT: Record<Channel, (x: number) => number> = {
  v: (x) => (x === 0 ? -2 : x > 0 ? -x : Math.floor((1 - x) / 2)),
  a: () => 0,
  d: () => 0,
};
const VERY: Record<Channel, (x: number) => number> = {
  v: (x) => clamp(x + Math.sign(x)),
  a: (x) => clamp(x + Math.sign(x)),
  d: (x) => x,
};
const LEVEL: Record<Channel, (x: number) => number> = {
  v: (x) => (x <= -4 ? 0 : x < 0 ? 1 : x === 0 ? 2 : x < 4 ? 3 : 4),
  a: (x) => (x <= -2 ? 0 : x < 2 ? 1 : 2),
  d: (x) => (x < 0 ? 0 : x === 0 ? 1 : 2),
};
const DEFAULT: Record<Channel, number> = { v: 2, a: 1, d: 1 };

export function createReader(data: Data) {
  const order = Object.keys(data.words).sort((a, b) => b.length - a.length);
  const isWord = (c: string | undefined) => c !== undefined && /[a-z0-9]/.test(c);

  function listen(text: string): Heard[] {
    const t = text.toLowerCase().replace(/[‘’]/g, "'");
    const heard: Heard[] = [];
    const push = (word: string, start: number, kind: Heard['kind'], entry: Partial<Heard> = {}) =>
      heard.push({ word, start, end: start + word.length, kind, v: 0, a: 0, d: 0, topic: null, costume: null, ...entry });
    let i = 0;
    while (i < t.length) {
      const w = order.find((w) => t.startsWith(w, i) && !isWord(t[i - 1]) && !isWord(t[i + w.length]));
      if (w) {
        const e = data.words[w]!;
        if (typeof e === 'string') push(w, i, e);
        else push(w, i, 'feeling', { v: e[0], a: e[1], d: e[2], topic: e[3], costume: e[4] });
        i += w.length;
      } else {
        if (',.;!?'.includes(t[i]!)) push(t[i]!, i, 'mark');
        i++;
      }
    }
    return heard;
  }

  return function read(text: string): Reading {
    const heard = listen(text);
    const total: Record<Channel, number | null> = { v: null, a: null, d: null };

    for (const k of channels) {
      const values: (number | 'but')[] = [];
      let not = false, very = false;
      for (const h of heard) {
        if (h.kind === 'not') not = true;
        else if (h.kind === 'very') very = true;
        else if (h.kind === 'but') {
          not = very = false;
          if (k === 'v') values.push('but');
        } else if (h.kind === 'mark') {
          // “!” is a little energy of its own, then it ends the clause.
          if (h.word === '!' && k === 'a') values.push((h.a = not ? 0 : very ? VERY.a(1) : 1));
          not = very = false;
        } else {
          let x = h[k];
          if (very) x = VERY[k](x);
          if (not) x = NOT[k](x);
          h[k] = x;
          values.push(x);
          not = very = false;
        }
      }
      // From the end of the line back to the “@”. What follows “but” counts double.
      for (const x of values.reverse()) {
        const sum = total[k];
        total[k] = x === 'but' ? clamp(2 * (sum ?? 0)) : sum === null ? x : clamp(x + sum);
      }
    }

    let topic: string | null = null;
    for (const h of [...heard].reverse()) {
      const t = h.word === '?' ? 'ask' : h.topic;
      if (t && (topic === null || topic === 'ask')) topic = t;
    }
    const level = (k: Channel) => (total[k] === null ? DEFAULT[k] : LEVEL[k](total[k]));
    const face = topic ? data.topics[topic]![level('v')]! : data.feel[level('v')]![level('a')]![level('d')]!;
    const costume = heard.findLast((h) => h.costume)?.costume ?? null;
    return { heard, mood: total.v ?? 0, energy: total.a ?? 0, control: total.d ?? 0, topic, face, costume, levels: { mood: level('v'), energy: level('a'), control: level('d') } };
  };
}
