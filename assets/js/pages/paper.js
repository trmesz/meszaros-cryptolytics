import { $, esc, fmtPrice, fmtUsd, fmtNum, fmtPct, fmtDate, fmtDateTime, ago, cls, clamp, isNum, downloadFile, chgHtml, usd, todayKey, h } from '../util.js';
import { srcLine, errorBox } from '../data.js';
import { explain, term, toast } from '../ui.js';
import { checklistStatus, onChecklist } from './checklist.js';
import { LWC, makeChart, COLORS } from '../chartkit.js';
import { coinIcon } from '../coins.js';
import { FEE, account, equity, openPnl, openOn, pnlAt, priceOf, priceStatus, onAccount, sell, setLevels, resetAccount, restoreAccount, lbl } from '../account.js';
import { focus } from '../focus.js';
import { openTicket } from '../ticket.js';
import { TRAIL_BARS, VOTE } from '../engine.js';
import { currency, isDollar, roundShown, shownPrice, toShown, toUsd } from '../currency.js';
import { tr, tfShort } from '../i18n.js';
import { skeleton } from '../skeleton.js';

let mounted = false, eqChart = null;

const signed = (n) => `<span class="${cls(n)}">${n > 0 ? '+' : ''}${fmtUsd(n)}</span>`;

export function mountPaper({ bar, trades, journal }) {
  bar.innerHTML = `<section class="card hl desk" aria-label="${tr('Practice account', 'Compte d’entraînement')}">
      <div class="desk-stats" id="pStats"></div>
      <button class="btn" type="button" id="pNew">${tr('+ New test trade', '+ Nouveau test trade')}</button>
      <p class="note" id="pCheck"></p>
    </section>`;
  $('#pNew').onclick = () => openTicket({ sym: focus().coin });

  trades.innerHTML = `<details class="card fold" id="pPanel" open><summary><h2 id="pTitle"></h2><span id="pTotal" class="tnum"></span></summary>
      <div class="poss" id="pOpen"></div>
      <p class="note" id="pNone">${tr('No open trade. Press “Test this trade” on a signal below, or create your own above.', 'Aucun trade ouvert. Touchez « Tester ce trade » sur un signal ci-dessous, ou créez le vôtre ci-dessus.')}</p>
      <div id="pTickSrc"></div>
      <details class="how"><summary class="linkbtn">${tr('How do test trades work?', 'Comment fonctionnent les test trades ?')}</summary><ul>
        <li>${tr(`Pretend money, real Binance prices, ${fmtNum(FEE * 100, 1)}% fee per buy and per sell, like a real exchange. Saved only in this browser.`, `Argent fictif, vrais prix Binance, ${fmtNum(FEE * 100, 1)} % de frais à chaque achat et vente, comme sur une vraie plateforme. Enregistré uniquement dans ce navigateur.`)}</li>${isDollar() ? '' : `
        <li>${tr(`The account is kept in US dollars. The ${currency.code} amounts follow the exchange rate, so they can move even without a trade.`, `Le compte est tenu en dollars américains. Les montants en ${currency.code} suivent le taux de change : ils peuvent bouger même sans trade.`)}</li>`}
        <li>${tr('Buying and selling use a <b>fresh price</b> fetched at the moment you confirm.', 'L’achat et la vente utilisent un <b>prix frais</b> récupéré au moment où vous confirmez.')}</li>
        <li>${tr('Stops and targets are checked every 34 seconds while this site is open in any section. When you come back later, the real candles since the last check are replayed to see whether a stop or target was hit while you were away.', 'Stops et objectifs sont vérifiés toutes les 34 secondes tant que le site est ouvert, quelle que soit la section. Quand vous revenez plus tard, les vraies bougies depuis la dernière vérification sont rejouées pour voir si un stop ou un objectif a été touché en votre absence.')}</li>
        <li>${tr(`With “the stop follows the rise”, the stop moves up to the lowest price of the last ${TRAIL_BARS} candles each time a candle closes. It never moves down.`, `Avec « le stop suit la hausse », le stop remonte au plus bas des ${TRAIL_BARS} dernières bougies à chaque clôture. Il ne redescend jamais.`)}</li>
        <li>${tr('With the BTC and ETH rule, a drop during the day does not sell. The trade is sold at the next open when a daily candle closes at or below the exit price. That price is worked out again every day and can also move down. A target, if you set one, still sells as soon as it is reached.', 'Avec la règle BTC et ETH, une baisse en cours de journée ne vend pas. Le trade est vendu à l’ouverture suivante quand une bougie journalière clôture au prix de sortie ou en dessous. Ce prix est recalculé chaque jour et peut aussi baisser. Un objectif, si vous en mettez un, vend dès qu’il est atteint.')}</li>
        <li>${tr('If both the stop and the target fall inside the same candle, the stop is assumed to have hit first (the cautious assumption).', 'Si le stop et l’objectif sont tous deux dans la même bougie, on suppose que le stop a été touché en premier (hypothèse prudente).')}</li>
        <li>${tr(`Real trading has extra costs this cannot model exactly: ${term('slippage', 'slippage')}, ${term('spread', 'spread')}, and your own nerves.`, `Le vrai trading a des coûts que cette simulation ne peut pas reproduire exactement : ${term('slippage', 'glissement')}, ${term('spread', 'écart')}, et vos propres nerfs.`)}</li>
      </ul></details></details>`;
  $('#pOpen').addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b) openForm(b.closest('[data-pos]').dataset.pos, b.dataset.act);
  });

  journal.innerHTML = `
      <div class="grid stats" id="pResults"></div>
      <div class="card"><h2>${tr('Account value after each closed trade', 'Valeur du compte après chaque trade clôturé')}</h2><div class="chartbox xs" id="pEq" role="img" aria-label="${tr('Account value after each closed trade', 'Valeur du compte après chaque trade clôturé')}"></div><p class="note" id="pEqNote"></p></div>
      <div class="card"><h2>${tr('Closed trades', 'Trades clôturés')}</h2><div id="pInsights"></div>
        <div class="tw" role="region" aria-label="${tr('Closed trades', 'Trades clôturés')}" tabindex="0"><table><thead><tr><th>${tr('Coin', 'Crypto')}</th><th>${tr('Closed', 'Clôturé')}</th><th>${tr('Entry → exit', 'Entrée → sortie')}</th><th>${tr('Profit / loss', 'Gain / perte')}</th><th>${tr('Closed by', 'Clôturé par')}</th><th>${tr('Feeling', 'Ressenti')}</th><th class="wrap">${tr('Why', 'Pourquoi')}</th><th class="wrap">${tr('Lesson', 'Leçon')}</th></tr></thead><tbody id="pHist"></tbody></table></div>
        ${explain('journal')}
      </div>
      <div class="card"><h2>${tr('Save or restart', 'Sauvegarder ou recommencer')}</h2>
        <div class="flex"><button class="btn alt sm hint-start" type="button" id="pCsv">${tr('Export journal (CSV)', 'Exporter le journal (CSV)')}</button><button class="btn alt sm hint-start" type="button" id="pJson">${tr('Back up account (JSON)', 'Sauvegarder le compte (JSON)')}</button><label class="btn alt sm">${tr('Restore backup', 'Restaurer une sauvegarde')}<input type="file" id="pImp" accept="application/json,.json" class="sr-only"></label><span class="spacer"></span><button class="btn danger sm" type="button" id="pReset">${tr('Reset account…', 'Réinitialiser le compte…')}</button></div>
        <div id="pResetForm"></div>
      </div>`;
  $('#pCsv').onclick = exportCsv;
  $('#pJson').onclick = () => downloadFile(`cryptolytics-paper-${todayKey()}.json`, JSON.stringify(account(), null, 2), 'application/json');
  $('#pImp').addEventListener('change', importJson);
  $('#pReset').onclick = resetForm;

  mounted = true;
  renderPaper();
}

export function renderPaper() {
  if (!mounted) return;
  renderBar();
  renderOpen();
  if (!$('#pEq').closest('[hidden]')) renderJournal();
}

onAccount((closed) => {
  if (closed) toast(tr(`${closed.sym}: ${closed.why} at ${usd(closed.exit)} (${fmtUsd(closed.pnl)}).`, `${closed.sym} : ${lbl(closed.why)} à ${usd(closed.exit)} (${fmtUsd(closed.pnl)}).`));
  renderPaper();
});
onChecklist(() => mounted && renderBar());

function renderBar() {
  const { start, cash, pos } = account(),
    eq = equity();
  const st = (k, v, w) => `<div><span class="k">${k}</span><b class="v">${v}</b><span class="w">${w}</span></div>`;
  $('#pNew').dataset.hint = focus().coin;
  $('#pStats').innerHTML =
    st(tr('Account value', 'Valeur du compte'), fmtUsd(eq), `${chgHtml((eq / start - 1) * 100)} ${tr('since start', 'depuis le départ')}`) +
    st(tr('Available', 'Disponible'), fmtUsd(cash), tr('virtual cash', 'argent fictif')) +
    st(tr('Open trades', 'Trades en cours'), signed(openPnl()), tr(`${pos.length} open`, `${pos.length} ouvert${pos.length > 1 ? 's' : ''}`));
  const cl = checklistStatus();
  $('#pCheck').innerHTML =
    (cl.done < cl.total
      ? `${tr(`Today’s pre-trade checklist: ${cl.done} of ${cl.total}.`, `Check-list du jour : ${cl.done} sur ${cl.total}.`)} <a href="#/checklist">${tr('Complete it before trading', 'La remplir avant de trader')}</a>`
      : `<a href="#/checklist" class="up">${tr('✓ Today’s pre-trade checklist is complete.', '✓ La check-list du jour est complète.')}</a>`) + ` · <a href="#/risk">${tr('Risk calculator', 'Calculateur de risque')}</a>`;
}

function renderOpen() {
  const { pos } = account(),
    box = $('#pOpen'),
    { ts, err, pending } = priceStatus();
  $('#pTitle').textContent = tr(`My open trades (${pos.length})`, `Mes trades ouverts (${pos.length})`);
  $('#pTotal').innerHTML = pos.length ? signed(openPnl()) : '';
  $('#pNone').hidden = pos.length > 0;

  const ids = new Set(pos.map((p) => p.id));
  box.querySelectorAll('[data-pos]').forEach((el) => ids.has(el.dataset.pos) || el.remove());
  for (const p of pos) {
    let el = cardOf(p.id);
    if (!el) {
      el = h(`<article class="poscard" data-pos="${esc(p.id)}"><div class="pos-live"></div>
        <div class="flex pos-acts"><button class="btn sm" type="button" data-act="sell">${tr('Sell', 'Vendre')}</button><button class="btn ghost sm" type="button" data-act="edit">${tr('Stop / target', 'Stop / objectif')}</button></div>
        <div class="pos-form"></div></article>`);
      box.prepend(el);
    }
    $('.pos-live', el).innerHTML = liveHtml(p);
  }
  const replay = pending.length && pos.length ? `<p class="warn">${tr(`⚠ ${pending.map(esc).join(', ')}: the time you were away is not fully checked yet. New try every 34 seconds.`, `⚠ ${pending.map(esc).join(', ')} : la durée de votre absence n’est pas encore entièrement vérifiée. Nouvel essai toutes les 34 secondes.`)}</p>` : '';
  $('#pTickSrc').innerHTML = replay + (!pos.length
    ? ''
    : ts
    ? srcLine('binance', ts, tr('checked every 34 s', 'vérifié toutes les 34 s')) +
      (err ? `<p class="warn" role="alert">${tr(`⚠ Latest price check failed: ${esc(err)} Stops are not being checked until prices are back.`, `⚠ La dernière vérification des prix a échoué : ${esc(err)} Les stops ne sont pas vérifiés tant que les prix ne reviennent pas.`)}</p>` : '')
    : err
    ? errorBox(err)
    : skeleton('line', tr('Fetching prices…', 'Récupération des prix…')));
}

const cardOf = (id) => [...$('#pOpen').children].find((el) => el.dataset.pos === id);

function liveHtml(p) {
  const now = priceOf(p.sym),
    pl = isNum(now) ? pnlAt(p, now) : null;
  const vs = (v) => fmtPct((v / p.entry - 1) * 100, 1);
  return `<div class="flex pos-head"><h3><a href="#/chart?coin=${esc(p.sym)}">${coinIcon(p.sym)}${esc(p.sym)}</a></h3><span class="spacer"></span><span class="tnum">${pl == null ? '—' : `<b>${signed(pl)}</b> ${chgHtml((pl / p.cost) * 100, 1)}`}</span></div>
    ${track(p, now)}
    <div class="pos-lv"><span>${p.sl ? `${p.trail === VOTE ? tr('Sold if a day closes at', 'Vendu si le jour clôture à') : 'Stop'} <b class="down">${fmtPrice(p.sl)}</b> ${vs(p.sl)}` : `<span class="warn">⚠ ${tr('No stop-loss', 'Pas de stop-loss')}</span>`}</span><span>${p.tp ? `${tr('Target', 'Objectif')} <b class="up">${fmtPrice(p.tp)}</b> ${vs(p.tp)}` : p.trail === VOTE ? tr('BTC and ETH rule', 'Règle BTC et ETH') : p.trail ? tr(`Stop follows the rise (${p.trail})`, `Le stop suit la hausse (${tfShort(p.trail)})`) : tr('No target', 'Pas d’objectif')}</span></div>
    <p class="note">${tr('Bought', 'Acheté')} ${fmtUsd(p.cost)} ${tr('at', 'à')} ${fmtPrice(p.entry)} · ${tr('now', 'actuel')} <b>${isNum(now) ? fmtPrice(now) : '—'}</b> · ${ago(p.ts)}</p>`;
}

function track(p, now) {
  if (!p.sl || !p.tp || !isNum(now)) return '';
  const at = (v) => clamp(((v - p.sl) / (p.tp - p.sl)) * 100, 0, 100);
  return `<div class="pos-track" role="img" aria-label="${tr(`Price is ${fmtNum(at(now), 0)}% of the way from stop to target`, `Le prix est à ${fmtNum(at(now), 0)} % du chemin entre le stop et l’objectif`)}" style="--entry:${at(p.entry)}%"><i style="left:${at(now)}%"></i></div>`;
}

function openForm(id, act) {
  const p = account().pos.find((x) => x.id === id),
    el = cardOf(id);
  if (!p || !el) return;
  const box = $('.pos-form', el);
  const close = () => {
    box.innerHTML = '';
    $(`[data-act="${act}"]`, el)?.focus();
  };
  const field = (name, label, v) => `<div><label for="${name}-${esc(id)}">${label}</label><input id="${name}-${esc(id)}" name="${name}" type="number" inputmode="decimal" min="0" step="any" value="${shownPrice(v)}"></div>`;
  const selling = act === 'sell',
    voting = p.trail === VOTE;
  box.innerHTML = `<form class="info" novalidate>${
    selling
      ? `<label for="ls-${esc(id)}">${tr('What did you learn from this trade? (optional)', 'Qu’avez-vous appris de ce trade ? (facultatif)')}</label><textarea id="ls-${esc(id)}" name="lesson" rows="2" placeholder="${tr('e.g. next time I will stick to the plan', 'ex. la prochaine fois je m’en tiendrai au plan')}"></textarea>`
      : `<div class="row">${field('sl', tr('Stop-loss price', 'Prix du stop-loss'), p.sl)}${field('tp', tr('Take-profit price', 'Prix du take-profit'), p.tp)}</div><p class="hint">${tr('Leave empty for none.', 'Laissez vide pour ne pas en mettre.')}</p><label class="tk-trail"><input type="checkbox" name="trail"${p.trail ? ' checked' : ''}> ${voting ? tr('The BTC and ETH rule decides the exit', 'La règle BTC et ETH décide de la sortie') : `${tr('The stop follows the rise', 'Le stop suit la hausse')} (${tfShort(p.trail || '1d')})`}</label>`
  }<div class="flex"><button class="btn sm" type="submit">${selling ? tr('Sell at market price', 'Vendre au prix du marché') : tr('Save', 'Enregistrer')}</button><button class="btn ghost sm" type="button">${tr('Cancel', 'Annuler')}</button></div><p class="note" role="status"></p></form>`;
  const form = $('form', box),
    submit = $('[type="submit"]', form),
    msg = $('[role="status"]', form);
  const { sl, tp, trail } = form.elements;
  const lockStop = () => {
    sl.disabled = voting && trail.checked;
    if (sl.disabled) sl.value = shownPrice(p.sl);
    trail.disabled = !(parseFloat(sl.value) > 0);
  };
  if (!selling) {
    lockStop();
    trail.addEventListener('change', lockStop);
    sl.addEventListener('input', lockStop);
  }
  const shownStop = sl?.value,
    shownTarget = tp?.value;
  const typed = (input) => toUsd(parseFloat(input.value) || 0);
  (selling ? submit : $('input:not(:disabled)', form)).focus();
  $('[type="button"]', form).onclick = close;
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    submit.disabled = true;
    msg.className = 'note';
    msg.textContent = tr('Getting a fresh price…', 'Récupération d’un prix frais…');
    try {
      if (selling) {
        const t = await sell(id, form.elements.lesson.value.trim());
        if (t) toast(tr(`Sold ${t.sym} at ${usd(t.exit)}: ${fmtUsd(t.pnl)}.`, `${t.sym} vendu à ${usd(t.exit)} : ${fmtUsd(t.pnl)}.`));
        $('#pTitle').closest('summary').focus({ preventScroll: true });
      } else {
        await setLevels(id, sl.value === shownStop ? undefined : typed(sl), tp.value === shownTarget ? p.tp : typed(tp), trail.checked && !trail.disabled ? p.trail || '1d' : '');
        close();
        toast(tr('Stop and target updated.', 'Stop et objectif mis à jour.'));
      }
    } catch (err) {
      msg.className = 'down';
      msg.textContent = err.message;
      submit.disabled = false;
    }
  });
}

export function showTrade(sym, act = '') {
  const p = openOn(sym).pop();
  if (!p) return;
  $('#pPanel').open = true;
  cardOf(p.id).scrollIntoView({ block: 'center' });
  if (act) openForm(p.id, act);
  else $('[data-act]', cardOf(p.id)).focus({ preventScroll: true });
}

export function heldHtml(sym, dir) {
  const list = openOn(sym);
  if (!list.length) return '';
  return `<span>${tr(`You hold ${list.length} test trade${list.length > 1 ? 's' : ''}:`, `Vous avez ${list.length} test trade${list.length > 1 ? 's' : ''} :`)} <b>${signed(openPnl(list))}</b></span>
    <button class="btn ${dir < 0 ? 'danger' : 'ghost'} sm" type="button" data-go="signals" data-p-mine="${esc(sym)}" data-p-act="${dir < 0 ? 'sell' : ''}">${dir < 0 ? tr('Sell my trade', 'Vendre mon trade') : tr('See it', 'Le voir')}</button>`;
}

function renderJournal() {
  const { hist } = account();
  const wins = hist.filter((x) => x.pnl > 0),
    losses = hist.filter((x) => x.pnl <= 0);
  const sum = (a) => a.reduce((s, x) => s + x.pnl, 0);
  const mean = (a) => (a.length ? fmtUsd(sum(a) / a.length) : '—');
  const lost = Math.abs(sum(losses));
  const st = (k, v, w = '') => `<div class="stat"><span class="k">${k}</span><span class="v">${v}</span><span class="w">${w}</span></div>`;
  $('#pResults').innerHTML =
    st(tr('Closed profit / loss', 'Gain / perte réalisé'), signed(sum(hist)), tr(`${hist.length} closed trade${hist.length === 1 ? '' : 's'}`, `${hist.length} trade${hist.length > 1 ? 's' : ''} clôturé${hist.length > 1 ? 's' : ''}`)) +
    st(tr('Win rate', 'Taux de réussite'), hist.length ? fmtPct((wins.length / hist.length) * 100, 0, false) : '—', hist.length ? tr(`${wins.length} won, ${losses.length} lost`, `${wins.length} gagné${wins.length > 1 ? 's' : ''}, ${losses.length} perdu${losses.length > 1 ? 's' : ''}`) : '') +
    st(tr('Average win / loss', 'Gain / perte moyen'), hist.length ? `<small>${mean(wins)} / ${mean(losses)}</small>` : '—', lost ? tr(`profit factor ${fmtNum(sum(wins) / lost, 2)}`, `facteur de profit ${fmtNum(sum(wins) / lost, 2)}`) : '');

  $('#pCsv').dataset.hint = hist.length ? `${fmtDate(hist[hist.length - 1].ts)} → ${fmtDate(hist[0].ts)}` : tr('No closed trades yet', 'Aucun trade clôturé pour l’instant');
  $('#pJson').dataset.hint = tr(`Account on ${fmtDate(Date.now())}`, `Compte au ${fmtDate(Date.now())}`);
  $('#pHist').innerHTML = hist.length
    ? hist
        .slice(0, 144)
        .map(
          (x) => `<tr><td><span class="coin">${coinIcon(x.sym)}${esc(x.sym)}</span></td><td>${fmtDateTime(x.ts)}</td><td>${fmtPrice(x.entry)} → ${fmtPrice(x.exit)}</td><td>${signed(x.pnl)}${
            isNum(x.pct) ? `<div>${chgHtml(x.pct)}</div>` : ''
          }</td><td>${esc(lbl(x.why))}</td><td>${esc(x.emotion ? lbl(x.emotion) : '—')}</td><td class="wrap">${esc(x.note || '—')}</td><td class="wrap">${esc(x.lesson || '—')}</td></tr>`
        )
        .join('')
    : `<tr><td colspan="8">${tr('No closed trades yet.', 'Aucun trade clôturé pour l’instant.')}</td></tr>`;
  insights(hist);
  equityChart(account());
}

function insights(hist) {
  const el = $('#pInsights');
  if (hist.length < 3) {
    el.innerHTML = `<p class="note">${tr('After 3 closed trades, this area will show patterns from your journal (for example: how trades opened on FOMO performed).', 'Après 3 trades clôturés, cette zone montrera les tendances de votre journal (par exemple : comment se sont terminés les trades ouverts sous le coup du FOMO).')}</p>`;
    return;
  }
  const by = {};
  for (const x of hist) (by[x.emotion || 'Not recorded'] ||= []).push(x);
  const noStop = hist.filter((x) => !x.sl).length;
  const rows = Object.entries(by)
    .map(([k, a]) => {
      const won = fmtPct((a.filter((x) => x.pnl > 0).length / a.length) * 100, 0, false),
        tot = fmtUsd(a.reduce((s, x) => s + x.pnl, 0));
      return `<li><b>${esc(lbl(k))}</b>${tr(`: ${a.length} trade${a.length > 1 ? 's' : ''}, ${won} won, total ${tot}`, ` : ${a.length} trade${a.length > 1 ? 's' : ''}, ${won} gagnés, total ${tot}`)}</li>`;
    })
    .join('');
  const holds = hist.filter((x) => x.opened).map((x) => x.ts - x.opened);
  const avgHold = holds.length ? holds.reduce((s, x) => s + x, 0) / holds.length : null;
  const holdTxt = avgHold ? (avgHold < 36e5 ? fmtNum(avgHold / 6e4, 0) + ' min' : avgHold < 864e5 ? fmtNum(avgHold / 36e5, 1) + tr(' hours', ' heures') : fmtNum(avgHold / 864e5, 1) + tr(' days', ' jours')) : '';
  el.innerHTML = `<div class="info"><b>${tr('What your journal says', 'Ce que dit votre journal')}</b><ul>${rows}${
    noStop ? `<li class="warn">${tr(`${noStop} trade${noStop > 1 ? 's were' : ' was'} opened without a stop-loss.`, `${noStop} trade${noStop > 1 ? 's ont été ouverts' : ' a été ouvert'} sans stop-loss.`)}</li>` : ''
  }${avgHold ? `<li>${tr(`Average holding time: ${holdTxt}.`, `Durée moyenne de détention : ${holdTxt}.`)}</li>` : ''}</ul></div>`;
}

function equityChart({ hist, start }) {
  const el = $('#pEq');
  if (!hist.length) {
    eqChart?.remove();
    eqChart = null;
    el.style.display = 'none';
    $('#pEqNote').textContent = tr('Close your first trade to see your account value over time.', 'Clôturez votre premier trade pour voir l’évolution de la valeur de votre compte.');
    return;
  }
  el.style.display = '';
  const list = hist.slice().reverse();
  let eq = start,
    lastT = Math.floor((list[0].opened || list[0].ts) / 1000) - 1;
  const data = [{ time: lastT, value: toShown(eq) }];
  for (const x of list) {
    eq += x.pnl;
    lastT = Math.max(Math.floor(x.ts / 1000), lastT + 1);
    data.push({ time: lastT, value: toShown(eq) });
  }
  if (!eqChart) {
    eqChart = makeChart(el, { timeScale: { timeVisible: true } });
    eqChart._s = eqChart.addSeries(LWC.BaselineSeries, {
      topLineColor: COLORS.up,
      topFillColor1: 'rgba(55, 233, 144, 0.21)',
      topFillColor2: 'rgba(55, 233, 144, 0.02)',
      bottomLineColor: COLORS.down,
      bottomFillColor1: 'rgba(233, 89, 89, 0.02)',
      bottomFillColor2: 'rgba(233, 89, 89, 0.21)',
      lineWidth: 2,
      priceLineVisible: false,
      priceFormat: { type: 'price', precision: currency.decimals, minMove: 1 / 10 ** currency.decimals },
    });
  }
  eqChart._s.applyOptions({ baseValue: { type: 'price', price: toShown(start) } });
  eqChart._s.setData(data);
  eqChart.timeScale().fitContent();
  $('#pEqNote').textContent = tr(`Green above your starting balance (${fmtUsd(start, 0)}), red below. Open trades are not included.`, `Vert au-dessus de votre solde de départ (${fmtUsd(start, 0)}), rouge en dessous. Les trades ouverts ne sont pas inclus.`);
}

function resetForm() {
  const el = $('#pResetForm');
  el.innerHTML = `<div class="err"><p>${tr('<strong>Reset the practice account?</strong> All open trades and history will be deleted. Export a backup first if you want to keep the journal.', '<strong>Réinitialiser le compte d’entraînement ?</strong> Tous les trades ouverts et tout l’historique seront supprimés. Exportez d’abord une sauvegarde si vous voulez garder le journal.')}</p>
    <div class="row"><div><label for="pStart">${tr(`Starting virtual balance (${currency.symbol})`, `Solde fictif de départ (${currency.symbol})`)}</label><input id="pStart" type="number" min="1" step="any" value="${roundShown(10000)}"></div></div>
    <div class="flex"><button class="btn danger" type="button" id="pDoReset">${tr('Delete everything and restart', 'Tout supprimer et recommencer')}</button><button class="btn ghost" type="button" id="pNoReset">${tr('Cancel', 'Annuler')}</button></div></div>`;
  $('#pNoReset').onclick = () => (el.innerHTML = '');
  $('#pDoReset').onclick = () => {
    const v = toUsd(parseFloat($('#pStart').value));
    if (!(v > 0)) return;
    resetAccount(v);
    el.innerHTML = '';
    toast(tr('Practice account reset to ', 'Compte d’entraînement réinitialisé à ') + fmtUsd(v));
  };
}

async function importJson(e) {
  const f = e.target.files[0];
  if (!f) return;
  try {
    restoreAccount(await f.text());
    toast(tr('Backup restored.', 'Sauvegarde restaurée.'));
  } catch (err) {
    toast(tr('Could not restore: ', 'Restauration impossible : ') + err.message);
  }
  e.target.value = '';
}

function exportCsv() {
  const head = ['coin', 'opened', 'closed', 'entry', 'exit', 'cost_usd', 'pnl_usd', 'pnl_pct', 'closed_by', 'stop', 'target', 'feeling', 'idea_source', 'checklist', 'why', 'lesson'];
  const q = (s) => `"${String(s ?? '').replace(/"/g, '""')}"`;
  const rows = account().hist.map((x) =>
    [x.sym, x.opened ? new Date(x.opened).toISOString() : '', new Date(x.ts).toISOString(), x.entry, x.exit, x.cost?.toFixed(2), x.pnl.toFixed(2), isNum(x.pct) ? x.pct.toFixed(2) : '', x.why, x.sl || '', x.tp || '', x.emotion, x.source, x.checklist, x.note, x.lesson]
      .map(q)
      .join(',')
  );
  downloadFile(`cryptolytics-journal-${todayKey()}.csv`, [head.join(','), ...rows].join('\n'), 'text/csv');
}
