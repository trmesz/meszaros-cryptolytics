import { store, TF } from './util.js';
import { normCoin } from './ui.js';

let coin = store.get('lastCoin', 'BTC'),
  tf = store.get('lastTf', '4h');
if (!TF[tf]) tf = '4h';

const listeners = new Set();
export const focus = () => ({ coin, tf });
export const onFocus = (fn) => listeners.add(fn);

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
