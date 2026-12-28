import { $, esc, fmtPrice, fmtPct, fmtBig, chgHtml, fmtTime, fmtDate, usd, isNum, clamp, store } from '../util.js';
import { currency, isDollar } from '../currency.js';
import { getUniverse, getTickers, getKlines, getGlobal, getFearGreed, srcLine, errorBox } from '../data.js';
import { explainText, term } from '../ui.js';
import { tr, tfShort, FR, LOCALE } from '../i18n.js';
import { focus, onFocus } from '../focus.js';
import { openTicket } from '../ticket.js';
import { coinIcon } from '../coins.js';
import { bindBars, onWidth } from '../bars.js';
import { skeleton } from '../skeleton.js';
import { fngZone, fngLabel } from './feargreed.js';
import { autoTick } from './checklist.js';
import { LESSONS } from './academy.js';

const WRAPPED = new Set(['WBTC', 'WBETH', 'BETH', 'BTCB']);
const LISTED = 21;
const SHOWN = 8;
const DAYS = 89;
const TILES = 4;
const REFRESH = 34e3;
const RISKY_MOVE = 13;
const LOADING = tr('Loading live market data…', 'Chargement des données de marché…');
const CENTS = FR ? /,\d+/ : /\.\d+/;

let root, timer, topBases = [], tick = {}, tickTs = 0, sortKey = 'qv', sortDir = -1, filter = '', expanded = false;
let global = null, globalErr = '', fng = null, fngErr = '', tickErr = '';
let days = [], daysTs = 0, daysErr = '';

export const home = {
  init(sec) {
    root = sec;
    $('#homeActions').innerHTML = `
      <button class="btn alt" type="button" id="hLearn" data-go="academy">${tr('Learn', 'Apprendre')}</button>
      <button class="btn alt" type="button" id="hAnalyse" data-go="chart">${tr('Analyse', 'Analyser')}</button>
      <button class="btn" type="button" id="hTrade">${tr('Test a trade', 'Tester un trade')}</button>`;
    $('.body', root).innerHTML = `
      <div class="grid duo">
        <section class="card hl hero" aria-label="Bitcoin">
          <div class="hero" id="btcHead"></div>
          <div class="bars" id="btcBars"><div id="btcSvg">${skeleton('graph')}</div><div class="tip" id="btcTip" hidden></div></div>
          <p class="sr-only" id="btcRead" aria-live="polite"></p>
          <div id="btcSrc"></div>
        </section>
        <section class="card hl hero" id="market" aria-label="${tr('Whole crypto market', 'Marché crypto total')}"></section>
      </div>
      <div class="grid tiles" id="tiles">${'<div class="stat"></div>'.repeat(TILES)}</div>
      <div class="card b-only" id="summary" aria-live="polite"></div>
      <div class="card">
        <div class="flex"><h2>${tr('Most traded coins', 'Cryptos les plus échangées')}</h2><span class="spacer"></span>
          <div><label for="hFilter" class="sr-only">${tr('Filter coins', 'Filtrer les cryptos')}</label><input id="hFilter" type="search" placeholder="${tr('Filter, e.g. SOL', 'Filtrer, par ex. SOL')}" autocomplete="off"></div></div>
        <p class="sub">${tr('On Binance against USDT, over 24 hours, stablecoins left out. Select a coin to analyse it.', 'Sur Binance contre l’USDT, sur 24 heures, stablecoins exclus. Choisissez une crypto pour l’analyser.')}</p>
        <div class="tw" role="region" aria-label="${tr('Top coins table', 'Tableau des principales cryptos')}" tabindex="0"><table id="topTbl"><thead><tr>
          <th scope="col"><button type="button" data-sort="base">${tr('Coin', 'Crypto')}</button></th>
          <th scope="col"><button type="button" data-sort="price">${tr('Price', 'Prix')} (${isDollar() ? 'USDT' : currency.code})</button></th>
          <th scope="col"><button type="button" data-sort="chg">24h</button></th>
          <th scope="col">${tr('24h low → high', 'Bas → haut 24h')}</th>
          <th scope="col"><button type="button" data-sort="qv">${tr('24h volume', 'Volume 24h')}</button></th></tr></thead><tbody id="topBody">${Array.from({ length: SHOWN }, (_, i) => `<tr><td colspan="5">${skeleton('line', i ? '' : LOADING)}</td></tr>`).join('')}</tbody></table></div>
        <div class="flex"><button class="btn alt sm" type="button" id="topMore" aria-controls="topBody"></button><button class="btn alt sm" type="button" data-go="signals">${tr('BUY / SELL signals →', 'Signaux ACHETER / VENDRE →')}</button></div>
        <div id="topSrc"></div>
        ${explainText(
          tr(
            `<p><b>Price</b>: the last trade price in USDT (≈ US dollars)${isDollar() ? '' : `, converted to ${currency.code}`}. <b>24h</b>: change versus 24 hours ago. <b>24h low → high</b>: the cheapest and most expensive price of the last day. The marker shows where the price sits now, so a marker at the far right means it is trading near the day’s high.</p><p><b>24h volume</b>: value traded in the last day. Bigger volume usually means a more liquid coin that is harder to manipulate.</p>`,
            `<p><b>Prix</b> : le prix du dernier échange en USDT (≈ dollars américains)${isDollar() ? '' : `, converti en ${currency.code}`}. <b>24h</b> : la variation par rapport à il y a 24 heures. <b>Bas → haut 24h</b> : le prix le plus bas et le plus haut de la dernière journée. Le repère montre où se trouve le prix maintenant : tout à droite, il est proche du plus haut du jour.</p><p><b>Volume 24h</b> : la valeur échangée sur la dernière journée. Un gros volume signifie en général une crypto plus liquide, plus difficile à manipuler.</p>`
          ),
          tr('What do these columns mean?', 'Que veulent dire ces colonnes ?')
        )}
      </div>`;
    $('#hTrade').onclick = () => openTicket();
    $('#topMore').onclick = () => {
      expanded = !expanded;
      renderTable();
    };
    $('#hFilter').addEventListener('input', (e) => {
      filter = e.target.value.trim().toUpperCase();
      renderTable();
    });
    $('#topTbl thead').addEventListener('click', (e) => {
      const b = e.target.closest('[data-sort]');
      if (!b) return;
      const k = b.dataset.sort;
      sortDir = sortKey === k ? -sortDir : k === 'base' ? 1 : -1;
      sortKey = k;
      renderTable();
    });
    root.addEventListener('click', (e) => {
      if (e.target.id === 'retryTop') loadTickers(true);
      if (e.target.id === 'retryGlobal') loadGlobal(true);
      if (e.target.id === 'retryFng') loadFng();
      if (e.target.id === 'retryDays') loadDays();
    });
    $('#topBody').addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-coin]');
      if (row && !e.target.closest('a')) location.hash = '#/chart?coin=' + row.dataset.coin;
    });
    onFocus(renderActions);
    onWidth($('#btcBars'), drawDays);
    renderAll();
  },
  show() {
    renderActions();
    refresh();
    clearInterval(timer);
    timer = setInterval(refresh, REFRESH);
  },
  hide() {
    clearInterval(timer);
  },
};

let n = 0;
function refresh() {
  loadTickers();
  if (n % 8 === 0) {
    loadGlobal();
    loadDays();
  }
  if (n % 21 === 0) loadFng();
  n++;
}

function renderActions() {
  const { coin, tf } = focus(),
    done = store.get('academy', {}).done || {},
    lesson = LESSONS.find((l) => !done[l.id]);
  $('#hLearn').dataset.hint = lesson ? lesson.title : tr('All lessons done', 'Toutes les leçons sont faites');
  $('#hAnalyse').dataset.hint = `${coin} · ${tfShort(tf)}`;
  $('#hTrade').dataset.hint = tr(`${coin}, pretend money`, `${coin}, argent fictif`);
}

function renderAll() {
  renderBtc();
  renderMarket();
  renderSummary();
  renderTiles();
  renderTable();
}

async function loadTickers(forceUniverse = false) {
  try {
    if (!topBases.length || forceUniverse) {
      const u = await getUniverse(forceUniverse);
      topBases = u.list.filter((x) => !x.stable && !WRAPPED.has(x.base)).slice(0, LISTED).map((x) => x.base);
    }
    tick = await getTickers([...topBases, 'BTC']);
    tickTs = Date.now();
    tickErr = '';
    if (tick.BTC && !document.hidden) autoTick({ btc: true });
  } catch (e) {
    tickErr = e.message;
  }
  renderBtc();
  renderSummary();
  renderTiles();
  renderTable();
}

async function loadGlobal(force = false) {
  try {
    global = await getGlobal({ force });
    globalErr = global.staleError || '';
  } catch (e) {
    global = null;
    globalErr = e.message;
  }
  renderMarket();
  renderSummary();
}

async function loadFng() {
  try {
    fng = await getFearGreed(2);
    fngErr = '';
    if (!document.hidden) autoTick({ mood: true });
  } catch (e) {
    fng = null;
    fngErr = e.message;
  }
  renderTiles();
}

async function loadDays() {
  try {
    days = await getKlines('BTC', '1d', { limit: DAYS + 1 });
    daysTs = Date.now();
    daysErr = '';
  } catch (e) {
    daysErr = e.message;
    if (!days.length) $('#btcSvg').innerHTML = '';
  }
  const box = $('#btcBars');
  if (!box.matches(':hover, :focus-within')) drawDays(box.clientWidth);
  renderBtc();
}

const headline = (text) => `<p class="big">${text.replace(CENTS, '<span class="cents">$&</span>')}</p>`;
const since = (chg, digits) => `<div><span class="pill">${chgHtml(chg, digits)} ${tr('in 24 hours', 'sur 24 heures')}</span></div>`;
const failed = (err) => `<p class="warn" role="alert">${tr(`⚠ Latest refresh failed: ${esc(err)}`, `⚠ La dernière actualisation a échoué : ${esc(err)}`)}</p>`;

function renderBtc() {
  const btc = tick.BTC;
  $('#btcHead').innerHTML = `<h2>${coinIcon('BTC')} Bitcoin</h2>${btc ? headline(usd(btc.price)) + since(btc.chg) : tickErr ? errorBox(tickErr) : skeleton('tall round', LOADING)}`;
  $('#btcSrc').innerHTML =
    (tickTs ? srcLine('binance', tickTs, daysTs ? tr(`lowest to highest price of each day, ${DAYS} days`, `du plus bas au plus haut de chaque jour, ${DAYS} jours`) : '') : '') +
    (btc && tickErr ? failed(tickErr) : '') +
    (daysErr ? (daysTs ? failed(daysErr) : errorBox(daysErr, 'retryDays')) : '');
}

const shortDay = (t) => new Date(t).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });

function drawDays(width) {
  if (days.length < 2 || !width) return;
  const rows = days.slice(1);
  const top = 34,
    bottom = 233,
    height = bottom + 34 + 21;
  const high = rows.reduce((a, b) => (b.h > a.h ? b : a)),
    low = rows.reduce((a, b) => (b.l < a.l ? b : a));
  const step = width / rows.length,
    y = (price) => bottom - ((price - low.l) / (high.h - low.l)) * (bottom - top);
  const middle = (row) => (rows.indexOf(row) + 0.5) * step;
  const label = (x, at, text) =>
    `<text x="${x.toFixed(1)}" y="${at.toFixed(1)}" fill="white" fill-opacity="0.89" font-size="13" text-anchor="${x < 89 ? 'start' : x > width - 89 ? 'end' : 'middle'}">${text}</text>`;
  const bars = rows
    .map(
      (r, i) =>
        `<rect class="bar" x="${((i + 0.21) * step).toFixed(1)}" y="${y(r.h).toFixed(1)}" width="${(step * 0.55).toFixed(1)}" height="${Math.max(2, y(r.l) - y(r.h)).toFixed(1)}" rx="2" fill="white" fill-opacity="${r.closed ? 0.55 : 1}"/>`
    )
    .join('');
  $('#btcSvg').innerHTML = `<svg viewBox="0 0 ${width} ${height}" tabindex="0" role="img" aria-label="${tr(
    `Bitcoin over the last ${rows.length} days: lowest price ${usd(low.l)}, highest ${usd(high.h)}. Use left and right arrow keys to read each day.`,
    `Bitcoin sur les ${rows.length} derniers jours : plus bas ${usd(low.l)}, plus haut ${usd(high.h)}. Utilisez les flèches gauche et droite pour lire chaque jour.`
  )}">${bars}${label(middle(high), y(high.h) - 8, usd(high.h))}${label(middle(low), y(low.l) + 21, usd(low.l))}${label(0, height - 3, shortDay(rows[0].t))}${label(width, height - 3, tr('Today', 'Aujourd’hui'))}</svg>`;
  bindBars({
    wrap: $('#btcBars'),
    svg: $('#btcSvg svg'),
    tip: $('#btcTip'),
    describe: (i) => {
      const day = rows[i],
        before = days[i];
      return `<b>${usd(day.c)}</b> ${chgHtml((day.c / before.c - 1) * 100, 1)}<br>${fmtDate(day.t)}<br>${tr('from', 'de')} ${fmtPrice(day.l)} ${tr('to', 'à')} ${fmtPrice(day.h)}`;
    },
    announce: (text) => ($('#btcRead').textContent = text),
  });
}

function renderMarket() {
  const el = $('#market'),
    title = `<h2>${term('mcap', tr('Whole market', 'Marché total'))}</h2>`;
  if (!global) {
    el.innerHTML = title + (globalErr ? errorBox(globalErr, 'retryGlobal') : skeleton('tall round line block', LOADING));
    return;
  }
  const { mcap, vol, mcapChg, btcDom, ethDom } = global;
  const share = (name, value, icon = '') => (isNum(value) ? `<li>${icon}${name}<b>${fmtPct(value, 1, false)}</b></li>` : '');
  el.innerHTML = `${title}${headline(fmtBig(mcap).short)}${since(mcapChg, 1)}
    <p>${tr(`<b>${fmtBig(vol).short}</b> traded in 24 hours`, `<b>${fmtBig(vol).short}</b> échangés en 24 heures`)}</p>
    <ul class="deck" aria-label="${tr('Share of the market', 'Part du marché')}">${share(tr('Other coins', 'Autres cryptos'), 100 - btcDom - ethDom)}${share('Ethereum', ethDom, coinIcon('ETH'))}${share('Bitcoin', btcDom, coinIcon('BTC'))}</ul>
    ${srcLine('coingecko', global.fetched, global.fromCache ? tr('saved copy', 'copie enregistrée') : '')}${globalErr ? failed(globalErr) : ''}`;
}

function dayWord(c, b) {
  const a = Math.abs(c);
  const big = b === 'BTC' ? [1, 3, 5] : [2, 5, 8];
  if (a < big[0]) return tr(`For ${b} that is a quiet day.`, `Pour ${b}, c’est une journée calme.`);
  if (a < big[1]) return tr(`For ${b} that is a normal day.`, `Pour ${b}, c’est une journée normale.`);
  if (a < big[2]) return tr(`For ${b} that is a big move.`, `Pour ${b}, c’est un gros mouvement.`);
  return tr(`For ${b} that is a very big move: expect nervous markets.`, `Pour ${b}, c’est un très gros mouvement : attendez-vous à des marchés nerveux.`);
}

function renderSummary() {
  const btc = tick.BTC,
    parts = [];
  if (btc) parts.push(dayWord(btc.chg, 'BTC'));
  if (global?.mcap) {
    const moved = fmtPct((global.vol / global.mcap) * 100, 1, false),
      volume = term('volume', tr('volume', 'volume'));
    parts.push(tr(`About ${moved} of the market’s total value changed hands today: that is the ${volume}.`, `Environ ${moved} de la valeur totale du marché a changé de mains aujourd’hui : c’est le ${volume}.`));
  }
  if (isNum(global?.btcDom)) {
    const d = global.btcDom,
      dominance = term('btcdom', tr('Bitcoin dominance', 'dominance du Bitcoin'));
    parts.push(
      d > 55
        ? tr(`The ${dominance} is high: money is concentrated in Bitcoin.`, `La ${dominance} est élevée : l’argent est concentré sur le Bitcoin.`)
        : d < 34
        ? tr(`The ${dominance} is relatively low: altcoins hold a big share.`, `La ${dominance} est plutôt basse : les altcoins pèsent lourd.`)
        : tr(`The ${dominance} is at a middle level.`, `La ${dominance} est à un niveau intermédiaire.`)
    );
  }
  $('#summary').innerHTML = `<h2>${tr('In plain words', 'En mots simples')}</h2>${
    parts.length
      ? `<ul>${parts.map((x) => `<li>${x}</li>`).join('')}</ul><p class="note">${tr('Built from the live figures on this page. It describes what happened, not what happens next.', 'Rédigé à partir des chiffres en direct de cette page. Cela décrit ce qui s’est passé, pas la suite.')}</p>`
      : tickErr || globalErr
      ? `<p class="warn">${tr('The live sources did not respond.', 'Les sources en direct n’ont pas répondu.')}</p>`
      : skeleton('line line short', LOADING)
  }`;
}

const name = (k) => `<span class="k">${k}</span>`;
const tile = (k, v, w, extra = '') => `${name(k)}<span class="v">${v}</span><span class="w">${w}</span>${extra}`;
const waitingTile = (k) => name(k) + skeleton('tall line line short', LOADING);

function moverTile(title, t, text) {
  return tile(title, chgHtml(t.chg, 1), `<a class="coin" href="#/chart?coin=${t.base}">${coinIcon(t.base)}${esc(t.base)}</a> ${text}`);
}

function moodTile() {
  const title = term('fng', tr('Crowd mood', 'Humeur des investisseurs'));
  if (!fng) return fngErr ? name(title) + errorBox(fngErr, 'retryFng') : waitingTile(title);
  const [now, before] = fng.rows;
  return tile(
    title,
    `<span style="color:${fngZone(now.value).color}">${now.value}</span> <small class="muted">/ 100</small>`,
    `${esc(fngLabel(now.label))}${before ? tr(`, yesterday ${before.value}`, `, hier ${before.value}`) : ''}`,
    `<button class="linkbtn" type="button" data-go="feargreed">${tr('Gauge and history ↓', 'Jauge et historique ↓')}</button>`
  );
}

function moverTiles() {
  const rising = tr('Rising today', 'En hausse aujourd’hui'),
    gain = tr('Biggest gain', 'Plus forte hausse'),
    drop = tr('Biggest drop', 'Plus forte baisse');
  const rows = topBases.map((b) => tick[b]).filter(Boolean);
  if (!rows.length) return [rising, gain, drop].map((title) => (tickErr ? '' : waitingTile(title)));
  const ups = rows.filter((r) => r.chg > 0).length,
    ranked = [...rows].sort((a, b) => b.chg - a.chg),
    [best] = ranked,
    worst = ranked[ranked.length - 1];
  return [
    tile(
      rising,
      `${ups} <small class="muted">/ ${rows.length}</small>`,
      ups >= rows.length * (1 - 0.21)
        ? tr('Most of the market is rising together.', 'La majorité du marché monte en même temps.')
        : ups <= rows.length * 0.21
        ? tr('Most of the market is falling together.', 'La majorité du marché baisse en même temps.')
        : tr('The market is mixed.', 'Le marché est partagé.')
    ),
    moverTile(
      gain,
      best,
      best.chg > RISKY_MOVE ? `<span class="warn">${tr('Chasing a move this large is risky.', 'Courir après une hausse aussi forte est risqué.')}</span>` : ''
    ),
    moverTile(drop, worst, ''),
  ];
}

function renderTiles() {
  const [rising, gain, drop] = moverTiles();
  [rising, moodTile(), gain, drop].forEach((html, i) => {
    const slot = $('#tiles').children[i];
    slot.innerHTML = html;
    slot.hidden = !html;
  });
}

function rangeBar(t) {
  if (!(t.high > t.low)) return '—';
  const pos = clamp(((t.price - t.low) / (t.high - t.low)) * 100, 0, 100);
  return `<span class="sr-only">${tr(
    `Low ${fmtPrice(t.low)}, high ${fmtPrice(t.high)}, now at ${Math.round(pos)}% of the range.`,
    `Bas ${fmtPrice(t.low)}, haut ${fmtPrice(t.high)}, actuellement à ${Math.round(pos)} % de la fourchette.`
  )}</span><span aria-hidden="true"><span class="range-end muted">${fmtPrice(t.low)}</span> <span class="rangebar"><b style="left:${pos}%"></b></span> <span class="range-end muted">${fmtPrice(t.high)}</span></span>`;
}

function renderTable() {
  const body = $('#topBody'),
    more = $('#topMore');
  more.hidden = !!filter || topBases.length <= SHOWN;
  more.textContent = expanded ? tr('Show fewer', 'Réduire') : tr(`See all ${topBases.length}`, `Voir les ${topBases.length}`);
  more.setAttribute('aria-expanded', String(expanded));
  if (tickErr && !tickTs) {
    body.innerHTML = `<tr><td colspan="5" class="wrap">${errorBox(tickErr, 'retryTop')}</td></tr>`;
    $('#topSrc').innerHTML = '';
    return;
  }
  if (!tickTs) return;
  let rows = topBases.map((b) => tick[b]).filter(Boolean);
  if (filter) rows = rows.filter((r) => r.base.includes(filter));
  rows.sort((a, b) => (sortKey === 'base' ? a.base.localeCompare(b.base) : a[sortKey] - b[sortKey]) * sortDir);
  if (!filter && !expanded) rows = rows.slice(0, SHOWN);
  root.querySelectorAll('th button[data-sort]').forEach((b) => {
    b.closest('th').setAttribute('aria-sort', b.dataset.sort === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none');
  });
  body.innerHTML = rows.length
    ? rows
        .map(
          (t) =>
            `<tr class="click" data-coin="${t.base}"><td><a class="coin" href="#/chart?coin=${t.base}">${coinIcon(t.base)}${esc(t.base)}</a></td><td>${fmtPrice(t.price)}</td><td>${chgHtml(t.chg)}</td><td>${rangeBar(t)}</td><td>${fmtBig(t.qv).short}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="5">${tr(`No coin matches “${esc(filter)}”.`, `Aucune crypto ne correspond à « ${esc(filter)} ».`)}</td></tr>`;
  $('#topSrc').innerHTML =
    srcLine('binance', tickTs, tr('24h tickers', 'cotations 24h')) +
    (tickErr
      ? `<p class="warn" role="alert">${tr(
          `⚠ Latest refresh failed (${esc(tickErr)}). Showing the figures from ${fmtTime(tickTs)}.`,
          `⚠ La dernière actualisation a échoué (${esc(tickErr)}). Chiffres affichés : ceux de ${fmtTime(tickTs)}.`
        )}</p>`
      : '');
}
