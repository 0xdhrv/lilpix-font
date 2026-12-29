import { animate, createScope, onScroll, splitText, stagger, type AnimationParams, type Scope } from 'animejs';

// Motion for the pages. The CSS shows how everything ends, so without script, or
// with reduced motion, it is simply there. An observer always watches something
// its own animation doesn't move, and anything that leaves the scroll range has
// arrived: nothing can be left half faded.

type Targets = Iterable<HTMLElement>;
interface Range { enter?: string; leave?: string; sync?: number | true }

const $$ = (s: string, root: ParentNode = document) => [...root.querySelectorAll<HTMLElement>(s)];
const root = document.documentElement;

/** Fades things in one after another, as far as `watch` has been scrolled into view. */
function scrub(targets: Targets, watch: Element | null, params: AnimationParams, { enter = 'end start', leave = '85% end', sync = 0.9 }: Range = {}) {
  const list = [...targets];
  if (!list.length || !watch) return;
  return animate(list, { opacity: { from: 0, to: 1 }, duration: 500, ease: 'out(3)', ...params, autoplay: onScroll({ target: watch, enter, leave, sync }) });
}

/** Plays straight away, if the page has any of these. */
function play(targets: HTMLElement[], params: AnimationParams) {
  if (targets.length) animate(targets, { opacity: { from: 0, to: 1 }, ...params });
}

/** Scrubs a list written by script, starting over whenever it is rewritten. */
function live(list: HTMLElement | null, make: () => { revert(): unknown } | undefined) {
  if (!list) return;
  let playing = make();
  const watcher = new MutationObserver(() => { playing?.revert(); playing = make(); });
  watcher.observe(list, { childList: true });
  return () => watcher.disconnect();
}

/** What is on screen when the page opens. */
async function enter() {
  // Words split before the fonts are in would be set again halfway. Slow fonts don't hold the page.
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 500))]);
  const first = $$('.bench main > section:first-of-type > :not(.group), main.plain > :is(h1, .lead, .try, p:not(.end))');
  const title = first.find((el) => el.matches('h1:not(.feels)'));
  const rest = first.filter((el) => el !== title && !el.matches('.line, .try'));
  if (title) {
    const split = splitText(title, { words: true });
    animate(split.words, { opacity: { from: 0, to: 1 }, y: { from: '0.55em', to: '0em' }, duration: 760, ease: 'out(4)', delay: stagger(48), onComplete: () => { split.revert(); } });
  }
  play(rest, { y: { from: 18, to: 0 }, duration: 620, ease: 'out(4)', delay: stagger(70, { start: 200 }) });
  // The probe is touching the line, so the line only fades.
  play($$('.line'), { duration: 500, ease: 'out(2)', delay: 240 });
  play($$('.try'), { y: { from: 56, to: 0 }, scale: { from: 0.965, to: 1 }, duration: 900, ease: 'out(4)', delay: 180 });
  play($$('.swatches label'), { scale: { from: 0.6, to: 1 }, duration: 420, ease: 'out(3)', delay: stagger(40, { start: 520 }) });
  // Every animation above has set its start by now, so the CSS can let go.
  root.removeAttribute('data-enter');
}

/** The sections beside the meter. */
function bench(narrow: boolean) {
  // On a phone the meter covers the top half, so the text has to arrive sooner.
  const range = narrow ? { enter: 'end start', leave: '68% start' } : { enter: '78% start', leave: '22% start' };
  const lists = '.pairs, .topics, .wardrobe, .marked, .chain, .scroll, .group';
  for (const section of $$('.bench main > section:not(:first-of-type)')) {
    // The heading travels furthest, what follows less and less.
    scrub($$(`:scope > :not(${lists})`, section), section, { y: { from: stagger([64, 24]), to: 0 }, delay: stagger(90) }, range);
  }

  const list = narrow ? { leave: '92% end' } : {};
  for (const ul of $$('.pairs')) scrub($$('button', ul), ul, { x: { from: stagger([-36, -12]), to: 0 }, delay: stagger(110) }, list);
  for (const ul of $$('ul.topics')) scrub($$('li', ul), ul, { y: { from: 20, to: 0 }, scale: { from: 0.9, to: 1 }, duration: 360, delay: stagger(26, { from: 'center' }) }, list);
  for (const ul of $$('section:not(.long) > .wardrobe')) scrub($$('li', ul), ul, { y: { from: -34, to: 0 }, rotate: { from: stagger([-9, 9]), to: 0 }, delay: stagger(60) }, list);

  // How it works. The marks hang themselves under the words, and the sum is done from the last word back.
  const marked = document.querySelector<HTMLElement>('#marked'), chain = document.querySelector<HTMLElement>('#chain');
  const stop = [
    live(marked, () => scrub($$('small', marked!), marked, { y: { from: -14, to: 0 }, delay: stagger(90) }, { ...list, sync: true })),
    live(chain, () => scrub($$('li', chain!), chain, { x: { from: 40, to: 0 }, delay: stagger(260) }, { ...list, sync: true })),
  ];
  for (const table of $$('#faces .grid')) scrub($$('.cell > span', table), table, { scale: { from: 0.6, to: 1 }, duration: 320, delay: stagger(40) }, list);
  // Long enough to run off the screen, so each row arrives as its place does.
  for (const table of $$('table.topics')) scrub($$('tbody tr', table), table, { x: { from: 28, to: 0 }, delay: stagger(80) }, { leave: 'end end' });
  return () => stop.forEach((s) => s?.());
}

/** The long lists on Words and Costumes, a group at a time. */
function groups() {
  for (const group of $$('.group')) {
    const near = { enter: 'end start', leave: '72% start' };
    const robots = $$('.wardrobe > li', group);
    scrub($$(robots.length ? ':scope > h2' : ':scope > *', group), group, { y: { from: 32, to: 0 }, delay: stagger(110) }, near);
    // A row of robots lands together from the left, then the next row.
    scrub(robots, group, { y: { from: -30, to: 0 }, scale: { from: 0.86, to: 1 }, duration: 360, delay: stagger(50) }, { enter: 'end start', leave: '94% end' });
  }
}

/** In use: each setting arrives the way it would be written. */
function uses(narrow: boolean) {
  for (const section of $$('.uses > section')) scrub($$('h2', section), section, { y: { from: 32, to: 0 } }, { leave: '80% start' });
  const settle = { leave: '92% end' };
  for (const chat of $$('.chat')) {
    // Theirs come from the left and yours from the right.
    const far = narrow ? 24 : 64;
    scrub($$('.them', chat), chat, { x: { from: -far, to: 0 }, y: { from: 24, to: 0 }, delay: stagger(440) }, settle);
    scrub($$('.me', chat), chat, { x: { from: far, to: 0 }, y: { from: 24, to: 0 }, delay: stagger(440, { start: 220 }) }, settle);
  }
  for (const diary of $$('.diary')) {
    animate($$('.field', diary), {
      clipPath: { from: 'inset(-30% 100% -10% -2%)', to: 'inset(-30% -2% -10% -2%)' }, duration: 600, ease: 'inOut(2)', delay: stagger(380),
      autoplay: onScroll({ target: diary, enter: 'end start', leave: '85% end', sync: 0.9 }),
    });
  }
  for (const rows of $$('.uses .rows')) scrub($$('li', rows), rows, { x: { from: 32, to: 0 }, delay: stagger(130) }, settle);
}

function footer() {
  // Ends with the page: any later and the last scroll position would leave it half faded.
  scrub($$('body > footer > nav > a, body > footer > p'), document.querySelector('body > footer'), { y: { from: 24, to: 0 }, delay: stagger(70) }, { leave: 'end end' });
}

const media = { mediaQueries: { still: '(prefers-reduced-motion: reduce)', narrow: '(max-width: 860px)' } };
const moving = (build: (narrow: boolean) => void | (() => void)): Scope =>
  createScope(media).add((self) => { if (!self!.matches.still) return build(self!.matches.narrow!); });

if (root.hasAttribute('data-enter')) enter();
moving(bench);
moving(uses);
moving(footer);
const listed = moving(groups);
// Results are never waiting to be scrolled in.
document.querySelector('#find')?.addEventListener('input', () => listed.revert(), { once: true });
