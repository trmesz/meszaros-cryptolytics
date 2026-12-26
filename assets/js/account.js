/* Practice account ("test trades"): virtual money, real Binance prices, stored in this browser only.
   State and rules only, no DOM. The storage key stays "cl_paper" so accounts from previous versions carry over. */

import { store, uid, fmtUsd, fmtPrice } from './util.js';
import { getTickers, getPrice, getKlinesRange } from './data.js';
import { tr } from './i18n.js';

export const FEE = 0.001;

// Stored values stay in English (so journals work in both languages); they are translated only for display.
const LBL_FR = {
  Calm: 'Calme', Confident: 'Confiant', Excited: 'Excité', Anxious: 'Anxieux', 'FOMO (afraid to miss out)': 'FOMO (peur de rater)', Bored: 'Ennuyé', 'Want to win back a loss': 'Envie de me refaire',
  'Buy / Sell signal': 'Signal achat / vente', 'My own chart reading': 'Ma propre lecture du graphique', 'Analysis page scenario': 'Scénario de la page Analyse', 'Fear & Greed / market mood': 'Fear & Greed / humeur du marché', 'Social media / a friend': 'Réseaux sociaux / un ami', 'Just experimenting': 'Simple expérience',
  'Stop-loss': 'Stop-loss', 'Take-profit': 'Take-profit', Manual: 'Manuel', 'Stop-loss (gap, while away)': 'Stop-loss (gap, en votre absence)', 'Stop-loss (while away)': 'Stop-loss (en votre absence)', 'Take-profit (gap, while away)': 'Take-profit (gap, en votre absence)', 'Take-profit (while away)': 'Take-profit (en votre absence)', 'Not recorded': 'Non renseigné',
};
export const lbl = (s) => tr(s, LBL_FR[s] || s);
export const EMOTIONS = ['Calm', 'Confident', 'Excited', 'Anxious', 'FOMO (afraid to miss out)', 'Bored', 'Want to win back a loss'];
export const IDEA_SOURCES = ['Buy / Sell signal', 'My own chart reading', 'Analysis page scenario', 'Fear & Greed / market mood', 'Social media / a friend', 'Just experimenting'];

let P = load();
let tick = {}, tickTs = 0, tickErr = '', caughtUp = false;

function load() {
  const p = store.get('paper');
  if (!p || typeof p.cash !== 'number') return { cash: 10000, start: 10000, pos: [], hist: [] };
  p.pos = (p.pos || []).map((x) => ({ id: x.id || uid(), ts: x.ts || Date.now(), lastCheck: x.lastCheck || x.ts || Date.now(), ...x }));
  p.hist = (p.hist || []).map((x) => ({ id: x.id || uid(), ...x }));
  return p;
}
const save = () => store.set('paper', P);

/* ---------------- reading ---------------- */

export const account = () => P;
export const priceOf = (sym) => tick[sym]?.price;
export const priceStatus = () => ({ ts: tickTs, err: tickErr });
export const openOn = (sym) => P.pos.filter((p) => p.sym === sym);

/** What a position would earn if it were sold at `px`, both fees included. */
export const pnlAt = (p, px) => p.qty * px * (1 - FEE) - p.cost;
export const qtyFor = (amt, price) => (amt * (1 - FEE)) / price;

/** Live result of some positions. Positions whose price is not known yet count as 0. */
export const openPnl = (list = P.pos) => list.reduce((s, p) => s + (priceOf(p.sym) ? pnlAt(p, priceOf(p.sym)) : 0), 0);
export const equity = () => P.cash + P.pos.reduce((s, p) => s + p.cost, 0) + openPnl();

export const toCents = (x) => Math.floor(x * 100 + 1e-6) / 100;

/** Amount to spend so that hitting the stop costs `pct` % of the account, fees included. Capped at the cash left. */
export function amountForRisk(price, sl, pct) {
  const lossPerDollar = 1 - ((1 - FEE) ** 2 * sl) / price;
  return toCents(Math.min((equity() * pct) / 100 / lossPerDollar, P.cash));
}

/** Everything wrong with an order, per field: {} when it is valid. Pass only the fields to check. */
export function orderProblems({ amt, sl, tp, price }) {
  const bad = {};
  if (amt !== undefined) {
    if (!(amt >= 1)) bad.amt = tr('Enter an amount of at least $1.', 'Indiquez un montant d’au moins 1 $.');
    else if (amt > P.cash + 1e-9) bad.amt = tr(`You only have ${fmtUsd(P.cash)} of virtual cash left.`, `Il ne vous reste que ${fmtUsd(P.cash)} d’argent fictif.`);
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

/* ---------------- change notifications ---------------- */

const listeners = new Set();
/** Called after every price refresh or account change. `closed` = the trade a stop or target just closed, if any. */
export const onAccount = (fn) => listeners.add(fn);
const changed = (closed = null) => listeners.forEach((fn) => fn(closed));

/* ---------------- orders ---------------- */

/** Buy at a fresh Binance price. Throws (with `.fields`) if the order is not valid at that price. */
export async function buy({ sym, amt, sl = 0, tp = 0, note = '', emotion = '', source = '', checklist = '' }) {
  const { price, ts } = await getPrice(sym);
  assertOrder({ amt, sl, tp, price });
  const p = { id: uid(), sym, qty: qtyFor(amt, price), entry: price, cost: amt, sl, tp, note, emotion, source, checklist, ts, lastCheck: ts };
  P.cash -= amt;
  P.pos.push(p);
  tick[sym] = { ...tick[sym], price, ts };
  save();
  changed();
  refreshPrices();
  return p;
}

/** Sell at a fresh Binance price. Returns the closed trade, or null if a stop or target closed it first. */
export async function sell(id, lesson = '') {
  const p = P.pos.find((x) => x.id === id);
  if (!p) return null;
  const { price, ts } = await getPrice(p.sym);
  const h = closePos(id, price, 'Manual', ts, lesson);
  changed();
  return h;
}

/** Move the stop and target of an open trade (0 = none). */
export async function setLevels(id, sl, tp) {
  const p = P.pos.find((x) => x.id === id);
  if (!p) return;
  const { price, ts } = await getPrice(p.sym);
  assertOrder({ sl, tp, price });
  const now = P.pos.find((x) => x.id === id);
  if (!now) return;
  // lastCheck moves too: the new levels must never be replayed against older candles.
  Object.assign(now, { sl, tp, lastCheck: ts });
  save();
  changed();
}

function closePos(id, px, why, ts = Date.now(), lesson = '') {
  // Looked up by id at the last moment: during a network wait the trade may already have been closed.
  const p = P.pos.find((x) => x.id === id);
  if (!p) return null;
  const pnl = pnlAt(p, px);
  const h = {
    id: p.id, sym: p.sym, qty: p.qty, cost: p.cost, entry: p.entry, exit: px, pnl, pct: (pnl / p.cost) * 100, why,
    note: p.note || '', emotion: p.emotion || '', source: p.source || '', checklist: p.checklist || '', sl: p.sl || 0, tp: p.tp || 0,
    opened: p.ts, ts, lesson,
  };
  P.cash += p.cost + pnl;
  P.hist.unshift(h);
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
}

/* ---------------- monitoring (runs on every page) ---------------- */

export function startAccountWatch() {
  // Another tab of this site changed the account: use its version instead of overwriting it later.
  window.addEventListener('storage', (e) => {
    if (e.key !== 'cl_paper') return;
    P = load();
    changed();
  });
  catchUp().finally(() => {
    caughtUp = true;
    refreshPrices();
    setInterval(refreshPrices, 30000);
  });
}

/** Fetch live prices of the open trades and apply their stops and targets. */
export async function refreshPrices() {
  // Wait for the replay of the time away: a live check first would skip stops that were hit meanwhile.
  if (!caughtUp || !P.pos.length) return;
  try {
    tick = { ...tick, ...(await getTickers(P.pos.map((p) => p.sym))) };
    tickTs = Date.now();
    tickErr = '';
    for (const p of P.pos.slice()) {
      const t = tick[p.sym];
      if (!t) continue;
      const why = p.sl && t.price <= p.sl ? 'Stop-loss' : p.tp && t.price >= p.tp ? 'Take-profit' : '';
      if (why) changed(closePos(p.id, t.price, why, t.ts));
      else p.lastCheck = t.ts;
    }
    save();
  } catch (e) {
    tickErr = e.message;
  }
  changed();
}

/** While the page was closed, did a stop or target get hit? Replays real candles since the last check. */
async function catchUp() {
  const now = Date.now();
  for (const p of P.pos.slice()) {
    if (!p.sl && !p.tp) continue;
    const from = p.lastCheck || p.ts;
    const gap = now - from;
    if (gap < 2 * 60e3) continue;
    const iv = gap <= 16 * 36e5 ? '1m' : gap <= 10 * 864e5 ? '15m' : gap <= 40 * 864e5 ? '1h' : '4h';
    try {
      const ks = await getKlinesRange(p.sym, iv, from, now, 6);
      for (const k of ks) {
        if (k.ct <= from) continue;
        const hit = exitIn(k, p);
        if (hit) {
          changed(closePos(p.id, hit.px, hit.why, Math.max(k.t, from)));
          break;
        }
        p.lastCheck = k.ct;
      }
    } catch {
      /* keep the position open; it will be checked live */
    }
  }
  save();
}

/** Exit inside one candle, if any. Cautious: if both levels fall inside the same candle, the stop is assumed to hit first. */
export function exitIn(k, { sl, tp }) {
  if (sl && k.o <= sl) return { px: k.o, why: 'Stop-loss (gap, while away)' };
  if (sl && k.l <= sl) return { px: sl, why: 'Stop-loss (while away)' };
  if (tp && k.o >= tp) return { px: k.o, why: 'Take-profit (gap, while away)' };
  if (tp && k.h >= tp) return { px: tp, why: 'Take-profit (while away)' };
  return null;
}
