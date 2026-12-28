export const skeleton = (shapes, label = '') =>
  `<div class="skeleton">${label ? `<span class="sr-only">${label}</span>` : ''}${shapes
    .split(' ')
    .map((shape) => `<i class="${shape}"></i>`)
    .join('')}</div>`;

const ARRIVAL = { duration: 233, easing: 'cubic-bezier(0.34, 0, 0.21, 1)' };
const elements = (nodes) => [...nodes].filter((node) => node.nodeType === Node.ELEMENT_NODE);
const waits = (el) => el.matches('.skeleton') || !!el.querySelector('.skeleton');
const alreadyShown = (el) => el.matches('h2, .k, .cl > li');
const contents = (el) => (el.matches('.card, .stat, .grid') ? [...el.children].flatMap(contents) : [el]);

function handOff(records) {
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (const { removedNodes, addedNodes } of records) {
    if (!elements(removedNodes).some(waits)) continue;
    elements(addedNodes)
      .flatMap(contents)
      .filter((el) => !alreadyShown(el) && !waits(el))
      .forEach((el) => el.animate({ opacity: [0, 1] }, ARRIVAL));
  }
}

new MutationObserver(handOff).observe(document.body, { childList: true, subtree: true });
