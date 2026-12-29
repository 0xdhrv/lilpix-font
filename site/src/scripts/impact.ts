import { buildChain, defineLayer, type LayerBase, type RenderContext } from '@anaarsonist/ruido';

/** Two layers for Ruido that work the way real things make noise: one for parts
    hitting each other, one for something burning. */

/** How one object rings: [pitch in Hz, seconds until it is silent, loudness]. */
export type Mode = readonly [number, number, number];

interface StrikeOptions extends LayerBase {
  modes: readonly Mode[];
  /** When the parts touch: [seconds, force]. Real parts rarely touch only once. */
  hits: readonly (readonly [number, number])[];
  /** How long each touch lasts, in milliseconds. A fingertip is slow and dull, two hard edges quick and bright. */
  contact: number;
  /** The scrape of the surfaces themselves, next to the ringing. */
  grit?: number;
}

/** No two hits are the same, so each layer keeps a few takes and picks one at random. */
const TAKES = 7;
const kept = new WeakMap<object, WeakMap<BaseAudioContext, AudioBuffer[]>>();

function take(rc: RenderContext, options: object, seconds: number, draw: (out: Float32Array, rate: number) => void) {
  let byContext = kept.get(options);
  if (!byContext) kept.set(options, byContext = new WeakMap());
  let takes = byContext.get(rc.context);
  if (!takes) byContext.set(rc.context, takes = []);
  const pick = Math.floor(rc.random() * TAKES);
  if (takes[pick]) return takes[pick];
  // One new take at a time, so no single play has to draw them all.
  const rate = rc.context.sampleRate;
  const buffer = rc.context.createBuffer(1, Math.ceil(seconds * rate), rate);
  const out = buffer.getChannelData(0);
  draw(out, rate);
  let top = 0;
  for (const v of out) top = Math.max(top, Math.abs(v));
  if (top) for (let i = 0; i < out.length; i++) out[i]! /= top;
  takes.push(buffer);
  return buffer;
}

/** A layer that plays a drawn take from start to end. */
function drawn(kind: string, options: LayerBase, seconds: number, draw: (out: Float32Array, rate: number) => void) {
  return defineLayer(kind, options, { attack: 0.0005, decay: 0.001, sustain: 1, hold: seconds, release: 0.01 }, (rc, env) => {
    const chain = buildChain(rc, options, env);
    const source = rc.context.createBufferSource();
    source.buffer = take(rc, options, seconds, draw);
    source.playbackRate.value = rc.pitch;
    source.connect(chain.input);
    source.start(rc.time);
    return chain.voice([source]);
  });
}

/** Silence at the head of each take, so the envelope is open when the hit comes. */
const LEAD = 0.0008;
const about = (by: number) => 1 - by + Math.random() * by * 2;

export function strike(options: StrikeOptions) {
  const { modes, hits, contact, grit = 0.3 } = options;
  const seconds = LEAD + Math.max(...hits.map(([at]) => at)) * 1.15 + Math.max(...modes.map(([, ring]) => ring));
  return drawn('strike', options, seconds, (out, rate) => {
    const touch = contact / 1000;
    for (const [when, force] of hits) {
      const start = Math.floor((LEAD + when * about(when ? 0.12 : 0)) * rate);
      for (const [pitch, ring, level] of modes) {
        // A slow touch cannot set off a pitch faster than itself. Where it lands decides which modes it finds.
        const reach = 1 / (1 + (pitch * touch * 1.6) ** 2);
        const loud = force * level * reach * about(0.35);
        const turn = (2 * Math.PI * pitch) / rate, fall = Math.exp(-6.9 / (ring * rate));
        let now = loud;
        for (let i = 0; start + i < out.length && now > 1e-5; i++) { out[start + i]! += now * Math.sin(turn * i); now *= fall; }
      }
      // The surfaces: noise as long as the touch, as dark as the touch is slow.
      const long = Math.ceil(touch * 3 * rate), dark = Math.exp(-1 / (touch * 0.22 * rate));
      let smooth = 0, before = 0;
      for (let i = 0; i < long && start + i < out.length; i++) {
        before = smooth;
        smooth = smooth * dark + (Math.random() * 2 - 1) * (1 - dark);
        // Scraping has no bass in it.
        out[start + i]! += (smooth - before * 0.9) * force * grit * 3 * Math.sin((Math.PI * i) / long) ** 0.5 * (1 - i / long);
      }
    }
  });
}

/** Fixed, close-packed upper modes. A moulded shell has hundreds; they are what makes it sound like a
    thing and not like a note. */
export function shell(from: number, to: number, count: number, ring: number, level: number): Mode[] {
  let seed = Math.round(from * 7 + to);
  const next = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  return Array.from({ length: count }, () => {
    const pitch = from * (to / from) ** next();
    return [pitch, ring * (from / pitch) ** 0.6 * (0.6 + next() * 0.8), level * (0.35 + next() * 0.65)] as const;
  });
}

interface CrackleOptions extends LayerBase {
  /** How long it goes on. */
  seconds: number;
  /** Pops a second at the start, thinning out towards the end. */
  rate: number;
  /** Beats a second for an electric arc, which follows the mains. None for embers. */
  mains?: number;
}

/** Things burning: many small pops and, now and then, a big one. */
export function crackle(options: CrackleOptions) {
  const { seconds, rate: often, mains } = options;
  return drawn('crackle', options, seconds, (out, rate) => {
    let at = 0;
    while (at < seconds) {
      const left = 1 - at / seconds;
      at += -Math.log(1 - Math.random()) / (often * left ** 1.6 + 1.5);
      const gate = mains ? Math.abs(Math.sin(Math.PI * mains * at)) ** 3 : 1;
      const force = Math.min(1, 0.06 / Math.random() ** 0.8) * gate * (0.35 + 0.65 * left);
      const pitch = 1200 + 7000 * Math.random() ** 1.4, ring = 0.0006 + Math.random() ** 3 * 0.006;
      const start = Math.floor(at * rate), long = Math.min(Math.ceil(ring * 5 * rate), out.length - start);
      const turn = (2 * Math.PI * pitch) / rate;
      for (let i = 0; i < long; i++) out[start + i]! += force * Math.exp(-i / (ring * rate)) * (0.6 * Math.sin(turn * i) + 0.4 * (Math.random() * 2 - 1));
    }
  });
}
