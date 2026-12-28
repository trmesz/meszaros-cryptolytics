import { $, esc, fmtPrice, fmtPct, fmtNum, fmtDateTime, TF, TF_LIST, isNum } from '../util.js';
import { getKlines, srcLine, errorBox } from '../data.js';
import { explain, explainText, term, toast } from '../ui.js';
import { focus, setFocus, onFocus } from '../focus.js';
import { onAccount, candleStart } from '../account.js';
import { openTicket } from '../ticket.js';
import { heldHtml } from './paper.js';
import { autoTick } from './checklist.js';
import { analyzeCandles, verdict, levels, testNote, barsFor, TRAIL_BARS, VOTE_BARS, VOTES_NEEDED, HIGHER, HIGH_VOL, RULEBOOK } from '../engine.js';
import { LWC, makeChart, COLORS, candleData, lineData, priceLineData, priceFormatFor, toSec } from '../chartkit.js';
import { toShown } from '../currency.js';
import { tr, tfShort } from '../i18n.js';

const STALE = 5 * 60e3;
let root, coin, tf, chart = null, last = null, verdictNow = null, chartOpen = false, reqId = 0;

export const analysis = {
  init(sec) {
    root = sec;
    $('.body', root).innerHTML = `
      <div id="aOut" aria-live="polite"></div>
      <div class="card"><details><summary class="linkbtn" style="font-size:15px">${tr('The rule book (exactly how the verdict is decided)', 'Le règlement (exactement comment le verdict est décidé)')}</summary>
        <p class="sub">${tr(
          'Every number is calculated in your browser from real, closed Binance candles using fixed rules you can read below. Nothing is predicted by AI, and no “probability of profit” is invented.',
          'Chaque chiffre est calculé dans votre navigateur à partir de vraies bougies Binance clôturées, avec des règles fixes que vous pouvez lire plus bas. Rien n’est prédit par une IA, et aucune « probabilité de gain » n’est inventée.'
        )}</p><ol>${RULEBOOK.map((r) => `<li>${esc(r)}</li>`).join('')}</ol>
        <p class="note">${tr(
          'These rules are a teaching tool. They are simple on purpose and will often be wrong. No set of indicators predicts the future.',
          'Ces règles sont un outil pédagogique. Elles sont volontairement simples et se tromperont souvent. Aucun ensemble d’indicateurs ne prédit l’avenir.'
        )}</p></details></div>`;
    root.addEventListener('click', (e) => {
      if (e.target.id === 'aRetry') run();
      if (e.target.closest('[data-test]')) testTrade();
      const tfb = e.target.closest('[data-tf]');
      if (tfb) setFocus({ tf: tfb.dataset.tf });
    });
    onFocus(follow);
    onAccount(renderHeld);
  },
  show() {
    if (last && Date.now() - last.fetched > STALE) last = null;
    follow();
  },
};

function follow() {
  const f = focus();
  if (root.hidden || (last?.coin === f.coin && f.tf === tf)) return;
  ({ coin, tf } = f);
  if (last?.coin === coin) render(last.res);
  else run();
}

function testTrade() {
  if (last && candleStart(Date.now(), tf) > candleStart(last.started, tf)) {
    toast(tr('A new candle has closed since this verdict. Working it out again.', 'Une nouvelle bougie a clôturé depuis ce verdict. Nouveau calcul en cours.'));
    return run();
  }
  const { dir, lv } = verdictNow || {};
  openTicket(dir > 0 ? { sym: coin, sl: lv.stop, trail: lv.trail, source: 'Analysis page scenario' } : { sym: coin });
}

const voteText = ({ votes, n }) =>
  tr(
    `<b>${votes[n - 1].count} of ${VOTE_BARS.length} trends are running</b> on ${esc(coin)}, daily candles. The rule needs ${VOTES_NEEDED}.`,
    `<b>${votes[n - 1].count} tendance${votes[n - 1].count > 1 ? 's' : ''} sur ${VOTE_BARS.length} en cours</b> pour ${esc(coin)}, bougies journalières. Il en faut ${VOTES_NEEDED}.`
  );

function buyText(r) {
  if (r.votes)
    return tr(
      'Most trends of this coin, from 5 to 360 days, point up. The rule holds the coin as long as they do, and sells after a daily close below the exit price. About 2 of these trades in 3 lose a little; a few long rises make the gain.',
      'La plupart des tendances de cette crypto, de 5 à 360 jours, vont vers le haut. La règle garde la crypto tant que cela dure, et vend après une clôture journalière sous le prix de sortie. Environ 2 de ces trades sur 3 perdent un peu ; quelques longues hausses font le gain.'
    );
  const trend = HIGHER[tf] ? tr('The bigger timeframe is bullish', 'L’unité de temps supérieure est haussière') : tr('EMA 20 is above EMA 50', 'L’EMA 20 est au-dessus de l’EMA 50');
  return (
    trend +
    tr(
      ` and price just closed above its 20 previous candles (${fmtPrice(r.prevHigh)}). This is a <i>scenario</i>: a situation where a rules-based trader might consider a small, planned buy with a stop-loss.`,
      ` et le prix vient de clôturer au-dessus de ses 20 bougies précédentes (${fmtPrice(r.prevHigh)}). C’est un <i>scénario</i> : une situation où un trader discipliné pourrait envisager un petit achat planifié avec un stop-loss.`
    )
  );
}

function renderStrip(r) {
  const { dir } = verdictNow,
    c = dir > 0 ? 'buy' : dir < 0 ? 'sell' : 'wait';
  $('#cVerdict').innerHTML = `<div class="strip ${c}"><span class="sig ${c}">${dir > 0 ? tr('BUY', 'ACHETER') : dir < 0 ? tr('SELL', 'VENDRE') : tr('WAIT', 'ATTENDRE')}</span>
    <span class="strip-txt">${r.votes ? voteText(r) : tr(`${r.score} of ${r.tot} checks bullish on ${esc(coin)} (${tf})`, `${r.score} vérifications haussières sur ${r.tot} pour ${esc(coin)} (${tfShort(tf)})`)} <span class="strip-links"><button type="button" class="linkbtn" data-go="analysis">${tr('See why', 'Voir pourquoi')}</button> <button type="button" class="linkbtn" data-go="whatif">${tr('What if I had bought?', 'Et si j’avais acheté ?')}</button></span></span>
    <button type="button" class="btn ${dir > 0 ? '' : 'alt'}" id="cTest">${dir > 0 ? tr('Test this trade', 'Tester ce trade') : tr('Test a trade', 'Tester un trade')}</button></div>
    <div class="held" id="cHeld" hidden></div>`;
  $('#cTest').onclick = testTrade;
  renderHeld();
}

function renderHeld() {
  const el = $('#cHeld');
  if (!el || !verdictNow) return;
  const html = heldHtml(coin, verdictNow.dir);
  if (el.contains(document.activeElement) && html) return;
  el.innerHTML = html;
  el.hidden = !html;
}

async function run() {
  const my = ++reqId,
    started = Date.now();
  last = verdictNow = null;
  $('#cVerdict').innerHTML = '';
  const out = $('#aOut');
  out.innerHTML = `<div class="card"><div class="loading">${tr('Fetching candles for 5 timeframes and calculating…', 'Récupération des bougies sur 5 unités de temps et calcul…')}</div></div>`;
  try {
    const sets = await Promise.all(TF_LIST.map((t) => getKlines(coin, t, { limit: barsFor(coin, t) })));
    if (my !== reqId) return;
    const res = {};
    TF_LIST.forEach((t, i) => (res[t] = analyzeCandles(sets[i], t, coin)));
    last = { coin, res, started, fetched: Date.now() };
    render(res);
    autoTick({ htf: true });
  } catch (e) {
    if (my !== reqId) return;
    out.innerHTML = `<div class="card">${errorBox(e.code === 400 ? tr(`${coin} is not traded against USDT on Binance.`, `${coin} n’est pas échangé contre l’USDT sur Binance.`) : e.message, 'aRetry')}</div>`;
  }
}

function dirWord(d) {
  return d > 0 ? `<span class="up">${tr('bullish', 'haussier')}</span>` : d < 0 ? `<span class="down">${tr('bearish', 'baissier')}</span>` : `<span class="warn">${tr('mixed', 'mitigé')}</span>`;
}

const GROUP = { Trend: tr('Trend', 'Tendance'), Momentum: tr('Momentum', 'Momentum'), Stretch: tr('Stretch', 'Extension') };

function render(res) {
  const r = res[tf];
  const out = $('#aOut');
  if (r.insufficient) {
    verdictNow = null;
    $('#cVerdict').innerHTML = '';
    out.innerHTML = `<div class="card"><p class="warn">${tr(
      `Only ${r.n} closed ${tf} candles exist for ${esc(coin)}. That is not enough history for reliable indicators (need 60+). Try a shorter timeframe.`,
      `Il n’existe que ${r.n} bougies ${tfShort(tf)} clôturées pour ${esc(coin)}. Ce n’est pas assez d’historique pour des indicateurs fiables (il en faut 60+). Essayez une unité de temps plus courte.`
    )}</p></div>`;
    return;
  }
  const hi = HIGHER[tf] ? res[HIGHER[tf]] : null;
  const v = verdict(r, hi);
  const lv = levels(r, v.dir);
  verdictNow = { dir: v.dir, lv };
  renderStrip(r);
  const cls = v.dir > 0 ? 'buy' : v.dir < 0 ? 'sell' : 'wait';
  const decides = !r.votes && v.dir <= 0;
  const volHigh = r.atrPct > HIGH_VOL[tf];
  const pf = (x) => fmtPrice(x);
  const candlesWord = tr(`${TF[tf].per} candles`, `bougies ${TF[tf].per}`);

  const checksHtml = ['Trend', 'Momentum', 'Stretch']
    .map((g) => {
      const items = r.checks.filter((c) => c.group === g);
      if (!items.length) return '';
      return `<h3>${GROUP[g]}</h3><ul class="checks">${items
        .map(
          (c) =>
            `<li><span class="ic ${c.ok ? 'up' : 'down'}" aria-hidden="true">${c.ok ? '✓' : '✗'}</span><div><span class="sr-only">${c.ok ? tr('Bullish:', 'Haussier :') : tr('Bearish:', 'Baissier :')}</span>${esc(c.text)}<div class="note b-only" style="margin:2px 0 0">${esc(
              c.why
            )}</div></div></li>`
        )
        .join('')}</ul>`;
    })
    .join('');

  const rsiRead =
    r.rsi >= 70
      ? tr('Overbought: price rose a lot, fast. Not a sell signal by itself, but sharp pullbacks are common.', 'Suracheté : le prix a beaucoup monté, vite. Ce n’est pas un signal de vente à lui seul, mais les replis brusques sont fréquents.')
      : r.rsi >= 50
      ? tr('Healthy bullish zone: buyers lead without being over-excited.', 'Zone haussière saine : les acheteurs mènent sans excès d’euphorie.')
      : r.rsi > 30
      ? tr('Weak: sellers have had the upper hand recently.', 'Faible : les vendeurs ont eu l’avantage récemment.')
      : tr('Oversold: price fell a lot, fast. Not a buy signal by itself; falls can continue.', 'Survendu : le prix a beaucoup baissé, vite. Ce n’est pas un signal d’achat à lui seul ; la baisse peut continuer.');
  const crossed = Math.sign(r.macd.hist) !== Math.sign(r.macd.histPrev);
  const up = r.macd.hist > 0,
    better = r.macd.hist > r.macd.histPrev;
  const macdRead =
    tr(`${up ? 'Momentum is up' : 'Momentum is down'} and ${better ? 'improving' : 'fading'}`, `${up ? 'Le momentum est haussier' : 'Le momentum est baissier'} et ${better ? 's’améliore' : 's’essouffle'}`) +
    (crossed
      ? tr(
          `. The histogram just crossed ${up ? 'above' : 'below'} zero (a fresh ${up ? 'bullish' : 'bearish'} crossover).`,
          `. L’histogramme vient de passer ${up ? 'au-dessus' : 'en dessous'} de zéro (un nouveau croisement ${up ? 'haussier' : 'baissier'}).`
        )
      : '.');
  const pctFrom = (x) => (isNum(x) ? ((r.last - x) / x) * 100 : null);
  const emaRows = [
    ['EMA 20', r.ema.e20, COLORS.ema20],
    ['EMA 50', r.ema.e50, COLORS.ema50],
    ['EMA 200', r.ema.e200, COLORS.ema200],
  ]
    .filter((x) => isNum(x[1]))
    .map((x) => {
      const p = fmtPct(Math.abs(pctFrom(x[1])), 1, false),
        ab = pctFrom(x[1]) >= 0;
      return `<div><b style="color:${x[2]}">${x[0]}</b> ${pf(x[1])} · ${tr(`price is ${p} ${ab ? 'above' : 'below'}`, `le prix est ${p} ${ab ? 'au-dessus' : 'en dessous'}`)}</div>`;
    })
    .join('');
  const squeeze = isNum(r.bb.width) && isNum(r.bb.widthAvg) && r.bb.width < r.bb.widthAvg * 0.6;
  const bbRead =
    (r.bb.pctB > 1
      ? tr('Price is above the upper band: very stretched upward.', 'Le prix est au-dessus de la bande haute : très tendu vers le haut.')
      : r.bb.pctB > 0.8
      ? tr('Price is near the upper band: stretched upward.', 'Le prix est proche de la bande haute : tendu vers le haut.')
      : r.bb.pctB < 0
      ? tr('Price is below the lower band: very stretched downward.', 'Le prix est sous la bande basse : très tendu vers le bas.')
      : r.bb.pctB < 0.2
      ? tr('Price is near the lower band: stretched downward.', 'Le prix est proche de la bande basse : tendu vers le bas.')
      : tr('Price is inside the band, not stretched.', 'Le prix est à l’intérieur des bandes, sans excès.')) +
    (squeeze ? tr(' The bands are unusually narrow (a “squeeze”): a big move often follows, in either direction.', ' Les bandes sont anormalement serrées (un « squeeze ») : un gros mouvement suit souvent, dans un sens ou dans l’autre.') : '');
  const volRatio = r.volAvg ? r.vol / r.volAvg : null;

  out.innerHTML = `
    <div class="card hl">
      <div class="verdict ${cls}">
        <div class="big ${v.dir > 0 ? 'up' : v.dir < 0 ? 'down' : 'warn'}">${v.label}</div>
        <div style="flex:1;min-width:200px">${r.votes ? voteText(r) : tr(`<b>${r.score} of ${r.tot} checks are bullish</b> on ${esc(coin)} ${candlesWord}.`, `<b>${r.score} vérifications haussières sur ${r.tot}</b> pour ${esc(coin)}, ${candlesWord}.`)}
          <div class="meter" aria-hidden="true" style="margin:6px 0">${r.votes ? VOTE_BARS.map((_, i) => `<b class="${i < r.votes[r.n - 1].count ? 'on' : ''}"></b>`).join('') : r.checks.map((c) => `<b class="${c.ok ? 'on' : 'off'}"></b>`).join('')}</div>
          <span class="note">${tr('This describes the trend. It is <b>not</b> a probability of profit.', 'Cela décrit la tendance. Ce n’est <b>pas</b> une probabilité de gain.')}</span></div>
      </div>
      ${v.reasons.length ? `<div class="info"><b>${tr('Why WAIT:', 'Pourquoi ATTENDRE :')}</b> ${v.reasons.map(esc).join(' ')}</div>` : ''}
      <p>${
        v.dir > 0
          ? buyText(r)
          : v.dir < 0
          ? tr(
              'Most checks point down and the bigger timeframe does not disagree. For a spot trader that means: <b>avoid new buys</b>, and if you hold this coin, think about where you would reduce. This app does not support short-selling.',
              'La plupart des vérifications pointent vers le bas et l’unité de temps supérieure n’est pas en désaccord. Pour un investisseur au comptant, cela veut dire : <b>évitez de nouveaux achats</b>, et si vous détenez cette crypto, réfléchissez à l’endroit où vous allégeriez. Cette application ne gère pas la vente à découvert.'
            )
          : tr('The signals do not line up. Professional traders spend most of their time waiting. <b>No trade is a valid position.</b>', 'Les signaux ne sont pas alignés. Les traders professionnels passent la plupart de leur temps à attendre. <b>Ne pas trader est une position valable.</b>')
      }</p>
      ${v.dir > 0 && testNote(tf, coin) ? `<p class="warn">⚠ ${testNote(tf, coin)}</p>` : ''}
      ${explainText(
        tr(
          `<p><b>BUY scenario</b> = the bigger trend is up and price breaks above its recent high. BTC and ETH on 1d use their own rule instead: at least 5 of 9 trends running. <b>SELL scenario</b> = most checks point down and the bigger trend is not up. <b>WAIT</b> = everything else. These are rule outputs, not advice and not predictions. Always size the trade with the ${term('stoploss', 'stop-loss')} first.</p>`,
          `<p><b>Scénario ACHETER</b> = la grande tendance est haussière et le prix dépasse son récent plus haut. BTC et ETH en 1j ont leur propre règle : au moins 5 tendances sur 9 en cours. <b>Scénario VENDRE</b> = la plupart des vérifications pointent vers le bas et la grande tendance n’est pas haussière. <b>ATTENDRE</b> = tout le reste. Ce sont des résultats de règles, ni des conseils ni des prédictions. Dimensionnez toujours le trade à partir du ${term('stoploss', 'stop-loss')} d’abord.</p>`
        ),
        tr('What do BUY / SELL / WAIT mean here?', 'Que veulent dire ACHETER / VENDRE / ATTENDRE ici ?')
      )}
      <h3>${tr('All timeframes', 'Toutes les unités de temps')}</h3>
      <div class="tfgrid">${TF_LIST.map((t) => {
        const x = res[t];
        return `<div class="${t === tf ? 'sel' : ''}"><button type="button" class="linkbtn" data-tf="${t}" style="text-decoration:none;color:inherit;width:100%"><b>${tfShort(t)}</b>${
          x.insufficient ? `<span class="muted">${tr('n/a', 'n.d.')}</span>` : `${dirWord(x.rawDir)}<br><span class="muted">${x.score}/${x.tot}</span>`
        }</button></div>`;
      }).join('')}</div>
      ${explainText(
        tr(
          `<p>The same rules run on every timeframe. When short and long timeframes agree, the picture is clearer. When they disagree (for example 1h bullish but 1d bearish), the short-term move may just be noise inside a bigger trend.</p>`,
          `<p>Les mêmes règles tournent sur chaque unité de temps. Quand les unités courtes et longues sont d’accord, la situation est plus claire. Quand elles divergent (par exemple 1h haussière mais 1j baissière), le mouvement de court terme n’est peut-être que du bruit dans une tendance plus large.</p>`
        ),
        tr('Why look at several timeframes?', 'Pourquoi regarder plusieurs unités de temps ?')
      )}
    </div>

    <details class="card fold" id="aMore"${chartOpen ? ' open' : ''}><summary><h2>${tr(`${esc(coin)}: RSI and MACD under the candles`, `${esc(coin)} : RSI et MACD sous les bougies`)}</h2></summary>
      <div class="chartbox tall" id="aChart" role="img" aria-label="${tr(
        `${esc(coin)} ${tf} candlestick chart with EMA 20, EMA 50, RSI and MACD panels. Last close ${pf(r.last)}.`,
        `Graphique en bougies ${esc(coin)} ${tfShort(tf)} avec EMA 20, EMA 50, RSI et MACD. Dernière clôture ${pf(r.last)}.`
      )}"></div>
      <div class="legend"><span><i style="border-color:${COLORS.ema20}"></i>EMA 20</span><span><i style="border-color:${COLORS.ema50}"></i>EMA 50</span><span><i class="dot" style="border-color:${COLORS.bb}"></i>Bollinger</span><span>${tr(
      'Middle panel: RSI (lines at 70 and 30)',
      'Panneau du milieu : RSI (lignes à 70 et 30)'
    )}</span><span>${tr('Bottom panel: MACD', 'Panneau du bas : MACD')} (<i style="border-color:${COLORS.ema20}"></i>MACD, <i style="border-color:${COLORS.ema50}"></i>${tr('signal, bars = histogram', 'signal, barres = histogramme')})</span></div>
      ${srcLine('binance', last.fetched, tr(`last closed candle ${fmtDateTime(r.ts)} · ${r.n} closed candles`, `dernière bougie clôturée ${fmtDateTime(r.ts)} · ${r.n} bougies clôturées`))}
    </details>

    <div class="grid two">
      <div class="card"><h2>${decides ? tr(`Why: the ${r.tot} checks`, `Pourquoi : les ${r.tot} vérifications`) : tr(`The ${r.tot} checks (for information)`, `Les ${r.tot} vérifications (pour information)`)}</h2>${
        decides ? '' : `<p class="note">${tr('They do not decide this verdict. A price that rises strongly often looks stretched here: the rule accepts that.', 'Elles ne décident pas de ce verdict. Un prix qui monte fort paraît souvent tendu ici : la règle l’accepte.')}</p>`
      }${checksHtml}</div>
      <div class="card"><h2>${
        v.dir > 0 ? tr('Scenario plan (if you were to buy)', 'Plan du scénario (si vous achetiez)') : v.dir < 0 ? tr('If you hold this coin', 'Si vous détenez cette crypto') : tr('What would change the picture', 'Ce qui changerait la situation')
      }</h2>
        ${levelsHtml(v, lv, r)}
      </div>
    </div>

    <div class="grid two">
      <div class="stat"><span class="k">${term('rsi', 'RSI (14)')}</span><span class="v">${fmtNum(r.rsi, 1)}</span><span class="w">${
        r.rsi > r.rsiPrev ? tr(`rising from ${fmtNum(r.rsiPrev, 1)}`, `en hausse depuis ${fmtNum(r.rsiPrev, 1)}`) : tr(`falling from ${fmtNum(r.rsiPrev, 1)}`, `en baisse depuis ${fmtNum(r.rsiPrev, 1)}`)
      }</span>${explain('rsi', esc(rsiRead))}</div>
      <div class="stat"><span class="k">${term('macd', 'MACD (12, 26, 9)')}</span><span class="v ${up ? 'up' : 'down'}">${up ? tr('▲ Positive', '▲ Positif') : tr('▼ Negative', '▼ Négatif')}</span><span class="w">${tr('histogram', 'histogramme')} ${fmtPrice(r.macd.hist)}</span>${explain(
      'macd',
      esc(macdRead)
    )}</div>
      <div class="stat"><span class="k">${term('ema', tr('Moving averages (EMA)', 'Moyennes mobiles (EMA)'))}</span><span class="v" style="font-size:15px;font-weight:500">${emaRows}</span>${explain(
      'ema',
      tr(
        `Price is ${r.last > r.ema.e50 ? 'above' : 'below'} the medium-term average${isNum(r.ema.e200) ? ` and ${r.last > r.ema.e200 ? 'above' : 'below'} the long-term one` : ''}.`,
        `Le prix est ${r.last > r.ema.e50 ? 'au-dessus' : 'en dessous'} de la moyenne à moyen terme${isNum(r.ema.e200) ? ` et ${r.last > r.ema.e200 ? 'au-dessus' : 'en dessous'} de celle à long terme` : ''}.`
      )
    )}</div>
      <div class="stat"><span class="k">${term('bollinger', 'Bollinger %B (20, 2)')}</span><span class="v">${fmtNum(r.bb.pctB, 2)}</span><span class="w">${tr('band', 'bandes')} ${pf(r.bb.lower)} – ${pf(r.bb.upper)} · ${tr(
      'width',
      'largeur'
    )} ${fmtPct(r.bb.width * 100, 1, false)}</span>${explain('bollinger', esc(bbRead))}</div>
      <div class="stat"><span class="k">${term('atr', tr('ATR (14) — volatility', 'ATR (14) — volatilité'))}</span><span class="v ${volHigh ? 'warn' : ''}">${fmtPct(r.atrPct, 2, false)}</span><span class="w">${tr(
      `≈ ${pf(r.atr)} per ${TF[tf].label} candle`,
      `≈ ${pf(r.atr)} par bougie de ${TF[tf].label}`
    )}${volHigh ? ` · <span class="warn">${tr('high for this timeframe', 'élevé pour cette unité de temps')}</span>` : ''}</span>${explain(
      'atr',
      tr(
        `A typical ${TF[tf].label} candle moves about ${fmtPct(r.atrPct, 1, false)}. A stop-loss closer than that is likely to be hit by normal noise.${volHigh ? ' Volatility is high right now: use a smaller position.' : ''}`,
        `Une bougie typique de ${TF[tf].label} bouge d’environ ${fmtPct(r.atrPct, 1, false)}. Un stop-loss plus proche que cela risque d’être touché par le bruit normal.${volHigh ? ' La volatilité est élevée en ce moment : prenez une position plus petite.' : ''}`
      )
    )}</div>
      <div class="stat"><span class="k">${term('volume', tr('Volume (last closed candle)', 'Volume (dernière bougie clôturée)'))}</span><span class="v">${isNum(volRatio) ? fmtNum(volRatio, 2) + '×' : '—'}</span><span class="w">${tr(
      'vs the 20-candle average',
      'vs la moyenne sur 20 bougies'
    )}</span>${explain(
      'volume',
      isNum(volRatio)
        ? volRatio > 1.5
          ? tr('Volume is well above average: the latest move had many participants.', 'Le volume est bien au-dessus de la moyenne : le dernier mouvement a impliqué beaucoup de participants.')
          : volRatio < 0.6
          ? tr('Volume is low: the latest move had few participants, so it carries less weight.', 'Le volume est faible : peu de participants au dernier mouvement, il pèse donc moins.')
          : tr('Volume is around normal.', 'Le volume est proche de la normale.')
        : ''
    )}</div>
    </div>`;
  if (chartOpen) drawChart(r);
  $('#aMore').addEventListener('toggle', (e) => {
    if (chartOpen === e.target.open) return;
    chartOpen = e.target.open;
    if (chartOpen) drawChart(r);
  });
}

function levelsHtml(v, lv, r) {
  const pf = fmtPrice;
  if (v.dir > 0) {
    const stopPct = ((lv.entry - lv.stop) / lv.entry) * 100;
    return `<div class="levels">
      <div class="stat plain"><span class="k">${tr('Entry (last close)', 'Entrée (dernière clôture)')}</span><span class="v">${pf(lv.entry)}</span></div>
      <div class="stat plain"><span class="k">${term('stoploss', 'Stop-loss')}</span><span class="v down">${pf(lv.stop)}</span><span class="w">${fmtPct(-stopPct, 2)} ${r.votes ? tr('(daily close)', '(clôture journalière)') : tr('(2.5 × ATR)', '(2,5 × ATR)')}</span></div>
      <div class="stat plain"><span class="k">${tr('Exit', 'Sortie')}</span><span class="v">${r.votes ? tr('At the close', 'En clôture') : tr('The stop follows', 'Le stop suit')}</span><span class="w">${tr('no fixed target', 'pas d’objectif fixe')}</span></div></div>
      <p class="note">${r.votes ? tr(
        'Sell at the next open when a daily candle closes at or below this price. The price is worked out again every day. A drop during the day does not sell. At most half of the account per coin.',
        'Vendre à l’ouverture suivante quand une bougie journalière clôture à ce prix ou en dessous. Le prix est recalculé chaque jour. Une baisse en cours de journée ne vend pas. Au plus la moitié du compte par crypto.'
      ) : tr(
        `After each closed candle, the stop moves up to the lowest price of the last ${TRAIL_BARS} candles. It never moves down. A big rise can keep running; a small one ends at the stop.`,
        `Après chaque bougie clôturée, le stop remonte au plus bas des ${TRAIL_BARS} dernières bougies. Il ne redescend jamais. Une forte hausse peut continuer ; une petite se termine au stop.`
      )}</p>
      <div class="flex" style="margin-top:10px"><button class="btn" type="button" data-test>${tr('Test this trade', 'Tester ce trade')}</button>
      <button class="btn ghost" type="button" data-go="risk" data-p-coin="${esc(coin)}" data-p-en="${lv.entry}" data-p-sl="${lv.stop}" data-p-trail="${lv.trail}">${tr('Risk calculator', 'Calculateur de risque')}</button></div>`;
  }
  if (v.dir < 0)
    return tr(
      `<p>The rules see a down-trend. Ideas for spot holders, not instructions:</p><ul>
      <li>Avoid adding more while the trend is down (“don’t catch a falling knife”).</li>
      <li>The bearish idea is <b>wrong</b> if price climbs back above about <b>${pf(lv.invalid)}</b> (last close + 1.5 × ATR).</li>
      <li>The recent 20-candle low at <b>${pf(lv.support)}</b> is a level many traders watch. A clear break below it would extend the down-trend.</li></ul>`,
      `<p>Les règles voient une tendance baissière. Des pistes pour ceux qui détiennent, pas des instructions :</p><ul>
      <li>Évitez d’en racheter tant que la tendance baisse (« ne pas rattraper un couteau qui tombe »).</li>
      <li>L’idée baissière est <b>fausse</b> si le prix remonte au-dessus d’environ <b>${pf(lv.invalid)}</b> (dernière clôture + 1,5 × ATR).</li>
      <li>Le plus bas des 20 dernières bougies, à <b>${pf(lv.support)}</b>, est un niveau surveillé par beaucoup de traders. Une cassure nette en dessous prolongerait la baisse.</li></ul>`
    ) + explain('support');
  return (
    tr(
      `<ul>
    <li>A close above the recent high at <b>${pf(lv.watchUp)}</b> would show buyers taking control.</li>
    <li>A close below the recent low at <b>${pf(lv.watchDown)}</b> would show sellers taking control.</li>
    <li>Until then, price is moving inside that range: patience is the plan.</li></ul>`,
      `<ul>
    <li>Une clôture au-dessus du récent plus haut, à <b>${pf(lv.watchUp)}</b>, montrerait que les acheteurs prennent la main.</li>
    <li>Une clôture sous le récent plus bas, à <b>${pf(lv.watchDown)}</b>, montrerait que les vendeurs prennent la main.</li>
    <li>D’ici là, le prix évolue dans cette fourchette : la patience est le plan.</li></ul>`
    ) +
    explain('support') +
    `<p class="note">${tr('You can still try any idea risk-free:', 'Vous pouvez toujours essayer n’importe quelle idée sans risque :')} <button type="button" class="linkbtn" data-test>${tr('test a trade', 'tester un trade')}</button></p>`
  );
}

function drawChart(r) {
  const el = $('#aChart');
  if (chart) {
    chart.remove();
    chart = null;
  }
  chart = makeChart(el, { layout: { panes: { enableResize: false } } });
  const k = r.k;
  const pf = priceFormatFor(r.last);
  const cs = chart.addSeries(LWC.CandlestickSeries, { upColor: COLORS.up, downColor: COLORS.down, wickUpColor: COLORS.up, wickDownColor: COLORS.down, borderVisible: false, priceFormat: pf });
  cs.setData(candleData(k));
  const ln = (data, color, opts = {}, pane = 0) => {
    const s = chart.addSeries(LWC.LineSeries, { color, lineWidth: 2, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false, ...opts }, pane);
    s.setData(data);
    return s;
  };
  ln(priceLineData(k, r.series.e20), COLORS.ema20, { priceFormat: pf });
  ln(priceLineData(k, r.series.e50), COLORS.ema50, { priceFormat: pf });
  ln(priceLineData(k, r.series.bb.upper), COLORS.bb, { lineWidth: 1, lineStyle: LWC.LineStyle.Dotted, priceFormat: pf });
  ln(priceLineData(k, r.series.bb.lower), COLORS.bb, { lineWidth: 1, lineStyle: LWC.LineStyle.Dotted, priceFormat: pf });
  const rs = ln(lineData(k, r.series.rsi), COLORS.ema20, { lastValueVisible: true, title: 'RSI', priceFormat: { type: 'price', precision: 1, minMove: 0.1 } }, 1);
  rs.createPriceLine({ price: 70, color: '#f87171', lineStyle: LWC.LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: '70' });
  rs.createPriceLine({ price: 30, color: '#34d399', lineStyle: LWC.LineStyle.Dashed, lineWidth: 1, axisLabelVisible: true, title: '30' });
  const m = r.series.macd;
  const mp = { type: 'price', precision: pf.precision + 1, minMove: pf.minMove / 10 };
  const hs = chart.addSeries(LWC.HistogramSeries, { priceLineVisible: false, lastValueVisible: false, priceFormat: mp }, 2);
  hs.setData(k.map((x, i) => (m.hist[i] == null ? null : { time: toSec(x.t), value: toShown(m.hist[i]), color: m.hist[i] >= 0 ? 'rgba(52,211,153,.55)' : 'rgba(248,113,113,.55)' })).filter(Boolean));
  ln(priceLineData(k, m.line), COLORS.ema20, { lineWidth: 1, priceFormat: mp }, 2);
  ln(priceLineData(k, m.signal), COLORS.ema50, { lineWidth: 1, priceFormat: mp }, 2);
  const panes = chart.panes();
  if (panes.length === 3) {
    panes[0].setStretchFactor(3);
    panes[1].setStretchFactor(1);
    panes[2].setStretchFactor(1);
  }
  const n = k.length;
  chart.timeScale().setVisibleLogicalRange({ from: n - (innerWidth < 600 ? 70 : 140), to: n + 2 });
}
