/* Paper trading with a journal. Virtual money, real Binance prices, stored in this browser only.
   Storage key stays "cl_paper" so accounts from the previous version carry over. */

import { $, esc, fmtPrice, fmtUsd, fmtNum, fmtPct, fmtDateTime, fmtTime, ago, store, isNum, uid, downloadFile, chgHtml, todayKey } from '../util.js';
import { getTickers, getPrice, getKlinesRange, srcLine, errorBox } from '../data.js';
import { explain, explainText, coinField, normCoin, term, toast, currentPage } from '../ui.js';
import { checklistStatus } from './checklist.js';
import { LWC, makeChart } from '../chartkit.js';
import { tr } from '../i18n.js';

// Stored values stay in English (so journals work in both languages); they are translated only for display.
const LBL_FR = {
  Calm: 'Calme', Confident: 'Confiant', Excited: 'Excité', Anxious: 'Anxieux', 'FOMO (afraid to miss out)': 'FOMO (peur de rater)', Bored: 'Ennuyé', 'Want to win back a loss': 'Envie de me refaire',
  'My own chart reading': 'Ma propre lecture du graphique', 'Analysis page scenario': 'Scénario de la page Analyse', 'Fear & Greed / market mood': 'Fear & Greed / humeur du marché', 'Social media / a friend': 'Réseaux sociaux / un ami', 'Just experimenting': 'Simple expérience',
  'Stop-loss': 'Stop-loss', 'Take-profit': 'Take-profit', Manual: 'Manuel', 'Stop-loss (gap, while away)': 'Stop-loss (gap, en votre absence)', 'Stop-loss (while away)': 'Stop-loss (en votre absence)', 'Take-profit (gap, while away)': 'Take-profit (gap, en votre absence)', 'Take-profit (while away)': 'Take-profit (en votre absence)', 'Not recorded': 'Non renseigné',
};
const lbl = (s) => tr(s, LBL_FR[s] || s);
const SOURCES_IDEA = ['My own chart reading', 'Analysis page scenario', 'Fear & Greed / market mood', 'Social media / a friend', 'Just experimenting'];

const FEE = 0.001;
const EMOTIONS = ['Calm', 'Confident', 'Excited', 'Anxious', 'FOMO (afraid to miss out)', 'Bored', 'Want to win back a loss'];
let P = load();
let tick = {}, tickTs = 0, tickErr = '', root = null, watchT, quote = null, eqChart = null;

function load() {
  const p = store.get('paper');
  const def = { cash: 10000, start: 10000, pos: [], hist: [] };
  if (!p || typeof p.cash !== 'number') return def;
  p.pos = (p.pos || []).map((x) => ({ id: x.id || uid(), ts: x.ts || Date.now(), lastCheck: x.lastCheck || x.ts || Date.now(), ...x }));
  p.hist = (p.hist || []).map((x) => ({ id: x.id || uid(), ...x }));
  return p;
}
const save = () => store.set('paper', P);

/* ---------------- monitoring (runs on every page) ---------------- */

export function startPaperWatch() {
  catchUp().finally(() => {
    watch();
    watchT = setInterval(watch, 30000);
  });
}

async function watch() {
  const coins = P.pos.map((p) => p.sym);
  if (currentPage() === 'paper' && quote?.sym) coins.push(quote.sym);
  if (!coins.length) return;
  try {
    tick = { ...tick, ...(await getTickers(coins)) };
    tickTs = Date.now();
    tickErr = '';
    for (const p of P.pos.slice()) {
      const t = tick[p.sym];
      if (!t) continue;
      if (p.sl && t.price <= p.sl) closePos(p, t.price, 'Stop-loss', t.ts);
      else if (p.tp && t.price >= p.tp) closePos(p, t.price, 'Take-profit', t.ts);
      else p.lastCheck = t.ts;
    }
    save();
  } catch (e) {
    tickErr = e.message;
  }
  if (root && currentPage() === 'paper') render();
}

/** While the page was closed, did a stop or target get hit? Replays real candles since the last check. */
async function catchUp() {
  const now = Date.now();
  for (const p of P.pos.slice()) {
    if (!p.sl && !p.tp) continue;
    const from = p.lastCheck || p.ts;
    const gap = now - from;
    if (gap < 2 * 60e3) continue;
    const iv = gap <= 16 * 36e5 ? '1m' : gap <= 10 * 864e5 ? '15m' : gap <= 40 * 864e5 ? '1h' : '4h';
    try {
      const ks = await getKlinesRange(p.sym, iv, from, now, 6);
      for (const k of ks) {
        if (k.ct <= from) continue;
        let px = null,
          why = '';
        // Conservative: if both levels fall inside one candle, assume the stop was hit first.
        if (p.sl && k.o <= p.sl) (px = k.o), (why = 'Stop-loss (gap, while away)');
        else if (p.sl && k.l <= p.sl) (px = p.sl), (why = 'Stop-loss (while away)');
        else if (p.tp && k.o >= p.tp) (px = k.o), (why = 'Take-profit (gap, while away)');
        else if (p.tp && k.h >= p.tp) (px = p.tp), (why = 'Take-profit (while away)');
        if (px != null) {
          closePos(p, px, why, Math.max(k.t, from));
          toast(tr(`${p.sym}: ${why} at ${fmtPrice(px)} (${fmtDateTime(Math.max(k.t, from))}).`, `${p.sym} : ${lbl(why)} à ${fmtPrice(px)} (${fmtDateTime(Math.max(k.t, from))}).`));
          break;
        }
        p.lastCheck = k.ct;
      }
    } catch {
      /* keep the position open; it will be checked live */
    }
  }
  save();
}

function closePos(p, px, why, ts = Date.now(), lesson = '') {
  const proceeds = p.qty * px * (1 - FEE);
  const pnl = proceeds - p.cost;
  P.cash += proceeds;
  P.hist.unshift({
    id: p.id,
    sym: p.sym,
    qty: p.qty,
    cost: p.cost,
    entry: p.entry,
    exit: px,
    pnl,
    pct: (pnl / p.cost) * 100,
    why,
    note: p.note || '',
    emotion: p.emotion || '',
    source: p.source || '',
    checklist: p.checklist || '',
    sl: p.sl || 0,
    tp: p.tp || 0,
    opened: p.ts,
    ts,
    lesson,
  });
  P.pos = P.pos.filter((x) => x !== p);
  save();
}

/* ---------------- page ---------------- */

export const paper = {
  init(sec) {
    root = sec;
    $('.body', root).innerHTML = `
      <div class="card hl"><div class="flex"><h2 style="margin:0">${tr("Your practice account", "Votre compte d’entraînement")}</h2><span class="spacer"></span><span class="chip">${tr("Virtual money", "Argent fictif")}</span></div>
        <p class="sub">${tr(`Real Binance prices, pretend money, ${fmtNum(FEE * 100, 1)}% fee per buy and per sell, just like a real exchange. Saved only in this browser.`, `Vrais prix Binance, argent fictif, ${fmtNum(FEE * 100, 1)} % de frais à chaque achat et vente, comme sur une vraie plateforme. Enregistré uniquement dans ce navigateur.`)}</p>
        <div class="grid stats" id="pStats"></div>
        ${explain('paper')}
      </div>
      <div id="pCheck"></div>
      <div class="grid two wide-left">
        <div class="card"><h2>${tr("Open a practice trade (buy)", "Ouvrir un trade d’entraînement (achat)")}</h2>
          <div class="row">${coinField('pCoin', tr('Coin', 'Crypto'), 'BTC')}<div><label for="pAmt">${tr("Amount to spend ($)", "Montant à investir ($)")}</label><input id="pAmt" type="number" inputmode="decimal" min="1" step="any" value="500"></div></div>
          <div id="pQuote" aria-live="polite"></div>
          <div class="row">
            <div><label for="pSl">${tr("Stop-loss price", "Prix du stop-loss")}</label><input id="pSl" type="number" inputmode="decimal" min="0" step="any" aria-describedby="pSl-h"><div class="hint" id="pSl-h">${tr("Strongly recommended. Sells automatically if price falls here.", "Vivement conseillé. Vend automatiquement si le prix descend jusque-là.")}</div></div>
            <div><label for="pTp">${tr("Take-profit price", "Prix du take-profit")}</label><input id="pTp" type="number" inputmode="decimal" min="0" step="any" aria-describedby="pTp-h"><div class="hint" id="pTp-h">${tr("Optional. Sells automatically if price rises here.", "Facultatif. Vend automatiquement si le prix monte jusque-là.")}</div></div>
          </div>
          <div class="flex" style="margin-bottom:12px"><button type="button" class="btn alt sm" id="pAuto">${tr("Suggest stop −5% / target +10%", "Proposer stop −5 % / objectif +10 %")}</button><button type="button" class="btn alt sm" id="pSize">${tr("Size it at my risk %", "Dimensionner selon mon risque %")}</button></div>
          <div id="pSizeMsg" class="note"></div>
          <fieldset><legend>${tr("Journal (fill this in before you buy)", "Journal (à remplir avant d’acheter)")}</legend>
            <label for="pNote">${tr("Why are you taking this trade?", "Pourquoi prenez-vous ce trade ?")}</label><textarea id="pNote" rows="2" placeholder="${tr("e.g. 4h BUY scenario, price above EMA 50, stop below recent low", "ex. scénario ACHETER en 4h, prix au-dessus de l’EMA 50, stop sous le dernier plus bas")}"></textarea>
            <div class="row" style="margin-top:10px;margin-bottom:0">
              <div><label for="pEmo">${tr("How do you feel?", "Comment vous sentez-vous ?")}</label><select id="pEmo">${EMOTIONS.map((e) => `<option value="${esc(e)}">${esc(lbl(e))}</option>`).join('')}</select></div>
              <div><label for="pSrc">${tr("Where did the idea come from?", "D’où vient l’idée ?")}</label><select id="pSrc">${SOURCES_IDEA.map((e) => `<option value="${esc(e)}">${esc(lbl(e))}</option>`).join('')}</select></div>
            </div>
          </fieldset>
          <div class="flex"><button class="btn" type="button" id="pBuy">${tr("Buy at market price", "Acheter au prix du marché")}</button><span class="note" id="pMsg" role="status"></span></div>
        </div>
        <div class="card"><h2>${tr("How this practice works", "Comment fonctionne cet entraînement")}</h2>
          <ul>
            <li>${tr("Buying uses a <b>fresh price</b> fetched from Binance at the moment you click.", "L’achat utilise un <b>prix frais</b> récupéré chez Binance au moment où vous cliquez.")}</li>
            <li>${tr("Stops and targets are checked every 30 seconds while this site is open in any section. When you come back later, the real candles since your last visit are replayed to see whether a stop or target was hit while you were away.", "Stops et objectifs sont vérifiés toutes les 30 secondes tant que le site est ouvert, quelle que soit la section. Quand vous revenez plus tard, les vraies bougies depuis votre dernière visite sont rejouées pour voir si un stop ou un objectif a été touché en votre absence.")}</li>
            <li>${tr("If both the stop and the target fall inside the same candle, the stop is assumed to have hit first (the cautious assumption).", "Si le stop et l’objectif sont tous deux dans la même bougie, on suppose que le stop a été touché en premier (hypothèse prudente).")}</li>
            <li>${tr(`Real trading has extra costs this cannot model exactly: ${term('slippage', 'slippage')}, ${term('spread', 'spread')}, and your own nerves.`, `Le vrai trading a des coûts que cette simulation ne peut pas reproduire exactement : ${term('slippage', 'glissement')}, ${term('spread', 'écart')}, et vos propres nerfs.`)}</li>
          </ul>
          ${explain('journal')}
        </div>
      </div>
      <div class="card"><h2>${tr("Open positions", "Positions ouvertes")}</h2><div class="tw" role="region" aria-label="${tr("Open positions", "Positions ouvertes")}" tabindex="0"><table><thead><tr><th>${tr("Coin", "Crypto")}</th><th>${tr("Amount", "Quantité")}</th><th>${tr("Entry", "Entrée")}</th><th>${tr("Now", "Actuel")}</th><th>${tr("Profit / loss", "Gain / perte")}</th><th>${tr("Stop / target", "Stop / objectif")}</th><th>${tr("Opened", "Ouverte")}</th><th><span class="sr-only">${tr("Actions", "Actions")}</span></th></tr></thead><tbody id="pOpen"></tbody></table></div><div id="pTickSrc"></div><div id="pCloseForm"></div></div>
      <div class="card"><h2>${tr("Equity after each closed trade", "Valeur du compte après chaque trade clôturé")}</h2><div class="chartbox xs" id="pEq" role="img" aria-label="${tr("Account value after each closed trade", "Valeur du compte après chaque trade clôturé")}"></div><p class="note" id="pEqNote"></p></div>
      <div class="card"><h2>${tr("Trade history & journal", "Historique & journal")}</h2><div id="pInsights"></div>
        <div class="tw" role="region" aria-label="${tr("Trade history", "Historique des trades")}" tabindex="0"><table><thead><tr><th>${tr("Coin", "Crypto")}</th><th>${tr("Closed", "Clôturé")}</th><th>${tr("Entry → exit", "Entrée → sortie")}</th><th>${tr("Profit / loss", "Gain / perte")}</th><th>${tr("Closed by", "Clôturé par")}</th><th>${tr("Feeling", "Ressenti")}</th><th>${tr("Why", "Pourquoi")}</th><th>${tr("Lesson", "Leçon")}</th></tr></thead><tbody id="pHist"></tbody></table></div>
        <div class="flex" style="margin-top:12px"><button class="btn alt sm" type="button" id="pCsv">${tr("Export journal (CSV)", "Exporter le journal (CSV)")}</button><button class="btn alt sm" type="button" id="pJson">${tr("Back up account (JSON)", "Sauvegarder le compte (JSON)")}</button><label class="btn alt sm" style="margin:0">${tr("Restore backup", "Restaurer une sauvegarde")}<input type="file" id="pImp" accept="application/json,.json" class="sr-only"></label><span class="spacer"></span><button class="btn danger sm" type="button" id="pReset">${tr("Reset account…", "Réinitialiser le compte…")}</button></div>
        <div id="pResetForm"></div>
      </div>`;

    const coinChanged = () => fetchQuote(normCoin($('#pCoin').value));
    $('#pCoin').addEventListener('change', coinChanged);
    $('#pBuy').onclick = buy;
    $('#pAuto').onclick = () => {
      if (!quote?.price) return ($('#pMsg').textContent = tr('Wait for the live price first.', 'Attendez d’abord le prix en direct.'));
      $('#pSl').value = +(quote.price * 0.95).toPrecision(6);
      $('#pTp').value = +(quote.price * 1.1).toPrecision(6);
    };
    $('#pSize').onclick = sizeAtRisk;
    $('#pOpen').addEventListener('click', (e) => {
      const b = e.target.closest('[data-close]');
      if (b) closeForm(b.dataset.close);
    });
    $('#pCsv').onclick = exportCsv;
    $('#pJson').onclick = () => downloadFile(`cryptolytics-paper-${todayKey()}.json`, JSON.stringify(P, null, 2), 'application/json');
    $('#pImp').addEventListener('change', importJson);
    $('#pReset').onclick = resetForm;
    root.addEventListener('click', (e) => e.target.id === 'pQRetry' && coinChanged());
  },
  show(p) {
    if (p.coin) $('#pCoin').value = normCoin(p.coin);
    if (p.sl) $('#pSl').value = +(+p.sl).toPrecision(8);
    if (p.tp) $('#pTp').value = +(+p.tp).toPrecision(8);
    if (p.amt && +p.amt > 0) $('#pAmt').value = Math.min(+p.amt, P.cash).toFixed(2);
    if (p.coin || p.sl) history.replaceState(null, '', '#/paper');
    fetchQuote(normCoin($('#pCoin').value));
    render();
    watch();
  },
};

async function fetchQuote(sym) {
  const el = $('#pQuote');
  if (!sym) return (el.innerHTML = '');
  el.innerHTML = `<div class="loading">${tr('Fetching live price…', 'Récupération du prix en direct…')}</div>`;
  try {
    const t = (await getTickers([sym]))[sym];
    if (!t) throw new Error(tr('No price returned.', 'Aucun prix renvoyé.'));
    quote = { sym, price: t.price, ts: t.ts, chg: t.chg };
    tick[sym] = t;
    el.innerHTML = `<p style="margin:0 0 4px">${esc(sym)} is at <b>$${fmtPrice(t.price)}</b> ${chgHtml(t.chg)} <span class="muted">(24h)</span></p>${srcLine('binance', t.ts)}`;
  } catch (e) {
    quote = null;
    el.innerHTML = errorBox(e.code === 400 ? `${sym} is not traded against USDT on Binance.` : e.message, 'pQRetry');
  }
}

function equity() {
  return P.cash + P.pos.reduce((s, p) => s + (tick[p.sym] ? p.qty * tick[p.sym].price * (1 - FEE) : p.cost), 0);
}

function sizeAtRisk() {
  const r = store.get('risk', { rPct: 1 });
  const pct = r.rPct > 0 ? r.rPct : 1;
  const sl = parseFloat($('#pSl').value);
  const m = $('#pSizeMsg');
  if (!quote?.price) return (m.textContent = tr('Wait for the live price first.', 'Attendez d’abord le prix en direct.'));
  if (!(sl > 0 && sl < quote.price)) return (m.textContent = tr('Enter a stop-loss below the current price first.', 'Indiquez d’abord un stop-loss sous le prix actuel.'));
  const eq = equity();
  const lossPerUnit = quote.price - sl + FEE * (quote.price + sl);
  const qty = (eq * pct) / 100 / lossPerUnit;
  const amt = Math.min(qty * quote.price, P.cash);
  $('#pAmt').value = amt.toFixed(2);
  m.textContent = tr(
    `At ${pct}% risk of ${fmtUsd(eq)} equity (${fmtUsd((eq * pct) / 100)}) and this stop, spend about ${fmtUsd(amt)}.${amt === P.cash ? ' Capped at your available cash.' : ''} Change the % in the Risk calculator.`,
    `Avec ${pct} % de risque sur ${fmtUsd(eq)} (${fmtUsd((eq * pct) / 100)}) et ce stop, investissez environ ${fmtUsd(amt)}.${amt === P.cash ? ' Limité à votre liquidité disponible.' : ''} Modifiez le % dans le calculateur de risque.`
  );
}

async function buy() {
  const m = $('#pMsg');
  const sym = normCoin($('#pCoin').value),
    amt = parseFloat($('#pAmt').value),
    sl = parseFloat($('#pSl').value) || 0,
    tp = parseFloat($('#pTp').value) || 0;
  if (!sym) return (m.textContent = tr('Choose a coin.', 'Choisissez une crypto.'));
  if (!(amt >= 1)) return (m.textContent = tr('Enter an amount of at least $1.', 'Indiquez un montant d’au moins 1 $.'));
  if (amt > P.cash + 1e-9) return (m.textContent = tr(`You only have ${fmtUsd(P.cash)} virtual cash.`, `Vous n’avez que ${fmtUsd(P.cash)} d’argent fictif.`));
  $('#pBuy').disabled = true;
  m.textContent = tr('Getting a fresh price…', 'Récupération d’un prix frais…');
  try {
    const { price, ts } = await getPrice(sym);
    if (sl && sl >= price) return (m.textContent = tr(`The stop-loss must be below the current price (${fmtPrice(price)}).`, `Le stop-loss doit être sous le prix actuel (${fmtPrice(price)}).`));
    if (tp && tp <= price) return (m.textContent = tr(`The take-profit must be above the current price (${fmtPrice(price)}).`, `Le take-profit doit être au-dessus du prix actuel (${fmtPrice(price)}).`));
    const cl = checklistStatus();
    P.cash -= amt;
    P.pos.push({ id: uid(), sym, qty: (amt * (1 - FEE)) / price, entry: price, cost: amt, sl, tp, note: $('#pNote').value.trim(), emotion: $('#pEmo').value, source: $('#pSrc').value, checklist: `${cl.done}/${cl.total}`, ts, lastCheck: ts });
    save();
    m.textContent = tr(
      `Bought ${sym} for ${fmtUsd(amt)} at ${fmtPrice(price)} (Binance price at ${fmtTime(ts)}).${!sl ? ' No stop-loss set: consider adding one next time.' : ''}`,
      `${sym} acheté pour ${fmtUsd(amt)} à ${fmtPrice(price)} (prix Binance à ${fmtTime(ts)}).${!sl ? ' Pas de stop-loss : pensez à en mettre un la prochaine fois.' : ''}`
    );
    $('#pNote').value = '';
    render();
    watch();
  } catch (e) {
    m.textContent = tr('Not bought: ', 'Achat non effectué : ') + (e.code === 400 ? tr(`${sym} is not traded against USDT on Binance.`, `${sym} n’est pas échangé contre l’USDT sur Binance.`) : e.message);
  } finally {
    $('#pBuy').disabled = false;
  }
}

function closeForm(id) {
  const p = P.pos.find((x) => x.id === id);
  if (!p) return;
  const el = $('#pCloseForm');
  el.innerHTML = `<div class="info" style="margin-top:12px"><h3 style="margin-top:0">${tr(`Close ${esc(p.sym)} at the market price`, `Clôturer ${esc(p.sym)} au prix du marché`)}</h3>
    <label for="pLesson">${tr("Journal: what did you learn from this trade? (optional)", "Journal : qu’avez-vous appris de ce trade ? (facultatif)")}</label><textarea id="pLesson" rows="2" placeholder="${tr("e.g. I moved my stop because I was scared, next time I will stick to the plan", "ex. j’ai déplacé mon stop par peur, la prochaine fois je m’en tiendrai au plan")}"></textarea>
    <div class="flex" style="margin-top:8px"><button class="btn" type="button" id="pDoClose">${tr("Sell now", "Vendre maintenant")}</button><button class="btn ghost" type="button" id="pNoClose">${tr("Cancel", "Annuler")}</button><span class="note" id="pCloseMsg" role="status"></span></div></div>`;
  $('#pLesson').focus();
  $('#pNoClose').onclick = () => (el.innerHTML = '');
  $('#pDoClose').onclick = async () => {
    $('#pDoClose').disabled = true;
    $('#pCloseMsg').textContent = tr('Getting a fresh price…', 'Récupération d’un prix frais…');
    try {
      const { price, ts } = await getPrice(p.sym);
      closePos(p, price, 'Manual', ts, $('#pLesson').value.trim());
      el.innerHTML = '';
      toast(tr(`Sold ${p.sym} at ${fmtPrice(price)}.`, `${p.sym} vendu à ${fmtPrice(price)}.`));
      render();
    } catch (e) {
      $('#pCloseMsg').textContent = tr('Not sold: ', 'Vente non effectuée : ') + e.message;
      $('#pDoClose').disabled = false;
    }
  };
}

function resetForm() {
  const el = $('#pResetForm');
  el.innerHTML = `<div class="err" style="margin-top:12px"><p>${tr("<strong>Reset the practice account?</strong> All positions and history will be deleted. Export a backup first if you want to keep the journal.", "<strong>Réinitialiser le compte d’entraînement ?</strong> Toutes les positions et tout l’historique seront supprimés. Exportez d’abord une sauvegarde si vous voulez garder le journal.")}</p>
    <div class="row" style="margin:8px 0"><div><label for="pStart">${tr("Starting virtual balance ($)", "Solde fictif de départ ($)")}</label><input id="pStart" type="number" min="1" step="any" value="10000"></div></div>
    <div class="flex"><button class="btn danger" type="button" id="pDoReset">${tr("Delete everything and restart", "Tout supprimer et recommencer")}</button><button class="btn ghost" type="button" id="pNoReset">${tr("Cancel", "Annuler")}</button></div></div>`;
  $('#pNoReset').onclick = () => (el.innerHTML = '');
  $('#pDoReset').onclick = () => {
    const v = parseFloat($('#pStart').value);
    if (!(v > 0)) return;
    P = { cash: v, start: v, pos: [], hist: [] };
    save();
    el.innerHTML = '';
    toast(tr('Practice account reset to ', 'Compte d’entraînement réinitialisé à ') + fmtUsd(v));
    render();
  };
}

async function importJson(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    const d = JSON.parse(await f.text());
    if (typeof d.cash !== 'number' || !Array.isArray(d.pos) || !Array.isArray(d.hist)) throw new Error(tr('Not a Cryptolytics backup file.', 'Ce n’est pas un fichier de sauvegarde Cryptolytics.'));
    store.set('paper', d);
    P = load();
    toast(tr('Backup restored.', 'Sauvegarde restaurée.'));
    render();
  } catch (err) {
    toast(tr('Could not restore: ', 'Restauration impossible : ') + err.message);
  }
  e.target.value = '';
}

function exportCsv() {
  const head = ['coin', 'opened', 'closed', 'entry', 'exit', 'cost_usd', 'pnl_usd', 'pnl_pct', 'closed_by', 'stop', 'target', 'feeling', 'idea_source', 'checklist', 'why', 'lesson'];
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = P.hist.map((h) =>
    [h.sym, h.opened ? new Date(h.opened).toISOString() : '', new Date(h.ts).toISOString(), h.entry, h.exit, h.cost?.toFixed(2), h.pnl.toFixed(2), isNum(h.pct) ? h.pct.toFixed(2) : '', h.why, h.sl || '', h.tp || '', h.emotion, h.source, h.checklist, h.note, h.lesson]
      .map(q)
      .join(',')
  );
  downloadFile(`cryptolytics-journal-${todayKey()}.csv`, [head.join(','), ...rows].join('\n'), 'text/csv');
}

function render() {
  if (!root) return;
  const eq = equity(),
    h = P.hist;
  const wins = h.filter((x) => x.pnl > 0),
    losses = h.filter((x) => x.pnl <= 0);
  const sum = (a) => a.reduce((s, x) => s + x.pnl, 0);
  const avg = (a) => (a.length ? sum(a) / a.length : null);
  const pf = losses.length && sum(losses) !== 0 ? sum(wins) / Math.abs(sum(losses)) : null;
  const openPl = P.pos.reduce((s, p) => s + (tick[p.sym] ? p.qty * tick[p.sym].price * (1 - FEE) - p.cost : 0), 0);
  const st = (k, v, w = '') => `<div class="stat plain"><span class="k">${k}</span><span class="v">${v}</span>${w ? `<span class="w">${w}</span>` : ''}</div>`;
  $('#pStats').innerHTML = [
    st(tr('Account value', 'Valeur du compte'), fmtUsd(eq), `${chgHtml(((eq - P.start) / P.start) * 100)} ${tr('since start', 'depuis le départ')} (${fmtUsd(P.start, 0)})`),
    st(tr('Cash available', 'Liquidités disponibles'), fmtUsd(P.cash)),
    st(tr('Open profit / loss', 'Gain / perte en cours'), `<span class="${openPl >= 0 ? 'up' : 'down'}">${fmtUsd(openPl)}</span>`, P.pos.length + tr(' open', ' ouverte(s)')),
    st(tr('Closed profit / loss', 'Gain / perte réalisé'), `<span class="${sum(h) >= 0 ? 'up' : 'down'}">${fmtUsd(sum(h))}</span>`, h.length + tr(' closed trades', ' trade(s) clôturé(s)')),
    st(tr('Win rate', 'Taux de réussite'), h.length ? fmtPct((wins.length / h.length) * 100, 0, false) : '—', h.length ? tr(`${wins.length} won, ${losses.length} lost`, `${wins.length} gagné(s), ${losses.length} perdu(s)`) : tr('no closed trades yet', 'aucun trade clôturé')),
    st(tr('Average win / loss', 'Gain / perte moyen'), h.length ? `${avg(wins) != null ? fmtUsd(avg(wins)) : '—'} / ${avg(losses) != null ? fmtUsd(avg(losses)) : '—'}` : '—', pf != null ? tr(`profit factor ${fmtNum(pf, 2)}`, `facteur de profit ${fmtNum(pf, 2)}`) : ''),
  ].join('');

  const cl = checklistStatus();
  $('#pCheck').innerHTML =
    cl.done < cl.total
      ? `<div class="info warnbox">${tr(`<b>Today’s pre-trade checklist: ${cl.done} of ${cl.total} done.</b> Practise the habit now: real traders who skip it pay for it.`, `<b>Check-list du jour : ${cl.done} sur ${cl.total} cochées.</b> Prenez l’habitude maintenant : les vrais traders qui la sautent le paient.`)} <button class="btn sm alt" data-go="checklist">${tr('Open the checklist', 'Ouvrir la check-list')}</button></div>`
      : `<div class="info goodbox">${tr('✓ Today’s pre-trade checklist is complete.', '✓ La check-list du jour est complète.')}</div>`;

  $('#pOpen').innerHTML = P.pos.length
    ? P.pos
        .map((p) => {
          const now = tick[p.sym]?.price;
          const pl = isNum(now) ? p.qty * now * (1 - FEE) - p.cost : null;
          return `<tr><td><b>${esc(p.sym)}</b></td><td>${fmtNum(p.qty, p.qty < 1 ? 6 : 4)}<div class="muted" style="font-size:12px">${fmtUsd(p.cost)}</div></td><td>${fmtPrice(p.entry)}</td><td>${isNum(now) ? fmtPrice(now) : '—'}</td>
          <td>${pl == null ? '—' : `<span class="${pl >= 0 ? 'up' : 'down'}">${fmtUsd(pl)}</span><div style="font-size:12px">${chgHtml((pl / p.cost) * 100)}</div>`}</td>
          <td>${p.sl ? fmtPrice(p.sl) : `<span class="warn">${tr('none', 'aucun')}</span>`} / ${p.tp ? fmtPrice(p.tp) : '—'}</td><td>${ago(p.ts)}</td>
          <td><button class="btn alt sm" type="button" data-close="${p.id}" aria-label="${tr(`Close ${esc(p.sym)} position`, `Clôturer la position ${esc(p.sym)}`)}">${tr('Close', 'Clôturer')}</button></td></tr>`;
        })
        .join('')
    : `<tr><td colspan="8">${tr('No open positions. Open a practice trade above.', 'Aucune position ouverte. Ouvrez un trade d’entraînement ci-dessus.')}</td></tr>`;
  $('#pTickSrc').innerHTML = P.pos.length
    ? tickTs
      ? srcLine('binance', tickTs, tr('live prices for open positions', 'prix en direct des positions ouvertes')) +
        (tickErr ? `<p class="warn" role="alert">${tr(`⚠ Latest price check failed: ${esc(tickErr)}. Stops are not being checked until prices are back.`, `⚠ La dernière vérification des prix a échoué : ${esc(tickErr)}. Les stops ne sont pas vérifiés tant que les prix ne reviennent pas.`)}</p>` : '')
      : tickErr
      ? errorBox(tickErr)
      : `<div class="loading">${tr('Fetching prices…', 'Récupération des prix…')}</div>`
    : '';

  $('#pHist').innerHTML = h.length
    ? h
        .slice(0, 100)
        .map(
          (x) => `<tr><td><b>${esc(x.sym)}</b></td><td>${fmtDateTime(x.ts)}</td><td>${fmtPrice(x.entry)} → ${fmtPrice(x.exit)}</td><td><span class="${x.pnl >= 0 ? 'up' : 'down'}">${fmtUsd(x.pnl)}</span>${
            isNum(x.pct) ? `<div style="font-size:12px">${chgHtml(x.pct)}</div>` : ''
          }</td><td>${esc(lbl(x.why))}</td><td>${esc(x.emotion ? lbl(x.emotion) : '—')}</td><td class="wrap">${esc(x.note || '—')}</td><td class="wrap">${esc(x.lesson || '—')}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="8">${tr('No closed trades yet.', 'Aucun trade clôturé pour l’instant.')}</td></tr>`;
  insights();
  equityChart();
}

function insights() {
  const h = P.hist,
    el = $('#pInsights');
  if (h.length < 3) {
    el.innerHTML = `<p class="note">${tr('After 3 closed trades, this area will show patterns from your journal (for example: how trades opened on FOMO performed).', 'Après 3 trades clôturés, cette zone montrera les tendances de votre journal (par exemple : comment se sont terminés les trades ouverts sous le coup du FOMO).')}</p>`;
    return;
  }
  const by = {};
  for (const x of h) {
    const k = x.emotion || 'Not recorded';
    (by[k] = by[k] || []).push(x);
  }
  const noStop = h.filter((x) => !x.sl).length;
  const rows = Object.entries(by)
    .map(([k, a]) => {
      const won = fmtPct((a.filter((x) => x.pnl > 0).length / a.length) * 100, 0, false),
        tot = fmtUsd(a.reduce((s, x) => s + x.pnl, 0));
      return `<li><b>${esc(lbl(k))}</b>${tr(`: ${a.length} trade${a.length > 1 ? 's' : ''}, ${won} won, total ${tot}`, ` : ${a.length} trade${a.length > 1 ? 's' : ''}, ${won} gagnés, total ${tot}`)}</li>`;
    })
    .join('');
  const holds = h.filter((x) => x.opened).map((x) => x.ts - x.opened);
  const avgHold = holds.length ? holds.reduce((s, x) => s + x, 0) / holds.length : null;
  const holdTxt = avgHold ? (avgHold < 36e5 ? fmtNum(avgHold / 6e4, 0) + ' min' : avgHold < 864e5 ? fmtNum(avgHold / 36e5, 1) + tr(' hours', ' heures') : fmtNum(avgHold / 864e5, 1) + tr(' days', ' jours')) : '';
  el.innerHTML = `<div class="info"><b>${tr('What your journal says', 'Ce que dit votre journal')}</b><ul style="margin:6px 0 0;padding-left:18px">${rows}${
    noStop ? `<li class="warn">${tr(`${noStop} trade${noStop > 1 ? 's were' : ' was'} opened without a stop-loss.`, `${noStop} trade${noStop > 1 ? 's ont été ouverts' : ' a été ouvert'} sans stop-loss.`)}</li>` : ''
  }${
    avgHold ? `<li>${tr(`Average holding time: ${holdTxt}.`, `Durée moyenne de détention : ${holdTxt}.`)}</li>` : ''
  }</ul></div>`;
}

function equityChart() {
  const el = $('#pEq');
  if (!P.hist.length) {
    if (eqChart) {
      eqChart.remove();
      eqChart = null;
    }
    el.innerHTML = '';
    el.style.display = 'none';
    $('#pEqNote').textContent = tr('Close your first trade to see your account value over time.', 'Clôturez votre premier trade pour voir l’évolution de la valeur de votre compte.');
    return;
  }
  el.style.display = '';
  const h = P.hist.slice().reverse();
  let eq = P.start,
    t0 = Math.floor((h[0].opened || h[0].ts) / 1000) - 1;
  const data = [{ time: t0, value: eq }];
  let lastT = t0;
  for (const x of h) {
    eq += x.pnl;
    let t = Math.floor(x.ts / 1000);
    if (t <= lastT) t = lastT + 1;
    lastT = t;
    data.push({ time: t, value: eq });
  }
  if (!eqChart) {
    eqChart = makeChart(el, { timeScale: { timeVisible: true } });
    eqChart._s = eqChart.addSeries(LWC.BaselineSeries, {
      baseValue: { type: 'price', price: P.start },
      topLineColor: '#34d399',
      topFillColor1: 'rgba(52,211,153,.25)',
      topFillColor2: 'rgba(52,211,153,.02)',
      bottomLineColor: '#f87171',
      bottomFillColor1: 'rgba(248,113,113,.02)',
      bottomFillColor2: 'rgba(248,113,113,.25)',
      lineWidth: 2,
      priceLineVisible: false,
    });
  }
  eqChart._s.applyOptions({ baseValue: { type: 'price', price: P.start } });
  eqChart._s.setData(data);
  eqChart.timeScale().fitContent();
  $('#pEqNote').textContent = tr(`Green above your starting balance (${fmtUsd(P.start, 0)}), red below. Open positions are not included.`, `Vert au-dessus de votre solde de départ (${fmtUsd(P.start, 0)}), rouge en dessous. Les positions ouvertes ne sont pas incluses.`);
}
