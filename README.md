# Meszaros: learn crypto from zero

A static, beginner-first crypto learning and analysis site. No backend, no build step, no CDN.
Everything runs in the browser and talks directly to three public APIs:

| Source | Used for | Refresh |
|---|---|---|
| Binance public market data (`data-api.binance.vision`) | prices, 24h tickers, candles | 10 s (chart), 30 s (overview, paper stops) |
| CoinGecko (`api.coingecko.com/api/v3/global`) | total market cap, volume, BTC dominance | 3 min (free tier is rate-limited) |
| alternative.me (`api.alternative.me/fng`) | Fear & Greed Index, last 30 days | 10 min (index updates daily) |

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
- **The checklist ticks what the site can verify** (market looked at, coin analysed, stop and target set…).
  Questions about you stay manual, and an item you set by hand is never changed.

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
assets/css/app.css         styles (mobile-first, black & purple)
assets/js/app.js           entry point: which sections make up each space
assets/js/ui.js            router (spaces, side panels), beginner mode, glossary dialog
assets/js/focus.js         the coin and timeframe shared by the whole site
assets/js/data.js          all network calls + per-source status
assets/js/indicators.js    EMA, RSI, MACD, Bollinger, ATR
assets/js/engine.js        rules-based BUY / SELL / WAIT (rule book shown in the UI) + track-record replay
assets/js/account.js       practice account: orders, fees, stops, targets, storage (no DOM)
assets/js/ticket.js        order ticket for a test trade
assets/js/pages/signals.js Trade space: signals scanner (top 30/50/100 coins, explicit labels)
assets/js/pages/paper.js   Trade space: account bar, open trades, journal
assets/js/chartkit.js      Lightweight Charts wrapper + plain-English candle text
assets/js/candlelab.js     interactive "how to read a candle"
assets/js/glossary.js      every explanation text
assets/js/pages/*.js       one module per section
vendor/lightweight-charts/ TradingView Lightweight Charts 5.3.0 (Apache-2.0), installed locally
vendor/fonts/syne/         Syne variable font (OFL-1.1, weight 400–800), self-hosted
serve.mjs                  optional local server
tests/account.test.mjs     practice account tests: node --test tests/account.test.mjs
backup/index-original.html the previous single-file version
```

To update Lightweight Charts: `npm i lightweight-charts` in any temp folder and copy
`dist/lightweight-charts.standalone.production.mjs` over the vendored file.

## Data stored in the browser

Beginner-mode setting, chart preferences, academy progress, the daily checklist and the paper
trading account (`localStorage` key `cl_paper`, same as the previous version, so existing practice
trades carry over). Export/restore is available in Trade → Journal & results.

Education only, not financial advice.
