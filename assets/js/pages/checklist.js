/* Daily pre-trade checklist with live market context, a side panel. Resets every day.
   What the site can see for itself (market looked at, coin analysed, trade planned) is ticked by autoTick();
   the questions about you stay yours to answer. */

import { $, esc, fmtPrice, fmtPct, chgHtml, usd, store, todayKey, fmtDate } from '../util.js';
import { getFearGreed, getKlines, srcLine } from '../data.js';
import { term } from '../ui.js';
import { ema } from '../indicators.js';
import { fngZone, fngLabel } from './feargreed.js';
import { tr } from '../i18n.js';

export const ITEMS = [
  { id: 'calm', t: tr('I am calm, rested and not trying to win back a loss.', 'Je suis calme, reposé et je ne cherche pas à me refaire d’une perte.'), why: tr('Angry, tired or “revenge” trades are the most common source of big losses.', 'Les trades faits en colère, fatigué ou par « revanche » sont la source la plus fréquente de grosses pertes.'), k: 'revenge' },
  { id: 'money', t: tr('I only use money I can afford to lose. No borrowed money, no leverage.', 'J’utilise uniquement de l’argent que je peux me permettre de perdre. Pas d’argent emprunté, pas d’effet de levier.'), why: tr('Crypto can fall 50% or more. Rent and savings never belong in a trade.', 'Une crypto peut chuter de 50 % ou plus. Le loyer et l’épargne n’ont rien à faire dans un trade.'), k: 'leverage' },
  { id: 'mood', t: tr('I checked the market mood (Fear & Greed) today.', 'J’ai regardé l’humeur du marché (Fear & Greed) aujourd’hui.'), why: tr('Extreme greed is when people buy tops, extreme fear is when they panic-sell bottoms.', 'En avidité extrême, les gens achètent les sommets ; en peur extrême, ils vendent les creux dans la panique.'), k: 'fng', ctx: 'fng' },
  { id: 'btc', t: tr('I checked what Bitcoin is doing.', 'J’ai regardé ce que fait le Bitcoin.'), why: tr('Most coins follow Bitcoin. A falling Bitcoin drags almost everything down.', 'La plupart des cryptos suivent le Bitcoin. Un Bitcoin qui baisse entraîne presque tout le reste.'), k: 'btcdom', ctx: 'btc' },
  { id: 'htf', t: tr('I looked at the bigger timeframe (daily) of my coin, not only the last hour.', 'J’ai regardé l’unité de temps supérieure (journalière) de ma crypto, pas seulement la dernière heure.'), why: tr('A 15-minute rally inside a daily down-trend is often a trap.', 'Une hausse sur 15 minutes dans une tendance journalière baissière est souvent un piège.'), k: 'timeframe' },
  { id: 'plan', t: tr('I know my entry, stop-loss and target before I buy.', 'Je connais mon entrée, mon stop-loss et mon objectif avant d’acheter.'), why: tr('Decide the exit while you are calm, not in the middle of a crash.', 'Décidez de la sortie quand vous êtes calme, pas en pleine chute.'), k: 'stoploss' },
  { id: 'size', t: tr('My planned loss is at most 1–2% of my account.', 'Ma perte prévue est au maximum de 1–2 % de mon compte.'), why: tr('Small losses are survivable. Use the risk calculator to size the trade.', 'On survit aux petites pertes. Utilisez le calculateur de risque pour dimensionner le trade.'), k: 'riskpct', link: 'risk' },
  { id: 'rr', t: tr('The possible reward is at least 1.5× the risk.', 'Le gain possible vaut au moins 1,5× le risque.'), why: tr('With a good reward/risk you can be wrong often and still come out ahead.', 'Avec un bon rapport rendement/risque, vous pouvez vous tromper souvent et rester gagnant.'), k: 'rr' },
  { id: 'fomo', t: tr('I am not buying just because it already pumped or someone online said so.', 'Je n’achète pas juste parce que ça a déjà flambé ou parce que quelqu’un l’a dit en ligne.'), why: tr('By the time something trends on social media, early buyers are often selling to late ones.', 'Quand un sujet devient tendance sur les réseaux sociaux, les premiers acheteurs vendent souvent aux retardataires.'), k: 'fomo' },
  { id: 'safe', t: tr('Nobody asked for my seed phrase, and no one promised “guaranteed returns”.', 'Personne ne m’a demandé ma phrase de récupération, et personne ne m’a promis de « rendement garanti ».'), why: tr('Both are always scams. No exceptions.', 'Les deux sont toujours des arnaques. Sans exception.'), k: 'scam' },
  { id: 'journal', t: tr('I will write in my journal why I took the trade.', 'J’écrirai dans mon journal pourquoi j’ai pris ce trade.'), why: tr('Your journal shows your patterns. Memory lies, notes do not.', 'Votre journal révèle vos habitudes. La mémoire ment, les notes non.'), k: 'journal' },
];

function state() {
  const s = store.get('checklist', null);
  if (!s || s.date !== todayKey()) return { date: todayKey(), checked: {}, hand: {} };
  return { hand: {}, ...s };
}

const listeners = new Set();
/** Called after every change of the checklist, wherever it came from. */
export const onChecklist = (fn) => listeners.add(fn);

function save(s) {
  store.set('checklist', s);
  const days = store.get('checklistDays', []);
  if (ITEMS.every((i) => s.checked[i.id]) && !days.includes(todayKey())) store.set('checklistDays', [...days, todayKey()].slice(-400));
  if (root) {
    renderList();
    update();
  }
  listeners.forEach((fn) => fn());
}

/** Items the site can verify, e.g. { plan: true, size: false }. An item you set by hand is never changed. */
export function autoTick(items) {
  const s = state();
  const news = Object.entries(items).filter(([id, ok]) => !s.hand[id] && !!s.checked[id] !== ok);
  if (!news.length) return;
  for (const [id, ok] of news) s.checked[id] = ok;
  save(s);
}

export function checklistStatus() {
  const s = state();
  return { done: ITEMS.filter((i) => s.checked[i.id]).length, total: ITEMS.length };
}

let root, ctx = { fng: null, btc: null, fngErr: '', btcErr: '' };

export const checklist = {
  init(sec) {
    root = sec;
    $('.body', root).innerHTML = `
      <div class="grid two wide-left">
        <div class="card"><div class="flex"><h2 style="margin:0">${tr(`Before any trade, today (${esc(fmtDate(Date.now()))})`, `Avant tout trade, aujourd’hui (${esc(fmtDate(Date.now()))})`)}</h2></div>
          <p class="sub">${tr('What you do on this site ticks itself. Answer the rest honestly. It resets every day. If you cannot tick one, that is your answer: do not trade today.', 'Ce que vous faites sur ce site se coche tout seul. Répondez honnêtement au reste. La liste se remet à zéro chaque jour. Si vous ne pouvez pas en cocher un, vous avez votre réponse : ne tradez pas aujourd’hui.')}</p>
          <div class="progress" aria-hidden="true"><b id="clBar" style="width:0"></b></div>
          <p id="clCount" class="note" role="status"></p>
          <ul class="cl" id="clList"></ul>
          <div class="flex" style="margin-top:10px"><button type="button" class="btn ghost sm" id="clReset">${tr('Untick all', 'Tout décocher')}</button></div>
        </div>
        <div>
          <div class="card" id="clResult"></div>
          <div class="card"><h2>${tr('Your streak', 'Votre série')}</h2><div id="clStreak"></div></div>
        </div>
      </div>`;
    $('#clList').addEventListener('change', (e) => {
      if (!e.target.matches('input[type=checkbox]')) return;
      const s = state();
      s.checked[e.target.value] = e.target.checked;
      s.hand[e.target.value] = true;
      save(s);
      $(`#clList input[value="${e.target.value}"]`).focus(); // the list was redrawn
    });
    $('#clReset').onclick = () => {
      save({ date: todayKey(), checked: {}, hand: Object.fromEntries(ITEMS.map((i) => [i.id, true])) });
    };
    renderList();
    update();
  },
  show() {
    renderList(); // a new day may have started since
    update();
    loadCtx();
  },
};

function renderList() {
  const s = state();
  $('#clList').innerHTML = ITEMS.map(
    (i) => `<li><label><input type="checkbox" value="${i.id}"${s.checked[i.id] ? ' checked' : ''}><span>${esc(i.t)}${s.checked[i.id] && !s.hand[i.id] ? ` <span class="auto">${tr('ticked for you', 'coché pour vous')}</span>` : ''}<span class="why">${esc(i.why)} ${term(i.k, tr('Learn more', 'En savoir plus'))}${
      i.link ? ` · <a href="#/${i.link}">${tr('Open the risk calculator', 'Ouvrir le calculateur de risque')}</a>` : ''
    }</span>${i.ctx ? `<span class="ctx" id="ctx-${i.ctx}"></span>` : ''}</span></label></li>`
  ).join('');
  renderCtx();
}

function update() {
  const { done, total } = checklistStatus();
  $('#clBar').style.width = (done / total) * 100 + '%';
  $('#clCount').textContent = tr(`${done} of ${total} checked.`, `${done} sur ${total} cochés.`);
  $('#clResult').innerHTML =
    done === total
      ? `<h2 class="up">${tr('✓ Ready, with a plan', '✓ Prêt, avec un plan')}</h2><p>${tr(
          'You have done what disciplined traders do before every trade. That does not make the trade a winner. It makes a loss small and planned.',
          'Vous avez fait ce que font les traders disciplinés avant chaque trade. Cela ne rend pas le trade gagnant. Cela rend une perte petite et prévue.'
        )}</p><button class="btn" type="button" data-close>${tr('Close and carry on', 'Fermer et continuer')}</button>`
      : `<h2>${tr(`${total - done} item${total - done > 1 ? 's' : ''} left`, `${total - done} point${total - done > 1 ? 's' : ''} restant${total - done > 1 ? 's' : ''}`)}</h2><p>${tr(
          'A trade that does not pass the checklist is a trade you skip. Skipping is free; bad trades are not.',
          'Un trade qui ne passe pas la check-list est un trade que l’on saute. Sauter un trade ne coûte rien ; un mauvais trade, si.'
        )}</p>`;
  const set = new Set(store.get('checklistDays', []));
  let streak = 0;
  const d = new Date();
  for (;;) {
    const k = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    if (set.has(k)) streak++;
    else if (streak || k !== todayKey()) break;
    d.setDate(d.getDate() - 1);
  }
  $('#clStreak').innerHTML = `<p><b style="font-size:24px">${streak}</b> ${tr(
    `day${streak === 1 ? '' : 's'} in a row with a completed checklist. ${set.size} day${set.size === 1 ? '' : 's'} in total.`,
    `jour${streak > 1 ? 's' : ''} d’affilée avec une check-list complète. ${set.size} jour${set.size > 1 ? 's' : ''} au total.`
  )}</p><p class="note">${tr('The habit matters more than any single trade.', 'L’habitude compte plus que n’importe quel trade.')}</p>`;
}

async function loadCtx() {
  try {
    ctx.fng = await getFearGreed(1);
    ctx.fngErr = '';
  } catch (e) {
    ctx.fngErr = e.message;
  }
  try {
    const k = await getKlines('BTC', '1d', { limit: 250 });
    const closed = k.filter((x) => x.closed);
    const e200 = ema(closed.map((x) => x.c), 200);
    const lastC = k[k.length - 1];
    const prev = closed[closed.length - 1];
    ctx.btc = { price: lastC.c, chg: ((lastC.c - prev.c) / prev.c) * 100, e200: e200[e200.length - 1], ts: Date.now() };
    ctx.btcErr = '';
  } catch (e) {
    ctx.btcErr = e.message;
  }
  renderCtx();
}

function renderCtx() {
  const f = $('#ctx-fng'),
    b = $('#ctx-btc');
  if (f) {
    if (ctx.fng) {
      const r = ctx.fng.rows[0],
        z = fngZone(r.value);
      f.innerHTML = `${tr('Today:', 'Aujourd’hui :')} <b style="color:${z.color}">${r.value} · ${esc(fngLabel(r.label))}</b>. ${esc(z.short)}${srcLine('fng', ctx.fng.fetched)}`;
    } else if (ctx.fngErr) f.innerHTML = `<span class="warn">${tr('Live value unavailable:', 'Valeur en direct indisponible :')} ${esc(ctx.fngErr)}</span>`;
    else f.innerHTML = `<span class="muted">${tr('Loading today’s value…', 'Chargement de la valeur du jour…')}</span>`;
  }
  if (b) {
    if (ctx.btc) {
      const x = ctx.btc;
      const above = x.e200 != null ? x.price > x.e200 : null;
      b.innerHTML = `${tr(`Bitcoin: <b>${usd(x.price)}</b> ${chgHtml(x.chg)} since yesterday’s close.`, `Bitcoin : <b>${usd(x.price)}</b> ${chgHtml(x.chg)} depuis la clôture d’hier.`)}${
        above == null
          ? ''
          : above
          ? tr(' It is <span class="up">above</span> its 200-day average (long-term up-trend).', ' Il est <span class="up">au-dessus</span> de sa moyenne sur 200 jours (tendance haussière à long terme).')
          : tr(' It is <span class="down">below</span> its 200-day average (long-term down-trend): be extra careful.', ' Il est <span class="down">sous</span> sa moyenne sur 200 jours (tendance baissière à long terme) : soyez encore plus prudent.')
      }${srcLine('binance', x.ts, tr('daily candles', 'bougies journalières'))}`;
    } else if (ctx.btcErr) b.innerHTML = `<span class="warn">${tr('Live value unavailable:', 'Valeur en direct indisponible :')} ${esc(ctx.btcErr)}</span>`;
    else b.innerHTML = `<span class="muted">${tr('Loading Bitcoin…', 'Chargement du Bitcoin…')}</span>`;
  }
}
