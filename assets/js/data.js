/* All network access lives here. Every call records success/failure per source so the UI
   can always say where a number came from and when it was fetched. Nothing is ever invented:
   if a source fails, callers receive an error and must show it. */

import { store, esc, fmtTime, ago } from './util.js';
import { tr, LOCALE } from './i18n.js';

export const BINANCE = 'https://data-api.binance.vision/api/v3';
const COINGECKO = 'https://api.coingecko.com/api/v3';
const FNG = 'https://api.alternative.me/fng/';

export const SOURCES = {
  binance: { name: 'Binance', long: tr('Binance public market data (data-api.binance.vision)', 'Données de marché publiques de Binance (data-api.binance.vision)'), url: 'https://data-api.binance.vision' },
  coingecko: { name: 'CoinGecko', long: tr('CoinGecko global market data (api.coingecko.com)', 'Données globales du marché par CoinGecko (api.coingecko.com)'), url: 'https://www.coingecko.com' },
  fng: { name: 'alternative.me', long: tr('Crypto Fear & Greed Index by alternative.me', 'Indice crypto Fear & Greed d’alternative.me'), url: 'https://alternative.me/crypto/fear-and-greed-index/' },
};

const status = Object.fromEntries(Object.keys(SOURCES).map((k) => [k, { ok: null, ts: 0, err: '', tries: 0 }]));
const listeners = new Set();
export const onStatus = (fn) => (listeners.add(fn), fn(status));
export const getStatus = () => status;
function mark(src, ok, err = '') {
  const s = status[src];
  s.ok = ok;
  s.tries++;
  if (ok) {
    s.ts = Date.now();
    s.err = '';
  } else s.err = err;
  listeners.forEach((fn) => fn(status));
}

export class SourceError extends Error {
  constructor(src, msg, code) {
    super(msg);
    this.src = src;
    this.code = code;
  }
}

function friendly(src, e, httpStatus) {
  const n = SOURCES[src].name;
  if (httpStatus === 429 || httpStatus === 418) return tr(`${n} is limiting requests right now (rate limit). It will be retried automatically.`, `${n} limite les requêtes en ce moment (limite de débit). Une nouvelle tentative sera faite automatiquement.`);
  if (httpStatus === 451 || httpStatus === 403) return tr(`${n} refused the request (HTTP ${httpStatus}). It may be blocked in your region or network.`, `${n} a refusé la requête (HTTP ${httpStatus}). Le service est peut-être bloqué dans votre région ou sur votre réseau.`);
  if (httpStatus === 400) return tr(`${n} rejected the request (HTTP 400). The coin or time range may not exist.`, `${n} a rejeté la requête (HTTP 400). La crypto ou la période n’existe peut-être pas.`);
  if (httpStatus) return tr(`${n} answered with an error (HTTP ${httpStatus}).`, `${n} a répondu par une erreur (HTTP ${httpStatus}).`);
  if (e && e.name === 'AbortError') return tr(`${n} did not answer in time (timeout).`, `${n} n’a pas répondu à temps (délai dépassé).`);
  return tr(`Could not reach ${n}. Check your internet connection, an ad-blocker, or whether the service is down.`, `Impossible de joindre ${n}. Vérifiez votre connexion internet, un bloqueur de publicités, ou si le service est en panne.`);
}

async function getJSON(src, url, { timeout = 15000 } = {}) {
  const ctl = new AbortController();
  const t = setTimeout(() => ctl.abort(), timeout);
  let res;
  try {
    res = await fetch(url, { signal: ctl.signal, cache: 'no-store' });
  } catch (e) {
    clearTimeout(t);
    const msg = friendly(src, e);
    mark(src, false, msg);
    throw new SourceError(src, msg);
  }
  clearTimeout(t);
  if (!res.ok) {
    let detail = '';
    try {
      const b = await res.json();
      if (b && b.msg) detail = ' (' + b.msg + ')';
    } catch {}
    const msg = friendly(src, null, res.status) + detail;
    mark(src, false, msg);
    throw new SourceError(src, msg, res.status);
  }
  try {
    const data = await res.json();
    mark(src, true);
    return data;
  } catch (e) {
    const msg = tr(`${SOURCES[src].name} sent data that could not be read.`, `${SOURCES[src].name} a envoyé des données illisibles.`);
    mark(src, false, msg);
    throw new SourceError(src, msg);
  }
}

/* ---------------- Binance ---------------- */

export const STABLES = new Set([
  'USDC', 'FDUSD', 'TUSD', 'BUSD', 'DAI', 'USDP', 'PAX', 'UST', 'USTC', 'USDD', 'EUR', 'GBP', 'AEUR', 'EURI',
  'XUSD', 'USD1', 'BFUSD', 'RLUSD', 'PYUSD', 'USDE', 'PAXG', 'XAUT', 'SUSD', 'GUSD', 'USDS', 'U', 'RWUSD',
]);

let universe = null; // { ts, list:[{base,pair,price,chg,qv,stable}] }
let universePromise = null;

/** Every USDT trading pair currently active on Binance, sorted by 24h dollar volume. */
export async function getUniverse(force = false) {
  if (!force && universe && Date.now() - universe.ts < 10 * 60e3) return universe;
  if (universePromise) return universePromise;
  universePromise = (async () => {
    try {
      const raw = await getJSON('binance', `${BINANCE}/ticker/24hr?type=MINI`, { timeout: 25000 });
      const now = Date.now();
      const list = raw
        .filter((x) => x.symbol.endsWith('USDT') && +x.quoteVolume > 0 && now - x.closeTime < 2 * 864e5)
        .map((x) => {
          const base = x.symbol.slice(0, -4);
          const o = +x.openPrice,
            p = +x.lastPrice,
            hi = +x.highPrice,
            lo = +x.lowPrice;
          // Stablecoins by name, or by behaviour: priced ~$1 with almost no movement (catches new ones like RWUSD).
          const pegged = p > 0.97 && p < 1.03 && hi > 0 && (hi - lo) / p < 0.01;
          return { base, pair: x.symbol, price: p, chg: o ? ((p - o) / o) * 100 : null, qv: +x.quoteVolume, stable: STABLES.has(base) || pegged };
        })
        .sort((a, b) => b.qv - a.qv);
      universe = { ts: now, list };
      try {
        sessionStorage.setItem('cl_universe', JSON.stringify(list.map((x) => [x.base, x.stable ? 1 : 0])));
      } catch {}
      return universe;
    } finally {
      universePromise = null;
    }
  })();
  return universePromise;
}

/** Coin names known from a previous load this session (for instant datalist), or a minimal default. */
export function cachedCoinList() {
  try {
    const v = JSON.parse(sessionStorage.getItem('cl_universe'));
    if (Array.isArray(v) && v.length) return v.map((x) => x[0]);
  } catch {}
  return ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'AVAX', 'LINK', 'DOT', 'TRX', 'LTC'];
}

/** Binance answers unknown symbols with HTTP 400 *without* CORS headers, which the browser reports as a
    network failure. So check the symbol against Binance's own list first and give an accurate message.
    If the list itself is unavailable, skip the check and let the real request report what happens. */
async function assertCoins(bases) {
  let u;
  try {
    u = await getUniverse();
  } catch {
    return;
  }
  const known = new Set(u.list.map((x) => x.base));
  const bad = bases.filter((b) => !known.has(b));
  if (bad.length) throw new SourceError('binance', tr(`${bad.join(', ')} is not traded against USDT on Binance (or the symbol is misspelled).`, `${bad.join(', ')} n’est pas échangé contre l’USDT sur Binance (ou le symbole est mal orthographié).`), 400);
}

/** Full 24h tickers for specific coins (e.g. BTC, ETH). Returns map base -> ticker. */
export async function getTickers(bases) {
  let list = [...new Set(bases)];
  if (list.length > 1) {
    // Drop unknown/delisted symbols so one bad coin does not block the others.
    try {
      const known = new Set((await getUniverse()).list.map((x) => x.base));
      const kept = list.filter((b) => known.has(b));
      if (kept.length) list = kept;
    } catch {}
  }
  await assertCoins(list);
  const syms = list.map((b) => b + 'USDT');
  const raw = await getJSON('binance', `${BINANCE}/ticker/24hr?symbols=${encodeURIComponent(JSON.stringify(syms))}`);
  const ts = Date.now();
  const out = {};
  for (const x of raw) {
    out[x.symbol.slice(0, -4)] = {
      base: x.symbol.slice(0, -4),
      price: +x.lastPrice,
      chg: +x.priceChangePercent,
      high: +x.highPrice,
      low: +x.lowPrice,
      open: +x.openPrice,
      vol: +x.volume,
      qv: +x.quoteVolume,
      trades: +x.count,
      ts,
      closeTime: x.closeTime,
    };
  }
  return out;
}

/** One fresh price (used for paper-trade fills). */
export async function getPrice(base) {
  await assertCoins([base]);
  const x = await getJSON('binance', `${BINANCE}/ticker/price?symbol=${encodeURIComponent(base + 'USDT')}`);
  return { price: +x.price, ts: Date.now() };
}

/** Candles. Each: t (open time ms), o,h,l,c, v (coin volume), qv (USDT volume), ct (close time), closed. */
export async function getKlines(base, interval, { limit = 500, startTime, endTime } = {}) {
  await assertCoins([base]);
  let u = `${BINANCE}/klines?symbol=${encodeURIComponent(base + 'USDT')}&interval=${interval}&limit=${limit}`;
  if (startTime != null) u += `&startTime=${Math.floor(startTime)}`;
  if (endTime != null) u += `&endTime=${Math.floor(endTime)}`;
  const raw = await getJSON('binance', u);
  const now = Date.now();
  return raw.map((x) => ({ t: x[0], o: +x[1], h: +x[2], l: +x[3], c: +x[4], v: +x[5], ct: x[6], qv: +x[7], closed: x[6] < now }));
}

/** Candles over a long range, paginated (max `maxReq` requests of 1000). */
export async function getKlinesRange(base, interval, startTime, endTime, maxReq = 6) {
  const all = [];
  let from = startTime;
  for (let i = 0; i < maxReq; i++) {
    const k = await getKlines(base, interval, { limit: 1000, startTime: from, endTime });
    if (!k.length) break;
    all.push(...k);
    if (k.length < 1000) break;
    from = k[k.length - 1].t + 1;
    if (from >= endTime) break;
  }
  return all;
}

/* ---------------- CoinGecko ---------------- */

/** Global market data. CoinGecko's free API is rate-limited, so we cache the real response for
    3 minutes and always report the real time it was fetched. */
export async function getGlobal({ force = false } = {}) {
  const cached = store.get('cg_global');
  if (!force && cached && Date.now() - cached.fetched < 3 * 60e3) return { ...cached, fromCache: true };
  try {
    const j = await getJSON('coingecko', `${COINGECKO}/global`);
    const d = j.data;
    const out = {
      fetched: Date.now(),
      updatedAt: d.updated_at ? d.updated_at * 1000 : null,
      mcap: d.total_market_cap?.usd,
      vol: d.total_volume?.usd,
      mcapChg: d.market_cap_change_percentage_24h_usd,
      btcDom: d.market_cap_percentage?.btc,
      ethDom: d.market_cap_percentage?.eth,
      coins: d.active_cryptocurrencies,
      markets: d.markets,
    };
    store.set('cg_global', out);
    return out;
  } catch (e) {
    // A real earlier response (clearly labelled with its age) is better than nothing, but only if recent.
    if (cached && Date.now() - cached.fetched < 60 * 60e3) return { ...cached, fromCache: true, staleError: e.message };
    throw e;
  }
}

/* ---------------- alternative.me Fear & Greed ---------------- */

export async function getFearGreed(limit = 31) {
  const j = await getJSON('fng', `${FNG}?limit=${limit}`);
  if (j.metadata && j.metadata.error) {
    const msg = tr('alternative.me reported an error: ', 'alternative.me a signalé une erreur : ') + j.metadata.error;
    mark('fng', false, msg);
    throw new SourceError('fng', msg);
  }
  const rows = (j.data || []).map((x) => ({ value: +x.value, label: x.value_classification, ts: +x.timestamp * 1000, next: x.time_until_update ? +x.time_until_update : null }));
  if (!rows.length) {
    const msg = tr('alternative.me returned no values.', 'alternative.me n’a renvoyé aucune valeur.');
    mark('fng', false, msg);
    throw new SourceError('fng', msg);
  }
  return { fetched: Date.now(), rows }; // rows[0] = latest
}

/* ---------------- UI helpers for sources ---------------- */

/** "Source: Binance · updated 14:02:11" line. */
export function srcLine(src, ts, extra = '') {
  const s = SOURCES[src];
  return `<p class="src"><span class="src-dot ok" aria-hidden="true"></span>${tr('Source:', 'Source :')} <a href="${s.url}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>${extra ? ' · ' + extra : ''} · ${tr('updated', 'mis à jour à')} <time datetime="${new Date(ts).toISOString()}" title="${new Date(ts).toLocaleString(LOCALE)}">${fmtTime(ts)}</time></p>`;
}

/** Clear failure box with retry button. */
export function errorBox(msg, retryId = '') {
  return `<div class="err" role="alert"><p><strong>${tr('Live data unavailable.', 'Données en direct indisponibles.')}</strong> ${esc(msg)}</p><p class="note">${tr(
    'Nothing is shown in its place: this app never displays made-up or placeholder figures.',
    'Rien n’est affiché à la place : cette application n’affiche jamais de chiffres inventés ou fictifs.'
  )}</p>${retryId ? `<button class="btn alt sm" type="button" id="${retryId}">${tr('Try again', 'Réessayer')}</button>` : ''}</div>`;
}

export function statusText(src) {
  const s = status[src];
  if (s.ok == null) return tr('not used yet on this page', 'pas encore utilisé sur cette page');
  if (s.ok) return 'OK · ' + ago(s.ts);
  return tr('failed', 'en échec') + (s.ts ? tr(' · last success ', ' · dernier succès ') + ago(s.ts) : '');
}
