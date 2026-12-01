/* Interactive "How to read a candle": drag (or use arrow keys on) Open, Close, High, Low. */

import { esc, clamp } from './util.js';
import { candleStory, COLORS } from './chartkit.js';
import { tr, FR } from './i18n.js';

const $n = (n) => (FR ? `${n}\u00a0$` : `$${n}`); // whole-dollar amounts in the lesson
const PRESET_LABEL = { 'Strong buyers': tr('Strong buyers', 'Acheteurs forts'), 'Strong sellers': tr('Strong sellers', 'Vendeurs forts'), 'Doji (indecision)': tr('Doji (indecision)', 'Doji (indécision)'), Hammer: tr('Hammer', 'Marteau'), 'Shooting star': tr('Shooting star', 'Étoile filante') };

const PRESETS = {
  'Strong buyers': { o: 30, c: 78, h: 82, l: 27 },
  'Strong sellers': { o: 76, c: 28, h: 79, l: 24 },
  'Doji (indecision)': { o: 52, c: 53, h: 75, l: 30 },
  Hammer: { o: 66, c: 72, h: 74, l: 30 },
  'Shooting star': { o: 38, c: 33, h: 80, l: 31 },
};

const CHALLENGES = [
  { id: 'red', t: tr('Make a falling (red) candle that lost at least 20%.', 'Faites une bougie baissière (rouge) qui perd au moins 20 %.'), ok: (v) => v.c < v.o && (v.o - v.c) / v.o >= 0.2 },
  { id: 'doji', t: tr('Make a doji: open and close almost equal, with long wicks.', 'Faites un doji : ouverture et clôture presque égales, avec de longues mèches.'), ok: (v) => Math.abs(v.c - v.o) <= 2 && v.h - Math.max(v.o, v.c) >= 10 && Math.min(v.o, v.c) - v.l >= 10 },
  { id: 'hammer', t: tr('Make a hammer: small body near the top, long lower wick.', 'Faites un marteau : petit corps en haut, longue mèche basse.'), ok: (v) => { const b = Math.abs(v.c - v.o), r = v.h - v.l; return r > 0 && b > 0 && b / r < 0.35 && Math.min(v.o, v.c) - v.l >= 2 * b && v.h - Math.max(v.o, v.c) <= b; } },
];

const Y0 = 24, Y1 = 316; // svg y for price 100 and 0
const y = (p) => Y1 - (p / 100) * (Y1 - Y0);
const pFromY = (yy) => clamp(Math.round(((Y1 - yy) / (Y1 - Y0)) * 100), 1, 100);

export function mountCandleLab(el) {
  let v = { o: 40, c: 68, h: 80, l: 30 };
  const done = {};
  el.innerHTML = `
    <div class="lesson-candle">
      <div>
        <svg viewBox="0 0 320 340" id="clSvg" aria-labelledby="clSvgT">
          <title id="clSvgT">${tr('Example candle. Each of the four handles is a slider you can drag or move with the arrow keys.', 'Bougie d’exemple. Chacune des quatre poignées est un curseur que vous pouvez faire glisser ou déplacer avec les flèches.')}</title>
          <g id="clGrid"></g>
          <g id="clCandle"></g>
          <g id="clHandles"></g>
        </svg>
        <p class="note" style="text-align:center">${tr('Drag the round handles, or Tab to one and use ↑ ↓ (Page Up/Down for big steps).', 'Faites glisser les poignées rondes, ou atteignez-en une avec Tab et utilisez ↑ ↓ (Page préc./suiv. pour de grands pas).')}</p>
      </div>
      <div>
        <div class="ohlc-table" id="clVals"></div>
        <div class="info" id="clStory" aria-live="polite" style="margin-top:12px"></div>
        <div class="chips" aria-label="${tr('Example candles', 'Bougies d’exemple')}">${Object.keys(PRESETS).map((k) => `<button type="button" class="chip" data-preset="${esc(k)}">${esc(PRESET_LABEL[k] || k)}</button>`).join('')}</div>
        <h3>${tr('Challenges', 'Défis')}</h3>
        <ul class="checks" id="clCh">${CHALLENGES.map((c) => `<li data-ch="${c.id}"><span class="ic muted" aria-hidden="true">○</span><div>${esc(c.t)}<span class="sr-only" data-state>${tr(' Not done yet.', ' Pas encore réussi.')}</span></div></li>`).join('')}</ul>
      </div>
    </div>`;
  const svg = el.querySelector('#clSvg');

  // grid
  let g = '';
  for (let p = 0; p <= 100; p += 20) g += `<line x1="40" x2="310" y1="${y(p)}" y2="${y(p)}" stroke="#1d1730"/><text x="34" y="${y(p) + 4}" fill="#a99fc2" font-size="11" text-anchor="end">${$n(p)}</text>`;
  svg.querySelector('#clGrid').innerHTML = g;

  const H = {
    h: { label: tr('High', 'Plus haut'), x: 165, desc: tr('Highest price reached', 'Prix le plus haut atteint') },
    o: { label: tr('Open', 'Ouverture'), x: 90, desc: tr('First price of the period', 'Premier prix de la période') },
    c: { label: tr('Close', 'Clôture'), x: 240, desc: tr('Last price of the period', 'Dernier prix de la période') },
    l: { label: tr('Low', 'Plus bas'), x: 165, desc: tr('Lowest price reached', 'Prix le plus bas atteint') },
  };
  svg.querySelector('#clHandles').innerHTML = Object.entries(H)
    .map(
      ([k, d]) => `<g class="handle" data-k="${k}" tabindex="0" role="slider" aria-label="${tr(`${d.label} price`, `Prix : ${d.label.toLowerCase()}`)}" aria-valuemin="1" aria-valuemax="100">
        <line class="lead" stroke="#6d5aa8" stroke-dasharray="3 3"/>
        <circle class="hit" r="22"/><circle class="vis" r="10" fill="#b69cff" stroke="#06050a" stroke-width="2"/>
        <text class="lbl" font-size="12" font-weight="700" fill="#ece9f5"></text></g>`
    )
    .join('');

  function draw() {
    const up = v.c >= v.o;
    const col = up ? COLORS.up : COLORS.down;
    const top = Math.max(v.o, v.c), bot = Math.min(v.o, v.c);
    const bodyH = Math.max(2, y(bot) - y(top));
    svg.querySelector('#clCandle').innerHTML = `
      <line x1="165" x2="165" y1="${y(v.h)}" y2="${y(v.l)}" stroke="${col}" stroke-width="4" stroke-linecap="round"/>
      <rect x="135" y="${y(top)}" width="60" height="${bodyH}" rx="4" fill="${col}"/>
      ${v.h - top >= 6 ? `<text x="176" y="${(y(v.h) + y(top)) / 2 + 4}" fill="#a99fc2" font-size="11">upper wick</text>` : ''}
      ${bot - v.l >= 6 ? `<text x="176" y="${(y(bot) + y(v.l)) / 2 + 4}" fill="#a99fc2" font-size="11">lower wick</text>` : ''}
      ${bodyH >= 22 ? `<text x="165" y="${y(top) + bodyH / 2 + 4}" fill="#06050a" font-size="12" font-weight="700" text-anchor="middle">body</text>` : ''}`;
    for (const [k, d] of Object.entries(H)) {
      const hEl = svg.querySelector(`.handle[data-k="${k}"]`);
      const hx = d.x, hy = y(v[k]);
      const lead = hEl.querySelector('.lead');
      const anchorX = k === 'o' ? 135 : k === 'c' ? 195 : 165;
      lead.setAttribute('x1', anchorX);
      lead.setAttribute('x2', hx);
      lead.setAttribute('y1', hy);
      lead.setAttribute('y2', hy);
      lead.style.display = k === 'h' || k === 'l' ? 'none' : '';
      hEl.querySelectorAll('circle').forEach((c) => {
        c.setAttribute('cx', hx);
        c.setAttribute('cy', hy);
      });
      const t = hEl.querySelector('.lbl');
      const lx = k === 'o' ? hx - 16 : k === 'c' ? hx + 16 : hx + 16;
      t.setAttribute('x', k === 'o' ? hx - 16 : lx);
      t.setAttribute('y', k === 'h' ? hy - 14 : k === 'l' ? hy + 24 : hy + 4);
      t.setAttribute('text-anchor', k === 'o' ? 'end' : k === 'h' || k === 'l' ? 'middle' : 'start');
      if (k === 'h' || k === 'l') t.setAttribute('x', hx);
      t.textContent = `${d.label} ${$n(v[k])}`;
      hEl.setAttribute('aria-valuenow', v[k]);
      hEl.setAttribute('aria-valuetext', $n(v[k]));
    }
    el.querySelector('#clVals').innerHTML = ['o', 'h', 'l', 'c']
      .map((k) => `<div><span class="muted" style="font-size:12px">${H[k].label} · ${H[k].desc}</span><b>$${v[k]}</b></div>`)
      .join('');
    const st = candleStory({ ...v, closed: true }, tr('in this period', 'sur cette période'));
    const body = Math.abs(v.c - v.o), range = v.h - v.l;
    el.querySelector('#clStory').innerHTML = `<p style="margin:0 0 6px"><b class="${up ? 'up' : 'down'}">${up ? tr('Green (rising) candle', 'Bougie verte (haussière)') : tr('Red (falling) candle', 'Bougie rouge (baissière)')}${tr(':', ' :')}</b> ${esc(st.head)}</p>
      <p style="margin:0 0 6px">${esc(st.lines[1] || '')}</p>
      <p class="note" style="margin:0">${tr(
        `Body ${$n(body)} of a ${$n(range)} total range (${range ? Math.round((body / range) * 100) : 0}%).`,
        `Corps de ${$n(body)} sur une amplitude totale de ${$n(range)} (${range ? Math.round((body / range) * 100) : 0} %).`
      )} ${
        up
          ? tr('Close above open, so the body is green.', 'Clôture au-dessus de l’ouverture : le corps est vert.')
          : v.c === v.o
          ? tr('Close equals open.', 'Clôture égale à l’ouverture.')
          : tr('Close below open, so the body is red.', 'Clôture sous l’ouverture : le corps est rouge.')
      }</p>`;
    for (const c of CHALLENGES) {
      if (!done[c.id] && c.ok(v)) done[c.id] = true;
      const li = el.querySelector(`[data-ch="${c.id}"]`);
      li.querySelector('.ic').textContent = done[c.id] ? '✓' : '○';
      li.querySelector('.ic').className = 'ic ' + (done[c.id] ? 'up' : 'muted');
      li.querySelector('[data-state]').textContent = done[c.id] ? tr(' Done!', ' Réussi !') : tr(' Not done yet.', ' Pas encore réussi.');
    }
  }

  function set(k, p) {
    p = clamp(Math.round(p), 1, 100);
    v[k] = p;
    if (k === 'o' || k === 'c') {
      v.h = Math.max(v.h, v.o, v.c);
      v.l = Math.min(v.l, v.o, v.c);
    } else if (k === 'h') v.h = Math.max(p, v.o, v.c);
    else if (k === 'l') v.l = Math.min(p, v.o, v.c);
    draw();
  }

  // pointer dragging
  let drag = null;
  const toSvgY = (e) => {
    const pt = svg.createSVGPoint();
    pt.x = e.clientX;
    pt.y = e.clientY;
    return pt.matrixTransform(svg.getScreenCTM().inverse()).y;
  };
  svg.addEventListener('pointerdown', (e) => {
    const hEl = e.target.closest('.handle');
    if (!hEl) return;
    e.preventDefault();
    drag = hEl.dataset.k;
    hEl.classList.add('drag');
    hEl.focus();
    svg.setPointerCapture(e.pointerId);
  });
  svg.addEventListener('pointermove', (e) => {
    if (drag) set(drag, pFromY(toSvgY(e)));
  });
  const end = () => {
    if (!drag) return;
    svg.querySelector(`.handle[data-k="${drag}"]`).classList.remove('drag');
    drag = null;
  };
  svg.addEventListener('pointerup', end);
  svg.addEventListener('pointercancel', end);
  svg.addEventListener('keydown', (e) => {
    const hEl = e.target.closest('.handle');
    if (!hEl) return;
    const k = hEl.dataset.k;
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 10, PageDown: -10 }[e.key];
    if (step) set(k, v[k] + step);
    else if (e.key === 'Home') set(k, 1);
    else if (e.key === 'End') set(k, 100);
    else return;
    e.preventDefault();
  });
  el.querySelectorAll('[data-preset]').forEach((b) =>
    b.addEventListener('click', () => {
      v = { ...PRESETS[b.dataset.preset] };
      draw();
    })
  );
  draw();
}
