import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
define('localStorage', { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) });
define('navigator', { language: 'en-US' });

let price = 100;
let onPrice = null;
let klines = [];
let failKlines = 0;
define('fetch', async (url) => {
  const u = String(url);
  let body;
  if (u.includes('type=MINI')) body = ['BTC', 'ETH'].map((b) => ({ symbol: b + 'USDT', openPrice: '100', lastPrice: '100', highPrice: '110', lowPrice: '90', quoteVolume: '1000', closeTime: Date.now() }));
  else if (u.includes('/ticker/price')) {
    await onPrice?.();
    body = { price: String(price) };
  } else if (u.includes('/klines')) {
    if (failKlines-- > 0) throw new Error('offline');
    const q = new URL(u).searchParams;
    body = klines.filter((k) => k.iv === q.get('interval') && k.t >= +(q.get('startTime') ?? 0) && k.t <= +(q.get('endTime') ?? Infinity)).map((k) => [k.t, k.o, k.h, k.l, k.c, 1, k.ct, 1]);
  } else body = JSON.parse(new URL(u).searchParams.get('symbols')).map((symbol) => ({ symbol, lastPrice: String(price) }));
  return { ok: true, json: async () => body };
});

const A = await import('../assets/js/account.js');
const { trendVotes } = await import('../assets/js/engine.js');
const near = (a, b, eps = 0.02) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`);

beforeEach(() => {
  price = 100;
  onPrice = null;
  klines = [];
  failKlines = 0;
  A.resetAccount(10000);
});

test('buying and selling at the same price costs exactly the two fees', async () => {
  const p = await A.buy({ sym: 'BTC', amt: 1000 });
  assert.equal(A.account().cash, 9000);
  const t = await A.sell(p.id, 'lesson');
  near(t.pnl, 1000 * (0.999 ** 2 - 1), 1e-9);
  near(A.account().cash, 10000 + t.pnl, 1e-9);
  assert.equal(A.account().hist[0].lesson, 'lesson');
});

test('an amount sized at 1% loses 1% of the account at the stop, fees included', async () => {
  const amt = A.amountForRisk(100, 95, 1);
  const p = await A.buy({ sym: 'BTC', amt, sl: 95 });
  near(A.pnlAt(p, 95), -100);
});

test('the sized amount never exceeds the cash left', () => {
  assert.equal(A.amountForRisk(100, 99.9, 50), 10000);
});

test('invalid orders are refused and leave the account untouched', async () => {
  for (const [o, field] of [[{ amt: 0 }, 'amt'], [{ amt: NaN }, 'amt'], [{ amt: 10001 }, 'amt'], [{ amt: 10, sl: 100 }, 'sl'], [{ amt: 10, sl: -5 }, 'sl'], [{ amt: 10, tp: 99 }, 'tp']])
    await assert.rejects(A.buy({ sym: 'BTC', ...o }), (e) => field in e.fields);
  assert.equal(A.account().cash, 10000);
  assert.equal(A.account().pos.length, 0);
});

test('a trade closed while the sell price is loading is not paid twice', async () => {
  const p = await A.buy({ sym: 'BTC', amt: 1000 });
  onPrice = async () => {
    onPrice = null;
    await A.sell(p.id);
  };
  assert.equal(await A.sell(p.id), null);
  assert.equal(A.account().hist.length, 1);
  near(A.account().cash, 10000 + A.account().hist[0].pnl, 1e-9);
});

test('stop and target can be moved, and are checked against the price', async () => {
  const p = await A.buy({ sym: 'BTC', amt: 1000 });
  await A.setLevels(p.id, 90, 120);
  assert.deepEqual([A.account().pos[0].sl, A.account().pos[0].tp], [90, 120]);
  await assert.rejects(A.setLevels(p.id, 101, 0), (e) => 'sl' in e.fields);
  assert.equal(A.account().pos[0].sl, 90);
  await A.setLevels(p.id, 0, 0);
  assert.equal(A.account().pos[0].sl, 0);
});

test('replay of a candle: gaps fill at the open, and the stop wins a tie', () => {
  const lv = { sl: 95, tp: 110 };
  assert.equal(A.exitIn({ o: 100, h: 105, l: 96 }, lv), null);
  assert.deepEqual(A.exitIn({ o: 100, h: 111, l: 94 }, lv), { px: 95, why: 'Stop-loss (while away)' });
  assert.equal(A.exitIn({ o: 90, h: 92, l: 88 }, lv).px, 90);
  assert.equal(A.exitIn({ o: 100, h: 112, l: 99 }, lv).px, 110);
  assert.equal(A.exitIn({ o: 115, h: 116, l: 112 }, lv).px, 115);
  assert.equal(A.exitIn({ o: 1, h: 999, l: 1 }, { sl: 0, tp: 0 }), null);
});

test('a backup can be restored; another JSON file is refused without losing the account', async () => {
  await A.buy({ sym: 'BTC', amt: 1000, note: 'why' });
  const backup = JSON.stringify(A.account());
  A.resetAccount(500);
  assert.throws(() => A.restoreAccount('{"a":1}'));
  assert.equal(A.account().cash, 500);
  A.restoreAccount(backup);
  assert.equal(A.account().pos[0].note, 'why');
  assert.equal(JSON.parse(mem.get('cl_paper')).cash, 9000);
});

const DAY = 864e5;
const today = Math.floor(Date.now() / DAY);
const daily = (n, low, from = 0) => Array.from({ length: n }, (_, i) => ({ t: (from + i) * DAY, ct: (from + i + 1) * DAY - 1, l: low(i) }));
const bars = (iv, ms, from, to, price) => {
  for (let t = from; t < to; t += ms) klines.push({ iv, t, ct: t + ms - 1, o: price(t), h: price(t) + 1, l: price(t) - 1, c: price(t) });
};
const restore = (pos) => A.restoreAccount(JSON.stringify({ cash: 9000, start: 10000, hist: [], pos: [{ id: 'x', sym: 'BTC', qty: 8, entry: 118, cost: 1000, sl: 90, tp: 0, trail: '1d', ...pos }] }));

test('a following stop rises to the lowest price of the last 10 closed candles, and never falls', () => {
  const candles = daily(31, (i) => (i < 20 ? 50 + i : 40));
  const p = { sl: 45, trail: '1d', trailFrom: 12.5 * DAY };
  A.followTrail(p, { candles }, 13 * DAY - 1);
  assert.equal(p.sl, 45);
  A.followTrail(p, { candles }, 13 * DAY);
  assert.deepEqual([p.sl, p.trailFrom], [53, 13 * DAY]);
  A.followTrail(p, { candles }, 20 * DAY);
  assert.equal(p.sl, 60);
  A.followTrail(p, { candles }, 30 * DAY);
  assert.equal(p.sl, 60);
});

test('a candle counts as closed only when a later one exists', () => {
  const p = { sl: 45, trail: '1d', trailFrom: 12.5 * DAY };
  A.followTrail(p, { candles: daily(13, (i) => 50 + i) }, 20 * DAY);
  assert.equal(p.sl, 45);
});

test('a stop moved by hand is kept until the next candle closes', async () => {
  const p = await A.buy({ sym: 'BTC', amt: 1000, sl: 90, trail: '1d' });
  await A.setLevels(p.id, 80, 0, '1d');
  A.followTrail(p, { candles: daily(13, () => 95, today - 12) }, Date.now());
  assert.equal(p.sl, 80);
  await A.setLevels(p.id, 0, 0, '1d');
  assert.equal(p.trail, '');
});

test('changing only the target keeps the current stop and the next raise', async () => {
  const p = await A.buy({ sym: 'BTC', amt: 1000, sl: 90, trail: '1d' });
  const { trailFrom } = p;
  p.sl = 97;
  await new Promise((r) => setTimeout(r, 5));
  await A.setLevels(p.id, undefined, 150, '1d');
  assert.deepEqual([p.sl, p.tp, p.trailFrom], [97, 150, trailFrom]);
});

const risesThenCrashes = (t) => (t < (today - 1) * DAY ? 100 + 2 * (Math.floor(t / DAY) - today + 14) : 60);
const crash = () => {
  bars('1d', DAY, (today - 20) * DAY, (today + 1) * DAY, risesThenCrashes);
  bars('15m', 9e5, (today - 6) * DAY, Date.now(), risesThenCrashes);
  bars('1m', 6e4, (today - 1) * DAY, Date.now(), risesThenCrashes);
  const opened = (today - 5) * DAY;
  restore({ trailFrom: opened, ts: opened, lastCheck: opened });
};
const assertSoldInCrash = () => {
  const [t] = A.account().hist;
  const low10 = Math.min(...klines.filter((k) => k.iv === '1d' && k.t >= (today - 11) * DAY && k.t < (today - 1) * DAY).map((k) => k.l));
  assert.equal(t.sl, low10);
  assert.equal(t.exit, 60);
  assert.match(t.why, /Stop-loss/);
  assert.equal(t.ts, (today - 1) * DAY);
};

test('after an absence, the stop first follows the days missed, then sells where it was hit', async () => {
  crash();
  price = 200;
  await A.refreshPrices();
  assertSoldInCrash();
});

test('a failed replay is tried again, and the time missed is not forgotten', async () => {
  crash();
  price = 200;
  failKlines = 99;
  await A.refreshPrices();
  assert.equal(A.account().pos.length, 1);
  assert.equal(A.account().pos[0].lastCheck, (today - 5) * DAY);
  assert.deepEqual([A.priceStatus().err, A.priceStatus().pending], ['', ['BTC']]);
  await assert.rejects(A.sell('x'), /still being checked/);
  failKlines = 0;
  await A.refreshPrices();
  assertSoldInCrash();
});

test('a stop hit while the computer sleeps is found on wake-up', async () => {
  const p = await A.buy({ sym: 'BTC', amt: 1000, sl: 90 });
  await A.refreshPrices();
  const slept = Date.now() - 3 * 36e5;
  Object.assign(p, { ts: slept, lastCheck: slept });
  bars('1m', 6e4, Math.ceil(slept / 6e4) * 6e4, Date.now(), (t) => (t < slept + 36e5 ? 80 : 100));
  await A.refreshPrices();
  assert.equal(A.account().pos.length, 0);
  assert.equal(A.account().hist[0].exit, 80);
});

const votePath = (dip) => (t) => 100 + (t / DAY - today + 1000) - (t >= (today - 2) * DAY ? dip : 0);
const openVote = async (dip) => {
  bars('1d', DAY, (today - 999) * DAY, (today + 1) * DAY, votePath(dip));
  bars('15m', 9e5, (today - 5) * DAY, Date.now(), (t) => (t < (today - 3) * DAY + 36e5 ? 500 : votePath(dip)(Math.floor(t / DAY) * DAY)));
  bars('1m', 6e4, (today - 5) * DAY, (today - 4) * DAY, () => 500);
  price = votePath(dip)(today * DAY);
  const opened = (today - 4) * DAY;
  restore({ entry: 1090, trail: 'vote', sl: 1080, trailFrom: opened, ts: opened, lastCheck: opened });
  await A.refreshPrices();
};

test('the BTC and ETH rule keeps the trade while the trend lasts and updates its exit price', async () => {
  await openVote(0);
  assert.equal(A.account().hist.length, 0);
  const [p] = A.account().pos;
  const closes = klines.filter((k) => k.iv === '1d' && k.t < today * DAY).map((k) => k.c);
  assert.equal(p.sl, trendVotes(closes).at(-1).exit);
  assert.notEqual(p.sl, 1080);
  assert.equal(p.trailFrom, today * DAY);
});

test('the BTC and ETH rule does not sell when the live price is below its exit price during the day', async () => {
  await openVote(0);
  const [p] = A.account().pos;
  price = p.sl - 50;
  await A.refreshPrices();
  assert.equal(A.account().hist.length, 0);
});

test('the BTC and ETH rule sells at the next open after a close below its exit price', async () => {
  await openVote(600);
  const [t] = A.account().hist;
  assert.equal(t.why, 'Daily close below the exit price');
  assert.equal(t.ts, (today - 1) * DAY);
  assert.equal(t.exit, votePath(600)((today - 1) * DAY));
});

test('an unknown following mode in a backup is dropped', () => {
  for (const trail of ['3d', '<b>x</b>', 'constructor', 7]) {
    restore({ trail });
    assert.equal(A.account().pos[0].trail, '');
  }
});

test('the share of the account can be capped when the stop is very close', () => {
  assert.equal(A.amountForRisk(100, 99.9, 50, 0.5), 5000);
});

test('a backup restored while prices are being checked is still replayed', async () => {
  await A.buy({ sym: 'BTC', amt: 1000, sl: 90 });
  const running = A.refreshPrices();
  crash();
  await running;
  await new Promise((r) => setTimeout(r, 50));
  await A.refreshPrices();
  assertSoldInCrash();
});

test('selling after an absence first applies a stop that was already hit', async () => {
  crash();
  price = 200;
  assert.equal(await A.sell('x'), null);
  assertSoldInCrash();
});

test('a trade on a coin removed from Binance can be closed at its last known price', async () => {
  bars('1d', DAY, (today - 9) * DAY, (today - 8) * DAY, () => 70);
  restore({ sym: 'LUNA' });
  const t = await A.sell('x');
  assert.equal(t.exit, 70);
  assert.match(t.why, /no longer listed/);
});

test('closed trades are listed by closing date', async () => {
  A.restoreAccount(JSON.stringify({ cash: 1, start: 1, pos: [], hist: [{ ts: 1 }, { ts: 3 }, { ts: 2 }] }));
  assert.deepEqual(A.account().hist.map((h) => h.ts), [3, 2, 1]);
});
