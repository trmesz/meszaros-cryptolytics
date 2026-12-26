/* The Trade space: signals and test trades. This file: the scanner, explicit BUY / SELL / WAIT for many coins, from the
   same fixed rules as the coin analysis, plus each coin's real track record of those rules. Nothing is
   predicted or invented. The test-trade half (account, open trades, journal) is mounted from paper.js. */

import { $, esc, fmtPrice, fmtPct, fmtNum, fmtBig, fmtDate, fmtTime, chgHtml, usd, TF } from '../util.js';
import { getUniverse, getKlines, srcLine, errorBox } from '../data.js';
import { explainText, tfSeg, segValue, term } from '../ui.js';
import { analyzeCandles, verdict, levels, trackRecord, HIGHER, HIGH_VOL, RULEBOOK } from '../engine.js';
import { onAccount, refreshPrices } from '../account.js';
import { openTicket } from '../ticket.js';
import { mountPaper, renderPaper, showTrade, heldHtml } from './paper.js';
import { tr, tfShort } from '../i18n.js';

const WRAPPED = new Set(['WBTC', 'WBETH', 'BETH', 'BTCB']);
const THIN = 10e6; // under $10M traded in 24h = thin liquidity warning
const W_BUY = tr('BUY', 'ACHETER'),
  W_SELL = tr('SELL', 'VENDRE'),
  W_WAIT = tr('WAIT', 'ATTENDRE');

let root, scan = null, busy = false, filter = 'all', q = '', runId = 0;

export const signals = {
  init(sec) {
    root = sec;
    $('.body', root).innerHTML = `
      <div id="sBar"></div>
      <nav class="subnav" aria-label="${tr('Signals & test trades', 'Signaux & test trade')}"><a href="#/signals" data-view="trade">${tr('Signals & open trades', 'Signaux & trades ouverts')}</a><a href="#/signals?view=journal" data-view="journal">${tr('Journal & results', 'Journal & résultats')}</a></nav>
      <div id="vTrade">
      <div id="sTrades"></div>
      <div class="card">
        <h2>${tr('Find a signal', 'Trouver un signal')}</h2>
        <div class="info warnbox">${tr(
          '<b>Read this first.</b> These are explicit outputs of fixed rules, not advice and not predictions. No person, rule or AI can know whether a coin will go up. Each coin shows how these rules <i>actually did</i> on its own history, so you can judge them yourself. Never buy without a stop-loss, and never risk more than 1–2% of your account on one trade.',
          '<b>À lire d’abord.</b> Ce sont les résultats explicites de règles fixes, ni des conseils ni des prédictions. Aucune personne, aucune règle, aucune IA ne peut savoir si une crypto va monter. Chaque crypto montre comment ces règles se sont <i>réellement comportées</i> sur son propre historique, pour que vous puissiez en juger vous-même. N’achetez jamais sans stop-loss, et ne risquez jamais plus de 1–2 % de votre compte sur un seul trade.'
        )}</div>
        <div class="row" style="margin-top:12px">
          <div>${tfSeg('sTf', '1d', ['4h', '1d', '1w'], tr('Signal timeframe', 'Unité de temps des signaux'))}</div>
          <div><label for="sN">${tr('Coins to scan', 'Cryptos à analyser')}</label><select id="sN"><option value="30">${tr('Top 30 by volume', 'Top 30 par volume')}</option><option value="50" selected>${tr('Top 50 by volume', 'Top 50 par volume')}</option><option value="100">${tr(
      'Top 100 by volume',
      'Top 100 par volume'
    )}</option></select></div>
          <div class="end"><button class="btn" type="button" id="sGo">${tr('Scan now', 'Analyser maintenant')}</button></div>
        </div>
        <div id="sProg" aria-live="polite"></div>
        <p class="note b-only">${tr(
          'Beginners: use <b>1d</b> (daily) signals. They change slowly and are less noisy. A daily signal is checked against the weekly trend before it can say BUY or SELL.',
          'Débutants : utilisez les signaux <b>1j</b> (journaliers). Ils changent lentement et sont moins bruités. Un signal journalier est confronté à la tendance hebdomadaire avant de pouvoir dire ACHETER ou VENDRE.'
        )}</p>
      </div>
      <div id="sOut"></div>
      <div class="card"><h2>${tr('How a coin gets each label', 'Comment une crypto obtient chaque étiquette')}</h2>
        <ul>
          <li>${tr(
            '<b class="up">BUY</b>: at least 80% of the 7 checks (trend, momentum, stretch) are bullish, RSI is under 70, and the bigger timeframe is not bearish. The plan is entry at the last close, stop-loss 1.5 × ATR below, target 1.5 × that distance above.',
            '<b class="up">ACHETER</b> : au moins 80 % des 7 vérifications (tendance, momentum, extension) sont haussières, le RSI est sous 70, et l’unité de temps supérieure n’est pas baissière. Le plan : entrée à la dernière clôture, stop-loss 1,5 × ATR en dessous, objectif à 1,5 × cette distance au-dessus.'
          )}</li>
          <li>${tr(
            '<b class="down">SELL</b>: at most 20% of checks are bullish, RSI is above 30, and the bigger timeframe is not bullish. For spot holders that means sell or reduce; for everyone else, do not buy.',
            '<b class="down">VENDRE</b> : au plus 20 % des vérifications sont haussières, le RSI est au-dessus de 30, et l’unité de temps supérieure n’est pas haussière. Pour ceux qui détiennent, cela veut dire vendre ou alléger ; pour les autres, ne pas acheter.'
          )}</li>
          <li>${tr('<b class="warn">WAIT</b>: everything else. No clear setup, or a setup blocked by a safety rule.', '<b class="warn">ATTENDRE</b> : tout le reste. Pas de configuration claire, ou une configuration bloquée par une règle de sécurité.')}</li>
          <li>${tr(
            '<b>Track record</b>: every past signal of the same type on that coin and timeframe is replayed on real candles with the same stop and target, fees included. The higher-timeframe filter is not applied in the replay. “+2.3R” means the signals together made 2.3 times the amount risked per trade.',
            '<b>Historique</b> : chaque signal passé du même type, sur cette crypto et cette unité de temps, est rejoué sur les vraies bougies avec le même stop et le même objectif, frais inclus. Le filtre de l’unité de temps supérieure n’est pas appliqué dans ce rejeu. « +2,3R » signifie que l’ensemble des signaux a rapporté 2,3 fois le montant risqué par trade.'
          )}</li>
        </ul>
        <details><summary class="linkbtn">${tr('Full rule book', 'Règlement complet')}</summary><ol>${RULEBOOK.map((r) => `<li>${esc(r)}</li>`).join('')}</ol></details>
        ${explainText(
          tr(
            `<p><b>R</b> is the amount you risk on one trade (entry minus stop). Winning “1.5R” on a $10 risk means +$15. Losing “1R” means −$10. Thinking in R lets you compare trades of any size. See ${term('rr', 'risk/reward')}.</p>`,
            `<p><b>R</b> est le montant que vous risquez sur un trade (entrée moins stop). Gagner « 1,5R » avec un risque de 10 $, c’est +15 $. Perdre « 1R », c’est −10 $. Raisonner en R permet de comparer des trades de toutes tailles. Voir ${term('rr', 'rapport risque/rendement')}.</p>`
          ),
          tr('What is “R”?', 'Qu’est-ce que « R » ?')
        )}
      </div>
      </div>
      <div id="vJournal" hidden></div>`;
    mountPaper({ bar: $('#sBar'), trades: $('#sTrades'), journal: $('#vJournal') });
    onAccount(renderHeld);
    $('#sGo').onclick = run;
    root.addEventListener('click', (e) => {
      const f = e.target.closest('[data-filter]');
      if (f) {
        filter = f.dataset.filter;
        renderTable();
      }
      if (e.target.id === 'sRetry') run();
      const t = e.target.closest('[data-trade]');
      if (t) testTrade(t.dataset.trade);
    });
    root.addEventListener('input', (e) => {
      if (e.target.id === 'sQ') {
        q = e.target.value.trim().toUpperCase();
        renderTable();
      }
    });
  },
  show(p) {
    const view = p.view === 'journal' ? 'journal' : 'trade';
    $('#vTrade').hidden = view !== 'trade';
    $('#vJournal').hidden = view !== 'journal';
    root.querySelectorAll('.subnav a').forEach((a) => (a.dataset.view === view ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current')));
    renderPaper();
    refreshPrices();
    if (p.mine) {
      // One-time instruction ("see it", "sell my trade"): drop it from the address so a reload does not repeat it.
      history.replaceState(null, '', '#/signals');
      showTrade(p.mine, p.act);
    }
    if (view !== 'trade') return;
    const want = ['4h', '1d', '1w'].includes(p.tf) ? p.tf : null;
    if (want) root.querySelector(`input[name="sTf"][value="${want}"]`).checked = true;
    if ((!scan || (want && scan.tf !== want)) && !busy) run();
  },
};

/** Open the ticket for a scanned coin, with the plan of its BUY signal when it has one. */
function testTrade(sym) {
  const x = scan?.rows.find((r) => r.coin.base === sym);
  if (x?.v?.dir > 0) openTicket({ sym, sl: x.lv.stop, tp: x.lv.t1, source: 'Buy / Sell signal' });
  else openTicket({ sym });
}

/** Signals on coins you already hold say so, with the live result. */
function renderHeld() {
  root.querySelectorAll('[data-held]').forEach((el) => {
    const html = heldHtml(el.dataset.held, +el.dataset.dir);
    // Refreshed every 30 s: leave a button the keyboard is on where it is.
    if (el.contains(document.activeElement) && html) return;
    el.innerHTML = html;
    el.hidden = !html;
  });
}

async function pool(items, n, fn) {
  let i = 0;
  const workers = Array.from({ length: n }, async () => {
    while (i < items.length) {
      const idx = i++;
      await fn(items[idx], idx);
    }
  });
  await Promise.all(workers);
}

async function run() {
  if (busy) return;
  busy = true;
  const my = ++runId;
  const tf = segValue(root, 'sTf'),
    hi = HIGHER[tf],
    N = +$('#sN').value;
  $('#sGo').disabled = true;
  const prog = $('#sProg');
  prog.innerHTML = `<div class="loading">${tr('Getting the list of coins…', 'Récupération de la liste des cryptos…')}</div>`;
  try {
    const u = await getUniverse();
    const coins = u.list.filter((x) => !x.stable && !WRAPPED.has(x.base)).slice(0, N);
    const rows = [],
      failed = [];
    let done = 0;
    await pool(coins, 6, async (cn) => {
      try {
        const [k, kh] = await Promise.all([getKlines(cn.base, tf, { limit: 500 }), hi ? getKlines(cn.base, hi, { limit: 300 }) : Promise.resolve(null)]);
        const r = analyzeCandles(k, tf);
        if (r.insufficient) {
          rows.push({ coin: cn, insufficient: true, n: r.n });
        } else {
          const h = kh ? analyzeCandles(kh, hi) : null;
          const v = verdict(r, h);
          const rec = v.dir ? trackRecord(r, v.dir) : null;
          rows.push({ coin: cn, r, h, v, lv: levels(r, v.dir), rec, live: k[k.length - 1] });
        }
      } catch (e) {
        failed.push(cn.base);
      }
      done++;
      if (my === runId)
        prog.innerHTML = `<div class="loading">${tr(`Scanning ${done} of ${coins.length} coins…`, `Analyse de ${done} cryptos sur ${coins.length}…`)}</div><div class="progress" aria-hidden="true"><b style="width:${(done / coins.length) * 100}%"></b></div>`;
    });
    if (my !== runId) return;
    scan = { tf, hi, rows, failed, ts: Date.now(), n: coins.length };
    prog.innerHTML = '';
    render();
  } catch (e) {
    prog.innerHTML = errorBox(e.message, 'sRetry');
  } finally {
    busy = false;
    $('#sGo').disabled = false;
  }
}

const strength = (x) => (x.v ? x.r.score / x.r.tot : 0);
const pl = (n, en, fr) => tr(`${n} ${en}${n > 1 ? 's' : ''}`, `${n} ${fr}${n > 1 ? 's' : ''}`);

function recText(rec, dir) {
  const word = dir > 0 ? W_BUY : W_SELL;
  if (!rec || !rec.signals) return `<span class="muted">${tr(`No earlier ${word} signal in the loaded history.`, `Aucun signal ${word} antérieur dans l’historique chargé.`)}</span>`;
  const closed = rec.wins + rec.losses;
  const net = `<b class="${rec.netR >= 0 ? 'up' : 'down'}">${rec.netR >= 0 ? '+' : '−'}${fmtNum(Math.abs(rec.netR), 1)}R</b>`;
  return (
    tr(
      `${pl(rec.signals, `past ${word} signal`, '')} since ${fmtDate(rec.from)}: <b class="up">${rec.wins} hit target</b>, <b class="down">${rec.losses} hit stop</b>${rec.open ? `, ${rec.open} still open` : ''}. `,
      `${rec.signals} signa${rec.signals > 1 ? 'ux' : 'l'} ${word} passé${rec.signals > 1 ? 's' : ''} depuis le ${fmtDate(rec.from)} : <b class="up">${rec.wins} à l’objectif</b>, <b class="down">${rec.losses} au stop</b>${rec.open ? `, ${rec.open} encore ouvert${rec.open > 1 ? 's' : ''}` : ''}. `
    ) + (closed ? tr(`Net ${net} after fees.`, `Net ${net} après frais.`) : '')
  );
}

function badge(dir) {
  return dir > 0 ? `<span class="sig buy">${W_BUY}</span>` : dir < 0 ? `<span class="sig sell">${W_SELL}</span>` : `<span class="sig wait">${W_WAIT}</span>`;
}

function flags(x) {
  const f = [];
  if (x.coin.qv < THIN) f.push(`<span class="chip warn" title="${tr('Less than $10M traded in 24h', 'Moins de 10 M$ échangés en 24h')}">${tr('⚠ thin trading', '⚠ peu d’échanges')}</span>`);
  if (x.r.atrPct > HIGH_VOL[x.r.tf]) f.push(`<span class="chip warn" title="${tr('ATR above the normal range for this timeframe', 'ATR au-dessus de la normale pour cette unité de temps')}">${tr('⚠ very volatile', '⚠ très volatile')}</span>`);
  return f.join(' ');
}

function card(x) {
  const { coin, r, v, lv, rec, live } = x;
  const a = esc(coin.base);
  const stopPct = v.dir > 0 ? ((lv.entry - lv.stop) / lv.entry) * 100 : 0;
  const hiTxt = x.h && !x.h.insufficient ? (x.h.rawDir > 0 ? tr('up', 'haussière') : x.h.rawDir < 0 ? tr('down', 'baissière') : tr('mixed', 'mitigée')) : tr('n/a', 'n.d.');
  const plan =
    v.dir > 0
      ? `<p class="plan">${tr(
          `<b>What the rules say: BUY ${a}</b> near ${usd(lv.entry)}, with a stop-loss at <b class="down">${usd(lv.stop)}</b> (${fmtPct(-stopPct, 1)}) and a target at <b class="up">${usd(lv.t1)}</b> (${fmtPct(stopPct * 1.5, 1)}).`,
          `<b>Ce que disent les règles : ACHETER ${a}</b> vers ${usd(lv.entry)}, avec un stop-loss à <b class="down">${usd(lv.stop)}</b> (${fmtPct(-stopPct, 1)}) et un objectif à <b class="up">${usd(lv.t1)}</b> (${fmtPct(stopPct * 1.5, 1)}).`
        )}</p>${
          stopPct > 10
            ? `<p class="warn" style="font-size:13px;margin:0 0 6px">${tr(
                `⚠ The stop is ${fmtNum(stopPct, 0)}% away because this coin swings a lot. To keep a 1% account risk, the position would be only about ${fmtNum(100 / stopPct, 0)}% of your account.`,
                `⚠ Le stop est à ${fmtNum(stopPct, 0)} % car cette crypto varie beaucoup. Pour garder un risque de 1 % du compte, la position ne représenterait qu’environ ${fmtNum(100 / stopPct, 0)} % de votre compte.`
              )}</p>`
            : ''
        }`
      : `<p class="plan">${tr(
          `<b>What the rules say: SELL ${a}</b>. If you hold it, sell or reduce; if you don’t, do not buy. The sell signal is wrong if price climbs back above <b>${usd(lv.invalid)}</b>.`,
          `<b>Ce que disent les règles : VENDRE ${a}</b>. Si vous en détenez, vendez ou allégez ; sinon, n’achetez pas. Le signal de vente est faux si le prix remonte au-dessus de <b>${usd(lv.invalid)}</b>.`
        )}</p>`;
  return `<article class="sigcard ${v.dir > 0 ? 'buy' : 'sell'}">
    <div class="flex" style="gap:8px">${badge(v.dir)}<h3 style="margin:0"><a href="#/chart?coin=${a}&tf=${r.tf}" style="color:inherit">${a}</a></h3><span class="spacer"></span><span class="tnum"><b>${usd(live.c)}</b> ${chgHtml(coin.chg, 1)}</span></div>
    <div class="meter" aria-hidden="true" style="margin:8px 0 4px">${r.checks.map((c) => `<b class="${c.ok ? 'on' : 'off'}"></b>`).join('')}</div>
    <p class="note" style="margin:0 0 6px">${tr(
      `${r.score} of ${r.tot} ${TF[r.tf].per} checks bullish · bigger trend (${x.h ? x.h.tf : 'n/a'}): ${hiTxt} · RSI ${fmtNum(r.rsi, 0)}`,
      `${r.score} vérifications haussières sur ${r.tot} (${tfShort(r.tf)}) · tendance supérieure (${x.h ? tfShort(x.h.tf) : 'n.d.'}) : ${hiTxt} · RSI ${fmtNum(r.rsi, 0)}`
    )}</p>
    ${plan}
    <p class="note" style="margin:0 0 8px"><b>${tr(`Track record on ${a} (${r.tf}):`, `Historique sur ${a} (${tfShort(r.tf)}) :`)}</b> ${recText(rec, v.dir)}</p>
    ${flags(x) ? `<div class="chips">${flags(x)}</div>` : ''}
    <div class="held" data-held="${a}" data-dir="${v.dir}" hidden></div>
    <div class="flex">${
      v.dir > 0 ? `<button class="btn" type="button" data-trade="${a}">${tr('Test this trade', 'Tester ce trade')}</button>` : ''
    }<button class="btn ghost sm" type="button" data-go="analysis" data-p-coin="${a}" data-p-tf="${r.tf}">${tr('See why', 'Voir les raisons')}</button>${
      v.dir > 0
        ? `<button class="btn ghost sm" type="button" data-go="risk" data-p-coin="${a}" data-p-en="${lv.entry}" data-p-sl="${lv.stop}" data-p-tp="${lv.t1}">${tr('Risk calculator', 'Calculateur de risque')}</button>`
        : ''
    }</div>
  </article>`;
}

function render() {
  const s = scan;
  const ok = s.rows.filter((x) => x.v);
  const buys = ok.filter((x) => x.v.dir > 0).sort((a, b) => strength(b) - strength(a) || (b.rec?.netR ?? -99) - (a.rec?.netR ?? -99));
  const sells = ok.filter((x) => x.v.dir < 0).sort((a, b) => strength(a) - strength(b) || (b.rec?.netR ?? -99) - (a.rec?.netR ?? -99));
  const waits = ok.filter((x) => !x.v.dir);
  const share = ok.length ? buys.length / ok.length : 0;
  $('#sOut').innerHTML = `
    <div class="grid stats scan-stats" style="margin-bottom:14px">
      <div class="stat"><span class="k">${tr('BUY signals', 'Signaux ACHETER')}</span><span class="v up">${buys.length}</span><span class="w">${tr(`of ${ok.length} coins scanned`, `sur ${ok.length} cryptos analysées`)}</span></div>
      <div class="stat"><span class="k">${tr('SELL signals', 'Signaux VENDRE')}</span><span class="v down">${sells.length}</span><span class="w">${tr(`of ${ok.length}`, `sur ${ok.length}`)}</span></div>
      <div class="stat"><span class="k">${W_WAIT}</span><span class="v warn">${waits.length}</span><span class="w">${tr('no clear setup', 'pas de configuration claire')}</span></div>
      <div class="stat"><span class="k">${tr('Share of coins with a BUY signal', 'Part des cryptos avec un signal ACHETER')}</span><span class="v">${ok.length ? fmtPct(share * 100, 0, false) : '—'}</span><span class="w">${
    !ok.length
      ? ''
      : share >= 0.3
      ? tr('broad strength across the market', 'force généralisée sur le marché')
      : sells.length / ok.length >= 0.3
      ? tr('broad weakness: be careful buying anything', 'faiblesse généralisée : prudence avant d’acheter quoi que ce soit')
      : tr('few clear setups: mostly a waiting market', 'peu de configurations claires : surtout un marché d’attente')
  }</span></div>
    </div>
    ${srcLine(
      'binance',
      s.ts,
      tr(`${s.tf} candles + ${s.hi || 'no'} trend filter · ${ok.length} coins scanned at ${fmtTime(s.ts)}`, `bougies ${tfShort(s.tf)} + filtre de tendance ${s.hi ? tfShort(s.hi) : 'aucun'} · ${ok.length} cryptos analysées à ${fmtTime(s.ts)}`)
    )}
    ${
      s.failed.length
        ? `<p class="warn">${tr(
            `⚠ ${s.failed.length} coin${s.failed.length > 1 ? 's' : ''} could not be loaded and ${s.failed.length > 1 ? 'are' : 'is'} not shown: ${s.failed.map(esc).join(', ')}.`,
            `⚠ ${s.failed.length} crypto${s.failed.length > 1 ? 's n’ont' : ' n’a'} pas pu être chargée${s.failed.length > 1 ? 's' : ''} et ${s.failed.length > 1 ? 'ne sont' : 'n’est'} pas affichée${s.failed.length > 1 ? 's' : ''} : ${s.failed.map(esc).join(', ')}.`
          )}</p>`
        : ''
    }
    <div class="card"><h2 class="up">${tr(`BUY signals (${buys.length})`, `Signaux ACHETER (${buys.length})`)}</h2>
      ${
        buys.length
          ? `<div class="sigs">${buys.map(card).join('')}</div>`
          : `<p>${tr(
              `No coin passes all the BUY rules on the ${s.tf} timeframe right now. That is information too: the rules see no good entries, so they say wait.`,
              `Aucune crypto ne passe toutes les règles ACHETER en ${tfShort(s.tf)} en ce moment. C’est aussi une information : les règles ne voient pas de bonne entrée, elles disent donc d’attendre.`
            )}</p>`
      }
    </div>
    <div class="card"><h2 class="down">${tr(`SELL signals (${sells.length})`, `Signaux VENDRE (${sells.length})`)}</h2>
      ${sells.length ? `<div class="sigs">${sells.map(card).join('')}</div>` : `<p>${tr('No coin passes all the SELL rules right now.', 'Aucune crypto ne passe toutes les règles VENDRE en ce moment.')}</p>`}
    </div>
    <div class="card"><h2>${tr('All scanned coins', 'Toutes les cryptos analysées')}</h2>
      <div class="flex" style="margin-bottom:8px"><div class="seg" role="group" aria-label="${tr('Filter by signal', 'Filtrer par signal')}">${['all', 'buy', 'sell', 'wait']
        .map((f) => `<button type="button" class="chip" data-filter="${f}" aria-pressed="${filter === f}">${{ all: tr('All', 'Tous'), buy: W_BUY, sell: W_SELL, wait: W_WAIT }[f]}</button>`)
        .join('')}</div><span class="spacer"></span><div style="flex:0 1 200px"><label for="sQ" class="sr-only">${tr('Find a coin', 'Trouver une crypto')}</label><input id="sQ" type="search" placeholder="${tr('Find a coin', 'Trouver une crypto')}" value="${esc(
    q
  )}" autocomplete="off"></div></div>
      <div class="tw" role="region" aria-label="${tr('All scanned coins', 'Toutes les cryptos analysées')}" tabindex="0"><table><thead><tr><th>${tr('Coin', 'Crypto')}</th><th>${tr('Signal', 'Signal')}</th><th><span class="sr-only">${tr('Test trade', 'Test trade')}</span></th><th>${tr('Checks', 'Vérif.')}</th><th>${tr(
    'Price',
    'Prix'
  )}</th><th>24h</th><th>RSI</th><th>${tr('Volatility', 'Volatilité')}</th><th>${tr('24h volume', 'Volume 24h')}</th><th>${tr('Why', 'Pourquoi')}</th></tr></thead><tbody id="sBody"></tbody></table></div>
    </div>`;
  renderTable();
  renderHeld();
}

function renderTable() {
  if (!scan || !$('#sBody')) return;
  root.querySelectorAll('[data-filter]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.filter === filter)));
  let rows = scan.rows.filter((x) => x.v);
  if (filter !== 'all') rows = rows.filter((x) => (filter === 'buy' ? x.v.dir > 0 : filter === 'sell' ? x.v.dir < 0 : !x.v.dir));
  if (q) rows = rows.filter((x) => x.coin.base.includes(q));
  rows.sort((a, b) => b.v.dir - a.v.dir || strength(b) - strength(a));
  $('#sBody').innerHTML = rows.length
    ? rows
        .map((x) => {
          const why = x.v.dir
            ? x.v.dir > 0
              ? tr('Trend, momentum and the bigger trend agree upward.', 'Tendance, momentum et tendance supérieure s’accordent à la hausse.')
              : tr('Trend, momentum and the bigger trend agree downward.', 'Tendance, momentum et tendance supérieure s’accordent à la baisse.')
            : x.v.reasons[0] || '';
          return `<tr><td><a class="coin" href="#/analysis?coin=${esc(x.coin.base)}&tf=${scan.tf}" style="color:inherit;text-decoration:none"><i aria-hidden="true">${esc(x.coin.base.slice(0, 4))}</i>${esc(x.coin.base)}</a></td><td>${badge(x.v.dir)}</td><td><button class="btn ghost sm" type="button" data-trade="${esc(x.coin.base)}" aria-label="${tr(`Test a trade on ${esc(x.coin.base)}`, `Tester un trade sur ${esc(x.coin.base)}`)}">${tr('Test', 'Tester')}</button></td><td>${x.r.score}/${
            x.r.tot
          }</td><td>${fmtPrice(x.live.c)}</td><td>${chgHtml(x.coin.chg, 1)}</td><td>${fmtNum(x.r.rsi, 0)}</td><td class="${x.r.atrPct > HIGH_VOL[x.r.tf] ? 'warn' : ''}">${fmtPct(x.r.atrPct, 1, false)}</td><td>${fmtBig(x.coin.qv).short}${
            x.coin.qv < THIN ? ` <span class="warn" title="${tr('thin trading', 'peu d’échanges')}">⚠</span>` : ''
          }</td><td class="wrap" style="min-width:240px">${esc(why)}</td></tr>`;
        })
        .join('')
    : `<tr><td colspan="10">${tr('No coin matches.', 'Aucune crypto ne correspond.')}</td></tr>`;
}
