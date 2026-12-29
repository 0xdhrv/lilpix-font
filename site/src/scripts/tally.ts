import type { Heard, Reading } from './reader';

const signed = (n: number) => (n > 0 ? `+${n}` : n < 0 ? `−${-n}` : '0');
const cell = (n: number) => {
  const td = document.createElement('td');
  td.textContent = signed(n);
  if (n) td.className = n > 0 ? 'up' : 'down';
  return td;
};

document.addEventListener('reading', (e) => {
  const reading = (e as CustomEvent<Reading>).detail;
  const rows: HTMLTableRowElement[] = [];
  let why: string[] = [];
  const add = (h: Heard, note: string, scores: boolean) => {
    const tr = document.createElement('tr'), th = document.createElement('th');
    th.scope = 'row';
    th.append(h.word);
    if (note) {
      const small = document.createElement('span');
      small.className = 'why'; small.textContent = note;
      th.append(small);
    }
    if (scores) tr.append(th, cell(h.v), cell(h.a), cell(h.d));
    else { th.colSpan = 4; tr.append(th); }
    rows.push(tr);
  };
  for (const h of reading.heard) {
    if (h.kind === 'not' || h.kind === 'very') { if (!why.includes(h.word)) why.push(h.word); }
    else if (h.kind === 'but') { why = []; add(h, 'everything after it counts double', false); }
    else if (h.kind === 'mark') {
      if (h.word === '!') add(h, '', true);
      why = [];
    } else {
      const notes = [why.length ? `after “${why.join(' ')}”` : '', h.topic ? `about ${h.topic}` : '', h.costume ? 'has an outfit' : ''];
      add(h, notes.filter(Boolean).join(', '), true);
      why = [];
    }
  }
  if (!rows.length) {
    const tr = document.createElement('tr'), td = document.createElement('td');
    td.colSpan = 4; td.textContent = 'No words it knows yet.';
    tr.append(td); rows.push(tr);
  }
  document.querySelector('#tally')!.replaceChildren(...rows);
  for (const k of ['mood', 'energy', 'control'] as const) document.querySelector(`#${k}`)!.textContent = signed(reading[k]);
});
