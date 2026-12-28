import { $, esc, fmtNum, fmtDate } from '../util.js';
import { bindBars, onWidth } from '../bars.js';
import { skeleton } from '../skeleton.js';
import { getFearGreed, srcLine, errorBox } from '../data.js';
import { explainText, term } from '../ui.js';
import { tr, LOCALE } from '../i18n.js';

export const ZONES = [
  { max: 24, id: 'xfear', name: tr('Extreme fear', 'Peur extrême'), color: 'rgb(233, 89, 89)' },
  { max: 46, id: 'fear', name: tr('Fear', 'Peur'), color: 'rgb(233, 144, 89)' },
  { max: 54, id: 'neutral', name: tr('Neutral', 'Neutre'), color: 'rgb(144, 144, 144)' },
  { max: 75, id: 'greed', name: tr('Greed', 'Avidité'), color: 'rgb(144, 233, 89)' },
  { max: 100, id: 'xgreed', name: tr('Extreme greed', 'Avidité extrême'), color: 'rgb(55, 233, 89)' },
];

const LABELS_FR = { 'Extreme Fear': 'Peur extrême', Fear: 'Peur', Neutral: 'Neutre', Greed: 'Avidité', 'Extreme Greed': 'Avidité extrême' };
export const fngLabel = (l) => tr(l, LABELS_FR[l] || l);

const ADVICE = {
  xfear: {
    short: tr('People are scared and many are selling. Prices have usually fallen recently.', 'Les gens ont peur et beaucoup vendent. Les prix ont en général baissé récemment.'),
    todo: [
      tr('Do not panic-sell just because everyone else is. Ask: has anything changed in <i>why</i> I hold this?', 'Ne vendez pas dans la panique juste parce que tout le monde le fait. Demandez-vous : la <i>raison</i> pour laquelle je détiens cette crypto a-t-elle changé ?'),
      tr('Do not rush in with all your money either. Fear can last for weeks while prices keep falling.', 'Ne vous précipitez pas non plus avec tout votre argent. La peur peut durer des semaines pendant que les prix continuent de baisser.'),
      tr('If you want to buy, think small and slow: a fixed small amount on a schedule (DCA) is calmer than one big bet.', 'Si vous voulez acheter, pensez petit et lentement : un petit montant fixe à intervalles réguliers (DCA) est plus serein qu’un gros pari.'),
      tr('Check the chart: is price still making lower lows? Fear alone does not mean the bottom is in.', 'Regardez le graphique : le prix fait-il encore des plus bas de plus en plus bas ? La peur seule ne veut pas dire que le point bas est atteint.'),
    ],
  },
  fear: {
    short: tr('The mood is nervous. Sellers are more active than buyers.', 'L’ambiance est nerveuse. Les vendeurs sont plus actifs que les acheteurs.'),
    todo: [
      tr('Stick to your plan. Nervous markets are when unplanned trades happen.', 'Tenez-vous à votre plan. C’est dans les marchés nerveux que l’on fait des trades non prévus.'),
      tr('Use smaller position sizes: swings tend to be bigger when people are scared.', 'Prenez des positions plus petites : les variations sont souvent plus fortes quand les gens ont peur.'),
      tr('Look for confirmation on the chart (trend, RSI, MACD) before acting.', 'Cherchez une confirmation sur le graphique (tendance, RSI, MACD) avant d’agir.'),
    ],
  },
  neutral: {
    short: tr('No strong emotion either way.', 'Pas d’émotion forte dans un sens ou dans l’autre.'),
    todo: [
      tr('The crowd is not giving you much information today. Focus on your own analysis and risk rules.', 'La foule ne vous apprend pas grand-chose aujourd’hui. Concentrez-vous sur votre propre analyse et vos règles de risque.'),
      tr('Calm markets are a good time to practise and plan rather than react.', 'Les marchés calmes sont un bon moment pour s’entraîner et planifier plutôt que réagir.'),
    ],
  },
  greed: {
    short: tr('People are optimistic and buying. Prices have usually risen recently.', 'Les gens sont optimistes et achètent. Les prix ont en général monté récemment.'),
    todo: [
      tr('Watch out for FOMO: are you buying only because the price went up?', 'Attention au FOMO : achetez-vous uniquement parce que le prix a monté ?'),
      tr('Decide your stop-loss <i>before</i> you buy. Rising markets make people forget risk.', 'Décidez de votre stop-loss <i>avant</i> d’acheter. Les marchés qui montent font oublier le risque.'),
      tr('If you already hold, this is a reasonable time to review where you would take profit.', 'Si vous détenez déjà, c’est un bon moment pour revoir où vous prendriez vos bénéfices.'),
    ],
  },
  xgreed: {
    short: tr('Euphoria. Many people are buying in a hurry, often late.', 'Euphorie. Beaucoup de gens achètent dans la précipitation, souvent trop tard.'),
    todo: [
      tr('Be very careful buying here: you may be buying from early buyers who are taking profit.', 'Soyez très prudent si vous achetez ici : vous achetez peut-être à des acheteurs plus précoces qui prennent leurs bénéfices.'),
      tr('Never increase your risk because “it only goes up”. That is exactly the feeling extreme greed describes.', 'N’augmentez jamais votre risque parce que « ça ne fait que monter ». C’est exactement le sentiment que décrit l’avidité extrême.'),
      tr('If you hold, consider protecting gains (a stop-loss or partial profit) instead of adding more.', 'Si vous détenez, pensez à protéger vos gains (un stop-loss ou une prise de bénéfices partielle) plutôt qu’à en racheter.'),
    ],
  },
};

const DAYS = 34;
const HALF_WIDTH = 233;
const RADIUS = 144;
const BAND = 34;

export function fngZone(v) {
  const z = ZONES.find((x) => v <= x.max) || ZONES[ZONES.length - 1];
  return { ...z, ...ADVICE[z.id] };
}

const LOADING = skeleton('block tall line line short graph', tr('Loading the Fear & Greed Index…', 'Chargement de l’indice Fear & Greed…'));

let root, data = null, err = '', timer;

export const feargreed = {
  init(sec) {
    root = sec;
    $('.body', root).innerHTML = `
      <div class="card"><div id="fgMain">${LOADING}</div></div>
      <div class="grid two">
        <div class="card"><h2>${tr('What does it measure?', 'Que mesure-t-il ?')}</h2>
          <p>${tr(
            'The index condenses the crypto crowd’s <b>emotions</b> into one number from 0 to 100. Low numbers mean fear, high numbers mean greed. It mostly reflects Bitcoin and the overall market, not any single coin.',
            'L’indice résume les <b>émotions</b> des investisseurs crypto en un seul chiffre de 0 à 100. Un chiffre bas signifie la peur, un chiffre haut l’avidité. Il reflète surtout le Bitcoin et le marché dans son ensemble, pas une crypto en particulier.'
          )}</p>
          <p>${tr(
            'According to <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">alternative.me</a>, it combines: price <b>volatility</b> (big sudden swings are a sign of fear), <b>momentum and volume</b> (strong buying is a sign of greed), <b>social media</b> activity, <b>Bitcoin dominance</b> (money moving into “safer” Bitcoin is a sign of fear) and <b>Google search trends</b>. It is updated once a day.',
            'D’après <a href="https://alternative.me/crypto/fear-and-greed-index/" target="_blank" rel="noopener noreferrer">alternative.me</a>, il combine : la <b>volatilité</b> des prix (de grosses variations soudaines sont un signe de peur), le <b>momentum et le volume</b> (des achats massifs sont un signe d’avidité), l’activité sur les <b>réseaux sociaux</b>, la <b>dominance du Bitcoin</b> (de l’argent qui part vers le Bitcoin, jugé « plus sûr », est un signe de peur) et les <b>tendances de recherche Google</b>. Il est mis à jour une fois par jour.'
          )}</p>
          <div class="zones" aria-hidden="true">${ZONES.map((z, i) => `<div style="border-top-color:${z.color}" data-z="${i}">${z.name}<br><b>${i ? ZONES[i - 1].max + 1 : 0}–${z.max}</b></div>`).join('')}</div>
          <p class="note">${tr(
            'Zone ranges used for the colours here: 0–24 extreme fear, 25–46 fear, 47–54 neutral, 55–75 greed, 76–100 extreme greed. The label shown with each value is alternative.me’s own.',
            'Zones utilisées pour les couleurs : 0–24 peur extrême, 25–46 peur, 47–54 neutre, 55–75 avidité, 76–100 avidité extrême. Le libellé affiché avec chaque valeur est celui d’alternative.me (traduit).'
          )}</p>
        </div>
        <div class="card"><h2>${tr('Extreme fear and extreme greed', 'Peur extrême et avidité extrême')}</h2>
          <p>${tr(
            `<b style="color:${ZONES[0].color}">Extreme fear (0–24)</b>: many people are panicking and selling, often after a big fall. Some long-term investors see these moments as possible opportunities because assets get sold cheaply, but prices <i>can keep falling</i>.`,
            `<b style="color:${ZONES[0].color}">Peur extrême (0–24)</b> : beaucoup de gens paniquent et vendent, souvent après une forte chute. Certains investisseurs de long terme y voient des opportunités, car les actifs sont vendus bon marché, mais les prix <i>peuvent continuer à baisser</i>.`
          )}</p>
          <p>${tr(
            `<b style="color:${ZONES[4].color}">Extreme greed (76–100)</b>: people are euphoric, often after a big rise. It can mean the market is overheated and due for a pullback, but prices <i>can keep rising</i> for a while.`,
            `<b style="color:${ZONES[4].color}">Avidité extrême (76–100)</b> : les gens sont euphoriques, souvent après une forte hausse. Cela peut signifier que le marché surchauffe et risque de reculer, mais les prix <i>peuvent continuer à monter</i> un moment.`
          )}</p>
          <p class="info">${tr(
            'The famous saying is: <i>“Be fearful when others are greedy, and greedy when others are fearful.”</i> It is a reminder to avoid following the herd, not a trading rule.',
            'Le célèbre adage dit : <i>« Soyez craintif quand les autres sont avides, et avide quand les autres sont craintifs. »</i> C’est un rappel pour ne pas suivre le troupeau, pas une règle de trading.'
          )}</p>
        </div>
      </div>
      <div class="card"><h2>${tr('Why it is not a buy or sell signal on its own', 'Pourquoi ce n’est pas, à lui seul, un signal d’achat ou de vente')}</h2>
        <ul>
          <li>${tr('<b>It measures mood, not value.</b> A coin can be “cheap” and still get cheaper.', '<b>Il mesure l’humeur, pas la valeur.</b> Une crypto peut être « bon marché » et le devenir encore plus.')}</li>
          <li>${tr('<b>Extremes can last.</b> The index can stay in extreme fear or greed for weeks. Buying the first day of extreme fear is often too early.', '<b>Les extrêmes peuvent durer.</b> L’indice peut rester en peur ou en avidité extrême pendant des semaines. Acheter le premier jour de peur extrême, c’est souvent trop tôt.')}</li>
          <li>${tr('<b>It is slow.</b> It updates once a day, while crypto prices move every second.', '<b>Il est lent.</b> Il est mis à jour une fois par jour, alors que les prix bougent chaque seconde.')}</li>
          <li>${tr('<b>It is market-wide.</b> It says nothing about one specific coin’s chart, news or risk.', '<b>Il concerne tout le marché.</b> Il ne dit rien du graphique, de l’actualité ou du risque d’une crypto en particulier.')}</li>
          <li>${tr(
            `<b>Use it as context.</b> Combine it with the trend (${term('ema', 'EMAs')}), momentum (${term('rsi', 'RSI')}, ${term('macd', 'MACD')}) and, most of all, your own risk rules.`,
            `<b>Utilisez-le comme contexte.</b> Combinez-le avec la tendance (${term('ema', 'EMA')}), le momentum (${term('rsi', 'RSI')}, ${term('macd', 'MACD')}) et surtout vos propres règles de risque.`
          )}</li>
        </ul>
      </div>`;
    root.addEventListener('click', (e) => {
      if (e.target.id === 'retryFg') load();
    });
  },
  show() {
    load();
    clearInterval(timer);
    timer = setInterval(load, 13 * 60e3);
  },
  hide() {
    clearInterval(timer);
  },
};

async function load() {
  try {
    data = await getFearGreed(DAYS);
    err = '';
  } catch (e) {
    err = e.message;
  }
  render();
}

export function gaugeSvg(v) {
  const angle = (x) => Math.PI * (1 - x / 100);
  const point = (x, distance) => `${(distance * Math.cos(angle(x))).toFixed(1)} ${(-distance * Math.sin(angle(x))).toFixed(1)}`;
  const zone = fngZone(v);
  const arcs = ZONES.map((z, i) => {
    const from = i ? ZONES[i - 1].max + 1 : 0;
    return `<path d="M${point(from, RADIUS)} A${RADIUS} ${RADIUS} 0 0 1 ${point(z.max, RADIUS)}" stroke="${z.color}" stroke-width="${BAND}" fill="none" opacity="${z.id === zone.id ? 1 : 0.34}"/>`;
  }).join('');
  const ticks = [0, 50, 100]
    .map((t) => {
      const [x, y] = point(t, RADIUS + BAND).split(' ');
      return `<text x="${x}" y="${y}" fill="rgb(144, 144, 144)" font-size="13" text-anchor="middle">${t}</text>`;
    })
    .join('');
  return `<svg class="gauge" viewBox="${-HALF_WIDTH} ${-HALF_WIDTH} ${HALF_WIDTH * 2} ${HALF_WIDTH + 89}" role="img" aria-label="${esc(tr(`Fear and Greed gauge at ${v} out of 100: ${zone.name}`, `Jauge Fear & Greed à ${v} sur 100 : ${zone.name}`))}">
    ${arcs}${ticks}
    <path d="M-5 0 L0 ${-RADIUS} L5 0 Z" fill="rgb(233, 233, 233)" transform="rotate(${(v / 100 - 0.5) * 180})"/>
    <circle r="13" fill="rgb(233, 233, 233)"/><circle r="5" fill="rgb(15, 13, 25)"/>
    <text y="${BAND + 34}" text-anchor="middle" font-size="55" font-weight="610" fill="rgb(233, 233, 233)">${v}</text>
  </svg>`;
}

const s = (n, en, fr) => tr(`${n} ${en}${n > 1 ? 's' : ''}`, `${n} ${fr}${n > 1 ? 's' : ''}`);

function render() {
  const el = $('#fgMain');
  if (!data) {
    el.innerHTML = err ? `<h2>${tr('Fear & Greed Index', 'Indice Fear & Greed')}</h2>${errorBox(err, 'retryFg')}` : LOADING;
    return;
  }
  const rows = data.rows;
  const now = rows[0],
    z = fngZone(now.value);
  const yday = rows[1],
    week = rows[7],
    recent = rows.slice(0, DAYS);
  const avg = (a) => a.reduce((t, x) => t + x.value, 0) / a.length;
  const average8 = avg(rows.slice(0, 8)),
    averageAll = avg(recent);
  const ext = recent.filter((x) => x.value <= 24).length,
    exg = recent.filter((x) => x.value >= 76).length;
  const nextH = now.next != null ? Math.max(0, (now.next * 1000 - (Date.now() - data.fetched)) / 36e5) : null;
  const delta = (o) => (o ? `${now.value - o.value >= 0 ? '+' : '−'}${Math.abs(now.value - o.value)}` : '—');
  const label = fngLabel(now.label);
  const dayLong = new Date(now.ts).toLocaleDateString(LOCALE, { weekday: 'long', day: 'numeric', month: 'long' });
  const nextTxt = nextH != null ? (nextH < 1 ? Math.round(nextH * 60) + ' min' : fmtNum(nextH, 0) + ' h') : null;
  const lo = Math.min(...recent.map((x) => x.value)),
    hi = Math.max(...recent.map((x) => x.value));

  el.innerHTML = `
    <div class="gauge-wrap">
      <div>${gaugeSvg(now.value)}
        <p class="mood"><b style="color:${z.color}">${esc(label)}</b></p>
        <p class="mood sub">${tr(`Value for ${dayLong}`, `Valeur du ${dayLong}`)}${nextTxt ? tr(` · next update in about ${nextTxt}`, ` · prochaine mise à jour dans environ ${nextTxt}`) : ''}</p>
      </div>
      <div>
        <h2>${tr(`Today the crowd feels: ${esc(label.toLowerCase())}`, `Aujourd’hui, la foule ressent : ${esc(label.toLowerCase())}`)}</h2>
        <p>${esc(z.short)}</p>
        <div class="grid stats">
          <div class="stat plain"><span class="k">${tr('Yesterday', 'Hier')}</span><span class="v">${yday ? yday.value : '—'}</span><span class="w">${tr('change', 'variation')} ${delta(yday)}</span></div>
          <div class="stat plain"><span class="k">${tr('A week ago', 'Il y a une semaine')}</span><span class="v">${week ? week.value : '—'}</span><span class="w">${tr('change', 'variation')} ${delta(week)}</span></div>
          <div class="stat plain"><span class="k">${tr('8-day average', 'Moyenne 8 jours')}</span><span class="v">${fmtNum(average8, 0)}</span></div>
          <div class="stat plain"><span class="k">${tr(`${recent.length}-day average`, `Moyenne ${recent.length} jours`)}</span><span class="v">${fmtNum(averageAll, 0)}</span></div>
        </div>
        <div class="info ${now.value <= 46 ? '' : now.value >= 55 ? 'warnbox' : ''}"><b>${tr('What to do with this (beginner note)', 'Qu’en faire ? (note pour débutants)')}</b><ul>${z.todo
    .map((t) => `<li>${t}</li>`)
    .join('')}</ul><p class="note">${tr('This is general education, not advice. The index is one input among many.', 'Ceci est de l’information générale, pas un conseil. L’indice n’est qu’un élément parmi d’autres.')}</p></div>
      </div>
    </div>
    ${srcLine('fng', data.fetched, tr('daily values', 'valeurs quotidiennes'))}
    <h2 class="sub-title">${tr(`The last ${recent.length} days`, `Les ${recent.length} derniers jours`)}</h2>
    <p class="sub">${
      ext ? tr(`${s(ext, 'day', 'jour')} of extreme fear`, `${s(ext, 'day', 'jour')} de peur extrême`) : tr('No extreme fear days', 'Aucun jour de peur extrême')
    }, ${exg ? tr(`${s(exg, 'day', 'jour')} of extreme greed`, `${s(exg, 'day', 'jour')} d’avidité extrême`) : tr('no extreme greed days', 'aucun jour d’avidité extrême')}${tr(
    ` in the last ${recent.length}. Lowest ${lo}, highest ${hi}.`,
    ` sur les ${recent.length} derniers. Plus bas ${lo}, plus haut ${hi}.`
  )}</p>
    <div class="bars" id="fgHistWrap"><div id="fgHistSvg"></div><div class="tip" id="fgTip" hidden></div></div>
    <p class="note" id="fgRead" aria-live="polite">${tr('Hover, tap, or focus the chart and use the arrow keys to read each day.', 'Survolez ou touchez le graphique, ou sélectionnez-le et utilisez les flèches du clavier pour lire chaque jour.')}</p>
    <details><summary class="linkbtn">${tr('Show these days as a table', 'Afficher ces jours sous forme de tableau')}</summary><div class="tw" tabindex="0" role="region" aria-label="${tr(`Fear and Greed last ${recent.length} days`, `Fear & Greed sur ${recent.length} jours`)}"><table><thead><tr><th>${tr('Date', 'Date')}</th><th>${tr('Value', 'Valeur')}</th><th>${tr('Label', 'Libellé')}</th></tr></thead><tbody>${recent
      .map((r) => `<tr><td>${fmtDate(r.ts)}</td><td>${r.value}</td><td>${esc(fngLabel(r.label))}</td></tr>`)
      .join('')}</tbody></table></div></details>
    ${explainText(
      tr(
        `<p>Each bar is one day. Taller bars mean more greed, shorter bars mean more fear. The dashed line at 50 is neutral. Look at the <b>direction</b> over several days: fear easing (bars getting taller) or greed fading (bars getting shorter) tells you more than one day’s number.</p>`,
        `<p>Chaque barre représente un jour. Plus la barre est haute, plus il y a d’avidité ; plus elle est basse, plus il y a de peur. La ligne pointillée à 50 est neutre. Regardez la <b>direction</b> sur plusieurs jours : une peur qui recule (barres qui grandissent) ou une avidité qui s’essouffle (barres qui raccourcissent) en dit plus que le chiffre d’un seul jour.</p>`
      ),
      tr('How to read this chart', 'Comment lire ce graphique')
    )}`;
  history = recent.slice().reverse();
  observer?.disconnect();
  observer = onWidth($('#fgHistWrap'), drawHistory);
}

let history = [], observer = null;
const dayText = (r) => `${new Date(r.ts).toLocaleDateString(LOCALE, { weekday: 'short', day: 'numeric', month: 'short' })}${tr(':', ' :')} ${r.value} (${esc(fngLabel(r.label))})`;

function drawHistory(width) {
  $('#fgHistSvg').innerHTML = historySvg(history, width);
  bindBars({
    wrap: $('#fgHistWrap'),
    svg: $('#fgHistSvg svg'),
    tip: $('#fgTip'),
    left: 34,
    describe: (i) => dayText(history[i]),
    announce: (text) => ($('#fgRead').textContent = text),
  });
}

function historySvg(rows, width) {
  const top = 13,
    bottom = 144,
    height = bottom + 34,
    left = 34,
    step = (width - left) / rows.length;
  const y = (v) => bottom - (v / 100) * (bottom - top);
  const text = (x, at, anchor, content) => `<text x="${x.toFixed(1)}" y="${at.toFixed(1)}" fill="rgb(144, 144, 144)" font-size="13" text-anchor="${anchor}">${content}</text>`;
  const grid = [0, 50, 100]
    .map((v) => `<line x1="${left}" x2="${width}" y1="${y(v)}" y2="${y(v)}" stroke="rgb(58, 50, 89)" ${v === 50 ? 'stroke-dasharray="3 5"' : ''}/>${text(left - 8, y(v) + 5, 'end', v)}`)
    .join('');
  const bars = rows
    .map((r, i) => `<rect class="bar" x="${(left + (i + 0.21) * step).toFixed(1)}" y="${y(r.value).toFixed(1)}" width="${(step * 0.55).toFixed(1)}" height="${(bottom - y(r.value)).toFixed(1)}" rx="2" fill="${fngZone(r.value).color}"/>`)
    .join('');
  const day = (r) => new Date(r.ts).toLocaleDateString(LOCALE, { day: 'numeric', month: 'short' });
  return `<svg viewBox="0 0 ${width} ${height}" tabindex="0" role="img" aria-label="${tr(
    `Bar chart of the Fear and Greed Index over the last ${rows.length} days. Use left and right arrow keys to read each day.`,
    `Graphique en barres de l’indice Fear & Greed sur les ${rows.length} derniers jours. Utilisez les flèches gauche et droite pour lire chaque jour.`
  )}">${grid}${bars}${text(left, height - 5, 'start', day(rows[0]))}${text(width, height - 5, 'end', day(rows[rows.length - 1]))}</svg>`;
}
