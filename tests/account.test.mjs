/* Practice account rules: node --test tests/account.test.mjs   (no network: Binance is stubbed) */
import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

const mem = new Map();
const define = (k, value) => Object.defineProperty(globalThis, k, { value, configurable: true, writable: true });
define('localStorage', { getItem: (k) => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, String(v)) });
define('navigator', { language: 'en-US' });

let price = 100;
let onPrice = null; // runs while a price request is in flight
define('fetch', async (url) => {
  const u = String(url);
  let body;
  if (u.includes('type=MINI')) body = ['BTC', 'ETH'].map((b) => ({ symbol: b + 'USDT', openPrice: '100', lastPrice: '100', highPrice: '110', lowPrice: '90', quoteVolume: '1000', closeTime: Date.now() }));
  else if (u.includes('/ticker/price')) {
    await onPrice?.();
    body = { price: String(price) };
  } else body = JSON.parse(new URL(u).searchParams.get('symbols')).map((symbol) => ({ symbol, lastPrice: String(price) }));
  return { ok: true, json: async () => body };
});

const A = await import('../assets/js/account.js');
const near = (a, b, eps = 0.02) => assert.ok(Math.abs(a - b) < eps, `${a} is not close to ${b}`);

beforeEach(() => {
  price = 100;
  onPrice = null;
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
