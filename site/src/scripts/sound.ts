import { defineCue, defineTheme, play, setEnabled, setTheme, unlock } from '@anaarsonist/ruido';
import { knock as punch, noise, thud, tone } from '@anaarsonist/ruido/layers';
import { room, saturate } from '@anaarsonist/ruido/effects';
import { crackle, shell, strike, type Mode } from './impact';

/** The meter's sounds. Ruido plays them; the materials are the ones the meter is made of. */

// ---- materials ---------------------------------------------------------------
/** The big hollow case: a few low boxy modes that die at once. */
const CASE: Mode[] = [[212, 0.06, 0.3], [347, 0.05, 0.6], [561, 0.04, 0.7], [884, 0.03, 0.6], [1330, 0.022, 0.4], ...shell(1500, 5200, 18, 0.016, 0.2)];
/** The switch under the knob: a steel ball and spring in hard plastic. */
const SWITCH: Mode[] = [[1130, 0.016, 0.3], [1870, 0.015, 0.6], [2740, 0.014, 0.9], [4150, 0.012, 1], [5620, 0.01, 0.8], [7400, 0.007, 0.5], ...shell(2200, 11000, 26, 0.011, 0.45)];
/** The knob's own switch. Its pitches, bounces and lengths follow measurements of two real small switches. */
const DETENT: Mode[] = [
  [346, 0.04, 0.045], [542, 0.036, 0.06], [1084, 0.016, 0.16], [1290, 0.015, 0.22], [1620, 0.015, 0.52], [2360, 0.014, 0.36], [2900, 0.014, 0.5], [3300, 0.013, 0.4],
  [4640, 0.012, 0.6], [5600, 0.012, 1], [6480, 0.01, 0.55], [7100, 0.009, 0.7], [7900, 0.008, 0.6], [8870, 0.008, 0.7], [10900, 0.007, 0.65], [11640, 0.007, 0.55],
  ...shell(3000, 13000, 24, 0.008, 0.3),
];
/** A thick moulded key on a stem. */
const KEY: Mode[] = [[268, 0.045, 0.3], [455, 0.036, 0.55], [820, 0.026, 0.8], [1490, 0.019, 0.9], [2380, 0.014, 0.7], [3600, 0.01, 0.45], ...shell(2600, 8800, 20, 0.009, 0.3)];
/** The clear window over a gauge: small, stiff, held at its edges. */
const WINDOW: Mode[] = [[930, 0.03, 0.2], [2140, 0.036, 0.7], [3310, 0.032, 0.9], [4870, 0.024, 0.8], [6900, 0.016, 0.55], ...shell(3800, 12000, 18, 0.012, 0.28)];
/** The robot's head: smaller and tighter than the case, with air in it. */
const HEAD: Mode[] = [[176, 0.1, 0.22], [318, 0.085, 0.8], [492, 0.065, 0.9], [765, 0.045, 0.7], [1210, 0.03, 0.45], [1880, 0.02, 0.25], ...shell(2000, 6000, 14, 0.015, 0.14)];
/** The table it all stands on. */
const TABLE: Mode[] = [[92, 0.17, 0.5], [143, 0.15, 0.8], [214, 0.12, 0.9], [318, 0.09, 0.7], [476, 0.065, 0.5], [742, 0.045, 0.35], ...shell(900, 3200, 12, 0.025, 0.12)];

// ---- cues --------------------------------------------------------------------
/** The ball slips off its ridge, cracks into the next notch and bounces there, ever more faintly. */
const detent = defineCue({
  // Quieter than the rest: it comes many times in a row.
  gain: 0.55,
  vary: { pitch: 0.025, level: 0.18, time: 0.04 },
  room: 0.5,
  retrigger: 'stack',
  minInterval: 0.022,
  layers: [
    strike({ modes: DETENT, hits: [[0, 0.2], [0.002, 1], [0.0049, 0.22], [0.0073, 0.17], [0.0118, 0.13]], contact: 0.02, grit: 0.45, peak: 0.55 }),
    // The case it sits in, which the bare switches did not have.
    strike({ modes: CASE, hits: [[0.002, 1]], contact: 0.25, grit: 0, peak: 0.028 }),
  ],
});

/** Down: skin on the cap, then the stem reaching its stop. */
const down = defineCue({
  gain: 0.85,
  vary: { pitch: 0.018, level: 0.14 },
  retrigger: 'stack',
  layers: [
    strike({ modes: KEY, hits: [[0, 0.16], [0.011, 1], [0.0165, 0.26]], contact: 0.22, grit: 0.35, peak: 0.46 }),
    strike({ modes: CASE, hits: [[0.0113, 1]], contact: 0.5, grit: 0.08, peak: 0.16 }),
    strike({ modes: SWITCH, hits: [[0.0078, 1], [0.0092, 0.4]], contact: 0.08, grit: 0.4, peak: 0.11 }),
  ],
});
/** Up: the spring throws the empty cap against its top stop. Lighter and higher. */
const up = defineCue({
  vary: { pitch: 0.025, level: 0.16 },
  retrigger: 'stack',
  layers: [
    strike({ modes: KEY.map(([f, ring, level]) => [f * 1.24, ring * 0.72, f < 400 ? level * 0.4 : level] as const), hits: [[0, 1], [0.0058, 0.3], [0.0098, 0.1]], contact: 0.09, grit: 0.4, peak: 0.3 }),
    strike({ modes: CASE, hits: [[0.0002, 1]], contact: 0.4, grit: 0.05, peak: 0.05 }),
  ],
});

/** A fingernail, and the pad of the finger just after it. */
const tap = defineCue({
  vary: { pitch: 0.02, level: 0.2 },
  layers: [
    strike({ modes: WINDOW, hits: [[0, 1], [0.0041, 0.2]], contact: 0.06, grit: 0.45, peak: 0.32 }),
    strike({ modes: CASE, hits: [[0.0005, 1], [0.009, 0.3]], contact: 0.9, grit: 0.1, peak: 0.07 }),
  ],
});

/** One knuckle on a hollow box. */
const knuckle = defineCue({
  gain: 0.85,
  vary: { pitch: 0.03, level: 0.16 },
  room: 1.4,
  layers: [
    strike({ modes: HEAD, hits: [[0, 1], [0.0135, 0.1]], contact: 0.38, grit: 0.28, peak: 0.52 }),
    strike({ modes: CASE, hits: [[0.0011, 1]], contact: 0.9, grit: 0, peak: 0.1 }),
  ],
});

/** A capacitor going, the short that follows, the gas coming out of it, a second pop, and embers. */
const burst = (offset: number, size: number) => [
  // The shock front: all pitches at once, gone in a few milliseconds.
  noise({ color: 'white', attack: 0.0005, decay: 0.03, peak: 0.7 * size, offset }),
  noise({ color: 'pink', type: 'lowpass', frequency: 7200, glideTo: 700, glideTime: 0.2, q: 0.5, attack: 0.0006, decay: 0.42, peak: 1.5 * size, offset }),
  punch(118, { attack: 0.001, decay: 0.2, peak: 0.26 * size, offset }),
  thud(420, { decay: 0.26, peak: 0.3 * size, offset: offset + 0.002 }),
  strike({ modes: CASE.map(([f, ring, level]) => [f, ring * 2.2, level] as const), hits: [[0, 1], [0.021, 0.4], [0.047, 0.22], [0.083, 0.1]], contact: 0.35, grit: 0.4, peak: 0.5 * size, offset: offset + 0.003 }),
];
const burnout = defineCue({
  room: 2.4,
  effects: [saturate({ drive: 2.2, tone: 9000, mix: 0.6 })],
  layers: [
    burst(0, 1),
    // The short: a buzz at twice the mains, spitting.
    crackle({ seconds: 0.5, rate: 900, mains: 100, peak: 0.4, offset: 0.05 }),
    tone({ frequency: 100, waveform: 'sawtooth', glideTo: 82, glideTime: 0.45, filter: { type: 'bandpass', frequency: 1400, q: 0.6, track: false }, tremolo: { rate: 23, depth: 0.7 }, attack: 0.01, decay: 0.55, peak: 0.12, offset: 0.05 }),
    burst(0.56, 0.62),
    // Gas through a split can.
    noise({ color: 'white', type: 'bandpass', frequency: 5200, glideTo: 1900, glideTime: 1.5, q: 0.8, attack: 0.05, decay: 2, peak: 0.085, offset: 0.62 }),
    crackle({ seconds: 3.4, rate: 34, peak: 0.24, offset: 0.7 }),
  ],
});

/** Four kilos of plastic on a table: it lands, hops, settles, and everything inside it shakes. */
const landing = defineCue({
  room: 2,
  layers: [
    strike({ modes: TABLE, hits: [[0, 1], [0.098, 0.32], [0.151, 0.12]], contact: 1.1, grit: 0.15, peak: 0.4 }),
    strike({ modes: CASE.map(([f, ring, level]) => [f * 0.86, ring * 1.8, level] as const), hits: [[0.001, 1], [0.099, 0.4], [0.152, 0.2], [0.183, 0.08]], contact: 0.3, grit: 0.35, peak: 0.42 }),
    strike({ modes: SWITCH, hits: [[0.004, 0.8], [0.019, 1], [0.036, 0.5], [0.103, 0.6], [0.121, 0.3], [0.158, 0.2]], contact: 0.1, grit: 0.3, peak: 0.15 }),
    punch(88, { decay: 0.13, peak: 0.12 }),
  ],
});

// A small room with things in it: near, and gone quickly.
setTheme(defineTheme({ name: 'meter', space: room({ mix: 0.16 }), cues: {} }));

// ---- playing -----------------------------------------------------------------
const root = document.documentElement;
export const isOn = () => root.dataset.sound !== 'off';
setEnabled(isOn());

/** Browsers keep a page silent until someone clicks or types. */
const allowed = () => isOn() && navigator.userActivation?.hasBeenActive !== false;
/** Ruido lets its audio sleep between sounds. This has it up before the next one is needed. */
export function wake() {
  if (allowed()) void unlock().then((up) => { if (up) setTimeout(() => { warm = true; }, WARM_UP * 1000); });
}
/** Ruido's limiter takes this long to open once the audio first starts. Whatever plays before that is lost,
    so the very first sound waits a moment. */
const WARM_UP = 0.08;
let warm = false;
for (const type of ['pointerup', 'keydown']) addEventListener(type, wake, { once: true, passive: true });

export function setOn(on: boolean) {
  root.dataset.sound = on ? 'on' : 'off';
  try { localStorage.setItem('sound', root.dataset.sound); } catch { /* Private windows forget. */ }
  setEnabled(on);
  if (on) keyDown('very'); // So it is clear what was switched on.
}

const sound = (cue: Parameters<typeof play>[0], pitch = 0) => {
  if (!allowed()) return;
  play(cue, { pitch, delay: warm ? 0 : WARM_UP });
  if (!warm) wake();
};
/** The three keys are cut from the same mould, so they differ by less than a semitone. */
const KEYS = { not: -0.7, very: 0, but: 0.6 };

export const knob = () => sound(detent);
export const keyDown = (name: keyof typeof KEYS) => sound(down, KEYS[name]);
export const keyUp = (name: keyof typeof KEYS) => sound(up, KEYS[name]);
export const glass = () => sound(tap);
export const knock = () => sound(knuckle);
export const fry = () => sound(burnout);
export const land = () => sound(landing);
