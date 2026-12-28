import { $, esc, fmtShown, fmtUsd, fmtNum, fmtPct, fmtDate, fmtDateTime, chgHtml, usd, isNum } from '../util.js';
import { getKlinesRange, srcLine, pastRateNote, errorBox } from '../data.js';
import { currency, roundShown, toShown, toUsd } from '../currency.js';
import { explain, explainText, term } from '../ui.js';
import { focus, onFocus } from '../focus.js';
import { LWC, makeChart, COLORS, toSec } from '../chartkit.js';
import { tr, tfShort } from '../i18n.js';
import { skeleton } from '../skeleton.js';

const FEE = 0.001;
let root, chart = null;

const dstr = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

const FREQ = { 7: tr('every week', 'chaque semaine'), 14: tr('every 2 weeks', 'toutes les 2 semaines'), 21: tr('every 3 weeks', 'toutes les 3 semaines'), 35: tr('every 5 weeks', 'toutes les 5 semaines') };

export const whatif = {
  init(sec) {
    root = sec;
    const now = new Date(),
      start = new Date(Date.now() - 89 * 864e5);
    $('.body', root).innerHTML = `
      <div class="card">
        <p class="sub">${tr(
          'Pick a past date and an amount. The simulator replays what really happened using Binance’s historical candles. It is a learning tool: the past does not repeat exactly.',
          'Choisissez une date passée et un montant. Le simulateur rejoue ce qui s’est réellement passé avec les bougies historiques de Binance. C’est un outil d’apprentissage : le passé ne se répète jamais exactement.'
        )}</p>
        <fieldset><legend class="lbl">${tr('What do you want to test?', 'Que voulez-vous tester ?')}</legend>
          <div class="seg" role="radiogroup"><label><input type="radio" name="wMode" value="one" checked><span>${tr('One trade', 'Un seul trade')}</span></label><label><input type="radio" name="wMode" value="dca"><span>${tr(
      'Regular buying (DCA)',
      'Achats réguliers (DCA)'
    )}</span></label></div></fieldset>
        <div class="row">
          <div><label for="wStart">${tr('Buy on (start date)', 'Acheter le (date de début)')}</label><input id="wStart" type="date" value="${dstr(start)}" max="${dstr(now)}" min="2017-08-17"></div>
          <div><label for="wEnd">${tr('Look at it on (end date)', 'Regarder le résultat le (date de fin)')}</label><input id="wEnd" type="date" value="${dstr(now)}" max="${dstr(now)}" min="2017-08-17"></div>
        </div>
        <div class="row" id="wOne">
          <div><label for="wAmt">${tr(`Amount invested (${currency.symbol})`, `Montant investi (${currency.symbol})`)}</label><input id="wAmt" type="number" inputmode="decimal" min="1" step="any" value="${roundShown(1000)}"></div>
          <div><label for="wSl">${tr('Stop-loss (% below entry)', 'Stop-loss (% sous l’entrée)')}</label><input id="wSl" type="number" inputmode="decimal" min="0" max="99" step="0.5" placeholder="${tr('none', 'aucun')}" aria-describedby="wSl-h"><div class="hint" id="wSl-h">${tr(
      'Optional, e.g. 8',
      'Facultatif, par ex. 8'
    )}</div></div>
          <div><label for="wTp">${tr('Take-profit (% above entry)', 'Take-profit (% au-dessus de l’entrée)')}</label><input id="wTp" type="number" inputmode="decimal" min="0" step="0.5" placeholder="${tr('none', 'aucun')}" aria-describedby="wTp-h"><div class="hint" id="wTp-h">${tr(
      'Optional, e.g. 21',
      'Facultatif, par ex. 21'
    )}</div></div>
        </div>
        <div class="row" id="wDca" hidden>
          <div><label for="wEach">${tr(`Amount per buy (${currency.symbol})`, `Montant par achat (${currency.symbol})`)}</label><input id="wEach" type="number" inputmode="decimal" min="1" step="any" value="${roundShown(50)}"></div>
          <div><label for="wFreq">${tr('How often', 'Fréquence')}</label><select id="wFreq"><option value="7">${tr('Every week', 'Chaque semaine')}</option><option value="14">${tr('Every 2 weeks', 'Toutes les 2 semaines')}</option><option value="21">${tr('Every 3 weeks', 'Toutes les 3 semaines')}</option><option value="35">${tr('Every 5 weeks', 'Toutes les 5 semaines')}</option></select></div>
        </div>
        <div class="flex"><button class="btn" type="button" id="wGo"></button>
          <span class="note">${tr('Presets:', 'Raccourcis :')}</span>
          <button type="button" class="chip" data-preset="365">${tr('1 year ago', 'Il y a 1 an')}</button><button type="button" class="chip" data-preset="30">${tr('1 month ago', 'Il y a 1 mois')}</button><button type="button" class="chip" data-preset="7">${tr(
      '1 week ago',
      'Il y a 1 semaine'
    )}</button></div>
      </div>
      <div id="wOut" aria-live="polite"></div>
      <div class="card"><h2>${tr('How the simulation works', 'Comment fonctionne la simulation')}</h2><ul>
        <li>${tr(
          `Entry is the <b>opening price of the first candle</b> on or after your start date. A ${fmtNum(FEE * 100, 1)}% fee is charged on every buy and sell.`,
          `L’entrée se fait au <b>prix d’ouverture de la première bougie</b> à partir de votre date de début. ${fmtNum(FEE * 100, 1)} % de frais sont comptés à chaque achat et vente.`
        )}</li>
        <li>${tr(
          'Candle size is chosen automatically: 15-minute candles for up to 3 days, 1-hour up to 34 days, 4-hour up to 144 days, daily beyond.',
          'La taille des bougies est choisie automatiquement : 15 minutes jusqu’à 3 jours, 1 heure jusqu’à 34 jours, 4 heures jusqu’à 144 jours, journalières au-delà.'
        )}</li>
        <li>${tr(
          'A stop-loss sells when a candle’s low touches it (or at the open if price gapped below). Same for the take-profit with the high. If both are touched in one candle, the stop is assumed first (cautious).',
          'Un stop-loss vend quand le plus bas d’une bougie le touche (ou à l’ouverture si le prix a ouvert en dessous). Même principe pour le take-profit avec le plus haut. Si les deux sont touchés dans la même bougie, on suppose le stop en premier (prudent).'
        )}</li>
        <li>${tr(`Real fills can be worse because of ${term('slippage', 'slippage')}. Taxes are not included.`, `Les exécutions réelles peuvent être moins bonnes à cause du ${term('slippage', 'glissement')}. Les impôts ne sont pas inclus.`)}</li>
      </ul>${explain('whatif')}</div>`;
    root.querySelectorAll('input[name=wMode]').forEach((r) =>
      r.addEventListener('change', () => {
        const dca = mode() === 'dca';
        $('#wOne').hidden = dca;
        $('#wDca').hidden = !dca;
      })
    );
    root.querySelectorAll('[data-preset]').forEach((b) =>
      b.addEventListener('click', () => {
        $('#wStart').value = dstr(new Date(Date.now() - +b.dataset.preset * 864e5));
        $('#wEnd').value = dstr(new Date());
        run();
      })
    );
    $('#wGo').onclick = run;
    onFocus(follow);
    follow();
    root.addEventListener('click', (e) => e.target.id === 'wRetry' && run());
  },
};

let shown = '';
function follow() {
  const { coin } = focus();
  if (coin === shown) return;
  shown = coin;
  $('#wGo').textContent = tr(`Replay on ${coin}`, `Rejouer sur ${coin}`);
  $('#wOut').innerHTML = '';
}

const mode = () => root.querySelector('input[name=wMode]:checked').value;
const warnCard = (m) => `<div class="card"><p class="warn">${m}</p></div>`;

function pickInterval(span) {
  if (span <= 3 * 864e5) return '15m';
  if (span <= 34 * 864e5) return '1h';
  if (span <= 144 * 864e5) return '4h';
  return '1d';
}

async function run() {
  const out = $('#wOut');
  const { coin } = focus();
  const start = new Date($('#wStart').value + 'T00:00:00').getTime();
  let end = new Date($('#wEnd').value + 'T23:59:59').getTime();
  end = Math.min(end, Date.now());
  if (!isNum(start) || !isNum(end) || end <= start) return (out.innerHTML = warnCard(tr('The end date must be after the start date.', 'La date de fin doit être après la date de début.')));
  if (Date.now() - start < 2 * 36e5) return (out.innerHTML = warnCard(tr('Pick a start date in the past.', 'Choisissez une date de début dans le passé.')));
  const iv = pickInterval(end - start);
  out.innerHTML = `<div class="card"><div class="loading">${tr('Downloading real price history…', 'Téléchargement de l’historique réel des prix…')}</div>${skeleton('tall line short graph')}</div>`;
  $('#wGo').disabled = true;
  try {
    const k = await getKlinesRange(coin, iv, start, end, 8);
    if (coin !== focus().coin) return;
    if (!k.length) throw new Error(tr(`Binance has no ${coin}/USDT candles in that period. The coin may not have been listed yet.`, `Binance n’a aucune bougie ${coin}/USDT sur cette période. La crypto n’était peut-être pas encore cotée.`));
    const fetched = Date.now();
    const lateStart = k[0].t - start > 2 * 864e5;
    if (mode() === 'dca') renderDca(coin, iv, k, start, end, fetched, lateStart);
    else renderOne(coin, iv, k, start, end, fetched, lateStart);
  } catch (e) {
    out.innerHTML = `<div class="card">${errorBox(e.code === 400 ? tr(`${coin} is not traded against USDT on Binance.`, `${coin} n’est pas échangé contre l’USDT sur Binance.`) : e.message, 'wRetry')}</div>`;
  } finally {
    $('#wGo').disabled = false;
  }
}

function simulate(k, amt, slPct, tpPct) {
  const entry = k[0].o;
  const qty = (amt * (1 - FEE)) / entry;
  const sl = slPct > 0 ? entry * (1 - slPct / 100) : null,
    tp = tpPct > 0 ? entry * (1 + tpPct / 100) : null;
  let exit = null,
    peak = amt,
    maxDD = 0,
    worst = { v: Infinity },
    best = { v: -Infinity };
  const path = [];
  for (let i = 0; i < k.length; i++) {
    const x = k[i];
    if (exit == null) {
      let px = null,
        why = '',
        kind = '';
      if (sl && x.o <= sl) (px = x.o), (kind = 'stop'), (why = tr('stop-loss (price gapped below it)', 'stop-loss (le prix a ouvert en dessous)'));
      else if (sl && x.l <= sl) (px = sl), (kind = 'stop'), (why = tr('stop-loss', 'stop-loss'));
      else if (tp && x.o >= tp) (px = x.o), (kind = 'target'), (why = tr('take-profit (price gapped above it)', 'take-profit (le prix a ouvert au-dessus)'));
      else if (tp && x.h >= tp) (px = tp), (kind = 'target'), (why = tr('take-profit', 'take-profit'));
      if (px != null) exit = { i, px, why, kind, t: x.t, value: qty * px * (1 - FEE) };
    }
    const lowV = qty * x.l,
      highV = qty * x.h;
    if (exit == null || exit.i === i) {
      if (lowV < worst.v) worst = { v: lowV, t: x.t, p: x.l };
      if (highV > best.v) best = { v: highV, t: x.t, p: x.h };
      peak = Math.max(peak, highV);
      maxDD = Math.max(maxDD, (peak - lowV) / peak);
    }
    path.push({ time: toSec(x.t), value: exit && exit.i < i ? exit.value : qty * x.c });
  }
  const lastK = k[k.length - 1];
  const final = exit ? exit.value : qty * lastK.c * (1 - FEE);
  return { entry, qty, sl, tp, exit, final, pnl: final - amt, pct: ((final - amt) / amt) * 100, worst, best, maxDD, path, endPrice: lastK.c };
}

function renderOne(coin, iv, k, start, end, fetched, lateStart) {
  const amt = toUsd(parseFloat($('#wAmt').value) || roundShown(1000));
  const slPct = parseFloat($('#wSl').value) || 0,
    tpPct = parseFloat($('#wTp').value) || 0;
  const hold = simulate(k, amt, 0, 0);
  const rules = slPct || tpPct ? simulate(k, amt, slPct, tpPct) : null;
  const main = rules || hold;
  const lastK = k[k.length - 1];
  const endLive = !lastK.closed;
  const worstPct = ((hold.worst.v - amt) / amt) * 100;
  const days = Math.max(1, Math.round((lastK.t - k[0].t) / 864e5));
  const c = esc(coin);
  const cls = (n) => (n >= 0 ? 'up' : 'down');

  const story = [];
  story.push(
    tr(
      `If you had bought <b>${fmtUsd(amt, 0)}</b> of ${c} on <b>${fmtDateTime(k[0].t)}</b> at <b>${usd(hold.entry)}</b> and simply held it, it would be worth <b class="${cls(hold.pnl)}">${fmtUsd(hold.final)}</b> ${endLive ? 'now' : 'on ' + fmtDate(lastK.ct)} (${chgHtml(hold.pct, 1)}, after fees).`,
      `Si vous aviez acheté <b>${fmtUsd(amt, 0)}</b> de ${c} le <b>${fmtDateTime(k[0].t)}</b> à <b>${usd(hold.entry)}</b> et simplement gardé, cela vaudrait <b class="${cls(hold.pnl)}">${fmtUsd(hold.final)}</b> ${endLive ? 'aujourd’hui' : 'le ' + fmtDate(lastK.ct)} (${chgHtml(hold.pct, 1)}, après frais).`
    )
  );
  if (worstPct < -1)
    story.push(
      tr(
        `At its worst moment (${fmtDate(hold.worst.t)}, price ${usd(hold.worst.p)}), your ${fmtUsd(amt, 0)} would have been worth only <b class="down">${fmtUsd(hold.worst.v)}</b> (${fmtPct(worstPct, 1)}). <b>Would you really have held through that?</b>`,
        `Au pire moment (${fmtDate(hold.worst.t)}, prix ${usd(hold.worst.p)}), vos ${fmtUsd(amt, 0)} n’auraient valu que <b class="down">${fmtUsd(hold.worst.v)}</b> (${fmtPct(worstPct, 1)}). <b>Auriez-vous vraiment tenu bon ?</b>`
      )
    );
  const bestPct = chgHtml(((hold.best.v - amt) / amt) * 100, 1);
  story.push(tr(`The best moment was ${fmtDate(hold.best.t)}, when it was worth ${fmtUsd(hold.best.v)} (${bestPct}).`, `Le meilleur moment a été le ${fmtDate(hold.best.t)}, quand cela valait ${fmtUsd(hold.best.v)} (${bestPct}).`));
  if (rules) {
    const both = slPct && tpPct;
    const planEn = `${slPct ? `stop-loss at −${slPct}%` : ''}${both ? ' and ' : ''}${tpPct ? `take-profit at +${tpPct}%` : ''}`;
    const planFr = `${slPct ? `stop-loss à −${fmtNum(slPct, 1)} %` : ''}${both ? ' et ' : ''}${tpPct ? `take-profit à +${fmtNum(tpPct, 1)} %` : ''}`;
    story.push(
      rules.exit
        ? tr(
            `With your ${planEn}, the trade would have closed by <b>${rules.exit.why}</b> on ${fmtDateTime(rules.exit.t)} at ${usd(rules.exit.px)}, leaving <b class="${cls(rules.pnl)}">${fmtUsd(rules.final)}</b> (${chgHtml(rules.pct, 1)}).`,
            `Avec votre ${planFr}, le trade se serait clôturé par <b>${rules.exit.why}</b> le ${fmtDateTime(rules.exit.t)} à ${usd(rules.exit.px)}, laissant <b class="${cls(rules.pnl)}">${fmtUsd(rules.final)}</b> (${chgHtml(rules.pct, 1)}).`
          )
        : tr(`Your ${planEn} would never have been touched, so the result is the same as holding.`, `Votre ${planFr} n’aurait jamais été touché : le résultat est le même que si vous aviez gardé.`)
    );
    if (rules.exit) {
      const diff = rules.final - hold.final;
      story.push(
        diff >= 0
          ? tr(`Here the plan did <b class="up">${fmtUsd(diff)}</b> better than just holding.`, `Ici, le plan a fait <b class="up">${fmtUsd(diff)}</b> de mieux que de simplement garder.`)
          : tr(
              `Here just holding would have done <b>${fmtUsd(-diff)}</b> better. That happens: stops protect you from disasters, and sometimes they sell before a recovery.`,
              `Ici, simplement garder aurait rapporté <b>${fmtUsd(-diff)}</b> de plus. Cela arrive : les stops vous protègent des catastrophes, et parfois ils vendent juste avant une remontée.`
            )
      );
    }
  }

  $('#wOut').innerHTML = `
    <div class="card"><h2>${tr('Result', 'Résultat')}</h2>
      ${
        lateStart
          ? `<p class="warn">${tr(
              `Note: Binance’s history for ${c}/USDT starts on ${fmtDate(k[0].t)}, later than your start date, so the simulation starts there.`,
              `Remarque : l’historique Binance de ${c}/USDT commence le ${fmtDate(k[0].t)}, après votre date de début ; la simulation commence donc là.`
            )}</p>`
          : ''
      }
      <div class="grid stats">
        <div class="stat plain"><span class="k">${tr('Invested', 'Investi')}</span><span class="v">${fmtUsd(amt, 0)}</span><span class="w">${tr('at', 'à')} ${usd(hold.entry)}</span></div>
        <div class="stat plain"><span class="k">${rules ? tr('With your stop/target', 'Avec votre stop/objectif') : tr('Value at the end', 'Valeur à la fin')}</span><span class="v ${cls(main.pnl)}">${fmtUsd(main.final)}</span><span class="w">${chgHtml(
    main.pct,
    1
  )} · ${fmtUsd(main.pnl)}</span></div>
        ${rules ? `<div class="stat plain"><span class="k">${tr('If you had just held', 'Si vous aviez simplement gardé')}</span><span class="v ${cls(hold.pnl)}">${fmtUsd(hold.final)}</span><span class="w">${chgHtml(hold.pct, 1)}</span></div>` : ''}
        <div class="stat plain"><span class="k">${term('drawdown', tr('Deepest drop from a high', 'Plus forte baisse depuis un sommet'))}</span><span class="v down">${fmtPct(-hold.maxDD * 100, 1)}</span><span class="w">${tr('while holding', 'en gardant')}</span></div>
        <div class="stat plain"><span class="k">${tr('Time in the market', 'Durée sur le marché')}</span><span class="v">${tr(`${days} day${days > 1 ? 's' : ''}`, `${days} jour${days > 1 ? 's' : ''}`)}</span><span class="w">${tr(`${c} now ${usd(hold.endPrice)}`, `${c} actuellement à ${usd(hold.endPrice)}`)}</span></div>
      </div>
      <div class="info">${story.map((s) => `<p>${s}</p>`).join('')}</div>
      <div class="chartbox sm" id="wChart" role="img" aria-label="${tr(`Value of the ${c} position over time`, `Valeur de la position ${c} dans le temps`)}"></div>
      <div class="legend"><span><i style="border-color:${COLORS.ema20}"></i>${tr('Value if held', 'Valeur en gardant')}</span>${
        rules ? `<span><i class="dash" style="border-color:${COLORS.ema50}"></i>${tr('Value with your stop / target', 'Valeur avec votre stop / objectif')}</span>` : ''
      }<span><i class="dot" style="border-color:${COLORS.bb}"></i>${tr('Amount invested', 'Montant investi')}</span></div>
      ${srcLine('binance', fetched, tr(`${c}/USDT ${iv} candles · ${k.length} candles from ${fmtDate(k[0].t)} to ${fmtDate(lastK.t)}`, `bougies ${c}/USDT ${tfShort(iv)} · ${k.length} bougies du ${fmtDate(k[0].t)} au ${fmtDate(lastK.t)}`))}
      ${pastRateNote()}
      ${explainText(
        tr(
          `<p>The line shows what your position was worth at each moment. The gap between the line and the dotted “invested” line is your profit or loss. Seeing how deep the dips go is the most useful part: plans fail when people panic during the dips.</p>`,
          `<p>La ligne montre ce que valait votre position à chaque instant. L’écart entre cette ligne et la ligne pointillée « investi » est votre gain ou votre perte. Voir jusqu’où vont les creux est le plus utile : les plans échouent quand on panique pendant les baisses.</p>`
        ),
        tr('How to read this', 'Comment lire ceci')
      )}
      <p class="note">${tr('Past results do not predict future results. This uses one path that actually happened; the next one will be different.', 'Les résultats passés ne prédisent pas les résultats futurs. Ceci utilise un seul scénario réellement survenu ; le prochain sera différent.')}</p>
    </div>`;

  drawPath(hold.path, rules && rules.exit ? rules.path : null, amt, [
    { time: toSec(k[0].t), position: 'belowBar', color: COLORS.up, shape: 'arrowUp', text: tr('Buy', 'Achat') },
    ...(rules && rules.exit
      ? [{ time: toSec(rules.exit.t), position: 'aboveBar', color: rules.pnl >= 0 ? COLORS.up : COLORS.down, shape: 'arrowDown', text: rules.exit.kind === 'stop' ? tr('Stop', 'Stop') : tr('Target', 'Objectif') }]
      : []),
  ]);
}

function renderDca(coin, iv, k, start, end, fetched, lateStart) {
  const each = toUsd(parseFloat($('#wEach').value) || roundShown(50));
  const freqDays = +$('#wFreq').value;
  const freq = freqDays * 864e5;
  let qty = 0,
    invested = 0,
    buys = 0,
    next = k[0].t;
  const path = [],
    inv = [];
  for (const x of k) {
    if (x.t >= next) {
      qty += (each * (1 - FEE)) / x.o;
      invested += each;
      buys++;
      next += freq;
      while (next <= x.t) next += freq;
    }
    path.push({ time: toSec(x.t), value: qty * x.c });
    inv.push({ time: toSec(x.t), value: invested });
  }
  const lastK = k[k.length - 1];
  const final = qty * lastK.c * (1 - FEE);
  const avgPrice = (invested * (1 - FEE)) / qty;
  const lumpQty = (invested * (1 - FEE)) / k[0].o;
  const lump = lumpQty * lastK.c * (1 - FEE);
  let worst = { gap: 0 };
  for (let i = 0; i < path.length; i++) {
    const g = (path[i].value - inv[i].value) / inv[i].value;
    if (inv[i].value && g < worst.gap) worst = { gap: g, t: k[i].t };
  }
  const c = esc(coin);
  $('#wOut').innerHTML = `
    <div class="card"><h2>${tr(`Result: buying ${fmtUsd(each, 0)} of ${c} ${FREQ[freqDays]}`, `Résultat : acheter ${fmtUsd(each, 0)} de ${c} ${FREQ[freqDays]}`)}</h2>
      ${lateStart ? `<p class="warn">${tr(`Binance’s ${c}/USDT history starts on ${fmtDate(k[0].t)}, so the plan starts there.`, `L’historique Binance de ${c}/USDT commence le ${fmtDate(k[0].t)} ; le plan commence donc là.`)}</p>` : ''}
      <div class="grid stats">
        <div class="stat plain"><span class="k">${tr('Total invested', 'Total investi')}</span><span class="v">${fmtUsd(invested, 0)}</span><span class="w">${tr(`${buys} buys`, `${buys} achats`)}</span></div>
        <div class="stat plain"><span class="k">${tr('Value at the end', 'Valeur à la fin')}</span><span class="v ${final >= invested ? 'up' : 'down'}">${fmtUsd(final)}</span><span class="w">${chgHtml(((final - invested) / invested) * 100, 1)}</span></div>
        <div class="stat plain"><span class="k">${tr('Your average buy price', 'Votre prix d’achat moyen')}</span><span class="v">${usd(avgPrice)}</span><span class="w">${tr(`vs ${usd(lastK.c)} at the end`, `vs ${usd(lastK.c)} à la fin`)}</span></div>
        <div class="stat plain"><span class="k">${tr('Same total, all on day one', 'Même total, tout le premier jour')}</span><span class="v ${lump >= invested ? 'up' : 'down'}">${fmtUsd(lump)}</span><span class="w">${chgHtml(((lump - invested) / invested) * 100, 1)}</span></div>
      </div>
      <div class="info"><p>${
        final >= lump
          ? tr(
              `In this period, buying regularly did <b class="up">${fmtUsd(final - lump)}</b> better than putting everything in on day one, because you bought some coins at lower prices.`,
              `Sur cette période, acheter régulièrement a fait <b class="up">${fmtUsd(final - lump)}</b> de mieux que de tout investir le premier jour, car vous avez acheté une partie à des prix plus bas.`
            )
          : tr(
              `In this period, putting everything in on day one would have done <b>${fmtUsd(lump - final)}</b> better, because the price mostly rose after the start. DCA trades some upside for a smoother, less stressful ride.`,
              `Sur cette période, tout investir le premier jour aurait rapporté <b>${fmtUsd(lump - final)}</b> de plus, car le prix a surtout monté après le début. Le DCA sacrifie un peu de hausse pour un parcours plus régulier et moins stressant.`
            )
      }</p>${
        worst.t
          ? `<p>${tr(
              `The worst moment was ${fmtDate(worst.t)}, when the plan was ${fmtPct(worst.gap * 100, 1)} below what you had put in.`,
              `Le pire moment a été le ${fmtDate(worst.t)}, quand le plan était ${fmtPct(worst.gap * 100, 1)} en dessous de ce que vous aviez investi.`
            )}</p>`
          : ''
      }</div>
      <div class="chartbox sm" id="wChart" role="img" aria-label="${tr(`Value of regular ${c} purchases versus amount invested`, `Valeur des achats réguliers de ${c} comparée au montant investi`)}"></div>
      <div class="legend"><span><i style="border-color:${COLORS.ema20}"></i>${tr('Value of your coins', 'Valeur de vos cryptos')}</span><span><i class="dot" style="border-color:${COLORS.bb}"></i>${tr('Total invested so far', 'Total investi jusque-là')}</span></div>
      ${srcLine('binance', fetched, tr(`${c}/USDT ${iv} candles · ${k.length} candles`, `bougies ${c}/USDT ${tfShort(iv)} · ${k.length} bougies`))}
      ${pastRateNote()}
      ${explain('dca')}
      <p class="note">${tr('Past results do not predict future results.', 'Les résultats passés ne prédisent pas les résultats futurs.')}</p>
    </div>`;
  drawPath(path, null, inv, []);
}

function drawPath(path, alt, invested, markers) {
  if (chart) {
    chart.remove();
    chart = null;
  }
  chart = makeChart($('#wChart'), { timeScale: { timeVisible: true } });
  const money = { type: 'custom', formatter: (v) => fmtShown(v, v < 100 ? 2 : 0), minMove: 0.01 };
  const shown = (points) => points.map((p) => ({ time: p.time, value: toShown(p.value) }));
  const s = chart.addSeries(LWC.AreaSeries, { lineColor: COLORS.ema20, topColor: 'rgba(152, 135, 238, 0.34)', bottomColor: 'rgba(152, 135, 238, 0.02)', lineWidth: 2, priceFormat: money, priceLineVisible: false });
  s.setData(shown(path));
  if (alt) {
    const a = chart.addSeries(LWC.LineSeries, { color: COLORS.ema50, lineWidth: 2, lineStyle: LWC.LineStyle.Dashed, priceFormat: money, priceLineVisible: false });
    a.setData(shown(alt));
  }
  const inv = chart.addSeries(LWC.LineSeries, { color: COLORS.bb, lineWidth: 1, lineStyle: LWC.LineStyle.Dotted, priceFormat: money, priceLineVisible: false, lastValueVisible: false, crosshairMarkerVisible: false });
  inv.setData(shown(Array.isArray(invested) ? invested : path.map((p) => ({ time: p.time, value: invested }))));
  if (markers.length) LWC.createSeriesMarkers(s, markers);
  chart.timeScale().fitContent();
}
