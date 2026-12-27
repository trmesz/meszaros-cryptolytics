import { $, esc, fmtPrice, fmtShown, fmtUsd, usd, fmtNum, fmtPct, store, isNum } from '../util.js';
import { getPrice, srcLine } from '../data.js';
import { explain, coinField, normCoin, term } from '../ui.js';
import { equity, knownTrail } from '../account.js';
import { focus } from '../focus.js';
import { openTicket } from '../ticket.js';
import { VOTE, VOTE_MAX_SHARE } from '../engine.js';
import { currency, roundShown, shownAmount, shownPrice, toUsd } from '../currency.js';
import { tr } from '../i18n.js';

let root, trail = '';
const F = ['rBal', 'rPct', 'rEn', 'rSl', 'rTp', 'rFee'];
const MONEY = ['rBal', 'rEn', 'rSl', 'rTp'];

function savedBalance({ rBal, typed, currency: code }) {
  if (rBal == null) return roundShown(1000);
  return code === currency.code ? typed : shownAmount(rBal);
}

const field = (id, label, hint, attrs) =>
  `<div><label for="${id}">${label}</label><input id="${id}" type="number" inputmode="decimal" ${attrs} aria-describedby="${id}-h"><div class="hint" id="${id}-h">${hint}</div></div>`;

export const risk = {
  init(sec) {
    root = sec;
    const saved = store.get('risk', { rPct: 1, rFee: 0.1 });
    $('.body', root).innerHTML = `
      <div class="grid two wide-left">
        <div class="card">
          <h2>${tr('Plan the trade', 'Planifier le trade')}</h2>
          <p class="sub">${tr(
            'Spot trading, buying only, no leverage. Decide how much you could <b>lose</b> before deciding how much to buy.',
            'Achat au comptant uniquement, sans effet de levier. Décidez combien vous pourriez <b>perdre</b> avant de décider combien acheter.'
          )}</p>
          <div class="row">
            ${field('rBal', tr(`Account size (${currency.symbol})`, `Taille du compte (${currency.symbol})`), tr('All the money you have for trading.', 'Tout l’argent dont vous disposez pour trader.'), `min="0" step="any" value="${savedBalance(saved)}"`)}
            ${field('rPct', tr('Risk per trade (%)', 'Risque par trade (%)'), tr('The most you accept to lose. 1% is a common start.', 'Le maximum que vous acceptez de perdre. 1 % est un bon début.'), `min="0" max="100" step="0.1" value="${saved.rPct ?? 1}"`)}
          </div>
          <div class="row">
            ${coinField('rCoin', tr('Coin (optional)', 'Crypto (facultatif)'), '', tr('To fetch the live price.', 'Pour récupérer le prix en direct.'))}
            <div class="end"><button class="btn alt" type="button" id="rLive" style="width:100%">${tr('Use live price as entry', 'Utiliser le prix actuel comme entrée')}</button></div>
          </div>
          <div id="rLiveSrc"></div>
          <div class="row">
            ${field('rEn', tr('Entry price', 'Prix d’entrée'), tr('Where you plan to buy.', 'Là où vous prévoyez d’acheter.'), 'min="0" step="any"')}
            ${field('rSl', tr('Stop-loss price', 'Prix du stop-loss'), tr('Where you will sell if wrong. Must be below entry.', 'Là où vous vendrez si vous avez tort. Doit être sous l’entrée.'), 'min="0" step="any"')}
            ${field('rTp', tr('Take-profit price', 'Prix du take-profit'), tr('Optional. Where you will take the gain.', 'Facultatif. Là où vous prendrez le gain.'), 'min="0" step="any"')}
            ${field('rFee', tr('Fee per trade side (%)', 'Frais par opération (%)'), tr('Binance’s standard spot fee is about 0.1%.', 'Les frais standard de Binance au comptant sont d’environ 0,1 %.'), `min="0" step="0.01" value="${saved.rFee ?? 0.1}"`)}
          </div>
          <div class="flex"><button class="btn alt sm" type="button" id="rEx">${tr('Fill in an example', 'Remplir un exemple')}</button><button class="btn alt sm" type="button" id="rMine">${tr('Use my practice account size', 'Prendre la taille de mon compte fictif')}</button><button class="btn ghost sm" type="button" id="rClr">${tr('Clear prices', 'Effacer les prix')}</button></div>
        </div>
        <div class="card"><h2>${tr('Your plan on a price ladder', 'Votre plan sur une échelle de prix')}</h2><div id="rLadder"></div></div>
      </div>
      <div id="rOut" aria-live="polite"></div>
      <div class="card"><h2>${tr('The one rule that matters most', 'La règle qui compte le plus')}</h2>
        <p>${tr(
          'Professional traders are wrong often. They survive because each loss is <b>small and planned</b>. If you risk 1% per trade, ten losses in a row cost you about 10%. If you risk 10% per trade, the same streak costs about 65% of your account, and you would then need +186% just to get back to where you started.',
          'Les traders professionnels se trompent souvent. Ils survivent parce que chaque perte est <b>petite et prévue</b>. Si vous risquez 1 % par trade, dix pertes d’affilée vous coûtent environ 10 %. Si vous risquez 10 % par trade, la même série coûte environ 65 % de votre compte, et il vous faudrait ensuite +186 % juste pour revenir au point de départ.'
        )}</p>
        ${explain('riskpct')}
        ${explain('drawdown')}
      </div>`;
    F.forEach((id) => $('#' + id).addEventListener('input', calc));
    $('#rLive').onclick = live;
    $('#rMine').onclick = () => {
      $('#rBal').value = shownAmount(equity());
      calc();
    };
    const dropTrail = () => {
      trail = '';
      calc();
    };
    $('#rCoin').addEventListener('input', dropTrail);
    $('#rSl').addEventListener('input', () => trail === VOTE && dropTrail());
    $('#rEx').onclick = () => {
      trail = '';
      $('#rCoin').value = '';
      $('#rBal').value = 1000;
      $('#rPct').value = 1;
      $('#rEn').value = 100;
      $('#rSl').value = 95;
      $('#rTp').value = 112;
      calc();
    };
    $('#rClr').onclick = () => {
      ['rEn', 'rSl', 'rTp'].forEach((i) => ($('#' + i).value = ''));
      trail = '';
      calc();
    };
    root.addEventListener('click', (e) => {
      const b = e.target.closest('#rToPaper');
      if (!b) return;
      root.close();
      const { rSl, rTp } = vals();
      openTicket({ sym: normCoin($('#rCoin').value), sl: rSl, tp: rTp || 0, trail, amt: +b.dataset.amt });
    });
    calc();
  },
  show(p) {
    if (!$('#rCoin').value && !$('#rEn').value) $('#rCoin').value = focus().coin;
    if (p.coin) $('#rCoin').value = normCoin(p.coin);
    if (p.en || p.sl) {
      trail = knownTrail(p.trail);
      for (const [id, v] of [['#rEn', p.en], ['#rSl', p.sl], ['#rTp', p.tp]]) $(id).value = shownPrice(+v);
      history.replaceState(null, '', '#/risk');
      calc();
    }
  },
};

const typed = (id) => parseFloat($('#' + id).value);
const vals = () => Object.fromEntries(F.map((id) => [id, MONEY.includes(id) ? toUsd(typed(id)) : typed(id)]));

async function live() {
  const c = normCoin($('#rCoin').value);
  if (!c) {
    $('#rLiveSrc').innerHTML = `<p class="warn">${tr('Type a coin first, e.g. BTC.', 'Tapez d’abord une crypto, par ex. BTC.')}</p>`;
    $('#rCoin').focus();
    return;
  }
  $('#rLiveSrc').innerHTML = `<div class="loading">${tr('Fetching live price…', 'Récupération du prix en direct…')}</div>`;
  try {
    const p = await getPrice(c);
    $('#rEn').value = shownPrice(p.price);
    $('#rLiveSrc').innerHTML = srcLine('binance', p.ts, tr(`${esc(c)}/USDT last price ${usd(p.price)}`, `dernier prix ${esc(c)}/USDT ${usd(p.price)}`));
    calc();
  } catch (e) {
    $('#rLiveSrc').innerHTML = `<div class="err" role="alert"><p><strong>${tr('No live price.', 'Pas de prix en direct.')}</strong> ${esc(
      e.code === 400 ? tr(`${c} is not traded against USDT on Binance.`, `${c} n’est pas échangé contre l’USDT sur Binance.`) : e.message
    )}</p></div>`;
  }
}

export function sizeTrade({ bal, pct, en, sl, tp, fee }) {
  const f = (fee || 0) / 100;
  const riskAmt = (bal * pct) / 100;
  const lossPerUnit = en - sl + f * (en + sl);
  const qty = riskAmt / lossPerUnit;
  const cost = qty * en;
  const out = { riskAmt, qty, cost, stopPct: ((en - sl) / en) * 100, lossPerUnit };
  if (tp > en) {
    out.gain = qty * (tp - en - f * (en + tp));
    out.rr = out.gain / riskAmt;
    out.be = riskAmt / (riskAmt + out.gain);
    out.tpPct = ((tp - en) / en) * 100;
  }
  return out;
}

function calc() {
  const v = vals();
  store.set('risk', { rBal: v.rBal, typed: typed('rBal'), currency: currency.code, rPct: v.rPct, rFee: v.rFee });
  const bal = v.rBal,
    pct = v.rPct,
    en = v.rEn,
    sl = v.rSl,
    tp = v.rTp,
    fee = isNum(v.rFee) ? v.rFee : 0;
  const out = $('#rOut');
  const problems = [];
  if (!(bal > 0)) problems.push(tr('Enter your account size.', 'Indiquez la taille de votre compte.'));
  if (!(pct > 0)) problems.push(tr('Enter a risk % above 0.', 'Indiquez un risque en % supérieur à 0.'));
  if (!(en > 0)) problems.push(tr('Enter an entry price.', 'Indiquez un prix d’entrée.'));
  if (!(sl > 0)) problems.push(tr('Enter a stop-loss price.', 'Indiquez un prix de stop-loss.'));
  else if (en > 0 && sl >= en) problems.push(tr('The stop-loss must be below the entry (you are buying, so you exit if price falls).', 'Le stop-loss doit être sous l’entrée (vous achetez, donc vous sortez si le prix baisse).'));
  if (isNum(tp) && en > 0 && tp <= en) problems.push(tr('The take-profit should be above the entry.', 'Le take-profit doit être au-dessus de l’entrée.'));
  if (problems.length) {
    out.innerHTML = `<div class="card"><p class="note">${problems.map(esc).join(' ')}</p></div>`;
    ladder(null);
    return;
  }
  const r = sizeTrade({ bal, pct, en, sl, tp, fee });
  const W = [];
  if (pct > 2) W.push(tr('Risking more than 2% per trade makes losing streaks very painful. Most beginners should stay at 0.5–1%.', 'Risquer plus de 2 % par trade rend les séries de pertes très douloureuses. La plupart des débutants devraient rester entre 0,5 et 1 %.'));
  if (r.cost > bal)
    W.push(
      tr(
        `This position would cost ${fmtUsd(r.cost)}, more than your account. That would need leverage. Widen the stop or lower the risk % instead.`,
        `Cette position coûterait ${fmtUsd(r.cost)}, plus que votre compte. Il faudrait un effet de levier. Éloignez plutôt le stop ou baissez le risque en %.`
      )
    );
  else if (r.cost > bal * 0.5) W.push(tr('More than half your account in a single position is heavy concentration.', 'Plus de la moitié du compte sur une seule position, c’est une forte concentration.'));
  if (r.stopPct < 0.5) W.push(tr('A stop less than 0.5% away is very likely to be hit by normal price noise and fees.', 'Un stop à moins de 0,5 % sera très probablement touché par le bruit normal du prix et les frais.'));
  if (r.rr != null && r.rr < 1.5)
    W.push(
      tr(
        `The reward is only ${fmtNum(r.rr, 2)}× the risk. You would need to win more than ${fmtNum(r.be * 100, 0)}% of trades like this just to break even.`,
        `Le gain ne vaut que ${fmtNum(r.rr, 2)}× le risque. Il faudrait gagner plus de ${fmtNum(r.be * 100, 0)} % des trades de ce type juste pour être à l’équilibre.`
      )
    );
  if (r.rr == null && !trail) W.push(tr('No take-profit set. Decide in advance where you will take the gain: “I’ll see” usually turns into holding too long.', 'Pas de take-profit. Décidez à l’avance où vous prendrez le gain : « on verra » finit souvent en position gardée trop longtemps.'));

  const card = (k, v, w, exp) => `<div class="stat"><span class="k">${k}</span><span class="v">${v}</span>${w ? `<span class="w">${w}</span>` : ''}${exp}</div>`;
  const streak = [3, 5, 10].map((n) => ({ n, left: bal * (1 - pct / 100) ** n }));
  const most = trail === VOTE ? bal * VOTE_MAX_SHARE : bal,
    affordable = Math.min(r.cost, most);
  if (trail === VOTE && r.cost > most) W.push(tr(`The BTC and ETH rule puts at most ${VOTE_MAX_SHARE * 100}% of the account in one coin. The test trade will use ${fmtUsd(most)}.`, `La règle BTC et ETH met au plus ${VOTE_MAX_SHARE * 100} % du compte dans une crypto. Le test trade utilisera ${fmtUsd(most)}.`));
  const share = fmtPct((r.cost / bal) * 100, 0, false);
  out.innerHTML = `
    ${
      W.length
        ? `<div class="card" role="alert">${W.map((w) => `<p class="warn" style="margin:4px 0">⚠ ${esc(w)}</p>`).join('')}</div>`
        : `<div class="info goodbox">${tr('✓ This plan respects the basic risk rules.', '✓ Ce plan respecte les règles de risque de base.')}</div>`
    }
    <div class="grid stats">
      ${card(
        term('position', tr('Buy this many coins', 'Quantité à acheter')),
        fmtNum(r.qty, r.qty < 1 ? 6 : 4),
        tr(`costs about ${fmtUsd(r.cost)} (${share} of account)`, `coûte environ ${fmtUsd(r.cost)} (${share} du compte)`),
        explain(
          'position',
          tr(
            `Your risk budget is ${fmtUsd(r.riskAmt)}. Each coin loses about ${fmtUsd(r.lossPerUnit, 4)} (incl. fees) if the stop is hit, so ${fmtUsd(r.riskAmt)} ÷ ${fmtUsd(r.lossPerUnit, 4)} ≈ ${fmtNum(r.qty, 4)} coins.`,
            `Votre budget de risque est de ${fmtUsd(r.riskAmt)}. Chaque unité perd environ ${fmtUsd(r.lossPerUnit, 4)} (frais inclus) si le stop est touché, donc ${fmtUsd(r.riskAmt)} ÷ ${fmtUsd(r.lossPerUnit, 4)} ≈ ${fmtNum(r.qty, 4)} unités.`
          )
        )
      )}
      ${card(
        term('stoploss', tr('Maximum planned loss', 'Perte maximale prévue')),
        `<span class="down">${fmtUsd(r.riskAmt)}</span>`,
        tr(`${fmtPct(pct, 2, false)} of your account, fees included`, `${fmtPct(pct, 2, false)} de votre compte, frais inclus`),
        explain(
          'stoploss',
          tr(
            `Stop is ${fmtPct(r.stopPct, 2, false)} below entry. In a sudden crash the real fill can be worse than the stop (slippage).`,
            `Le stop est ${fmtPct(r.stopPct, 2, false)} sous l’entrée. Lors d’une chute brutale, le prix réel d’exécution peut être pire que le stop (glissement).`
          )
        )
      )}
      ${
        r.rr != null
          ? card(
              term('takeprofit', tr('Planned profit at target', 'Gain prévu à l’objectif')),
              `<span class="up">${fmtUsd(r.gain)}</span>`,
              tr(`target is ${fmtPct(r.tpPct, 2, false)} above entry, after fees`, `objectif ${fmtPct(r.tpPct, 2, false)} au-dessus de l’entrée, après frais`),
              explain('takeprofit')
            )
          : ''
      }
      ${
        r.rr != null
          ? card(
              term('rr', tr('Risk / reward', 'Risque / rendement')),
              `1 : ${fmtNum(r.rr, 2)}`,
              r.rr >= 2 ? tr('good', 'bon') : r.rr >= 1.5 ? tr('acceptable', 'acceptable') : tr('weak', 'faible'),
              explain('rr', tr(`For every ${fmtShown(1, 0)} you could lose, you could make ${fmtShown(r.rr, 2)}.`, `Pour ${fmtShown(1, 0)} que vous pourriez perdre, vous pourriez gagner ${fmtShown(r.rr, 2)}.`))
            )
          : ''
      }
      ${
        r.rr != null
          ? card(
              term('breakeven', tr('Break-even win rate', 'Taux de réussite d’équilibre')),
              fmtPct(r.be * 100, 0, false),
              tr('of trades must win to not lose money', 'des trades doivent gagner pour ne pas perdre d’argent'),
              explain(
                'breakeven',
                tr(
                  `With this risk/reward and fees, if you won fewer than ${fmtNum(r.be * 100, 0)} out of 100 such trades you would lose money overall. This is arithmetic, not a forecast.`,
                  `Avec ce rapport risque/rendement et ces frais, si vous gagniez moins de ${fmtNum(r.be * 100, 0)} trades sur 100 de ce type, vous perdriez de l’argent au total. C’est du calcul, pas une prévision.`
                )
              )
            )
          : ''
      }
    </div>
    <div class="card"><h2>${tr('What a losing streak would do', 'Ce que ferait une série de pertes')}</h2>
      <p class="sub">${tr(`Even good strategies lose several times in a row. At ${fmtPct(pct, 1, false)} risk per trade:`, `Même les bonnes stratégies perdent plusieurs fois d’affilée. Avec ${fmtPct(pct, 1, false)} de risque par trade :`)}</p>
      <div class="tw"><table><thead><tr><th>${tr('Losses in a row', 'Pertes d’affilée')}</th><th>${tr('Account left', 'Compte restant')}</th><th>${tr('Drop', 'Baisse')}</th></tr></thead><tbody>${streak
        .map((s) => `<tr><td>${s.n}</td><td>${fmtUsd(s.left)}</td><td class="down">${fmtPct(-((bal - s.left) / bal) * 100, 1)}</td></tr>`)
        .join('')}</tbody></table></div>
      <div class="flex" style="margin-top:12px"><button class="btn" type="button" id="rToPaper" data-amt="${affordable}">${tr('Test this plan with virtual money', 'Tester ce plan avec de l’argent fictif')}</button></div>
    </div>`;
  ladder({ en, sl, tp: r.rr != null ? tp : null, r });
}

function ladder(d) {
  const el = $('#rLadder');
  if (!d) {
    el.innerHTML = `<p class="note">${tr('Enter an entry and a stop-loss to see the picture.', 'Indiquez une entrée et un stop-loss pour voir le schéma.')}</p>`;
    return;
  }
  const hi = d.tp || d.en + (d.en - d.sl) * 2,
    lo = d.sl - (hi - d.sl) * 0.08,
    top = hi + (hi - d.sl) * 0.08;
  const y = (p) => ((top - p) / (top - lo)) * 100;
  el.innerHTML = `<div class="ladder" role="img" aria-label="${tr(
    `Price ladder: target ${d.tp ? fmtPrice(d.tp) : 'not set'}, entry ${fmtPrice(d.en)}, stop ${fmtPrice(d.sl)}`,
    `Échelle de prix : objectif ${d.tp ? fmtPrice(d.tp) : 'non défini'}, entrée ${fmtPrice(d.en)}, stop ${fmtPrice(d.sl)}`
  )}">
    ${d.tp ? `<div class="zone" style="top:${y(d.tp)}%;height:${y(d.en) - y(d.tp)}%;background:var(--g)"></div>` : ''}
    <div class="zone" style="top:${y(d.en)}%;height:${y(d.sl) - y(d.en)}%;background:var(--r)"></div>
    ${
      d.tp
        ? `<div class="lv" style="top:${y(d.tp)}%;border-color:var(--g);padding-left:54px"><b class="up">${tr('Target', 'Objectif')}</b> ${fmtPrice(d.tp)} <span class="muted">(${fmtPct(d.r.tpPct, 2)}, +${fmtUsd(d.r.gain)})</span></div>`
        : ''
    }
    <div class="lv" style="top:${y(d.en)}%;border-color:var(--v2);padding-left:54px"><b>${tr('Entry', 'Entrée')}</b> ${fmtPrice(d.en)}</div>
    <div class="lv" style="top:${y(d.sl)}%;border-color:var(--r);padding-left:54px"><b class="down">${tr('Stop', 'Stop')}</b> ${fmtPrice(d.sl)} <span class="muted">(${fmtPct(-d.r.stopPct, 2)}, −${fmtUsd(d.r.riskAmt)})</span></div>
  </div>
  <p class="note">${tr('Red area: the loss you accept.', 'Zone rouge : la perte que vous acceptez.')} ${
    d.tp ? tr('Green area: where you would be in profit.', 'Zone verte : là où vous seriez en gain.') + ' ' + tr(`The green area is ${fmtNum(d.r.rr, 1)}× as tall as the red (after fees).`, `La zone verte est ${fmtNum(d.r.rr, 1)}× plus haute que la rouge (après frais).`) : trail ? tr('No fixed target: the exit price follows the rise.', 'Pas d’objectif fixe : le prix de sortie suit la hausse.') : ''
  }</p>`;
}
