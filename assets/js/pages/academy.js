import { $, esc, store } from '../util.js';
import { term } from '../ui.js';
import { currency, isDollar, sample, withSymbol } from '../currency.js';
import { FR, tr, frType } from '../i18n.js';
import { LESSONS_FR } from '../i18n/fr-academy.js';
import { mountCandleLab } from '../candlelab.js';

const L_EN = [
  {
    id: 'basics',
    title: 'What you are looking at',
    mins: 3,
    body: `<p>A cryptocurrency is a digital asset you can buy and sell on an ${term('exchange', 'exchange')}. Its price is simply the <b>last price two people agreed on</b>. There is no official price: it changes every second because buyers and sellers keep trading.</p>
      <p>On this site, prices come from Binance and are quoted in ${term('usdt', 'USDT')}, a coin designed to stay at about $1.${isDollar() ? '' : ` They are then converted to ${currency.code}.`} So “BTC 95,000” means one bitcoin last traded for about ${withSymbol('95,000')}.</p>
      <div class="key"><b>Key idea:</b> crypto trades 24/7 and can move 10% in a day. That is why everything in this app starts with <i>risk</i>, not with profit.</div>
      <p>You will meet three kinds of numbers:</p><ul><li><b>Prices</b> (what a coin costs now),</li><li><b>Changes</b> (how far it moved, e.g. +3% in 24h),</li><li><b>Indicators</b> (formulas built from past prices, like ${term('rsi', 'RSI')}). Indicators describe the past; they do not see the future.</li></ul>`,
    quiz: [
      { q: 'Where does the price on this site come from?', a: ['A prediction made by AI', 'The last trade on Binance', 'An official government rate'], c: 1, why: 'The price is the last trade between a buyer and a seller on Binance.' },
      { q: 'What does an indicator like RSI tell you?', a: ['What will happen next', 'Something calculated from past prices', 'The coin’s official value'], c: 1, why: 'Indicators summarise past prices. Useful context, never a guarantee.' },
    ],
  },
  {
    id: 'candle',
    title: 'How to read a candle',
    mins: 5,
    lab: true,
    body: `<p>Charts are made of ${term('candle', 'candlesticks')}. Each candle covers one period (say, one hour) and shows four prices: <b>Open</b>, <b>High</b>, <b>Low</b>, <b>Close</b>.</p>
      <ul><li>The thick <b>body</b> runs from open to close. <span class="up">Green</span> if it closed higher than it opened, <span class="down">red</span> if lower.</li>
      <li>The thin <b>wicks</b> show the extremes: the highest and lowest prices touched.</li>
      <li>A long wick means price went there but got pushed back. That is a sign of a fight between buyers and sellers.</li></ul>
      <p><b>Try it:</b> drag the handles below and watch the explanation change.</p>`,
    quiz: [
      { q: `A candle opened at ${sample(50)} and closed at ${sample(60)}. What colour is it?`, a: ['Green (rising)', 'Red (falling)', 'You cannot tell'], c: 0, why: 'Close above open means a rising (green) candle.' },
      { q: 'What does a long upper wick mean?', a: ['Price never went that high', 'Buyers pushed price up, but sellers pushed it back down', 'The candle is broken'], c: 1, why: 'The wick shows price reached that high but did not stay there.' },
      { q: 'Open and close are almost equal, with long wicks on both sides. This is called…', a: ['A hammer', 'A doji (indecision)', 'A breakout'], c: 1, why: 'A doji shows neither buyers nor sellers won the period.' },
    ],
  },
  {
    id: 'timeframes',
    title: 'Timeframes and trends',
    mins: 3,
    body: `<p>The same coin can look completely different on different ${term('timeframe', 'timeframes')}. A 15-minute chart can show a sharp rally while the daily chart is in a clear down-trend.</p>
      <p>A ${term('trend', 'trend')} is the overall direction. An <b>up-trend</b> makes higher highs and higher lows, a <b>down-trend</b> makes lower highs and lower lows.</p>
      <div class="key"><b>Rule of thumb:</b> decide the direction on a bigger timeframe (daily), then use a smaller one (4h or 1h) only to fine-tune timing. Beginners should mostly use daily candles: less noise, fewer impulsive trades.</div>`,
    quiz: [
      { q: 'Which timeframe shows the most random noise?', a: ['1 week', '1 day', '15 minutes'], c: 2, why: 'Short timeframes are full of random wiggles.' },
      { q: 'An up-trend is a series of…', a: ['Higher highs and higher lows', 'Lower highs and lower lows', 'Equal highs and lows'], c: 0, why: 'Each rally goes higher and each dip stops higher.' },
    ],
  },
  {
    id: 'ema',
    title: 'Moving averages: the trend in one line',
    mins: 4,
    body: `<p>An ${term('ema', 'EMA')} (exponential moving average) is the average closing price of the last N candles, with recent candles counting more. It smooths out the noise.</p>
      <ul><li><b>EMA 20</b>: short-term trend. <b>EMA 50</b>: medium-term. <b>EMA 200</b>: long-term.</li>
      <li>Price <b>above</b> a rising EMA suggests an up-trend; <b>below</b> a falling EMA suggests a down-trend.</li>
      <li>When the EMA 20 crosses above the EMA 50, short-term momentum is turning up (a ${term('crossover', 'crossover')}).</li></ul>
      <div class="key"><b>Careful:</b> moving averages are <i>lagging</i>. They confirm a trend after it starts. In sideways markets they cross back and forth and give many false signals.</div>
      <p>Open the <a href="#/chart">Chart</a> and turn the EMA lines on and off to see them.</p>`,
    quiz: [
      { q: 'Price is above its EMA 200. What does that usually suggest?', a: ['A long-term up-trend', 'The coin will rise tomorrow', 'A long-term down-trend'], c: 0, why: 'Above the 200 EMA is the classic long-term up-trend sign. No promise about tomorrow.' },
      { q: 'Why are moving averages called “lagging”?', a: ['They are slow to load', 'They are built from past prices, so they react after the move', 'They only work on weekends'], c: 1, why: 'They average the past, so they always trail the price.' },
    ],
  },
  {
    id: 'momentum',
    title: 'Momentum: RSI and MACD',
    mins: 4,
    body: `<p><b>${term('rsi', 'RSI')}</b> scores recent gains vs losses from 0 to 100. Above 70 is called <i>overbought</i> (rose a lot, fast), below 30 <i>oversold</i>. Around 50 is neutral.</p>
      <p><b>${term('macd', 'MACD')}</b> measures the gap between a fast and a slow moving average. Its histogram above zero means upward momentum; below zero, downward momentum.</p>
      <div class="key"><b>The big trap:</b> “overbought” does <i>not</i> mean “sell now”, and “oversold” does not mean “buy now”. In strong trends RSI can stay above 70 for weeks. Use momentum to avoid <i>chasing</i>, and look for several signals that agree (${term('confluence', 'confluence')}).</div>`,
    quiz: [
      { q: 'RSI is 78. What is the most sensible reading?', a: ['Sell immediately, it must fall', 'The move is stretched: avoid chasing it', 'RSI is broken above 70'], c: 1, why: 'Overbought is a warning against chasing, not a sell signal.' },
      { q: 'The MACD histogram turns from negative to positive. This suggests…', a: ['Momentum is turning up', 'A guaranteed rally', 'Volume is falling'], c: 0, why: 'A positive histogram means the fast average is pulling above the slow one.' },
    ],
  },
  {
    id: 'volatility',
    title: 'Volatility: Bollinger Bands and ATR',
    mins: 4,
    body: `<p>${term('volatility', 'Volatility')} is how wildly the price swings. Two tools measure it:</p>
      <ul><li><b>${term('bollinger', 'Bollinger Bands')}</b> draw a channel around the 20-candle average. Wide bands = wild market; narrow bands (a “squeeze”) = calm, often before a big move.</li>
      <li><b>${term('atr', 'ATR')}</b> is the average size of one candle. If ATR is 3%, a typical candle moves about 3%.</li></ul>
      <div class="key"><b>Why it matters to you:</b> a stop-loss closer than about 1 ATR will often be hit by normal noise. Higher volatility = put the stop further away <i>and</i> buy a smaller amount, so the money at risk stays the same.</div>`,
    quiz: [
      { q: 'ATR on the 1h chart is 2%. You place a stop 0.3% below entry. What is likely?', a: ['The stop gets hit by normal noise', 'The stop is very safe', 'ATR does not matter for stops'], c: 0, why: '0.3% is far smaller than a typical 2% candle.' },
      { q: 'Bollinger Bands become very narrow. This often means…', a: ['The coin is dead forever', 'A calm period that often comes before a big move', 'A guaranteed rise'], c: 1, why: 'Squeezes often precede big moves, but not in a known direction.' },
    ],
  },
  {
    id: 'stop',
    title: 'Stop-loss and position size',
    mins: 5,
    body: `<p>A ${term('stoploss', 'stop-loss')} is your pre-planned exit if you are wrong. Place it where your idea is proven wrong, for example below a recent low, not at a random “I can stomach 5%”.</p>
      <p>Then choose the ${term('position', 'position size')} from how much you accept to lose:</p>
      <div class="key"><b>The formula:</b> Position = (Account × Risk %) ÷ Stop distance %.<br>Example: ${sample(1000)} account, risk 1% = ${sample(10)}. Stop is 5% below entry. Position = ${sample(10)} ÷ 5% = <b>${sample(200)}</b>. If the stop is hit, you lose about ${sample(10)}, not ${sample(200)}.</div>
      <p>The <a href="#/risk">Risk calculator</a> does this for you, fees included.</p>`,
    quiz: [
      { q: `Account ${sample(2000)}, risk 1%, stop 10% below entry. How much should you buy?`, a: [sample(2000), sample(200), sample(20)], c: 1, why: `1% of ${sample(2000)} = ${sample(20)} risk. ${sample(20)} ÷ 10% = ${sample(200)} position.` },
      { q: 'Where should a stop-loss go?', a: ['Where your trade idea is proven wrong', 'As close as possible to entry', 'Nowhere, stops are for beginners'], c: 0, why: 'A stop marks the point your reason for the trade no longer holds.' },
    ],
  },
  {
    id: 'rr',
    title: 'Risk/reward: why you can be wrong often',
    mins: 4,
    body: `<p>${term('rr', 'Risk/reward')} compares what you could gain with what you could lose. Risk ${sample(10)} to make ${sample(20)} is 1:2.</p>
      <p>This gives you a ${term('breakeven', 'break-even win rate')}: the share of trades you must win not to lose money.</p>
      <div class="tw"><table><thead><tr><th>Risk : reward</th><th>Must win at least (before fees)</th></tr></thead><tbody><tr><td>1 : 0.5</td><td>67%</td></tr><tr><td>1 : 1</td><td>50%</td></tr><tr><td>1 : 2</td><td>33%</td></tr><tr><td>1 : 3</td><td>25%</td></tr></tbody></table></div>
      <div class="key"><b>Key idea:</b> with a 1:2 plan you can be wrong 6 times out of 10 and still roughly break even. Good traders are not right all the time. They keep losses smaller than wins.</div>`,
    quiz: [
      { q: 'With a 1:3 risk/reward, roughly how often must you win to break even (ignoring fees)?', a: ['75% of trades', '50% of trades', '25% of trades'], c: 2, why: 'Break-even = 1 ÷ (1 + 3) = 25%.' },
      { q: `You risk ${sample(50)} to make ${sample(25)}. What is the risk/reward?`, a: ['1 : 2', '1 : 0.5', '2 : 1 in your favour'], c: 1, why: 'Reward is half the risk: 1 : 0.5. You would need to win about 2 out of 3 trades.' },
    ],
  },
  {
    id: 'mood',
    title: 'Market mood: Fear & Greed, dominance, volume',
    mins: 4,
    body: `<p>Some numbers describe the whole market rather than one coin:</p>
      <ul><li><b>${term('fng', 'Fear & Greed Index')}</b>: the crowd’s emotions from 0 to 100.</li>
      <li><b>${term('btcdom', 'Bitcoin dominance')}</b>: Bitcoin’s share of all crypto value. Rising dominance often means money is moving to the “safer” coin.</li>
      <li><b>${term('volume', 'Volume')}</b>: how much is traded. Big moves on low volume are less trustworthy.</li>
      <li><b>${term('mcap', 'Market cap')}</b>: the total value of all coins.</li></ul>
      <div class="key"><b>Use mood as context:</b> extreme greed is a reason to be <i>extra careful</i> with new buys; extreme fear is a reason not to panic-sell. Neither is a buy or sell button.</div>`,
    quiz: [
      { q: 'The Fear & Greed Index is at 88 (extreme greed). The most sensible beginner reaction?', a: ['Buy as much as possible, everyone is winning', 'Be extra careful about FOMO and plan your exits', 'Sell everything immediately'], c: 1, why: 'Extreme greed is when people buy tops. Caution, not panic.' },
      { q: 'A coin jumps 30% on very low volume. What does that suggest?', a: ['Very strong, reliable move', 'Few people were trading; treat it with caution', 'Volume does not matter'], c: 1, why: 'Thin volume moves are easier to manipulate and reverse.' },
    ],
  },
  {
    id: 'costs',
    title: 'Hidden costs: fees, spread, slippage',
    mins: 3,
    body: `<p>Every trade costs a little:</p><ul><li><b>${term('fee', 'Fees')}</b>: around 0.1% to buy and another 0.1% to sell on Binance spot.</li><li><b>${term('spread', 'Spread')}</b>: the gap between the best buy and sell prices.</li><li><b>${term('slippage', 'Slippage')}</b>: getting a worse price than expected in a fast market.</li></ul>
      <div class="key"><b>Why it adds up:</b> 0.2% per round-trip sounds tiny. Make 5 round-trips a day (buy + sell, full account each time) for a month and fees alone eat about a quarter of your account. Fewer, better-planned trades win.</div>`,
    quiz: [
      { q: 'Which trader pays the most in fees?', a: ['Someone who buys once a month', 'Someone who trades 20 times a day', 'They all pay the same'], c: 1, why: 'Fees are charged per trade. Frequent trading multiplies them.' },
    ],
  },
  {
    id: 'mind',
    title: 'Your brain is the biggest risk',
    mins: 4,
    body: `<p>Most beginner losses do not come from bad indicators. They come from emotions:</p>
      <ul><li><b>${term('fomo', 'FOMO')}</b>: buying because it is already flying.</li><li><b>${term('revenge', 'Revenge trading')}</b>: jumping into a new trade to win back a loss.</li><li><b>Moving the stop</b> further away “just this once”.</li><li><b>Overconfidence</b> after a few wins.</li></ul>
      <div class="key"><b>Defence:</b> the <a href="#/checklist">daily checklist</a> before every trade, a fixed risk % per trade, and an honest <a href="#/signals?view=journal">journal</a> where you record how you felt.</div>`,
    quiz: [
      { q: 'You just lost a trade and feel angry. What should you do?', a: ['Open a bigger trade to win it back', 'Take a break; write in the journal', 'Remove your stop-loss'], c: 1, why: 'Revenge trading is a classic way to turn a small loss into a big one.' },
      { q: 'Price is falling towards your stop. You feel like moving the stop lower. This is…', a: ['Good risk management', 'A common emotional mistake', 'Required by the exchange'], c: 1, why: 'Moving stops turns planned small losses into unplanned big ones.' },
    ],
  },
  {
    id: 'safety',
    title: 'Staying safe: scams and seed phrases',
    mins: 3,
    body: `<p>Crypto is full of scams aimed at beginners. A few rules cover almost all of them:</p>
      <ul><li><b>Never share your ${term('wallet', 'seed phrase')}</b> (the 12–24 recovery words). Not with support, not with a friend, not with an app.</li><li><b>“Guaranteed returns” do not exist.</b> Anyone promising them is lying.</li><li><b>Giveaways</b> (“send 1, get 2 back”), even with a celebrity’s face, are scams.</li><li>Be wary of tiny coins that suddenly jump: often a ${term('pump', 'pump and dump')}.</li><li>Avoid ${term('leverage', 'leverage')} until you are consistently profitable with paper trading.</li></ul>`,
    quiz: [
      { q: 'Someone from “exchange support” asks for your seed phrase to fix a problem. You…', a: ['Send it, they are support', 'Refuse: it is a scam, always', 'Send only half of the words'], c: 1, why: 'No legitimate service ever needs your seed phrase.' },
      { q: 'A website promises 3% daily guaranteed returns. This is…', a: ['A great deal', 'Almost certainly a scam', 'Normal in crypto'], c: 1, why: 'Guaranteed high returns are the hallmark of a scam.' },
    ],
  },
];

const frLesson = (l) => ({ ...l, title: frType(l.title), body: frType(l.body), quiz: l.quiz.map((q) => ({ ...q, q: frType(q.q), a: q.a.map(frType), why: frType(q.why) })) });
const L = FR ? LESSONS_FR.map(frLesson) : L_EN;
export const LESSONS = L;

const prog = () => store.get('academy', { done: {}, best: {} });
let root;

export const academy = {
  init(sec) {
    root = sec;
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lesson]');
      if (b) location.hash = '#/academy?lesson=' + b.dataset.lesson;
      if (e.target.closest('#acBack')) location.hash = '#/academy';
    });
  },
  show(p) {
    const l = L.find((x) => x.id === p.lesson);
    if (l) renderLesson(l);
    else renderList();
  },
};

function renderList() {
  const pr = prog();
  const n = L.filter((l) => pr.done[l.id]).length;
  const next = L.find((l) => !pr.done[l.id]);
  $('.body', root).innerHTML = `
    <div class="card hl"><div class="flex"><h2 style="margin:0">${tr('Your progress', 'Votre progression')}</h2><span class="spacer"></span><b>${n} / ${L.length} ${tr('lessons', 'leçons')}</b></div>
      <div class="progress" style="margin:10px 0" aria-hidden="true"><b style="width:${(n / L.length) * 100}%"></b></div>
      ${
        next
          ? `<button class="btn" data-lesson="${next.id}">${n ? tr('Continue', 'Continuer') : tr('Start', 'Commencer')}${tr(':', ' :')} ${esc(next.title)}</button>`
          : `<p class="up"><b>${tr('All lessons complete.', 'Toutes les leçons sont terminées.')}</b> ${tr('Keep practising with paper trading and the checklist.', 'Continuez à vous entraîner avec le trading fictif et la check-list.')}</p>`
      }
      <p class="note">${tr('A word you do not know?', 'Un mot que vous ne connaissez pas ?')} <button type="button" class="linkbtn" data-go="glossary">${tr('Open the glossary', 'Ouvrir le glossaire')}</button></p>
    </div>
    <div class="lessons">${L.map(
      (l, i) => `<button type="button" class="lesson-card${pr.done[l.id] ? ' done' : ''}" data-lesson="${l.id}"><span class="n" aria-hidden="true">${pr.done[l.id] ? '✓' : i + 1}</span><span><b>${esc(l.title)}</b><br><span class="meta">${l.mins} min · ${l.quiz.length} ${
        l.quiz.length > 1 ? tr('quiz questions', 'questions de quiz') : tr('quiz question', 'question de quiz')
      }${l.lab ? tr(' · interactive', ' · interactif') : ''}</span></span><span class="meta">${pr.done[l.id] ? `<span class="up">${tr('Done', 'Terminé')}</span>` : ''}<span class="sr-only">${pr.done[l.id] ? '' : tr('Not done', 'Pas terminé')}</span></span></button>`
    ).join('')}</div>`;
}

function renderLesson(l) {
  const i = L.indexOf(l),
    next = L[i + 1];
  $('.body', root).innerHTML = `
    <div class="card lesson-body">
      <button type="button" class="linkbtn" id="acBack">${tr('← All lessons', '← Toutes les leçons')}</button>
      <p class="sub" style="margin:6px 0 0">${tr(`Lesson ${i + 1} of ${L.length}`, `Leçon ${i + 1} sur ${L.length}`)} · ${l.mins} min</p>
      <h2 id="acTitle" tabindex="-1">${esc(l.title)}</h2>
      ${l.body}
    </div>
    ${l.lab ? `<div class="card"><h2>${tr('Try it: build your own candle', 'À vous : construisez votre bougie')}</h2><div id="acLab"></div></div>` : ''}
    <div class="card quiz"><h2>${tr('Quick quiz', 'Petit quiz')}</h2><form id="acQuiz" novalidate>${l.quiz
      .map(
        (q, qi) => `<fieldset><legend style="color:var(--t);font-size:15px;font-weight:600">${qi + 1}. ${esc(q.q)}</legend>${q.a
          .map((a, ai) => `<label class="opt"><input type="radio" name="q${qi}" value="${ai}"><span>${esc(a)}</span></label>`)
          .join('')}<p class="fb" id="fb${qi}" aria-live="polite"></p></fieldset>`
      )
      .join('')}<div class="flex"><button class="btn" type="submit">${tr('Check my answers', 'Vérifier mes réponses')}</button><span id="acRes" role="status" class="note"></span></div></form></div>
    <div class="flex" style="margin-bottom:14px">${i > 0 ? `<button class="btn alt" data-lesson="${L[i - 1].id}">← ${esc(L[i - 1].title)}</button>` : ''}<span class="spacer"></span>${
    next
      ? `<button class="btn alt" data-lesson="${next.id}">${tr('Next:', 'Suivante :')} ${esc(next.title)} →</button>`
      : `<button class="btn alt" data-go="signals">${tr('Go practise →', 'Passer à la pratique →')}</button>`
  }</div>`;
  if (l.lab) mountCandleLab($('#acLab'));
  $('#acQuiz').addEventListener('submit', (e) => {
    e.preventDefault();
    let right = 0,
      answered = 0;
    l.quiz.forEach((q, qi) => {
      const sel = root.querySelector(`input[name="q${qi}"]:checked`);
      root.querySelectorAll(`input[name="q${qi}"]`).forEach((inp) => inp.closest('.opt').classList.remove('right', 'wrong'));
      const fb = $('#fb' + qi);
      if (!sel) {
        fb.innerHTML = `<span class="warn">${tr('Pick an answer.', 'Choisissez une réponse.')}</span>`;
        return;
      }
      answered++;
      const ok = +sel.value === q.c;
      if (ok) right++;
      sel.closest('.opt').classList.add(ok ? 'right' : 'wrong');
      fb.innerHTML = ok ? `<span class="up">${tr('✓ Correct.', '✓ Correct.')}</span> ${esc(q.why)}` : `<span class="down">${tr('✗ Not quite.', '✗ Pas tout à fait.')}</span> ${esc(q.why)}`;
    });
    const pr = prog();
    pr.best[l.id] = Math.max(pr.best[l.id] || 0, right);
    if (right === l.quiz.length) pr.done[l.id] = true;
    store.set('academy', pr);
    $('#acRes').innerHTML =
      answered < l.quiz.length
        ? tr('Answer every question first.', 'Répondez d’abord à toutes les questions.')
        : right === l.quiz.length
        ? `<span class="up"><b>${tr('All correct: lesson complete!', 'Tout est juste : leçon terminée !')}</b></span>`
        : tr(`${right} of ${l.quiz.length} correct. Read the explanations and try again.`, `${right} sur ${l.quiz.length} correctes. Lisez les explications et réessayez.`);
    document.dispatchEvent(new CustomEvent('academy'));
  });
  const t = $('#acTitle');
  if (document.activeElement && document.activeElement.closest && document.activeElement.closest('#page-academy')) t.focus();
}
