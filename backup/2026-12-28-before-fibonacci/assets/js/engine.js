import { ema, rsi, macd, bollinger, atr, sma } from './indicators.js';
import { tr, tfShort } from './i18n.js';
import { fmtPrice } from './util.js';

export const HIGHER = { '15m': '1h', '1h': '4h', '4h': '1d', '1d': '1w', '1w': null };
export const BREAKOUT_BARS = 20;
export const TRAIL_BARS = 10;
export const STOP_ATR = 2.5;
const SELL_ATR = 1.5;
const MIN_BARS = 60;
export const MAJORS = ['BTC', 'ETH'];
export const VOTE = 'vote';
export const VOTE_BARS = [5, 10, 20, 30, 60, 90, 150, 250, 360];
export const VOTES_NEEDED = 5;
export const VOTE_HISTORY = 1000;
export const VOTE_MAX_SHARE = 0.5;
const VOTE_WARMUP = Math.max(...VOTE_BARS);
export const usesVote = (coin, tf) => tf === '1d' && MAJORS.includes(coin);
export const barsFor = (coin, tf) => (usesVote(coin, tf) ? VOTE_HISTORY : 500);
export const HIGH_VOL = { '15m': 1.2, '1h': 2.5, '4h': 4, '1d': 7, '1w': 15 };

export const RULEBOOK = [
  tr('Only closed candles are used. The live, still-forming candle is ignored.', 'Seules les bougies clôturées sont utilisées. La bougie en cours de formation est ignorée.'),
  tr('Up to 7 yes/no checks are scored (trend: 3, momentum: 3, stretch: 1). EMA 200 is skipped if there are fewer than 200 candles.', 'Jusqu’à 7 vérifications oui/non sont comptées (tendance : 3, momentum : 3, extension : 1). L’EMA 200 est ignorée s’il y a moins de 200 bougies.'),
  tr('A timeframe is “bullish” at ≥80% of checks, “bearish” at ≤20%, otherwise “mixed”.', 'Une unité de temps est « haussière » à ≥ 80 % des vérifications, « baissière » à ≤ 20 %, sinon « mitigée ».'),
  tr('BTC and ETH on 1d follow their own rule. Nine trends are measured, over 5, 10, 20, 30, 60, 90, 150, 250 and 360 days. A trend starts when a candle closes above every close of its period. It ends when a candle closes at or below the middle of its price channel; that level only moves up.', 'BTC et ETH en 1j suivent leur propre règle. Neuf tendances sont mesurées, sur 5, 10, 20, 30, 60, 90, 150, 250 et 360 jours. Une tendance commence quand une bougie clôture au-dessus de toutes les clôtures de sa période. Elle finit quand une bougie clôture au milieu de son canal de prix ou en dessous ; ce niveau ne fait que monter.'),
  tr('BTC and ETH on 1d: BUY while at least 5 of the 9 trends are running. Sell at the next open after a daily close leaves fewer than 5. A drop during the day does not sell. At most half of the account per coin.', 'BTC et ETH en 1j : ACHETER tant qu’au moins 5 des 9 tendances sont en cours. Vendre à l’ouverture suivante dès qu’une clôture journalière en laisse moins de 5. Une baisse en cours de journée ne vend pas. Au plus la moitié du compte par crypto.'),
  tr('Everything below applies to the other coins, and to BTC and ETH on the other timeframes.', 'Tout ce qui suit s’applique aux autres cryptos, et à BTC et ETH sur les autres unités de temps.'),
  tr('BUY scenario: the next higher timeframe is bullish AND the last candle closed above the highest price of the 20 candles before it. On 1w, which has no higher timeframe, EMA 20 must be above EMA 50 instead.', 'Scénario ACHETER : l’unité de temps supérieure est haussière ET la dernière bougie a clôturé au-dessus du plus haut des 20 bougies précédentes. En 1 sem., qui n’a pas d’unité supérieure, l’EMA 20 doit être au-dessus de l’EMA 50.'),
  tr('Stop-loss of a BUY = 2.5 × ATR(14) below the close. For a BUY, R is that distance.', 'Stop-loss d’un ACHAT = 2,5 × ATR(14) sous la clôture. Pour un ACHAT, R est cette distance.'),
  tr('No fixed target. After each closed candle, the stop moves up to the lowest price of the last 10 candles. It never moves down. The trade ends when the stop is hit.', 'Pas d’objectif fixe. Après chaque bougie clôturée, le stop remonte au plus bas des 10 dernières bougies. Il ne redescend jamais. Le trade se termine quand le stop est touché.'),
  tr('SELL scenario: at most 20% of checks bullish, RSI above 30 (not selling into an already-oversold crash) and the next higher timeframe not bullish. For spot traders this means “avoid buying / consider reducing”. Shorting is not supported.', 'Scénario VENDRE : au plus 20 % des vérifications haussières, RSI au-dessus de 30 (on ne vend pas dans une chute déjà survendue) et l’unité de temps supérieure pas haussière. Pour un investisseur au comptant, cela veut dire « éviter d’acheter / envisager d’alléger ». La vente à découvert n’est pas prise en charge.'),
  tr('In the track record, a past SELL signal is won if price falls by 2.25 × ATR before it rises by 1.5 × ATR (for a SELL, R = 1.5 × ATR).', 'Dans l’historique, un signal VENDRE passé est gagnant si le prix baisse de 2,25 × ATR avant de monter de 1,5 × ATR (pour une VENTE, R = 1,5 × ATR).'),
  tr('Anything else is WAIT. Not trading is a valid decision.', 'Tout le reste donne ATTENDRE. Ne pas trader est une décision valable.'),
];

const TEST_NOTES = {
  '15m': tr('These rules were not tested on 15-minute candles. Prefer 1d.', 'Ces règles n’ont pas été testées en 15 min. Préférez le 1j.'),
  '1h': tr('These rules were not tested on 1-hour candles. Prefer 1d.', 'Ces règles n’ont pas été testées en 1 h. Préférez le 1j.'),
  '4h': tr('On 4h these rules gained 376% in the 2018–2022 test, then lost 69% in 2023–2024 and 60% in 2025–2026. Prefer 1d.', 'En 4h, ces règles ont gagné 376 % dans le test 2018–2022, puis perdu 69 % en 2023–2024 et 60 % en 2025–2026. Préférez le 1j.'),
  '1d': tr('Experimental signals. In tests, about 2 of these trades in 3 lost, and the 2025–2026 gain came from a single coin. The BTC and ETH rule is better supported.', 'Signaux expérimentaux. Dans les tests, environ 2 de ces trades sur 3 ont perdu, et le gain 2025–2026 venait d’une seule crypto. La règle BTC et ETH est mieux établie.'),
  '1w': tr('On 1w these rules gained 157% in the 2018–2022 test and 90% in 2023–2024, then lost 26% in 2025–2026. Prefer 1d.', 'En 1 sem., ces règles ont gagné 157 % dans le test 2018–2022 et 90 % en 2023–2024, puis perdu 26 % en 2025–2026. Préférez le 1j.'),
};
export const testNote = (tf, coin = '') => (usesVote(coin, tf) ? '' : TEST_NOTES[tf] || '');

export function trendVotes(closes) {
  const trends = VOTE_BARS.map((bars) => ({ bars, exit: null }));
  return closes.map((close, i) => {
    for (const trend of trends) {
      if (i < trend.bars) continue;
      const before = closes.slice(i - trend.bars, i),
        high = Math.max(...before),
        middle = (Math.max(high, close) + Math.min(...before, close)) / 2;
      if (trend.exit == null) trend.exit = close > high ? middle : null;
      else trend.exit = close <= trend.exit ? null : Math.max(trend.exit, middle);
    }
    const exits = trends.map((trend) => trend.exit).filter((x) => x != null).sort((a, b) => b - a);
    return { count: exits.length, on: exits.length >= VOTES_NEEDED, exit: exits[exits.length - VOTES_NEEDED] ?? null };
  });
}

export function analyzeCandles(all, tf, coin = '') {
  const k = all.filter((x) => x.closed);
  const n = k.length;
  if (n < MIN_BARS) return { tf, insufficient: true, n };
  const c = k.map((x) => x.c);
  const e20 = ema(c, 20),
    e50 = ema(c, 50),
    e200 = ema(c, 200);
  const m = macd(c),
    bb = bollinger(c),
    R = rsi(c),
    A = atr(k),
    vAvg = sma(k.map((x) => x.v), 20);
  const i = n - 1,
    last = c[i];
  const r = R[i],
    pb = bb.pctB[i],
    h = m.hist[i],
    hp = m.hist[i - 1];

  const checks = [];
  const add = (group, id, ok, yes, no, why) => checks.push({ group, id, ok, text: ok ? yes : no, why });

  add('Trend', 'p50', last > e50[i], tr('Price is above the EMA 50', 'Le prix est au-dessus de l’EMA 50'), tr('Price is below the EMA 50', 'Le prix est sous l’EMA 50'), tr('The EMA 50 is the medium-term average. Being above it suggests buyers have been in control lately.', 'L’EMA 50 est la moyenne à moyen terme. Être au-dessus suggère que les acheteurs ont eu la main ces derniers temps.'));
  add('Trend', 'x2050', e20[i] > e50[i], tr('EMA 20 is above EMA 50 (short-term uptrend)', 'L’EMA 20 est au-dessus de l’EMA 50 (tendance haussière à court terme)'), tr('EMA 20 is below EMA 50 (short-term downtrend)', 'L’EMA 20 est sous l’EMA 50 (tendance baissière à court terme)'), tr('When the faster average is above the slower one, recent prices are higher than older ones.', 'Quand la moyenne rapide est au-dessus de la lente, les prix récents sont plus hauts que les anciens.'));
  if (e200[i] != null)
    add('Trend', 'p200', last > e200[i], tr('Price is above the EMA 200 (long-term uptrend)', 'Le prix est au-dessus de l’EMA 200 (tendance haussière à long terme)'), tr('Price is below the EMA 200 (long-term downtrend)', 'Le prix est sous l’EMA 200 (tendance baissière à long terme)'), tr('The EMA 200 is a classic long-term trend line. Many traders only buy above it.', 'L’EMA 200 est la ligne de tendance long terme classique. Beaucoup de traders n’achètent qu’au-dessus.'));
  add('Momentum', 'macd', h > 0, tr('MACD histogram is positive (momentum up)', 'L’histogramme MACD est positif (momentum haussier)'), tr('MACD histogram is negative (momentum down)', 'L’histogramme MACD est négatif (momentum baissier)'), tr('Positive means the short-term average is pulling away upward from the longer one.', 'Positif signifie que la moyenne courte s’écarte vers le haut de la moyenne longue.'));
  add('Momentum', 'macdR', h > hp, tr('MACD histogram is rising (momentum improving)', 'L’histogramme MACD monte (le momentum s’améliore)'), tr('MACD histogram is falling (momentum fading)', 'L’histogramme MACD baisse (le momentum faiblit)'), tr('Whether momentum is getting stronger or weaker compared with the previous candle.', 'Le momentum se renforce-t-il ou s’affaiblit-il par rapport à la bougie précédente ?'));
  add(
    'Momentum',
    'rsi',
    r >= 50 && r < 70,
    tr(`RSI ${r.toFixed(0)} is in the healthy bullish zone (50–70)`, `RSI ${r.toFixed(0)} dans la zone haussière saine (50–70)`),
    r >= 70 ? tr(`RSI ${r.toFixed(0)} is overbought (70+): the move is stretched`, `RSI ${r.toFixed(0)} suracheté (70+) : le mouvement est tendu`) : tr(`RSI ${r.toFixed(0)} is below 50: sellers have had the upper hand`, `RSI ${r.toFixed(0)} sous 50 : les vendeurs ont eu l’avantage`),
    tr('RSI between 50 and 70 means buyers lead without being over-excited.', 'Un RSI entre 50 et 70 signifie que les acheteurs mènent sans excès d’euphorie.')
  );
  add(
    'Stretch',
    'bb',
    pb < 0.9,
    tr(`Price is not stretched at the upper Bollinger Band (%B ${pb.toFixed(2)})`, `Le prix n’est pas collé à la bande de Bollinger haute (%B ${pb.toFixed(2)})`),
    tr(`Price is stretched at/above the upper Bollinger Band (%B ${pb.toFixed(2)})`, `Le prix est collé à / au-dessus de la bande de Bollinger haute (%B ${pb.toFixed(2)})`),
    tr('Buying right at the top of the band often means buying after the move already happened.', 'Acheter tout en haut de la bande, c’est souvent acheter après que le mouvement a déjà eu lieu.')
  );

  const score = checks.filter((x) => x.ok).length,
    tot = checks.length,
    ratio = score / tot;
  const rawDir = ratio >= 0.8 ? 1 : ratio <= 0.2 ? -1 : 0;
  const atrV = A[i];
  return {
    tf,
    n,
    k,
    last,
    ts: k[i].t,
    closeTs: k[i].ct,
    checks,
    score,
    tot,
    ratio,
    rawDir,
    rsi: r,
    rsiPrev: R[i - 1],
    macd: { line: m.line[i], signal: m.signal[i], hist: h, histPrev: hp },
    ema: { e20: e20[i], e50: e50[i], e200: e200[i] },
    bb: { upper: bb.upper[i], lower: bb.lower[i], mid: bb.mid[i], pctB: pb, width: bb.width[i], widthAvg: avg(bb.width.slice(-120).filter((x) => x != null)) },
    atr: atrV,
    atrPct: (atrV / last) * 100,
    vol: k[i].v,
    volAvg: vAvg[i],
    votes: usesVote(coin, tf) ? trendVotes(c) : null,
    prevHigh: highBefore(k, i),
    swingLow: Math.min(...k.slice(-20).map((x) => x.l)),
    swingHigh: Math.max(...k.slice(-20).map((x) => x.h)),
    series: { c, e20, e50, e200, rsi: R, macd: m, bb, atr: A },
  };
}

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

const highBefore = (k, i) => Math.max(...k.slice(Math.max(0, i - BREAKOUT_BARS), i).map((x) => x.h));

export const lowestLow = (k, i) => Math.min(...k.slice(Math.max(0, i - TRAIL_BARS + 1), i + 1).map((x) => x.l));

function higherDirAt(higher, closeTs) {
  if (!higher || higher.insufficient) return 0;
  const j = higher.k.findLastIndex((x) => x.ct <= closeTs);
  return j < MIN_BARS - 1 ? 0 : rawAt(higher.series, j).dir;
}

const canEnter = (vote, close) => vote.on && vote.exit < close;

function signalAt(r, higher, i) {
  if (r.votes) return canEnter(r.votes[i], r.k[i].c) ? 1 : 0;
  const { k, series: s } = r,
    hDir = higherDirAt(higher, k[i].ct);
  const bigTrendUp = HIGHER[r.tf] ? hDir > 0 : s.e20[i] > s.e50[i];
  if (bigTrendUp && k[i].c > highBefore(k, i)) return 1;
  return rawAt(s, i).dir < 0 && s.rsi[i] > 30 && hDir <= 0 ? -1 : 0;
}

export function verdict(r, higher) {
  const i = r.n - 1,
    dir = signalAt(r, higher, i),
    hDir = higherDirAt(higher, r.closeTs);
  const label = dir > 0 ? tr('BUY scenario', 'Scénario ACHETER') : dir < 0 ? tr('SELL scenario', 'Scénario VENDRE') : tr('WAIT', 'ATTENDRE');
  return { dir, label, reasons: dir ? [] : r.votes ? voteReasons(r) : waitReasons(r, hDir, higher), higherDir: hDir };
}

function voteReasons(r) {
  const { count, on, exit } = r.votes[r.n - 1];
  if (on) return [tr(`${count} of 9 trends are running, but the last close is already at the exit price (${fmtPrice(exit)}). No new buy.`, `${count} tendances sur 9 sont en cours, mais la dernière clôture est déjà au prix de sortie (${fmtPrice(exit)}). Pas de nouvel achat.`)];
  return [tr(`Only ${count} of 9 trends ${count === 1 ? 'is' : 'are'} running and the rule needs ${VOTES_NEEDED}. It stays in cash, and sells if you hold.`, `Seulement ${count} tendance${count > 1 ? 's' : ''} sur 9 en cours, et il en faut ${VOTES_NEEDED}. La règle reste en argent, et vend si vous en détenez.`)];
}

const knowsTrend = (higher, closeTs) => !!higher && !higher.insufficient && higher.k.findLastIndex((x) => x.ct <= closeTs) >= MIN_BARS - 1;

function waitReasons(r, hDir, higher) {
  const hi = HIGHER[r.tf];
  if (r.rawDir < 0)
    return [
      hDir > 0
        ? tr(`The bigger picture (${hi}) is still bullish, so this may just be a dip within an up-trend.`, `La vue d’ensemble (${tfShort(hi)}) reste haussière : ce n’est peut-être qu’un creux dans une tendance haussière.`)
        : tr(`RSI is ${r.rsi.toFixed(0)} (oversold). After a big drop, selling now is often selling late.`, `Le RSI est à ${r.rsi.toFixed(0)} (survendu). Après une forte baisse, vendre maintenant, c’est souvent vendre trop tard.`),
    ];
  const reasons = [];
  if (hi && !knowsTrend(higher, r.closeTs)) reasons.push(tr(`Not enough ${hi} history (${MIN_BARS} closed candles needed) to know the bigger trend, so the rules do not buy.`, `Pas assez d’historique en ${tfShort(hi)} (il faut ${MIN_BARS} bougies clôturées) pour connaître la grande tendance : les règles n’achètent donc pas.`));
  else if (hi && hDir <= 0) reasons.push(tr(`The bigger picture (${hi}) is not bullish. The rules only buy when it is.`, `La vue d’ensemble (${tfShort(hi)}) n’est pas haussière. Les règles n’achètent que lorsqu’elle l’est.`));
  if (!hi && r.ema.e20 <= r.ema.e50) reasons.push(tr('EMA 20 is not above EMA 50, so the long trend is not up.', 'L’EMA 20 n’est pas au-dessus de l’EMA 50 : la tendance longue n’est pas haussière.'));
  if (r.last <= r.prevHigh) reasons.push(tr(`No breakout: the last close is not above the highest price of the ${BREAKOUT_BARS} candles before it (${fmtPrice(r.prevHigh)}).`, `Pas de cassure : la dernière clôture n’est pas au-dessus du plus haut des ${BREAKOUT_BARS} bougies précédentes (${fmtPrice(r.prevHigh)}).`));
  return reasons;
}

const buyStop = (close, atr) => Math.max(close - STOP_ATR * atr, close * 0.02);

export function levels(r, dir) {
  const L = r.last;
  if (dir > 0) return r.votes ? { entry: L, stop: r.votes[r.n - 1].exit, trail: VOTE } : { entry: L, stop: buyStop(L, r.atr), trail: r.tf };
  if (dir < 0) return { entry: L, invalid: L + SELL_ATR * r.atr, support: r.swingLow };
  return { entry: L, watchUp: r.swingHigh, watchDown: r.swingLow };
}

export function rawAt(s, i) {
  const c = s.c;
  if (i < 1 || s.e50[i] == null || s.e20[i] == null || s.macd.hist[i] == null || s.macd.hist[i - 1] == null || s.rsi[i] == null || s.bb.pctB[i] == null) return null;
  const ok = [c[i] > s.e50[i], s.e20[i] > s.e50[i]];
  if (s.e200[i] != null) ok.push(c[i] > s.e200[i]);
  ok.push(s.macd.hist[i] > 0, s.macd.hist[i] > s.macd.hist[i - 1], s.rsi[i] >= 50 && s.rsi[i] < 70, s.bb.pctB[i] < 0.9);
  const score = ok.filter(Boolean).length,
    ratio = score / ok.length;
  return { score, tot: ok.length, ratio, dir: ratio >= 0.8 ? 1 : ratio <= 0.2 ? -1 : 0 };
}

function followBuy(r, i, fee) {
  const { k, series } = r,
    entry = k[i + 1].o,
    first = buyStop(k[i].c, series.atr[i]);
  if (first >= entry) return null;
  let stop = first;
  for (let j = i + 1; j < k.length; j++) {
    if (k[j].l <= stop) {
      const exit = j > i + 1 ? Math.min(k[j].o, stop) : stop;
      return { entry, j, res: (exit - entry - fee * (entry + exit)) / (entry - first) };
    }
    stop = Math.max(stop, lowestLow(k, j));
  }
  return { entry, j: k.length, res: null };
}

function followVote({ k, votes }, i, fee) {
  const entry = k[i + 1].o,
    out = votes.findIndex((vote, j) => j > i && !vote.on);
  if (out < 0) return { entry, j: k.length, res: null };
  const exit = k[out + 1]?.o ?? k[out].c;
  return { entry, j: out + 1, res: (exit / entry) * (1 - fee) ** 2 - 1 };
}

function followSell(r, i, fee) {
  const { k, series } = r,
    entry = k[i].c,
    R = SELL_ATR * series.atr[i],
    feeR = (fee * entry * 2) / R;
  for (let j = i + 1; j < k.length; j++) {
    if (k[j].h >= entry + R) return { entry, j, res: -1 - feeR };
    if (k[j].l <= entry - 1.5 * R) return { entry, j, res: 1.5 - feeR };
  }
  return { entry, j: k.length, res: null };
}

export function trackRecord(r, higher, dir, fee = 0.001) {
  const { k } = r,
    first = Math.min(r.votes ? VOTE_WARMUP : MIN_BARS - 1, k.length - 1),
    out = { signals: 0, wins: 0, losses: 0, open: 0, netR: 0, growth: 1, from: k[first].t };
  for (let i = first; i < k.length - 1; i++) {
    if (signalAt(r, higher, i) !== dir) continue;
    const trade = dir < 0 ? followSell(r, i, fee) : r.votes ? followVote(r, i, fee) : followBuy(r, i, fee);
    if (!trade) continue;
    out.signals++;
    if (trade.res == null) out.open++;
    else {
      out[trade.res > 0 ? 'wins' : 'losses']++;
      if (r.votes) out.growth *= 1 + trade.res;
      else out.netR += trade.res;
    }
    i = trade.j - 1;
  }
  return out;
}
