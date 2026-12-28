import { esc, clamp, fmtShownPrice } from './util.js';
import { candleStory, COLORS } from './chartkit.js';
import { withSymbol } from './currency.js';
import { tr } from './i18n.js';

const PRESET_LABEL = { 'Strong buyers': tr('Strong buyers', 'Acheteurs forts'), 'Strong sellers': tr('Strong sellers', 'Vendeurs forts'), 'Doji (indecision)': tr('Doji (indecision)', 'Doji (indécision)'), Hammer: tr('Hammer', 'Marteau'), 'Shooting star': tr('Shooting star', 'Étoile filante') };

const PRESETS = {
  'Strong buyers': { o: 21, c: 85, h: 88, l: 18 },
  'Strong sellers': { o: 85, c: 21, h: 88, l: 18 },
  'Doji (indecision)': { o: 50, c: 51, h: 80, l: 21 },
  Hammer: { o: 80, c: 88, h: 89, l: 34 },
  'Shooting star': { o: 34, c: 21, h: 89, l: 18 },
};

const CHALLENGES = [
  { id: 'red', t: tr('Make a falling (red) candle that lost at least 20%.', 'Faites une bougie baissière (rouge) qui perd au moins 20 %.'), ok: (v) => v.c < v.o && (v.o - v.c) / v.o >= 0.2 },
  { id: 'doji', t: tr('Make a doji: open and close almost equal, with long wicks.', 'Faites un doji : ouverture et clôture presque égales, avec de longues mèches.'), ok: (v) => Math.abs(v.c - v.o) <= 2 && v.h - Math.max(v.o, v.c) >= 10 && Math.min(v.o, v.c) - v.l >= 10 },
  { id: 'hammer', t: tr('Make a hammer: small body near the top, long lower wick.', 'Faites un marteau : petit corps en haut, longue mèche basse.'), ok: (v) => { const b = Math.abs(v.c - v.o), r = v.h - v.l; return r > 0 && b > 0 && b / r < 0.35 && Math.min(v.o, v.c) - v.l >= 2 * b && v.h - Math.max(v.o, v.c) <= b; } },
];

const SIZE = 377, MARGIN = 34, CENTER = 144 + 55, HALF_BODY = 34, REACH = 89 + 8, LINE = 13 + 2;
const Y0 = MARGIN, Y1 = SIZE - MARGIN;
const y = (p) => Y1 - (p / 100) * (Y1 - Y0);
const pFromY = (yy) => clamp(Math.round(((Y1 - yy) / (Y1 - Y0)) * 100), 1, 100);

export function mountCandleLab(el) {
  let v = { o: 34, c: 55, h: 89, l: 21 };
  const done = {};
  el.innerHTML = `
    <div class="lesson-candle">
      <div>
        <svg viewBox="0 0 ${SIZE} ${SIZE}" id="clSvg" aria-labelledby="clSvgT">
          <title id="clSvgT">${tr('Example candle. Each of the four handles is a slider you can drag or move with the arrow keys.', 'Bougie d’exemple. Chacune des quatre poignées est un curseur que vous pouvez faire glisser ou déplacer avec les flèches.')}</title>
          <g id="clGrid"></g>
          <g id="clCandle"></g>
          <g id="clHandles"></g>
        </svg>
        <p class="note">${tr('Drag the round handles, or Tab to one and use ↑ ↓ (Page Up/Down for big steps).', 'Faites glisser les poignées rondes, ou atteignez-en une avec Tab et utilisez ↑ ↓ (Page préc./suiv. pour de grands pas).')}</p>
      </div>
      <div>
        <div class="ohlc-table" id="clVals"></div>
        <div class="info" id="clStory" aria-live="polite"></div>
        <div class="chips" aria-label="${tr('Example candles', 'Bougies d’exemple')}">${Object.keys(PRESETS).map((k) => `<button type="button" class="chip" data-preset="${esc(k)}">${esc(PRESET_LABEL[k] || k)}</button>`).join('')}</div>
        <h3>${tr('Challenges', 'Défis')}</h3>
        <ul class="checks" id="clCh">${CHALLENGES.map((c) => `<li data-ch="${c.id}"><span class="ic muted" aria-hidden="true">○</span><div>${esc(c.t)}<span class="sr-only" data-state>${tr(' Not done yet.', ' Pas encore réussi.')}</span></div></li>`).join('')}</ul>
      </div>
    </div>`;
  const svg = el.querySelector('#clSvg');

  let g = '';
  for (const p of [0, 50, 100]) g += `<line x1="${MARGIN}" x2="${SIZE}" y1="${y(p)}" y2="${y(p)}" stroke="${COLORS.border}"/><text x="${MARGIN - 8}" y="${y(p) + 5}" fill="${COLORS.text}" font-size="13" text-anchor="end">${p}</text>`;
  svg.querySelector('#clGrid').innerHTML = g;

  const H = {
    h: { label: tr('High', 'Plus haut'), x: CENTER, desc: tr('Highest price reached', 'Prix le plus haut atteint') },
    o: { label: tr('Open', 'Ouverture'), x: CENTER - REACH, desc: tr('First price of the period', 'Premier prix de la période') },
    c: { label: tr('Close', 'Clôture'), x: CENTER + REACH, desc: tr('Last price of the period', 'Dernier prix de la période') },
    l: { label: tr('Low', 'Plus bas'), x: CENTER, desc: tr('Lowest price reached', 'Prix le plus bas atteint') },
  };
  svg.querySelector('#clHandles').innerHTML = Object.entries(H)
    .map(
      ([k, d]) => `<g class="handle" data-k="${k}" tabindex="0" role="slider" aria-label="${tr(`${d.label} price`, `Prix : ${d.label.toLowerCase()}`)}" aria-valuemin="1" aria-valuemax="100">
        <line class="lead" stroke="${COLORS.text}" stroke-dasharray="3 3"/>
        <circle class="hit" r="21"/><circle class="vis" r="8" fill="${COLORS.ema20}" stroke="${COLORS.bg}" stroke-width="2"/>
        <text class="lbl" font-size="13" font-weight="610" fill="${COLORS.strong}" text-anchor="middle"></text></g>`
    )
    .join('');

  function draw() {
    const up = v.c >= v.o;
    const col = up ? COLORS.up : COLORS.down;
    const top = Math.max(v.o, v.c), bot = Math.min(v.o, v.c);
    const bodyH = Math.max(2, y(bot) - y(top));
    svg.querySelector('#clCandle').innerHTML = `
      <line x1="${CENTER}" x2="${CENTER}" y1="${y(v.h)}" y2="${y(v.l)}" stroke="${col}" stroke-width="3" stroke-linecap="round"/>
      <rect x="${CENTER - HALF_BODY}" y="${y(top)}" width="${HALF_BODY * 2}" height="${bodyH}" rx="5" fill="${col}"/>
      ${v.h - top >= 5 ? `<text x="${CENTER + 8}" y="${(y(v.h) + y(top)) / 2 + 5}" fill="${COLORS.text}" font-size="13">${tr('upper wick', 'mèche haute')}</text>` : ''}
      ${bot - v.l >= 5 ? `<text x="${CENTER + 8}" y="${(y(bot) + y(v.l)) / 2 + 5}" fill="${COLORS.text}" font-size="13">${tr('lower wick', 'mèche basse')}</text>` : ''}
      ${bodyH >= 21 ? `<text x="${CENTER}" y="${y(top) + bodyH / 2 + 5}" fill="${COLORS.bg}" font-size="13" font-weight="610" text-anchor="middle">${tr('body', 'corps')}</text>` : ''}`;
    for (const [k, d] of Object.entries(H)) {
      const hEl = svg.querySelector(`.handle[data-k="${k}"]`);
      const hx = d.x, hy = y(v[k]);
      const lead = hEl.querySelector('.lead');
      const anchorX = k === 'o' ? CENTER - HALF_BODY : k === 'c' ? CENTER + HALF_BODY : CENTER;
      lead.setAttribute('x1', anchorX);
      lead.setAttribute('x2', hx);
      lead.setAttribute('y1', hy);
      lead.setAttribute('y2', hy);
      lead.style.display = k === 'h' || k === 'l' ? 'none' : '';
      hEl.querySelectorAll('circle').forEach((c) => {
        c.setAttribute('cx', hx);
        c.setAttribute('cy', hy);
      });
      const price = withSymbol(v[k]);
      const lines = k === 'h' || k === 'l' ? [`${d.label} ${price}`] : [d.label, price];
      const below = k === 'l' || k === (up ? 'c' : 'o');
      const firstLine = below ? hy + 21 : hy - LINE * lines.length;
      hEl.querySelector('.lbl').innerHTML = lines.map((line, i) => `<tspan x="${hx}" y="${firstLine + LINE * i}">${line}</tspan>`).join('');
      hEl.setAttribute('aria-valuenow', v[k]);
      hEl.setAttribute('aria-valuetext', price);
    }
    el.querySelector('#clVals').innerHTML = ['o', 'h', 'l', 'c']
      .map((k) => `<div><span class="muted">${H[k].label} · ${H[k].desc}</span><b>${withSymbol(v[k])}</b></div>`)
      .join('');
    const st = candleStory({ ...v, closed: true }, tr('in this period', 'sur cette période'), { price: fmtShownPrice });
    const body = Math.abs(v.c - v.o), range = v.h - v.l;
    el.querySelector('#clStory').innerHTML = `<p><b class="${up ? 'up' : 'down'}">${up ? tr('Green (rising) candle', 'Bougie verte (haussière)') : tr('Red (falling) candle', 'Bougie rouge (baissière)')}${tr(':', ' :')}</b> ${esc(st.head)}</p>
      <p>${esc(st.lines[1] || '')}</p>
      <p class="note">${tr(
        `Body ${withSymbol(body)} of a ${withSymbol(range)} total range (${range ? Math.round((body / range) * 100) : 0}%).`,
        `Corps de ${withSymbol(body)} sur une amplitude totale de ${withSymbol(range)} (${range ? Math.round((body / range) * 100) : 0} %).`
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
    const step = { ArrowUp: 1, ArrowRight: 1, ArrowDown: -1, ArrowLeft: -1, PageUp: 8, PageDown: -8 }[e.key];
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
