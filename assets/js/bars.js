import { clamp } from './util.js';

export function bindBars({ wrap, svg, tip, left = 0, right = 0, describe, announce }) {
  const bars = [...svg.querySelectorAll('.bar')];
  const last = bars.length - 1;
  let selected = -1;

  const mark = (i) => bars.forEach((bar, n) => bar.classList.toggle('sel', n === i));
  const show = (i, spoken) => {
    selected = i;
    mark(i);
    tip.innerHTML = describe(i);
    tip.hidden = false;
    const bar = bars[i].getBoundingClientRect(),
      box = wrap.getBoundingClientRect();
    tip.style.left = clamp(bar.left - box.left + (bar.width - tip.offsetWidth) / 2, 0, box.width - tip.offsetWidth) + 'px';
    tip.style.top = Math.max(0, bar.top - box.top - tip.offsetHeight - 8) + 'px';
    if (spoken) announce(tip.textContent);
  };
  const hide = () => {
    tip.hidden = true;
    mark(-1);
  };
  const indexAt = (clientX) => {
    const box = svg.getBoundingClientRect(),
      width = svg.viewBox.baseVal.width;
    const x = ((clientX - box.left) / box.width) * width;
    return clamp(Math.floor(((x - left) / (width - left - right)) * bars.length), 0, last);
  };

  svg.addEventListener('pointermove', (e) => show(indexAt(e.clientX)));
  svg.addEventListener('pointerdown', (e) => show(indexAt(e.clientX), true));
  svg.addEventListener('pointerleave', () => document.activeElement !== svg && hide());
  svg.addEventListener('blur', hide);
  svg.addEventListener('focus', () => show(selected < 0 ? last : selected, true));
  svg.addEventListener('keydown', (e) => {
    const from = selected < 0 ? last : selected;
    const to = { ArrowLeft: from - 1, ArrowRight: from + 1, Home: 0, End: last }[e.key];
    if (to === undefined) return;
    e.preventDefault();
    show(clamp(to, 0, last), true);
  });
}

export function onWidth(el, draw) {
  let width = 0;
  const observer = new ResizeObserver(() => {
    if (!el.clientWidth || Math.abs(el.clientWidth - width) < 5) return;
    width = el.clientWidth;
    draw(width);
  });
  observer.observe(el);
  return observer;
}
