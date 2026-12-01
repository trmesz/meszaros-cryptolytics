/* Thin wrapper around TradingView Lightweight Charts (vendored locally) + plain-English candle text. */

import * as LWC from '../../vendor/lightweight-charts/lightweight-charts.standalone.production.mjs';
import { fmtPrice, fmtPct, fmtNum, fmtTime, TF, isNum } from './util.js';
import { tr, LOCALE } from './i18n.js';

export { LWC };

export const COLORS = {
  up: '#34d399',
  down: '#f87171',
  ema20: '#9887ef',
  ema50: '#e76624',
  ema200: '#00a888',
  bb: '#8f88a8',
  text: '#a99fc2',
  grid: '#14101f',
  border: '#271f3b',
  bg: '#06050a',
};

const pad = (n) => String(n).padStart(2, '0');
const MONTHS = Array.from({ length: 12 }, (_, i) => new Intl.DateTimeFormat(LOCALE, { month: 'short' }).format(new Date(2020, i, 1)).replace('.', ''));

/** Axis labels in the viewer's local time zone (chart data is UTC seconds). */
function tickMark(time, type) {
  const d = new Date(time * 1000);
  switch (type) {
    case 0:
      return String(d.getFullYear());
    case 1:
      return MONTHS[d.getMonth()];
    case 2:
      return d.getDate() + ' ' + MONTHS[d.getMonth()];
    default:
      return pad(d.getHours()) + ':' + pad(d.getMinutes());
  }
}

function crossTime(time) {
  const d = new Date(time * 1000);
  return `${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()} ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

/** Price precision suited to the coin's price level. */
export function priceFormatFor(p) {
  let dec;
  if (!isNum(p) || p >= 100) dec = 2;
  else if (p >= 1) dec = 4;
  else dec = Math.min(10, Math.max(4, 3 - Math.floor(Math.log10(p))));
  const nf = new Intl.NumberFormat('en-US', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  // Custom formatter so the price axis shows thousands separators (60,545.77).
  return { type: 'custom', precision: dec, minMove: 1 / 10 ** dec, formatter: (v) => nf.format(v) };
}

export function makeChart(el, extra = {}) {
  const base = {
    autoSize: true,
    layout: {
      background: { type: LWC.ColorType.Solid, color: COLORS.bg },
      textColor: COLORS.text,
      fontFamily: 'Archivo, ui-sans-serif, system-ui, -apple-system, "Segoe UI", sans-serif',
      fontSize: 11,
      attributionLogo: true,
      panes: { separatorColor: COLORS.border, separatorHoverColor: '#3b2f5c', enableResize: true },
    },
    grid: { vertLines: { color: COLORS.grid }, horzLines: { color: COLORS.grid } },
    rightPriceScale: { borderColor: COLORS.border },
    timeScale: { borderColor: COLORS.border, timeVisible: true, secondsVisible: false, tickMarkFormatter: tickMark, rightOffset: 4 },
    crosshair: {
      mode: LWC.CrosshairMode.Normal,
      vertLine: { color: '#6d5aa8', labelBackgroundColor: '#3b2f5c' },
      horzLine: { color: '#6d5aa8', labelBackgroundColor: '#3b2f5c' },
    },
    localization: { timeFormatter: crossTime, locale: LOCALE },
    handleScale: { axisPressedMouseMove: true, mouseWheel: true, pinch: true },
    handleScroll: { mouseWheel: true, pressedMouseMove: true, horzTouchDrag: true, vertTouchDrag: false },
  };
  return LWC.createChart(el, merge(base, extra));
}

function merge(a, b) {
  const o = { ...a };
  for (const k of Object.keys(b)) {
    o[k] = b[k] && typeof b[k] === 'object' && !Array.isArray(b[k]) && a[k] && typeof a[k] === 'object' ? merge(a[k], b[k]) : b[k];
  }
  return o;
}

export const toSec = (ms) => Math.floor(ms / 1000);

/** Map an indicator array (aligned to candles) to LWC line data, skipping nulls. */
export function lineData(k, arr) {
  const out = [];
  for (let i = 0; i < k.length; i++) if (arr[i] != null) out.push({ time: toSec(k[i].t), value: arr[i] });
  return out;
}

export function candleData(k) {
  return k.map((x) => ({ time: toSec(x.t), open: x.o, high: x.h, low: x.l, close: x.c }));
}

export function volumeData(k) {
  return k.map((x) => ({ time: toSec(x.t), value: x.v, color: x.c >= x.o ? 'rgba(52,211,153,.35)' : 'rgba(248,113,113,.35)' }));
}

/* ---------------- plain-English candle description ---------------- */

/**
 * @param {{o,h,l,c,v?,qv?,t?,ct?,closed?}} k candle
 * @param {string} tf timeframe key, or a free phrase like "in this period"
 * @param {{avgVol?:number, base?:string}} ctx
 */
export function candleStory(k, tf, ctx = {}) {
  const the = TF[tf] ? TF[tf].the : tf || tr('in this period', 'sur cette période');
  const chg = k.o ? ((k.c - k.o) / k.o) * 100 : 0;
  const range = k.h - k.l;
  const body = Math.abs(k.c - k.o);
  const upper = k.h - Math.max(k.o, k.c);
  const lower = Math.min(k.o, k.c) - k.l;
  const rangePct = k.l ? (range / k.l) * 100 : 0;
  const rising = k.c > k.o,
    falling = k.c < k.o;

  let head;
  const pct = fmtPct(Math.abs(chg), Math.abs(chg) < 0.1 ? 3 : 1, false);
  if (Math.abs(chg) < 0.005) head = tr(`Price barely moved ${the} (${fmtPct(chg, 2)}).`, `Le prix a à peine bougé ${the} (${fmtPct(chg, 2)}).`);
  else head = rising ? tr(`Price rose ${pct} ${the}.`, `Le prix a monté de ${pct} ${the}.`) : tr(`Price fell ${pct} ${the}.`, `Le prix a baissé de ${pct} ${the}.`);

  const lines = [];
  const live = k.closed === false;
  const sw = fmtPct(rangePct, 1, false);
  lines.push(
    tr(
      `It opened at ${fmtPrice(k.o)} and ${live ? 'is currently at' : 'closed at'} ${fmtPrice(k.c)}. Along the way it reached a high of ${fmtPrice(k.h)} and a low of ${fmtPrice(k.l)} (a ${sw} swing).`,
      `Il a ouvert à ${fmtPrice(k.o)} et ${live ? 'est actuellement à' : 'a clôturé à'} ${fmtPrice(k.c)}. Entre-temps, il a atteint un plus haut de ${fmtPrice(k.h)} et un plus bas de ${fmtPrice(k.l)} (une amplitude de ${sw}).`
    )
  );

  let pattern = '';
  if (range <= 0) pattern = tr('No movement at all in this candle.', 'Aucun mouvement dans cette bougie.');
  else if (body / range < 0.1)
    pattern = tr(
      'Open and close are almost the same (a “doji”): buyers and sellers were evenly matched, showing indecision.',
      'L’ouverture et la clôture sont presque identiques (un « doji ») : acheteurs et vendeurs se sont équilibrés, signe d’indécision.'
    );
  else if (lower >= 2 * body && upper <= Math.max(body, range * 0.15))
    pattern = tr(
      `Long lower wick: sellers pushed price down to ${fmtPrice(k.l)}, but buyers pushed it back up before the ${live ? 'end' : 'close'}.`,
      `Longue mèche basse : les vendeurs ont poussé le prix jusqu’à ${fmtPrice(k.l)}, mais les acheteurs l’ont fait remonter avant ${live ? 'la fin' : 'la clôture'}.`
    );
  else if (upper >= 2 * body && lower <= Math.max(body, range * 0.15))
    pattern = tr(
      `Long upper wick: buyers pushed price up to ${fmtPrice(k.h)}, but sellers pushed it back down.`,
      `Longue mèche haute : les acheteurs ont poussé le prix jusqu’à ${fmtPrice(k.h)}, mais les vendeurs l’ont fait redescendre.`
    );
  else if (body / range > 0.8)
    pattern = rising
      ? tr('Big body, small wicks: buyers were in control almost the whole time.', 'Grand corps, petites mèches : les acheteurs ont dominé presque tout le temps.')
      : tr('Big body, small wicks: sellers were in control almost the whole time.', 'Grand corps, petites mèches : les vendeurs ont dominé presque tout le temps.');
  else if (rising) pattern = tr('Buyers won this candle overall, with some back-and-forth.', 'Les acheteurs ont globalement gagné cette bougie, avec quelques allers-retours.');
  else if (falling) pattern = tr('Sellers won this candle overall, with some back-and-forth.', 'Les vendeurs ont globalement gagné cette bougie, avec quelques allers-retours.');
  if (pattern) lines.push(pattern);

  if (isNum(ctx.avgVol) && ctx.avgVol > 0 && isNum(k.v)) {
    const r = k.v / ctx.avgVol;
    if (r >= 1.8)
      lines.push(tr(`Volume was ${fmtNum(r, 1)}× the recent average: lots of trading, so this move had many participants.`, `Le volume était ${fmtNum(r, 1)}× la moyenne récente : beaucoup d’échanges, ce mouvement a donc impliqué de nombreux participants.`));
    else if (r <= 0.5)
      lines.push(tr(`Volume was low (${fmtNum(r, 1)}× the recent average): few people traded, so treat this move with less weight.`, `Le volume était faible (${fmtNum(r, 1)}× la moyenne récente) : peu de personnes ont échangé, accordez donc moins de poids à ce mouvement.`));
  }
  if (live && k.ct) lines.push(tr(`This candle is still forming and can change until ${fmtTime(k.ct + 1)}.`, `Cette bougie est encore en formation et peut changer jusqu’à ${fmtTime(k.ct + 1)}.`));  return { head, lines, chg, rising, falling };
}
