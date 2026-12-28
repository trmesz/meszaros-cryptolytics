# Meszaros: learn crypto from zero

A static, beginner-first crypto learning and analysis site. No backend, no build step, no CDN.
Everything runs in the browser and talks directly to three public APIs:

| Source | Used for | Refresh |
|---|---|---|
| Binance public market data (`data-api.binance.vision`) | prices, 24h tickers, candles | 8 s (chart), 34 s (overview, paper stops) |
| CoinGecko (`api.coingecko.com/api/v3/global`) | total market cap, volume, BTC dominance, exchange rates | about 5 min (free tier is rate-limited) |
| alternative.me (`api.alternative.me/fng`) | Fear & Greed Index, last 34 days | 13 min (index updates daily) |

Every live figure shows its source and fetch time. If a source fails, a clear error with a retry
button is shown instead of the number. Nothing is ever simulated or filled in.

## How the site is organised

Four spaces, one per menu entry. The sections of a space are shown together on one page:

| Space | Sections |
|---|---|
| Market | overview, Fear & Greed |
| Analyse | chart, BUY / SELL / WAIT verdict, "What if I had bought…?" |
| Trade | signals, test trades with pretend money, journal |
| Learn | academy |

The checklist, the risk calculator, the glossary and the order ticket are side panels that open on top
of the page you are on. Every section and panel keeps its own address (`#/analysis`, `#/risk`…), so old
links and bookmarks still work.

What links them:

- **One coin everywhere** (`focus.js`): the chart, the verdict, "What if" and the ticket share the same coin and timeframe.
- **One plan**: a signal, a verdict or the risk calculator fills in the ticket; open test trades are drawn on the chart.
- **The checklist ticks what the site can verify** (market looked at, coin analysed, stop and exit set…).
  Questions about you stay manual, and an item you set by hand is never changed.

## Currencies

Amounts can be shown in ten currencies: USD, EUR, JPY, GBP, CNY, CHF, AUD, CAD, HKD and SGD.

- **Everything is calculated and stored in US dollars**: prices, signals, practice account, backups and CSV export.
  An amount is converted only when it is shown or typed.
- **The exchange rate comes from CoinGecko**: the total market cap in a currency divided by the same total in dollars.
  A rate older than one hour is refreshed when the page loads. It does not change while the page is open.
- **Past prices are converted at today's rate**, not at the rate of the time. The changes in % are the ones in US dollars.
- If CoinGecko does not answer, the last known rate is used. Without any rate, the site shows US dollars and says so.

## Run it

ES modules need to be served over HTTP (opening `index.html` via `file://` will not work).

```
node serve.mjs 8080        # zero-dependency server, binds to 127.0.0.1
```

Any static server works too (`npx http-server`, nginx, Caddy…) as long as it serves `.mjs`
files with a JavaScript MIME type (`text/javascript`).

### Behind a Cloudflare Tunnel

```
node serve.mjs 8080
cloudflared tunnel --url http://127.0.0.1:8080          # quick tunnel
# or, with a named tunnel, point an ingress rule at http://127.0.0.1:8080
```

The page sets a strict Content-Security-Policy (scripts only from this folder, network access only
to the three APIs above). If Cloudflare rewrites pages (Rocket Loader, Email Obfuscation), turn
those features off for this hostname so the CSP is not violated.

## Layout

```
index.html                 app shell, navigation, CSP
assets/css/app.css         styles (mobile-first, black, one purple gradient)
assets/js/app.js           entry point: which sections make up each space
assets/js/coins.js         coin logos drawn in SVG, letters for the other coins
assets/js/bars.js          tooltip and arrow keys shared by the bar charts
assets/js/skeleton.js      placeholder shapes while data loads, then a fade to the real content
assets/js/ui.js            router (spaces, side panels), beginner mode, glossary dialog
assets/js/focus.js         the coin and timeframe shared by the whole site
assets/js/data.js          all network calls + per-source status
assets/js/currency.js      the ten currencies, the exchange rate and the conversions
assets/js/store.js         reading and writing the data kept in the browser
assets/js/indicators.js    EMA, RSI, MACD, Bollinger, ATR
assets/js/engine.js        rules-based BUY / SELL / WAIT (rule book shown in the UI) + track-record replay
assets/js/account.js       practice account: orders, fees, stops, targets, storage (no DOM)
assets/js/ticket.js        order ticket for a test trade
assets/js/pages/signals.js Trade space: signals scanner (top 34/55/89 coins, explicit labels)
assets/js/pages/paper.js   Trade space: account bar, open trades, journal
assets/js/chartkit.js      Lightweight Charts wrapper + plain-English candle text
assets/js/candlelab.js     interactive "how to read a candle"
assets/js/glossary.js      every explanation text
assets/js/pages/*.js       one module per section
vendor/lightweight-charts/ TradingView Lightweight Charts 5.3.0 (Apache-2.0), installed locally
vendor/fonts/syne/         Syne variable font (OFL-1.1, weight 400–800), self-hosted
serve.mjs                  optional local server
tests/account.test.mjs     practice account tests: orders, following exits, replay after an absence
tests/engine.test.mjs      BUY rules, trend vote, stops and track-record replay tests
tests/fibonacci.test.mjs   every size and colour comes from the Fibonacci sequence
backup/index-original.html the previous single-file version
backup/2026-12-27-before-new-rules/  the files as they were before the rules below
backup/2026-12-28-before-fibonacci/  the files as they were before the Fibonacci design
```

To update Lightweight Charts: `npm i lightweight-charts` in any temp folder and copy
`dist/lightweight-charts.standalone.production.mjs` over the vendored file.

Run the tests with `node --test tests/account.test.mjs tests/engine.test.mjs tests/fibonacci.test.mjs`.

## Design rules

- **Fibonacci numbers only**: sizes, spacing, colours, durations and breakpoints are numbers of the sequence
  (1, 2, 3, 5, 8, 13, 21, 34, 55, 89, 144, 233, 377, 610, 987, 1597) or are written with its digits (0, 1, 2, 3, 5, 8).
  So are the choices of the interface: 34 days of mood, 89 days of Bitcoin, presets such as −5 / +13 %.
- **Not covered**: live figures, calendar units, candle timeframes, lessons, coin logos, and the trading rules with
  their test results. Changing a rule such as RSI 14 or EMA 50 would make the results below false.
- **One gap everywhere** (`--gap`), one corner radius for cards (`--radius`).
- **Purple gradient** only on the card that matters most in a space (`.card.hl`).

## The BUY rules and how they were tested

Everything lives in `assets/js/engine.js`. `config/signals.json` is not read by the site: editing it changes nothing.

### BTC and ETH on 1d: the trend vote

- **Vote:** nine trends are measured on daily closes, over 5, 10, 20, 30, 60, 90, 150, 250 and 360 days (`VOTE_BARS`).
  A trend starts when a close is above every close of its period. It ends when a close is at or below the middle of the
  price channel of that period; the level of each trend only moves up.
- **Entry:** at least 5 of the 9 trends are running (`VOTES_NEEDED`).
- **Exit:** at the next open after a daily close leaves fewer than 5. A drop during the day does not sell.
- **Size:** the loss at the first exit price is about 1% of the account, with at most half of the account per coin
  (`VOTE_MAX_SHARE`). This is a target, not a limit. The exit price can also move down during a trade.

The idea and the nine periods come from published research (Zarattini, Pagani and Barbon, "Catching Crypto Trends", 2025).
The need for 5 votes was fixed before looking at the results. Entry at the next open, 0.1% fee and 0.05% slippage per side.

| Period | The rule | Largest drop | Just holding | Largest drop |
|---|---|---|---|---|
| 2012–2017, BTC only (Bitstamp prices) | +1,669% | 62% | +135,774% | 85% |
| 2018–2022 | +481% | 24% | +42% | 88% |
| 2023–2024 | +43% | 21% | +322% | 34% |
| 2025–2026 | −7% | 15% | −50% | 69% |
| 2018–2026 in one go | +672% | 31% | +187% | 88% |

Limits:

- The rule avoids most of the big crashes. It lost 7% in 2025–2026, and earns less than holding in strong rises.
- The test account has stayed below its March 2024 peak since then.
- The choice of BTC and ETH only, and of selling on the daily close, was made after seeing 2018–2026. Only 2012–2017 is
  a check on data that played no part in these choices.
- The same signal moved to random dates did worse in 97% of cases over 2018–2026, but only in 68% over 2023–2026.
  With half of the account in each coin at every signal, the figures are 98% and 83%.
- Almost half of the losing trades cost more than 1% of the account, up to 3.2%: a drop during the day does not sell.
- Most of the gain comes from 2018–2022, and a single BTC trade (October 2020 to April 2021) made a large part of it.
- 119 trades in 2018–2026, 34% of them won. A few long rises make the gain.
- Acting one day late gave +311%, +19% and −13% on the last three periods.
- 2018–2024 is not new data for the authors of the research. 2012–2014 and most of 2025–2026 probably are.

### Other coins and timeframes: breakout (experimental)

- **Entry:** the higher timeframe is bullish (at least 80% of up to 7 checks) and the last candle closed above the
  highest price of the 20 candles before it. On 1w, which has no higher timeframe, EMA 20 must be above EMA 50 instead.
- **Stop:** 2.5 × ATR(14) below the close, then it follows the lowest price of the last 10 closed candles. No fixed target.

Replay on Binance 1d candles: top 50 coins by volume at each date, delisted coins included, entry at the next open,
0.1% fee and 0.05% slippage per side, 1% risk per trade.

| Period | These rules | Largest drop | Previous rules | Largest drop | Holding BTC |
|---|---|---|---|---|---|
| 2018–2022 | +559% | 43% | −8% | 77% | +21% |
| 2023–2024 | +41% | 29% | −26% | 65% | +466% |
| 2025–2026 | +12% | 18% | −81% | 82% | −47% |

The rules were chosen among about 670 variants on 2018–2024. 2025–2026 was tested once, afterwards.

Limits:

- The gain over the previous rules held on 2025–2026: +6.8 points per month, 95% interval +2.9 to +10.8.
- A profit is not proven. The average result per trade in 2025–2026 is +0.17R, 95% interval −0.37 to +0.89.
  Without ZEC, that period ends at −18%.
- About 2 trades in 3 lose, and 3 in 4 in 2025–2026. A few big winners make all the gain.
- Buying 8 hours after the daily close cut the 2023–2024 gain from 41% to 24%.
- 1d is the only timeframe with a gain in all three periods. 4h: +376%, then −69%, then −60%.
  1w: +157%, then +90%, then −26%. 15m and 1h were not tested.

### Test trades

Trades opened before these rules keep their fixed stop and target. When the site was closed, asleep or offline, the candles
missed are replayed before the live price is used, so a stop hit in the meantime is not forgotten. If a replay fails, it is
tried again every 34 seconds.

## Data stored in the browser

Beginner-mode setting, language, currency (`cl_currency`), last exchange rates (`cl_fx`), chart
preferences, academy progress, the daily checklist and the paper
trading account (`localStorage` key `cl_paper`, same as the previous version, so existing practice
trades carry over). Export/restore is available in Trade → Journal & results.

Education only, not financial advice.
