/* Market overview: global stats, plain-language summary, top coins. */

import { $, esc, fmtPrice, fmtPct, fmtBig, chgHtml, fmtTime, fmtDate, usd, isNum, clamp } from '../util.js';
import { getUniverse, getTickers, getGlobal, getFearGreed, srcLine, errorBox } from '../data.js';
import { explain, explainText, term } from '../ui.js';
import { tr } from '../i18n.js';
import { fngZone, fngLabel } from './feargreed.js';
import { autoTick } from './checklist.js';

const WRAPPED = new Set(['WBTC', 'WBETH', 'BETH', 'BTCB']); // wrapped duplicates of BTC/ETH
let root, timer, topBases = [], tick = {}, tickTs = 0, sortKey = 'qv', sortDir = -1, filter = '';
let global = null, globalErr = '', fng = null, fngErr = '', tickErr = '';

export const home = {
  init(sec) {
    root = sec;
    $('.body', root).innerHTML = `
      <div class="card hl b-only" id="welcome">
        <h2>${tr('New to crypto? Start here.', 'Nouveau dans la crypto ? Commencez ici.')}</h2>
        <p>${tr(
          'This app teaches you to <b>read</b> the market and <b>practise</b> with pretend money before you ever risk real money. Every number has a “What does this mean?” box. You can turn them off with <b>Beginner mode</b> at the top.',
          'Cette application vous apprend à <b>lire</b> le marché et à vous <b>entraîner</b> avec de l’argent fictif avant de risquer de l’argent réel. Chaque chiffre a une case « Qu’est-ce que ça veut dire ? ». Vous pouvez les masquer avec le <b>mode débutant</b> en haut.'
        )}</p>
        <ol class="steps">
          <li>${tr('<b>Learn the basics.</b> 12 short lessons with quizzes.', '<b>Apprenez les bases.</b> 12 leçons courtes avec quiz.')}<br><button class="btn sm" data-go="academy">${tr('Open the Academy', 'Ouvrir l’Académie')}</button></li>
          <li>${tr('<b>Look, don’t touch.</b> Read candles and the market mood.', '<b>Regardez sans toucher.</b> Lisez les bougies et l’humeur du marché.')}<br><button class="btn sm alt" data-go="chart">${tr('Analyse a coin', 'Analyser une crypto')}</button></li>
          <li>${tr('<b>Practise with fake money.</b> Paper trading at real prices.', '<b>Entraînez-vous avec de l’argent fictif.</b> Trading fictif aux prix réels.')}<br><button class="btn sm alt" data-go="signals">${tr('Make a test trade', 'Faire un test trade')}</button></li>
        </ol>
      </div>
      <div class="card" id="summary" aria-live="polite"><h2>${tr('Today in plain words', 'Aujourd’hui, en mots simples')}</h2><div class="loading">${tr('Loading live market data…', 'Chargement des données de marché…')}</div></div>
      <div class="grid stats home-stats" id="stats"></div>
      <div class="card" style="margin-top:14px">
        <div class="flex"><h2 style="margin:0">${tr('Top coins by trading volume', 'Cryptos les plus échangées')}</h2><span class="spacer"></span>
          <div style="min-width:160px;flex:0 1 220px"><label for="hFilter" class="sr-only">${tr('Filter coins', 'Filtrer les cryptos')}</label><input id="hFilter" type="search" placeholder="${tr('Filter, e.g. SOL', 'Filtrer, par ex. SOL')}" autocomplete="off"></div></div>
        <p class="sub">${tr(
          'The 20 most traded coins on Binance against USDT over the last 24 hours (stablecoins left out). Select a coin to analyse it.',
          'Les 20 cryptos les plus échangées sur Binance contre l’USDT sur les dernières 24 heures (stablecoins exclus). Choisissez une crypto pour l’analyser.'
        )}</p>
        <p><button class="btn sm" type="button" data-go="signals">${tr('See explicit BUY / SELL signals for the top 50 coins →', 'Voir les signaux ACHETER / VENDRE des 50 premières cryptos →')}</button></p>
        <div class="tw" role="region" aria-label="${tr('Top coins table', 'Tableau des principales cryptos')}" tabindex="0"><table id="topTbl"><thead><tr>
          <th scope="col"><button type="button" data-sort="base">${tr('Coin', 'Crypto')}</button></th>
          <th scope="col"><button type="button" data-sort="price">${tr('Price (USDT)', 'Prix (USDT)')}</button></th>
          <th scope="col"><button type="button" data-sort="chg">24h</button></th>
          <th scope="col">${tr('24h low → high', 'Bas → haut 24h')}</th>
          <th scope="col"><button type="button" data-sort="qv">${tr('24h volume', 'Volume 24h')}</button></th></tr></thead><tbody id="topBody"><tr><td colspan="5"><span class="loading">${tr('Loading…', 'Chargement…')}</span></td></tr></tbody></table></div>
        <div id="topSrc"></div>
        ${explainText(
          tr(
            `<p><b>Price</b>: the last trade price in USDT (≈ US dollars). <b>24h</b>: change versus 24 hours ago. <b>24h low → high</b>: the cheapest and most expensive price of the last day. The marker shows where the price sits now, so a marker at the far right means it is trading near the day’s high.</p><p><b>24h volume</b>: dollar value traded in the last day. Bigger volume usually means a more liquid coin that is harder to manipulate.</p>`,
            `<p><b>Prix</b> : le prix du dernier échange en USDT (≈ dollars américains). <b>24h</b> : la variation par rapport à il y a 24 heures. <b>Bas → haut 24h</b> : le prix le plus bas et le plus haut de la dernière journée. Le repère montre où se trouve le prix maintenant : tout à droite, il est proche du plus haut du jour.</p><p><b>Volume 24h</b> : la valeur en dollars échangée sur la dernière journée. Un gros volume signifie en général une crypto plus liquide, plus difficile à manipuler.</p>`
          ),
          tr('What do these columns mean?', 'Que veulent dire ces colonnes ?')
        )}
      </div>`;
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
    });
    $('#topBody').addEventListener('click', (e) => {
      const row = e.target.closest('tr[data-coin]');
      if (row && !e.target.closest('a')) location.hash = '#/chart?coin=' + row.dataset.coin;
    });
  },
  show() {
    refresh();
    clearInterval(timer);
    timer = setInterval(refresh, 30000);
  },
  hide() {
    clearInterval(timer);
  },
};

let n = 0;
function refresh() {
  loadTickers();
  if (n % 6 === 0) loadGlobal(); // every 3 min (CoinGecko free tier is rate-limited)
  if (n % 20 === 0) loadFng(); // every 10 min (the index updates daily)
  n++;
}

async function loadTickers(forceUniverse = false) {
  try {
    if (!topBases.length || forceUniverse) {
      const u = await getUniverse(forceUniverse);
      topBases = u.list.filter((x) => !x.stable && !WRAPPED.has(x.base)).slice(0, 20).map((x) => x.base);
    }
    tick = await getTickers(topBases);
    tickTs = Date.now();
    tickErr = '';
    if (tick.BTC && !document.hidden) autoTick({ btc: true });
  } catch (e) {
    tickErr = e.message;
  }
  renderTable();
  renderStats();
  renderSummary();
}

async function loadGlobal(force = false) {
  try {
    global = await getGlobal({ force });
    globalErr = global.staleError || '';
  } catch (e) {
    global = null;
    globalErr = e.message;
  }
  renderStats();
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
  renderStats();
  renderSummary();
}

function rangeBar(t) {
  if (!(t.high > t.low)) return '—';
  const pos = clamp(((t.price - t.low) / (t.high - t.low)) * 100, 0, 100);
  return `<span class="sr-only">${tr(
    `Low ${fmtPrice(t.low)}, high ${fmtPrice(t.high)}, now at ${Math.round(pos)}% of the range.`,
    `Bas ${fmtPrice(t.low)}, haut ${fmtPrice(t.high)}, actuellement à ${Math.round(pos)} % de la fourchette.`
  )}</span><span aria-hidden="true" class="muted" style="font-size:12px">${fmtPrice(t.low)} </span><span class="rangebar" aria-hidden="true"><b style="left:${pos}%"></b></span><span aria-hidden="true" class="muted" style="font-size:12px"> ${fmtPrice(t.high)}</span>`;
}

function renderTable() {
  const body = $('#topBody');
  if (tickErr && !tickTs) {
    body.innerHTML = `<tr><td colspan="5" style="white-space:normal">${errorBox(tickErr, 'retryTop')}</td></tr>`;
    $('#topSrc').innerHTML = '';
    return;
  }
  if (!tickTs) return;
  let rows = topBases.map((b) => tick[b]).filter(Boolean);
  if (filter) rows = rows.filter((r) => r.base.includes(filter));
  rows.sort((a, b) => (sortKey === 'base' ? a.base.localeCompare(b.base) : a[sortKey] - b[sortKey]) * sortDir);
  root.querySelectorAll('th button[data-sort]').forEach((b) => {
    b.closest('th').setAttribute('aria-sort', b.dataset.sort === sortKey ? (sortDir > 0 ? 'ascending' : 'descending') : 'none');
  });
  body.innerHTML = rows.length
    ? rows
        .map(
          (t) =>
            `<tr class="click" data-coin="${t.base}"><td><a class="coin" href="#/chart?coin=${t.base}" style="color:inherit;text-decoration:none"><i aria-hidden="true">${esc(t.base.slice(0, 4))}</i>${esc(t.base)}</a></td><td>${fmtPrice(t.price)}</td><td>${chgHtml(
              t.chg
            )}</td><td>${rangeBar(t)}</td><td>${fmtBig(t.qv).short}</td></tr>`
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

function stat(k, v, w, src, exp, extraCls = '') {
  return `<div class="stat ${extraCls}"><span class="k">${k}</span><span class="v">${v}</span>${w ? `<span class="w">${w}</span>` : ''}${src}${exp}</div>`;
}

function renderStats() {
  const out = [];
  // CoinGecko global
  if (global) {
    const mc = fmtBig(global.mcap),
      vol = fmtBig(global.vol);
    const src =
      srcLine('coingecko', global.fetched, global.fromCache ? tr('saved copy', 'copie enregistrée') : '') +
      (globalErr ? `<p class="warn" style="font-size:12px">${tr('⚠ Newest request failed:', '⚠ La dernière requête a échoué :')} ${esc(globalErr)}</p>` : '');
    const up = global.mcapChg >= 0;
    const ch = fmtPct(Math.abs(global.mcapChg), 1, false);
    const mcNow = isNum(global.mcapChg)
      ? tr(
          `Right now the whole crypto market is worth about <b>${mc.words}</b>, ${up ? 'up' : 'down'} ${ch} in 24 hours.`,
          `En ce moment, l’ensemble du marché crypto vaut environ <b>${mc.words}</b>, ${up ? 'en hausse' : 'en baisse'} de ${ch} sur 24 heures.`
        )
      : '';
    out.push(stat(tr('Total crypto market cap', 'Capitalisation crypto totale'), `${mc.short} <small>${chgHtml(global.mcapChg, 1)}</small>`, mc.words, src, explain('mcap', mcNow)));
    const ratio = global.mcap ? (global.vol / global.mcap) * 100 : null;
    out.push(
      stat(
        tr('24h trading volume (all crypto)', 'Volume échangé 24h (toutes cryptos)'),
        vol.short,
        vol.words,
        src,
        explain(
          'volume',
          isNum(ratio)
            ? tr(`Today about ${fmtPct(ratio, 1, false)} of the market’s total value changed hands.`, `Aujourd’hui, environ ${fmtPct(ratio, 1, false)} de la valeur totale du marché a changé de mains.`)
            : ''
        )
      )
    );
    const d = global.btcDom;
    out.push(
      stat(
        tr('Bitcoin dominance', 'Dominance du Bitcoin'),
        fmtPct(d, 1, false),
        isNum(global.ethDom) ? tr('Ethereum: ', 'Ethereum : ') + fmtPct(global.ethDom, 1, false) : '',
        src,
        explain(
          'btcdom',
          isNum(d)
            ? tr(`Bitcoin is ${fmtPct(d, 0, false)} of all crypto. `, `Le Bitcoin représente ${fmtPct(d, 0, false)} de toutes les cryptos. `) +
                (d > 55
                  ? tr('That is high: money is concentrated in Bitcoin.', 'C’est élevé : l’argent est concentré sur le Bitcoin.')
                  : d < 45
                  ? tr('That is relatively low: altcoins hold a big share.', 'C’est plutôt bas : les altcoins pèsent lourd.')
                  : tr('That is a middle level.', 'C’est un niveau intermédiaire.'))
            : ''
        )
      )
    );
  } else if (globalErr) {
    out.push(`<div class="stat" style="grid-column:1/-1"><span class="k">${tr('Market cap, volume, Bitcoin dominance', 'Capitalisation, volume, dominance du Bitcoin')}</span>${errorBox(globalErr, 'retryGlobal')}</div>`);
  } else out.push(`<div class="stat"><span class="k">${tr('Global market', 'Marché global')}</span><span class="loading">${tr('Loading CoinGecko…', 'Chargement de CoinGecko…')}</span></div>`);

  // Fear & Greed
  const fgTitle = tr('Fear & Greed Index', 'Indice Fear & Greed');
  if (fng) {
    const r = fng.rows[0],
      z = fngZone(r.value);
    const prev = fng.rows[1];
    out.push(
      stat(
        fgTitle,
        `<span style="color:${z.color}">${r.value}</span> <small class="muted">/ 100</small>`,
        `${esc(fngLabel(r.label))}${prev ? tr(` · yesterday ${prev.value}`, ` · hier ${prev.value}`) : ''}`,
        srcLine('fng', fng.fetched, tr('value for ', 'valeur du ') + fmtDate(r.ts)),
        explain('fng', esc(z.short)) + `<button class="linkbtn" data-go="feargreed">${tr('Full gauge and 30-day history ↓', 'Jauge complète et historique sur 30 jours ↓')}</button>`
      )
    );
  } else if (fngErr) out.push(`<div class="stat"><span class="k">${fgTitle}</span>${errorBox(fngErr, 'retryFng')}</div>`);
  else out.push(`<div class="stat"><span class="k">${fgTitle}</span><span class="loading">${tr('Loading…', 'Chargement…')}</span></div>`);

  // BTC / ETH from Binance
  for (const b of ['BTC', 'ETH']) {
    const t = tick[b];
    if (!t) continue;
    const ch = fmtPct(Math.abs(t.chg), 1, false);
    out.push(
      stat(
        b === 'BTC' ? 'Bitcoin (BTC)' : 'Ethereum (ETH)',
        `${usd(t.price)} <small>${chgHtml(t.chg)}</small>`,
        tr(`24h range ${fmtPrice(t.low)} – ${fmtPrice(t.high)}`, `Fourchette 24h ${fmtPrice(t.low)} – ${fmtPrice(t.high)}`),
        srcLine('binance', tickTs),
        explain(
          'change24h',
          tr(`${b} is ${t.chg >= 0 ? 'up' : 'down'} ${ch} versus 24 hours ago. `, `${b} est ${t.chg >= 0 ? 'en hausse' : 'en baisse'} de ${ch} par rapport à il y a 24 heures. `) + dayWord(t.chg, b)
        )
      )
    );
  }
  $('#stats').innerHTML = out.join('');
}

function dayWord(c, b) {
  const a = Math.abs(c);
  const big = b === 'BTC' ? [1, 3, 6] : [1.5, 4, 8];
  if (a < big[0]) return tr(`For ${b} that is a quiet day.`, `Pour ${b}, c’est une journée calme.`);
  if (a < big[1]) return tr(`For ${b} that is a normal day.`, `Pour ${b}, c’est une journée normale.`);
  if (a < big[2]) return tr(`For ${b} that is a big move.`, `Pour ${b}, c’est un gros mouvement.`);
  return tr(`For ${b} that is a very big move: expect nervous markets.`, `Pour ${b}, c’est un très gros mouvement : attendez-vous à des marchés nerveux.`);
}

function renderSummary() {
  const el = $('#summary');
  const parts = [];
  const h2 = `<h2>${tr('Today in plain words', 'Aujourd’hui, en mots simples')}</h2>`;
  const rows = topBases.map((b) => tick[b]).filter(Boolean);
  if (rows.length) {
    const btc = tick.BTC;
    if (btc)
      parts.push(
        `<li>${tr(`Bitcoin is at <b>${usd(btc.price)}</b>, ${chgHtml(btc.chg)} in 24 hours.`, `Le Bitcoin est à <b>${usd(btc.price)}</b>, ${chgHtml(btc.chg)} sur 24 heures.`)} ${dayWord(btc.chg, 'BTC')}</li>`
      );
    const ups = rows.filter((r) => r.chg > 0).length;
    parts.push(
      `<li>${tr(`<b>${ups} of the ${rows.length}</b> most traded coins are up today.`, `<b>${ups} des ${rows.length}</b> cryptos les plus échangées sont en hausse aujourd’hui.`)} ${
        ups >= rows.length * 0.75
          ? tr('Most of the market is rising together.', 'La majorité du marché monte en même temps.')
          : ups <= rows.length * 0.25
          ? tr('Most of the market is falling together.', 'La majorité du marché baisse en même temps.')
          : tr('The market is mixed.', 'Le marché est partagé.')
      }</li>`
    );
    const s = [...rows].sort((a, b) => b.chg - a.chg);
    const g = s[0],
      l = s[s.length - 1];
    const ga = `<a href="#/chart?coin=${g.base}">${esc(g.base)}</a> ${chgHtml(g.chg, 1)}`,
      la = `<a href="#/chart?coin=${l.base}">${esc(l.base)}</a> ${chgHtml(l.chg, 1)}`;
    parts.push(
      `<li>${tr(`Biggest gain: ${ga}. Biggest drop: ${la}.`, `Plus forte hausse : ${ga}. Plus forte baisse : ${la}.`)}${
        Math.abs(g.chg) > 15 ? ` <span class="warn">${tr('Moves this large are risky to chase.', 'Courir après des mouvements aussi forts est risqué.')}</span>` : ''
      }</li>`
    );
  }
  if (fng) {
    const r = fng.rows[0];
    parts.push(
      `<li>${tr(
        `Crowd mood: <b>${esc(fngLabel(r.label))}</b> (${r.value}/100 on the ${term('fng', 'Fear & Greed Index')}).`,
        `Humeur des investisseurs : <b>${esc(fngLabel(r.label))}</b> (${r.value}/100 sur l’${term('fng', 'indice Fear & Greed')}).`
      )}</li>`
    );
  }
  if (global && isNum(global.mcapChg))
    parts.push(
      `<li>${tr(
        `Total crypto value: <b>${fmtBig(global.mcap).words}</b> (${chgHtml(global.mcapChg, 1)} in 24h).`,
        `Valeur totale des cryptos : <b>${fmtBig(global.mcap).words}</b> (${chgHtml(global.mcapChg, 1)} sur 24h).`
      )}</li>`
    );
  if (!parts.length) {
    el.innerHTML =
      h2 +
      (tickErr || globalErr || fngErr
        ? `<p class="warn">${tr('The live sources did not respond, so there is no summary right now. Details are shown below.', 'Les sources en direct n’ont pas répondu, il n’y a donc pas de résumé pour l’instant. Les détails sont affichés plus bas.')}</p>`
        : `<div class="loading">${tr('Loading live market data…', 'Chargement des données de marché…')}</div>`);
    return;
  }
  el.innerHTML = `${h2}<ul style="margin:0;padding-left:18px">${parts.join('')}</ul>
    <p class="note">${tr(
      'Built automatically from the live figures below (Binance, CoinGecko, alternative.me). It describes what happened. It does not predict what happens next.',
      'Rédigé automatiquement à partir des chiffres en direct ci-dessous (Binance, CoinGecko, alternative.me). Cela décrit ce qui s’est passé, sans prédire la suite.'
    )}</p>`;
}
