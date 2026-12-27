import { $, esc, fmtPrice, fmtPct, fmtNum, fmtBig, fmtDate, fmtTime, chgHtml, usd, TF } from '../util.js';
import { getUniverse, getKlines, srcLine, errorBox } from '../data.js';
import { explainText, tfSeg, segValue, term, toast } from '../ui.js';
import { analyzeCandles, verdict, levels, trackRecord, testNote, usesVote, barsFor, MAJORS, VOTE_BARS, VOTES_NEEDED, HIGHER, HIGH_VOL, RULEBOOK } from '../engine.js';
import { onAccount, refreshPrices, candleStart } from '../account.js';
import { openTicket } from '../ticket.js';
import { mountPaper, renderPaper, showTrade, heldHtml } from './paper.js';
import { sample } from '../currency.js';
import { tr, tfShort, LOCALE } from '../i18n.js';

const WRAPPED = new Set(['WBTC', 'WBETH', 'BETH', 'BTCB']);
const THIN = 10e6;
const DAILY_CLOSE = new Date(new Date().setUTCHours(0, 0, 0, 0)).toLocaleTimeString(LOCALE, { hour: '2-digit', minute: '2-digit' });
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
        <p class="note">${tr(
          `A daily candle closes at ${DAILY_CLOSE} your time. Look soon after, once a day: in tests, acting one day late cut the 2023–2024 gain of the BTC and ETH rule from 43% to 19%.`,
          `Une bougie journalière clôture à ${DAILY_CLOSE}, heure locale. Regardez peu après, une fois par jour : dans les tests, agir avec un jour de retard a réduit le gain 2023–2024 de la règle BTC et ETH de 43 % à 19 %.`
        )}</p>
        ${testResults()}
      </div>
      <div id="sOut"></div>
      <div class="card"><h2>${tr('How a coin gets each label', 'Comment une crypto obtient chaque étiquette')}</h2>
        <ul>
          <li>${tr(
            `<b>BTC and ETH on 1d</b> have their own rule: BUY while at least ${VOTES_NEEDED} of ${VOTE_BARS.length} trends, from 5 to 360 days, are running. Otherwise stay in cash. The labels below are for the other coins and timeframes.`,
            `<b>BTC et ETH en 1j</b> ont leur propre règle : ACHETER tant qu’au moins ${VOTES_NEEDED} tendances sur ${VOTE_BARS.length}, de 5 à 360 jours, sont en cours. Sinon, rester en argent. Les étiquettes ci-dessous concernent les autres cryptos et unités de temps.`
          )}</li>
          <li>${tr(
            '<b class="up">BUY</b>: the bigger timeframe is bullish (on 1w: EMA 20 above EMA 50), and the last candle closed above the highest price of the 20 candles before it. The stop-loss starts 2.5 × ATR below, then follows the rise. There is no fixed target.',
            '<b class="up">ACHETER</b> : l’unité de temps supérieure est haussière (en 1sem : EMA 20 au-dessus de l’EMA 50), et la dernière bougie a clôturé au-dessus du plus haut des 20 bougies précédentes. Le stop-loss part de 2,5 × ATR en dessous, puis suit la hausse. Il n’y a pas d’objectif fixe.'
          )}</li>
          <li>${tr(
            '<b class="down">SELL</b>: at most 20% of checks are bullish, RSI is above 30, and the bigger timeframe is not bullish. For spot holders that means sell or reduce; for everyone else, do not buy.',
            '<b class="down">VENDRE</b> : au plus 20 % des vérifications sont haussières, le RSI est au-dessus de 30, et l’unité de temps supérieure n’est pas haussière. Pour ceux qui détiennent, cela veut dire vendre ou alléger ; pour les autres, ne pas acheter.'
          )}</li>
          <li>${tr('<b class="warn">WAIT</b>: everything else. No clear setup, or a setup blocked by a safety rule.', '<b class="warn">ATTENDRE</b> : tout le reste. Pas de configuration claire, ou une configuration bloquée par une règle de sécurité.')}</li>
          <li>${tr(
            '<b>Track record</b>: every past signal of the same type on that coin and timeframe is replayed on real candles with the same rules, fees included. “+2.3R” means the signals together made 2.3 times the amount risked per trade. A SELL is won if price falls by 2.25 × ATR before it rises by 1.5 × ATR.',
            '<b>Historique</b> : chaque signal passé du même type, sur cette crypto et cette unité de temps, est rejoué sur les vraies bougies avec les mêmes règles, frais inclus. « +2,3R » signifie que l’ensemble des signaux a rapporté 2,3 fois le montant risqué par trade. Un signal VENDRE est gagnant si le prix baisse de 2,25 × ATR avant de monter de 1,5 × ATR.'
          )}</li>
        </ul>
        <details><summary class="linkbtn">${tr('Full rule book', 'Règlement complet')}</summary><ol>${RULEBOOK.map((r) => `<li>${esc(r)}</li>`).join('')}</ol></details>
        ${explainText(
          tr(
            `<p><b>R</b> is the amount you risk on one trade (entry minus stop). Winning “1.5R” on a ${sample(10)} risk means +${sample(15)}. Losing “1R” means −${sample(10)}. Thinking in R lets you compare trades of any size. See ${term('rr', 'risk/reward')}.</p>`,
            `<p><b>R</b> est le montant que vous risquez sur un trade (entrée moins stop). Gagner « 1,5R » avec un risque de ${sample(10)}, c’est +${sample(15)}. Perdre « 1R », c’est −${sample(10)}. Raisonner en R permet de comparer des trades de toutes tailles. Voir ${term('rr', 'rapport risque/rendement')}.</p>`
          ),
          tr('What is “R”?', 'Qu’est-ce que « R » ?')
        )}
      </div>
      </div>
      <div id="vJournal" hidden></div>`;
    mountPaper({ bar: $('#sBar'), trades: $('#sTrades'), journal: $('#vJournal') });
    onAccount(renderHeld);
    setInterval(() => !root.hidden && outdated() && run(), 60e3);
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
      history.replaceState(null, '', '#/signals');
      showTrade(p.mine, p.act);
    }
    if (view !== 'trade') return;
    const want = ['4h', '1d', '1w'].includes(p.tf) ? p.tf : null;
    if (want) root.querySelector(`input[name="sTf"][value="${want}"]`).checked = true;
    if ((!scan || outdated() || (want && scan.tf !== want)) && !busy) run();
  },
};

function testResults() {
  const cell = (x) => `<td class="${x > 0 ? 'up' : 'down'}">${fmtPct(x, 0)}</td>`,
    withDrop = ([gain, drop]) => `<td><span class="${gain > 0 ? 'up' : 'down'}">${fmtPct(gain, 0)}</span> <span class="muted">(${fmtPct(-drop, 0)})</span></td>`,
    table = (head, rows) => `<div class="tw"><table><thead><tr>${head.map((x) => `<th>${x}</th>`).join('')}</tr></thead><tbody>${rows.join('')}</tbody></table></div>`,
    period = tr('Period', 'Période');
  const majors = [
    [tr('2012–2017 (BTC only)', '2012–2017 (BTC seul)'), [1669, 62], [135774, 85]],
    ['2018–2022', [481, 24], [42, 88]],
    ['2023–2024', [43, 21], [322, 34]],
    ['2025–2026', [-7, 15], [-50, 69]],
    [tr('2018–2026 in one go', '2018–2026 d’un trait'), [672, 31], [187, 88]],
  ].map(([name, ...v]) => `<tr><td>${name}</td>${v.map(withDrop).join('')}</tr>`);
  const others = [
    ['2018–2022', 559, -8],
    ['2023–2024', 41, -26],
    ['2025–2026', 12, -81],
  ].map(([name, ...v]) => `<tr><td>${name}</td>${v.map(cell).join('')}</tr>`);
  return `<details><summary class="linkbtn">${tr('How did these rules do in tests?', 'Qu’ont donné ces règles dans les tests ?')}</summary>
    <h3>${tr('BTC and ETH rule', 'Règle BTC et ETH')}</h3>
    ${table([period, tr('The rule (largest drop)', 'La règle (plus forte baisse)'), tr('Just holding (largest drop)', 'Garder sans rien faire (plus forte baisse)')], majors)}
    <ul>
      <li>${tr('The nine periods come from published research. The choice of BTC and ETH only, and of selling at the daily close, was made after seeing 2018–2026. Only 2012–2017 is a check on new data, with prices from another exchange.', 'Les neuf durées viennent d’une étude publiée. Le choix de BTC et ETH seulement, et de la vente en clôture journalière, a été fait après avoir vu 2018–2026. Seule 2012–2017 est une vérification sur des données neuves, avec les prix d’une autre plateforme.')}</li>
      <li>${tr('It avoids most of the big crashes. <b>It lost 7% in 2025–2026</b>, and it earns less than holding when the market rises strongly. The test account has stayed below its March 2024 peak since then.', 'Elle évite la plus grande partie des krachs. <b>Elle a perdu 7 % en 2025–2026</b>, et elle gagne moins que garder ses cryptos quand le marché monte fort. Le compte de test est resté sous son sommet de mars 2024 depuis.')}</li>
      <li>${tr('Moved to random dates, the same signal did worse in 97% of cases over 2018–2026, but only in 68% over 2023–2026: <b>recent years do not prove a gain</b>.', 'Décalé à des dates au hasard, le même signal a fait moins bien dans 97 % des cas sur 2018–2026, mais seulement dans 68 % sur 2023–2026 : <b>les dernières années ne prouvent pas un gain</b>.')}</li>
    </ul>
    <h3>${tr('Other coins (experimental)', 'Autres cryptos (expérimental)')}</h3>
    ${table([period, tr('These rules', 'Ces règles'), tr('Previous rules', 'Anciennes règles')], others)}
    <ul>
      <li>${tr('These rules were chosen among about 670 variants on 2018–2024, so the first two rows look better than reality. Only 2025–2026 is an independent test.', 'Ces règles ont été choisies parmi environ 670 variantes sur 2018–2024 : les deux premières lignes sont donc plus flatteuses que la réalité. Seule 2025–2026 est un test indépendant.')}</li>
      <li>${tr('<b>A profit is not proven.</b> About 2 trades in 3 lose, 3 in 4 in 2025–2026. Without ZEC, 2025–2026 ends at −18%.', '<b>Le gain n’est pas prouvé.</b> Environ 2 trades sur 3 perdent, 3 sur 4 en 2025–2026. Sans ZEC, 2025–2026 finit à −18 %.')}</li>
      <li>${tr('Simulated on the 50 most traded coins at each date, including those later removed from Binance.', 'Simulé sur les 50 cryptos les plus échangées à chaque date, y compris celles retirées depuis de Binance.')}</li>
    </ul>
    <p class="note">${tr('Both: 1d candles, 1% risk per trade, fees and slippage counted. Past results do not predict future ones.', 'Dans les deux cas : bougies 1j, 1 % de risque par trade, frais et glissement comptés. Les résultats passés ne prédisent pas les résultats futurs.')}</p></details>`;
}

const outdated = () => !!scan && candleStart(Date.now(), scan.tf) > candleStart(scan.started, scan.tf);

function testTrade(sym) {
  if (outdated()) {
    toast(tr('A new candle has closed since this scan. Scanning again.', 'Une nouvelle bougie a clôturé depuis cette analyse. Nouvelle analyse en cours.'));
    return run();
  }
  const x = scan?.rows.find((r) => r.coin.base === sym);
  if (x?.v?.dir > 0) openTicket({ sym, sl: x.lv.stop, trail: x.lv.trail, source: 'Buy / Sell signal' });
  else openTicket({ sym });
}

function renderHeld() {
  root.querySelectorAll('[data-held]').forEach((el) => {
    const html = heldHtml(el.dataset.held, +el.dataset.dir);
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
  const started = Date.now(),
    tf = segValue(root, 'sTf'),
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
        const [k, kh] = await Promise.all([getKlines(cn.base, tf, { limit: barsFor(cn.base, tf) }), hi ? getKlines(cn.base, hi, { limit: 300 }) : Promise.resolve(null)]);
        const r = analyzeCandles(k, tf, cn.base);
        if (r.insufficient) {
          rows.push({ coin: cn, insufficient: true, n: r.n });
        } else {
          const h = kh ? analyzeCandles(kh, hi) : null;
          const v = verdict(r, h);
          const rec = v.dir ? trackRecord(r, h, v.dir) : null;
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
    scan = { tf, hi, rows, failed, started, ts: Date.now(), n: coins.length };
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

function recText(rec, dir, byVote = false) {
  const word = dir > 0 ? W_BUY : W_SELL;
  if (!rec || !rec.signals) return `<span class="muted">${tr(`No earlier ${word} signal in the loaded history.`, `Aucun signal ${word} antérieur dans l’historique chargé.`)}</span>`;
  const closed = rec.wins + rec.losses;
  const pct = (rec.growth - 1) * 100;
  const net = byVote ? `<b class="${pct >= 0 ? 'up' : 'down'}">${fmtPct(pct, 0)}</b>` : `<b class="${rec.netR >= 0 ? 'up' : 'down'}">${rec.netR >= 0 ? '+' : '−'}${fmtNum(Math.abs(rec.netR), 1)}R</b>`;
  return (
    tr(
      `${pl(rec.signals, `past ${word} signal`, '')} since ${fmtDate(rec.from)}: <b class="up">${rec.wins} won</b>, <b class="down">${rec.losses} lost</b>${rec.open ? `, ${rec.open} still open` : ''}. `,
      `${rec.signals} signa${rec.signals > 1 ? 'ux' : 'l'} ${word} passé${rec.signals > 1 ? 's' : ''} depuis le ${fmtDate(rec.from)} : <b class="up">${rec.wins} gagnant${rec.wins > 1 ? 's' : ''}</b>, <b class="down">${rec.losses} perdant${rec.losses > 1 ? 's' : ''}</b>${rec.open ? `, ${rec.open} encore ouvert${rec.open > 1 ? 's' : ''}` : ''}. `
    ) + (closed ? byVote ? tr(`Net ${net} after fees, if the whole amount went into each trade.`, `Net ${net} après frais, si toute la somme était placée à chaque trade.`) : tr(`Net ${net} after fees.`, `Net ${net} après frais.`) : '')
  );
}

function badge(dir) {
  return dir > 0 ? `<span class="sig buy">${W_BUY}</span>` : dir < 0 ? `<span class="sig sell">${W_SELL}</span>` : `<span class="sig wait">${W_WAIT}</span>`;
}

function flags(x) {
  const f = [];
  if (x.coin.qv < THIN) f.push(`<span class="chip warn" title="${tr(`Less than ${fmtBig(THIN).short} traded in 24h`, `Moins de ${fmtBig(THIN).short} échangés en 24h`)}">${tr('⚠ thin trading', '⚠ peu d’échanges')}</span>`);
  if (x.r.atrPct > HIGH_VOL[x.r.tf]) f.push(`<span class="chip warn" title="${tr('ATR above the normal range for this timeframe', 'ATR au-dessus de la normale pour cette unité de temps')}">${tr('⚠ very volatile', '⚠ très volatile')}</span>`);
  return f.join(' ');
}

const voteCount = ({ votes, n }) => tr(`${votes[n - 1].count} of ${VOTE_BARS.length} trends are running (${VOTES_NEEDED} needed).`, `${votes[n - 1].count} tendance${votes[n - 1].count > 1 ? 's' : ''} sur ${VOTE_BARS.length} en cours (il en faut ${VOTES_NEEDED}).`);

function majorCard({ coin, r, h, v, lv, live }) {
  const a = esc(coin.base),
    buy = v.dir > 0,
    vote = r.votes[r.n - 1];
  const plan = buy
    ? tr(
        `<b>What the rule says: hold ${a}</b>. Sell at the next open if a daily candle closes at or below <b class="down">${usd(lv.stop)}</b> (${fmtPct((lv.stop / lv.entry - 1) * 100, 1)}). At most half of the account.`,
        `<b>Ce que dit la règle : détenir ${a}</b>. Vendre à l’ouverture suivante si une bougie journalière clôture à <b class="down">${usd(lv.stop)}</b> ou en dessous (${fmtPct((lv.stop / lv.entry - 1) * 100, 1)}). Au plus la moitié du compte.`
      )
    : vote.on
    ? esc(v.reasons[0])
    : tr(`<b>What the rule says: stay in cash.</b> If you hold ${a}, it says sell.`, `<b>Ce que dit la règle : rester en argent.</b> Si vous détenez ${a}, elle dit de vendre.`);
  return `<article class="sigcard ${buy ? 'buy' : ''}">
    <div class="flex" style="gap:8px">${badge(v.dir)}<h3 style="margin:0"><a href="#/chart?coin=${a}&tf=1d" style="color:inherit">${a}</a></h3><span class="spacer"></span><span class="tnum"><b>${usd(live.c)}</b> ${chgHtml(coin.chg, 1)}</span></div>
    <div class="meter" aria-hidden="true" style="margin:8px 0 4px">${VOTE_BARS.map((_, i) => `<b class="${i < vote.count ? 'on' : ''}"></b>`).join('')}</div>
    <p class="note" style="margin:0 0 6px">${voteCount(r)}</p>
    <p class="plan">${plan}</p>
    <p class="note" style="margin:0 0 8px"><b>${tr(`Track record on ${a} (1d):`, `Historique sur ${a} (1j) :`)}</b> ${recText(trackRecord(r, h, 1), 1, true)}</p>
    <div class="held" data-held="${a}" data-dir="${vote.on ? 1 : -1}" hidden></div>
    <div class="flex">${buy ? `<button class="btn" type="button" data-trade="${a}">${tr('Test this trade', 'Tester ce trade')}</button>` : ''}<button class="btn ghost sm" type="button" data-go="analysis" data-p-coin="${a}" data-p-tf="1d">${tr('See why', 'Voir les raisons')}</button>${
    buy ? `<button class="btn ghost sm" type="button" data-go="risk" data-p-coin="${a}" data-p-en="${lv.entry}" data-p-sl="${lv.stop}" data-p-trail="${lv.trail}">${tr('Risk calculator', 'Calculateur de risque')}</button>` : ''
  }</div>
  </article>`;
}

function card(x) {
  const { coin, r, v, lv, rec, live } = x;
  const a = esc(coin.base);
  const stopPct = v.dir > 0 ? ((lv.entry - lv.stop) / lv.entry) * 100 : 0;
  const hiTxt = x.h && !x.h.insufficient ? (v.higherDir > 0 ? tr('up', 'haussière') : v.higherDir < 0 ? tr('down', 'baissière') : tr('mixed', 'mitigée')) : tr('n/a', 'n.d.');
  const plan =
    v.dir > 0
      ? `<p class="plan">${tr(
          `<b>What the rules say: BUY ${a}</b> near ${usd(lv.entry)}, with a stop-loss at <b class="down">${usd(lv.stop)}</b> (${fmtPct(-stopPct, 1)}). No fixed target: the stop follows the rise.`,
          `<b>Ce que disent les règles : ACHETER ${a}</b> vers ${usd(lv.entry)}, avec un stop-loss à <b class="down">${usd(lv.stop)}</b> (${fmtPct(-stopPct, 1)}). Pas d’objectif fixe : le stop suit la hausse.`
        )}</p>${
          stopPct > 10
            ? `<p class="warn" style="font-size:13px;margin:0 0 6px">${tr(
                `⚠ The stop is ${fmtNum(stopPct, 0)}% away (2.5 × ATR). To keep a 1% account risk, the position would be only about ${fmtNum(100 / stopPct, 0)}% of your account.`,
                `⚠ Le stop est à ${fmtNum(stopPct, 0)} % (2,5 × ATR). Pour garder un risque de 1 % du compte, la position ne représenterait qu’environ ${fmtNum(100 / stopPct, 0)} % de votre compte.`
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
        ? `<button class="btn ghost sm" type="button" data-go="risk" data-p-coin="${a}" data-p-en="${lv.entry}" data-p-sl="${lv.stop}" data-p-trail="${lv.trail}">${tr('Risk calculator', 'Calculateur de risque')}</button>`
        : ''
    }</div>
  </article>`;
}

function render() {
  const s = scan;
  const ok = s.rows.filter((x) => x.v);
  const majors = MAJORS.map((base) => ok.find((x) => x.coin.base === base && x.r.votes)).filter(Boolean);
  const allBuys = ok.filter((x) => x.v.dir > 0),
    buys = allBuys.filter((x) => !x.r.votes).sort((a, b) => b.coin.qv - a.coin.qv);
  const sells = ok.filter((x) => x.v.dir < 0).sort((a, b) => strength(a) - strength(b) || (b.rec?.netR ?? -99) - (a.rec?.netR ?? -99));
  const waits = ok.filter((x) => !x.v.dir);
  const share = ok.length ? allBuys.length / ok.length : 0;
  $('#sOut').innerHTML = `
    <div class="grid stats scan-stats" style="margin-bottom:14px">
      <div class="stat"><span class="k">${tr('BUY signals', 'Signaux ACHETER')}</span><span class="v up">${allBuys.length}</span><span class="w">${tr(`of ${ok.length} coins scanned`, `sur ${ok.length} cryptos analysées`)}</span></div>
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
      tr(`${s.tf} candles + ${s.hi || 'EMA 20 / EMA 50'} trend filter · ${ok.length} coins scanned at ${fmtTime(s.ts)}`, `bougies ${tfShort(s.tf)} + filtre de tendance ${s.hi ? tfShort(s.hi) : 'EMA 20 / EMA 50'} · ${ok.length} cryptos analysées à ${fmtTime(s.ts)}`)
    )}
    ${
      s.failed.length
        ? `<p class="warn">${tr(
            `⚠ ${s.failed.length} coin${s.failed.length > 1 ? 's' : ''} could not be loaded and ${s.failed.length > 1 ? 'are' : 'is'} not shown: ${s.failed.map(esc).join(', ')}.`,
            `⚠ ${s.failed.length} crypto${s.failed.length > 1 ? 's n’ont' : ' n’a'} pas pu être chargée${s.failed.length > 1 ? 's' : ''} et ${s.failed.length > 1 ? 'ne sont' : 'n’est'} pas affichée${s.failed.length > 1 ? 's' : ''} : ${s.failed.map(esc).join(', ')}.`
          )}</p>`
        : ''
    }
    ${majors.length ? `<div class="card hl"><h2>${tr('BTC and ETH: the best-supported rule', 'BTC et ETH : la règle la mieux établie')}</h2>
      <div class="sigs">${majors.map(majorCard).join('')}</div></div>` : ''}
    <div class="card"><h2 class="up">${majors.length ? tr(`Other BUY signals (${buys.length})`, `Autres signaux ACHETER (${buys.length})`) : tr(`BUY signals (${buys.length})`, `Signaux ACHETER (${buys.length})`)}</h2>
      <p class="warn">⚠ ${testNote(s.tf)}</p>
      ${
        buys.length
          ? `<div class="sigs">${buys.map(card).join('')}</div>`
          : `<p>${tr(
              `No${majors.length ? ' other' : ''} coin passes all the BUY rules on the ${s.tf} timeframe right now. That is information too: the rules see no good entries, so they say wait.`,
              `Aucune ${majors.length ? 'autre ' : ''}crypto ne passe toutes les règles ACHETER en ${tfShort(s.tf)} en ce moment. C’est aussi une information : les règles ne voient pas de bonne entrée, elles disent donc d’attendre.`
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
              ? x.r.votes
                ? voteCount(x.r)
                : tr('Breakout above the last 20 candles, and the bigger trend is up.', 'Cassure au-dessus des 20 dernières bougies, et tendance de fond haussière.')
              : tr('Most checks point down, and the bigger trend is not up.', 'La plupart des vérifications pointent vers le bas, et la tendance de fond n’est pas haussière.')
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
