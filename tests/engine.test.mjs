import { test } from 'node:test';
import assert from 'node:assert/strict';

const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
define('localStorage', { getItem: () => null, setItem: () => {} });
define('navigator', { language: 'en-US' });

const E = await import('../assets/js/engine.js');
const DAY = 864e5;
const START = Date.UTC(2024, 0, 1);

const candle = (i, c, { o = c, h = Math.max(o, c) + 1, l = Math.min(o, c) - 1 } = {}, bar = DAY) => ({ t: START + i * bar, o, h, l, c, v: 1, qv: c, ct: START + (i + 1) * bar - 1, closed: true });
const wave = (i) => 100 + 3 * Math.sin(i);
const flat = (n) => Array.from({ length: n }, (_, i) => candle(i, wave(i)));
const week = (i, slope, swing, phase) => candle(i - 70, 200 + slope * i + swing * Math.sin(i + phase), {}, 7 * DAY);
const higher = (...shape) => E.analyzeCandles(Array.from({ length: 80 }, (_, i) => week(i, ...shape)), '1w');
const read = (candles) => E.analyzeCandles(candles, '1d');

const bullWeek = higher(1, 8, 5);
const bearWeek = higher(-1, 3, 1);

test('the sample weekly trends are read as bullish and bearish', () => {
  assert.equal(bullWeek.rawDir, 1);
  assert.equal(bearWeek.rawDir, -1);
});

test('BUY needs both a breakout and a bullish higher timeframe', () => {
  const breakout = read([...flat(70), candle(70, 110)]);
  const quiet = read(flat(71));
  assert.equal(E.verdict(breakout, bullWeek).dir, 1);
  assert.equal(E.verdict(breakout, bearWeek).dir, 0);
  assert.equal(E.verdict(breakout, null).dir, 0);
  assert.equal(E.verdict(quiet, bullWeek).dir, 0);
  assert.match(E.verdict(breakout, bearWeek).reasons.join(' '), /1w/);
  assert.match(E.verdict(quiet, bullWeek).reasons.join(' '), /No breakout/);
});

test('touching the previous high is not a breakout', () => {
  const candles = flat(70);
  const top = Math.max(...candles.slice(-20).map((k) => k.h));
  assert.equal(E.verdict(read([...candles, candle(70, top)]), bullWeek).dir, 0);
  assert.equal(E.verdict(read([...candles, candle(70, top + 0.01)]), bullWeek).dir, 1);
});

test('the stop of a BUY is 2.5 ATR below the close and stays above zero', () => {
  const r = read([...flat(70), candle(70, 110)]);
  assert.equal(E.levels(r, 1).stop, 110 - 2.5 * r.atr);
  assert.ok(E.levels({ ...r, last: 1, atr: 5 }, 1).stop > 0);
});

test('the replay follows the rise and sells at the lowest price of the last 10 candles', () => {
  const rise = Array.from({ length: 15 }, (_, i) => candle(71 + i, 112 + 2 * i));
  const crash = candle(86, 90, { o: 139 });
  const candles = [...flat(70), candle(70, 110), ...rise, crash];
  const entry = rise[0].o;
  const first = 110 - 2.5 * read(candles.slice(0, 71)).atr;
  const exit = Math.min(...rise.slice(-10).map((k) => k.l));
  const rec = E.trackRecord(read(candles), bullWeek, 1, 0);
  assert.deepEqual([rec.signals, rec.wins, rec.losses, rec.open], [1, 1, 0, 0]);
  assert.ok(Math.abs(rec.netR - (exit - entry) / (entry - first)) < 1e-9);
});

test('a trade that is still running is counted as open', () => {
  const rec = E.trackRecord(read([...flat(70), candle(70, 110), candle(71, 112), candle(72, 114)]), bullWeek, 1);
  assert.deepEqual([rec.signals, rec.open, rec.netR], [1, 1, 0]);
});

test('missing weekly history is reported as missing, not as a bad trend', () => {
  const breakout = read([...flat(70), candle(70, 110)]);
  assert.match(E.verdict(breakout, { insufficient: true }).reasons[0], /Not enough 1w history/);
  assert.match(E.verdict(breakout, bearWeek).reasons[0], /not bullish/);
});

test('on 1w, which has no higher timeframe, EMA 20 must be above EMA 50', () => {
  const weekly = (slope) => E.analyzeCandles([...Array.from({ length: 80 }, (_, i) => candle(i, 500 + slope * i)), candle(80, 900)], '1w');
  const falling = weekly(-5);
  assert.equal(E.verdict(weekly(2), null).dir, 1);
  assert.equal(falling.ema.e20 < falling.ema.e50, E.verdict(falling, null).dir === 0);
});

test('the replay never uses a weekly candle that closed later', () => {
  const candles = [...flat(70), candle(70, 110), candle(71, 112)];
  const late = E.analyzeCandles(Array.from({ length: 80 }, (_, i) => ({ ...week(i, 1, 8, 5), ct: candles[70].ct + 1 + i })), '1w');
  assert.equal(E.trackRecord(read(candles), late, 1).signals, 0);
});

test('a gap below the stop sells at the open, and fees are taken', () => {
  const candles = [...flat(70), candle(70, 110), candle(71, 112), candle(72, 60, { o: 62 })];
  const r = read(candles),
    first = 110 - 2.5 * read(candles.slice(0, 71)).atr;
  const { netR } = E.trackRecord(r, bullWeek, 1, 0.001);
  assert.ok(Math.abs(netR - (62 - 112 - 0.001 * (112 + 62)) / (112 - first)) < 1e-9);
});

const DAYS = 700;
const btc = (closes) => E.analyzeCandles(closes.map((c, i) => candle(i, c)), '1d', 'BTC');
const rising = Array.from({ length: DAYS }, (_, i) => 100 + i);

test('BTC and ETH on 1d use the trend vote; other coins and timeframes do not', () => {
  assert.ok(btc(rising).votes);
  assert.equal(E.analyzeCandles(rising.map((c, i) => candle(i, c)), '1d', 'SOL').votes, null);
  assert.equal(E.analyzeCandles(rising.map((c, i) => candle(i, c)), '4h', 'BTC').votes, null);
});

test('a steady rise gives 9 votes and a BUY without any weekly data; a steady fall gives none', () => {
  const up = btc(rising),
    down = btc(rising.slice().reverse());
  assert.equal(up.votes.at(-1).count, 9);
  assert.equal(E.verdict(up, null).dir, 1);
  assert.equal(down.votes.at(-1).count, 0);
  assert.equal(E.verdict(down, null).dir, 0);
  assert.match(E.verdict(down, null).reasons[0], /0 of 9/);
});

test('the exit price is exact: a close at it ends the rule, a close just above keeps it', () => {
  const { stop, trail } = E.levels(btc(rising), 1);
  assert.equal(trail, 'vote');
  assert.equal(btc([...rising, stop]).votes.at(-1).on, false);
  assert.equal(btc([...rising, stop + 0.01]).votes.at(-1).on, true);
});

test('past votes do not change when later candles arrive', () => {
  const closes = Array.from({ length: DAYS }, (_, i) => 100 + 40 * Math.sin(i / 25) + i / 10);
  const all = btc(closes).votes;
  for (const n of [365, 480, 611]) assert.deepEqual(btc(closes.slice(0, n)).votes, all.slice(0, n));
});

test('the vote replay buys at the next open, sells at the open after the exit, fees included', () => {
  const closes = [...rising, 300, 290, 280];
  const rec = E.trackRecord(btc(closes), null, 1, 0.001);
  assert.deepEqual([rec.signals, rec.losses, rec.open], [1, 1, 0]);
  assert.ok(Math.abs(rec.growth - (290 / rising[361]) * 0.999 ** 2) < 1e-9);
});
