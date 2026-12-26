/* Order ticket for a test trade: side drawer on wide screens, bottom sheet on phones.
   Order of the form = order of the decision: coin, exits, then the amount that keeps the loss small. */

import { $, esc, fmtUsd, fmtNum, fmtPct, chgHtml, usd, store, debounce, isNum, h } from './util.js';
import { getTickers, cachedCoinList, srcLine, errorBox } from './data.js';
import { coinField, normCoin, isBeginner, toast, term, go } from './ui.js';
import { focus, setFocus } from './focus.js';
import { checklistStatus, autoTick, onChecklist } from './pages/checklist.js';
import { account, equity, buy, orderProblems, amountForRisk, pnlAt, qtyFor, openOn, toCents, lbl, EMOTIONS, IDEA_SOURCES } from './account.js';
import { tr } from './i18n.js';

const EXITS = { 3: [3, 6], 5: [5, 10], 10: [10, 20] }; // % below / above the current price
const SHARES = [10, 25, 50, 100]; // % of the cash left
const MAX_LOSS = 0.0205; // share of the account a stop may cost: 2 %, with room for rounding

let dlg = null, T = null, timer = null, seq = 0;

const riskPct = () => {
  const r = store.get('risk', {})?.rPct;
  return r > 0 ? r : 1;
};
const num = (id) => parseFloat($(id).value);
const level = (id) => num(id) || 0;
const put = (id, v) => ($(id).value = v ? +(+v).toPrecision(8) : '');

function build() {
  const opts = (list) => `<option value="">${tr('Prefer not to say', 'Non précisé')}</option>` + list.map((e) => `<option value="${esc(e)}">${esc(lbl(e))}</option>`).join('');
  const price = (id, label) => `<div><label for="${id}">${label}</label><input id="${id}" type="number" inputmode="decimal" min="0" step="any" autocomplete="off" aria-describedby="${id}-h"><div class="hint" id="${id}-h"></div></div>`;
  dlg = h(`<dialog class="drawer ticket" aria-labelledby="tTitle"><form novalidate>
    <header><h2 id="tTitle" tabindex="-1" autofocus></h2><span class="chip">${tr('Virtual money', 'Argent fictif')}</span><button type="button" class="iconbtn" id="tClose" aria-label="${tr('Close', 'Fermer')}">✕</button></header>
    <div class="drawer-body">
      ${coinField('tCoin', tr('Coin', 'Crypto'), '')}
      <div id="tQuote" aria-live="polite"></div>
      <section><h3>${tr('1. Where do you get out?', '1. Où sortez-vous ?')}</h3>
        <div class="chips" role="group" aria-label="${tr('Preset exits', 'Sorties prédéfinies')}"><button type="button" class="chip" data-lv="sig">${tr('Planned levels', 'Niveaux prévus')}</button>${Object.entries(EXITS)
          .map(([k, [s, t]]) => `<button type="button" class="chip" data-lv="${k}">−${s} / +${t} %</button>`)
          .join('')}</div>
        <div class="row">${price('tSl', term('stoploss', tr('Stop-loss price', 'Prix du stop-loss')))}${price('tTp', term('takeprofit', tr('Take-profit price', 'Prix du take-profit')))}</div>
      </section>
      <section><h3>${tr('2. How much do you put in?', '2. Combien investissez-vous ?')}</h3>
        <div class="chips" role="group" aria-label="${tr('Preset amounts', 'Montants prédéfinis')}"><button type="button" class="chip" data-size="risk"></button>${SHARES.map(
          (s) => `<button type="button" class="chip" data-size="${s}" title="${tr(`${s}% of the cash left`, `${s} % de l’argent disponible`)}">${s === 100 ? 'Max' : s + ' %'}</button>`
        ).join('')}</div>
        <label for="tAmt">${tr('Amount ($)', 'Montant ($)')}</label><input id="tAmt" type="number" inputmode="decimal" min="1" step="any" autocomplete="off" aria-describedby="tAmt-h"><div class="hint" id="tAmt-h"></div>
        <button type="button" class="linkbtn" id="tRisk">${tr('Work it out in the risk calculator', 'Détailler dans le calculateur de risque')}</button>
      </section>
      <details class="tk-journal"><summary>${tr('3. Journal: why this trade?', '3. Journal : pourquoi ce trade ?')} <span class="muted">${tr('(optional)', '(facultatif)')}</span></summary>
        <label for="tNote">${tr('Your reason, in one sentence', 'Votre raison, en une phrase')}</label><textarea id="tNote" rows="2" placeholder="${tr('e.g. daily BUY signal, price above EMA 50', 'ex. signal ACHETER en journalier, prix au-dessus de l’EMA 50')}"></textarea>
        <div class="row"><div><label for="tEmo">${tr('How do you feel?', 'Comment vous sentez-vous ?')}</label><select id="tEmo">${opts(EMOTIONS)}</select></div>
        <div><label for="tSrc">${tr('Where did the idea come from?', 'D’où vient l’idée ?')}</label><select id="tSrc">${opts(IDEA_SOURCES)}</select></div></div>
      </details>
    </div>
    <footer><div id="tSum"></div><p class="note"><button type="button" class="linkbtn" id="tCheck"></button></p><p class="down" id="tMsg" role="alert" hidden></p><button class="btn" type="submit" id="tBuy"></button></footer>
  </form></dialog>`);
  document.body.appendChild(dlg);

  $('#tClose').onclick = closeTicket;
  // Both tools open above the ticket, which is still there when they close.
  $('#tRisk').onclick = () => go('risk', { coin: T.sym, en: T.price || '', sl: $('#tSl').value, tp: $('#tTp').value });
  $('#tCheck').onclick = () => {
    tickPlan();
    go('checklist');
  };
  onChecklist(renderCheck);
  dlg.addEventListener('close', () => clearInterval(timer));
  dlg.addEventListener('click', (e) => {
    if (e.target === dlg) return closeTicket(); // backdrop
    const b = e.target.closest('button');
    if (!b) return;
    if (b.dataset.lv) T.lv = b.dataset.lv;
    else if (b.dataset.size) T.size = b.dataset.size;
    else if (b.id === 'tRetry') return loadQuote();
    else return;
    $('#tMsg').hidden = true;
    applyExits();
    sync();
  });
  const typed = () => {
    const sym = normCoin($('#tCoin').value);
    if (sym !== T.sym) setCoin(sym);
  };
  // Load as soon as a known symbol is typed or picked; anything else waits until the field is left.
  $('#tCoin').addEventListener('input', debounce(() => dlg.open && cachedCoinList().includes(normCoin($('#tCoin').value)) && typed(), 350));
  $('#tCoin').addEventListener('change', typed);
  for (const id of ['#tSl', '#tTp'])
    $(id).addEventListener('input', () => {
      T.lv = '';
      sync();
    });
  $('#tAmt').addEventListener('input', () => {
    T.size = '';
    sync();
  });
  dlg.addEventListener('input', () => ($('#tMsg').hidden = true)); // an old error must not outlive its correction
  $('form', dlg).addEventListener('submit', submit);
}

/**
 * @param {{sym?:string, sl?:number, tp?:number, amt?:number, source?:string}} o  Missing exits get −5 % / +10 %,
 *   a missing amount is sized to the risk % of the Risk calculator.
 */
export function openTicket({ sym = focus().coin, sl = 0, tp = 0, amt = 0, source = '' } = {}) {
  if (!dlg) build();
  T = { sym: null, price: null, sig: sl ? { sl, tp } : null, lv: sl ? 'sig' : '5', size: amt > 0 ? '' : 'risk' };
  $('#tCoin').value = sym;
  $('#tNote').value = '';
  $('#tEmo').value = '';
  $('#tSrc').value = source;
  put('#tSl', 0);
  put('#tTp', 0);
  put('#tAmt', amt > 0 ? toCents(Math.min(amt, account().cash)) : 0);
  $('.tk-journal', dlg).open = isBeginner();
  $('#tMsg').hidden = true;
  $('#tBuy').disabled = false;
  applyExits();
  renderCheck();
  if (!dlg.open) dlg.showModal();
  $('.drawer-body', dlg).scrollTop = 0;
  T.sym = sym;
  loadQuote();
  clearInterval(timer);
  timer = setInterval(() => T.price && loadQuote(true), 15000);
}

function closeTicket() {
  if (dlg?.open) dlg.close();
}

function setCoin(sym) {
  // Levels belong to one coin: another coin starts again from the default exits.
  // (Exits that came without a coin, from the Risk calculator, are kept for the first coin chosen.)
  if (T.sym) {
    T.sig = null;
    T.lv = '5';
    put('#tSl', 0);
    put('#tTp', 0);
  }
  T.sym = sym;
  loadQuote();
}

async function loadQuote(quiet = false) {
  const my = ++seq,
    sym = T.sym,
    el = $('#tQuote');
  if (!quiet) {
    T.price = null;
    el.innerHTML = sym ? `<div class="loading">${tr('Fetching live price…', 'Récupération du prix en direct…')}</div>` : '';
    sync();
  }
  if (!sym) return;
  try {
    const t = (await getTickers([sym]))[sym];
    if (my !== seq) return;
    if (!t) throw new Error(tr('No price returned.', 'Aucun prix renvoyé.'));
    T.price = t.price;
    setFocus({ coin: sym }); // the chart and the analysis follow the coin you are about to trade
    el.innerHTML = `<p class="tk-price"><b>${usd(t.price)}</b> ${chgHtml(t.chg)} <span class="muted">24h</span></p>${srcLine('binance', t.ts)}`;
    if (!quiet) applyExits();
  } catch (e) {
    if (my !== seq || quiet) return; // the price on screen keeps its own time; buying always fetches a fresh one
    el.innerHTML = errorBox(e.message, 'tRetry');
  }
  sync();
}

function applyExits() {
  if (T.lv === 'sig' && T.sig) {
    put('#tSl', T.sig.sl);
    put('#tTp', T.sig.tp);
  } else if (EXITS[T.lv] && T.price) {
    const [s, t] = EXITS[T.lv];
    $('#tSl').value = +(T.price * (1 - s / 100)).toPrecision(6);
    $('#tTp').value = +(T.price * (1 + t / 100)).toPrecision(6);
  }
}

/** Recompute everything that depends on the fields: amount, hints, errors, summary, button. */
function sync() {
  const { price } = T,
    sl = level('#tSl'),
    tp = level('#tTp'),
    cash = account().cash,
    pct = riskPct();
  if (T.size === 'risk') {
    if (price && sl > 0 && sl < price) $('#tAmt').value = amountForRisk(price, sl, pct);
  } else if (T.size) $('#tAmt').value = toCents((cash * T.size) / 100);
  const amt = num('#tAmt');
  const bad = orderProblems({ amt, sl, tp, price });

  $('#tTitle').textContent = T.sym ? tr(`Test ${T.sym}`, `Tester ${T.sym}`) : tr('New test trade', 'Nouveau test trade');
  dlg.querySelectorAll('[data-lv]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.lv === T.lv));
    if (b.dataset.lv === 'sig') b.hidden = !T.sig;
  });
  dlg.querySelectorAll('[data-size]').forEach((b) => {
    b.setAttribute('aria-pressed', String(b.dataset.size === T.size));
    if (b.dataset.size === 'risk') b.textContent = tr(`Risk ${fmtNum(pct)}%`, `Risque ${fmtNum(pct)} %`);
  });

  const away = (v) => (price && v ? fmtPct((v / price - 1) * 100, 1) + tr(' from the current price', ' par rapport au prix actuel') : '');
  hint('#tSl', bad.sl, away(sl) || tr('Sells by itself if the price falls here.', 'Vend tout seul si le prix descend jusque-là.'));
  hint('#tTp', bad.tp, away(tp) || tr('Sells by itself if the price rises here.', 'Vend tout seul si le prix monte jusque-là.'));
  hint(
    '#tAmt',
    isNum(amt) ? bad.amt : '',
    tr(`${fmtUsd(cash)} available.`, `${fmtUsd(cash)} disponibles.`) + (T.size === 'risk' ? ' ' + tr(`Sized so the stop costs about ${fmtNum(pct)}% of the account.`, `Calculé pour que le stop coûte environ ${fmtNum(pct)} % du compte.`) : '')
  );

  $('#tSum').innerHTML = price && amt > 0 && !Object.keys(bad).length ? summary(amt, price, sl, tp) : '';
  $('#tBuy').textContent = T.sym && amt > 0 ? tr(`Buy ${T.sym} for ${fmtUsd(amt)}`, `Acheter ${T.sym} pour ${fmtUsd(amt)}`) : tr('Buy', 'Acheter');
}

/** Profit (or loss, negative) of this order if it is sold at a price, fees included. */
const resultAt = (amt, price, level) => pnlAt({ qty: qtyFor(amt, price), cost: amt }, level);

/** What this ticket proves about the plan, for the checklist. */
function tickPlan() {
  const amt = num('#tAmt'),
    sl = level('#tSl'),
    tp = level('#tTp');
  if (!T.price || !(amt > 0)) return;
  const loss = sl ? -resultAt(amt, T.price, sl) : 0;
  autoTick({
    plan: !!(sl && tp),
    size: !!sl && loss <= equity() * MAX_LOSS,
    rr: !!(sl && tp) && resultAt(amt, T.price, tp) >= 1.5 * loss,
    journal: !!$('#tNote').value.trim(),
  });
}

function renderCheck() {
  const cl = checklistStatus();
  $('#tCheck').textContent = cl.done === cl.total ? tr('✓ Today’s checklist is complete', '✓ Check-list du jour complète') : tr(`Today’s checklist: ${cl.done} of ${cl.total}`, `Check-list du jour : ${cl.done} sur ${cl.total}`);
}

function hint(id, problem, text) {
  const el = $(id + '-h');
  el.textContent = problem || text;
  el.classList.toggle('down', !!problem);
  $(id).setAttribute('aria-invalid', String(!!problem));
}

function summary(amt, price, sl, tp) {
  const loss = sl ? resultAt(amt, price, sl) : null,
    gain = tp ? resultAt(amt, price, tp) : null,
    lossPct = sl ? (-loss / equity()) * 100 : 0;
  const cell = (k, v, c = '') => `<div><span class="k">${k}</span><b class="${c}">${v}</b></div>`;
  const held = openOn(T.sym).length;
  const warn = [
    !sl && tr('Without a stop-loss, nothing limits the loss.', 'Sans stop-loss, rien ne limite la perte.'),
    lossPct > MAX_LOSS * 100 && tr(`The stop would cost ${fmtNum(lossPct, 1)}% of the account. Above 2%, losing streaks hurt a lot.`, `Le stop coûterait ${fmtNum(lossPct, 1)} % du compte. Au-delà de 2 %, les séries de pertes font très mal.`),
    held && tr(`You already have ${held} open trade${held > 1 ? 's' : ''} on ${T.sym}.`, `Vous avez déjà ${held} trade${held > 1 ? 's' : ''} ouvert${held > 1 ? 's' : ''} sur ${T.sym}.`),
  ].filter(Boolean);
  return `<div class="tk-sum">${cell(tr('If stop hit', 'Si stop touché'), sl ? fmtUsd(loss) : '—', 'down')}${cell(tr('If target hit', 'Si objectif touché'), tp ? (gain > 0 ? '+' : '') + fmtUsd(gain) : '—', gain > 0 ? 'up' : 'down')}${cell(
    tr('Risk / reward', 'Risque / gain'),
    sl && tp ? `1 : ${fmtNum(gain / -loss, 1)}` : '—'
  )}</div>${warn.map((w) => `<p class="warn">⚠ ${esc(w)}</p>`).join('')}`;
}

async function submit(e) {
  e.preventDefault();
  const sym = normCoin($('#tCoin').value);
  // Enter pressed in the coin field: load that coin, never buy with another coin's levels.
  if (sym !== T.sym) return setCoin(sym);
  const amt = num('#tAmt'),
    sl = level('#tSl'),
    tp = level('#tTp');
  const say = (m) => {
    $('#tMsg').textContent = m;
    $('#tMsg').hidden = !m;
  };
  say('');
  if (!sym) {
    say(tr('Choose a coin first.', 'Choisissez d’abord une crypto.'));
    return $('#tCoin').focus();
  }
  const refuse = (fields) => {
    say(Object.values(fields).join(' '));
    $({ amt: '#tAmt', sl: '#tSl', tp: '#tTp' }[Object.keys(fields)[0]]).focus();
  };
  const bad = orderProblems({ amt, sl, tp, price: T.price });
  if (Object.keys(bad).length) return refuse(bad);

  const btn = $('#tBuy');
  btn.disabled = true;
  btn.textContent = tr('Getting a fresh price…', 'Récupération d’un prix frais…');
  try {
    tickPlan();
    const cl = checklistStatus();
    const p = await buy({ sym, amt, sl, tp, note: $('#tNote').value.trim(), emotion: $('#tEmo').value, source: $('#tSrc').value, checklist: `${cl.done}/${cl.total}` });
    closeTicket();
    toast(tr(`Test trade opened: ${sym} at ${usd(p.entry)}.`, `Test trade ouvert : ${sym} à ${usd(p.entry)}.`));
  } catch (err) {
    if (err.fields) refuse(err.fields);
    else say(tr('Not bought: ', 'Achat non effectué : ') + err.message);
  } finally {
    btn.disabled = false;
    sync();
  }
}
