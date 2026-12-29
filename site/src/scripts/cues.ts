/** Gives the page's own controls their sounds. The meter's parts are heard from bench.ts.
    Links stay quiet: the next page is here before a sound could end. */
import { cue } from './sound';

document.addEventListener('input', (e) => {
  if (!(e.target as Element).matches('input:is([type="search"], .field)')) return;
  // Taking a letter back sounds a little lower than putting one down.
  cue('type', (e as InputEvent).inputType?.startsWith('delete') ? -1.5 : 0);
});
document.addEventListener('change', (e) => {
  if ((e.target as Element).matches('input[type="radio"]')) cue('select');
});
document.addEventListener('click', (e) => {
  const el = e.target as Element;
  if (el.closest('a[download], #another')) cue('tap');
  // A topic turns the knob, which is heard already.
  else if (el.closest('[data-line]:not([data-topic])')) cue('select');
});
document.querySelector('#menu')!.addEventListener('toggle', (e) => {
  if (document.visibilityState === 'visible') cue((e as ToggleEvent).newState === 'open' ? 'open' : 'close');
});
