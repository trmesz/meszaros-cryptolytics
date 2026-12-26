/* Coin space, part 1: the coin and timeframe picker for the whole space, and the chart. Any Binance USDT coin,
   5 timeframes, volume, EMAs, Bollinger, your open test trades, crosshair + plain-English candle read-out, zoom,
   keyboard navigation, live updates. */

import { $, esc, fmtPrice, fmtNum, fmtPct, fmtBig, fmtTime, TF, store, isNum, debounce } from '../util.js';
import { getKlines, srcLine, errorBox, getUniverse } from '../data.js';
import { explain, explainText, coinField, normCoin, tfSeg, segValue, isBeginner, term } from '../ui.js';
import { focus, setFocus, onFocus } from '../focus.js';
import { openOn, onAccount } from '../account.js';
import { ema, sma, bollinger } from '../indicators.js';
import { tr, LOCALE, tfShort } from '../i18n.js';
import { LWC, makeChart, COLORS, candleData, volumeData, lineData, candleStory, priceFormatFor, toSec } from '../chartkit.js';

const QUICK = ['BTC', 'ETH', 'SOL', 'BNB', 'XRP', 'DOGE', 'ADA', 'LINK'];
const prefs = Object.assign({ vol: true, ema20: true, ema50: true, ema200: false, bb: false }, store.get('chartPrefs', {}));

let root, chart, cs, vs, L = {}, k = [], ind = {}, coin, tf, fetched = 0, err = '';
let timeIdx = new Map(), kbIdx = -1, hoverIdx = -1, loadingOlder = false, noOlder = false, pollT, reqId = 0, tradeLines = [], tradeKey = '';

export const chartPage = {
  init(sec, params) {
    root = sec;
    setFocus(params);
    ({ coin, tf } = focus());
    $('.body', root).innerHTML = `
      <div class="card">
        <div class="row ctl">
          ${coinField('cCoin', tr('Coin', 'Crypto'), coin)}
          <div>${tfSeg('cTf', tf)}</div>
        </div>
        <div class="chips" aria-label="${tr('Popular coins', 'Cryptos populaires')}">${QUICK.map((c) => `<button type="button" class="chip" data-coin="${c}">${c}</button>`).join('')}</div>
        <div id="cVerdict" aria-live="polite"></div><!-- filled by analysis.js -->
      </div>
      <div class="card">
        <div class="toolbar" style="margin-top:0" role="group" aria-label="${tr('Chart layers', 'Couches du graphique')}">
          ${tog('vol', 'Volume', 'rgba(169,159,194,.6)')}
          ${tog('ema20', 'EMA 20', COLORS.ema20)}
          ${tog('ema50', 'EMA 50', COLORS.ema50)}
          ${tog('ema200', 'EMA 200', COLORS.ema200, 'dash')}
          ${tog('bb', tr('Bollinger', 'Bollinger'), COLORS.bb, 'dot')}
        </div>
        <div id="cMsg"></div>
        <div class="candle-info" id="cInfo" aria-hidden="false"><div class="loading">${tr('Loading candles…', 'Chargement des bougies…')}</div></div>
        <div class="chartbox" id="cBox" tabindex="0" role="application" aria-roledescription="${tr('interactive candlestick chart', 'graphique en bougies interactif')}" aria-label="${tr('Candlestick chart. Use left and right arrow keys to move between candles, Home and End to jump, plus and minus to zoom.', 'Graphique en bougies. Flèches gauche et droite pour passer d’une bougie à l’autre, Début et Fin pour sauter, plus et moins pour zoomer.')}" aria-describedby="cKeys"></div>
        <p class="sr-only" id="cKeys">${tr('Arrow keys move the selected candle, its description is read out.', 'Les flèches déplacent la bougie sélectionnée et sa description est lue.')}</p>
        <div class="sr-only" aria-live="polite" id="cLive"></div>
        <div class="toolbar" role="group" aria-label="${tr('Zoom', 'Zoom')}">
          <button type="button" class="iconbtn" id="zIn" aria-label="${tr('Zoom in', 'Zoomer')}" title="${tr('Zoom in', 'Zoomer')}">+</button>
          <button type="button" class="iconbtn" id="zOut" aria-label="${tr('Zoom out', 'Dézoomer')}" title="${tr('Zoom out', 'Dézoomer')}">−</button>
          <button type="button" class="btn alt sm" id="zFit">${tr('Show all loaded', 'Tout afficher')}</button>
          <button type="button" class="btn alt sm" id="zLast">${tr('Jump to latest', 'Aller au plus récent')}</button>
        </div>
        <div class="legend" id="cLegend"></div>
        <div id="cSrc"></div>
        <p class="note b-only">${tr('Tip: drag to scroll back in time, pinch or use the mouse wheel to zoom, and hover or tap a candle for its story. Older candles load automatically as you scroll left.', 'Astuce : faites glisser pour remonter dans le temps, pincez ou utilisez la molette pour zoomer, et survolez ou touchez une bougie pour son histoire. Les bougies plus anciennes se chargent automatiquement quand vous allez vers la gauche.')}</p>
      </div>
      <details class="card fold"><summary><h2>${tr('How to read this chart', 'Comment lire ce graphique')}</h2></summary><div class="grid two">
        <div><h3>${tr('The candles', 'Les bougies')}</h3>
          <p>${tr(
            `Each ${term('candle', 'candle')} is one <b id="cTfWord">${TF[tf].label}</b> of trading. <span class="up">Green</span> = price closed higher than it opened. <span class="down">Red</span> = it closed lower. The thin lines (${term('wick', 'wicks')}) show the highest and lowest prices reached.`,
            `Chaque ${term('candle', 'bougie')} représente <b id="cTfWord">${TF[tf].label}</b> d’échanges. <span class="up">Vert</span> = le prix a clôturé plus haut qu’à l’ouverture. <span class="down">Rouge</span> = il a clôturé plus bas. Les traits fins (${term('wick', 'mèches')}) montrent le plus haut et le plus bas atteints.`
          )}</p>
          <p>${tr(`The bars at the bottom are ${term('volume', 'volume')}: how much was traded in each candle.`, `Les barres du bas montrent le ${term('volume', 'volume')} : la quantité échangée dans chaque bougie.`)}</p>
          <button type="button" class="btn alt sm" data-go="academy" data-p-lesson="candle">${tr('Interactive lesson: how to read a candle', 'Leçon interactive : lire une bougie')}</button>
          ${explain('candle')}
        </div>
        <div><h3>${tr('The lines (indicators)', 'Les lignes (indicateurs)')}</h3>
          <p>${tr(
            `<b style="color:${COLORS.ema20}">EMA 20</b>, <b style="color:${COLORS.ema50}">EMA 50</b> and <b style="color:${COLORS.ema200}">EMA 200</b> are moving averages: smoothed price lines over the last 20, 50 or 200 candles. Price above them suggests an up-trend.`,
            `<b style="color:${COLORS.ema20}">EMA 20</b>, <b style="color:${COLORS.ema50}">EMA 50</b> et <b style="color:${COLORS.ema200}">EMA 200</b> sont des moyennes mobiles : des lignes de prix lissées sur les 20, 50 ou 200 dernières bougies. Un prix au-dessus suggère une tendance haussière.`
          )}</p>
          ${explain('ema')}
          <p style="margin-top:10px">${tr('<b>Bollinger Bands</b> (dotted) wrap the price in a channel that widens when price is wild and narrows when it is calm.', 'Les <b>bandes de Bollinger</b> (pointillés) entourent le prix d’un canal qui s’élargit quand le prix s’agite et se resserre quand il est calme.')}</p>
          ${explain('bollinger')}
        </div>
      </div></details>`;

    build();
    renderLegend();

    $('#cCoin').addEventListener('change', () => setCoin($('#cCoin').value));
    $('#cCoin').addEventListener('keydown', (e) => {
      if (e.key === 'Enter') setCoin($('#cCoin').value);
    });
    root.querySelectorAll('.chips [data-coin]').forEach((b) => b.addEventListener('click', () => setCoin(b.dataset.coin)));
    root.querySelectorAll('input[name="cTf"]').forEach((r) =>
      r.addEventListener('change', () => setFocus({ tf: segValue(root, 'cTf') }))
    );
    root.querySelectorAll('[data-layer]').forEach((c) =>
      c.addEventListener('change', () => {
        prefs[c.dataset.layer] = c.checked;
        store.set('chartPrefs', prefs);
        applyLayers();
        renderLegend();
      })
    );
    $('#zIn').onclick = () => zoom(0.7);
    $('#zOut').onclick = () => zoom(1.4);
    $('#zFit').onclick = () => chart.timeScale().fitContent();
    $('#zLast').onclick = () => chart.timeScale().scrollToRealTime();
    root.addEventListener('click', (e) => {
      if (e.target.id === 'cRetry') load();
    });
    bindKeys();
    onFocus(follow);
    onAccount(drawTrades);
    document.addEventListener('visibilitychange', () => {
      if (!document.hidden && root && !root.hidden) poll();
    });
  },
  show(params) {
    setFocus(params);
    follow();
    clearInterval(pollT);
    pollT = setInterval(poll, 10000);
  },
  hide() {
    clearInterval(pollT);
  },
};

function tog(id, label, color, style = '') {
  return `<label class="toggle"><input type="checkbox" data-layer="${id}"${prefs[id] ? ' checked' : ''}><span class="sw" aria-hidden="true" style="background:${color}${
    style === 'dash' ? ';background:repeating-linear-gradient(90deg,' + color + ' 0 4px,transparent 4px 6px)' : style === 'dot' ? ';background:repeating-linear-gradient(90deg,' + color + ' 0 2px,transparent 2px 4px)' : ''
  }"></span>${label}</label>`;
}

function build() {
  chart = makeChart($('#cBox'));
  cs = chart.addSeries(LWC.CandlestickSeries, {
    upColor: COLORS.up,
    downColor: COLORS.down,
    wickUpColor: COLORS.up,
    wickDownColor: COLORS.down,
    borderVisible: false,
  });
  cs.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: 0.24 } });
  vs = chart.addSeries(LWC.HistogramSeries, { priceFormat: { type: 'volume' }, priceScaleId: 'vol', lastValueVisible: false, priceLineVisible: false });
  chart.priceScale('vol').applyOptions({ scaleMargins: { top: 0.8, bottom: 0 } });
  const line = (color, title, style = LWC.LineStyle.Solid, width = 2) =>
    chart.addSeries(LWC.LineSeries, { color, lineWidth: width, lineStyle: style, title, priceLineVisible: false, lastValueVisible: true, crosshairMarkerVisible: false });
  L.ema20 = line(COLORS.ema20, 'EMA 20');
  L.ema50 = line(COLORS.ema50, 'EMA 50');
  L.ema200 = line(COLORS.ema200, 'EMA 200', LWC.LineStyle.Dashed);
  L.bbU = line(COLORS.bb, tr('BB upper', 'BB haute'), LWC.LineStyle.Dotted, 1);
  L.bbM = line(COLORS.bb, '', LWC.LineStyle.Dotted, 1);
  L.bbL = line(COLORS.bb, tr('BB lower', 'BB basse'), LWC.LineStyle.Dotted, 1);
  L.bbM.applyOptions({ lastValueVisible: false });
  applyLayers();

  chart.subscribeCrosshairMove((p) => {
    if (!p || p.time == null || !p.point) {
      hoverIdx = -1;
      if (kbIdx < 0) showInfo(k.length - 1);
      return;
    }
    const i = timeIdx.get(p.time);
    if (i == null) return;
    hoverIdx = i;
    showInfo(i);
  });
  chart.timeScale().subscribeVisibleLogicalRangeChange(
    debounce((r) => {
      if (r && r.from < 15 && !loadingOlder && !noOlder && k.length && k.length < 6000) loadOlder();
    }, 150)
  );
}

function applyLayers() {
  vs.applyOptions({ visible: prefs.vol });
  L.ema20.applyOptions({ visible: prefs.ema20 });
  L.ema50.applyOptions({ visible: prefs.ema50 });
  L.ema200.applyOptions({ visible: prefs.ema200 });
  for (const s of [L.bbU, L.bbM, L.bbL]) s.applyOptions({ visible: prefs.bb });
  cs.priceScale().applyOptions({ scaleMargins: { top: 0.08, bottom: prefs.vol ? 0.24 : 0.06 } });
}

function renderLegend() {
  const it = [];
  it.push(`<span><i style="border-color:${COLORS.up};border-top-width:8px;width:8px"></i>${tr('Rising candle', 'Bougie haussière')}</span>`);
  it.push(`<span><i style="border-color:${COLORS.down};border-top-width:8px;width:8px"></i>${tr('Falling candle', 'Bougie baissière')}</span>`);
  if (prefs.ema20) it.push(`<span><i style="border-color:${COLORS.ema20}"></i>EMA 20</span>`);
  if (prefs.ema50) it.push(`<span><i style="border-color:${COLORS.ema50}"></i>EMA 50</span>`);
  if (prefs.ema200) it.push(`<span><i class="dash" style="border-color:${COLORS.ema200}"></i>EMA 200</span>`);
  if (prefs.bb) it.push(`<span><i class="dot" style="border-color:${COLORS.bb}"></i>${tr('Bollinger Bands (20, 2)', 'Bandes de Bollinger (20, 2)')}</span>`);
  $('#cLegend').innerHTML = it.join('');
}

function setCoin(v) {
  setFocus({ coin: v });
  $('#cCoin').value = focus().coin;
}

/** Show the coin and timeframe of the whole site, wherever they were changed. */
function follow() {
  const f = focus();
  if (root.hidden || (f.coin === coin && f.tf === tf && k.length)) return;
  ({ coin, tf } = f);
  $('#cCoin').value = coin;
  root.querySelector(`input[name="cTf"][value="${tf}"]`).checked = true;
  load();
}

/** Entry, stop and target of your open test trades on this coin, drawn on the chart. */
function drawTrades() {
  const list = openOn(coin),
    key = coin + JSON.stringify(list.map((p) => [p.id, p.sl, p.tp]));
  if (key === tradeKey) return;
  tradeKey = key;
  tradeLines.forEach((l) => cs.removePriceLine(l));
  tradeLines = [];
  const add = (price, color, title) => price && tradeLines.push(cs.createPriceLine({ price, color, title, lineWidth: 1, lineStyle: LWC.LineStyle.Dashed, axisLabelVisible: true }));
  for (const p of list) {
    add(p.entry, '#b69cff', tr('My buy', 'Mon achat'));
    add(p.sl, COLORS.down, 'Stop');
    add(p.tp, COLORS.up, tr('Target', 'Objectif'));
  }
}

function syncUrl() {
  history.replaceState(null, '', `#/chart?coin=${coin}&tf=${tf}`);
  const w = $('#cTfWord');
  if (w) w.textContent = TF[tf].label;
}

function computeInd() {
  const c = k.map((x) => x.c);
  const bb = bollinger(c, 20, 2);
  ind = { ema20: ema(c, 20), ema50: ema(c, 50), ema200: ema(c, 200), bbU: bb.upper, bbM: bb.mid, bbL: bb.lower, avgVol: sma(k.map((x) => x.v), 20) };
}

function setAll(keepRange) {
  computeInd();
  timeIdx = new Map(k.map((x, i) => [toSec(x.t), i]));
  const pf = priceFormatFor(k[k.length - 1].c);
  cs.applyOptions({ priceFormat: pf });
  for (const s of Object.values(L)) s.applyOptions({ priceFormat: pf });
  cs.setData(candleData(k));
  vs.setData(volumeData(k));
  for (const key of Object.keys(L)) L[key].setData(lineData(k, ind[key]));
  if (keepRange) chart.timeScale().setVisibleLogicalRange(keepRange);
}

async function load() {
  const my = ++reqId;
  syncUrl();
  kbIdx = -1;
  noOlder = false;
  $('#cMsg').innerHTML = '';
  $('#cInfo').innerHTML = `<div class="loading">${tr('Loading candles…', 'Chargement des bougies…')}</div>`;
  try {
    const data = await getKlines(coin, tf, { limit: 500 });
    if (my !== reqId) return;
    if (!data.length) throw new Error(tr(`Binance returned no candles for ${coin}/USDT.`, `Binance n’a renvoyé aucune bougie pour ${coin}/USDT.`));
    k = data;
    fetched = Date.now();
    err = '';
    setAll();
    const n = k.length;
    chart.timeScale().setVisibleLogicalRange({ from: Math.max(0, n - (innerWidth < 600 ? 60 : 120)), to: n + 3 });
    showInfo(n - 1);
    drawTrades();
    renderSrc();
  } catch (e) {
    if (my !== reqId) return;
    err = e.code === 400 ? tr(`${coin} is not traded against USDT on Binance (or the symbol is misspelled). Try BTC, ETH or SOL.`, `${coin} n’est pas échangé contre l’USDT sur Binance (ou le symbole est mal orthographié). Essayez BTC, ETH ou SOL.`) : e.message;
    k = [];
    cs.setData([]);
    vs.setData([]);
    Object.values(L).forEach((s) => s.setData([]));
    $('#cInfo').innerHTML = '';
    $('#cMsg').innerHTML = errorBox(err, 'cRetry');
    $('#cSrc').innerHTML = '';
    // Suggest close matches from the Binance list.
    try {
      const u = await getUniverse();
      const sugg = u.list.filter((x) => x.base.startsWith(coin.slice(0, 2))).slice(0, 6);
      if (sugg.length && my === reqId)
        $('#cMsg').insertAdjacentHTML('beforeend', `<p class="note">${tr('Did you mean:', 'Vouliez-vous dire :')} ${sugg.map((s) => `<button type="button" class="chip" data-coin="${s.base}">${s.base}</button>`).join(' ')}</p>`);
      $('#cMsg').querySelectorAll('[data-coin]').forEach((b) => b.addEventListener('click', () => setCoin(b.dataset.coin)));
    } catch {}
  }
}

async function loadOlder() {
  loadingOlder = true;
  const my = reqId;
  try {
    const older = await getKlines(coin, tf, { limit: 1000, endTime: k[0].t - 1 });
    if (my !== reqId) return;
    if (!older.length) {
      noOlder = true;
      return;
    }
    if (older.length < 1000) noOlder = true;
    const r = chart.timeScale().getVisibleLogicalRange();
    k = older.concat(k);
    setAll(r ? { from: r.from + older.length, to: r.to + older.length } : null);
    if (kbIdx >= 0) kbIdx += older.length;
    renderSrc();
  } catch (e) {
    $('#cMsg').innerHTML = `<p class="warn">${tr('Could not load older candles:', 'Impossible de charger les bougies plus anciennes :')} ${esc(e.message)}</p>`;
  } finally {
    loadingOlder = false;
  }
}

async function poll() {
  if (document.hidden || !k.length || loadingOlder) return;
  const my = reqId;
  try {
    const fresh = await getKlines(coin, tf, { limit: 3 });
    if (my !== reqId || !k.length) return;
    let appended = false;
    for (const x of fresh) {
      const lastK = k[k.length - 1];
      if (x.t === lastK.t) k[k.length - 1] = x;
      else if (x.t > lastK.t) {
        k.push(x);
        appended = true;
      }
    }
    fetched = Date.now();
    err = '';
    if (appended) {
      setAll(chart.timeScale().getVisibleLogicalRange());
    } else {
      computeInd();
      const i = k.length - 1,
        t = toSec(k[i].t);
      cs.update(candleData([k[i]])[0]);
      vs.update(volumeData([k[i]])[0]);
      for (const key of Object.keys(L)) if (ind[key][i] != null) L[key].update({ time: t, value: ind[key][i] });
    }
    if (hoverIdx < 0 && kbIdx < 0) showInfo(k.length - 1);
    $('#cMsg').innerHTML = '';
    renderSrc();
  } catch (e) {
    err = e.message;
    renderSrc();
  }
}

function renderSrc() {
  if (!fetched) return;
  const first = k[0],
    lastK = k[k.length - 1];
  $('#cSrc').innerHTML =
    srcLine(
      'binance',
      fetched,
      tr(
        `${esc(coin)}/USDT ${tf} candles · ${fmtNum(k.length, 0)} loaded (${new Date(first.t).toLocaleDateString(LOCALE)} → now)`,
        `bougies ${esc(coin)}/USDT ${tfShort(tf)} · ${fmtNum(k.length, 0)} chargées (${new Date(first.t).toLocaleDateString(LOCALE)} → maintenant)`
      )
    ) +
    (err
      ? `<p class="warn" role="alert">${tr(`⚠ Live update failed: ${esc(err)} The chart shows data as of ${fmtTime(fetched)}.`, `⚠ La mise à jour en direct a échoué : ${esc(err)} Le graphique montre les données de ${fmtTime(fetched)}.`)}</p>`
      : '') +
    `<p class="note">${tr(
      `Updates every 10 seconds while this page is open. The right-most candle${lastK.closed ? '' : ' is still forming and'} can still change.`,
      `Mise à jour toutes les 10 secondes tant que cette page est ouverte. La bougie la plus à droite${lastK.closed ? '' : ' est encore en formation et'} peut encore changer.`
    )}</p>`;
}

function rangeLabel(x) {
  const s = new Date(x.t),
    e = new Date(x.t + TF[tf].ms);
  const d = (dt) => dt.toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short', year: tf === '1w' || tf === '1d' ? 'numeric' : undefined });
  const t = (dt) => dt.toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
  if (tf === '1d') return d(s);
  if (tf === '1w') return tr('Week of ', 'Semaine du ') + d(s);
  return `${d(s)}, ${t(s)}–${t(e)}`;
}

function showInfo(i) {
  if (i < 0 || !k[i]) return;
  const x = k[i];
  const st = candleStory(x, tf, { avgVol: ind.avgVol ? ind.avgVol[i] : null });
  const prev = k[i - 1];
  const vsPrev = prev ? ((x.c - prev.c) / prev.c) * 100 : null;
  $('#cInfo').innerHTML = `<div class="head"><span class="${st.rising ? 'up' : st.falling ? 'down' : 'flat'}" aria-hidden="true">${st.rising ? '▲' : st.falling ? '▼' : '■'}</span> ${esc(st.head)}</div>
    <div class="muted" style="font-size:12.5px">${esc(coin)}/USDT · ${rangeLabel(x)}${x.closed ? '' : ` · <span class="warn">${tr('still forming', 'en formation')}</span>`}</div>
    <div class="ohlc"><span>${tr('Open', 'Ouverture')} <b>${fmtPrice(x.o)}</b></span><span>${tr('High', 'Plus haut')} <b>${fmtPrice(x.h)}</b></span><span>${tr('Low', 'Plus bas')} <b>${fmtPrice(x.l)}</b></span><span>${x.closed ? tr('Close', 'Clôture') : tr('Now', 'Actuel')} <b>${fmtPrice(x.c)}</b></span>
    <span>${tr('Volume', 'Volume')} <b>${fmtNum(x.v, x.v < 100 ? 2 : 0)} ${esc(coin)}</b></span><span>≈ <b>${fmtBig(x.qv).short}</b></span>${isNum(vsPrev) ? `<span>${tr('vs previous close', 'vs clôture précédente')} <b class="${vsPrev >= 0 ? 'up' : 'down'}">${fmtPct(vsPrev, 2)}</b></span>` : ''}</div>
    <div class="b-only" style="margin-top:6px">${st.lines.map((l) => `<div>${esc(l)}</div>`).join('')}</div>`;
  return st;
}

function zoom(f) {
  const ts = chart.timeScale(),
    r = ts.getVisibleLogicalRange();
  if (!r) return;
  const span = (r.to - r.from) * f,
    right = r.to;
  const from = Math.max(-5, right - Math.max(10, span));
  ts.setVisibleLogicalRange({ from, to: right });
}

function bindKeys() {
  const box = $('#cBox');
  box.addEventListener('keydown', (e) => {
    if (!k.length) return;
    let i = kbIdx < 0 ? k.length - 1 : kbIdx;
    switch (e.key) {
      case 'ArrowLeft':
        i -= e.shiftKey ? 10 : 1;
        break;
      case 'ArrowRight':
        i += e.shiftKey ? 10 : 1;
        break;
      case 'Home':
        i = 0;
        break;
      case 'End':
        i = k.length - 1;
        break;
      case '+':
      case '=':
        zoom(0.7);
        e.preventDefault();
        return;
      case '-':
      case '_':
        zoom(1.4);
        e.preventDefault();
        return;
      case 'Escape':
        kbIdx = -1;
        chart.clearCrosshairPosition();
        showInfo(k.length - 1);
        return;
      default:
        return;
    }
    e.preventDefault();
    kbIdx = Math.max(0, Math.min(k.length - 1, i));
    const ts = chart.timeScale(),
      r = ts.getVisibleLogicalRange();
    if (r && (kbIdx < r.from + 1 || kbIdx > r.to - 1)) {
      const span = r.to - r.from;
      ts.setVisibleLogicalRange({ from: kbIdx - span / 2, to: kbIdx + span / 2 });
    }
    chart.setCrosshairPosition(k[kbIdx].c, toSec(k[kbIdx].t), cs);
    const st = showInfo(kbIdx);
    const q = k[kbIdx];
    $('#cLive').textContent = tr(
      `${rangeLabel(q)}. ${st.head} Open ${fmtPrice(q.o)}, high ${fmtPrice(q.h)}, low ${fmtPrice(q.l)}, close ${fmtPrice(q.c)}.`,
      `${rangeLabel(q)}. ${st.head} Ouverture ${fmtPrice(q.o)}, plus haut ${fmtPrice(q.h)}, plus bas ${fmtPrice(q.l)}, clôture ${fmtPrice(q.c)}.`
    );
  });
  box.addEventListener('blur', () => {
    if (kbIdx >= 0) {
      kbIdx = -1;
      chart.clearCrosshairPosition();
      showInfo(k.length - 1);
    }
  });
  document.addEventListener('modechange', () => k.length && showInfo(hoverIdx >= 0 ? hoverIdx : kbIdx >= 0 ? kbIdx : k.length - 1));
}
