/** Narrows the groups on the page to what matches the search field. */
const field = document.querySelector<HTMLInputElement>('#find')!;
const found = document.querySelector<HTMLElement>('#found')!;
const intro = [...found.childNodes];
const groups = [...document.querySelectorAll<HTMLElement>('.group')].map((group) => ({
  group, items: [...group.querySelectorAll('li')].map((li) => ({ li, text: li.dataset.find ?? li.textContent! })),
}));

field.addEventListener('input', () => {
  const q = field.value.trim().toLowerCase();
  let count = 0;
  for (const { group, items } of groups) {
    let here = 0;
    for (const { li, text } of items) {
      const match = text.includes(q);
      li.hidden = !match;
      if (match) here++;
    }
    group.hidden = !here;
    count += here;
  }
  if (!q) found.replaceChildren(...intro);
  else found.textContent = count ? `${count} found` : `Nothing for “${field.value.trim()}”. The font leaves words it doesn’t know as plain text.`;
});
