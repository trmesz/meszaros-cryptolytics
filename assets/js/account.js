import { store, uid, fmtUsd, fmtPrice, TF } from './util.js';
import { getTickers, getPrice, getKlines, getKlinesRange } from './data.js';
import { TRAIL_BARS, VOTE, VOTE_HISTORY, lowestLow, trendVotes } from './engine.js';
import { halfUnit } from './currency.js';
import { tr } from './i18n.js';

export const FEE = 0.001;

const LBL_FR = {
  Calm: 'Calme', Confident: 'Confiant', Excited: 'Excité', Anxious: 'Anxieux', 'FOMO (afraid to miss out)': 'FOMO (peur de rater)', Bored: 'Ennuyé', 'Want to win back a loss': 'Envie de me refaire',
  'Buy / Sell signal': 'Signal achat / vente', 'My own chart reading': 'Ma propre lecture du graphique', 'Analysis page scenario': 'Scénario de la page Analyse', 'Fear & Greed / market mood': 'Fear & Greed / humeur du marché', 'Social media / a friend': 'Réseaux sociaux / un ami', 'Just experimenting': 'Simple expérience',
  'Stop-loss': 'Stop-loss', 'Take-profit': 'Take-profit', Manual: 'Manuel', 'Stop-loss (gap, while away)': 'Stop-loss (gap, en votre absence)', 'Stop-loss (while away)': 'Stop-loss (en votre absence)', 'Take-profit (gap, while away)': 'Take-profit (gap, en votre absence)', 'Take-profit (while away)': 'Take-profit (en votre absence)', 'Not recorded': 'Non renseigné', 'Coin no longer listed: last known price': 'Crypto retirée de Binance : dernier prix connu', 'Daily close below the exit price': 'Clôture 1j sous le prix de sortie',
};
export const lbl = (s) => tr(s, LBL_FR[s] || s);
export const EMOTIONS = ['Calm', 'Confident', 'Excited', 'Anxious', 'FOMO (afraid to miss out)', 'Bored', 'Want to win back a loss'];
export const IDEA_SOURCES = ['Buy / Sell signal', 'My own chart reading', 'Analysis page scenario', 'Fear & Greed / market mood', 'Social media / a friend', 'Just experimenting'];

const AWAY = 2 * 60e3;
export const knownTrail = (x) => (x === VOTE || Object.hasOwn(TF, x ?? '') ? x : '');

const newestFirst = (a, b) => b.ts - a.ts;

let P = load();
let tick = {}, tickTs = 0, tickErr = '', pending = [], refreshing = null;

function load() {
  const p = store.get('paper');
  if (!p || typeof p.cash !== 'number') return { cash: 10000, start: 10000, pos: [], hist: [] };
  p.pos = (p.pos || []).map((x) => {
    const ts = +x.ts || Date.now();
    return { ...x, id: x.id || uid(), ts, lastCheck: Math.min(+x.lastCheck || ts, Date.now()), trail: knownTrail(x.trail), trailFrom: Math.min(+x.trailFrom || ts, Date.now()) };
  });
  p.hist = (p.hist || []).map((x) => ({ id: x.id || uid(), ...x })).sort(newestFirst);
  return p;
}
const save = () => store.set('paper', P);

export const account = () => P;
export const priceOf = (sym) => tick[sym]?.price;
export const priceStatus = () => ({ ts: tickTs, err: tickErr, pending });
export const openOn = (sym) => P.pos.filter((p) => p.sym === sym);

export const pnlAt = (p, px) => p.qty * px * (1 - FEE) - p.cost;
export const qtyFor = (amt, price) => (amt * (1 - FEE)) / price;

export const openPnl = (list = P.pos) => list.reduce((s, p) => s + (priceOf(p.sym) ? pnlAt(p, priceOf(p.sym)) : 0), 0);
export const equity = () => P.cash + P.pos.reduce((s, p) => s + p.cost, 0) + openPnl();

export const toCents = (x) => Math.floor(x * 100 + 1e-6) / 100;

export function amountForRisk(price, sl, pct, maxShare = Infinity) {
  const lossPerDollar = 1 - ((1 - FEE) ** 2 * sl) / price;
  return toCents(Math.min((equity() * pct) / 100 / lossPerDollar, equity() * maxShare, P.cash));
}

export function orderProblems({ amt, sl, tp, price }) {
  const bad = {};
  if (amt !== undefined) {
    if (!(amt >= 1 - halfUnit())) bad.amt = tr(`Enter an amount of at least ${fmtUsd(1)}.`, `Indiquez un montant d’au moins ${fmtUsd(1)}.`);
    else if (amt > P.cash + halfUnit()) bad.amt = tr(`You only have ${fmtUsd(P.cash)} of virtual cash left.`, `Il ne vous reste que ${fmtUsd(P.cash)} d’argent fictif.`);
  }
  if (sl && price && !(sl > 0 && sl < price)) bad.sl = tr(`The stop-loss must be below the current price (${fmtPrice(price)}).`, `Le stop-loss doit être sous le prix actuel (${fmtPrice(price)}).`);
  if (tp && price && !(tp > price)) bad.tp = tr(`The take-profit must be above the current price (${fmtPrice(price)}).`, `Le take-profit doit être au-dessus du prix actuel (${fmtPrice(price)}).`);
  return bad;
}

function assertOrder(o) {
  const fields = orderProblems(o);
  const msgs = Object.values(fields);
  if (msgs.length) throw Object.assign(new Error(msgs.join(' ')), { fields });
}

const listeners = new Set();
export const onAccount = (fn) => listeners.add(fn);
const changed = (closed = null) => listeners.forEach((fn) => fn(closed));

export async function buy({ sym, amt, sl = 0, tp = 0, trail = '', note = '', emotion = '', source = '', checklist = '' }) {
  const { price, ts } = await getPrice(sym);
  assertOrder({ amt, sl, tp, price });
  const cost = Math.min(amt, P.cash);
  const p = { id: uid(), sym, qty: qtyFor(cost, price), entry: price, cost, sl, tp, trail: sl ? trail : '', trailFrom: ts, note, emotion, source, checklist, ts, lastCheck: ts };
  P.cash -= cost;
  P.pos.push(p);
  tick[sym] = { ...tick[sym], price, ts };
  save();
  changed();
  refreshPrices();
  return p;
}

const isBehind = (p) => !!(p.sl || p.tp) && Date.now() - p.lastCheck >= AWAY;
const assertChecked = (p) => {
  if (isBehind(p)) throw new Error(tr('This trade is still being checked for the time you were away. Try again in 34 seconds.', 'Ce trade est encore en cours de vérification pour la durée de votre absence. Réessayez dans 34 secondes.'));
};

async function salePrice(sym) {
  try {
    return { ...(await getPrice(sym)), why: 'Manual' };
  } catch (e) {
    const [last] = e.code === 400 ? await getKlines(sym, '1d', { limit: 1, listedOnly: false }) : [];
    if (!last) throw e;
    return { price: last.c, ts: Date.now(), why: 'Coin no longer listed: last known price' };
  }
}

export async function sell(id, lesson = '') {
  await refreshPrices();
  const p = P.pos.find((x) => x.id === id);
  if (!p) return null;
  const { price, ts, why } = await salePrice(p.sym);
  if (why === 'Manual') assertChecked(p);
  const h = closePos(id, price, why, ts, lesson);
  changed();
  return h;
}

export async function setLevels(id, sl, tp, trail = '') {
  await refreshPrices();
  const p = P.pos.find((x) => x.id === id);
  if (!p) return;
  assertChecked(p);
  const { price, ts } = await getPrice(p.sym);
  assertOrder({ sl: sl ?? (trail === p.trail ? 0 : p.sl), tp, price });
  const now = P.pos.find((x) => x.id === id);
  if (!now) return;
  const stop = sl ?? now.sl,
    follow = stop ? trail : '';
  if (stop !== now.sl || follow !== now.trail) now.trailFrom = ts;
  Object.assign(now, { sl: stop, tp, trail: follow, lastCheck: ts });
  save();
  changed();
}

function closePos(id, px, why, ts = Date.now(), lesson = '') {
  const p = P.pos.find((x) => x.id === id);
  if (!p) return null;
  const pnl = pnlAt(p, px);
  const h = {
    id: p.id, sym: p.sym, qty: p.qty, cost: p.cost, entry: p.entry, exit: px, pnl, pct: (pnl / p.cost) * 100, why,
    note: p.note || '', emotion: p.emotion || '', source: p.source || '', checklist: p.checklist || '', sl: p.sl || 0, tp: p.tp || 0,
    opened: p.ts, ts, lesson,
  };
  P.cash += p.cost + pnl;
  P.hist = [h, ...P.hist].sort(newestFirst);
  P.pos = P.pos.filter((x) => x !== p);
  save();
  return h;
}

export function resetAccount(start) {
  P = { cash: start, start, pos: [], hist: [] };
  save();
  changed();
}

export function restoreAccount(text) {
  const d = JSON.parse(text);
  if (typeof d?.cash !== 'number' || !Array.isArray(d.pos) || !Array.isArray(d.hist)) throw new Error(tr('Not a practice-account backup file.', 'Ce n’est pas une sauvegarde de compte d’entraînement.'));
  store.set('paper', d);
  P = load();
  changed();
  refreshAgain();
}

export function startAccountWatch() {
  window.addEventListener('storage', (e) => {
    if (e.key !== 'cl_paper') return;
    P = load();
    changed();
    refreshAgain();
  });
  refreshPrices();
  setInterval(refreshPrices, 34000);
}

const MONDAY = 4 * TF['1d'].ms;
export const candleStart = (ts, tf) => {
  const shift = tf === '1w' ? MONDAY : 0;
  return Math.floor((ts - shift) / TF[tf].ms) * TF[tf].ms + shift;
};
const trailTf = (p) => (p.trail === VOTE ? '1d' : p.trail);
const trailDue = (p, now) => !!p.trail && candleStart(now, trailTf(p)) > p.trailFrom;

async function trailTrack(p, now) {
  const tf = trailTf(p),
    bars = p.trail === VOTE ? VOTE_HISTORY : TRAIL_BARS,
    candles = await getKlinesRange(p.sym, tf, candleStart(p.trailFrom, tf) - bars * TF[tf].ms, now, 13);
  return { candles, votes: p.trail === VOTE ? trendVotes(candles.map((k) => k.c)) : null };
}

export function followTrail(p, { candles, votes }, until) {
  for (let i = 0; i < candles.length - 1; i++) {
    const k = candles[i];
    if (k.ct < p.trailFrom || k.ct >= until) continue;
    p.trailFrom = k.ct + 1;
    if (!votes) p.sl = Math.max(p.sl, lowestLow(candles, i));
    else if (votes[i].on) p.sl = votes[i].exit;
    else return { px: candles[i + 1].o, why: 'Daily close below the exit price', ts: candles[i + 1].t };
  }
  return null;
}

const REPLAY = [
  ['1m', 6e4, 16 * 36e5],
  ['15m', TF['15m'].ms, 10 * 864e5],
  ['1h', TF['1h'].ms, 40 * 864e5],
  ['4h', TF['4h'].ms, Infinity],
];

async function missedCandles(p, from, now) {
  const fine = REPLAY.filter(([, ms]) => !p.trail || ms <= TF[trailTf(p)].ms),
    [iv, ms] = fine.find(([, , max]) => now - from <= max) || fine.at(-1);
  if (iv === '1m') return getKlinesRange(p.sym, iv, from, now);
  const edge = Math.ceil(from / ms) * ms;
  const parts = await Promise.all([edge > from ? getKlinesRange(p.sym, '1m', from, edge - 1) : [], getKlinesRange(p.sym, iv, edge, now, 12)]);
  return parts.flat();
}

const stopNow = (p) => (p.trail === VOTE ? 0 : p.sl);

async function bringUpToDate(p) {
  const now = Date.now(),
    from = p.lastCheck,
    away = now - from >= AWAY,
    due = trailDue(p, now);
  try {
    const [track, missed] = await Promise.all([due ? trailTrack(p, now) : null, away && (p.sl || p.tp) ? missedCandles(p, from, now) : []]);
    if (p.lastCheck !== from || !P.pos.includes(p)) return false;
    const close = (hit, ts) => {
      changed(closePos(p.id, hit.px, hit.why, hit.ts ?? ts));
      return true;
    };
    for (const k of missed) {
      const hit = (track && followTrail(p, track, k.t)) || exitIn(k, { sl: stopNow(p), tp: p.tp });
      if (hit) return close(hit, k.t);
      p.lastCheck = Math.min(k.ct, now);
    }
    const hit = track && followTrail(p, track, now);
    if (hit) return close(hit);
    return !away || !(p.sl || p.tp) || now - p.lastCheck < AWAY;
  } catch {
    return !away;
  }
}

export const refreshPrices = () => (refreshing ??= refresh().finally(() => (refreshing = null)));
const refreshAgain = async () => {
  await refreshing;
  return refreshPrices();
};

async function refresh() {
  if (!P.pos.length) return;
  const upToDate = new Set();
  await Promise.all(P.pos.map(async (p) => (await bringUpToDate(p)) && upToDate.add(p)));
  save();
  try {
    if (P.pos.length) tick = { ...tick, ...(await getTickers(P.pos.map((p) => p.sym))) };
    tickTs = Date.now();
    tickErr = '';
    for (const p of P.pos.slice()) {
      const t = tick[p.sym];
      if (!t || !upToDate.has(p) || t.ts < p.lastCheck) continue;
      const stop = stopNow(p),
        why = stop && t.price <= stop ? 'Stop-loss' : p.tp && t.price >= p.tp ? 'Take-profit' : '';
      if (why) changed(closePos(p.id, t.price, why, t.ts));
      else p.lastCheck = t.ts;
    }
    save();
  } catch (e) {
    tickErr = e.message;
  }
  pending = [...new Set(P.pos.filter(isBehind).map((p) => p.sym))];
  changed();
}

export function exitIn(k, { sl, tp }) {
  if (sl && k.o <= sl) return { px: k.o, why: 'Stop-loss (gap, while away)' };
  if (sl && k.l <= sl) return { px: sl, why: 'Stop-loss (while away)' };
  if (tp && k.o >= tp) return { px: k.o, why: 'Take-profit (gap, while away)' };
  if (tp && k.h >= tp) return { px: tp, why: 'Take-profit (while away)' };
  return null;
}
