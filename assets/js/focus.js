/* The coin and timeframe being looked at: one value for the whole site. The chart, the analysis, the
   "what if" replay, the risk calculator and the test-trade form all read it, so a coin chosen once follows you. */

import { store, TF } from './util.js';
import { normCoin } from './ui.js';

let coin = store.get('lastCoin', 'BTC'),
  tf = store.get('lastTf', '4h');
if (!TF[tf]) tf = '4h';

const listeners = new Set();
export const focus = () => ({ coin, tf });
export const onFocus = (fn) => listeners.add(fn);

/** Missing or invalid values keep what is current. */
export function setFocus(next) {
  const c = normCoin(next.coin) || coin,
    t = TF[next.tf] ? next.tf : tf;
  if (c === coin && t === tf) return;
  coin = c;
  tf = t;
  store.set('lastCoin', coin);
  store.set('lastTf', tf);
  listeners.forEach((fn) => fn());
}
