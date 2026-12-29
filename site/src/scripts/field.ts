const ruler = document.createElement('canvas').getContext('2d')!;

/** Fields hold one line, so the text shrinks before it runs out of room.
    Returns where the text ends, in pixels from the field's left edge. */
export function fitField(input: HTMLInputElement, largest: number, smallest = 19) {
  ruler.font = '100px "Lilpix Feels"';
  const wide = ruler.measureText(input.value).width / 100;
  const size = Math.max(smallest, Math.min(largest, (input.clientWidth - 6) / wide));
  input.style.fontSize = `${size}px`;
  return Math.min(wide * size, input.clientWidth);
}

/** Robots with .looks follow the pointer, through the font's own gaze axes. */
export function followPointer() {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  let queued = false;
  addEventListener('pointermove', (e) => {
    if (queued || e.pointerType !== 'mouse') return;
    queued = true;
    requestAnimationFrame(() => {
      queued = false;
      for (const el of document.querySelectorAll<HTMLElement>('.looks')) {
        const box = el.getBoundingClientRect();
        if (box.bottom < 0 || box.top > innerHeight) continue;
        const near = (d: number) => Math.round(Math.max(-1, Math.min(1, d / 320)) * 100);
        el.style.setProperty('--gaze-x', `${near(e.clientX - box.left - 30)}`);
        el.style.setProperty('--gaze-y', `${near(box.top + box.height / 2 - e.clientY)}`);
      }
    });
  }, { passive: true });
}
