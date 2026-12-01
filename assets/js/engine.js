/* Rules-based technical analysis. Deterministic, transparent, no probabilities.
   Uses CLOSED candles only, so the result does not flicker with the live candle. */

import { ema, rsi, macd, bollinger, atr, sma } from './indicators.js';
import { tr, tfShort } from './i18n.js';

export const HIGHER = { '15m': '1h', '1h': '4h', '4h': '1d', '1d': '1w', '1w': null };
/** ATR% above which a timeframe counts as "very volatile" (rough, fixed thresholds). */
export const HIGH_VOL = { '15m': 1.2, '1h': 2.5, '4h': 4, '1d': 7, '1w': 15 };

export const RULEBOOK = [
  tr('Only closed candles are used. The live, still-forming candle is ignored.', 'Seules les bougies clôturées sont utilisées. La bougie en cours de formation est ignorée.'),
  tr('Up to 7 yes/no checks are scored (trend: 3, momentum: 3, stretch: 1). EMA 200 is skipped if there are fewer than 200 candles.', 'Jusqu’à 7 vérifications oui/non sont comptées (tendance : 3, momentum : 3, extension : 1). L’EMA 200 est ignorée s’il y a moins de 200 bougies.'),
  tr('BUY scenario: at least 80% of checks bullish, RSI below 70 (not chasing an overbought move) and the next higher timeframe not bearish.', 'Scénario ACHETER : au moins 80 % des vérifications haussières, RSI sous 70 (on ne court pas après un mouvement suracheté) et l’unité de temps supérieure pas baissière.'),
  tr('SELL scenario: at most 20% of checks bullish, RSI above 30 (not selling into an already-oversold crash) and the next higher timeframe not bullish. For spot traders this means “avoid buying / consider reducing”. Shorting is not supported.', 'Scénario VENDRE : au plus 20 % des vérifications haussières, RSI au-dessus de 30 (on ne vend pas dans une chute déjà survendue) et l’unité de temps supérieure pas haussière. Pour un investisseur au comptant, cela veut dire « éviter d’acheter / envisager d’alléger ». La vente à découvert n’est pas prise en charge.'),
  tr('Anything else is WAIT. Not trading is a valid decision.', 'Tout le reste donne ATTENDRE. Ne pas trader est une décision valable.'),
  tr('Stop-loss distance = 1.5 × ATR(14). Targets = 1.5R and 3R, where R is the stop distance.', 'Distance du stop-loss = 1,5 × ATR(14). Objectifs = 1,5R et 3R, où R est la distance du stop.'),
  tr('A timeframe is “bullish” at ≥80% of checks, “bearish” at ≤20%, otherwise “mixed”.', 'Une unité de temps est « haussière » à ≥ 80 % des vérifications, « baissière » à ≤ 20 %, sinon « mitigée ».'),
];

export function analyzeCandles(all, tf) {
  const k = all.filter((x) => x.closed);
  const n = k.length;
  if (n < 60) return { tf, insufficient: true, n };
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
    swingLow: Math.min(...k.slice(-20).map((x) => x.l)),
    swingHigh: Math.max(...k.slice(-20).map((x) => x.h)),
    series: { c, e20, e50, e200, rsi: R, macd: m, bb, atr: A },
  };
}

const avg = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : null);

/** Final verdict for one timeframe given the higher-timeframe result (may be null). */
export function verdict(r, higher) {
  const reasons = [];
  let dir = 0;
  const hDir = higher && !higher.insufficient ? higher.rawDir : 0;
  if (r.rawDir === 1) {
    if (r.rsi >= 70) reasons.push(tr(`RSI is ${r.rsi.toFixed(0)} (overbought). The rules do not chase a stretched move. Waiting for a pullback is the disciplined choice.`, `Le RSI est à ${r.rsi.toFixed(0)} (suracheté). Les règles ne courent pas après un mouvement tendu. Attendre un repli est le choix discipliné.`));
    else if (hDir === -1) reasons.push(tr(`The bigger picture (${higher.tf}) is bearish. Buying against the larger trend is a common beginner mistake.`, `La vue d’ensemble (${tfShort(higher.tf)}) est baissière. Acheter contre la grande tendance est une erreur de débutant classique.`));
    else dir = 1;
  } else if (r.rawDir === -1) {
    if (r.rsi <= 30) reasons.push(tr(`RSI is ${r.rsi.toFixed(0)} (oversold). After a big drop, selling now is often selling late.`, `Le RSI est à ${r.rsi.toFixed(0)} (survendu). Après une forte baisse, vendre maintenant, c’est souvent vendre trop tard.`));
    else if (hDir === 1) reasons.push(tr(`The bigger picture (${higher.tf}) is still bullish, so this may just be a dip within an up-trend.`, `La vue d’ensemble (${tfShort(higher.tf)}) reste haussière : ce n’est peut-être qu’un creux dans une tendance haussière.`));
    else dir = -1;
  } else reasons.push(tr(`Only ${r.score} of ${r.tot} checks are bullish. The indicators disagree, so there is no clear setup.`, `Seulement ${r.score} vérifications haussières sur ${r.tot}. Les indicateurs se contredisent : pas de configuration claire.`));
  const label = dir > 0 ? tr('BUY scenario', 'Scénario ACHETER') : dir < 0 ? tr('SELL scenario', 'Scénario VENDRE') : tr('WAIT', 'ATTENDRE');
  return { dir, label, reasons, higherDir: hDir };
}

export function levels(r, dir) {
  const R = 1.5 * r.atr,
    L = r.last;
  if (dir > 0) return { entry: L, stop: L - R, t1: L + 1.5 * R, t2: L + 3 * R, R, structStop: r.swingLow };
  if (dir < 0) return { entry: L, invalid: L + R, support: r.swingLow, R };
  return { entry: L, watchUp: r.swingHigh, watchDown: r.swingLow, R };
}

/** The same 7 checks evaluated at any candle index i (used for the history replay and the scanner). */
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

/**
 * Track record: replay every past BUY (dir 1) or SELL (dir -1) signal of these rules on this coin (same timeframe, closed candles).
 * Entry = close of the signal candle, stop = 1.5 ATR against the signal, target = 1.5R in its favour.
 * For SELL this measures whether price really fell to the target before rising to the stop.
 * If stop and target fall inside the same later candle, the stop counts (cautious). Fees: 0.1% per side.
 * The higher-timeframe filter is not applied in the replay (stated in the UI). Trades never overlap.
 */
export function trackRecord(r, dir = 1, fee = 0.001) {
  const k = r.k,
    s = r.series,
    n = k.length;
  const out = { signals: 0, wins: 0, losses: 0, open: 0, netR: 0, trades: [], from: null, to: k[n - 1].t };
  for (let i = 1; i < n - 1; i++) {
    const v = rawAt(s, i);
    if (!v || v.dir !== dir || s.atr[i] == null || (dir === 1 ? s.rsi[i] >= 70 : s.rsi[i] <= 30)) continue;
    if (out.from == null) out.from = k[i].t;
    const entry = k[i].c,
      R = 1.5 * s.atr[i],
      stop = entry - dir * R,
      tgt = entry + dir * 1.5 * R;
    const feeR = (fee * (entry * 2)) / R;
    let j = i + 1,
      res = null;
    for (; j < n; j++) {
      if (dir === 1 ? k[j].l <= stop : k[j].h >= stop) {
        res = -1 - feeR;
        break;
      }
      if (dir === 1 ? k[j].h >= tgt : k[j].l <= tgt) {
        res = 1.5 - feeR;
        break;
      }
    }
    out.signals++;
    if (res == null) {
      out.open++;
      out.trades.push({ t: k[i].t, entry, res: null });
      break;
    }
    if (res > 0) out.wins++;
    else out.losses++;
    out.netR += res;
    out.trades.push({ t: k[i].t, entry, res, exitT: k[j].t });
    i = j;
  }
  if (out.from == null) out.from = k[0].t;
  return out;
}