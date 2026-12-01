import { FR, frType, LOCALE } from './i18n.js';
import { GLOSSARY_FR } from './i18n/fr-glossary.js';

/* Plain-language glossary. `short` is the one-liner used in "What does this mean?" boxes,
   `more` is shown in the glossary and the term pop-up. Keys are referenced across the app. */

export const GLOSSARY = {
  price: {
    term: 'Price',
    short: 'The last price someone actually paid for the coin on the exchange. Here it is in USDT, a coin that tracks the US dollar.',
    more: 'Prices move every second because buyers and sellers keep trading. The price you see is the last trade, not a promise you will get exactly that price.',
    tags: ['basics'],
  },
  usdt: {
    term: 'USDT (Tether)',
    short: 'A "stablecoin" designed to stay worth about 1 US dollar. Binance prices are quoted in USDT, so 1 USDT ≈ $1.',
    more: 'Stablecoins are not risk-free: they depend on the company behind them holding enough reserves.',
    tags: ['basics'],
    aka: ['tether', 'stablecoin'],
  },
  change24h: {
    term: '24h change',
    short: 'How much the price moved compared with exactly 24 hours ago, in percent. +5% means it is 5% higher than a day ago.',
    more: 'Crypto trades all day, every day, so there is no "opening bell". A rolling 24-hour window is used instead.',
    tags: ['basics'],
  },
  mcap: {
    term: 'Market cap',
    short: 'Price × number of coins in circulation. It tells you how "big" a coin, or the whole market, is in dollars.',
    more: 'Total crypto market cap adds up every coin. A falling total means most coins are losing value. Market cap is not cash in the market: you could not sell everything at that price.',
    example: 'A coin at $2 with 1 billion coins circulating has a $2 billion market cap.',
    tags: ['market'],
    aka: ['market capitalization', 'capitalisation'],
  },
  volume: {
    term: 'Volume',
    short: 'How much was traded in a period. High volume means many people are active. Moves on high volume are taken more seriously than moves on low volume.',
    more: 'On the chart, each bar under a candle shows how many coins changed hands in that candle. "24h volume" is the dollar value traded over the last day.',
    tags: ['market', 'chart'],
    aka: ['trading volume', 'vol'],
  },
  btcdom: {
    term: 'BTC dominance',
    short: "Bitcoin's share of the total crypto market cap. 55% means Bitcoin is worth 55% of all crypto combined.",
    more: 'When dominance rises, money is usually moving towards Bitcoin, which is often seen as "safer" in crypto. When it falls, smaller coins (altcoins) are gaining relative to Bitcoin.',
    tags: ['market'],
    aka: ['dominance', 'bitcoin dominance'],
  },
  altcoin: {
    term: 'Altcoin',
    short: 'Any cryptocurrency other than Bitcoin. Altcoins are usually more volatile: they tend to rise faster and fall harder.',
    tags: ['basics'],
  },
  fng: {
    term: 'Fear & Greed Index',
    short: 'A 0–100 score of the crypto crowd\'s mood. 0 = extreme fear (people are panicking), 100 = extreme greed (people are euphoric).',
    more: 'It is a mood thermometer, not a crystal ball. Markets can stay fearful or greedy for weeks. Use it as context, never as a buy or sell button on its own.',
    tags: ['market', 'sentiment'],
    aka: ['fear and greed', 'sentiment'],
  },
  candle: {
    term: 'Candlestick',
    short: 'One candle summarises the price over a period (for example 1 hour): where it opened, closed, and its highest and lowest point.',
    more: 'Green (rising) means it closed higher than it opened. Red (falling) means it closed lower. The thick part is the "body" and the thin lines are the "wicks".',
    tags: ['chart'],
    aka: ['candle', 'candlestick chart', 'ohlc'],
  },
  ohlc: {
    term: 'OHLC (open, high, low, close)',
    short: 'The four prices that make a candle: Open (first price), High (highest), Low (lowest), Close (last price of the period).',
    tags: ['chart'],
  },
  body: {
    term: 'Candle body',
    short: 'The thick part of a candle, between the open and the close. A big body means a strong move in one direction.',
    tags: ['chart'],
  },
  wick: {
    term: 'Wick (shadow)',
    short: 'The thin lines above and below the body. They show how far price went before being pushed back.',
    more: 'A long upper wick means buyers pushed price up but sellers pushed it back down. A long lower wick means the opposite.',
    tags: ['chart'],
    aka: ['shadow', 'tail'],
  },
  doji: {
    term: 'Doji',
    short: 'A candle where open and close are almost the same. It shows indecision: neither buyers nor sellers won that period.',
    tags: ['chart'],
  },
  hammer: {
    term: 'Hammer',
    short: 'A small body with a long lower wick. Sellers pushed price down, but buyers pushed it back up before the close.',
    more: 'After a fall it can hint that sellers are tiring. One candle alone proves nothing: look for confirmation.',
    tags: ['chart'],
  },
  timeframe: {
    term: 'Timeframe',
    short: 'How much time each candle represents: 15 minutes, 1 hour, 4 hours, 1 day or 1 week.',
    more: 'Short timeframes show lots of noise. Longer timeframes show the bigger trend. Beginners should start with daily (1d) candles.',
    tags: ['chart'],
    aka: ['interval'],
  },
  trend: {
    term: 'Trend',
    short: 'The general direction of price over time. Uptrend = higher highs and higher lows. Downtrend = lower highs and lower lows.',
    tags: ['analysis'],
  },
  ema: {
    term: 'EMA (Exponential Moving Average)',
    short: 'A smoothed line of the average price over the last N candles, with recent candles counting more. It shows the trend without the noise.',
    more: 'Price above a rising EMA suggests an uptrend. EMA 20 = short-term, EMA 50 = medium-term, EMA 200 = long-term trend. When the 20 crosses above the 50, short-term momentum is turning up.',
    example: 'If BTC is above its 200-day EMA, its long-term trend is generally considered up.',
    tags: ['analysis', 'indicator'],
    aka: ['moving average', 'ma', 'sma', 'exponential moving average'],
  },
  rsi: {
    term: 'RSI (Relative Strength Index)',
    short: 'A 0–100 score of how strongly price has been rising vs falling recently (14 candles). Above 70 = "overbought" (rose a lot, fast). Below 30 = "oversold".',
    more: 'Overbought does not mean "will fall", and oversold does not mean "will rise". In strong trends RSI can stay above 70 or below 30 for a long time. Around 50 is neutral.',
    tags: ['analysis', 'indicator'],
    aka: ['relative strength index'],
  },
  overbought: {
    term: 'Overbought / oversold',
    short: 'RSI above 70 / below 30. Price moved far, fast. It is a warning that the move is stretched, not a signal that it will reverse.',
    tags: ['analysis'],
    aka: ['oversold'],
  },
  macd: {
    term: 'MACD',
    short: 'Momentum indicator: the gap between a fast (12) and a slow (26) EMA. When the histogram is above zero, momentum is up. Below zero, momentum is down.',
    more: 'MACD has three parts: the MACD line, the signal line (a 9-period EMA of the MACD line) and the histogram (the gap between the two). A histogram turning from negative to positive is often called a "bullish crossover".',
    tags: ['analysis', 'indicator'],
    aka: ['moving average convergence divergence', 'histogram'],
  },
  bollinger: {
    term: 'Bollinger Bands',
    short: 'A band around a 20-candle average, 2 standard deviations wide. It widens when price is wild and narrows when it is calm. Price near the top band is stretched upward.',
    more: '%B shows where price sits in the band: 0 = lower band, 0.5 = middle, 1 = upper band. Above 1 means price is outside the top band. A very narrow band (a "squeeze") often comes before a big move, in either direction.',
    tags: ['analysis', 'indicator'],
    aka: ['bands', '%b', 'percent b'],
  },
  atr: {
    term: 'ATR (Average True Range)',
    short: 'How much the price typically moves in one candle (averaged over 14 candles). It measures volatility, not direction.',
    more: 'ATR helps you place a stop-loss outside normal "noise". If BTC moves $800 per hour on average, a stop $100 away will be hit by randomness.',
    example: 'ATR 2.5% on 1h: an average hourly candle covers about 2.5% of the price.',
    tags: ['analysis', 'indicator', 'risk'],
    aka: ['average true range'],
  },
  volatility: {
    term: 'Volatility',
    short: 'How wildly the price swings. High volatility means bigger possible gains and bigger possible losses, faster.',
    tags: ['risk'],
  },
  support: {
    term: 'Support & resistance',
    short: 'Support: a price level where buyers stepped in before, so falls have stopped there. Resistance: a level where sellers stepped in, so rises stalled.',
    tags: ['analysis'],
    aka: ['resistance', 'level'],
  },
  stoploss: {
    term: 'Stop-loss',
    short: 'A price you decide in advance where you will sell to cap your loss if the trade goes wrong. It is your emergency exit.',
    more: 'Set it where your idea is proven wrong, not where it "hurts". In fast markets the actual sell price can be worse than the stop (slippage).',
    example: 'Buy at $100, stop at $95: you plan to lose at most about 5% of that position.',
    tags: ['risk'],
    aka: ['stop', 'stop loss', 'sl'],
  },
  takeprofit: {
    term: 'Take-profit (target)',
    short: 'A price you decide in advance where you will sell to lock in a gain.',
    tags: ['risk'],
    aka: ['target', 'tp', 'take profit'],
  },
  rr: {
    term: 'Risk / reward',
    short: 'How much you could gain compared with how much you could lose. 1:2 means you risk $1 to try to make $2.',
    more: 'With 1:2, you only need to be right about 1 time in 3 to break even (before fees). With 1:0.5 you would need to be right about 2 times in 3.',
    tags: ['risk'],
    aka: ['risk reward', 'r:r', 'reward to risk', 'r multiple'],
  },
  breakeven: {
    term: 'Break-even win rate',
    short: 'The share of trades you must win just to not lose money, given your risk/reward and fees. It is arithmetic, not a forecast.',
    tags: ['risk'],
  },
  position: {
    term: 'Position size',
    short: 'How much of a coin you buy. Good traders pick the size from how much they are willing to lose, not from how much they hope to make.',
    example: 'Account $1,000, risk 1% = $10. Stop is 5% below entry, so position = $10 ÷ 5% = $200.',
    tags: ['risk'],
    aka: ['size', 'position sizing'],
  },
  riskpct: {
    term: 'Risk per trade',
    short: 'The share of your whole account you accept to lose if the stop-loss is hit. Many experienced traders use 0.5–2%.',
    more: 'At 1% risk, 10 losses in a row cost about 10% of the account. At 10% risk, the same streak costs about 65%.',
    tags: ['risk'],
  },
  drawdown: {
    term: 'Drawdown',
    short: 'How far your money fell from its highest point before recovering. A 50% drawdown needs a +100% gain just to get back to even.',
    tags: ['risk'],
  },
  fee: {
    term: 'Trading fee',
    short: 'What the exchange charges per trade, often around 0.1% each time you buy and each time you sell. Small, but it adds up fast if you trade often.',
    tags: ['risk', 'basics'],
    aka: ['fees', 'commission'],
  },
  slippage: {
    term: 'Slippage',
    short: 'The difference between the price you expected and the price you actually got. It is bigger in fast markets and for small coins.',
    tags: ['risk'],
  },
  spread: {
    term: 'Spread',
    short: 'The gap between the best buy price and the best sell price at a given moment. Smaller coins usually have wider spreads.',
    tags: ['basics'],
  },
  liquidity: {
    term: 'Liquidity',
    short: 'How easily you can buy or sell without moving the price. Bitcoin is very liquid. Tiny coins are not, so they are easy to manipulate.',
    tags: ['market'],
  },
  spot: {
    term: 'Spot trading',
    short: 'Buying the actual coin with money you have. The worst case is that the coin goes to zero. Everything in this app assumes spot trading.',
    tags: ['basics'],
  },
  leverage: {
    term: 'Leverage',
    short: 'Borrowing to trade bigger than your money. 10× leverage means a 10% move against you can wipe out your whole stake. Avoid it as a beginner.',
    tags: ['risk'],
    aka: ['margin', 'futures', 'liquidation'],
  },
  long: {
    term: 'Long / short',
    short: 'Long = you profit if price rises (you bought). Short = you profit if price falls (advanced, needs borrowing). This app only practises long spot trades.',
    tags: ['basics'],
    aka: ['short', 'shorting'],
  },
  bull: {
    term: 'Bull / bear',
    short: 'Bullish = expecting prices to rise. Bearish = expecting prices to fall. A bull market rises for a long time, a bear market falls.',
    tags: ['basics'],
    aka: ['bullish', 'bearish', 'bear market', 'bull market'],
  },
  dca: {
    term: 'DCA (Dollar-cost averaging)',
    short: 'Buying a fixed amount on a schedule (for example $50 every week) whatever the price, instead of trying to time one perfect entry.',
    tags: ['strategy'],
    aka: ['dollar cost averaging', 'recurring buy'],
  },
  fomo: {
    term: 'FOMO',
    short: '"Fear of missing out": buying because a price is shooting up and everyone is talking about it. It is one of the most common ways beginners buy the top.',
    tags: ['psychology'],
    aka: ['fear of missing out'],
  },
  fud: {
    term: 'FUD',
    short: '"Fear, uncertainty and doubt": scary news or rumours that can push people to panic-sell.',
    tags: ['psychology'],
  },
  revenge: {
    term: 'Revenge trading',
    short: 'Jumping straight into another trade to "win back" a loss. It usually leads to bigger losses. Take a break instead.',
    tags: ['psychology'],
  },
  paper: {
    term: 'Paper trading',
    short: 'Practising with pretend money at real prices. You learn the mechanics and your own emotions without risking anything.',
    more: 'Paper trading feels easier than real trading because nothing is at stake. Treat the pretend money as if it were real.',
    tags: ['strategy'],
    aka: ['demo', 'simulated'],
  },
  journal: {
    term: 'Trading journal',
    short: 'A log of every trade: why you entered, how you felt, what happened and what you learned. It is the fastest way to stop repeating mistakes.',
    tags: ['strategy'],
  },
  marketorder: {
    term: 'Market order / limit order',
    short: 'Market order: buy or sell now at the best available price. Limit order: only buy or sell at your chosen price or better (it may never fill).',
    tags: ['basics'],
    aka: ['limit order', 'order'],
  },
  exchange: {
    term: 'Exchange',
    short: 'A platform where people buy and sell crypto, like Binance. Prices on different exchanges are close but not identical.',
    tags: ['basics'],
  },
  wallet: {
    term: 'Wallet & seed phrase',
    short: 'A wallet holds the keys to your crypto. The seed phrase (12–24 words) is the master key. Anyone who asks for it is trying to steal from you.',
    tags: ['safety'],
    aka: ['seed phrase', 'private key', 'recovery phrase'],
  },
  scam: {
    term: 'Scams & red flags',
    short: '"Guaranteed returns", "send 1 get 2 back", celebrity giveaways, people offering to "recover" lost funds, or anyone asking for your seed phrase. All scams.',
    tags: ['safety'],
    aka: ['rug pull', 'pump and dump', 'fraud'],
  },
  pump: {
    term: 'Pump and dump',
    short: 'A group pushes a small coin up with hype, then sells to the people who buy late. Huge sudden jumps in tiny coins are a warning sign.',
    tags: ['safety'],
  },
  whatif: {
    term: 'Backtest / what-if',
    short: 'Checking how a rule or trade would have done on past prices. Useful for learning, but the past does not repeat exactly.',
    tags: ['strategy'],
    aka: ['backtest', 'backtesting'],
  },
  confluence: {
    term: 'Confluence',
    short: 'When several independent signals point in the same direction. One signal alone is weak. Several agreeing is more convincing, but still never certain.',
    tags: ['analysis'],
  },
  crossover: {
    term: 'Crossover',
    short: 'When one line crosses another, for example the EMA 20 crossing above the EMA 50. Traders watch crossovers as signs that momentum is changing.',
    tags: ['analysis'],
    aka: ['golden cross', 'death cross'],
  },
  ath: {
    term: 'ATH (all-time high)',
    short: 'The highest price a coin has ever reached.',
    tags: ['basics'],
  },
};

// French: overlay the French text, keep both French and English search words.
if (FR)
  for (const [k, v] of Object.entries(GLOSSARY_FR)) {
    const e = GLOSSARY[k];
    if (!e) continue;
    const en = e.term;
    e.term = frType(v.term);
    e.short = frType(v.short);
    if (v.more) e.more = frType(v.more);
    if (v.example) e.example = frType(v.example);
    // Search uses French + English words; the "Also:" line shows the French list once (case-insensitive).
    e.aka = [...new Set([...(v.aka || []), ...(e.aka || []), en])];
    const seen = new Set([e.term.toLowerCase()]);
    e.akaShow = (v.aka || []).filter((a) => !seen.has(a.toLowerCase()) && seen.add(a.toLowerCase()));
  }

export const glossaryKeys = () => Object.keys(GLOSSARY).sort((a, b) => GLOSSARY[a].term.localeCompare(GLOSSARY[b].term, LOCALE));
