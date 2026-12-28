import { FR, LOCALE, tr } from './i18n.js';
import { store } from './store.js';

const RATES_MAX_AGE = 60 * 60e3;

export const CURRENCIES = [
  { code: 'USD', symbol: '$', name: tr('US dollar', 'Dollar américain'), of: 'de dollars', decimals: 2 },
  { code: 'EUR', symbol: '€', name: 'Euro', of: 'd’euros', decimals: 2 },
  { code: 'JPY', symbol: '¥', name: tr('Japanese yen', 'Yen japonais'), of: 'de yens', decimals: 0 },
  { code: 'GBP', symbol: '£', name: tr('British pound', 'Livre sterling'), of: 'de livres sterling', decimals: 2 },
  { code: 'CNY', symbol: 'CN¥', name: tr('Chinese yuan', 'Yuan chinois'), of: 'de yuans', decimals: 2 },
  { code: 'CHF', symbol: 'CHF', name: tr('Swiss franc', 'Franc suisse'), of: 'de francs suisses', decimals: 2 },
  { code: 'AUD', symbol: 'A$', name: tr('Australian dollar', 'Dollar australien'), of: 'de dollars australiens', decimals: 2 },
  { code: 'CAD', symbol: 'CA$', name: tr('Canadian dollar', 'Dollar canadien'), of: 'de dollars canadiens', decimals: 2 },
  { code: 'HKD', symbol: 'HK$', name: tr('Hong Kong dollar', 'Dollar de Hong Kong'), of: 'de dollars de Hong Kong', decimals: 2 },
  { code: 'SGD', symbol: 'S$', name: tr('Singapore dollar', 'Dollar de Singapour'), of: 'de dollars de Singapour', decimals: 2 },
];
const DOLLAR = CURRENCIES[0];

export let currency = DOLLAR;
export let rate = 1;
export let rateTs = 0;

const chosen = () => CURRENCIES.find((c) => c.code === store.get('currency')) || DOLLAR;
export const chosenCode = () => chosen().code;

export function loadCurrency() {
  const { ts = 0, rates = {} } = store.get('fx') || {},
    found = rates[chosenCode()];
  currency = found > 0 ? chosen() : DOLLAR;
  rate = found > 0 ? found : 1;
  rateTs = ts;
}
loadCurrency();

export function setCurrency(code) {
  store.set('currency', code);
  location.reload();
}

export const saveRates = (ts, rates) => store.set('fx', { ts, rates });

export function hasFreshRate(code) {
  const { ts, rates } = store.get('fx') || {};
  return code === DOLLAR.code || (rates?.[code] > 0 && Date.now() - ts < RATES_MAX_AGE);
}

export const isDollar = () => currency === DOLLAR;
export const toShown = (usd) => usd * rate;
export const toUsd = (shown) => shown / rate;

const unit = () => 10 ** currency.decimals;
export const halfUnit = () => toUsd(0.5 / unit());
export const shownAmount = (usd) => Math.round(toShown(usd) * unit()) / unit();
export const shownPrice = (usd, digits = 8) => (usd ? +toShown(+usd).toPrecision(digits) : '');
export const roundShown = (usd) => +toShown(usd).toPrecision(1);

export function withSymbol(text, sign = '') {
  if (FR) return `${sign}${text}\u00a0${currency.symbol}`;
  return `${sign}${currency.symbol}${/[A-Z]$/.test(currency.symbol) ? '\u00a0' : ''}${text}`;
}

export const inWords = (text, scale) => (FR ? `${text}\u00a0${scale} ${currency.of}` : `${withSymbol(text)} ${scale}`);

export function sample(n, scale) {
  const text = (currency.decimals ? n : n * 100).toLocaleString(LOCALE);
  return scale ? inWords(text, scale) : withSymbol(text);
}
