import { LOCALE, FR, tr } from './i18n.js';
import { currency, inWords, toShown, withSymbol } from './currency.js';

export const $ = (s, r = document) => r.querySelector(s);
export const $$ = (s, r = document) => [...r.querySelectorAll(s)];

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const isNum = (n) => typeof n === 'number' && Number.isFinite(n);
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v));

export function fmtShownPrice(n) {
  if (!isNum(n)) return '—';
  const a = Math.abs(n);
  if (a === 0) return '0';
  if (a >= 1000 && !currency.decimals) return n.toLocaleString(LOCALE, { maximumFractionDigits: 0 });
  if (a >= 100) return n.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  if (a >= 1) return n.toLocaleString(LOCALE, { minimumFractionDigits: 2, maximumFractionDigits: 4 });
  return n.toLocaleString(LOCALE, { maximumSignificantDigits: 4 });
}

export const fmtPrice = (n) => (isNum(n) ? fmtShownPrice(toShown(n)) : '—');

export function fmtNum(n, d = 2) {
  if (!isNum(n)) return '—';
  return n.toLocaleString(LOCALE, { maximumFractionDigits: d, minimumFractionDigits: 0 });
}

export function fmtShown(n, d = currency.decimals) {
  if (!isNum(n)) return '—';
  return withSymbol(Math.abs(n).toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d }), n < 0 ? '−' : '');
}

export const fmtUsd = (n, d = currency.decimals) => (isNum(n) ? fmtShown(toShown(n), d) : '—');

export function fmtBig(usdValue) {
  if (!isNum(usdValue)) return { short: '—', words: '' };
  const n = toShown(usdValue),
    a = Math.abs(n);
  const units = FR
    ? [[1e12, '\u00a0Bn', 'billions'], [1e9, '\u00a0Md', 'milliards'], [1e6, '\u00a0M', 'millions'], [1e3, '\u00a0k', 'milliers']]
    : [[1e12, 'T', 'trillion'], [1e9, 'B', 'billion'], [1e6, 'M', 'million'], [1e3, 'K', 'thousand']];
  for (const [v, s, w] of units) {
    if (a >= v) {
      const x = (n / v).toLocaleString(LOCALE, { maximumFractionDigits: 2 });
      return { short: withSymbol(x + s), words: inWords(x, w) };
    }
  }
  return { short: fmtShown(n), words: fmtShown(n) };
}

export function fmtPct(n, d = 2, sign = true) {
  if (!isNum(n)) return '—';
  const s = Math.abs(n).toLocaleString(LOCALE, { minimumFractionDigits: d, maximumFractionDigits: d });
  const pc = FR ? ' %' : '%';
  if (!sign) return (n < 0 ? '−' : '') + s + pc;
  return (n > 0 ? '+' : n < 0 ? '−' : '') + s + pc;
}

export const usd = (n) => (isNum(n) ? withSymbol(fmtPrice(n)) : '—');

export function chgHtml(n, d = 2) {
  if (!isNum(n)) return '<span>—</span>';
  const c = n > 0 ? 'up' : n < 0 ? 'down' : 'flat';
  const arrow = n > 0 ? '▲' : n < 0 ? '▼' : '■';
  return `<span class="${c}"><span aria-hidden="true">${arrow} </span>${fmtPct(n, d)}</span>`;
}

export const cls = (n) => (n > 0 ? 'up' : n < 0 ? 'down' : 'flat');

export const fmtTime = (ts) => new Date(ts).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit', second: '2-digit' });
export const fmtDate = (ts) => new Date(ts).toLocaleDateString(LOCALE, { year: 'numeric', month: 'short', day: 'numeric' });
export const fmtDateTime = (ts) =>
  new Date(ts).toLocaleString(LOCALE, { year: 'numeric', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });

export function ago(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 10) return tr('just now', 'à l’instant');
  if (s < 60) return tr(s + ' s ago', 'il y a ' + s + ' s');
  const m = Math.round(s / 60);
  if (m < 60) return tr(m + ' min ago', 'il y a ' + m + ' min');
  const h = Math.round(m / 60);
  if (h < 48) return tr(h + ' h ago', 'il y a ' + h + ' h');
  return tr(Math.round(h / 24) + ' days ago', 'il y a ' + Math.round(h / 24) + ' jours');
}

export const TF = {
  '15m': { ms: 15 * 60e3, label: tr('15 minutes', '15 minutes'), the: tr('in these 15 minutes', 'sur ces 15 minutes'), per: tr('15-minute', '15 minutes') },
  '1h': { ms: 60 * 60e3, label: tr('1 hour', '1 heure'), the: tr('in this hour', 'sur cette heure'), per: tr('1-hour', '1 heure') },
  '4h': { ms: 4 * 60 * 60e3, label: tr('4 hours', '4 heures'), the: tr('in these 4 hours', 'sur ces 4 heures'), per: tr('4-hour', '4 heures') },
  '1d': { ms: 24 * 60 * 60e3, label: tr('1 day', '1 jour'), the: tr('on this day', 'sur cette journée'), per: tr('daily', 'journalières') },
  '1w': { ms: 7 * 24 * 60 * 60e3, label: tr('1 week', '1 semaine'), the: tr('in this week', 'sur cette semaine'), per: tr('weekly', 'hebdomadaires') },
};export const TF_LIST = Object.keys(TF);

export { store } from './store.js';

export const todayKey = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

export function debounce(fn, ms = 250) {
  let t;
  return (...a) => {
    clearTimeout(t);
    t = setTimeout(() => fn(...a), ms);
  };
}

export function h(html) {
  const t = document.createElement('template');
  t.innerHTML = html.trim();
  return t.content.firstElementChild;
}

export const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

export function downloadFile(name, text, type = 'text/plain') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  document.body.appendChild(a);
  a.click();
  setTimeout(() => {
    URL.revokeObjectURL(a.href);
    a.remove();
  }, 0);
}
