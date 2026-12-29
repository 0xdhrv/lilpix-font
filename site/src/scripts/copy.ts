import { cue } from './sound';

const button = document.querySelector<HTMLButtonElement>('#copy');
let back = 0;
button?.addEventListener('click', async () => {
  const code = document.querySelector('#css')!;
  try { await navigator.clipboard.writeText(code.textContent!); button.textContent = 'Copied'; cue('success'); }
  // Not allowed here: the code is selected instead, ready to be copied by hand.
  catch { getSelection()?.selectAllChildren(code); button.textContent = 'Selected'; cue('warning'); }
  clearTimeout(back);
  back = window.setTimeout(() => (button.textContent = 'Copy CSS'), 1800);
});
